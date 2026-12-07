import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import '../models/farm.dart';
import '../models/plant.dart';
import '../services/api_service.dart';
import '../services/websocket_service.dart';
import '../utils/theme.dart';
import '../components/loading_indicator.dart';
import '../components/log_edit_dialog.dart';
import '../components/smart_list_controls.dart';
import '../utils/smart_list_engine.dart';
import 'plant_detail_page.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../components/gis_web_map_stub.dart'
    if (dart.library.html) '../components/gis_web_map_web.dart';

class FarmDetailPage extends StatefulWidget {
  final Farm farm;

  const FarmDetailPage({super.key, required this.farm});

  @override
  State<FarmDetailPage> createState() => _FarmDetailPageState();
}

class _FarmDetailPageState extends State<FarmDetailPage> {
  final ApiService _apiService = ApiService();
  StreamSubscription? _wsSubscription;
  bool _isLoading = true;
  List<Plant> _farmPlants = [];
  String? _error;

  WebViewController? _webViewController;
  String? _webMapHtml;

  double _centerLng = 108.0;
  double _centerLat = 12.0;
  double _mapZoom = 17.5;
  bool _hasCalculatedCenter = false;

  final TextEditingController _plantSearchController = TextEditingController();
  String _plantSearchQuery = '';
  String _plantFilterKey = 'all';
  int _plantPage = 1;

  void _openPlantFromId(int plantId) {
    final found = _farmPlants.where((p) => p.id == plantId).toList();
    if (found.isEmpty || !mounted) return;
    Navigator.push(
      context,
      MaterialPageRoute(builder: (context) => PlantDetailPage(plant: found.first)),
    ).then((_) => _loadFarmData());
  }

  @override
  void initState() {
    super.initState();

    if (!kIsWeb) {
      _webViewController = WebViewController()
        ..setJavaScriptMode(JavaScriptMode.unrestricted)
        ..setBackgroundColor(const Color(0x00000000))
        ..addJavaScriptChannel(
          'FlutterChannel',
          onMessageReceived: (JavaScriptMessage message) {
            try {
              final Map<String, dynamic> data = jsonDecode(message.message);
              final int? plantId = int.tryParse((data['plantId'] ?? '').toString());
              if (plantId != null) {
                _openPlantFromId(plantId);
              }
            } catch (_) {}
          },
        );
    }

    _loadFarmData();

    _wsSubscription = WebSocketService().stream.listen((event) {
      final ev = event['event'];
      if (ev == 'plants_updated' || ev == 'new_care_log') {
        if (mounted) {
          _loadFarmData();
        }
      }
    });
  }

  @override
  void dispose() {
    _wsSubscription?.cancel();
    _plantSearchController.dispose();
    super.dispose();
  }

  void _calculateInitialCenter() {
    double sumLat = 0;
    double sumLng = 0;
    int count = 0;

    if (widget.farm.polygonCoordinates != null && widget.farm.polygonCoordinates!.isNotEmpty) {
      try {
        final List<dynamic> coords = jsonDecode(widget.farm.polygonCoordinates!);
        if (coords.isNotEmpty) {
          List<List<double>> flatCoords = [];
          if (coords[0] is List && coords[0][0] is List) {
            for (var pt in coords[0]) {
              flatCoords.add([double.parse(pt[0].toString()), double.parse(pt[1].toString())]);
            }
          } else {
            for (var pt in coords) {
              flatCoords.add([double.parse(pt[0].toString()), double.parse(pt[1].toString())]);
            }
          }
          for (var pt in flatCoords) {
            sumLng += pt[0];
            sumLat += pt[1];
            count++;
          }
        }
      } catch (_) {}
    }

    for (var plant in _farmPlants) {
      if (plant.latitude != null && plant.longitude != null && plant.latitude != 0 && plant.longitude != 0) {
        sumLat += plant.latitude!;
        sumLng += plant.longitude!;
        count++;
      }
    }

    if (count > 0) {
      _centerLat = sumLat / count;
      _centerLng = sumLng / count;
      _hasCalculatedCenter = true;
    } else if (widget.farm.latitude != null &&
        widget.farm.longitude != null &&
        widget.farm.latitude != 0 &&
        widget.farm.longitude != 0) {
      _centerLat = widget.farm.latitude!;
      _centerLng = widget.farm.longitude!;
      _hasCalculatedCenter = true;
    }
  }

  Future<void> _updateMapHtml() async {
    String polyCoordsJson = '[]';
    if (widget.farm.polygonCoordinates != null && widget.farm.polygonCoordinates!.isNotEmpty) {
      try {
        final List<dynamic> coords = jsonDecode(widget.farm.polygonCoordinates!);
        if (coords.isNotEmpty) {
          List<List<double>> flatCoords = [];
          if (coords[0] is List && coords[0][0] is List) {
            for (var pt in coords[0]) {
              flatCoords.add([double.parse(pt[0].toString()), double.parse(pt[1].toString())]);
            }
          } else {
            for (var pt in coords) {
              flatCoords.add([double.parse(pt[0].toString()), double.parse(pt[1].toString())]);
            }
          }
          polyCoordsJson = jsonEncode(flatCoords);
        }
      } catch (e) {
      }
    }

    final List<Map<String, dynamic>> plantsList = _farmPlants.map((p) => {
      'id': p.id,
      'tree_code': p.treeCode ?? p.id.toString(),
      'lat': p.latitude,
      'lng': p.longitude,
      'health': p.healthStatus,
    }).toList();
    final String plantsJson = jsonEncode(plantsList);

    final mapboxToken = await _apiService.fetchMapboxToken();

    final String htmlContent = '''
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>Farm GIS Map</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #e5e7eb; }
    .custom-marker {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background-color: #22C55E;
      color: white;
      font-size: 11px;
      font-weight: bold;
      display: flex;
      justify-content: center;
      align-items: center;
      border: 2px solid white;
      box-shadow: 0 2px 6px rgba(0,0,0,0.4);
      cursor: pointer;
    }
    .custom-marker.sick { background-color: #EF4444; }
    .custom-marker.warn { background-color: #F59E0B; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const center = [$_centerLat, $_centerLng];
    const polygonCoords = $polyCoordsJson;
    const plants = $plantsJson;
    const mapboxToken = '$mapboxToken';

    const map = L.map('map', { zoomControl: ${kIsWeb ? 'true' : 'false'}, maxZoom: 22, minZoom: 10 }).setView(center, $_mapZoom);

    // Tile Layer: Mapbox Satellite or Esri World Imagery Fallback (without third-party API-key labels)
    let satelliteLayer;
    if (mapboxToken && mapboxToken.length > 10 && !mapboxToken.includes('example')) {
      satelliteLayer = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=' + mapboxToken, {
        maxNativeZoom: 18,
        maxZoom: 22,
        tileSize: 512,
        zoomOffset: -1,
        attribution: 'Mapbox'
      });
    } else {
      satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxNativeZoom: 18,
        maxZoom: 22,
        attribution: 'Esri'
      });
    }
    satelliteLayer.addTo(map);

    satelliteLayer.on('tileerror', function() {
      if (!window._swappedToEsri) {
        window._swappedToEsri = true;
        map.removeLayer(satelliteLayer);
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          maxNativeZoom: 18,
          maxZoom: 22
        }).addTo(map);
      }
    });

    const bounds = L.latLngBounds();

    function normalizeLatLng(pt) {
      if (!Array.isArray(pt) || pt.length < 2) return null;
      const a = Number(pt[0]);
      const b = Number(pt[1]);
      if (!Number.isFinite(a) || !Number.isFinite(b) || (a === 0 && b === 0)) return null;
      if (Math.abs(a) <= 90 && Math.abs(b) > 90) return [a, b];
      return [b, a];
    }

    // Polygon boundary
    if (polygonCoords && polygonCoords.length > 0) {
      const leafletPoly = polygonCoords.map(normalizeLatLng).filter(Boolean);
      if (leafletPoly.length >= 3) {
        const polyLayer = L.polygon(leafletPoly, {
          color: '#22C55E',
          weight: 3,
          fillColor: '#22C55E',
          fillOpacity: 0.2
        }).addTo(map);
        bounds.extend(polyLayer.getBounds());
      } else if (leafletPoly.length > 0) {
        bounds.extend(leafletPoly[0]);
      }
    }

    // Plant markers
    plants.forEach(plant => {
      if (plant.lat && plant.lng) {
        const latLng = [plant.lat, plant.lng];
        bounds.extend(latLng);

        let iconClass = 'custom-marker';
        if (plant.health === 'Bệnh') iconClass += ' sick';
        if (plant.health === 'Cần chú ý') iconClass += ' warn';

        const customIcon = L.divIcon({
          className: iconClass,
          html: plant.tree_code || plant.id.toString(),
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const marker = L.marker(latLng, { icon: customIcon }).addTo(map);
        marker.on('click', () => {
          if (window.FlutterChannel) {
            window.FlutterChannel.postMessage(JSON.stringify({ plantId: plant.id }));
          } else if (window.parent && window.parent !== window) {
            window.parent.postMessage(JSON.stringify({ type: 'PLANT_TAP', plantId: String(plant.id) }), '*');
          }
        });
      }
    });

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 18 });
    }
  </script>
</body>
</html>
''';

    if (kIsWeb) {
      if (mounted) {
        setState(() => _webMapHtml = htmlContent);
      }
    } else {
      _webViewController?.loadHtmlString(htmlContent);
    }
  }

  Future<void> _loadFarmData() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      final plants = await _apiService.fetchPlants();
      setState(() {
        _farmPlants = plants.where((p) => p.farmId == widget.farm.id).toList();

        _farmPlants.sort((a, b) {
          int getHealthRank(String health) {
            if (health == 'Bệnh') return 0;
            if (health == 'Cần chú ý') return 1;
            return 2;
          }

          int rankA = getHealthRank(a.healthStatus);
          int rankB = getHealthRank(b.healthStatus);
          if (rankA != rankB) return rankA.compareTo(rankB);

          final aCode = a.treeCode ?? a.displayName;
          final bCode = b.treeCode ?? b.displayName;
          return aCode.toLowerCase().compareTo(bCode.toLowerCase());
        });

        if (!_hasCalculatedCenter) {
          _calculateInitialCenter();
        }

        _isLoading = false;
      });

      _updateMapHtml();
    } catch (e) {
      setState(() {
        _error = 'Không thể tải thông tin cây trồng của nông trại.';
        _isLoading = false;
      });
    }
  }

  void _showQuickCareLog(String activityType) {
    if (_farmPlants.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Nông trại hiện chưa có cây trồng nào để ghi nhật ký.')),
      );
      return;
    }

    List<int> selectedIds = [];

    showDialog<List<int>?>(
      context: context,
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setDialogState) {
            final allSelected = selectedIds.length == _farmPlants.length;
            return AlertDialog(
              title: Text('Chọn cây trồng để ghi "$activityType"'),
              content: SizedBox(
                width: double.maxFinite,
                height: 350,
                child: Column(
                  children: [
                    CheckboxListTile(
                      title: const Text('Chọn tất cả cây trồng', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                      activeColor: AppTheme.green,
                      value: allSelected,
                      onChanged: (val) {
                        setDialogState(() {
                          if (val == true) {
                            selectedIds = _farmPlants.map((p) => p.id).toList();
                          } else {
                            selectedIds.clear();
                          }
                        });
                      },
                    ),
                    const Divider(height: 1),
                    Expanded(
                      child: ListView.builder(
                        itemCount: _farmPlants.length,
                        itemBuilder: (context, index) {
                          final p = _farmPlants[index];
                          final isSelected = selectedIds.contains(p.id);
                          return CheckboxListTile(
                            title: Text('Cây #${p.displayName} - ${p.plantType}', style: const TextStyle(fontSize: 13)),
                            subtitle: Text('Sức khỏe: ${p.healthStatus}', style: const TextStyle(fontSize: 11)),
                            activeColor: AppTheme.green,
                            value: isSelected,
                            onChanged: (val) {
                              setDialogState(() {
                                if (val == true) {
                                  selectedIds.add(p.id);
                                } else {
                                  selectedIds.remove(p.id);
                                }
                              });
                            },
                          );
                        },
                      ),
                    ),
                  ],
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Hủy', style: TextStyle(color: AppTheme.textMuted)),
                ),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(backgroundColor: AppTheme.green),
                  onPressed: selectedIds.isEmpty ? null : () => Navigator.pop(context, selectedIds),
                  child: const Text('Tiếp tục', style: TextStyle(color: Colors.white)),
                ),
              ],
            );
          },
        );
      },
    ).then((selectedList) {
      if (selectedList != null && selectedList.isNotEmpty) {
        showModalBottomSheet<bool>(
          context: context,
          isScrollControlled: true,
          backgroundColor: Colors.transparent,
          builder: (context) => LogEditDialog(
            plantIds: selectedList,
            farmName: widget.farm.name,
            initialType: activityType == 'Thuê nhân công' ? 'Nhân công' : activityType,
          ),
        ).then((success) {
          if (success == true) {
            _loadFarmData();
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text('Đã ghi nhận "$activityType" thành công!'),
                backgroundColor: AppTheme.greenDark,
              ),
            );
          }
        });
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.farm.name),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            onPressed: _loadFarmData,
          )
        ],
      ),
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải bản đồ vệ tinh GIS...')
          : _error != null
              ? _buildErrorView()
              : SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _buildGisMapBlock(),

                      Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              widget.farm.description ?? 'Nông trại canh tác thực địa Tanbao AgTech',
                              style: const TextStyle(fontSize: 14, color: AppTheme.textMuted, height: 1.4),
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                _metaChip(Icons.aspect_ratio_rounded, '${widget.farm.area?.toStringAsFixed(0) ?? 0} m²'),
                                const SizedBox(width: 8),
                                _metaChip(Icons.nature_rounded, '${_farmPlants.length} cây trồng'),
                              ],
                            )
                          ],
                        ),
                      ),

                      const Divider(height: 1, color: AppTheme.grayBorder),

                      _buildQuickCareActions(),

                      const Divider(height: 1, color: AppTheme.grayBorder),

                      _buildFarmPlantsList(),
                    ],
                  ),
                ),
    );
  }

  Widget _buildErrorView() {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.error_outline_rounded, size: 48, color: AppTheme.red),
          const SizedBox(height: 12),
          Text(_error!, style: const TextStyle(color: AppTheme.textMuted)),
          const SizedBox(height: 12),
          ElevatedButton(onPressed: _loadFarmData, child: const Text('Thử lại')),
        ],
      ),
    );
  }

  Widget _metaChip(IconData icon, String label) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: AppTheme.greenLight,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppTheme.green.withOpacity(0.2)),
      ),
      child: Row(
        children: [
          Icon(icon, size: 14, color: AppTheme.greenDark),
          const SizedBox(width: 6),
          Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.greenDark)),
        ],
      ),
    );
  }

  Widget _buildGisMapBlock() {
    return Container(
      height: 250,
      margin: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        color: Colors.black.withOpacity(0.05),
        boxShadow: [
          BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 8, offset: const Offset(0, 2))
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(16),
        child: Stack(
          children: [
            Positioned.fill(
              child: kIsWeb
                  ? (_webMapHtml == null
                      ? const Center(
                          child: LoadingIndicator(
                            message: 'Đang tải bản đồ GIS vệ tinh...',
                          ),
                        )
                      : GisWebMapView(
                          html: _webMapHtml!,
                          onPlantIdTap: _openPlantFromId,
                        ))
                  : (_webViewController == null
                      ? const Center(child: LoadingIndicator())
                      : WebViewWidget(
                          controller: _webViewController!,
                          gestureRecognizers:
                              <Factory<OneSequenceGestureRecognizer>>{
                            Factory<OneSequenceGestureRecognizer>(
                              () => EagerGestureRecognizer(),
                            ),
                          },
                        )),
            ),

            if (!kIsWeb)
              Positioned(
                top: 12,
                right: 12,
                child: Column(
                  children: [
                    _mapButton(Icons.add_rounded, () {
                      _webViewController?.runJavaScript('map.zoomIn();');
                    }),
                    const SizedBox(height: 6),
                    _mapButton(Icons.remove_rounded, () {
                      _webViewController?.runJavaScript('map.zoomOut();');
                    }),
                    const SizedBox(height: 6),
                    _mapButton(Icons.my_location_rounded, () {
                      _webViewController?.runJavaScript(
                          'if (typeof bounds !== "undefined" && bounds.isValid()) { map.fitBounds(bounds, { padding: [30, 30] }); } else { map.setView([$_centerLat, $_centerLng], 17.5); }');
                    }),
                  ],
                ),
              ),

            Positioned(
              bottom: 12,
              left: 12,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: Colors.black.withOpacity(0.7),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.layers_rounded, size: 12, color: Colors.white70),
                    SizedBox(width: 6),
                    Text(
                      'Mapbox GL Satellite GIS',
                      style: TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.bold),
                    ),
                  ],
                ),
              ),
            )
          ],
        ),
      ),
    );
  }

  Widget _mapButton(IconData icon, VoidCallback onTap) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        width: 32,
        height: 32,
        decoration: BoxDecoration(
          color: Colors.white.withOpacity(0.9),
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(color: Colors.black.withOpacity(0.15), blurRadius: 4, offset: const Offset(0, 1))
          ],
        ),
        child: Icon(icon, size: 18, color: AppTheme.textMain),
      ),
    );
  }

  Widget _buildQuickCareActions() {
    const List<Map<String, dynamic>> gridActions = [
      {
        'label': 'Tưới nước',
        'icon': Icons.water_drop_rounded,
        'accent': Color(0xFF2563EB),
        'badgeBg': Color(0xFFEFF6FF),
        'cardBg': Colors.white,
        'borderColor': Color(0xFFE2E8F0),
        'textColor': Color(0xFF0F172A),
      },
      {
        'label': 'Bón phân',
        'icon': Icons.eco_rounded,
        'accent': Color(0xFF16A34A),
        'badgeBg': Color(0xFFECFDF5),
        'cardBg': Colors.white,
        'borderColor': Color(0xFFE2E8F0),
        'textColor': Color(0xFF0F172A),
      },
      {
        'label': 'Phun thuốc',
        'icon': Icons.medication_liquid_rounded,
        'accent': Color(0xFFEA580C),
        'badgeBg': Color(0xFFFFF7ED),
        'cardBg': Colors.white,
        'borderColor': Color(0xFFE2E8F0),
        'textColor': Color(0xFF0F172A),
      },
      {
        'label': 'Thuê nhân công',
        'icon': Icons.engineering_rounded,
        'accent': Color(0xFF0284C7),
        'badgeBg': Color(0xFFE0F2FE),
        'cardBg': Color(0xFFEFF8FF),
        'borderColor': Color(0xFFBAE6FD),
        'textColor': Color(0xFF0369A1),
      },
      {
        'label': 'Kiểm toán quả',
        'icon': Icons.fact_check_rounded,
        'accent': Color(0xFF059669),
        'badgeBg': Color(0xFFD1FAE5),
        'cardBg': Color(0xFFECFDF5),
        'borderColor': Color(0xFFA7F3D0),
        'textColor': Color(0xFF047857),
      },
      {
        'label': 'Bệnh cây',
        'icon': Icons.coronavirus_rounded,
        'accent': Color(0xFFDC2626),
        'badgeBg': Color(0xFFFEF2F2),
        'cardBg': Colors.white,
        'borderColor': Color(0xFFE2E8F0),
        'textColor': Color(0xFF0F172A),
      },
    ];

    Widget buildActionCard(Map<String, dynamic> a) {
      final String label = a['label'] as String;
      final Color accent = a['accent'] as Color;
      final Color badgeBg = a['badgeBg'] as Color;
      final Color cardBg = a['cardBg'] as Color;
      final Color borderColor = a['borderColor'] as Color;
      final Color textColor = a['textColor'] as Color;

      return Material(
        color: cardBg,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          onTap: () => _showQuickCareLog(label),
          borderRadius: BorderRadius.circular(12),
          child: Container(
            height: 74,
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: borderColor, width: 1),
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(
                    color: badgeBg,
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: Icon(a['icon'] as IconData, size: 17, color: accent),
                ),
                const SizedBox(height: 6),
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: textColor,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.bolt_rounded, size: 18, color: Color(0xFF0F172A)),
              const SizedBox(width: 6),
              const Expanded(
                child: Text(
                  'IV. THAO TÁC CANH TÁC NHANH',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.textMain,
                    letterSpacing: 0.2,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: const Color(0xFFECFDF5),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: const Color(0xFFA7F3D0)),
                ),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.edit_note_rounded, size: 14, color: Color(0xFF047857)),
                    SizedBox(width: 4),
                    Text(
                      'Quyền ghi nhận thực địa',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF047857),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFE2E8F0)),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x0A0F172A),
                  blurRadius: 10,
                  offset: Offset(0, 2),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Chọn quy trình chăm sóc bên dưới để hạch toán vật tư và ghi nhật ký tức thời vào hồ sơ cây:',
                  style: TextStyle(
                    fontSize: 12.5,
                    color: AppTheme.textMuted,
                    height: 1.35,
                  ),
                ),
                const SizedBox(height: 12),
                for (int i = 0; i < gridActions.length; i += 2) ...[
                  Row(
                    children: [
                      Expanded(child: buildActionCard(gridActions[i])),
                      const SizedBox(width: 10),
                      Expanded(
                        child: i + 1 < gridActions.length
                            ? buildActionCard(gridActions[i + 1])
                            : const SizedBox.shrink(),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                ],
                Material(
                  color: const Color(0xFFFEF3C7),
                  borderRadius: BorderRadius.circular(12),
                  child: InkWell(
                    onTap: () => _showQuickCareLog('Thu hoạch'),
                    borderRadius: BorderRadius.circular(12),
                    child: Container(
                      height: 54,
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFFDE68A)),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Container(
                            width: 30,
                            height: 30,
                            decoration: const BoxDecoration(
                              color: Color(0xFFFDE68A),
                              shape: BoxShape.circle,
                            ),
                            alignment: Alignment.center,
                            child: const Icon(
                              Icons.shopping_basket_rounded,
                              size: 17,
                              color: Color(0xFF92400E),
                            ),
                          ),
                          const SizedBox(width: 8),
                          const Text(
                            'Thu hoạch',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF92400E),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  List<SmartFilterOption<Plant>> _buildPlantFilterOptions() {
    final options = <SmartFilterOption<Plant>>[
      SmartFilterOption<Plant>(
        key: 'all',
        label: 'Tất cả',
        predicate: (_) => true,
      ),
      SmartFilterOption<Plant>(
        key: 'good',
        label: 'Tốt',
        predicate: (p) => normalizeVietnameseSearch(p.healthStatus) == 'tot',
      ),
      SmartFilterOption<Plant>(
        key: 'watch',
        label: 'Cần chú ý',
        predicate: (p) {
          final h = normalizeVietnameseSearch(p.healthStatus);
          return h.contains('chu y') || h.contains('theo doi');
        },
      ),
      SmartFilterOption<Plant>(
        key: 'sick',
        label: 'Bị bệnh',
        predicate: (p) => normalizeVietnameseSearch(p.healthStatus).contains('benh'),
      ),
    ];

    final varieties = <String>{};
    for (final p in _farmPlants) {
      final type = p.plantType.trim();
      if (type.isNotEmpty) varieties.add(type);
    }
    if (varieties.length > 1) {
      final sorted = varieties.toList()..sort();
      for (final v in sorted.take(4)) {
        options.add(
          SmartFilterOption<Plant>(
            key: 'type:$v',
            label: v,
            predicate: (p) => p.plantType.trim() == v,
          ),
        );
      }
    }
    return options;
  }

  Iterable<String?> _plantSearchFields(Plant p) => [
        p.displayName,
        p.treeCode,
        p.plantType,
        p.plantVariety,
        p.healthStatus,
        p.location,
        p.nfcUid,
      ];

  Widget _buildPlantTile(BuildContext context, Plant plant) {
    Color statusColor;
    if (plant.healthStatus == 'Tốt') {
      statusColor = AppTheme.green;
    } else if (plant.healthStatus == 'Cần chú ý') {
      statusColor = AppTheme.amber;
    } else {
      statusColor = AppTheme.red;
    }

    return Card(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 8),
      color: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: const BorderSide(color: AppTheme.grayBorder, width: 1),
      ),
      child: ListTile(
        leading: Container(
          width: 8,
          height: 24,
          decoration: BoxDecoration(
            color: statusColor,
            borderRadius: BorderRadius.circular(4),
          ),
        ),
        title: Text(
          'Cây #${plant.displayName} - ${plant.plantType}',
          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
        ),
        subtitle: Text(
          'Sức khỏe: ${plant.healthStatus} | Tuổi: ${() {
            final age = (plant.plantAge ?? '').trim();
            if (age.isEmpty) return '—';
            final l = age.toLowerCase();
            return (l.contains('năm') || l.contains('tháng')) ? age : '$age năm';
          }()}',
          style: const TextStyle(fontSize: 12),
        ),
        trailing: const Icon(
          Icons.arrow_forward_ios_rounded,
          size: 14,
          color: AppTheme.textMuted,
        ),
        onTap: () {
          Navigator.push(
            context,
            MaterialPageRoute(builder: (context) => PlantDetailPage(plant: plant)),
          ).then((_) => _loadFarmData());
        },
      ),
    );
  }

  void _openPlantsDetailModal(List<SmartFilterOption<Plant>> filterOptions) {
    openSmartListDetailModal<Plant>(
      context: context,
      title: 'Chi tiết cây trồng · ${widget.farm.name}',
      items: _farmPlants,
      searchFields: _plantSearchFields,
      filters: filterOptions,
      hintText: 'Tìm theo mã cây, giống, tình trạng, NFC...',
      initialFilterKey: _plantFilterKey,
      initialQuery: _plantSearchQuery,
      itemBuilder: (ctx, plant) => _buildPlantTile(ctx, plant),
    );
  }

  Widget _buildFarmPlantsList() {
    final filterOptions = _buildPlantFilterOptions();
    final counts = computeSmartFilterCounts<Plant>(_farmPlants, filterOptions);
    final chips = [
      for (final opt in filterOptions)
        SmartFilterChipItem(
          key: opt.key,
          label: opt.label,
          count: counts[opt.key] ?? 0,
        ),
    ];
    final activeOption =
        filterOptions.where((o) => o.key == _plantFilterKey).firstOrNull;
    final pageResult = queryAndPaginate<Plant>(
      items: _farmPlants,
      query: _plantSearchQuery,
      searchFields: _plantSearchFields,
      filterPredicate: activeOption?.predicate,
      page: _plantPage,
      pageSize: kDefaultSmartPageSize,
    );

    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Cây trồng trong vườn (${_farmPlants.length})',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.textMain,
                  ),
                ),
              ),
              TextButton.icon(
                onPressed: _farmPlants.isEmpty
                    ? null
                    : () => _openPlantsDetailModal(filterOptions),
                icon: const Icon(Icons.open_in_new_rounded, size: 15),
                label: const Text(
                  'Xem chi tiết',
                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold),
                ),
                style: TextButton.styleFrom(
                  foregroundColor: AppTheme.green,
                  minimumSize: const Size(48, 36),
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (_farmPlants.isNotEmpty) ...[
            SmartSearchFilterBar(
              controller: _plantSearchController,
              query: _plantSearchQuery,
              hintText: 'Tìm mã cây, giống, NFC, tình trạng...',
              filters: chips,
              selectedFilterKey: _plantFilterKey,
              onQueryChanged: (val) => setState(() {
                _plantSearchQuery = val;
                _plantPage = 1;
              }),
              onFilterChanged: (key) => setState(() {
                _plantFilterKey = key;
                _plantPage = 1;
              }),
              onReset: () {
                _plantSearchController.clear();
                setState(() {
                  _plantSearchQuery = '';
                  _plantFilterKey = 'all';
                  _plantPage = 1;
                });
              },
            ),
            const SizedBox(height: 10),
          ],
          if (_farmPlants.isEmpty)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 24),
              alignment: Alignment.center,
              child: const Text(
                'Chưa có cây trồng nào được định vị.',
                style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
              ),
            )
          else if (pageResult.pageItems.isEmpty)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 24),
              alignment: Alignment.center,
              child: const Text(
                'Không tìm thấy cây trồng phù hợp với bộ lọc.',
                style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
              ),
            )
          else ...[
            ListView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: pageResult.pageItems.length,
              itemBuilder: (context, index) =>
                  _buildPlantTile(context, pageResult.pageItems[index]),
            ),
            const SizedBox(height: 4),
            SmartPaginationBar(
              pageResult: pageResult,
              onPageChanged: (p) => setState(() => _plantPage = p),
              onViewDetail: () => _openPlantsDetailModal(filterOptions),
            ),
          ],
        ],
      ),
    );
  }
}

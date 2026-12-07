import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../../core/i18n/app_localizations.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/fluent_icons.dart';
import '../../models/farm.dart';
import '../../models/plant.dart';
import '../../models/plant_log.dart';
import '../../services/api_service.dart';
import '../../services/cache_service.dart';
import '../../components/loading_indicator.dart';
import '../../components/common/pro_upgrade_modal.dart';
import '../../components/interactive_gis_map_widget.dart';
import '../../components/plant_card.dart';
import '../../components/log_edit_dialog.dart';
import '../../components/smart_list_controls.dart';
import '../../utils/smart_list_engine.dart';
import '../../widgets/farm_iot_panel.dart';
import '../plant_detail_page.dart';

class UserFarmDetailPage extends StatefulWidget {
  final Farm? farm;

  const UserFarmDetailPage({super.key, this.farm});

  @override
  State<UserFarmDetailPage> createState() => _UserFarmDetailPageState();
}

class _UserFarmDetailPageState extends State<UserFarmDetailPage> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final ApiService _apiService = ApiService();
  bool _isLoading = true;
  int _selectedSoilDepth = 10;
  bool _isPro = false;
  Map<String, dynamic>? _iotData;
  Map<String, dynamic>? _userProfile;
  Farm? _currentFarm;
  List<Plant> _farmPlants = [];
  List<PlantLog> _farmLogs = [];
  List<Farm> _allFarms = [];
  String _plantSearchQuery = '';
  final TextEditingController _plantSearchController = TextEditingController();
  String _plantFilterKey = 'all';
  int _plantPage = 1;
  String _logSearchQuery = '';
  final TextEditingController _logSearchController = TextEditingController();
  String _logFilterKey = 'all';
  int _logPage = 1;

  List<Map<String, dynamic>> _realWeatherForecast = [];
  Timer? _iotRefreshTimer;
  bool _isIotLoading = false;
  bool _isIotRefreshing = false;
  String? _iotError;
  WebViewController? _iotWebViewController;
  String? _loadedWebViewUrl;
  bool _webViewFallback = false;
  String? _webViewErrorReason;
  bool _preferTelemetryView = false;

  static const Duration _iotPollInterval = Duration(seconds: 60);
  static const String _supportHotlineDisplay = '(028) 3620 9393';
  static const String _supportHotlineDial = '02836209393';
  static const String _emptyDeviceTitleFallback =
      'Cần lắp đặt thiết bị mới có thể sử dụng';
  static const String _contactTechButtonFallback =
      'Liên hệ kỹ thuật lắp đặt';

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 4, vsync: this);
    _loadFromCacheFirst();
    _loadInitialData();
    _startIotAutoRefreshTimer();
  }

  void _startIotAutoRefreshTimer() {
    _iotRefreshTimer?.cancel();
    _iotRefreshTimer = Timer.periodic(_iotPollInterval, (_) {
      final farm = _currentFarm;
      if (mounted && farm != null && !_isIotRefreshing) {
        _loadIoTData(farm.id, silent: true);
      }
    });
  }

  void _loadFromCacheFirst() {
    final cachedFarms = CacheService().getCachedFarms();
    final cachedPlants = CacheService().getCachedPlants();
    final cachedUser = CacheService().getCachedUserProfile();
    final cachedLogs = CacheService().getCachedRecentLogs();
    final pendingRaw = CacheService().getPendingLogs();

    final pendingLogs = pendingRaw.map((p) {
      final details = p['details'] is Map ? Map<String, dynamic>.from(p['details'] as Map) : <String, dynamic>{};
      details['is_pending_sync'] = true;
      return PlantLog(
        id: -1,
        plantId: (p['plant_id'] ?? p['plantId']) as int? ?? 0,
        logDate: (p['log_date'] ?? DateTime.now().toIso8601String().split('T')[0]).toString(),
        logType: (p['action'] ?? p['log_type'] ?? 'Chăm sóc').toString(),
        note: (p['description'] ?? p['note'] ?? '').toString(),
        mediaUrls: const <String>[],
        details: details,
        editHistory: const <EditHistory>[],
        treeCode: p['tree_code'] as String?,
        farmName: p['farm_name'] as String?,
      );
    }).toList();

    if (cachedFarms.isNotEmpty || cachedPlants.isNotEmpty) {
      final farms = cachedFarms.isNotEmpty
          ? cachedFarms.map((i) => Farm.fromJson(i)).toList()
          : <Farm>[Farm(id: 1, name: 'Vườn của tôi', description: 'Việt Nam', area: 1.0, plantCount: cachedPlants.length, createdAt: '')];
      final allPlants = cachedPlants.map((i) => Plant.fromJson(i)).toList();
      final allLogs = cachedLogs.map((i) => PlantLog.fromJson(i)).toList();

      final selected = widget.farm ?? farms.first;
      final farmPlants = allPlants.where((p) => p.farmId == selected.id || (farms.length <= 1 && (selected.id == 1 || p.farmId == null))).toList();
      final farmPlantIds = farmPlants.map((p) => p.id).toSet();
      final relevantPending = pendingLogs.where((l) => farmPlantIds.contains(l.plantId) || farmPlantIds.isEmpty).toList();
      final farmLogs = [
        ...relevantPending,
        ...allLogs.where((l) => farmPlantIds.contains(l.plantId) || (l.farmId != null && l.farmId == selected.id)).toList()
      ];

      _userProfile = cachedUser;
      _isPro = cachedUser != null && (cachedUser['account_tier'] == 'pro' || cachedUser['account_tier'] == 'normal');
      _allFarms = farms;
      _currentFarm = selected;
      _farmPlants = (farms.length <= 1 && farmPlants.isEmpty) ? allPlants : farmPlants;
      _farmLogs = (farms.length <= 1 && farmLogs.isEmpty) ? allLogs : farmLogs;
      _isLoading = false;
      if (mounted) {
        setState(() {
          _isIotLoading = true;
        });
      }
    }
  }

  void _switchFarm(Farm farm) {
    final cachedPlants = CacheService().getCachedPlants();
    final cachedLogs = CacheService().getCachedRecentLogs();
    final allPlants = cachedPlants.isNotEmpty
        ? cachedPlants.map((i) => Plant.fromJson(i)).toList()
        : _farmPlants;
    final allLogs = cachedLogs.isNotEmpty
        ? cachedLogs.map((i) => PlantLog.fromJson(i)).toList()
        : _farmLogs;

    final farmPlants = allPlants.where((p) => p.farmId == farm.id || (_allFarms.length <= 1 && (farm.id == 1 || p.farmId == null))).toList();
    final farmPlantIds = farmPlants.map((p) => p.id).toSet();
    final farmLogs = allLogs.where((l) => farmPlantIds.contains(l.plantId) || (l.farmId != null && l.farmId == farm.id)).toList();

    setState(() {
      _currentFarm = farm;
      _farmPlants = (_allFarms.length <= 1 && farmPlants.isEmpty) ? allPlants : farmPlants;
      _farmLogs = (_allFarms.length <= 1 && farmLogs.isEmpty) ? allLogs : farmLogs;
      _iotData = null;
      _iotError = null;
      _isIotLoading = true;
      _isIotRefreshing = false;
      _loadedWebViewUrl = null;
      _iotWebViewController = null;
      _webViewFallback = false;
      _webViewErrorReason = null;
      _preferTelemetryView = false;
    });

    _reloadFarmSpecificData(farm);
  }

  Future<void> _reloadFarmSpecificData(Farm farm) async {
    await Future.wait<void>([
      _loadIoTData(farm.id),
      _loadWeatherForFarm(farm),
    ]);
  }

  Future<void> _loadWeatherForFarm(Farm farm) async {
    try {
      final lat = farm.latitude ?? 12.68;
      final lng = farm.longitude ?? 108.03;
      final forecast = await _apiService.fetchRealWeatherForecast(lat, lng);
      if (mounted && _currentFarm?.id == farm.id) {
        setState(() {
          _realWeatherForecast = forecast;
        });
      }
    } catch (_) {}
  }

  Future<void> _loadIoTData(
    int farmId, {
    bool forceRefresh = false,
    bool silent = false,
  }) async {
    if (!silent && mounted) {
      setState(() {
        _isIotLoading = true;
        _iotError = null;
      });
    }
    if (forceRefresh && mounted) {
      setState(() {
        _isIotRefreshing = true;
      });
    }

    final Map<String, dynamic>? res = forceRefresh
        ? await _apiService.refreshFarmIoTData(farmId)
        : await _apiService.fetchFarmIoTData(farmId);

    if (!mounted || _currentFarm?.id != farmId) return;

    if (res != null) {
      final dynamic rawApiPage = res['api_page'];
      final String? nextPageUrl = rawApiPage is Map
          ? rawApiPage['page_url']?.toString().trim()
          : null;
      final bool urlChanged = nextPageUrl != _loadedWebViewUrl;

      setState(() {
        _iotData = res;
        _iotError = null;
        _isIotLoading = false;
        _isIotRefreshing = false;
        if (urlChanged) {
          _webViewFallback = false;
          _webViewErrorReason = null;
        }
      });
      _syncIotWebViewController(res);
    } else {
      setState(() {
        if (!silent) {
          _iotError = AppLocalizations.translate('iot_sync_error');
        }
        _isIotLoading = false;
        _isIotRefreshing = false;
      });
      if (forceRefresh && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(AppLocalizations.translate('iot_sync_error')),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  bool _isEmbeddableIotPage(Map<String, dynamic> data) {
    if (data['device_connected'] != true) return false;
    if (data['status']?.toString() == 'NO_DEVICE_CONNECTED') return false;
    final dynamic rawApiPage = data['api_page'];
    if (rawApiPage is! Map) return false;
    if (rawApiPage['attached'] != true) return false;
    if (rawApiPage['render_mode']?.toString() != 'IFRAME') return false;
    if (rawApiPage['iframe_blocked'] == true) return false;
    final pageUrl = (rawApiPage['page_url'] ?? '').toString().trim();
    final uri = Uri.tryParse(pageUrl);
    return uri != null &&
        uri.scheme.toLowerCase() == 'https' &&
        uri.host.isNotEmpty &&
        uri.userInfo.isEmpty;
  }

  void _syncIotWebViewController(Map<String, dynamic> data) {
    if (!_isEmbeddableIotPage(data)) {
      if (_loadedWebViewUrl != null || _iotWebViewController != null) {
        if (mounted) {
          setState(() {
            _loadedWebViewUrl = null;
            _iotWebViewController = null;
          });
        }
      }
      return;
    }

    final apiPage = Map<String, dynamic>.from(data['api_page'] as Map);
    final pageUrl = (apiPage['page_url'] ?? '').toString().trim();
    final initialUri = Uri.parse(pageUrl);

    if (_loadedWebViewUrl == pageUrl && _iotWebViewController != null) {
      return;
    }

    if (WebViewPlatform.instance == null) {
      if (mounted) {
        setState(() {
          _loadedWebViewUrl = pageUrl;
          _iotWebViewController = null;
          _webViewFallback = true;
          _webViewErrorReason = 'WEBVIEW_UNAVAILABLE';
        });
      }
      return;
    }

    try {
      final controller = WebViewController()
        ..setJavaScriptMode(JavaScriptMode.unrestricted)
        ..setBackgroundColor(Colors.white)
        ..setNavigationDelegate(
          NavigationDelegate(
            onNavigationRequest: (NavigationRequest request) {
              final targetUri = Uri.tryParse(request.url);
              if (targetUri != null &&
                  targetUri.scheme.toLowerCase() == 'https' &&
                  targetUri.userInfo.isEmpty &&
                  initialUri.host.isNotEmpty &&
                  targetUri.host.toLowerCase() == initialUri.host.toLowerCase()) {
                return NavigationDecision.navigate;
              }
              return NavigationDecision.prevent;
            },
            onWebResourceError: (WebResourceError error) {
              if (error.isForMainFrame ?? true) {
                if (mounted) {
                  setState(() {
                    _webViewFallback = true;
                    _webViewErrorReason = error.description;
                  });
                }
              }
            },
            onHttpError: (HttpResponseError error) {
              final statusCode = error.response?.statusCode ?? 200;
              if (statusCode >= 400 && mounted) {
                setState(() {
                  _webViewFallback = true;
                  _webViewErrorReason = 'HTTP_$statusCode';
                });
              }
            },
          ),
        )
        ..loadRequest(initialUri);

      if (mounted) {
        setState(() {
          _loadedWebViewUrl = pageUrl;
          _iotWebViewController = controller;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _loadedWebViewUrl = pageUrl;
          _iotWebViewController = null;
          _webViewFallback = true;
          _webViewErrorReason = 'WEBVIEW_INIT_ERROR';
        });
      }
    }
  }

  void _retryIotWebView() {
    if (_iotData == null) return;
    setState(() {
      _webViewFallback = false;
      _webViewErrorReason = null;
      _preferTelemetryView = false;
      _loadedWebViewUrl = null;
      _iotWebViewController = null;
    });
    _syncIotWebViewController(_iotData!);
  }

  Future<void> _callTechnicalSupport() async {
    final uri = Uri(scheme: 'tel', path: _supportHotlineDial);
    try {
      final bool launched = await launchUrl(
        uri,
        mode: LaunchMode.externalApplication,
      );
      if (!launched && mounted) {
        await _showHotlineFallbackSnackBar();
      }
    } catch (_) {
      if (mounted) {
        await _showHotlineFallbackSnackBar();
      }
    }
  }

  Future<void> _showHotlineFallbackSnackBar() async {
    bool copied = false;
    try {
      await Clipboard.setData(
        const ClipboardData(text: _supportHotlineDisplay),
      );
      copied = true;
    } catch (_) {}
    if (!mounted) return;
    final String message = copied
        ? 'Đã sao chép hotline kỹ thuật: $_supportHotlineDisplay'
        : AppLocalizations.translate('iot_call_fallback');
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _loadInitialData() async {
    _apiService.syncOfflineLogs();

    if (_allFarms.isEmpty && mounted) {
      setState(() => _isLoading = true);
    }

    try {
      final results = await Future.wait<dynamic>([
        _apiService.fetchUserInfo(),
        _apiService.fetchFarms(),
        _apiService.fetchPlants(),
        _apiService.fetchRecentLogs(days: 90),
      ]);

      final user = results[0] as Map<String, dynamic>?;
      final farms = results[1] as List<Farm>;
      final allPlants = results[2] as List<Plant>;
      final allLogs = results[3] as List<PlantLog>;

      Farm selected;
      if (_currentFarm != null) {
        final match = farms.where((f) => f.id == _currentFarm!.id).toList();
        selected = match.isNotEmpty ? match.first : (farms.isNotEmpty ? farms.first : _currentFarm!);
      } else if (widget.farm != null) {
        selected = widget.farm!;
      } else if (farms.isNotEmpty) {
        selected = farms.first;
      } else {
        selected = Farm(
          id: 1,
          name: 'Trang trại Nông hộ',
          area: 0.0,
          plantCount: allPlants.length,
          latitude: 12.68,
          longitude: 108.03,
        );
      }

      final farmPlants = allPlants.where((p) => p.farmId == selected.id || (farms.length <= 1 && selected.id == 1)).toList();
      final farmPlantIds = farmPlants.map((p) => p.id).toSet();
      final farmLogs = allLogs.where((l) => farmPlantIds.contains(l.plantId) || (l.farmId != null && l.farmId == selected.id)).toList();

      if (mounted) {
        setState(() {
          _userProfile = user;
          _isPro = user != null && (user['account_tier'] == 'pro' || user['account_tier'] == 'normal');
          _allFarms = farms;
          _currentFarm = selected;
          _farmPlants = (farms.length <= 1 && farmPlants.isEmpty) ? allPlants : farmPlants;
          _farmLogs = (farms.length <= 1 && farmLogs.isEmpty) ? allLogs : farmLogs;
          _isLoading = false;
        });
        await Future.wait<void>([
          _loadIoTData(selected.id),
          _loadWeatherForFarm(selected),
        ]);
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _isLoading = false;
          if (_iotData == null && _iotError == null) {
            _isIotLoading = false;
            _iotError = AppLocalizations.translate('iot_sync_error');
          }
        });
      }
    }
  }

  @override
  void dispose() {
    _iotRefreshTimer?.cancel();
    _iotRefreshTimer = null;
    _plantSearchController.dispose();
    _logSearchController.dispose();
    _tabController.dispose();
    super.dispose();
  }

  void _onSelectDepth(int depth) {
    if (depth > 10 && !_isPro) {
      ProUpgradeModal.show(context, 'xem Cảm biến Đất Tầng ${depth}cm');
      return;
    }
    setState(() => _selectedSoilDepth = depth);
  }

  void _openQuickCareLog() {
    final plantIds = _farmPlants.isNotEmpty ? [_farmPlants.first.id] : <int>[];
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (_) => LogEditDialog(
        plantIds: plantIds,
        farmName: _currentFarm?.name ?? 'Trang trại Nông hộ',
        onLogSaved: () {
          _loadInitialData();
        },
      ),
    );
  }

  String _formatArea(double? area) {
    if (area == null || area == 0) return '0 ha';
    if (area >= 10000) {
      return '${(area / 10000).toStringAsFixed(2)} ha (${area.toStringAsFixed(0)} m²)';
    }
    return '${area.toStringAsFixed(0)} m²';
  }

  @override
  Widget build(BuildContext context) {
    final farmName = _currentFarm?.name ?? widget.farm?.name ?? 'Vùng Trồng & Bản Đồ GIS';

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: AppTheme.greenDark,
        title: Text(farmName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: AppTheme.green,
          labelColor: Colors.white,
          unselectedLabelColor: Colors.white70,
          isScrollable: true,
          tabs: const [
            Tab(text: 'Bản đồ GIS Vệ Tinh'),
            Tab(text: 'Cây Trồng & Nhật Ký'),
            Tab(text: 'Cảm biến IoT'),
            Tab(text: 'Thời tiết Nông nghiệp'),
          ],
        ),
      ),
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang đồng bộ dữ liệu GIS, Cây trồng và Nhật ký...')
          : TabBarView(
              controller: _tabController,
              children: [
                _buildGisMapTab(),

                _buildPlantsAndLogsTab(),

                _buildIotSensorsTab(),

                _buildWeatherTab(),
              ],
            ),
    );
  }

  Widget _buildGisMapTab() {
    final farm = _currentFarm;
    final ownerName = _userProfile?['full_name'] ?? _userProfile?['name'] ?? 'Nông hộ';

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (_allFarms.length > 1) ...[
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppTheme.grayBorder, width: 1),
                boxShadow: [
                  BoxShadow(color: Colors.black.withOpacity(0.03), blurRadius: 6, offset: const Offset(0, 2)),
                ],
              ),
              child: Row(
                children: [
                  const LucideIcon(LucideIconName.sprout, size: 18, color: AppTheme.fluentEmerald),
                  const SizedBox(width: 8),
                  const Text('Vườn canh tác:', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AppTheme.textMuted)),
                  const SizedBox(width: 8),
                  Expanded(
                    child: DropdownButtonHideUnderline(
                      child: DropdownButton<int>(
                        value: farm?.id,
                        isExpanded: true,
                        icon: const LucideIcon(LucideIconName.chevronDown, size: 16, color: AppTheme.textMain),
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: AppTheme.textMain),
                        items: _allFarms.map((f) => DropdownMenuItem<int>(
                          value: f.id,
                          child: Text('${f.name} (${_formatArea(f.area)})', overflow: TextOverflow.ellipsis),
                        )).toList(),
                        onChanged: (farmId) {
                          if (farmId != null) {
                            final target = _allFarms.firstWhere((f) => f.id == farmId, orElse: () => _allFarms.first);
                            _switchFarm(target);
                          }
                        },
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],

          InteractiveGisMapWidget(
            farms: farm != null ? [farm] : _allFarms,
            allFarms: _allFarms,
            plants: _farmPlants,
            height: 340,
            onFarmChanged: (selectedFarm) {
              _switchFarm(selectedFarm);
            },
          ),
          const SizedBox(height: 16),

          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppTheme.grayBorder),
              boxShadow: [
                BoxShadow(color: Colors.black.withOpacity(0.02), blurRadius: 6, offset: const Offset(0, 2)),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'HỒ SƠ MÃ SỐ VÙNG TRỒNG · TIÊU CHUẨN VIETGAP',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.textMuted, letterSpacing: 0.5),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: const Color(0xFFECFDF5),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFA7F3D0)),
                      ),
                      child: const Text('Chuẩn VietGAP', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.bold, color: Color(0xFF059669))),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                _infoRow('Tên Trang Trại', farm?.name ?? 'Vườn Nông hộ'),
                _infoRow('Đại diện nông hộ', ownerName),
                _infoRow('Quy Mô Diện Tích', _formatArea(farm?.area)),
                _infoRow('Tổng Số Cây Quản Lý', '${_farmPlants.length} cây'),
                _infoRow('Địa Điểm', farm?.description ?? 'Cư M\'gar, Đắk Lắk'),
                _infoRow('Tọa Độ Vệ Tinh', farm?.latitude != null ? '${farm!.latitude!.toStringAsFixed(4)}, ${farm.longitude!.toStringAsFixed(4)}' : '12.6800, 108.0300'),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildIotSensorsTab() {
    final farmId = _currentFarm?.id ?? widget.farm?.id ?? 1;
    final Widget? webViewWidget =
        (_iotData != null &&
                _iotWebViewController != null &&
                _isEmbeddableIotPage(_iotData!) &&
                !_webViewFallback &&
                !_preferTelemetryView)
            ? WebViewWidget(
                controller: _iotWebViewController!,
                gestureRecognizers: <Factory<OneSequenceGestureRecognizer>>{
                  Factory<OneSequenceGestureRecognizer>(
                    () => EagerGestureRecognizer(),
                  ),
                },
              )
            : null;

    final dynamic rawNormalizedReadings = _iotData?['normalized_readings'];
    final List<Map<String, dynamic>> normalizedReadings =
        rawNormalizedReadings is List
            ? rawNormalizedReadings
                .whereType<Map>()
                .map((item) => Map<String, dynamic>.from(item))
                .toList()
            : <Map<String, dynamic>>[];
    final String translatedTitle =
        AppLocalizations.translate('iot_empty_title');
    final String emptyTitle = translatedTitle == 'iot_empty_title'
        ? _emptyDeviceTitleFallback
        : translatedTitle;
    final String translatedContact =
        AppLocalizations.translate('iot_contact_tech_btn');
    final String contactTechLabel =
        translatedContact == 'iot_contact_tech_btn'
            ? _contactTechButtonFallback
            : translatedContact;

    return FarmIoTPanel(
      iotData: _iotData,
      isLoading: _isIotLoading,
      isRefreshing: _isIotRefreshing,
      iotError: _iotError,
      webViewFallback: _webViewFallback,
      webViewErrorReason: _webViewErrorReason,
      preferTelemetryView: _preferTelemetryView,
      selectedSoilDepth: _selectedSoilDepth,
      webViewWidget: webViewWidget,
      emptyTitle: emptyTitle,
      contactTechLabel: contactTechLabel,
      normalizedReadings: normalizedReadings.isEmpty
          ? const <Map<String, dynamic>>[]
          : normalizedReadings,
      onRefresh: () => _loadIoTData(farmId, forceRefresh: true),
      onContactSupport: _callTechnicalSupport,
      onRetryWebView: _retryIotWebView,
      onToggleViewMode: (bool showTelemetry) {
        setState(() {
          _preferTelemetryView = showTelemetry;
        });
      },
      onSelectSoilDepth: _onSelectDepth,
    );
  }

  Widget _buildWeatherTab() {
    final forecast = _realWeatherForecast;
    final lat = _currentFarm?.latitude ?? 12.68;
    final lng = _currentFarm?.longitude ?? 108.03;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF0284C7), Color(0xFF0369A1)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(16),
              boxShadow: [
                BoxShadow(color: const Color(0xFF0284C7).withOpacity(0.2), blurRadius: 10, offset: const Offset(0, 4)),
              ],
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: Colors.white.withOpacity(0.2),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.cloud_sync_rounded, color: Colors.white, size: 26),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Dự Báo Thời Tiết 6 Ngày Tới (API Thật)',
                        style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        'Tọa độ GPS trang trại: ${lat.toStringAsFixed(4)}, ${lng.toStringAsFixed(4)}',
                        style: const TextStyle(color: Colors.white70, fontSize: 11),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          ...forecast.map((item) {
            final dayName = item['day_name'] ?? 'Hôm nay';
            final dateStr = item['date_formatted'] ?? '';
            final tempRange = item['temp_range'] ?? '25°C - 33°C';
            final rainProb = item['rain_prob'] ?? 20;
            final hum = item['humidity'] ?? 70;
            final wind = item['wind_speed'] ?? 12;
            final iconEmoji = item['icon'] ?? '☀️';
            final condition = item['condition'] ?? 'Nắng ấm';
            final advice = item['advice'] ?? 'Khuyến nghị canh tác.';
            final color = Color(item['color_val'] ?? 0xFF10B981);

            return Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFE2E8F0)),
                boxShadow: [
                  BoxShadow(color: Colors.black.withOpacity(0.02), blurRadius: 6, offset: const Offset(0, 2)),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Text(iconEmoji, style: const TextStyle(fontSize: 22)),
                          const SizedBox(width: 8),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '$dayName · $dateStr',
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                              ),
                              Text(
                                condition,
                                style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color),
                              ),
                            ],
                          ),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF1F5F9),
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: const Color(0xFFCBD5E1)),
                        ),
                        child: Text(
                          tempRange,
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      _weatherMicroBadge(Icons.water_drop_outlined, 'Mưa: $rainProb%', Colors.blue),
                      const SizedBox(width: 8),
                      _weatherMicroBadge(Icons.waves_rounded, 'Độ ẩm: $hum%', Colors.teal),
                      const SizedBox(width: 8),
                      _weatherMicroBadge(Icons.air_rounded, 'Gió: $wind km/h', Colors.indigo),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: color.withOpacity(0.06),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: color.withOpacity(0.2)),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.lightbulb_outline_rounded, size: 16, color: color),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            advice,
                            style: TextStyle(fontSize: 11.5, color: color, fontWeight: FontWeight.w600, height: 1.35),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            );
          }).toList(),
        ],
      ),
    );
  }

  Widget _weatherMicroBadge(IconData icon, String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withOpacity(0.08),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12, color: color),
          const SizedBox(width: 4),
          Text(label, style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.bold, color: color)),
        ],
      ),
    );
  }

  Widget _buildPlantsAndLogsTab() {
    final plantFilters = <SmartFilterOption<Plant>>[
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
        key: 'attention',
        label: 'Cần chú ý / Bệnh',
        predicate: (p) {
          final h = normalizeVietnameseSearch(p.healthStatus);
          return h.contains('chu y') || h.contains('theo doi') || h.contains('benh');
        },
      ),
    ];
    final plantCounts = computeSmartFilterCounts<Plant>(_farmPlants, plantFilters);
    final activePlantFilter =
        plantFilters.where((f) => f.key == _plantFilterKey).firstOrNull;
    final plantPageResult = queryAndPaginate<Plant>(
      items: _farmPlants,
      query: _plantSearchQuery,
      searchFields: (p) => [p.displayName, p.treeCode, p.plantType, p.plantVariety, p.location, p.healthStatus],
      filterPredicate: activePlantFilter?.predicate,
      page: _plantPage,
      pageSize: kDefaultSmartPageSize,
    );
    final filteredPlants = plantPageResult.pageItems;

    final logFilters = <SmartFilterOption<PlantLog>>[
      SmartFilterOption<PlantLog>(key: 'all', label: 'Tất cả', predicate: (_) => true),
      SmartFilterOption<PlantLog>(
        key: 'water',
        label: 'Tưới nước',
        predicate: (l) => normalizeVietnameseSearch(l.logType).contains('tuoi'),
      ),
      SmartFilterOption<PlantLog>(
        key: 'fert',
        label: 'Bón phân',
        predicate: (l) => normalizeVietnameseSearch(l.logType).contains('phan'),
      ),
      SmartFilterOption<PlantLog>(
        key: 'spray',
        label: 'Phun thuốc',
        predicate: (l) {
          final t = normalizeVietnameseSearch(l.logType);
          return t.contains('thuoc') || t.contains('phun');
        },
      ),
      SmartFilterOption<PlantLog>(
        key: 'harvest',
        label: 'Thu hoạch',
        predicate: (l) => normalizeVietnameseSearch(l.logType).contains('thu hoach'),
      ),
    ];
    final logCounts = computeSmartFilterCounts<PlantLog>(_farmLogs, logFilters);
    final activeLogFilter =
        logFilters.where((f) => f.key == _logFilterKey).firstOrNull;
    final logPageResult = queryAndPaginate<PlantLog>(
      items: _farmLogs,
      query: _logSearchQuery,
      searchFields: (l) => [l.logType, l.note, l.treeCode, l.operatorName, l.creatorName, l.logDate],
      filterPredicate: activeLogFilter?.predicate,
      page: _logPage,
      pageSize: kDefaultSmartPageSize,
    );

    final healthyCount = _farmPlants.where((p) => p.healthStatus.toLowerCase().contains('tốt')).length;
    final attentionCount = _farmPlants.where((p) => p.healthStatus.toLowerCase().contains('chú ý') || p.healthStatus.toLowerCase().contains('bệnh')).length;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppTheme.grayBorder),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Cây Quản Lý', style: TextStyle(fontSize: 11, color: AppTheme.textMuted)),
                      const SizedBox(height: 2),
                      Text('${_farmPlants.length} cây', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppTheme.textMain)),
                    ],
                  ),
                ),
                Container(width: 1, height: 30, color: AppTheme.grayBorder),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Khỏe Mạnh', style: TextStyle(fontSize: 11, color: AppTheme.textMuted)),
                      const SizedBox(height: 2),
                      Text('$healthyCount cây', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppTheme.greenDark)),
                    ],
                  ),
                ),
                Container(width: 1, height: 30, color: AppTheme.grayBorder),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Cần Chăm Sóc', style: TextStyle(fontSize: 11, color: AppTheme.textMuted)),
                      const SizedBox(height: 2),
                      Text('$attentionCount cây', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: attentionCount > 0 ? AppTheme.amber : AppTheme.green)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          SizedBox(
            width: double.infinity,
            height: 46,
            child: ElevatedButton.icon(
              onPressed: _openQuickCareLog,
              icon: const Icon(Icons.edit_note_rounded, size: 20),
              label: const Text('GHI NHẬT KÝ CHO VƯỜN NÀY (1-CHẠM)', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.greenDark,
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
          ),
          const SizedBox(height: 18),

          SmartSearchFilterBar(
            controller: _plantSearchController,
            query: _plantSearchQuery,
            hintText: 'Tìm theo mã cây, giống, vị trí...',
            filters: [
              for (final f in plantFilters)
                SmartFilterChipItem(key: f.key, label: f.label, count: plantCounts[f.key] ?? 0),
            ],
            selectedFilterKey: _plantFilterKey,
            onQueryChanged: (val) => setState(() {
              _plantSearchQuery = val;
              _plantPage = 1;
            }),
            onFilterChanged: (k) => setState(() {
              _plantFilterKey = k;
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
          const SizedBox(height: 16),

          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  'DANH SÁCH CÂY TRỒNG (${plantPageResult.totalItems})',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.textMuted, letterSpacing: 0.8),
                ),
              ),
              TextButton(
                onPressed: _farmPlants.isEmpty
                    ? null
                    : () => openSmartListDetailModal<Plant>(
                          context: context,
                          title: 'Chi tiết cây trồng',
                          items: _farmPlants,
                          searchFields: (p) => [p.displayName, p.treeCode, p.plantType, p.plantVariety, p.location, p.healthStatus],
                          filters: plantFilters,
                          initialFilterKey: _plantFilterKey,
                          initialQuery: _plantSearchQuery,
                          itemBuilder: (_, plant) => PlantCard(
                            plant: plant,
                            onTap: () => Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => PlantDetailPage(plant: plant)),
                            ),
                          ),
                        ),
                style: TextButton.styleFrom(
                  foregroundColor: AppTheme.greenDark,
                  minimumSize: const Size(48, 36),
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                child: const Text('Xem chi tiết', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
              ),
            ],
          ),
          const SizedBox(height: 8),

          if (filteredPlants.isEmpty)
            Container(
              padding: const EdgeInsets.all(20),
              alignment: Alignment.center,
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppTheme.grayBorder)),
              child: const Text('Không tìm thấy cây nào phù hợp.', style: TextStyle(color: AppTheme.textMuted, fontSize: 13)),
            )
          else ...[
            ListView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: filteredPlants.length,
              itemBuilder: (ctx, idx) {
                final plant = filteredPlants[idx];
                return PlantCard(
                  plant: plant,
                  onTap: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => PlantDetailPage(plant: plant)),
                    );
                  },
                  onLogTap: () {
                    showModalBottomSheet(
                      context: context,
                      isScrollControlled: true,
                      backgroundColor: Colors.transparent,
                      builder: (_) => LogEditDialog(
                        plantIds: [plant.id],
                        farmName: _currentFarm?.name ?? plant.plantType,
                        onLogSaved: _loadInitialData,
                      ),
                    );
                  },
                );
              },
            ),
            const SizedBox(height: 6),
            SmartPaginationBar(
              pageResult: plantPageResult,
              onPageChanged: (p) => setState(() => _plantPage = p),
            ),
          ],

          const SizedBox(height: 24),

          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Expanded(
                child: Text(
                  'LỊCH SỬ CANH TÁC & CHĂM SÓC GẦN ĐÂY',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.textMuted, letterSpacing: 0.8),
                ),
              ),
              Text('${logPageResult.totalItems} bản ghi', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.greenDark)),
            ],
          ),
          const SizedBox(height: 8),
          if (_farmLogs.isNotEmpty) ...[
            SmartSearchFilterBar(
              controller: _logSearchController,
              query: _logSearchQuery,
              hintText: 'Tìm nhật ký, mã cây, ghi chú, người thực hiện...',
              filters: [
                for (final f in logFilters)
                  SmartFilterChipItem(key: f.key, label: f.label, count: logCounts[f.key] ?? 0),
              ],
              selectedFilterKey: _logFilterKey,
              onQueryChanged: (val) => setState(() {
                _logSearchQuery = val;
                _logPage = 1;
              }),
              onFilterChanged: (k) => setState(() {
                _logFilterKey = k;
                _logPage = 1;
              }),
              onReset: () {
                _logSearchController.clear();
                setState(() {
                  _logSearchQuery = '';
                  _logFilterKey = 'all';
                  _logPage = 1;
                });
              },
            ),
            const SizedBox(height: 8),
          ],

          if (logPageResult.pageItems.isEmpty)
            Container(
              padding: const EdgeInsets.all(20),
              alignment: Alignment.center,
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppTheme.grayBorder)),
              child: const Text('Chưa có nhật ký canh tác phù hợp.', style: TextStyle(color: AppTheme.textMuted, fontSize: 13)),
            )
          else ...[
            ListView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: logPageResult.pageItems.length,
              itemBuilder: (ctx, idx) {
                final log = logPageResult.pageItems[idx];
                Color badgeBg = const Color(0xFFF1F5F9);
                Color badgeText = const Color(0xFF475569);
                IconData logIcon = Icons.edit_note_rounded;

                final lType = log.logType.toLowerCase();
                if (lType.contains('tưới')) {
                  badgeBg = const Color(0xFFEFF6FF);
                  badgeText = const Color(0xFF2563EB);
                  logIcon = Icons.water_drop_rounded;
                } else if (lType.contains('phân')) {
                  badgeBg = const Color(0xFFECFDF5);
                  badgeText = const Color(0xFF059669);
                  logIcon = Icons.eco_rounded;
                } else if (lType.contains('thuốc') || lType.contains('phun')) {
                  badgeBg = const Color(0xFFFEF2F2);
                  badgeText = const Color(0xFFDC2626);
                  logIcon = Icons.medication_rounded;
                } else if (lType.contains('tỉa') || lType.contains('cắt')) {
                  badgeBg = const Color(0xFFFFFBEB);
                  badgeText = const Color(0xFFD97706);
                  logIcon = Icons.content_cut_rounded;
                } else if (lType.contains('thu hoạch')) {
                  badgeBg = const Color(0xFFFAF5FF);
                  badgeText = const Color(0xFF7C3AED);
                  logIcon = Icons.agriculture_rounded;
                }

                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppTheme.grayBorder),
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(color: badgeBg, borderRadius: BorderRadius.circular(10)),
                        child: Icon(logIcon, color: badgeText, size: 20),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  log.logType,
                                  style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13.5, color: Color(0xFF0F172A)),
                                ),
                                Text(
                                  log.logDate ?? '',
                                  style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8)),
                                ),
                              ],
                            ),
                            if (log.note != null && log.note!.isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                log.note!,
                                style: const TextStyle(fontSize: 12, color: AppTheme.textMuted),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                            const SizedBox(height: 2),
                            Text(
                              'Cây #${log.treeCode ?? log.plantId} · Người thực hiện: ${log.operatorName ?? log.creatorName ?? "Nông hộ"}',
                              style: const TextStyle(fontSize: 11, color: Color(0xFF64748B)),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
            const SizedBox(height: 6),
            SmartPaginationBar(
              pageResult: logPageResult,
              onPageChanged: (p) => setState(() => _logPage = p),
            ),
          ],
        ],
      ),
    );
  }

  Widget _infoRow(String label, String val) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: AppTheme.textMuted, fontSize: 12.5)),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              val,
              textAlign: TextAlign.end,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12.5, color: Color(0xFF0F172A)),
            ),
          ),
        ],
      ),
    );
  }
}

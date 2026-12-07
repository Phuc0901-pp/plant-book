import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/farm.dart';
import '../../services/api_service.dart';
import '../farm_detail_page.dart';
import 'admin_farm_map_page.dart';

class AdminGisPage extends StatefulWidget {
  const AdminGisPage({super.key});

  @override
  State<AdminGisPage> createState() => _AdminGisPageState();
}

class _AdminGisPageState extends State<AdminGisPage> {
  final ApiService _apiService = ApiService();
  bool _isLoading = true;
  String? _errorMessage;
  List<Farm> _farms = [];
  String _selectedLayer = 'polygon';

  static const List<String> _layerKeys = ['polygon', 'contour', 'satellite'];
  static const List<String> _layerLabels = [
    'Ranh giới Đa giác',
    'Bình độ 1m DEM',
    'Ảnh Vệ tinh',
  ];

  @override
  void initState() {
    super.initState();
    _loadGisFarms();
  }

  Future<void> _loadGisFarms() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final list = await _apiService.fetchFarms();
      if (!mounted) return;
      setState(() {
        _farms = list;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Không thể tải dữ liệu vùng trồng GIS. Vui lòng thử lại.';
        _isLoading = false;
      });
    }
  }

  double get _totalAreaHa {
    double totalM2 = 0;
    for (final f in _farms) {
      totalM2 += (f.area ?? 0);
    }
    return totalM2 > 1000 ? totalM2 / 10000 : totalM2;
  }

  String _formatArea(double? area) {
    if (area == null || area == 0) return '0 ha';
    if (area >= 10000) {
      return '${(area / 10000).toStringAsFixed(2)} ha';
    } else if (area >= 1000) {
      return '${(area / 10000).toStringAsFixed(3)} ha';
    }
    return '${area.toStringAsFixed(0)} m²';
  }

  String get _layerDescription {
    switch (_selectedLayer) {
      case 'contour':
        return 'Lớp bình độ 1m DEM đang kích hoạt · Chuẩn cao độ 3D';
      case 'satellite':
        return 'Lớp ảnh vệ tinh toàn cảnh đang kích hoạt · Độ phân giải cao';
      case 'polygon':
      default:
        return 'Lớp ranh giới đa giác đang kích hoạt · Chuẩn Mapbox GIS';
    }
  }

  IconData get _layerIcon {
    switch (_selectedLayer) {
      case 'contour':
        return Icons.terrain_rounded;
      case 'satellite':
        return Icons.satellite_alt_rounded;
      case 'polygon':
      default:
        return Icons.polyline_rounded;
    }
  }

  @override
  Widget build(BuildContext context) {
    final int selectedLayerIndex = _layerKeys.indexOf(_selectedLayer).clamp(0, 2);
    final String formattedArea = _totalAreaHa >= 1
        ? _totalAreaHa.toStringAsFixed(1)
        : _totalAreaHa.toStringAsFixed(2);

    return AdminScaffold(
      title: 'Bản Đồ GIS & Vùng Trồng',
      subtitle: 'Giám sát ranh giới · Mã số PUC & VietGAP',
      activeRoute: 'gis',
      onRefresh: _loadGisFarms,
      actions: [
        IconButton(
          icon: const Icon(Icons.map_rounded),
          tooltip: 'Mở bản đồ GIS toàn quốc',
          onPressed: () {
            Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const AdminFarmMapPage()),
            );
          },
        ),
      ],
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang kết nối vệ tinh Mapbox GIS...')
          : _errorMessage != null
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadGisFarms,
                )
              : Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AdminTokens.sp16,
                        AdminTokens.sp16,
                        AdminTokens.sp16,
                        AdminTokens.sp8,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: LucianMetricCard(
                                  label: 'Tổng vùng trồng',
                                  value: _farms.length,
                                  unit: 'vùng',
                                  icon: Icons.home_work_rounded,
                                  accentColor: AdminTokens.brand,
                                  subtitle: 'Đã đồng bộ GIS',
                                ),
                              ),
                              const SizedBox(width: AdminTokens.sp12),
                              Expanded(
                                child: LucianMetricCard(
                                  label: 'Quy mô ước tính',
                                  value: _totalAreaHa.round(),
                                  formattedValue: formattedArea,
                                  unit: 'ha',
                                  icon: Icons.aspect_ratio_rounded,
                                  accentColor: AdminTokens.info,
                                  subtitle: 'Vệ tinh GPS 3D',
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          LucianSlidingTabs(
                            tabs: _layerLabels,
                            selectedIndex: selectedLayerIndex,
                            onChanged: (idx) {
                              setState(() {
                                _selectedLayer = _layerKeys[idx];
                              });
                            },
                          ),
                          const SizedBox(height: AdminTokens.sp8),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: AdminTokens.sp12,
                              vertical: AdminTokens.sp8,
                            ),
                            decoration: AdminTokens.cardDecoration(
                              backgroundColor: AdminTokens.surface,
                              radius: AdminTokens.rMd,
                              withShadow: false,
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  _layerIcon,
                                  size: 16,
                                  color: AdminTokens.brandDark,
                                ),
                                const SizedBox(width: AdminTokens.sp8),
                                Expanded(
                                  child: Text(
                                    _layerDescription,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: AdminTokens.inkSecondary,
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          AdminSectionHeader(
                            title: 'Danh sách trang trại',
                            count: _farms.length,
                            actionLabel: 'Bản đồ',
                            actionIcon: Icons.map_rounded,
                            onAction: () {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => const AdminFarmMapPage(),
                                ),
                              );
                            },
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: _farms.isEmpty
                          ? LucianEmptyState(
                              icon: Icons.map_outlined,
                              title: 'Chưa có dữ liệu trang trại GIS',
                              subtitle:
                                  'Danh sách vùng trồng và tọa độ ranh giới sẽ hiển thị tại đây sau khi được đồng bộ.',
                              actionLabel: 'Tải lại',
                              actionIcon: Icons.refresh_rounded,
                              onAction: _loadGisFarms,
                            )
                          : ListView.builder(
                              padding: const EdgeInsets.fromLTRB(
                                AdminTokens.sp16,
                                AdminTokens.sp4,
                                AdminTokens.sp16,
                                AdminTokens.sp16,
                              ),
                              itemCount: _farms.length,
                              itemBuilder: (context, idx) {
                                final f = _farms[idx];
                                final bool hasPuc =
                                    (f.pucCode != null && f.pucCode!.isNotEmpty) ||
                                        (f.description?.contains('PUC') == true);

                                return Container(
                                  key: ValueKey('gis_farm_${f.id}'),
                                  margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
                                  decoration: AdminTokens.cardDecoration(
                                    radius: AdminTokens.rLg,
                                  ),
                                  child: Material(
                                    color: Colors.transparent,
                                    borderRadius: BorderRadius.circular(AdminTokens.rLg),
                                    child: InkWell(
                                      borderRadius: BorderRadius.circular(AdminTokens.rLg),
                                      onTap: () {
                                        Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (_) => FarmDetailPage(farm: f),
                                          ),
                                        );
                                      },
                                      child: Padding(
                                        padding: const EdgeInsets.all(AdminTokens.sp16),
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Container(
                                                  width: 40,
                                                  height: 40,
                                                  decoration: BoxDecoration(
                                                    color: AdminTokens.brandSoft,
                                                    borderRadius: BorderRadius.circular(AdminTokens.rMd),
                                                    border: Border.all(color: AdminTokens.brandBorder),
                                                  ),
                                                  alignment: Alignment.center,
                                                  child: const Icon(
                                                    Icons.location_on_rounded,
                                                    color: AdminTokens.brand,
                                                    size: 20,
                                                  ),
                                                ),
                                                const SizedBox(width: AdminTokens.sp12),
                                                Expanded(
                                                  child: Column(
                                                    crossAxisAlignment: CrossAxisAlignment.start,
                                                    children: [
                                                      Text(
                                                        f.name,
                                                        style: const TextStyle(
                                                          fontWeight: FontWeight.w700,
                                                          fontSize: 15,
                                                          color: AdminTokens.ink,
                                                        ),
                                                        maxLines: 1,
                                                        overflow: TextOverflow.ellipsis,
                                                      ),
                                                      const SizedBox(height: AdminTokens.sp4),
                                                      Text(
                                                        f.description ?? 'Trang trại Nông nghiệp số',
                                                        style: const TextStyle(
                                                          fontSize: 12.5,
                                                          color: AdminTokens.inkSubtle,
                                                        ),
                                                        maxLines: 1,
                                                        overflow: TextOverflow.ellipsis,
                                                      ),
                                                    ],
                                                  ),
                                                ),
                                                const SizedBox(width: AdminTokens.sp8),
                                                Container(
                                                  padding: const EdgeInsets.symmetric(
                                                    horizontal: 10,
                                                    vertical: 5,
                                                  ),
                                                  decoration: BoxDecoration(
                                                    color: AdminTokens.surfaceMuted,
                                                    borderRadius: BorderRadius.circular(AdminTokens.rSm),
                                                    border: Border.all(color: AdminTokens.borderStrong),
                                                  ),
                                                  child: Text(
                                                    _formatArea(f.area),
                                                    style: const TextStyle(
                                                      fontWeight: FontWeight.w700,
                                                      fontSize: 12,
                                                      color: AdminTokens.ink,
                                                      fontFeatures: [FontFeature.tabularFigures()],
                                                    ),
                                                  ),
                                                ),
                                              ],
                                            ),
                                            const SizedBox(height: AdminTokens.sp12),
                                            const Divider(height: 1, color: AdminTokens.border),
                                            const SizedBox(height: AdminTokens.sp12),
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: Align(
                                                    alignment: Alignment.centerLeft,
                                                    child: LucianStatusPill(
                                                      label: hasPuc
                                                          ? 'Đã cấp Mã PUC'
                                                          : 'Định vị GPS Chuẩn',
                                                      icon: hasPuc
                                                          ? Icons.verified_rounded
                                                          : Icons.gps_fixed_rounded,
                                                      color: AdminTokens.brandDark,
                                                      backgroundColor: AdminTokens.brandSoft,
                                                      borderColor: AdminTokens.brandBorder,
                                                    ),
                                                  ),
                                                ),
                                                const SizedBox(width: AdminTokens.sp8),
                                                const Row(
                                                  mainAxisSize: MainAxisSize.min,
                                                  children: [
                                                    Text(
                                                      'Xem chi tiết',
                                                      style: TextStyle(
                                                        fontSize: 12.5,
                                                        fontWeight: FontWeight.w700,
                                                        color: AdminTokens.brandDark,
                                                      ),
                                                    ),
                                                    SizedBox(width: AdminTokens.sp4),
                                                    Icon(
                                                      Icons.arrow_forward_rounded,
                                                      size: 15,
                                                      color: AdminTokens.brandDark,
                                                    ),
                                                  ],
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                    ),
                  ],
                ),
    );
  }
}

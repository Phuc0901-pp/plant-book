import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/interactive_gis_map_widget.dart';
import '../../components/loading_indicator.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/farm.dart';
import '../../models/plant.dart';
import '../../services/api_service.dart';
import '../farm_detail_page.dart';

class AdminFarmMapPage extends StatefulWidget {
  const AdminFarmMapPage({super.key});

  @override
  State<AdminFarmMapPage> createState() => _AdminFarmMapPageState();
}

class _AdminFarmMapPageState extends State<AdminFarmMapPage> {
  final ApiService _apiService = ApiService();
  bool _isLoading = true;
  String? _errorMessage;
  int _viewMode = 0;
  List<Farm> _farms = [];
  List<Plant> _plants = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final results = await Future.wait<dynamic>([
        _apiService.fetchFarms(),
        _apiService.fetchPlants(),
      ]);
      if (!mounted) return;
      setState(() {
        _farms = results[0] as List<Farm>;
        _plants = results[1] as List<Plant>;
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Không thể tải dữ liệu bản đồ GIS. Vui lòng thử lại.';
        _isLoading = false;
      });
    }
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

  @override
  Widget build(BuildContext context) {
    return AdminScaffold(
      title: 'Bản đồ GIS Toàn quốc',
      subtitle: '${_farms.length} Trang trại · ${_plants.length} Cây trồng định vị',
      activeRoute: 'gis',
      showDrawer: false,
      onRefresh: _loadData,
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải bản đồ ranh giới GIS & Vệ tinh...')
          : _errorMessage != null
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadData,
                )
              : Column(
                  children: [
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                        horizontal: AdminTokens.sp16,
                        vertical: AdminTokens.sp12,
                      ),
                      decoration: const BoxDecoration(
                        color: AdminTokens.surface,
                        border: Border(
                          bottom: BorderSide(color: AdminTokens.border, width: 1),
                        ),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: LucianSlidingTabs(
                              tabs: const ['Bản đồ GIS', 'Danh sách'],
                              selectedIndex: _viewMode,
                              onChanged: (idx) => setState(() => _viewMode = idx),
                            ),
                          ),
                          const SizedBox(width: AdminTokens.sp12),
                          LucianStatusPill(
                            label: '${_farms.length} vùng',
                            icon: Icons.layers_rounded,
                            color: AdminTokens.brandDark,
                            backgroundColor: AdminTokens.brandSoft,
                            borderColor: AdminTokens.brandBorder,
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: _viewMode == 0
                          ? Padding(
                              padding: const EdgeInsets.all(AdminTokens.sp12),
                              child: InteractiveGisMapWidget(
                                farms: _farms,
                                plants: _plants,
                                height: double.infinity,
                              ),
                            )
                          : _farms.isEmpty
                              ? LucianEmptyState(
                                  icon: Icons.home_work_outlined,
                                  title: 'Chưa có trang trại nào',
                                  subtitle:
                                      'Thêm trang trại mới để hiển thị vị trí và ranh giới trên bản đồ GIS.',
                                  actionLabel: 'Tải lại',
                                  actionIcon: Icons.refresh_rounded,
                                  onAction: _loadData,
                                )
                              : ListView.builder(
                                  padding: const EdgeInsets.all(AdminTokens.sp16),
                                  itemCount: _farms.length,
                                  itemBuilder: (context, idx) {
                                    final farm = _farms[idx];
                                    return Container(
                                      key: ValueKey('farm_map_${farm.id}'),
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
                                                builder: (_) => FarmDetailPage(farm: farm),
                                              ),
                                            );
                                          },
                                          child: Padding(
                                            padding: const EdgeInsets.all(AdminTokens.sp16),
                                            child: Row(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Container(
                                                  width: 44,
                                                  height: 44,
                                                  decoration: BoxDecoration(
                                                    color: AdminTokens.brandSoft,
                                                    borderRadius: BorderRadius.circular(AdminTokens.rMd),
                                                    border: Border.all(color: AdminTokens.brandBorder),
                                                  ),
                                                  alignment: Alignment.center,
                                                  child: const Icon(
                                                    Icons.location_on_rounded,
                                                    color: AdminTokens.brand,
                                                    size: 22,
                                                  ),
                                                ),
                                                const SizedBox(width: AdminTokens.sp12),
                                                Expanded(
                                                  child: Column(
                                                    crossAxisAlignment: CrossAxisAlignment.start,
                                                    children: [
                                                      Text(
                                                        farm.name,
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
                                                        farm.description ?? 'Trang trại chuẩn VietGAP',
                                                        style: const TextStyle(
                                                          fontSize: 12.5,
                                                          color: AdminTokens.inkSubtle,
                                                        ),
                                                        maxLines: 1,
                                                        overflow: TextOverflow.ellipsis,
                                                      ),
                                                      const SizedBox(height: AdminTokens.sp8),
                                                      Wrap(
                                                        spacing: AdminTokens.sp8,
                                                        runSpacing: AdminTokens.sp4,
                                                        children: [
                                                          LucianStatusPill(
                                                            label: _formatArea(farm.area),
                                                            icon: Icons.aspect_ratio_rounded,
                                                            color: AdminTokens.info,
                                                            backgroundColor: AdminTokens.infoSoft,
                                                            borderColor: AdminTokens.infoBorder,
                                                          ),
                                                          LucianStatusPill(
                                                            label: '${farm.plantCount ?? 0} cây',
                                                            icon: Icons.eco_rounded,
                                                            color: AdminTokens.brandDark,
                                                            backgroundColor: AdminTokens.brandSoft,
                                                            borderColor: AdminTokens.brandBorder,
                                                          ),
                                                        ],
                                                      ),
                                                    ],
                                                  ),
                                                ),
                                                const SizedBox(width: AdminTokens.sp8),
                                                const Icon(
                                                  Icons.chevron_right_rounded,
                                                  color: AdminTokens.inkSubtle,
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

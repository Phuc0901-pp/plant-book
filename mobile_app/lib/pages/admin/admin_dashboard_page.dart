import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/constants/app_constants.dart';
import '../../core/state/app_state_and_concepts.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/farm.dart';
import '../../models/plant.dart';
import '../../services/api_service.dart';
import '../../services/notification_service.dart';
import '../../services/websocket_service.dart';
import '../alerts_page.dart';
import '../dashboard_page.dart';
import '../login_page.dart';
import 'admin_audit_logs_page.dart';
import 'admin_cost_page.dart';
import 'admin_database_page.dart';
import 'admin_device_page.dart';
import 'admin_gis_page.dart';
import 'admin_media_page.dart';
import 'admin_nfc_inventory_page.dart';
import 'admin_plant_page.dart';
import 'admin_schema_page.dart';
import 'admin_user_page.dart';

class AdminDashboardPage extends StatefulWidget {
  const AdminDashboardPage({super.key});

  @override
  State<AdminDashboardPage> createState() => _AdminDashboardPageState();
}

class _AdminDashboardPageState extends State<AdminDashboardPage> {
  final ApiService _apiService = ApiService();
  bool _isLoading = true;
  String? _errorMessage;
  int _activeTabIndex = 0;

  int _totalPlants = 0;
  int _healthyPlants = 0;
  int _watchPlants = 0;
  int _totalFarms = 0;
  int _totalUsers = 0;
  int _totalDevices = 0;
  int _totalCropTypes = 0;

  List<Plant> _plants = [];
  List<Farm> _farms = [];
  Map<String, int> _cropCounts = {};
  Map<String, int> _cropHealthyCounts = {};
  Farm? _selectedFarmForPreview;

  @override
  void initState() {
    super.initState();
    _loadMetrics();
    WebSocketService().connect();
    NotificationService().init();
  }

  Future<void> _loadMetrics() async {
    if (!mounted) return;
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final results = await Future.wait<dynamic>([
        _apiService.fetchPlants(),
        _apiService.fetchFarms(),
        _apiService.fetchUsers(),
        _apiService.fetchDevices(),
      ]);
      final plants = results[0] as List<Plant>;
      final farms = results[1] as List<Farm>;
      final users = results[2] as List<dynamic>;
      final devices = results[3] as List<dynamic>;

      int healthy = 0;
      int watch = 0;
      final Map<String, int> cropCounts = {};
      final Map<String, int> cropHealthy = {};

      for (final p in plants) {
        final type = p.plantType.trim().isNotEmpty
            ? p.plantType.trim()
            : 'Chưa phân loại';
        cropCounts[type] = (cropCounts[type] ?? 0) + 1;

        if (p.healthStatus == AppConcepts.healthGood) {
          healthy++;
          cropHealthy[type] = (cropHealthy[type] ?? 0) + 1;
        } else if (AppConcepts.isSickOrWatch(p.healthStatus)) {
          watch++;
        }
      }

      AppStateStore().setDashboardSnapshot(farms: farms, plants: plants);

      if (!mounted) return;
      setState(() {
        _plants = plants;
        _farms = farms;
        _totalPlants = plants.length;
        _healthyPlants = healthy;
        _watchPlants = watch;
        _totalFarms = farms.length;
        _totalUsers = users.length;
        _totalDevices = devices.length;
        _cropCounts = cropCounts;
        _cropHealthyCounts = cropHealthy;
        _totalCropTypes = cropCounts.keys.length;
        if (farms.isEmpty) {
          _selectedFarmForPreview = null;
        } else if (_selectedFarmForPreview == null ||
            !farms.any((f) => f.id == _selectedFarmForPreview!.id)) {
          _selectedFarmForPreview = farms.first;
        } else {
          _selectedFarmForPreview = farms.firstWhere(
            (f) => f.id == _selectedFarmForPreview!.id,
            orElse: () => farms.first,
          );
        }
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _errorMessage = 'Không thể đồng bộ dữ liệu điều hành. Vui lòng thử lại.';
      });
    }
  }

  Future<void> _handleLogout() async {
    await _apiService.logout();
    if (!mounted) return;
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(builder: (context) => const LoginPage()),
      (route) => false,
    );
  }

  void _navigateToFarmerView() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => DashboardPage(
          isAdminView: true,
          viewingFarmName: _selectedFarmForPreview?.name ?? 'Tất cả trang trại',
        ),
      ),
    );
  }

  void _openPage(Widget page) {
    Navigator.push(context, MaterialPageRoute(builder: (_) => page));
  }

  IconData _getCropIcon(String cropType) {
    final lower = cropType.toLowerCase();
    if (lower.contains('sầu riêng') || lower.contains('bơ')) {
      return Icons.park_rounded;
    }
    if (lower.contains('cà phê') || lower.contains('coffee')) {
      return Icons.local_cafe_rounded;
    }
    if (lower.contains('ca cao') || lower.contains('cacao')) {
      return Icons.spa_rounded;
    }
    if (lower.contains('bưởi') ||
        lower.contains('cam') ||
        lower.contains('chanh') ||
        lower.contains('xoài') ||
        lower.contains('mít') ||
        lower.contains('chuối')) {
      return Icons.nature_rounded;
    }
    if (lower.contains('tiêu')) {
      return Icons.grain_rounded;
    }
    if (lower.contains('lúa')) {
      return Icons.grass_rounded;
    }
    return Icons.eco_rounded;
  }

  Color _getCropAccent(String cropType) {
    final lower = cropType.toLowerCase();
    if (lower.contains('cà phê') || lower.contains('ca cao')) {
      return const Color(0xFF9A3412);
    }
    if (lower.contains('cam') ||
        lower.contains('bưởi') ||
        lower.contains('xoài')) {
      return AdminTokens.warning;
    }
    if (lower.contains('tiêu')) {
      return AdminTokens.info;
    }
    return AdminTokens.brand;
  }

  @override
  Widget build(BuildContext context) {
    return AdminScaffold(
      title: 'TANBAO AgTech Admin',
      subtitle: 'Admin Console • Sổ Nông VietGAP',
      activeRoute: 'dashboard',
      showDrawer: true,
      onRefresh: _loadMetrics,
      actions: [
        ValueListenableBuilder<int>(
          valueListenable: NotificationService().unreadCount,
          builder: (_, unread, __) {
            return IconButton(
              tooltip: 'Thông báo Quản trị & An ninh',
              onPressed: () => _openPage(const AlertsPage()),
              icon: Stack(
                clipBehavior: Clip.none,
                children: [
                  const Icon(
                    Icons.notifications_none_rounded,
                    size: 22,
                    color: AdminTokens.ink,
                  ),
                  if (unread > 0)
                    Positioned(
                      right: -4,
                      top: -4,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 5,
                          vertical: 1.5,
                        ),
                        decoration: BoxDecoration(
                          color: AdminTokens.danger,
                          borderRadius: BorderRadius.circular(AdminTokens.rFull),
                          border: Border.all(
                            color: AdminTokens.surface,
                            width: 1.5,
                          ),
                        ),
                        child: Text(
                          unread > 99 ? '99+' : '$unread',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 9,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            );
          },
        ),
        IconButton(
          icon: const Icon(
            Icons.logout_rounded,
            size: 20,
            color: AdminTokens.inkMuted,
          ),
          tooltip: 'Đăng xuất',
          onPressed: _handleLogout,
        ),
        const SizedBox(width: AdminTokens.sp4),
      ],
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang kết nối Cockpit điều hành...')
          : (_errorMessage != null && _plants.isEmpty && _farms.isEmpty)
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadMetrics,
                )
              : RefreshIndicator(
                  color: AdminTokens.brand,
                  onRefresh: _loadMetrics,
                  child: SingleChildScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(
                      AdminTokens.sp16,
                      AdminTokens.sp16,
                      AdminTokens.sp16,
                      AdminTokens.sp24,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _buildWelcomeSummaryCard(),
                        const SizedBox(height: AdminTokens.sp16),
                        LucianSlidingTabs(
                          tabs: const [
                            'Tổng quan',
                            'Giống cây',
                            'Công cụ Quản trị',
                          ],
                          selectedIndex: _activeTabIndex,
                          onChanged: (idx) {
                            setState(() => _activeTabIndex = idx);
                          },
                        ),
                        const SizedBox(height: AdminTokens.sp16),
                        if (_activeTabIndex == 0) _buildOverviewTab(),
                        if (_activeTabIndex == 1) _buildCropsTab(),
                        if (_activeTabIndex == 2) _buildAdminToolsTab(),
                        const SizedBox(height: AdminTokens.sp24),
                        _buildFooter(),
                      ],
                    ),
                  ),
                ),
    );
  }

  Widget _buildWelcomeSummaryCard() {
    final Farm? dropdownValue = _farms.isEmpty
        ? null
        : (_farms.any((f) => f.id == _selectedFarmForPreview?.id)
            ? _selectedFarmForPreview
            : _farms.first);

    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp16),
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: AdminTokens.brandSoft,
                      borderRadius: BorderRadius.circular(AdminTokens.rFull),
                      border: Border.all(
                        color: AdminTokens.brandBorder,
                        width: 1,
                      ),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.verified_user_rounded,
                          size: 14,
                          color: AdminTokens.brandDark,
                        ),
                        SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            'Admin Console • Sổ Nông VietGAP',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AdminTokens.brandDark,
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: AdminTokens.sp4),
              _buildCompactHeaderAction(
                icon: Icons.refresh_rounded,
                tooltip: 'Làm mới',
                onTap: _loadMetrics,
              ),
              _buildCompactHeaderAction(
                icon: Icons.notifications_active_outlined,
                tooltip: 'Cảnh báo',
                onTap: () => _openPage(const AlertsPage()),
              ),
              _buildCompactHeaderAction(
                icon: Icons.logout_rounded,
                tooltip: 'Đăng xuất',
                color: AdminTokens.dangerText,
                onTap: _handleLogout,
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: AdminTokens.brandSoft,
                  borderRadius: BorderRadius.circular(AdminTokens.rMd),
                  border: Border.all(color: AdminTokens.brandBorder, width: 1),
                ),
                alignment: Alignment.center,
                child: const Icon(
                  Icons.admin_panel_settings_rounded,
                  color: AdminTokens.brandDark,
                  size: 24,
                ),
              ),
              const SizedBox(width: AdminTokens.sp12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Bảng Điều Khiển Quản Trị Viên',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AdminTokens.ink,
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.3,
                      ),
                    ),
                    SizedBox(height: 2),
                    Text(
                      'Giám sát trang trại, cây trồng và chuyển đổi phối cảnh Nông hộ',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AdminTokens.inkMuted,
                        fontSize: 12.5,
                        height: 1.3,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp16),
          Container(
            constraints: const BoxConstraints(minHeight: AdminTokens.touchMin),
            padding: const EdgeInsets.symmetric(
              horizontal: AdminTokens.sp12,
              vertical: AdminTokens.sp4,
            ),
            decoration: BoxDecoration(
              color: AdminTokens.surfaceSubtle,
              borderRadius: BorderRadius.circular(AdminTokens.rMd),
              border: Border.all(color: AdminTokens.border, width: 1),
            ),
            child: Row(
              children: [
                const Icon(
                  Icons.landscape_rounded,
                  color: AdminTokens.brandDark,
                  size: 18,
                ),
                const SizedBox(width: AdminTokens.sp8),
                Expanded(
                  child: _farms.isEmpty
                      ? const Text(
                          'Xem với vai trò Nông hộ',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: AdminTokens.inkSecondary,
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        )
                      : DropdownButtonHideUnderline(
                          child: DropdownButton<Farm>(
                            value: dropdownValue,
                            dropdownColor: AdminTokens.surface,
                            isExpanded: true,
                            icon: const Icon(
                              Icons.keyboard_arrow_down_rounded,
                              color: AdminTokens.inkMuted,
                            ),
                            style: const TextStyle(
                              color: AdminTokens.ink,
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                            ),
                            items: _farms.map((farm) {
                              return DropdownMenuItem<Farm>(
                                value: farm,
                                child: Text(
                                  'Trang trại: ${farm.name}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              );
                            }).toList(),
                            onChanged: (farm) {
                              if (farm != null) {
                                setState(() => _selectedFarmForPreview = farm);
                              }
                            },
                          ),
                        ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AdminTokens.sp12),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: _navigateToFarmerView,
              icon: const Icon(Icons.swap_horiz_rounded, size: 18),
              label: const Text(
                'Vào phối cảnh Nông hộ (Farmer View)',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: AdminTokens.brandDark,
                foregroundColor: Colors.white,
                elevation: 0,
                minimumSize: const Size(double.infinity, AdminTokens.touchMin),
                padding: const EdgeInsets.symmetric(
                  horizontal: AdminTokens.sp16,
                  vertical: AdminTokens.sp12,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AdminTokens.rMd),
                ),
                textStyle: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 13.5,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCompactHeaderAction({
    required IconData icon,
    required String tooltip,
    required VoidCallback onTap,
    Color color = AdminTokens.inkMuted,
  }) {
    return IconButton(
      tooltip: tooltip,
      onPressed: onTap,
      constraints: const BoxConstraints(
        minWidth: AdminTokens.touchMin,
        minHeight: AdminTokens.touchMin,
      ),
      style: IconButton.styleFrom(
        backgroundColor: AdminTokens.surfaceSubtle,
        side: const BorderSide(color: AdminTokens.border, width: 1),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AdminTokens.rSm),
        ),
      ),
      icon: Icon(icon, size: 18, color: color),
    );
  }

  Widget _buildOverviewTab() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AdminSectionHeader(
          title: 'Chỉ số vận hành hệ thống',
          count: 6,
          actionLabel: 'Cây trồng',
          onAction: () => _openPage(const AdminPlantPage()),
        ),
        const SizedBox(height: AdminTokens.sp8),
        _buildKpiGrid(),
        const SizedBox(height: AdminTokens.sp20),
        _buildHealthSummaryCard(),
        const SizedBox(height: AdminTokens.sp20),
        AdminSectionHeader(
          title: 'Trang trại & Vùng trồng GIS',
          count: _farms.length,
          actionLabel: 'Bản đồ GIS',
          onAction: () => _openPage(const AdminGisPage()),
        ),
        const SizedBox(height: AdminTokens.sp8),
        _buildFarmsPreviewSection(),
        const SizedBox(height: AdminTokens.sp20),
        const AdminSectionHeader(
          title: 'Chuỗi giá trị nông nghiệp 5 bước',
          count: 5,
        ),
        const SizedBox(height: AdminTokens.sp8),
        _buildValueChainFlowchart(),
      ],
    );
  }

  Widget _buildKpiGrid() {
    final List<Widget> cards = [
      LucianMetricCard(
        label: 'Tổng Cây Trồng',
        value: _totalPlants,
        unit: 'cây',
        icon: Icons.park_rounded,
        accentColor: AdminTokens.brand,
        softBg: AdminTokens.brandSoft,
        subtitle: '$_totalCropTypes chủng loại',
        onTap: () => _openPage(const AdminPlantPage()),
      ),
      LucianMetricCard(
        label: 'Khỏe Mạnh',
        value: _healthyPlants,
        unit: 'cây',
        icon: Icons.check_circle_rounded,
        accentColor: AdminTokens.brandDark,
        softBg: AdminTokens.brandSoft,
        subtitle: 'Đạt chuẩn VietGAP',
        onTap: () => _openPage(const AdminPlantPage()),
      ),
      LucianMetricCard(
        label: 'Cần Chú Ý / Bệnh',
        value: _watchPlants,
        unit: 'cây',
        icon: Icons.warning_amber_rounded,
        accentColor: _watchPlants > 0 ? AdminTokens.warning : AdminTokens.inkSubtle,
        softBg: _watchPlants > 0 ? AdminTokens.warningSoft : AdminTokens.surfaceMuted,
        subtitle: _watchPlants > 0 ? 'Cần kiểm tra ngay' : 'Không có cảnh báo',
        onTap: () => _openPage(const AdminPlantPage()),
      ),
      LucianMetricCard(
        label: 'Nông Hộ',
        value: _totalUsers,
        unit: 'hộ',
        icon: Icons.people_alt_rounded,
        accentColor: const Color(0xFF7C3AED),
        subtitle: 'Tài khoản & phân quyền',
        onTap: () => _openPage(const AdminUserPage()),
      ),
      LucianMetricCard(
        label: 'Thiết Bị IoT',
        value: _totalDevices,
        unit: 'trạm',
        icon: Icons.sensors_rounded,
        accentColor: AdminTokens.info,
        softBg: AdminTokens.infoSoft,
        subtitle: 'Module API & UID trang trại',
        onTap: () => _openPage(const AdminDevicePage()),
      ),
      LucianMetricCard(
        label: 'Trang Trại GIS',
        value: _totalFarms,
        unit: 'vườn',
        icon: Icons.landscape_rounded,
        accentColor: const Color(0xFF0F766E),
        subtitle: 'Polygon & tọa độ GPS',
        onTap: () => _openPage(const AdminGisPage()),
      ),
    ];

    return Column(
      children: [
        for (int i = 0; i < cards.length; i += 2) ...[
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(child: cards[i]),
                const SizedBox(width: AdminTokens.sp12),
                Expanded(
                  child: i + 1 < cards.length
                      ? cards[i + 1]
                      : const SizedBox.shrink(),
                ),
              ],
            ),
          ),
          if (i + 2 < cards.length) const SizedBox(height: AdminTokens.sp12),
        ],
      ],
    );
  }

  Widget _buildHealthSummaryCard() {
    final double healthyRatio =
        _totalPlants > 0 ? (_healthyPlants / _totalPlants).clamp(0.0, 1.0) : 0.0;
    final int healthyPct = (healthyRatio * 100).round();

    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp16),
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Tỷ lệ sinh trưởng & Trạng thái IoT',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: AdminTokens.ink,
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              LucianStatusPill(
                label: '$healthyPct% Khỏe',
                icon: Icons.eco_rounded,
                color: AdminTokens.brandDark,
                backgroundColor: AdminTokens.brandSoft,
                borderColor: AdminTokens.brandBorder,
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          ClipRRect(
            borderRadius: BorderRadius.circular(AdminTokens.rFull),
            child: LinearProgressIndicator(
              value: healthyRatio,
              minHeight: 8,
              backgroundColor: AdminTokens.surfaceMuted,
              valueColor: const AlwaysStoppedAnimation<Color>(AdminTokens.brand),
            ),
          ),
          const SizedBox(height: AdminTokens.sp12),
          Wrap(
            spacing: AdminTokens.sp8,
            runSpacing: AdminTokens.sp8,
            children: [
              LucianStatusPill(
                label: 'Cây tốt: $_healthyPlants',
                icon: Icons.check_circle_rounded,
                color: AdminTokens.brandDark,
                backgroundColor: AdminTokens.brandSoft,
                borderColor: AdminTokens.brandBorder,
              ),
              LucianStatusPill(
                label: 'Cần chú ý: $_watchPlants',
                icon: Icons.warning_amber_rounded,
                color: _watchPlants > 0
                    ? AdminTokens.warning
                    : AdminTokens.inkMuted,
                backgroundColor: _watchPlants > 0
                    ? AdminTokens.warningSoft
                    : AdminTokens.surfaceMuted,
                borderColor: _watchPlants > 0
                    ? AdminTokens.warningBorder
                    : AdminTokens.border,
              ),
              LucianStatusPill(
                label: 'IoT: $_totalDevices trạm',
                icon: Icons.sensors_rounded,
                color: AdminTokens.info,
                backgroundColor: AdminTokens.infoSoft,
                borderColor: AdminTokens.infoBorder,
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildFarmsPreviewSection() {
    if (_farms.isEmpty) {
      return LucianEmptyState(
        icon: Icons.landscape_rounded,
        title: 'Chưa có trang trại GIS',
        subtitle: 'Thêm hoặc đồng bộ trang trại để xem ranh giới và sản lượng.',
        actionLabel: 'Mở GIS Trang trại',
        actionIcon: Icons.map_rounded,
        onAction: () => _openPage(const AdminGisPage()),
      );
    }

    final previewFarms = _farms.take(4).toList();
    return Column(
      children: previewFarms.map((farm) {
        final bool isSelected = _selectedFarmForPreview?.id == farm.id;
        final String areaText = AppConcepts.formatFarmArea(
          farm.area ?? 0,
          1,
        );
        final bool hasCert =
            farm.vietgapCertCode != null && farm.vietgapCertCode!.isNotEmpty;

        return Padding(
          padding: const EdgeInsets.only(bottom: AdminTokens.sp8),
          child: Semantics(
            selected: isSelected,
            button: true,
            label:
                '${farm.name}, Diện tích: $areaText, ${farm.plantCount ?? 0} cây, ${hasCert ? 'VietGAP' : 'GIS Ready'}',
            child: Material(
              color: AdminTokens.surface,
              borderRadius: BorderRadius.circular(AdminTokens.rLg),
              child: InkWell(
                onTap: () {
                  setState(() => _selectedFarmForPreview = farm);
                },
                borderRadius: BorderRadius.circular(AdminTokens.rLg),
                child: Container(
                  constraints:
                      const BoxConstraints(minHeight: AdminTokens.touchMin),
                  padding: const EdgeInsets.all(AdminTokens.sp12),
                  decoration: AdminTokens.cardDecoration(
                    radius: AdminTokens.rLg,
                    borderColor:
                        isSelected ? AdminTokens.brandDark : AdminTokens.border,
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: isSelected
                              ? AdminTokens.brandSoft
                              : AdminTokens.surfaceMuted,
                          borderRadius: BorderRadius.circular(AdminTokens.rMd),
                        ),
                        alignment: Alignment.center,
                        child: Icon(
                          Icons.agriculture_rounded,
                          size: 20,
                          color: isSelected
                              ? AdminTokens.brandDark
                              : AdminTokens.inkMuted,
                        ),
                      ),
                      const SizedBox(width: AdminTokens.sp12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              farm.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: AdminTokens.ink,
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              'Diện tích: $areaText · ${farm.plantCount ?? 0} cây',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: AdminTokens.inkMuted,
                                fontSize: 12,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: AdminTokens.sp8),
                      if (isSelected)
                        const Padding(
                          padding: EdgeInsets.only(right: 6),
                          child: Icon(
                            Icons.check_circle_rounded,
                            color: AdminTokens.brandDark,
                            size: 18,
                          ),
                        ),
                      LucianStatusPill(
                        label: hasCert ? 'VietGAP' : 'GIS Ready',
                        icon: hasCert
                            ? Icons.verified_rounded
                            : Icons.my_location_rounded,
                        color: hasCert ? AdminTokens.brandDark : AdminTokens.info,
                        backgroundColor:
                            hasCert ? AdminTokens.brandSoft : AdminTokens.infoSoft,
                        borderColor: hasCert
                            ? AdminTokens.brandBorder
                            : AdminTokens.infoBorder,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        );
      }).toList(),
    );
  }

  Widget _buildValueChainFlowchart() {
    final steps = [
      (
        num: '01',
        title: 'Nông hộ & GIS',
        desc: 'Ranh giới & Cây số',
        icon: Icons.map_rounded,
        color: AdminTokens.info,
        page: const AdminGisPage(),
      ),
      (
        num: '02',
        title: 'Canh tác & IoT',
        desc: '3 Tầng đất & Thời tiết',
        icon: Icons.sensors_rounded,
        color: AdminTokens.brandDark,
        page: const AdminDevicePage(),
      ),
      (
        num: '03',
        title: 'Chuẩn VietGAP',
        desc: 'Nhật ký & Thuộc tính',
        icon: Icons.verified_rounded,
        color: const Color(0xFF7C3AED),
        page: const AdminSchemaPage(),
      ),
      (
        num: '04',
        title: 'Thu hoạch & Chi phí',
        desc: 'Vật tư & Ngân sách',
        icon: Icons.inventory_2_rounded,
        color: AdminTokens.warning,
        page: const AdminCostPage(),
      ),
      (
        num: '05',
        title: 'Xuất khẩu QR/NFC',
        desc: 'Truy xuất & Báo cáo',
        icon: Icons.qr_code_2_rounded,
        color: AdminTokens.dangerText,
        page: const AdminMediaPage(),
      ),
    ];

    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(
                Icons.alt_route_rounded,
                size: 16,
                color: AdminTokens.brandDark,
              ),
              SizedBox(width: 6),
              Expanded(
                child: Text(
                  'Luồng vận hành khép kín Nông trại → Xuất khẩu',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AdminTokens.inkSecondary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (int idx = 0; idx < steps.length; idx++) ...[
                    if (idx > 0)
                      const Padding(
                        padding: EdgeInsets.symmetric(horizontal: 4),
                        child: Center(
                          child: Icon(
                            Icons.arrow_forward_ios_rounded,
                            size: 12,
                            color: AdminTokens.inkSubtle,
                          ),
                        ),
                      ),
                    () {
                      final item = steps[idx];
                      final Color softBg =
                          Color.lerp(Colors.white, item.color, 0.08)!;
                      final Color borderColor =
                          Color.lerp(Colors.white, item.color, 0.25)!;
                      return Material(
                        color: softBg,
                        borderRadius: BorderRadius.circular(AdminTokens.rMd),
                        child: InkWell(
                          onTap: () => _openPage(item.page),
                          borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          child: Container(
                            constraints: const BoxConstraints(
                              minWidth: 132,
                              maxWidth: 164,
                              minHeight: 98,
                            ),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              borderRadius:
                                  BorderRadius.circular(AdminTokens.rMd),
                              border: Border.all(color: borderColor, width: 1),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 6,
                                        vertical: 2,
                                      ),
                                      decoration: BoxDecoration(
                                        color: item.color,
                                        borderRadius: BorderRadius.circular(5),
                                      ),
                                      child: Text(
                                        item.num,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 9.5,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                    ),
                                    Icon(item.icon, size: 17, color: item.color),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      item.title,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w800,
                                        color: item.color,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      item.desc,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 10,
                                        color: AdminTokens.inkMuted,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    }(),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCropsTab() {
    if (_cropCounts.isEmpty) {
      return LucianEmptyState(
        icon: Icons.eco_rounded,
        title: 'Chưa có dữ liệu giống cây',
        subtitle: 'Danh mục giống cây sẽ hiển thị khi trang trại có dữ liệu cây trồng.',
        actionLabel: 'Xem danh sách Cây trồng',
        actionIcon: Icons.eco_rounded,
        onAction: () => _openPage(const AdminPlantPage()),
      );
    }

    final sortedEntries = _cropCounts.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AdminSectionHeader(
          title: 'Cơ cấu & Phân bổ giống cây',
          count: sortedEntries.length,
          actionLabel: 'Tất cả cây',
          onAction: () => _openPage(const AdminPlantPage()),
        ),
        const SizedBox(height: AdminTokens.sp8),
        ListView.separated(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: sortedEntries.length,
          separatorBuilder: (_, __) => const SizedBox(height: AdminTokens.sp12),
          itemBuilder: (context, index) {
            final entry = sortedEntries[index];
            final String cropName = entry.key;
            final int count = entry.value;
            final int healthyCount = _cropHealthyCounts[cropName] ?? 0;
            final double shareRatio =
                _totalPlants > 0 ? (count / _totalPlants).clamp(0.0, 1.0) : 0.0;
            final double healthRatio =
                count > 0 ? (healthyCount / count).clamp(0.0, 1.0) : 0.0;
            final String percentage = (shareRatio * 100).toStringAsFixed(1);
            final Color accent = _getCropAccent(cropName);
            final Color softBg = Color.lerp(Colors.white, accent, 0.10)!;

            return Material(
              key: ValueKey(cropName),
              color: AdminTokens.surface,
              borderRadius: BorderRadius.circular(AdminTokens.rLg),
              child: InkWell(
                onTap: () => _openPage(
                  AdminPlantPage(initialPlantType: cropName),
                ),
                borderRadius: BorderRadius.circular(AdminTokens.rLg),
                child: Container(
                  constraints:
                      const BoxConstraints(minHeight: AdminTokens.touchMin),
                  padding: const EdgeInsets.all(AdminTokens.sp16),
                  decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(
                              color: softBg,
                              borderRadius:
                                  BorderRadius.circular(AdminTokens.rMd),
                            ),
                            alignment: Alignment.center,
                            child: Icon(
                              _getCropIcon(cropName),
                              color: accent,
                              size: 22,
                            ),
                          ),
                          const SizedBox(width: AdminTokens.sp12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  cropName,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: AdminTokens.ink,
                                    fontSize: 15,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  '$count cây · $healthyCount cây khỏe mạnh',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: AdminTokens.inkMuted,
                                    fontSize: 12.5,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: AdminTokens.sp8),
                          LucianStatusPill(
                            label: '$percentage%',
                            icon: Icons.pie_chart_outline_rounded,
                            color: AdminTokens.brandDark,
                            backgroundColor: AdminTokens.brandSoft,
                            borderColor: AdminTokens.brandBorder,
                          ),
                        ],
                      ),
                      const SizedBox(height: AdminTokens.sp12),
                      Row(
                        children: [
                          Expanded(
                            child: ClipRRect(
                              borderRadius:
                                  BorderRadius.circular(AdminTokens.rFull),
                              child: LinearProgressIndicator(
                                value: healthRatio,
                                minHeight: 7,
                                backgroundColor: AdminTokens.surfaceMuted,
                                valueColor: AlwaysStoppedAnimation<Color>(accent),
                              ),
                            ),
                          ),
                          const SizedBox(width: AdminTokens.sp12),
                          Text(
                            '${(healthRatio * 100).round()}% khỏe',
                            style: const TextStyle(
                              color: AdminTokens.inkSecondary,
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ],
    );
  }

  Widget _buildAdminToolsTab() {
    final modules = [
      (
        icon: Icons.map_rounded,
        color: AdminTokens.info,
        title: 'Bản đồ GIS Vườn',
        badge: '$_totalFarms trang trại',
        desc: 'Polygon ranh giới & lưới cây GPS',
        page: const AdminGisPage(),
      ),
      (
        icon: Icons.people_alt_rounded,
        color: const Color(0xFF7C3AED),
        title: 'Quản lý Nông hộ',
        badge: '$_totalUsers hồ sơ',
        desc: 'Phân quyền & kiểm duyệt tài khoản',
        page: const AdminUserPage(),
      ),
      (
        icon: Icons.eco_rounded,
        color: AdminTokens.brandDark,
        title: 'Cây trồng & Nhật ký',
        badge: '$_totalPlants cây',
        desc: '4 Tabs thông số & canh tác số',
        page: const AdminPlantPage(),
      ),
      (
        icon: Icons.sensors_rounded,
        color: const Color(0xFFC2410C),
        title: 'Gắn thiết bị IoT',
        badge: '$_totalDevices trạm',
        desc: 'Module API & UID trang trại',
        page: const AdminDevicePage(),
      ),
      (
        icon: Icons.nfc_rounded,
        color: AdminTokens.brandDark,
        title: 'Kho thẻ NFC',
        badge: '$_totalFarms trang trại',
        desc: 'Theo dõi thẻ đã gắn & tồn kho',
        page: const AdminNfcInventoryPage(),
      ),
      (
        icon: Icons.storage_rounded,
        color: const Color(0xFF4F46E5),
        title: 'CSDL & Telemetry',
        badge: '8 Tables & Redis',
        desc: 'Đo độ trễ & làm sạch cache',
        page: const AdminDatabasePage(),
      ),
      (
        icon: Icons.tune_rounded,
        color: const Color(0xFF0F766E),
        title: 'Schemas VietGAP',
        badge: 'Dynamic JSON',
        desc: 'Cấu hình trường động theo giống',
        page: const AdminSchemaPage(),
      ),
      (
        icon: Icons.attach_money_rounded,
        color: AdminTokens.brandDark,
        title: 'Chi phí & Vật tư',
        badge: '5 bản ghi/trang',
        desc: 'Tiêu hao, khấu hao & ngân sách',
        page: const AdminCostPage(),
      ),
      (
        icon: Icons.photo_library_rounded,
        color: AdminTokens.warning,
        title: 'Media & Quét AI',
        badge: 'Gemini 1.5',
        desc: 'Thư viện ảnh & nhận diện nhãn',
        page: const AdminMediaPage(),
      ),
      (
        icon: Icons.security_rounded,
        color: AdminTokens.dangerText,
        title: 'Audit Logs An ninh',
        badge: 'Realtime Logs',
        desc: 'Truy vết tác vụ & sự kiện 6 lớp',
        page: const AdminAuditLogsPage(),
      ),
    ];

    Widget buildToolCard(int index) {
      final m = modules[index];
      final Color softBg = Color.lerp(Colors.white, m.color, 0.10)!;
      return Material(
        key: ValueKey(m.title),
        color: AdminTokens.surface,
        borderRadius: BorderRadius.circular(AdminTokens.rLg),
        child: InkWell(
          onTap: () => _openPage(m.page),
          borderRadius: BorderRadius.circular(AdminTokens.rLg),
          child: Container(
            constraints: const BoxConstraints(minHeight: 112),
            padding: const EdgeInsets.all(AdminTokens.sp12),
            decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(
                        color: softBg,
                        borderRadius: BorderRadius.circular(AdminTokens.rSm),
                      ),
                      alignment: Alignment.center,
                      child: Icon(m.icon, color: m.color, size: 19),
                    ),
                    const SizedBox(width: AdminTokens.sp8),
                    Expanded(
                      child: Align(
                        alignment: Alignment.centerRight,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: AdminTokens.surfaceMuted,
                            borderRadius: BorderRadius.circular(AdminTokens.rSm),
                            border: Border.all(
                              color: AdminTokens.border,
                              width: 1,
                            ),
                          ),
                          child: Text(
                            m.badge,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                              color: m.color,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AdminTokens.sp8),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      m.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AdminTokens.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      m.desc,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AdminTokens.inkMuted,
                        height: 1.25,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AdminSectionHeader(
          title: 'Trung tâm công cụ quản trị',
          count: modules.length,
        ),
        const SizedBox(height: AdminTokens.sp8),
        for (int i = 0; i < modules.length; i += 2) ...[
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(child: buildToolCard(i)),
                const SizedBox(width: AdminTokens.sp12),
                Expanded(
                  child: i + 1 < modules.length
                      ? buildToolCard(i + 1)
                      : const SizedBox.shrink(),
                ),
              ],
            ),
          ),
          if (i + 2 < modules.length) const SizedBox(height: AdminTokens.sp12),
        ],
      ],
    );
  }

  Widget _buildFooter() {
    return Center(
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(
              horizontal: 14,
              vertical: 6,
            ),
            decoration: BoxDecoration(
              color: AdminTokens.brandSoft,
              borderRadius: BorderRadius.circular(AdminTokens.rFull),
              border: Border.all(color: AdminTokens.brandBorder, width: 1),
            ),
            child: const Text(
              '${AppConstants.appVersion} • Enterprise Edition',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                color: AdminTokens.brandDark,
              ),
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'Sổ Nông Tân Bảo · Bản quyền © 2026 TBSG Agtech',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 11,
              color: AdminTokens.inkSubtle,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

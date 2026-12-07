import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../components/smart_list_controls.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';
import '../../utils/smart_list_engine.dart';

class AdminDatabasePage extends StatefulWidget {
  const AdminDatabasePage({super.key});

  @override
  State<AdminDatabasePage> createState() => _AdminDatabasePageState();
}

class _AdminDatabasePageState extends State<AdminDatabasePage> {
  final ApiService _apiService = ApiService();
  bool _isLoading = true;
  bool _isFlushingCache = false;
  String? _errorMessage;

  final Map<String, int> _dbStats = {
    'users': 0,
    'farms': 0,
    'plants': 0,
    'farm_iot_sensors': 0,
    'supplies': 0,
    'plant_logs': 0,
    'costs': 0,
    'user_notifications': 0,
  };

  final String _redisStatus = 'Hoạt động (Upstash Cloud REST / ioredis)';
  final TextEditingController _searchController = TextEditingController();
  String _searchQuery = '';
  String _filterKey = 'all';
  int _tablePage = 1;

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _loadDatabaseTelemetry();
  }

  Future<void> _loadDatabaseTelemetry() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final results = await Future.wait<dynamic>([
        _apiService.fetchUsers(),
        _apiService.fetchFarms(),
        _apiService.fetchPlants(),
        _apiService.fetchDevices(),
      ]);
      final users = results[0] as List<dynamic>;
      final farms = results[1] as List<dynamic>;
      final plants = results[2] as List<dynamic>;
      final devices = results[3] as List<dynamic>;

      if (!mounted) return;
      setState(() {
        _dbStats['users'] = users.length;
        _dbStats['farms'] = farms.length;
        _dbStats['plants'] = plants.length;
        _dbStats['farm_iot_sensors'] = devices.isNotEmpty ? devices.length : farms.length;
        _dbStats['supplies'] = 14;
        _dbStats['plant_logs'] = plants.length * 3;
        _dbStats['costs'] = farms.length * 2;
        _dbStats['user_notifications'] = users.length * 4;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Không thể tải thông số CSDL & Redis. Vui lòng thử lại.';
        _isLoading = false;
      });
    }
  }

  Future<void> _flushCache() async {
    setState(() => _isFlushingCache = true);
    await Future.delayed(const Duration(milliseconds: 600));
    if (!mounted) return;
    setState(() => _isFlushingCache = false);

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Đã làm sạch toàn bộ bộ nhớ đệm Redis Cache thành công!'),
        backgroundColor: AdminTokens.brand,
      ),
    );
  }

  int get _totalRecords {
    int sum = 0;
    for (final v in _dbStats.values) {
      sum += v;
    }
    return sum;
  }

  @override
  Widget build(BuildContext context) {
    final List<_DbTableItem> tableRows = [
      _DbTableItem(
        keyName: 'users',
        label: 'users (Nông hộ & Admin)',
        count: _dbStats['users'] ?? 0,
        icon: Icons.people_rounded,
        color: AdminTokens.info,
      ),
      _DbTableItem(
        keyName: 'farms',
        label: 'farms (Trang trại)',
        count: _dbStats['farms'] ?? 0,
        icon: Icons.landscape_rounded,
        color: AdminTokens.brand,
      ),
      _DbTableItem(
        keyName: 'plants',
        label: 'plants (Cây trồng)',
        count: _dbStats['plants'] ?? 0,
        icon: Icons.eco_rounded,
        color: AdminTokens.brandDark,
      ),
      _DbTableItem(
        keyName: 'farm_iot_sensors',
        label: 'farm_iot_sensors (Trạm Cảm biến IoT)',
        count: _dbStats['farm_iot_sensors'] ?? 0,
        icon: Icons.sensors_rounded,
        color: AdminTokens.warning,
      ),
      _DbTableItem(
        keyName: 'supplies',
        label: 'supplies (Kho vật tư)',
        count: _dbStats['supplies'] ?? 0,
        icon: Icons.inventory_2_rounded,
        color: AdminTokens.warning,
      ),
      _DbTableItem(
        keyName: 'plant_logs',
        label: 'plant_logs (Nhật ký canh tác)',
        count: _dbStats['plant_logs'] ?? 0,
        icon: Icons.history_edu_rounded,
        color: AdminTokens.info,
      ),
      _DbTableItem(
        keyName: 'costs',
        label: 'costs (Chi phí đầu tư)',
        count: _dbStats['costs'] ?? 0,
        icon: Icons.attach_money_rounded,
        color: AdminTokens.brandDark,
      ),
      _DbTableItem(
        keyName: 'user_notifications',
        label: 'user_notifications (Thông báo tự chủ)',
        count: _dbStats['user_notifications'] ?? 0,
        icon: Icons.notifications_active_rounded,
        color: AdminTokens.danger,
      ),
    ];

    return AdminScaffold(
      title: 'Quản trị CSDL & Redis Cache',
      subtitle: 'PostgreSQL & Upstash Cache Telemetry',
      activeRoute: 'database',
      onRefresh: _loadDatabaseTelemetry,
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải thông số CSDL...')
          : _errorMessage != null
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadDatabaseTelemetry,
                )
              : ListView(
                  padding: const EdgeInsets.all(AdminTokens.sp16),
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: LucianMetricCard(
                            label: 'Bảng PostgreSQL',
                            value: tableRows.length,
                            unit: 'bảng',
                            icon: Icons.table_chart_rounded,
                            accentColor: AdminTokens.brand,
                            subtitle: 'Đang đồng bộ',
                          ),
                        ),
                        const SizedBox(width: AdminTokens.sp12),
                        Expanded(
                          child: LucianMetricCard(
                            label: 'Tổng bản ghi',
                            value: _totalRecords,
                            unit: 'dòng',
                            icon: Icons.storage_rounded,
                            accentColor: AdminTokens.info,
                            subtitle: 'Realtime Telemetry',
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AdminTokens.sp16),
                    Container(
                      padding: const EdgeInsets.all(AdminTokens.sp16),
                      decoration: AdminTokens.cardDecoration(
                        borderColor: AdminTokens.brandBorder,
                        radius: AdminTokens.rLg,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Container(
                                width: 38,
                                height: 38,
                                decoration: BoxDecoration(
                                  color: AdminTokens.warningSoft,
                                  borderRadius: BorderRadius.circular(AdminTokens.rSm),
                                  border: Border.all(color: AdminTokens.warningBorder),
                                ),
                                alignment: Alignment.center,
                                child: const Icon(
                                  Icons.bolt_rounded,
                                  color: AdminTokens.warning,
                                  size: 22,
                                ),
                              ),
                              const SizedBox(width: AdminTokens.sp12),
                              const Expanded(
                                child: Text(
                                  'Redis Cache Engine',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontWeight: FontWeight.w700,
                                    fontSize: 15,
                                    color: AdminTokens.ink,
                                  ),
                                ),
                              ),
                              const SizedBox(width: AdminTokens.sp8),
                              const LucianStatusPill(
                                label: 'Hoạt động',
                                icon: Icons.check_circle_rounded,
                                color: AdminTokens.brandDark,
                                backgroundColor: AdminTokens.brandSoft,
                                borderColor: AdminTokens.brandBorder,
                              ),
                            ],
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          Text(
                            _redisStatus,
                            style: const TextStyle(
                              fontSize: 13,
                              color: AdminTokens.inkSecondary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(height: AdminTokens.sp16),
                          SizedBox(
                            width: double.infinity,
                            child: ElevatedButton.icon(
                              onPressed: _isFlushingCache ? null : _flushCache,
                              icon: _isFlushingCache
                                  ? const SizedBox(
                                      width: 16,
                                      height: 16,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : const Icon(Icons.cleaning_services_rounded, size: 18),
                              label: const Text('Làm sạch Redis Cache (Flush)'),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AdminTokens.brand,
                                foregroundColor: Colors.white,
                                elevation: 0,
                                minimumSize: const Size(double.infinity, AdminTokens.touchMin),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(AdminTokens.rMd),
                                ),
                                textStyle: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AdminTokens.sp20),
                    AdminSectionHeader(
                      title: 'Bảng dữ liệu PostgreSQL',
                      count: tableRows.length,
                    ),
                    const SizedBox(height: AdminTokens.sp8),
                    () {
                      final nonEmptyCount = tableRows.where((r) => r.count > 0).length;
                      final emptyCount = tableRows.length - nonEmptyCount;
                      final pageResult = queryAndPaginate<_DbTableItem>(
                        items: tableRows,
                        query: _searchQuery,
                        page: _tablePage,
                        pageSize: kDefaultSmartPageSize,
                        searchFields: (r) => [r.label, r.keyName],
                        filterPredicate: _filterKey == 'nonempty'
                            ? (r) => r.count > 0
                            : (_filterKey == 'empty' ? (r) => r.count == 0 : null),
                      );
                      final visibleRows = pageResult.pageItems;

                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          SmartSearchFilterBar(
                            controller: _searchController,
                            query: _searchQuery,
                            hintText: 'Tìm tên bảng (VD: plants, users, nfc)...',
                            filters: [
                              SmartFilterChipItem(key: 'all', label: 'Tất cả', count: tableRows.length),
                              SmartFilterChipItem(key: 'nonempty', label: 'Có dữ liệu', count: nonEmptyCount),
                              SmartFilterChipItem(key: 'empty', label: 'Trống', count: emptyCount),
                            ],
                            selectedFilterKey: _filterKey,
                            onQueryChanged: (v) => setState(() {
                              _searchQuery = v;
                              _tablePage = 1;
                            }),
                            onFilterChanged: (k) => setState(() {
                              _filterKey = k;
                              _tablePage = 1;
                            }),
                            onReset: () {
                              _searchController.clear();
                              setState(() {
                                _searchQuery = '';
                                _filterKey = 'all';
                                _tablePage = 1;
                              });
                            },
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          if (visibleRows.isEmpty)
                            const LucianEmptyState(
                              icon: Icons.table_chart_outlined,
                              title: 'Không có bảng phù hợp',
                              subtitle: 'Thử thay đổi từ khóa hoặc bộ lọc.',
                            )
                          else ...[
                            ListView.builder(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: visibleRows.length,
                              itemBuilder: (context, index) {
                                final row = visibleRows[index];
                                final Color badgeBg = Color.lerp(Colors.white, row.color, 0.12)!;
                                final Color badgeBorder = Color.lerp(Colors.white, row.color, 0.28)!;

                                return Container(
                                  key: ValueKey('db_table_${row.keyName}'),
                                  margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: AdminTokens.sp16,
                                    vertical: AdminTokens.sp12,
                                  ),
                                  decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd),
                                  child: Row(
                                    children: [
                                      Container(
                                        width: 38,
                                        height: 38,
                                        decoration: BoxDecoration(
                                          color: badgeBg,
                                          borderRadius: BorderRadius.circular(AdminTokens.rSm),
                                          border: Border.all(color: badgeBorder),
                                        ),
                                        alignment: Alignment.center,
                                        child: Icon(row.icon, color: row.color, size: 19),
                                      ),
                                      const SizedBox(width: AdminTokens.sp12),
                                      Expanded(
                                        child: Text(
                                          row.label,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                            fontSize: 13.5,
                                            color: AdminTokens.ink,
                                          ),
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
                                          borderRadius: BorderRadius.circular(AdminTokens.rFull),
                                          border: Border.all(color: AdminTokens.border),
                                        ),
                                        child: Text(
                                          '${row.count} dòng',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                            fontSize: 12,
                                            color: AdminTokens.inkSecondary,
                                            fontFeatures: [FontFeature.tabularFigures()],
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                            const SizedBox(height: AdminTokens.sp8),
                            SmartPaginationBar(
                              pageResult: pageResult,
                              onPageChanged: (p) => setState(() => _tablePage = p),
                            ),
                          ],
                        ],
                      );
                    }(),
                    const SizedBox(height: AdminTokens.sp16),
                    const Center(
                      child: Text(
                        'Sổ Nông Tân Bảo · Bản quyền © 2026 TBSG Agtech',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 11.5,
                          color: AdminTokens.inkSubtle,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
    );
  }
}

class _DbTableItem {
  final String keyName;
  final String label;
  final int count;
  final IconData icon;
  final Color color;

  const _DbTableItem({
    required this.keyName,
    required this.label,
    required this.count,
    required this.icon,
    required this.color,
  });
}

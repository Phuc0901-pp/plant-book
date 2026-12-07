import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/smart_list_controls.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../utils/smart_list_engine.dart';

class AdminAuditLogsPage extends StatefulWidget {
  const AdminAuditLogsPage({super.key});

  @override
  State<AdminAuditLogsPage> createState() => _AdminAuditLogsPageState();
}

class _AdminAuditLogsPageState extends State<AdminAuditLogsPage> {
  int _selectedFilter = 0;
  final TextEditingController _searchController = TextEditingController();
  String _searchQuery = '';
  int _currentPage = 1;

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  static const List<String> _filterLabels = [
    'Tất cả',
    'Bảo mật',
    'IoT',
    'Trang trại',
    'AI & Hệ thống',
  ];

  final List<Map<String, dynamic>> _mockLogs = [
    {
      'title': 'Đăng nhập tài khoản Nông hộ',
      'detail':
          'Người dùng phamhoangphuc đăng nhập thành công từ IP 113.161.xx.xx',
      'time': '13:42',
      'type': 'security',
    },
    {
      'title': 'Cập nhật Cảm biến IoT 3 tầng đất',
      'detail':
          'Trang trại Nông hộ A đồng bộ chỉ số độ ẩm (48%), UV (6.5), Nhiệt độ (28°C)',
      'time': '13:30',
      'type': 'iot',
    },
    {
      'title': 'Thêm mới Cây trồng Lô A1',
      'detail':
          'Nông hộ thêm cây Sầu riêng Ri6 (Mã SR-008) với tọa độ GPS thực tế',
      'time': '12:15',
      'type': 'farm',
    },
    {
      'title': 'Quét bao bì Vật tư AI',
      'detail':
          'Nhận diện thành công Phân bón NPK 16-16-8 qua Canvas AI Compressor 150KB',
      'time': '11:05',
      'type': 'ai',
    },
    {
      'title': 'Redis Cache Eviction',
      'detail':
          'Làm sạch bộ nhớ đệm Cache tự động khi có thay đổi dữ liệu trang trại',
      'time': '09:20',
      'type': 'system',
    },
  ];

  List<Map<String, dynamic>> get _filteredLogs {
    switch (_selectedFilter) {
      case 1:
        return _mockLogs.where((l) => l['type'] == 'security').toList();
      case 2:
        return _mockLogs.where((l) => l['type'] == 'iot').toList();
      case 3:
        return _mockLogs.where((l) => l['type'] == 'farm').toList();
      case 4:
        return _mockLogs
            .where((l) => l['type'] == 'ai' || l['type'] == 'system')
            .toList();
      case 0:
      default:
        return _mockLogs;
    }
  }

  _AuditVisualStyle _styleForType(String type) {
    switch (type) {
      case 'security':
        return const _AuditVisualStyle(
          label: 'Bảo mật',
          icon: Icons.lock_rounded,
          color: AdminTokens.danger,
          softBg: AdminTokens.dangerSoft,
          borderColor: AdminTokens.dangerBorder,
        );
      case 'iot':
        return const _AuditVisualStyle(
          label: 'IoT',
          icon: Icons.sensors_rounded,
          color: AdminTokens.warning,
          softBg: AdminTokens.warningSoft,
          borderColor: AdminTokens.warningBorder,
        );
      case 'farm':
        return const _AuditVisualStyle(
          label: 'Trang trại',
          icon: Icons.eco_rounded,
          color: AdminTokens.brandDark,
          softBg: AdminTokens.brandSoft,
          borderColor: AdminTokens.brandBorder,
        );
      case 'ai':
        return const _AuditVisualStyle(
          label: 'Quét AI',
          icon: Icons.document_scanner_rounded,
          color: AdminTokens.info,
          softBg: AdminTokens.infoSoft,
          borderColor: AdminTokens.infoBorder,
        );
      case 'system':
      default:
        return const _AuditVisualStyle(
          label: 'Hệ thống',
          icon: Icons.bolt_rounded,
          color: AdminTokens.inkSecondary,
          softBg: AdminTokens.surfaceMuted,
          borderColor: AdminTokens.borderStrong,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final pageResult = queryAndPaginate<Map<String, dynamic>>(
      items: _filteredLogs,
      query: _searchQuery,
      page: _currentPage,
      pageSize: kDefaultSmartPageSize,
      searchFields: (l) => [
        l['title']?.toString(),
        l['detail']?.toString(),
        l['time']?.toString(),
      ],
    );
    final logs = pageResult.pageItems;

    return AdminScaffold(
      title: 'Nhật ký An ninh & Audit',
      subtitle: 'Lịch sử truy cập & thay đổi hệ thống',
      activeRoute: 'audit_logs',
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.fromLTRB(
              AdminTokens.sp16,
              AdminTokens.sp12,
              AdminTokens.sp16,
              AdminTokens.sp12,
            ),
            decoration: const BoxDecoration(
              color: AdminTokens.surface,
              border: Border(
                bottom: BorderSide(color: AdminTokens.border, width: 1),
              ),
            ),
            child: Column(
              children: [
                LucianSlidingTabs(
                  tabs: _filterLabels,
                  selectedIndex: _selectedFilter,
                  onChanged: (idx) => setState(() {
                    _selectedFilter = idx;
                    _currentPage = 1;
                  }),
                ),
                const SizedBox(height: AdminTokens.sp8),
                SmartSearchFilterBar(
                  controller: _searchController,
                  query: _searchQuery,
                  hintText: 'Tìm nhật ký theo tiêu đề, IP, chi tiết...',
                  onQueryChanged: (val) => setState(() {
                    _searchQuery = val;
                    _currentPage = 1;
                  }),
                  onReset: () {
                    _searchController.clear();
                    setState(() {
                      _searchQuery = '';
                      _selectedFilter = 0;
                      _currentPage = 1;
                    });
                  },
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AdminTokens.sp16,
              AdminTokens.sp12,
              AdminTokens.sp16,
              AdminTokens.sp4,
            ),
            child: AdminSectionHeader(
              title: 'Sự kiện gần đây',
              count: pageResult.totalItems,
            ),
          ),
          Expanded(
            child: logs.isEmpty
                ? LucianEmptyState(
                    icon: Icons.security_rounded,
                    title: 'Không có nhật ký phù hợp',
                    subtitle: 'Không tìm thấy sự kiện nào trong bộ lọc này.',
                    actionLabel: 'Xem tất cả',
                    actionIcon: Icons.filter_alt_off_rounded,
                    onAction: () {
                      _searchController.clear();
                      setState(() {
                        _selectedFilter = 0;
                        _searchQuery = '';
                        _currentPage = 1;
                      });
                    },
                  )
                : ListView.builder(
                    padding: const EdgeInsets.all(AdminTokens.sp16),
                    itemCount: logs.length,
                    itemBuilder: (context, idx) {
                      final log = logs[idx];
                      final String type = (log['type'] ?? 'system').toString();
                      final _AuditVisualStyle style = _styleForType(type);

                      return Container(
                        key: ValueKey('audit_${type}_${log['time']}_$idx'),
                        margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
                        padding: const EdgeInsets.all(AdminTokens.sp16),
                        decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Container(
                                  width: 38,
                                  height: 38,
                                  decoration: BoxDecoration(
                                    color: style.softBg,
                                    borderRadius: BorderRadius.circular(AdminTokens.rSm),
                                    border: Border.all(color: style.borderColor),
                                  ),
                                  alignment: Alignment.center,
                                  child: Icon(style.icon, size: 19, color: style.color),
                                ),
                                const SizedBox(width: AdminTokens.sp12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        log['title'] as String,
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                          fontSize: 14.5,
                                          color: AdminTokens.ink,
                                          height: 1.25,
                                        ),
                                      ),
                                      const SizedBox(height: AdminTokens.sp8),
                                      Wrap(
                                        spacing: AdminTokens.sp8,
                                        runSpacing: AdminTokens.sp4,
                                        crossAxisAlignment: WrapCrossAlignment.center,
                                        children: [
                                          LucianStatusPill(
                                            label: style.label,
                                            icon: style.icon,
                                            color: style.color,
                                            backgroundColor: style.softBg,
                                            borderColor: style.borderColor,
                                          ),
                                          Row(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              const Icon(
                                                Icons.schedule_rounded,
                                                size: 13,
                                                color: AdminTokens.inkSubtle,
                                              ),
                                              const SizedBox(width: 4),
                                              Text(
                                                log['time'] as String,
                                                style: const TextStyle(
                                                  fontSize: 12,
                                                  color: AdminTokens.inkSubtle,
                                                  fontWeight: FontWeight.w700,
                                                  fontFeatures: [
                                                    FontFeature.tabularFigures(),
                                                  ],
                                                ),
                                              ),
                                            ],
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: AdminTokens.sp12),
                            const Divider(height: 1, color: AdminTokens.border),
                            const SizedBox(height: AdminTokens.sp8),
                            Text(
                              log['detail'] as String,
                              style: const TextStyle(
                                fontSize: 13,
                                color: AdminTokens.inkSecondary,
                                height: 1.45,
                              ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
          ),
          if (pageResult.totalItems > 0)
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AdminTokens.sp16,
                AdminTokens.sp4,
                AdminTokens.sp16,
                AdminTokens.sp12,
              ),
              child: SmartPaginationBar(
                pageResult: pageResult,
                onPageChanged: (p) => setState(() => _currentPage = p),
              ),
            ),
        ],
      ),
    );
  }
}

class _AuditVisualStyle {
  final String label;
  final IconData icon;
  final Color color;
  final Color softBg;
  final Color borderColor;

  const _AuditVisualStyle({
    required this.label,
    required this.icon,
    required this.color,
    required this.softBg,
    required this.borderColor,
  });
}

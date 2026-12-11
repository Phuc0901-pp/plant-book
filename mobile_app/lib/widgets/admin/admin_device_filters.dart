import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';

class AdminDeviceFiltersHeader extends StatelessWidget {
  final int totalCount;
  final int activeCount;
  final int selectedTabIndex;
  final ValueChanged<int> onTabChanged;

  const AdminDeviceFiltersHeader({
    super.key,
    required this.totalCount,
    required this.activeCount,
    required this.selectedTabIndex,
    required this.onTabChanged,
  });

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(AdminTokens.sp16, AdminTokens.sp16, AdminTokens.sp16, AdminTokens.sp8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: LucianMetricCard(
                      label: 'Module IoT',
                      value: totalCount,
                      unit: 'module',
                      icon: Icons.hub_rounded,
                      accentColor: AdminTokens.brandDark,
                      softBg: AdminTokens.brandSoft,
                      subtitle: 'Tổng cấu hình API',
                    ),
                  ),
                  const SizedBox(width: AdminTokens.sp12),
                  Expanded(
                    child: LucianMetricCard(
                      label: 'Đang hoạt động',
                      value: activeCount,
                      unit: 'module',
                      icon: Icons.sensors_rounded,
                      accentColor: AdminTokens.info,
                      softBg: AdminTokens.infoSoft,
                      subtitle: 'Đang đồng bộ dữ liệu',
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AdminTokens.sp12),
            LucianSlidingTabs(
              tabs: const ['Tất cả', 'Hoạt động', 'Tạm dừng'],
              selectedIndex: selectedTabIndex,
              onChanged: onTabChanged,
            ),
          ],
        ),
      ),
    );
  }
}

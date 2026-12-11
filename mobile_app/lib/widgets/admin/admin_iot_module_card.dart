import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'admin_iot_models.dart';

class AdminIotModuleCard extends StatelessWidget {
  final Map<String, dynamic> mod;
  final String name;
  final String farmCustomer;
  final String apiUrl;
  final int uidCount;
  final bool isTesting;
  final bool isToggling;
  final bool isDeleting;
  final VoidCallback? onTest;
  final VoidCallback onEdit;
  final VoidCallback? onToggleActive;
  final VoidCallback? onDelete;

  const AdminIotModuleCard({
    super.key,
    required this.mod,
    required this.name,
    required this.farmCustomer,
    required this.apiUrl,
    required this.uidCount,
    this.isTesting = false,
    this.isToggling = false,
    this.isDeleting = false,
    this.onTest,
    required this.onEdit,
    this.onToggleActive,
    this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    final method = (mod['http_method'] ?? 'GET').toString().toUpperCase();
    final isActive = mod['is_active'] != false;
    final pollSec = int.tryParse((mod['poll_interval_sec'] ?? '300').toString()) ?? 300;
    final lastSync = (mod['last_sync_status'] ?? (mod['last_http_status'] != null ? 'HTTP ${mod['last_http_status']}' : '')).toString().trim();
    final lastError = (mod['last_error'] ?? '').toString().trim();
    final savedFields = parseSavedIotChartConfig(mod['chart_config']);
    final kpiCount = savedFields.where((f) => f.showInKpi).length;
    final tableCount = savedFields.where((f) => f.showInTable).length;
    final chartCount = savedFields.where((f) => f.chartType != 'none').length;

    return RepaintBoundary(
      child: Container(
        margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
        padding: const EdgeInsets.all(AdminTokens.sp16),
        decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg, borderColor: isActive ? AdminTokens.border : AdminTokens.warningBorder),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 42, height: 42,
                  decoration: BoxDecoration(
                    color: isActive ? AdminTokens.brandSoft : AdminTokens.warningSoft,
                    borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    border: Border.all(color: isActive ? AdminTokens.brandBorder : AdminTokens.warningBorder),
                  ),
                  alignment: Alignment.center,
                  child: Icon(Icons.hub_rounded, color: isActive ? AdminTokens.brandDark : AdminTokens.warning, size: 21),
                ),
                const SizedBox(width: AdminTokens.sp12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: AdminTokens.ink)),
                    const SizedBox(height: 2),
                    Text(farmCustomer, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AdminTokens.inkMuted, fontWeight: FontWeight.w500)),
                  ]),
                ),
                const SizedBox(width: AdminTokens.sp8),
                LucianStatusPill(
                  label: isActive ? 'Hoạt động' : 'Tạm dừng',
                  icon: isActive ? Icons.check_circle_rounded : Icons.pause_circle_rounded,
                  color: isActive ? AdminTokens.brandDark : AdminTokens.warning,
                  backgroundColor: isActive ? AdminTokens.brandSoft : AdminTokens.warningSoft,
                  borderColor: isActive ? AdminTokens.brandBorder : AdminTokens.warningBorder,
                ),
              ],
            ),
            const SizedBox(height: AdminTokens.sp12),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12, vertical: AdminTokens.sp8),
              decoration: BoxDecoration(color: AdminTokens.surfaceSubtle, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
              child: Row(children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: method == 'POST' ? AdminTokens.warningSoft : AdminTokens.infoSoft,
                    borderRadius: BorderRadius.circular(AdminTokens.rSm),
                    border: Border.all(color: method == 'POST' ? AdminTokens.warningBorder : AdminTokens.infoBorder),
                  ),
                  child: Text(method, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: method == 'POST' ? AdminTokens.warning : AdminTokens.info)),
                ),
                const SizedBox(width: AdminTokens.sp8),
                Expanded(child: Text(apiUrl, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AdminTokens.inkSecondary, fontWeight: FontWeight.w600))),
              ]),
            ),
            const SizedBox(height: AdminTokens.sp12),
            Wrap(spacing: AdminTokens.sp8, runSpacing: AdminTokens.sp8, children: [
              LucianStatusPill(label: '$uidCount UID gắn kết', icon: Icons.nfc_rounded, color: AdminTokens.info, backgroundColor: AdminTokens.infoSoft, borderColor: AdminTokens.infoBorder),
              if (savedFields.isNotEmpty)
                LucianStatusPill(label: 'KPI: $kpiCount · Bảng: $tableCount · Đồ thị: $chartCount', icon: Icons.dashboard_customize_rounded, color: AdminTokens.brandDark, backgroundColor: AdminTokens.brandSoft, borderColor: AdminTokens.brandBorder),
              LucianStatusPill(label: 'Chu kỳ ${pollSec}s', icon: Icons.schedule_rounded, color: AdminTokens.inkSecondary, backgroundColor: AdminTokens.surfaceMuted, borderColor: AdminTokens.border),
              if (lastSync.isNotEmpty)
                LucianStatusPill(
                  label: lastSync,
                  icon: lastError.isNotEmpty ? Icons.error_outline_rounded : Icons.sync_rounded,
                  color: lastError.isNotEmpty ? AdminTokens.dangerText : AdminTokens.brandDark,
                  backgroundColor: lastError.isNotEmpty ? AdminTokens.dangerSoft : AdminTokens.brandSoft,
                  borderColor: lastError.isNotEmpty ? AdminTokens.dangerBorder : AdminTokens.brandBorder,
                ),
            ]),
            const SizedBox(height: AdminTokens.sp12),
            Row(children: [
              Expanded(child: _btn(isTesting, onTest, Icons.wifi_tethering_rounded, isTesting ? 'Đang test...' : 'Test kết nối', AdminTokens.info, AdminTokens.infoSoft, AdminTokens.infoBorder)),
              const SizedBox(width: AdminTokens.sp8),
              Expanded(child: ElevatedButton.icon(onPressed: onEdit, icon: const Icon(Icons.edit_rounded, size: 18), label: const Text('Chỉnh sửa', maxLines: 1, overflow: TextOverflow.ellipsis), style: ElevatedButton.styleFrom(backgroundColor: AdminTokens.brandDark, foregroundColor: Colors.white, elevation: 0, minimumSize: const Size(0, AdminTokens.touchMin), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd)), textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)))),
            ]),
            const SizedBox(height: AdminTokens.sp8),
            Row(children: [
              Expanded(child: _btn(isToggling, onToggleActive, isActive ? Icons.pause_circle_outline_rounded : Icons.play_circle_outline_rounded, isToggling ? 'Đang lưu...' : (isActive ? 'Vô hiệu hóa' : 'Kích hoạt lại'), isActive ? AdminTokens.warning : AdminTokens.brandDark, isActive ? AdminTokens.warningSoft : AdminTokens.brandSoft, isActive ? AdminTokens.warningBorder : AdminTokens.brandBorder)),
              const SizedBox(width: AdminTokens.sp8),
              Expanded(child: _btn(isDeleting, onDelete, Icons.delete_outline_rounded, isDeleting ? 'Đang gỡ...' : 'Gỡ Module', AdminTokens.dangerText, AdminTokens.dangerSoft, AdminTokens.dangerBorder)),
            ]),
          ],
        ),
      ),
    );
  }

  Widget _btn(bool busy, VoidCallback? onTap, IconData icon, String label, Color fg, Color bg, Color bd) {
    return OutlinedButton.icon(
      onPressed: onTap,
      icon: busy ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : Icon(icon, size: 18),
      label: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
      style: OutlinedButton.styleFrom(foregroundColor: fg, backgroundColor: bg, side: BorderSide(color: bd), minimumSize: const Size(0, AdminTokens.touchMin), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd)), textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
    );
  }
}

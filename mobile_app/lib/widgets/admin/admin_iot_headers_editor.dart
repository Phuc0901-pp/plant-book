import 'package:flutter/material.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'admin_iot_models.dart';
import 'admin_iot_styles.dart';

class AdminIotHeadersEditor extends StatelessWidget {
  final List<IotHeaderRow> headerRows;
  final bool expanded;
  final bool disabled;
  final VoidCallback onAddHeader;
  final ValueChanged<int> onRemoveHeader;
  final VoidCallback onMutated;

  const AdminIotHeadersEditor({
    super.key,
    required this.headerRows,
    required this.expanded,
    required this.disabled,
    required this.onAddHeader,
    required this.onRemoveHeader,
    required this.onMutated,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: BoxDecoration(
        color: AdminTokens.surfaceSubtle,
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        border: Border.all(color: AdminTokens.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.vpn_key_rounded, size: 17, color: AdminTokens.inkSecondary),
              const SizedBox(width: AdminTokens.sp8),
              Expanded(
                child: Text(
                  'Headers xác thực (${headerRows.length})',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AdminTokens.ink),
                ),
              ),
              TextButton.icon(
                onPressed: disabled ? null : onAddHeader,
                icon: const Icon(Icons.add_rounded, size: 17),
                label: const Text('Thêm Header'),
              ),
            ],
          ),
          if (expanded && headerRows.isNotEmpty) ...[
            const SizedBox(height: AdminTokens.sp8),
            for (int idx = 0; idx < headerRows.length; idx++)
              Padding(
                padding: const EdgeInsets.only(bottom: AdminTokens.sp8),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Expanded(
                      flex: 4,
                      child: TextFormField(
                        initialValue: headerRows[idx].key,
                        decoration: iotCompactDecoration(hint: 'VD: Authorization'),
                        onChanged: (v) {
                          headerRows[idx].key = v;
                          onMutated();
                        },
                      ),
                    ),
                    const SizedBox(width: AdminTokens.sp8),
                    Expanded(
                      flex: 5,
                      child: headerRows[idx].keepExisting
                          ? InkWell(
                              onTap: () {
                                headerRows[idx].keepExisting = false;
                                onMutated();
                              },
                              borderRadius: BorderRadius.circular(AdminTokens.rSm),
                              child: Container(
                                constraints: const BoxConstraints(minHeight: 42),
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                decoration: BoxDecoration(
                                  color: AdminTokens.brandSoft,
                                  borderRadius: BorderRadius.circular(AdminTokens.rSm),
                                  border: Border.all(color: AdminTokens.brandBorder),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(Icons.lock_rounded, size: 14, color: AdminTokens.brandDark),
                                    const SizedBox(width: 6),
                                    Expanded(
                                      child: Text(
                                        headerRows[idx].valueMasked.isNotEmpty ? headerRows[idx].valueMasked : 'Giữ bí mật cũ',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AdminTokens.brandDark),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            )
                          : TextFormField(
                              initialValue: headerRows[idx].value,
                              decoration: iotCompactDecoration(hint: 'Bearer token...'),
                              onChanged: (v) {
                                headerRows[idx].value = v;
                                onMutated();
                              },
                            ),
                    ),
                    IconButton(
                      tooltip: 'Xóa Header',
                      constraints: const BoxConstraints(minWidth: AdminTokens.touchMin, minHeight: AdminTokens.touchMin),
                      onPressed: disabled ? null : () => onRemoveHeader(idx),
                      icon: const Icon(Icons.delete_outline_rounded, color: AdminTokens.dangerText, size: 20),
                    ),
                  ],
                ),
              ),
          ] else if (headerRows.isEmpty)
            const Text('Tùy chọn: Thêm Bearer Token / API Key nếu endpoint yêu cầu.', style: TextStyle(fontSize: 12, color: AdminTokens.inkMuted)),
        ],
      ),
    );
  }
}

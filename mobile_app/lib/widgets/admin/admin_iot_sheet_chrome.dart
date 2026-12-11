import 'package:flutter/material.dart';
import '../../core/theme/admin_design_tokens.dart';

class AdminIotSheetHeader extends StatelessWidget {
  final bool isEdit;
  final bool busy;
  final VoidCallback onClose;

  const AdminIotSheetHeader({super.key, required this.isEdit, required this.busy, required this.onClose});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 40, height: 40,
          decoration: BoxDecoration(color: AdminTokens.brandSoft, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.brandBorder)),
          alignment: Alignment.center,
          child: const Icon(Icons.hub_rounded, color: AdminTokens.brandDark, size: 20),
        ),
        const SizedBox(width: AdminTokens.sp12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(isEdit ? 'Chỉnh sửa Module IoT' : 'Gắn Module IoT mới', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AdminTokens.ink, fontSize: 16, fontWeight: FontWeight.w800)),
              const Text('Kiểm tra API & cấu hình Khối, Bảng, Đồ thị', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: AdminTokens.inkMuted, fontSize: 12)),
            ],
          ),
        ),
        IconButton(tooltip: 'Đóng', onPressed: busy ? null : onClose, icon: const Icon(Icons.close_rounded)),
      ],
    );
  }
}

class AdminIotSheetActions extends StatelessWidget {
  final bool isEdit;
  final bool showDelete;
  final bool isSaving;
  final bool isInspecting;
  final VoidCallback onSave;
  final VoidCallback onDelete;

  const AdminIotSheetActions({
    super.key,
    required this.isEdit,
    required this.showDelete,
    required this.isSaving,
    required this.isInspecting,
    required this.onSave,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ElevatedButton.icon(
          onPressed: isSaving ? null : onSave,
          icon: isSaving
              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
              : const Icon(Icons.save_rounded, size: 18),
          label: Text(isSaving ? 'Đang lưu...' : (isEdit ? 'Cập nhật Module' : 'Lưu & Gắn Module')),
          style: ElevatedButton.styleFrom(
            backgroundColor: AdminTokens.brandDark, foregroundColor: Colors.white, elevation: 0,
            minimumSize: const Size(double.infinity, AdminTokens.touchMin),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd)),
            textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
          ),
        ),
        if (showDelete) ...[
          const SizedBox(height: AdminTokens.sp8),
          OutlinedButton.icon(
            onPressed: isSaving || isInspecting ? null : onDelete,
            icon: const Icon(Icons.delete_outline_rounded, size: 18),
            label: const Text('Gỡ Module khỏi trang trại'),
            style: OutlinedButton.styleFrom(
              foregroundColor: AdminTokens.dangerText, backgroundColor: AdminTokens.dangerSoft,
              side: const BorderSide(color: AdminTokens.dangerBorder),
              minimumSize: const Size(double.infinity, AdminTokens.touchMin),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd)),
              textStyle: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ],
    );
  }
}

class AdminIotInspectButton extends StatelessWidget {
  final bool busy;
  final bool isInspecting;
  final VoidCallback onInspect;

  const AdminIotInspectButton({super.key, required this.busy, required this.isInspecting, required this.onInspect});

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: busy ? null : onInspect,
      icon: isInspecting ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.radar_rounded, size: 19),
      label: Text(isInspecting ? 'Đang đọc & phân tích dữ liệu API...' : 'Đọc thử & Phân tích dữ liệu API', maxLines: 1, overflow: TextOverflow.ellipsis),
      style: OutlinedButton.styleFrom(
        foregroundColor: AdminTokens.info, backgroundColor: AdminTokens.infoSoft,
        side: const BorderSide(color: AdminTokens.infoBorder, width: 1.2),
        minimumSize: const Size(double.infinity, AdminTokens.touchMin),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd)),
        textStyle: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
      ),
    );
  }
}

class AdminIotActiveSwitch extends StatelessWidget {
  final bool isActive;
  final bool disabled;
  final ValueChanged<bool> onChanged;

  const AdminIotActiveSwitch({super.key, required this.isActive, required this.disabled, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AdminTokens.surfaceSubtle,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), side: const BorderSide(color: AdminTokens.border)),
      clipBehavior: Clip.antiAlias,
      child: SwitchListTile.adaptive(
        value: isActive, activeColor: AdminTokens.brandDark, onChanged: disabled ? null : onChanged,
        title: const Text('Kích hoạt đồng bộ tự động', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: AdminTokens.ink)),
        subtitle: Text(isActive ? 'Module đang thu thập dữ liệu theo chu kỳ' : 'Tạm dừng thu thập dữ liệu từ API', style: const TextStyle(fontSize: 12, color: AdminTokens.inkMuted)),
      ),
    );
  }
}

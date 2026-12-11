import 'package:flutter/material.dart';
import '../../core/theme/admin_design_tokens.dart';

class IotStepHeader extends StatelessWidget {
  final String step;
  final String title;
  final String subtitle;

  const IotStepHeader({super.key, required this.step, required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 24,
          height: 24,
          decoration: const BoxDecoration(color: AdminTokens.brandDark, shape: BoxShape.circle),
          alignment: Alignment.center,
          child: Text(step, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)),
        ),
        const SizedBox(width: AdminTokens.sp8),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: AdminTokens.ink)),
              Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AdminTokens.inkMuted)),
            ],
          ),
        ),
      ],
    );
  }
}

class IotLabeledField extends StatelessWidget {
  final String label;
  final Widget child;

  const IotLabeledField({super.key, required this.label, required this.child});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AdminTokens.inkSecondary, fontSize: 12.5, fontWeight: FontWeight.w700)),
        const SizedBox(height: 6),
        child,
      ],
    );
  }
}

InputDecoration iotInputDecoration({required String hint, required IconData icon}) {
  return InputDecoration(
    hintText: hint,
    hintStyle: const TextStyle(color: AdminTokens.inkSubtle, fontSize: 13),
    prefixIcon: Icon(icon, size: 19, color: AdminTokens.inkMuted),
    filled: true,
    fillColor: AdminTokens.surfaceSubtle,
    constraints: const BoxConstraints(minHeight: AdminTokens.touchMin),
    contentPadding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12, vertical: 13),
    border: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.border)),
    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.border)),
    focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.brandDark, width: 1.5)),
  );
}

InputDecoration iotCompactDecoration({String? label, String? hint}) {
  return InputDecoration(
    labelText: label,
    hintText: hint,
    isDense: true,
    labelStyle: const TextStyle(color: AdminTokens.inkSecondary, fontSize: 12, fontWeight: FontWeight.w600),
    hintStyle: const TextStyle(color: AdminTokens.inkSubtle, fontSize: 12),
    filled: true,
    fillColor: AdminTokens.surfaceSubtle,
    contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
    border: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rSm), borderSide: const BorderSide(color: AdminTokens.border)),
    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rSm), borderSide: const BorderSide(color: AdminTokens.border)),
    focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rSm), borderSide: const BorderSide(color: AdminTokens.brandDark, width: 1.4)),
  );
}

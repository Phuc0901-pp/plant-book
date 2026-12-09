import 'package:flutter/material.dart';
import '../pages/legal_document_page.dart';
import '../utils/theme.dart';

class LegalConsentBox extends StatelessWidget {
  final bool agreePrivacy;
  final bool agreeTerms;
  final void Function(bool privacy, bool terms) onChanged;
  final void Function(LegalDocType docType) onOpenDoc;

  const LegalConsentBox({
    super.key,
    required this.agreePrivacy,
    required this.agreeTerms,
    required this.onChanged,
    required this.onOpenDoc,
  });

  @override
  Widget build(BuildContext context) {
    final allAgreed = agreePrivacy && agreeTerms;
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: allAgreed ? AppTheme.greenSurface : const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: allAgreed ? AppTheme.green.withOpacity(0.45) : AppTheme.grayBorder,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            onTap: () => onChanged(!allAgreed, !allAgreed),
            borderRadius: BorderRadius.circular(8),
            child: Row(
              children: [
                Checkbox(
                  key: const Key('consent_all_checkbox'),
                  value: allAgreed,
                  activeColor: AppTheme.green,
                  visualDensity: VisualDensity.compact,
                  onChanged: (v) => onChanged(v ?? false, v ?? false),
                ),
                const Expanded(
                  child: Text(
                    'Đồng ý tất cả',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: AppTheme.textMain),
                  ),
                ),
              ],
            ),
          ),
          const Divider(height: 8, color: AppTheme.grayBorder),
          _buildItemRow(
            checkboxKey: const Key('consent_privacy_checkbox'),
            value: agreePrivacy,
            linkLabel: 'Chính sách Bảo mật',
            onToggle: (v) => onChanged(v, agreeTerms),
            onTapLink: () => onOpenDoc(LegalDocType.privacy),
          ),
          _buildItemRow(
            checkboxKey: const Key('consent_terms_checkbox'),
            value: agreeTerms,
            linkLabel: 'Điều khoản Sử dụng',
            onToggle: (v) => onChanged(agreePrivacy, v),
            onTapLink: () => onOpenDoc(LegalDocType.terms),
          ),
        ],
      ),
    );
  }

  Widget _buildItemRow({
    required Key checkboxKey,
    required bool value,
    required String linkLabel,
    required ValueChanged<bool> onToggle,
    required VoidCallback onTapLink,
  }) {
    return Row(
      children: [
        Checkbox(
          key: checkboxKey,
          value: value,
          activeColor: AppTheme.green,
          visualDensity: VisualDensity.compact,
          onChanged: (v) => onToggle(v ?? false),
        ),
        Expanded(
          child: Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              const Text('Tôi đồng ý với ', style: TextStyle(fontSize: 12, color: AppTheme.textMuted)),
              GestureDetector(
                onTap: onTapLink,
                child: Text(
                  linkLabel,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.greenDark,
                    decoration: TextDecoration.underline,
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'gs1_sync_state.dart';

class Gs1VerificationBadge extends StatelessWidget {
  final Gs1SyncStatus status;
  final String? vnuidHash;

  const Gs1VerificationBadge({
    super.key,
    required this.status,
    this.vnuidHash,
  });

  @override
  Widget build(BuildContext context) {
    final meta = describeGs1SyncStatus(status, vnuidHash: vnuidHash);
    final (IconData icon, Color fg, Color bg, Color border) = switch (meta.tone) {
      Gs1BadgeTone.verified => (
        Icons.verified_user_rounded,
        AdminTokens.brandDark,
        AdminTokens.brandSoft,
        AdminTokens.brandBorder,
      ),
      Gs1BadgeTone.info => (
        Icons.cloud_off_rounded,
        AdminTokens.info,
        AdminTokens.infoSoft,
        AdminTokens.infoBorder,
      ),
      Gs1BadgeTone.warning => (
        Icons.schedule_send_rounded,
        AdminTokens.warning,
        AdminTokens.warningSoft,
        AdminTokens.warningBorder,
      ),
      Gs1BadgeTone.neutral => (
        Icons.enhanced_encryption_rounded,
        AdminTokens.inkSecondary,
        AdminTokens.surfaceMuted,
        AdminTokens.borderStrong,
      ),
    };

    return LucianStatusPill(
      label: meta.title,
      icon: icon,
      color: fg,
      backgroundColor: bg,
      borderColor: border,
    );
  }
}

class Gs1TechnicalProofCard extends StatefulWidget {
  final String gs1Path;
  final String? gtin;
  final String? serialOrLot;
  final String? vnuidHash;
  final Gs1SyncStatus status;

  const Gs1TechnicalProofCard({
    super.key,
    required this.gs1Path,
    this.gtin,
    this.serialOrLot,
    this.vnuidHash,
    this.status = Gs1SyncStatus.localSigned,
  });

  @override
  State<Gs1TechnicalProofCard> createState() => _Gs1TechnicalProofCardState();
}

class _Gs1TechnicalProofCardState extends State<Gs1TechnicalProofCard> {
  bool _expanded = false;
  bool _copied = false;

  Future<void> _copyValue(String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (!mounted) return;
    setState(() => _copied = true);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Đã sao chép mã định danh GS1 / VNUID'),
        duration: Duration(seconds: 2),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final duration = AdminTokens.resolveDuration(context, AdminTokens.fastDuration);
    final meta = describeGs1SyncStatus(widget.status, vnuidHash: widget.vnuidHash);
    return Container(
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
      padding: const EdgeInsets.all(AdminTokens.sp16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Gs1VerificationBadge(status: widget.status, vnuidHash: widget.vnuidHash)),
              const SizedBox(width: AdminTokens.sp8),
              SizedBox(
                height: AdminTokens.touchMin,
                child: TextButton.icon(
                  onPressed: () => setState(() => _expanded = !_expanded),
                  icon: Icon(_expanded ? Icons.expand_less_rounded : Icons.expand_more_rounded),
                  label: Text(_expanded ? 'Thu gọn' : 'Chi tiết GS1'),
                ),
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp8),
          Text(
            meta.subtitle,
            style: const TextStyle(fontSize: 12.5, color: AdminTokens.inkMuted),
          ),
          AnimatedSize(
            duration: duration,
            curve: AdminTokens.ease,
            child: _expanded
                ? Padding(
                    padding: const EdgeInsets.only(top: AdminTokens.sp12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (widget.gtin != null)
                          _kvRow('GTIN / GLN', widget.gtin!),
                        if (widget.serialOrLot != null)
                          _kvRow('Serial / Lot', widget.serialOrLot!),
                        _kvRow('GS1 Path', widget.gs1Path),
                        if (widget.vnuidHash != null && widget.vnuidHash!.isNotEmpty)
                          _kvRow('Bằng chứng số', widget.vnuidHash!),
                        const SizedBox(height: AdminTokens.sp12),
                        SizedBox(
                          height: AdminTokens.touchMin,
                          width: double.infinity,
                          child: OutlinedButton.icon(
                            onPressed: () => _copyValue(widget.vnuidHash ?? widget.gs1Path),
                            icon: Icon(_copied ? Icons.check_rounded : Icons.copy_rounded),
                            label: Text(_copied ? 'Đã sao chép' : 'Sao chép mã bằng chứng'),
                          ),
                        ),
                      ],
                    ),
                  )
                : const SizedBox.shrink(),
          ),
        ],
      ),
    );
  }

  Widget _kvRow(String label, String val) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Text(label, style: const TextStyle(fontSize: 12.5, color: AdminTokens.inkSubtle)),
          const SizedBox(width: AdminTokens.sp12),
          Expanded(
            child: Text(
              val,
              textAlign: TextAlign.end,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AdminTokens.ink),
            ),
          ),
        ],
      ),
    );
  }
}

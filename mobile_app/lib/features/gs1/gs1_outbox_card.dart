import 'package:flutter/material.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'gs1_sync_state.dart';
import 'gs1_verification_badge.dart';

class Gs1OutboxEntry {
  final int id;
  final String gs1Path;
  final String status;
  final String? txHash;

  const Gs1OutboxEntry({
    required this.id,
    required this.gs1Path,
    required this.status,
    this.txHash,
  });
}

class Gs1OutboxCard extends StatelessWidget {
  final Gs1OutboxEntry entry;
  final bool retrying;
  final VoidCallback onRetry;

  const Gs1OutboxCard({
    super.key,
    required this.entry,
    required this.retrying,
    required this.onRetry,
  });

  Gs1SyncStatus _mapStatus(String s) => switch (s) {
    'anchored' || 'dry_run' => Gs1SyncStatus.anchoredNdachain,
    'pending' || 'processing' => Gs1SyncStatus.queuedVnuid,
    _ => Gs1SyncStatus.localSigned,
  };

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(entry.gs1Path, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
          const SizedBox(height: AdminTokens.sp8),
          Row(
            children: [
              Expanded(child: Gs1VerificationBadge(status: _mapStatus(entry.status), vnuidHash: entry.txHash)),
              const SizedBox(width: AdminTokens.sp8),
              SizedBox(
                height: AdminTokens.touchMin,
                child: OutlinedButton(
                  onPressed: retrying ? null : onRetry,
                  child: const Text('Thử gửi lại'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';

List<Map<String, dynamic>> computeIotPreviewReadings(Map<String, dynamic>? inspectResult, bool showAll) {
  final raw = inspectResult?['preview_readings'];
  final preview = raw is List ? raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : const <Map<String, dynamic>>[];
  if (showAll) return preview;
  final seen = <String>{};
  return [for (final r in preview) if ((r['metric_key'] ?? r['label'] ?? '').toString().trim().isEmpty || seen.add((r['metric_key'] ?? r['label'] ?? '').toString().trim())) r];
}

class AdminIotInspectPreviewCard extends StatelessWidget {
  final Map<String, dynamic> inspectResult;
  final List<Map<String, dynamic>> previewReadings;
  final int totalRawCount;
  final int visibleCount;
  final bool showAll;
  final VoidCallback onToggleShowAll;

  const AdminIotInspectPreviewCard({
    super.key,
    required this.inspectResult,
    required this.previewReadings,
    required this.totalRawCount,
    required this.visibleCount,
    required this.showAll,
    required this.onToggleShowAll,
  });

  @override
  Widget build(BuildContext context) {
    final ok = inspectResult['success'] == true || inspectResult['ok'] == true;
    final statusCode = inspectResult['http_status'] ?? inspectResult['status'] ?? '—';
    final latency = inspectResult['latency_ms'] ?? 0;
    final kind = (inspectResult['response_kind'] ?? '—').toString();
    final schema = inspectResult['iso_schema'];
    final detectedUid = schema is Map && schema['detected_uid'] != null ? schema['detected_uid'].toString().trim() : '';
    final metricsCount = int.tryParse((inspectResult['preview_metrics_count'] ?? previewReadings.length).toString()) ?? previewReadings.length;

    return RepaintBoundary(
      child: Container(
        padding: const EdgeInsets.all(AdminTokens.sp12),
        decoration: BoxDecoration(
          color: ok ? AdminTokens.brandSoft : AdminTokens.dangerSoft,
          borderRadius: BorderRadius.circular(AdminTokens.rMd),
          border: Border.all(color: ok ? AdminTokens.brandBorder : AdminTokens.dangerBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              spacing: AdminTokens.sp8,
              runSpacing: AdminTokens.sp8,
              children: [
                LucianStatusPill(
                  label: 'HTTP $statusCode · ${latency}ms',
                  icon: ok ? Icons.check_circle_rounded : Icons.error_rounded,
                  color: ok ? AdminTokens.brandDark : AdminTokens.dangerText,
                  backgroundColor: AdminTokens.surface,
                  borderColor: ok ? AdminTokens.brandBorder : AdminTokens.dangerBorder,
                ),
                LucianStatusPill(
                  label: '$kind · $metricsCount chỉ số',
                  icon: Icons.data_object_rounded,
                  color: AdminTokens.info,
                  backgroundColor: AdminTokens.surface,
                  borderColor: AdminTokens.infoBorder,
                ),
                if (detectedUid.isNotEmpty)
                  LucianStatusPill(
                    label: 'UID: $detectedUid',
                    icon: Icons.nfc_rounded,
                    color: AdminTokens.ink,
                    backgroundColor: AdminTokens.surface,
                    borderColor: AdminTokens.border,
                  ),
              ],
            ),
            if (previewReadings.isNotEmpty) ...[
              const SizedBox(height: AdminTokens.sp8),
              Container(
                decoration: BoxDecoration(
                  color: AdminTokens.surface,
                  borderRadius: BorderRadius.circular(AdminTokens.rSm),
                  border: Border.all(color: AdminTokens.border),
                ),
                child: Column(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                      decoration: const BoxDecoration(
                        color: AdminTokens.surfaceSubtle,
                        borderRadius: BorderRadius.vertical(top: Radius.circular(AdminTokens.rSm)),
                      ),
                      child: const Row(
                        children: [
                          Expanded(flex: 5, child: Text('Chỉ số / Metric Key', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AdminTokens.inkSecondary))),
                          Expanded(flex: 3, child: Text('Giá trị', textAlign: TextAlign.right, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AdminTokens.inkSecondary))),
                        ],
                      ),
                    ),
                    for (int i = 0; i < visibleCount; i++) ...[
                      const Divider(height: 1, color: AdminTokens.border),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                        child: Row(
                          children: [
                            Expanded(flex: 5, child: Text((previewReadings[i]['label'] ?? previewReadings[i]['metric_key'] ?? '—').toString(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AdminTokens.ink))),
                            Expanded(flex: 3, child: Text('${previewReadings[i]['value'] ?? previewReadings[i]['metric_value'] ?? '—'} ${(previewReadings[i]['unit'] ?? previewReadings[i]['metric_unit'] ?? '').toString()}'.trim(), textAlign: TextAlign.right, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AdminTokens.brandDark))),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (totalRawCount > visibleCount || showAll)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: onToggleShowAll,
                    child: Text(showAll ? 'Thu gọn (chỉ xem chỉ số đại diện)' : 'Xem tất cả $totalRawCount bản ghi'),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

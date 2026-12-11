import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';
import 'admin_plant_detail_tabs.dart';
import 'admin_plant_extractors.dart';
import 'admin_plant_media_tab.dart';

class AdminPlantLogsTab extends StatelessWidget {
  final List<Map<String, dynamic>> logs;
  final ApiService apiService;

  const AdminPlantLogsTab({super.key, required this.logs, required this.apiService});

  IconData _supplyIcon(String logType) {
    final lower = logType.toLowerCase();
    if (lower.contains('tưới')) return Icons.water_drop_outlined;
    if (lower.contains('nhân công')) return Icons.engineering_outlined;
    if (lower.contains('thu hoạch')) return Icons.shopping_basket_outlined;
    return Icons.inventory_2_outlined;
  }

  @override
  Widget build(BuildContext context) {
    if (logs.isEmpty) {
      return const LucianEmptyState(icon: Icons.history_edu_rounded, title: 'Chưa có nhật ký chăm sóc', subtitle: 'Cây trồng này chưa ghi nhận hoạt động tưới nước, bón phân, phun thuốc hay kiểm tra.');
    }

    double totalInputCost = 0;
    double totalHarvestRevenue = 0;
    for (final log in logs) {
      final fin = extractLogFinanceAndSupply(log, apiService.resolveMediaUrl);
      totalInputCost += fin.cost;
      totalHarvestRevenue += fin.revenue;
    }

    return Column(
      children: [
        if (totalInputCost > 0 || totalHarvestRevenue > 0)
          Container(
            width: double.infinity,
            margin: const EdgeInsets.only(top: AdminTokens.sp12),
            padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12, vertical: AdminTokens.sp8),
            decoration: BoxDecoration(color: AdminTokens.surfaceSubtle, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
            child: Wrap(spacing: AdminTokens.sp8, runSpacing: AdminTokens.sp8, children: [
              if (totalInputCost > 0) LucianStatusPill(label: 'Chi phí đầu vào: ${formatVndCurrency(totalInputCost)}', icon: Icons.payments_outlined, color: AdminTokens.warning, backgroundColor: AdminTokens.warningSoft, borderColor: AdminTokens.warningBorder),
              if (totalHarvestRevenue > 0) LucianStatusPill(label: 'Thu hoạch: +${formatVndCurrency(totalHarvestRevenue)}', icon: Icons.trending_up_rounded, color: AdminTokens.brandDark, backgroundColor: AdminTokens.brandSoft, borderColor: AdminTokens.brandBorder),
            ]),
          ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.only(top: AdminTokens.sp12),
            itemCount: logs.length,
            itemBuilder: (context, idx) {
              final log = logs[idx];
              final logType = pickPlantText([log['log_type']], fallback: 'Chăm sóc');
              final logDate = formatPlantDate(log['log_date'] ?? log['created_at']);
              final note = pickPlantText([log['note']], fallback: '');
              final opName = pickPlantText([log['operator_name'], log['creator_name'], log['creator_email']], fallback: '');
              final fin = extractLogFinanceAndSupply(log, apiService.resolveMediaUrl);
              final logMedia = <String>[
                for (final m in parsePlantJsonList(log['media_urls']))
                  if (apiService.resolveMediaUrl((m is Map ? (m['file_url'] ?? m['url']) : m)?.toString()).isNotEmpty)
                    apiService.resolveMediaUrl((m is Map ? (m['file_url'] ?? m['url']) : m)?.toString()),
              ];

              return RepaintBoundary(
                child: Container(
                  key: ValueKey('plant-log-${log['id'] ?? idx}'),
                  margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
                  padding: const EdgeInsets.all(AdminTokens.sp12),
                  decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd, withShadow: false),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(children: [
                        LucianStatusPill(label: logType, icon: Icons.event_note_rounded, color: AdminTokens.brandDark, backgroundColor: AdminTokens.brandSoft, borderColor: AdminTokens.brandBorder),
                        const SizedBox(width: AdminTokens.sp8),
                        Expanded(child: Text(logDate, textAlign: TextAlign.right, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AdminTokens.inkMuted, fontFeatures: [FontFeature.tabularFigures()]))),
                      ]),
                      if (fin.materialName.isNotEmpty || fin.supplyImageUrl.isNotEmpty || fin.cost > 0 || fin.revenue > 0) ...[
                        const SizedBox(height: AdminTokens.sp8),
                        Container(
                          padding: const EdgeInsets.all(AdminTokens.sp8),
                          decoration: BoxDecoration(color: AdminTokens.surfaceSubtle, borderRadius: BorderRadius.circular(AdminTokens.rSm), border: Border.all(color: AdminTokens.border)),
                          child: Row(children: [
                            if (fin.supplyImageUrl.isNotEmpty)
                              InkWell(
                                onTap: () => showAdminPlantMediaPreview(context, {'url': fin.supplyImageUrl, 'media_type': 'image', 'caption': fin.materialName.isNotEmpty ? fin.materialName : logType, 'uploaded_at': logDate, 'source': 'Vật tư'}),
                                borderRadius: BorderRadius.circular(AdminTokens.rSm),
                                child: ClipRRect(borderRadius: BorderRadius.circular(AdminTokens.rSm), child: AdminMediaImage(url: fin.supplyImageUrl, width: 44, height: 44, fit: BoxFit.cover)),
                              )
                            else
                              Container(width: 40, height: 40, decoration: BoxDecoration(color: AdminTokens.surface, borderRadius: BorderRadius.circular(AdminTokens.rSm), border: Border.all(color: AdminTokens.border)), alignment: Alignment.center, child: Icon(_supplyIcon(logType), size: 19, color: AdminTokens.inkSecondary)),
                            const SizedBox(width: AdminTokens.sp8),
                            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(fin.materialName.isNotEmpty ? fin.materialName : logType, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AdminTokens.ink)),
                              if (fin.detailSummary.isNotEmpty) ...[const SizedBox(height: 2), Text(fin.detailSummary, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AdminTokens.inkMuted))],
                            ])),
                            if (fin.cost > 0 || fin.revenue > 0) ...[
                              const SizedBox(width: AdminTokens.sp8),
                              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                                if (fin.cost > 0) _moneyTag(formatVndCurrency(fin.cost), AdminTokens.warning, AdminTokens.warningSoft, AdminTokens.warningBorder),
                                if (fin.revenue > 0) ...[if (fin.cost > 0) const SizedBox(height: 4), _moneyTag('+${formatVndCurrency(fin.revenue)}', AdminTokens.brandDark, AdminTokens.brandSoft, AdminTokens.brandBorder)],
                              ]),
                            ],
                          ]),
                        ),
                      ],
                      if (note.isNotEmpty) ...[const SizedBox(height: AdminTokens.sp8), Text(note, style: const TextStyle(fontSize: 13, color: AdminTokens.inkSecondary, height: 1.4))],
                      if (opName.isNotEmpty) ...[const SizedBox(height: 6), Text('Thực hiện: $opName', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AdminTokens.inkMuted))],
                      if (logMedia.isNotEmpty) ...[
                        const SizedBox(height: AdminTokens.sp8),
                        SizedBox(
                          height: 60,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: logMedia.length,
                            separatorBuilder: (_, __) => const SizedBox(width: 8),
                            itemBuilder: (_, mIdx) => InkWell(
                              onTap: () => showAdminPlantMediaPreview(context, {'url': logMedia[mIdx], 'media_type': 'image', 'caption': logType, 'uploaded_at': logDate, 'source': 'Nhật ký'}),
                              borderRadius: BorderRadius.circular(AdminTokens.rSm),
                              child: ClipRRect(borderRadius: BorderRadius.circular(AdminTokens.rSm), child: AdminMediaImage(url: logMedia[mIdx], width: 60, height: 60, fit: BoxFit.cover, errorWidget: Container(width: 60, height: 60, color: AdminTokens.surfaceMuted, child: const Icon(Icons.broken_image_outlined, size: 20, color: AdminTokens.inkSubtle)))),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _moneyTag(String text, Color fg, Color bg, Color bd) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(AdminTokens.rSm), border: Border.all(color: bd)),
        child: Text(text, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: fg, fontFeatures: const [FontFeature.tabularFigures()])),
      );
}

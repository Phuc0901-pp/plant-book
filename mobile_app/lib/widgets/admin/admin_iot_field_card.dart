import 'package:flutter/material.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'admin_iot_models.dart';
import 'admin_iot_styles.dart';

class AdminIotFieldConfigSection extends StatelessWidget {
  final List<IotFieldConfig> fieldConfigs;
  final VoidCallback onChanged;

  const AdminIotFieldConfigSection({super.key, required this.fieldConfigs, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final kpiCount = fieldConfigs.where((f) => f.showInKpi).length;
    final tableCount = fieldConfigs.where((f) => f.showInTable).length;
    final chartCount = fieldConfigs.where((f) => f.chartType != 'none').length;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12, vertical: AdminTokens.sp8),
          decoration: BoxDecoration(color: AdminTokens.surfaceSubtle, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
          child: Row(children: [
            const Icon(Icons.dashboard_customize_rounded, size: 17, color: AdminTokens.brandDark),
            const SizedBox(width: AdminTokens.sp8),
            Expanded(child: Text('Khối KPI: $kpiCount · Bảng: $tableCount · Đồ thị: $chartCount', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AdminTokens.ink))),
          ]),
        ),
        const SizedBox(height: AdminTokens.sp8),
        if (fieldConfigs.isEmpty)
          Container(
            padding: const EdgeInsets.all(AdminTokens.sp12),
            decoration: BoxDecoration(color: AdminTokens.surfaceMuted, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
            child: const Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(Icons.info_outline_rounded, size: 18, color: AdminTokens.info),
              SizedBox(width: AdminTokens.sp8),
              Expanded(child: Text('Nhấn "Đọc thử & Phân tích dữ liệu API" ở trên để xem API trả về những trường nào và cấu hình hiển thị Khối, Bảng và Đồ thị.', style: TextStyle(fontSize: 12.5, color: AdminTokens.inkSecondary))),
            ]),
          )
        else ...[
          Wrap(spacing: AdminTokens.sp8, runSpacing: AdminTokens.sp8, children: [
            ActionChip(avatar: const Icon(Icons.grid_view_rounded, size: 16, color: AdminTokens.brandDark), label: const Text('Bật hết Khối KPI'), backgroundColor: AdminTokens.brandSoft, side: const BorderSide(color: AdminTokens.brandBorder), labelStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AdminTokens.brandDark), onPressed: () { for (final f in fieldConfigs) { f.showInKpi = true; } onChanged(); }),
            ActionChip(avatar: const Icon(Icons.table_chart_rounded, size: 16, color: AdminTokens.info), label: const Text('Bật hết Bảng'), backgroundColor: AdminTokens.infoSoft, side: const BorderSide(color: AdminTokens.infoBorder), labelStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AdminTokens.info), onPressed: () { for (final f in fieldConfigs) { f.showInTable = true; } onChanged(); }),
          ]),
          const SizedBox(height: AdminTokens.sp8),
          for (final field in fieldConfigs) AdminIotFieldConfigCard(field: field, onChanged: onChanged),
        ],
      ],
    );
  }
}

class AdminIotFieldConfigCard extends StatelessWidget {
  final IotFieldConfig field;
  final VoidCallback onChanged;

  const AdminIotFieldConfigCard({super.key, required this.field, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final groupLabel = kIsoGroupLabels[field.isoGroup] ?? field.isoGroup;
    final sampleText = field.sampleValue != null ? '${field.sampleValue}${field.unit.isNotEmpty ? ' ${field.unit}' : ''}' : '';

    return RepaintBoundary(
      child: Container(
        key: ValueKey('iot-field-${field.metricKey}'),
        margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
        padding: const EdgeInsets.all(AdminTokens.sp12),
        decoration: BoxDecoration(color: AdminTokens.surface, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(children: [
              Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3), decoration: BoxDecoration(color: AdminTokens.infoSoft, borderRadius: BorderRadius.circular(AdminTokens.rSm), border: Border.all(color: AdminTokens.infoBorder)), child: Text(field.metricKey, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AdminTokens.info))),
              const SizedBox(width: 6),
              Expanded(child: Text(sampleText.isNotEmpty ? '$groupLabel · $sampleText' : groupLabel, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.right, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AdminTokens.inkMuted))),
            ]),
            const SizedBox(height: AdminTokens.sp8),
            TextFormField(key: ValueKey('field-label-${field.metricKey}'), initialValue: field.labelVi, decoration: iotCompactDecoration(hint: 'Tên hiển thị tiếng Việt (VD: Nhiệt độ không khí)'), onChanged: (v) => field.labelVi = v),
            const SizedBox(height: AdminTokens.sp8),
            Wrap(spacing: AdminTokens.sp8, runSpacing: 6, children: [
              _toggleChip('Dữ liệu Khối (KPI)', field.showInKpi, Icons.grid_view_rounded, AdminTokens.brandDark, AdminTokens.brandSoft, AdminTokens.brandBorder, (v) { field.showInKpi = v; onChanged(); }),
              _toggleChip('Dữ liệu Bảng', field.showInTable, Icons.table_chart_rounded, AdminTokens.info, AdminTokens.infoSoft, AdminTokens.infoBorder, (v) { field.showInTable = v; onChanged(); }),
            ]),
            const SizedBox(height: AdminTokens.sp8),
            DropdownButtonFormField<String>(
              value: sanitizeIotChartType(field.chartType),
              isExpanded: true,
              decoration: iotCompactDecoration(label: 'Dữ liệu Đồ thị'),
              dropdownColor: AdminTokens.surface,
              items: kIotChartTypeOptions.map((o) => DropdownMenuItem<String>(value: o['value'], child: Text(o['label'] ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5)))).toList(),
              onChanged: (val) { if (val != null) { field.chartType = val; onChanged(); } },
            ),
          ],
        ),
      ),
    );
  }

  Widget _toggleChip(String label, bool sel, IconData icon, Color fg, Color bg, Color bd, ValueChanged<bool> onSel) => FilterChip(
        selected: sel, showCheckmark: false, label: Text(label),
        avatar: Icon(sel ? Icons.check_circle_rounded : icon, size: 16, color: sel ? fg : AdminTokens.inkMuted),
        selectedColor: bg, backgroundColor: AdminTokens.surfaceSubtle,
        side: BorderSide(color: sel ? bd : AdminTokens.border),
        labelStyle: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: sel ? fg : AdminTokens.inkSecondary),
        materialTapTargetSize: MaterialTapTargetSize.padded, onSelected: onSel,
      );
}

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/plant.dart';

String pickPlantText(List<dynamic> candidates, {String fallback = 'Chưa cập nhật'}) {
  for (final c in candidates) {
    final s = (c ?? '').toString().trim();
    if (s.isNotEmpty) return s;
  }
  return fallback;
}

String formatPlantDate(dynamic raw) {
  final s = (raw ?? '').toString().trim();
  if (s.isEmpty) return '—';
  return s.length >= 10 ? s.substring(0, 10) : s;
}

class AdminPlantInfoTab extends StatelessWidget {
  final Map<String, dynamic> detail;
  final Plant plant;
  final String resolvedCustomerName;
  final String resolvedFarmName;
  final String treeCode;
  final String plantType;
  final String variety;
  final String healthStatus;

  const AdminPlantInfoTab({
    super.key,
    required this.detail,
    required this.plant,
    required this.resolvedCustomerName,
    required this.resolvedFarmName,
    required this.treeCode,
    required this.plantType,
    required this.variety,
    required this.healthStatus,
  });

  @override
  Widget build(BuildContext context) {
    final age = pickPlantText([detail['plant_age'], plant.plantAge]);
    final customer = pickPlantText([detail['owner_name'], resolvedCustomerName]);
    final ownerPhone = pickPlantText([detail['owner_phone']], fallback: '');
    final farmName = pickPlantText([detail['farm_name'], resolvedFarmName]);
    final plot = pickPlantText([detail['plot_name'], plant.plotName], fallback: '');
    final rowNum = pickPlantText([detail['row_number'], plant.rowNumber], fallback: '');
    final loc = pickPlantText([detail['location'], plant.location], fallback: '');
    final locationLine = [if (plot.isNotEmpty) 'Lô $plot', if (rowNum.isNotEmpty) 'Hàng $rowNum', if (loc.isNotEmpty) loc].join(' · ');
    final lat = detail['latitude'] ?? detail['lat'] ?? plant.latitude;
    final lng = detail['longitude'] ?? detail['lng'] ?? plant.longitude;
    final gpsText = (lat != null && lng != null && lat.toString().trim().isNotEmpty && lng.toString().trim().isNotEmpty) ? '$lat, $lng' : 'Chưa định vị GPS';
    final nfcUid = pickPlantText([detail['nfc_uid'], plant.nfcUid], fallback: 'Chưa gắn thẻ NFC');
    final schemaName = pickPlantText([detail['schema_name']], fallback: 'Mặc định');
    final lastCareType = pickPlantText([detail['last_care_type']], fallback: '');
    final lastCareDate = formatPlantDate(detail['last_care_date']);
    final lastCareOp = pickPlantText([detail['last_care_operator']], fallback: '');
    final lastCareSummary = lastCareType.isNotEmpty ? '$lastCareType ($lastCareDate)${lastCareOp.isNotEmpty ? ' · $lastCareOp' : ''}' : 'Chưa có nhật ký chăm sóc';

    final rows = <({String label, String value})>[
      (label: 'Mã cây', value: treeCode), (label: 'Loại cây', value: plantType),
      (label: 'Giống cây', value: variety.isNotEmpty ? variety : 'Chưa cập nhật'), (label: 'Tuổi cây', value: age),
      (label: 'Sức khỏe', value: healthStatus), (label: 'Khách hàng', value: ownerPhone.isNotEmpty ? '$customer ($ownerPhone)' : customer),
      (label: 'Trang trại', value: farmName), (label: 'Lô / Vị trí', value: locationLine.isNotEmpty ? locationLine : 'Chưa cập nhật'),
      (label: 'Tọa độ GPS', value: gpsText), (label: 'Thẻ NFC', value: nfcUid),
      (label: 'Bộ thuộc tính', value: schemaName), (label: 'Chăm sóc gần nhất', value: lastCareSummary),
    ];

    return SingleChildScrollView(
      padding: const EdgeInsets.only(top: AdminTokens.sp12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp16, vertical: AdminTokens.sp8),
        decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd, withShadow: false),
        child: Column(children: [
          for (int i = 0; i < rows.length; i++) ...[if (i > 0) const Divider(height: 1, color: AdminTokens.border), AdminPlantDetailRow(label: rows[i].label, value: rows[i].value)],
        ]),
      ),
    );
  }
}

class AdminPlantAttributesTab extends StatelessWidget {
  final List<({String key, String label, String value})> attributes;
  const AdminPlantAttributesTab({super.key, required this.attributes});

  @override
  Widget build(BuildContext context) {
    if (attributes.isEmpty) {
      return const LucianEmptyState(icon: Icons.tune_rounded, title: 'Chưa có thuộc tính đặc thù', subtitle: 'Cây này chưa có dữ liệu schema động hoặc chỉ số sinh học được nhập.');
    }
    return SingleChildScrollView(
      padding: const EdgeInsets.only(top: AdminTokens.sp12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp16, vertical: AdminTokens.sp8),
        decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd, withShadow: false),
        child: Column(children: [
          for (int i = 0; i < attributes.length; i++) ...[if (i > 0) const Divider(height: 1, color: AdminTokens.border), AdminPlantDetailRow(label: attributes[i].label, value: attributes[i].value)],
        ]),
      ),
    );
  }
}

class AdminPlantDetailRow extends StatelessWidget {
  final String label;
  final String value;
  const AdminPlantDetailRow({super.key, required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AdminTokens.sp8),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(flex: 2, child: Text(label, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AdminTokens.inkMuted, fontSize: 12.5, fontWeight: FontWeight.w500))),
        const SizedBox(width: AdminTokens.sp12),
        Expanded(flex: 3, child: Text(value, textAlign: TextAlign.right, maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: AdminTokens.ink))),
      ]),
    );
  }
}

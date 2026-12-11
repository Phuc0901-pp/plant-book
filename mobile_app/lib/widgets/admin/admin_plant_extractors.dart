import 'dart:convert';

Map<String, dynamic> parsePlantJsonMap(dynamic raw) {
  if (raw is Map) return Map<String, dynamic>.from(raw);
  if (raw is String && raw.trim().isNotEmpty) {
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } catch (_) {}
  }
  return const {};
}

List<dynamic> parsePlantJsonList(dynamic raw) {
  if (raw is List) return raw;
  if (raw is String && raw.trim().isNotEmpty) {
    try {
      final decoded = jsonDecode(raw);
      if (decoded is List) return decoded;
    } catch (_) {}
  }
  return const [];
}

List<({String key, String label, String value})> extractPlantAttributes(Map<String, dynamic> detail) {
  final result = <({String key, String label, String value})>[];
  final seenKeys = <String>{};
  final dataMap = parsePlantJsonMap(detail['data']);

  for (final rawField in parsePlantJsonList(detail['schema_fields']).whereType<Map>()) {
    final key = (rawField['key'] ?? rawField['name'] ?? '').toString().trim();
    if (key.isEmpty || !seenKeys.add(key)) continue;
    final rawLabel = (rawField['label'] ?? key).toString().trim();
    final unit = (rawField['unit'] ?? '').toString().trim();
    final valStr = (dataMap[key] ?? '').toString().trim();
    final displayVal = valStr.isEmpty ? '—' : (unit.isNotEmpty && !valStr.endsWith(unit) ? '$valStr $unit' : valStr);
    result.add((key: key, label: unit.isNotEmpty && !rawLabel.contains(unit) ? '$rawLabel ($unit)' : rawLabel, value: displayVal));
  }

  for (final entry in dataMap.entries) {
    final key = entry.key.trim();
    if (key.isEmpty || key.startsWith('_') || !seenKeys.add(key)) continue;
    final val = (entry.value ?? '').toString().trim();
    if (val.isNotEmpty) result.add((key: key, label: key, value: val));
  }

  void addMetric(String key, String label, dynamic rawVal, [String unit = '']) {
    if (rawVal == null || !seenKeys.add(key)) return;
    final val = rawVal.toString().trim();
    if (val.isNotEmpty) result.add((key: key, label: label, value: unit.isNotEmpty ? '$val $unit' : val));
  }

  addMetric('biomass_dbh_cm', 'Đường kính thân (DBH)', detail['biomass_dbh_cm'], 'cm');
  addMetric('canopy_height_m', 'Chiều cao tán', detail['canopy_height_m'], 'm');
  addMetric('phi_status', 'Trạng thái cách ly (PHI)', detail['phi_status']);
  addMetric('phi_until_date', 'Hết hạn cách ly (PHI)', detail['phi_until_date']);
  return result;
}

List<Map<String, dynamic>> extractPlantMediaItems(Map<String, dynamic> detail, String Function(String?) resolveUrl) {
  final result = <Map<String, dynamic>>[];
  final seenUrls = <String>{};

  void addCandidate({required dynamic rawUrl, dynamic rawType, dynamic caption, dynamic uploadedAt, required String source}) {
    final rawStr = (rawUrl ?? '').toString().trim();
    if (rawStr.isEmpty) return;
    final resolved = resolveUrl(rawStr);
    if (resolved.isEmpty || !seenUrls.add(resolved)) return;
    final lower = resolved.toLowerCase();
    final typeStr = (rawType ?? '').toString().trim().toLowerCase();
    final isVideo = typeStr == 'video' || lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.webm');
    result.add({
      'url': resolved,
      'media_type': isVideo ? 'video' : 'image',
      'caption': (caption ?? '').toString().trim(),
      'uploaded_at': (uploadedAt ?? '').toString().trim(),
      'source': source,
    });
  }

  for (final item in parsePlantJsonList(detail['media'])) {
    if (item is String) {
      addCandidate(rawUrl: item, source: 'Thư viện');
    } else if (item is Map) {
      addCandidate(
        rawUrl: item['file_url'] ?? item['url'] ?? item['media_url'],
        rawType: item['media_type'] ?? item['type'],
        caption: item['caption'] ?? item['description'] ?? item['title'],
        uploadedAt: item['uploaded_at'] ?? item['created_at'],
        source: 'Thư viện',
      );
    }
  }

  for (final log in parsePlantJsonList(detail['logs']).whereType<Map>()) {
    final logDate = log['log_date'] ?? log['created_at'];
    final logNote = log['note'] ?? log['log_type'];
    for (final m in parsePlantJsonList(log['media_urls'])) {
      if (m is String) {
        addCandidate(rawUrl: m, caption: logNote, uploadedAt: logDate, source: 'Nhật ký');
      } else if (m is Map) {
        addCandidate(
          rawUrl: m['file_url'] ?? m['url'] ?? m['media_url'],
          rawType: m['media_type'] ?? m['type'],
          caption: m['caption'] ?? logNote,
          uploadedAt: m['uploaded_at'] ?? logDate,
          source: 'Nhật ký',
        );
      }
    }
  }
  return result;
}

List<Map<String, dynamic>> extractPlantLogs(Map<String, dynamic> detail) =>
    parsePlantJsonList(detail['logs']).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();

String formatVndCurrency(double amount) {
  final rounded = amount.round();
  final digits = rounded.abs().toString();
  final buf = StringBuffer();
  for (int i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) buf.write('.');
    buf.write(digits[i]);
  }
  return '${rounded < 0 ? '-' : ''}${buf.toString()} đ';
}

({double cost, double revenue, String materialName, String supplyImageUrl, String detailSummary}) extractLogFinanceAndSupply(
  Map<String, dynamic> log,
  String Function(String?) resolveUrl,
) {
  final details = parsePlantJsonMap(log['details']);
  final cost = double.tryParse((log['cost'] ?? details['total_cost'] ?? '0').toString()) ?? 0;
  final revenue = double.tryParse((log['revenue'] ?? details['total_revenue'] ?? details['revenue'] ?? details['price_per_tree'] ?? '0').toString()) ?? 0;
  String pick(List<dynamic> cs) {
    for (final c in cs) {
      final s = (c ?? '').toString().trim();
      if (s.isNotEmpty) return s;
    }
    return '';
  }

  final materialName = pick([log['material_name'], details['material_name'], details['supply_name'], details['fertilizer_name'], details['pesticide_name'], details['work_content']]);
  final supplyImageUrl = resolveUrl(pick([log['supply_image_url'], details['supply_image_url']]));
  final parts = <String>[];
  final usageQty = pick([log['usage_quantity'], details['usage_quantity']]);
  final supplyUnit = pick([log['supply_unit']]);
  if (usageQty.isNotEmpty && supplyUnit.isNotEmpty) parts.add('$usageQty $supplyUnit');
  final amount = pick([details['amount'], details['dosage']]);
  final unit = pick([details['unit']]);
  if (amount.isNotEmpty) {
    final amtStr = unit.isNotEmpty ? '$amount $unit' : amount;
    if (!parts.contains(amtStr)) parts.add(amtStr);
  }
  final workerCount = pick([details['worker_count']]);
  final timeRange = pick([details['time_range'], details['time']]);
  if (workerCount.isNotEmpty) parts.add('$workerCount người');
  if (timeRange.isNotEmpty) parts.add(timeRange);
  final method = pick([details['method'], details['quality']]);
  if (method.isNotEmpty) parts.add(method);

  return (cost: cost, revenue: revenue, materialName: materialName, supplyImageUrl: supplyImageUrl, detailSummary: parts.join(' · '));
}

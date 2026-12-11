import 'dart:convert';

const List<Map<String, String>> kIotChartTypeOptions = [
  {'value': 'auto', 'label': 'Tự động'},
  {'value': 'none', 'label': 'Không vẽ đồ thị'},
  {'value': 'linearea', 'label': 'Vùng & Đường'},
  {'value': 'line', 'label': 'Đường (Line)'},
  {'value': 'column', 'label': 'Cột (Column)'},
  {'value': 'columnline', 'label': 'Cột + Đường'},
  {'value': 'pie', 'label': 'Tròn (Pie)'},
  {'value': 'radar', 'label': 'Radar'},
];

const Map<String, String> kIsoGroupLabels = {
  'soil_multidepth': 'Đất đa tầng',
  'atmosphere': 'Khí quyển',
  'water': 'Nước & Tưới',
  'device_health': 'Thiết bị',
  'identity_time': 'Định danh',
  'other': 'Khác',
};

String sanitizeIotChartType(dynamic raw) {
  final val = (raw ?? 'auto').toString().trim().toLowerCase();
  return kIotChartTypeOptions.any((opt) => opt['value'] == val) ? val : 'auto';
}

class IotHeaderRow {
  IotHeaderRow({this.key = '', this.value = '', this.valueMasked = '', this.keepExisting = false});
  String key;
  String value;
  String valueMasked;
  bool keepExisting;

  Map<String, dynamic>? toPayload() {
    final cleanKey = key.replaceAll(RegExp(r'[\r\n\x00]+'), '').trim();
    if (cleanKey.isEmpty) return null;
    if (keepExisting) return {'key': cleanKey, 'keep_existing': true};
    return {'key': cleanKey, 'value': value.replaceAll(RegExp(r'[\r\n\x00]+'), '')};
  }
}

class IotFieldConfig {
  IotFieldConfig({
    required this.metricKey,
    this.labelVi = '',
    this.isoGroup = 'other',
    this.unit = '',
    this.sampleValue,
    this.depths = const [],
    this.showInKpi = true,
    this.showInTable = true,
    this.chartType = 'auto',
  });

  final String metricKey;
  String labelVi;
  String isoGroup;
  String unit;
  dynamic sampleValue;
  List<int> depths;
  bool showInKpi;
  bool showInTable;
  String chartType;
}

List<IotFieldConfig> parseSavedIotChartConfig(dynamic rawConfig) {
  dynamic list = rawConfig;
  if (list is String && list.trim().isNotEmpty) {
    try { list = jsonDecode(list); } catch (_) { list = const []; }
  }
  if (list is! List) return [];
  final result = <IotFieldConfig>[];
  final seen = <String>{};
  for (final item in list.whereType<Map>()) {
    final key = (item['metric_key'] ?? '').toString().trim();
    if (key.isEmpty || !seen.add(key)) continue;
    final grp = (item['iso_group'] ?? 'other').toString().trim();
    result.add(IotFieldConfig(
      metricKey: key,
      labelVi: (item['label_vi'] ?? item['title'] ?? '').toString().trim(),
      isoGroup: grp.isNotEmpty ? grp : 'other',
      showInKpi: item['show_in_kpi'] != false,
      showInTable: item['show_in_table'] != false,
      chartType: sanitizeIotChartType(item['chart_type']),
    ));
  }
  return result;
}

List<IotFieldConfig> mergeDetectedIotFields({
  required List<IotFieldConfig> existing,
  required Map<String, dynamic> inspectResponse,
}) {
  final map = <String, IotFieldConfig>{
    for (final i in existing)
      i.metricKey: IotFieldConfig(
        metricKey: i.metricKey, labelVi: i.labelVi, isoGroup: i.isoGroup, unit: i.unit,
        sampleValue: i.sampleValue, depths: List<int>.from(i.depths),
        showInKpi: i.showInKpi, showInTable: i.showInTable, chartType: sanitizeIotChartType(i.chartType),
      ),
  };

  final isoSchema = inspectResponse['iso_schema'];
  final schemaFields = isoSchema is Map && isoSchema['fields'] is List ? isoSchema['fields'] as List<dynamic> : const [];
  if (schemaFields.isNotEmpty) {
    for (final raw in schemaFields.whereType<Map>()) {
      final key = (raw['metric_key'] ?? '').toString().trim();
      if (key.isEmpty) continue;
      final unit = (raw['unit'] ?? '').toString().trim();
      final isoGroup = (raw['iso_group'] ?? 'other').toString().trim();
      final depthsRaw = raw['depths'];
      final depths = depthsRaw is List ? depthsRaw.map((d) => int.tryParse(d.toString())).whereType<int>().toList() : <int>[];
      final sampleVal = raw['sample_value'];
      final prev = map[key];
      if (prev != null) {
        if (unit.isNotEmpty) prev.unit = unit;
        if (sampleVal != null) prev.sampleValue = sampleVal;
        if (depths.isNotEmpty) prev.depths = depths;
        if (isoGroup.isNotEmpty && prev.isoGroup == 'other') prev.isoGroup = isoGroup;
      } else {
        map[key] = IotFieldConfig(
          metricKey: key, labelVi: (raw['label_vi'] ?? raw['label'] ?? '').toString().trim(),
          isoGroup: isoGroup.isNotEmpty ? isoGroup : 'other', unit: unit, sampleValue: sampleVal, depths: depths,
          showInKpi: raw['suggested_show_in_kpi'] != false, showInTable: raw['suggested_show_in_table'] != false,
          chartType: sanitizeIotChartType(raw['suggested_chart_type']),
        );
      }
    }
    return map.values.toList();
  }

  final rawReadings = inspectResponse['preview_readings'];
  if (rawReadings is List) {
    for (final r in rawReadings.whereType<Map>()) {
      final key = (r['metric_key'] ?? '').toString().trim();
      if (key.isEmpty) continue;
      final unit = (r['metric_unit'] ?? r['unit'] ?? '').toString().trim();
      final sampleVal = r['metric_value'] ?? r['value'];
      final prev = map[key];
      if (prev != null) {
        if (unit.isNotEmpty) prev.unit = unit;
        if (sampleVal != null) prev.sampleValue = sampleVal;
      } else {
        map[key] = IotFieldConfig(metricKey: key, labelVi: (r['label'] ?? '').toString().trim(), unit: unit, sampleValue: sampleVal);
      }
    }
  }
  return map.values.toList();
}

List<Map<String, dynamic>> buildIotChartConfigPayload(List<IotFieldConfig> fields) {
  final out = <Map<String, dynamic>>[];
  final seen = <String>{};
  for (final f in fields) {
    final key = f.metricKey.trim();
    if (key.isEmpty || !seen.add(key)) continue;
    final label = f.labelVi.trim();
    out.add({
      'metric_key': key,
      'chart_type': sanitizeIotChartType(f.chartType),
      'iso_group': f.isoGroup.trim().isNotEmpty ? f.isoGroup.trim() : 'other',
      'show_in_kpi': f.showInKpi,
      'show_in_table': f.showInTable,
      if (label.isNotEmpty) 'label_vi': label,
    });
    if (out.length >= 40) break;
  }
  return out;
}

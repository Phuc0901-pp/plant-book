import 'dart:convert';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/farm.dart';
import '../../services/api_service.dart';
import 'admin_device_list_page.dart';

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

const Map<String, String> _kIsoGroupLabels = {
  'soil_multidepth': 'Đất đa tầng',
  'atmosphere': 'Khí quyển',
  'water': 'Nước & Tưới',
  'device_health': 'Thiết bị',
  'identity_time': 'Định danh',
  'other': 'Khác',
};

String _sanitizeChartType(dynamic raw) {
  final val = (raw ?? 'auto').toString().trim().toLowerCase();
  final allowed = kIotChartTypeOptions.any((opt) => opt['value'] == val);
  return allowed ? val : 'auto';
}

class IotHeaderRow {
  IotHeaderRow({
    this.key = '',
    this.value = '',
    this.valueMasked = '',
    this.keepExisting = false,
  });

  String key;
  String value;
  String valueMasked;
  bool keepExisting;

  Map<String, dynamic>? toPayload() {
    final cleanKey = key.replaceAll(RegExp(r'[\r\n\x00]+'), '').trim();
    if (cleanKey.isEmpty) return null;
    if (keepExisting) {
      return {'key': cleanKey, 'keep_existing': true};
    }
    return {
      'key': cleanKey,
      'value': value.replaceAll(RegExp(r'[\r\n\x00]+'), ''),
    };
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
    try {
      list = jsonDecode(list);
    } catch (_) {
      list = const [];
    }
  }
  if (list is! List) return [];
  final result = <IotFieldConfig>[];
  final seen = <String>{};
  for (final item in list) {
    if (item is! Map) continue;
    final key = (item['metric_key'] ?? '').toString().trim();
    if (key.isEmpty || !seen.add(key)) continue;
    result.add(
      IotFieldConfig(
        metricKey: key,
        labelVi: (item['label_vi'] ?? item['title'] ?? '').toString().trim(),
        isoGroup: (item['iso_group'] ?? 'other').toString().trim().isNotEmpty
            ? (item['iso_group'] ?? 'other').toString().trim()
            : 'other',
        showInKpi: item['show_in_kpi'] != false,
        showInTable: item['show_in_table'] != false,
        chartType: _sanitizeChartType(item['chart_type']),
      ),
    );
  }
  return result;
}

List<IotFieldConfig> mergeDetectedIotFields({
  required List<IotFieldConfig> existing,
  required Map<String, dynamic> inspectResponse,
}) {
  final map = <String, IotFieldConfig>{};
  for (final item in existing) {
    map[item.metricKey] = IotFieldConfig(
      metricKey: item.metricKey,
      labelVi: item.labelVi,
      isoGroup: item.isoGroup,
      unit: item.unit,
      sampleValue: item.sampleValue,
      depths: List<int>.from(item.depths),
      showInKpi: item.showInKpi,
      showInTable: item.showInTable,
      chartType: _sanitizeChartType(item.chartType),
    );
  }

  final dynamic isoSchema = inspectResponse['iso_schema'];
  final List<dynamic> schemaFields =
      isoSchema is Map && isoSchema['fields'] is List
          ? isoSchema['fields'] as List<dynamic>
          : const [];

  if (schemaFields.isNotEmpty) {
    for (final raw in schemaFields) {
      if (raw is! Map) continue;
      final key = (raw['metric_key'] ?? '').toString().trim();
      if (key.isEmpty) continue;
      final unit = (raw['unit'] ?? '').toString().trim();
      final isoGroup = (raw['iso_group'] ?? 'other').toString().trim();
      final depthsRaw = raw['depths'];
      final depths = depthsRaw is List
          ? depthsRaw
              .map((d) => int.tryParse(d.toString()))
              .whereType<int>()
              .toList()
          : <int>[];
      final sampleVal = raw['sample_value'];
      final prev = map[key];
      if (prev != null) {
        if (unit.isNotEmpty) prev.unit = unit;
        if (sampleVal != null) prev.sampleValue = sampleVal;
        if (depths.isNotEmpty) prev.depths = depths;
        if (isoGroup.isNotEmpty && prev.isoGroup == 'other') {
          prev.isoGroup = isoGroup;
        }
      } else {
        map[key] = IotFieldConfig(
          metricKey: key,
          labelVi: (raw['label_vi'] ?? raw['label'] ?? '').toString().trim(),
          isoGroup: isoGroup.isNotEmpty ? isoGroup : 'other',
          unit: unit,
          sampleValue: sampleVal,
          depths: depths,
          showInKpi: raw['suggested_show_in_kpi'] != false,
          showInTable: raw['suggested_show_in_table'] != false,
          chartType: _sanitizeChartType(raw['suggested_chart_type']),
        );
      }
    }
    return map.values.toList();
  }

  final dynamic rawReadings = inspectResponse['preview_readings'];
  if (rawReadings is List) {
    for (final r in rawReadings) {
      if (r is! Map) continue;
      final key = (r['metric_key'] ?? '').toString().trim();
      if (key.isEmpty) continue;
      final unit = (r['metric_unit'] ?? r['unit'] ?? '').toString().trim();
      final sampleVal = r['metric_value'] ?? r['value'];
      final prev = map[key];
      if (prev != null) {
        if (unit.isNotEmpty) prev.unit = unit;
        if (sampleVal != null) prev.sampleValue = sampleVal;
      } else {
        map[key] = IotFieldConfig(
          metricKey: key,
          labelVi: (r['label'] ?? '').toString().trim(),
          unit: unit,
          sampleValue: sampleVal,
        );
      }
    }
  }
  return map.values.toList();
}

List<Map<String, dynamic>> buildIotChartConfigPayload(
  List<IotFieldConfig> fields,
) {
  final out = <Map<String, dynamic>>[];
  final seen = <String>{};
  for (final f in fields) {
    final key = f.metricKey.trim();
    if (key.isEmpty || !seen.add(key)) continue;
    final entry = <String, dynamic>{
      'metric_key': key,
      'chart_type': _sanitizeChartType(f.chartType),
      'iso_group': f.isoGroup.trim().isNotEmpty ? f.isoGroup.trim() : 'other',
      'show_in_kpi': f.showInKpi,
      'show_in_table': f.showInTable,
    };
    final label = f.labelVi.trim();
    if (label.isNotEmpty) {
      entry['label_vi'] = label;
    }
    out.add(entry);
    if (out.length >= 40) break;
  }
  return out;
}

class AdminDevicePage extends StatefulWidget {
  const AdminDevicePage({super.key});

  @override
  State<AdminDevicePage> createState() => _AdminDevicePageState();
}

class _AdminDevicePageState extends State<AdminDevicePage> {
  final ApiService _apiService = ApiService();

  bool _isLoading = true;
  String? _errorMessage;
  List<Map<String, dynamic>> _modules = [];
  List<Map<String, dynamic>> _customers = [];
  List<Farm> _farms = [];
  int _selectedTabIndex = 0;
  int? _testingModuleId;
  int? _togglingModuleId;
  int? _deletingModuleId;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    if (!mounted) return;
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final results = await Future.wait<dynamic>([
        _apiService.fetchIotModules(),
        _apiService.fetchIotCustomers(),
        _apiService.fetchFarms(),
      ]);
      if (!mounted) return;
      setState(() {
        _modules = results[0] as List<Map<String, dynamic>>;
        _customers = results[1] as List<Map<String, dynamic>>;
        _farms = results[2] as List<Farm>;
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Không thể tải cấu hình Module IoT. Vui lòng thử lại.';
        _isLoading = false;
      });
    }
  }

  List<Map<String, dynamic>> get _filteredModules {
    if (_selectedTabIndex == 1) {
      return _modules.where((m) => m['is_active'] != false).toList();
    }
    if (_selectedTabIndex == 2) {
      return _modules.where((m) => m['is_active'] == false).toList();
    }
    return _modules;
  }

  List<({int id, String label, int? customerId})> get _farmOptions {
    final Map<int, ({int id, String label, int? customerId})> map = {};

    for (final c in _customers) {
      final int? custId = int.tryParse((c['id'] ?? '').toString());
      final String custName =
          (c['full_name']?.toString().trim().isNotEmpty == true
                  ? c['full_name']
                  : (c['email'] ?? ''))
              .toString()
              .trim();
      final dynamic rawFarms = c['farms'];
      if (rawFarms is List) {
        for (final f in rawFarms) {
          if (f is! Map) continue;
          final int? fid = int.tryParse((f['id'] ?? '').toString());
          if (fid == null) continue;
          final String fname = (f['name'] ?? 'Trang trại #$fid').toString();
          final String label =
              custName.isNotEmpty ? '$fname ($custName)' : fname;
          map[fid] = (id: fid, label: label, customerId: custId);
        }
      }
    }

    for (final farm in _farms) {
      if (!map.containsKey(farm.id)) {
        final String owner = (farm.ownerName ?? '').trim();
        final String label =
            owner.isNotEmpty ? '${farm.name} ($owner)' : farm.name;
        map[farm.id] = (id: farm.id, label: label, customerId: farm.userId);
      }
    }

    final list = map.values.toList()
      ..sort((a, b) => a.label.toLowerCase().compareTo(b.label.toLowerCase()));
    return list;
  }

  int _resolveUidCount(Map<String, dynamic> mod) {
    final dynamic bindings = mod['uid_bindings'] ?? mod['bound_uids'];
    if (bindings is List) return bindings.length;
    return int.tryParse(
          (mod['uid_count'] ?? mod['bindings_count'] ?? '0').toString(),
        ) ??
        0;
  }

  String _resolveModuleName(Map<String, dynamic> mod) {
    final String raw =
        (mod['device_name'] ?? mod['name'] ?? '').toString().trim();
    return raw.isNotEmpty ? raw : 'Module IoT #${mod['id'] ?? '—'}';
  }

  String _resolveApiUrl(Map<String, dynamic> mod) {
    final String telemetry = (mod['telemetry_api_url'] ?? '').toString().trim();
    if (telemetry.isNotEmpty) return telemetry;
    final String apiPage = (mod['api_page_url'] ?? '').toString().trim();
    if (apiPage.isNotEmpty) return apiPage;
    final String legacy = (mod['api_url'] ?? '').toString().trim();
    return legacy.isNotEmpty ? legacy : '—';
  }

  String _resolveFarmAndCustomer(Map<String, dynamic> mod) {
    final String farmName = (mod['farm_name'] ?? '').toString().trim();
    final String customerName =
        (mod['customer_name'] ?? mod['owner_name'] ?? '').toString().trim();
    if (farmName.isNotEmpty && customerName.isNotEmpty) {
      return '$farmName · $customerName';
    }
    if (farmName.isNotEmpty) return farmName;
    if (customerName.isNotEmpty) return customerName;
    final int? farmId = int.tryParse((mod['farm_id'] ?? '').toString());
    if (farmId != null) return 'Trang trại #$farmId';
    return 'Chưa gắn trang trại';
  }

  Future<void> _testConnection(Map<String, dynamic> mod) async {
    final int? id = int.tryParse((mod['id'] ?? '').toString());
    if (id == null) return;
    setState(() => _testingModuleId = id);

    final res = await _apiService.testIotModule(id);
    if (!mounted) return;
    setState(() => _testingModuleId = null);

    final bool ok = res['success'] == true || res['ok'] == true;
    final dynamic statusCode = res['status'] ?? res['http_status'];
    final dynamic latency = res['latency_ms'] ?? res['elapsed_ms'];
    final String msg =
        (res['message'] ?? res['diagnostic_message'] ?? res['error'] ?? '')
            .toString()
            .trim();

    final List<String> parts = [];
    if (statusCode != null && statusCode.toString().isNotEmpty) {
      parts.add('HTTP $statusCode');
    }
    if (latency != null && latency.toString().isNotEmpty) {
      parts.add('${latency}ms');
    }
    if (msg.isNotEmpty) {
      parts.add(msg);
    } else {
      parts.add(ok ? 'Kết nối thành công!' : 'Kiểm tra kết nối thất bại.');
    }

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          parts.join(' · '),
          maxLines: 3,
          overflow: TextOverflow.ellipsis,
        ),
        backgroundColor: ok ? AdminTokens.brandDark : AdminTokens.dangerText,
        behavior: SnackBarBehavior.floating,
      ),
    );
    _loadData();
  }

  Future<void> _toggleModuleActive(Map<String, dynamic> mod) async {
    final int? id = int.tryParse((mod['id'] ?? '').toString());
    if (id == null || _togglingModuleId != null) return;
    final bool currentlyActive = mod['is_active'] != false;
    final String name = _resolveModuleName(mod);

    setState(() => _togglingModuleId = id);
    final res = await _apiService.saveIotModule(
      {'is_active': !currentlyActive},
      id: id,
    );
    if (!mounted) return;
    setState(() => _togglingModuleId = null);

    final bool ok = res['success'] == true;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? (currentlyActive
                  ? 'Đã vô hiệu hóa "$name".'
                  : 'Đã kích hoạt lại "$name".')
              : (res['message'] ?? 'Không thể cập nhật trạng thái module.')
                  .toString(),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
        ),
        backgroundColor: ok ? AdminTokens.brandDark : AdminTokens.dangerText,
        behavior: SnackBarBehavior.floating,
      ),
    );
    if (ok) _loadData();
  }

  Future<void> _confirmAndDeleteModule(Map<String, dynamic> mod) async {
    final int? id = int.tryParse((mod['id'] ?? '').toString());
    if (id == null || _deletingModuleId != null) return;
    final String name = _resolveModuleName(mod);
    final String farmInfo = _resolveFarmAndCustomer(mod);

    final confirmed = await showLucianDeleteConfirmDialog(
      context: context,
      title: 'Gỡ Module IoT này?',
      message:
          'Thiết bị "$name" ($farmInfo) sẽ bị ngắt kết nối và xóa cấu hình khỏi trang trại. Hành động này không thể hoàn tác.',
      confirmLabel: 'Gỡ Module',
      cancelLabel: 'Hủy',
    );
    if (!confirmed || !mounted) return;

    setState(() => _deletingModuleId = id);
    final res = await _apiService.deleteIotModule(id);
    if (!mounted) return;
    setState(() => _deletingModuleId = null);

    final bool ok = res['success'] == true;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          (res['message'] ??
                  (ok
                      ? 'Đã gỡ Module IoT khỏi trang trại.'
                      : 'Không thể gỡ Module IoT.'))
              .toString(),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
        ),
        backgroundColor: ok ? AdminTokens.brandDark : AdminTokens.dangerText,
        behavior: SnackBarBehavior.floating,
      ),
    );
    if (ok) _loadData();
  }

  Future<void> _openModuleFormSheet({Map<String, dynamic>? existing}) async {
    final bool isEdit = existing != null;
    final int? existingId =
        existing != null ? int.tryParse((existing['id'] ?? '').toString()) : null;
    final farmOptions = _farmOptions;

    final int? initialFarmId = existing != null
        ? int.tryParse((existing['farm_id'] ?? '').toString())
        : (farmOptions.isNotEmpty ? farmOptions.first.id : null);

    final nameController = TextEditingController(
      text: existing != null
          ? (existing['device_name'] ?? existing['name'] ?? '').toString()
          : '',
    );
    final urlController = TextEditingController(
      text: existing != null
          ? ((existing['telemetry_api_url']?.toString().trim().isNotEmpty == true
                  ? existing['telemetry_api_url']
                  : (existing['api_page_url'] ?? existing['api_url'] ?? ''))
              .toString())
          : '',
    );
    final pollController = TextEditingController(
      text: existing != null
          ? (existing['poll_interval_sec'] ?? 300).toString()
          : '300',
    );

    int? selectedFarmId =
        farmOptions.any((f) => f.id == initialFarmId) ? initialFarmId : null;
    String httpMethod = existing != null
        ? ((existing['http_method'] ?? 'GET').toString().toUpperCase() == 'POST'
            ? 'POST'
            : 'GET')
        : 'GET';
    bool isActive = existing != null ? existing['is_active'] != false : true;
    bool isSaving = false;
    bool isInspecting = false;
    bool showAllPreview = false;
    bool headersExpanded = false;
    bool headersEdited = false;
    String? formError;
    String? inspectError;
    Map<String, dynamic>? inspectResult;

    final List<IotHeaderRow> headerRows = [];
    final dynamic rawMasked = existing?['headers_masked'];
    if (rawMasked is List) {
      for (final h in rawMasked) {
        if (h is! Map) continue;
        final k = (h['key'] ?? '').toString().trim();
        if (k.isEmpty) continue;
        headerRows.add(
          IotHeaderRow(
            key: k,
            valueMasked: (h['value_masked'] ?? '').toString(),
            keepExisting: true,
          ),
        );
      }
      headersExpanded = headerRows.isNotEmpty;
    }

    List<IotFieldConfig> fieldConfigs =
        parseSavedIotChartConfig(existing?['chart_config']);

    final formKey = GlobalKey<FormState>();

    List<Map<String, dynamic>> collectHeadersPayload() {
      return headerRows
          .map((h) => h.toPayload())
          .whereType<Map<String, dynamic>>()
          .toList();
    }

    final String? actionResult = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AdminTokens.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(AdminTokens.rXl)),
      ),
      builder: (sheetCtx) {
        return StatefulBuilder(
          builder: (sheetCtx, setSheetState) {
            final double bottomInset = MediaQuery.of(sheetCtx).viewInsets.bottom;
            final double maxHeight =
                MediaQuery.of(sheetCtx).size.height * 0.92;
            final int kpiCount =
                fieldConfigs.where((f) => f.showInKpi).length;
            final int tableCount =
                fieldConfigs.where((f) => f.showInTable).length;
            final int chartCount =
                fieldConfigs.where((f) => f.chartType != 'none').length;

            final dynamic rawPreview = inspectResult?['preview_readings'];
            final List<Map<String, dynamic>> previewReadings =
                rawPreview is List
                    ? rawPreview
                        .whereType<Map>()
                        .map((e) => Map<String, dynamic>.from(e))
                        .toList()
                    : const [];
            final List<Map<String, dynamic>> distinctReadings = [];
            final Set<String> seenPreviewKeys = {};
            for (final r in previewReadings) {
              final pk =
                  (r['metric_key'] ?? r['label'] ?? '').toString().trim();
              if (pk.isEmpty || seenPreviewKeys.add(pk)) {
                distinctReadings.add(r);
              }
            }
            final List<Map<String, dynamic>> displayPreviewReadings =
                showAllPreview ? previewReadings : distinctReadings;
            final int visiblePreviewCount = showAllPreview
                ? displayPreviewReadings.length
                : (displayPreviewReadings.length > 10
                    ? 10
                    : displayPreviewReadings.length);

            return ConstrainedBox(
              constraints: BoxConstraints(maxHeight: maxHeight),
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  AdminTokens.sp16,
                  AdminTokens.sp12,
                  AdminTokens.sp16,
                  AdminTokens.sp16 + bottomInset,
                ),
                child: Form(
                  key: formKey,
                  child: SingleChildScrollView(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Center(
                          child: Container(
                            width: 40,
                            height: 4,
                            decoration: BoxDecoration(
                              color: AdminTokens.borderStrong,
                              borderRadius: BorderRadius.circular(2),
                            ),
                          ),
                        ),
                        const SizedBox(height: AdminTokens.sp12),
                        Row(
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: AdminTokens.brandSoft,
                                borderRadius:
                                    BorderRadius.circular(AdminTokens.rMd),
                                border:
                                    Border.all(color: AdminTokens.brandBorder),
                              ),
                              alignment: Alignment.center,
                              child: const Icon(
                                Icons.hub_rounded,
                                color: AdminTokens.brandDark,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: AdminTokens.sp12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    isEdit
                                        ? 'Chỉnh sửa Module IoT'
                                        : 'Gắn Module IoT mới',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: AdminTokens.ink,
                                      fontSize: 16,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  const Text(
                                    'Kiểm tra API & cấu hình Khối, Bảng, Đồ thị',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      color: AdminTokens.inkMuted,
                                      fontSize: 12,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              tooltip: 'Đóng',
                              onPressed: isSaving || isInspecting
                                  ? null
                                  : () => Navigator.pop(sheetCtx),
                              icon: const Icon(Icons.close_rounded),
                            ),
                          ],
                        ),
                        const SizedBox(height: AdminTokens.sp16),
                        _buildSheetStepHeader(
                          step: '1',
                          title: 'Kết nối REST API & Headers',
                          subtitle: 'Nhập endpoint thiết bị và lấy mẫu dữ liệu',
                        ),
                        const SizedBox(height: AdminTokens.sp12),
                        _buildLabeledField(
                          label: 'Tên thiết bị / Module *',
                          child: TextFormField(
                            controller: nameController,
                            textInputAction: TextInputAction.next,
                            decoration: _inputDecoration(
                              hint: 'VD: Trạm thời tiết EcoFarm #01',
                              icon: Icons.sensors_rounded,
                            ),
                            validator: (val) {
                              final v = (val ?? '').trim();
                              if (v.isEmpty) {
                                return 'Vui lòng nhập tên module IoT.';
                              }
                              if (v.length > 160) return 'Tối đa 160 ký tự.';
                              return null;
                            },
                          ),
                        ),
                        const SizedBox(height: AdminTokens.sp12),
                        _buildLabeledField(
                          label: 'Trang trại áp dụng *',
                          child: DropdownButtonFormField<int>(
                            initialValue: selectedFarmId,
                            isExpanded: true,
                            decoration: _inputDecoration(
                              hint: 'Chọn trang trại',
                              icon: Icons.agriculture_rounded,
                            ),
                            dropdownColor: AdminTokens.surface,
                            items: farmOptions
                                .map(
                                  (opt) => DropdownMenuItem<int>(
                                    value: opt.id,
                                    child: Text(
                                      opt.label,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                )
                                .toList(),
                            onChanged: isSaving
                                ? null
                                : (val) =>
                                    setSheetState(() => selectedFarmId = val),
                            validator: (val) {
                              if (val == null) return 'Vui lòng chọn trang trại.';
                              return null;
                            },
                          ),
                        ),
                        const SizedBox(height: AdminTokens.sp12),
                        _buildLabeledField(
                          label: 'API Endpoint URL *',
                          child: TextFormField(
                            controller: urlController,
                            keyboardType: TextInputType.url,
                            textInputAction: TextInputAction.next,
                            decoration: _inputDecoration(
                              hint: 'https://api.example.com/telemetry',
                              icon: Icons.link_rounded,
                            ),
                            validator: (val) {
                              final v = (val ?? '').trim();
                              if (v.isEmpty) {
                                return 'Vui lòng nhập API Endpoint URL.';
                              }
                              final lower = v.toLowerCase();
                              if (!lower.startsWith('http://') &&
                                  !lower.startsWith('https://')) {
                                return 'URL phải bắt đầu bằng http:// hoặc https://';
                              }
                              return null;
                            },
                          ),
                        ),
                        const SizedBox(height: AdminTokens.sp12),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: _buildLabeledField(
                                label: 'HTTP Method',
                                child: Container(
                                  height: AdminTokens.touchMin,
                                  padding: const EdgeInsets.all(4),
                                  decoration: BoxDecoration(
                                    color: AdminTokens.surfaceSubtle,
                                    borderRadius: BorderRadius.circular(
                                      AdminTokens.rMd,
                                    ),
                                    border: Border.all(
                                      color: AdminTokens.border,
                                    ),
                                  ),
                                  child: Row(
                                    children: ['GET', 'POST'].map((method) {
                                      final bool selected =
                                          httpMethod == method;
                                      return Expanded(
                                        child: Material(
                                          color: selected
                                              ? AdminTokens.surface
                                              : Colors.transparent,
                                          borderRadius: BorderRadius.circular(
                                            AdminTokens.rSm,
                                          ),
                                          child: InkWell(
                                            borderRadius: BorderRadius.circular(
                                              AdminTokens.rSm,
                                            ),
                                            onTap: isSaving
                                                ? null
                                                : () => setSheetState(
                                                      () => httpMethod = method,
                                                    ),
                                            child: Center(
                                              child: Text(
                                                method,
                                                style: TextStyle(
                                                  fontSize: 13,
                                                  fontWeight: selected
                                                      ? FontWeight.w800
                                                      : FontWeight.w600,
                                                  color: selected
                                                      ? AdminTokens.brandDark
                                                      : AdminTokens.inkMuted,
                                                ),
                                              ),
                                            ),
                                          ),
                                        ),
                                      );
                                    }).toList(),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: AdminTokens.sp12),
                            Expanded(
                              child: _buildLabeledField(
                                label: 'Chu kỳ (giây)',
                                child: TextFormField(
                                  controller: pollController,
                                  keyboardType: TextInputType.number,
                                  decoration: _inputDecoration(
                                    hint: '300',
                                    icon: Icons.schedule_rounded,
                                  ),
                                  validator: (val) {
                                    final n = int.tryParse((val ?? '').trim());
                                    if (n == null || n < 15 || n > 86400) {
                                      return '15 - 86400s';
                                    }
                                    return null;
                                  },
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: AdminTokens.sp12),
                        Container(
                          padding: const EdgeInsets.all(AdminTokens.sp12),
                          decoration: BoxDecoration(
                            color: AdminTokens.surfaceSubtle,
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                            border: Border.all(color: AdminTokens.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                children: [
                                  const Icon(
                                    Icons.vpn_key_rounded,
                                    size: 17,
                                    color: AdminTokens.inkSecondary,
                                  ),
                                  const SizedBox(width: AdminTokens.sp8),
                                  Expanded(
                                    child: Text(
                                      'Headers xác thực (${headerRows.length})',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w700,
                                        color: AdminTokens.ink,
                                      ),
                                    ),
                                  ),
                                  TextButton.icon(
                                    onPressed: isSaving
                                        ? null
                                        : () {
                                            setSheetState(() {
                                              headersExpanded = true;
                                              headersEdited = true;
                                              headerRows.add(IotHeaderRow());
                                            });
                                          },
                                    icon: const Icon(Icons.add_rounded, size: 17),
                                    label: const Text('Thêm Header'),
                                  ),
                                ],
                              ),
                              if (headersExpanded && headerRows.isNotEmpty) ...[
                                const SizedBox(height: AdminTokens.sp8),
                                for (int idx = 0;
                                    idx < headerRows.length;
                                    idx++) ...[
                                  Padding(
                                    padding: const EdgeInsets.only(
                                      bottom: AdminTokens.sp8,
                                    ),
                                    child: Row(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.center,
                                      children: [
                                        Expanded(
                                          flex: 4,
                                          child: TextFormField(
                                            initialValue: headerRows[idx].key,
                                            decoration: _compactInputDecoration(
                                              hint: 'VD: Authorization',
                                            ),
                                            onChanged: (v) {
                                              headerRows[idx].key = v;
                                              headersEdited = true;
                                            },
                                          ),
                                        ),
                                        const SizedBox(width: AdminTokens.sp8),
                                        Expanded(
                                          flex: 5,
                                          child: headerRows[idx].keepExisting
                                              ? InkWell(
                                                  onTap: () => setSheetState(() {
                                                    headerRows[idx]
                                                        .keepExisting = false;
                                                    headersEdited = true;
                                                  }),
                                                  borderRadius:
                                                      BorderRadius.circular(
                                                    AdminTokens.rSm,
                                                  ),
                                                  child: Container(
                                                    constraints:
                                                        const BoxConstraints(
                                                      minHeight: 42,
                                                    ),
                                                    padding:
                                                        const EdgeInsets.symmetric(
                                                      horizontal: 10,
                                                      vertical: 8,
                                                    ),
                                                    decoration: BoxDecoration(
                                                      color:
                                                          AdminTokens.brandSoft,
                                                      borderRadius:
                                                          BorderRadius.circular(
                                                        AdminTokens.rSm,
                                                      ),
                                                      border: Border.all(
                                                        color: AdminTokens
                                                            .brandBorder,
                                                      ),
                                                    ),
                                                    child: Row(
                                                      children: [
                                                        const Icon(
                                                          Icons.lock_rounded,
                                                          size: 14,
                                                          color: AdminTokens
                                                              .brandDark,
                                                        ),
                                                        const SizedBox(width: 6),
                                                        Expanded(
                                                          child: Text(
                                                            headerRows[idx]
                                                                    .valueMasked
                                                                    .isNotEmpty
                                                                ? headerRows[idx]
                                                                    .valueMasked
                                                                : 'Giữ bí mật cũ',
                                                            maxLines: 1,
                                                            overflow: TextOverflow
                                                                .ellipsis,
                                                            style:
                                                                const TextStyle(
                                                              fontSize: 12,
                                                              fontWeight:
                                                                  FontWeight
                                                                      .w600,
                                                              color: AdminTokens
                                                                  .brandDark,
                                                            ),
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                                  ),
                                                )
                                              : TextFormField(
                                                  initialValue:
                                                      headerRows[idx].value,
                                                  decoration:
                                                      _compactInputDecoration(
                                                    hint: 'Bearer token...',
                                                  ),
                                                  onChanged: (v) {
                                                    headerRows[idx].value = v;
                                                    headersEdited = true;
                                                  },
                                                ),
                                        ),
                                        IconButton(
                                          tooltip: 'Xóa Header',
                                          constraints: const BoxConstraints(
                                            minWidth: AdminTokens.touchMin,
                                            minHeight: AdminTokens.touchMin,
                                          ),
                                          onPressed: isSaving
                                              ? null
                                              : () => setSheetState(() {
                                                    headerRows.removeAt(idx);
                                                    headersEdited = true;
                                                  }),
                                          icon: const Icon(
                                            Icons.delete_outline_rounded,
                                            color: AdminTokens.dangerText,
                                            size: 20,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ] else if (headerRows.isEmpty)
                                const Text(
                                  'Tùy chọn: Thêm Bearer Token / API Key nếu endpoint yêu cầu.',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: AdminTokens.inkMuted,
                                  ),
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: AdminTokens.sp12),
                        OutlinedButton.icon(
                          onPressed: isSaving || isInspecting
                              ? null
                              : () async {
                                  final url = urlController.text.trim();
                                  final lower = url.toLowerCase();
                                  if (url.isEmpty ||
                                      (!lower.startsWith('http://') &&
                                          !lower.startsWith('https://'))) {
                                    setSheetState(() {
                                      inspectError =
                                          'Vui lòng nhập API Endpoint URL hợp lệ (http:// hoặc https://) trước khi đọc dữ liệu.';
                                    });
                                    return;
                                  }
                                  setSheetState(() {
                                    isInspecting = true;
                                    inspectError = null;
                                  });
                                  final matchedFarm = farmOptions
                                      .where((f) => f.id == selectedFarmId)
                                      .firstOrNull;
                                  final inspectPayload = <String, dynamic>{
                                    'http_method': httpMethod,
                                    'api_page_url': url,
                                    'telemetry_api_url': url,
                                    if (selectedFarmId != null)
                                      'farm_id': selectedFarmId,
                                    if (matchedFarm?.customerId != null)
                                      'customer_id': matchedFarm!.customerId,
                                    if (existingId != null)
                                      'module_id': existingId,
                                    if (headersEdited || headerRows.isNotEmpty)
                                      'headers': collectHeadersPayload(),
                                    if (nameController.text.trim().isNotEmpty)
                                      'device_name': nameController.text.trim(),
                                  };
                                  final res = await _apiService
                                      .inspectIotModuleConnection(
                                    inspectPayload,
                                  );
                                  if (!sheetCtx.mounted) return;
                                  final bool ok = res['success'] == true ||
                                      res['ok'] == true;
                                  setSheetState(() {
                                    isInspecting = false;
                                    inspectResult = res;
                                    showAllPreview = false;
                                    if (ok) {
                                      fieldConfigs = mergeDetectedIotFields(
                                        existing: fieldConfigs,
                                        inspectResponse: res,
                                      );
                                      inspectError = null;
                                    } else {
                                      inspectError = (res['message'] ??
                                              'Không đọc được dữ liệu từ API.')
                                          .toString();
                                    }
                                  });
                                },
                          icon: isInspecting
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Icon(Icons.radar_rounded, size: 19),
                          label: Text(
                            isInspecting
                                ? 'Đang đọc & phân tích dữ liệu API...'
                                : 'Đọc thử & Phân tích dữ liệu API',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AdminTokens.info,
                            backgroundColor: AdminTokens.infoSoft,
                            side: const BorderSide(
                              color: AdminTokens.infoBorder,
                              width: 1.2,
                            ),
                            minimumSize: const Size(
                              double.infinity,
                              AdminTokens.touchMin,
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(
                                AdminTokens.rMd,
                              ),
                            ),
                            textStyle: const TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        if (inspectError != null) ...[
                          const SizedBox(height: AdminTokens.sp8),
                          Container(
                            padding: const EdgeInsets.all(AdminTokens.sp12),
                            decoration: BoxDecoration(
                              color: AdminTokens.dangerSoft,
                              borderRadius: BorderRadius.circular(
                                AdminTokens.rSm,
                              ),
                              border: Border.all(
                                color: AdminTokens.dangerBorder,
                              ),
                            ),
                            child: Text(
                              inspectError!,
                              style: const TextStyle(
                                color: AdminTokens.dangerText,
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                        if (inspectResult != null) ...[
                          const SizedBox(height: AdminTokens.sp16),
                          _buildSheetStepHeader(
                            step: '2',
                            title: 'Dữ liệu API trả về',
                            subtitle:
                                'Mẫu dữ liệu thực tế chuẩn ISO-19156 từ API',
                          ),
                          const SizedBox(height: AdminTokens.sp8),
                          _buildInspectPreviewCard(
                            inspectResult: inspectResult!,
                            previewReadings: displayPreviewReadings,
                            totalRawCount: previewReadings.length,
                            visibleCount: visiblePreviewCount,
                            showAll: showAllPreview,
                            onToggleShowAll: () => setSheetState(
                              () => showAllPreview = !showAllPreview,
                            ),
                          ),
                        ],
                        const SizedBox(height: AdminTokens.sp16),
                        _buildSheetStepHeader(
                          step: inspectResult != null ? '3' : '2',
                          title: 'Cấu hình Khối · Bảng · Đồ thị',
                          subtitle:
                              'Chọn dữ liệu hiển thị lên Khối KPI, Bảng và Biểu đồ',
                        ),
                        const SizedBox(height: AdminTokens.sp8),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AdminTokens.sp12,
                            vertical: AdminTokens.sp8,
                          ),
                          decoration: BoxDecoration(
                            color: AdminTokens.surfaceSubtle,
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                            border: Border.all(color: AdminTokens.border),
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.dashboard_customize_rounded,
                                size: 17,
                                color: AdminTokens.brandDark,
                              ),
                              const SizedBox(width: AdminTokens.sp8),
                              Expanded(
                                child: Text(
                                  'Khối KPI: $kpiCount · Bảng: $tableCount · Đồ thị: $chartCount',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: AdminTokens.ink,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: AdminTokens.sp8),
                        if (fieldConfigs.isEmpty)
                          Container(
                            padding: const EdgeInsets.all(AdminTokens.sp12),
                            decoration: BoxDecoration(
                              color: AdminTokens.surfaceMuted,
                              borderRadius: BorderRadius.circular(
                                AdminTokens.rMd,
                              ),
                              border: Border.all(color: AdminTokens.border),
                            ),
                            child: const Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  Icons.info_outline_rounded,
                                  size: 18,
                                  color: AdminTokens.info,
                                ),
                                SizedBox(width: AdminTokens.sp8),
                                Expanded(
                                  child: Text(
                                    'Nhấn "Đọc thử & Phân tích dữ liệu API" ở trên để xem API trả về những trường nào và cấu hình hiển thị Khối, Bảng và Đồ thị.',
                                    style: TextStyle(
                                      fontSize: 12.5,
                                      color: AdminTokens.inkSecondary,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          )
                        else ...[
                          Wrap(
                            spacing: AdminTokens.sp8,
                            runSpacing: AdminTokens.sp8,
                            children: [
                              ActionChip(
                                avatar: const Icon(
                                  Icons.grid_view_rounded,
                                  size: 16,
                                  color: AdminTokens.brandDark,
                                ),
                                label: const Text('Bật hết Khối KPI'),
                                backgroundColor: AdminTokens.brandSoft,
                                side: const BorderSide(
                                  color: AdminTokens.brandBorder,
                                ),
                                labelStyle: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AdminTokens.brandDark,
                                ),
                                onPressed: () => setSheetState(() {
                                  for (final f in fieldConfigs) {
                                    f.showInKpi = true;
                                  }
                                }),
                              ),
                              ActionChip(
                                avatar: const Icon(
                                  Icons.table_chart_rounded,
                                  size: 16,
                                  color: AdminTokens.info,
                                ),
                                label: const Text('Bật hết Bảng'),
                                backgroundColor: AdminTokens.infoSoft,
                                side: const BorderSide(
                                  color: AdminTokens.infoBorder,
                                ),
                                labelStyle: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AdminTokens.info,
                                ),
                                onPressed: () => setSheetState(() {
                                  for (final f in fieldConfigs) {
                                    f.showInTable = true;
                                  }
                                }),
                              ),
                            ],
                          ),
                          const SizedBox(height: AdminTokens.sp8),
                          for (final field in fieldConfigs)
                            _buildFieldConfigCard(
                              field: field,
                              onChanged: () => setSheetState(() {}),
                            ),
                        ],
                        const SizedBox(height: AdminTokens.sp12),
                        Material(
                          color: AdminTokens.surfaceSubtle,
                          shape: RoundedRectangleBorder(
                            borderRadius:
                                BorderRadius.circular(AdminTokens.rMd),
                            side: const BorderSide(color: AdminTokens.border),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: SwitchListTile.adaptive(
                            value: isActive,
                            activeThumbColor: AdminTokens.brandDark,
                            onChanged: isSaving
                                ? null
                                : (val) => setSheetState(() => isActive = val),
                            title: const Text(
                              'Kích hoạt đồng bộ tự động',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                                color: AdminTokens.ink,
                              ),
                            ),
                            subtitle: Text(
                              isActive
                                  ? 'Module đang thu thập dữ liệu theo chu kỳ'
                                  : 'Tạm dừng thu thập dữ liệu từ API',
                              style: const TextStyle(
                                fontSize: 12,
                                color: AdminTokens.inkMuted,
                              ),
                            ),
                          ),
                        ),
                        if (formError != null) ...[
                          const SizedBox(height: AdminTokens.sp12),
                          Container(
                            padding: const EdgeInsets.all(AdminTokens.sp12),
                            decoration: BoxDecoration(
                              color: AdminTokens.dangerSoft,
                              borderRadius:
                                  BorderRadius.circular(AdminTokens.rSm),
                              border:
                                  Border.all(color: AdminTokens.dangerBorder),
                            ),
                            child: Text(
                              formError!,
                              style: const TextStyle(
                                color: AdminTokens.dangerText,
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                        const SizedBox(height: AdminTokens.sp16),
                        ElevatedButton.icon(
                          onPressed: isSaving
                              ? null
                              : () async {
                                  if (!formKey.currentState!.validate()) return;
                                  setSheetState(() {
                                    isSaving = true;
                                    formError = null;
                                  });
                                  final String url = urlController.text.trim();
                                  final int pollSec = int.tryParse(
                                        pollController.text.trim(),
                                      ) ??
                                      300;
                                  final matchedFarm = farmOptions
                                      .where((f) => f.id == selectedFarmId)
                                      .firstOrNull;
                                  final chartPayload =
                                      buildIotChartConfigPayload(fieldConfigs);
                                  final payload = <String, dynamic>{
                                    'device_name': nameController.text.trim(),
                                    'farm_id': selectedFarmId,
                                    if (matchedFarm?.customerId != null)
                                      'customer_id': matchedFarm!.customerId,
                                    'http_method': httpMethod,
                                    'api_page_url': url,
                                    'telemetry_api_url': url,
                                    'poll_interval_sec': pollSec,
                                    'is_active': isActive,
                                    'chart_config': chartPayload,
                                    if (headersEdited || headerRows.isNotEmpty)
                                      'headers': collectHeadersPayload(),
                                  };

                                  final result = await _apiService.saveIotModule(
                                    payload,
                                    id: existingId,
                                  );
                                  if (!sheetCtx.mounted) return;
                                  if (result['success'] == true) {
                                    Navigator.pop(sheetCtx, 'saved');
                                  } else {
                                    setSheetState(() {
                                      isSaving = false;
                                      formError = (result['message'] ??
                                              'Không thể lưu cấu hình module.')
                                          .toString();
                                    });
                                  }
                                },
                          icon: isSaving
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Icon(Icons.save_rounded, size: 18),
                          label: Text(
                            isSaving
                                ? 'Đang lưu...'
                                : (isEdit
                                    ? 'Cập nhật Module'
                                    : 'Lưu & Gắn Module'),
                          ),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AdminTokens.brandDark,
                            foregroundColor: Colors.white,
                            elevation: 0,
                            minimumSize: const Size(
                              double.infinity,
                              AdminTokens.touchMin,
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius:
                                  BorderRadius.circular(AdminTokens.rMd),
                            ),
                            textStyle: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        if (isEdit && existingId != null) ...[
                          const SizedBox(height: AdminTokens.sp8),
                          OutlinedButton.icon(
                            onPressed: isSaving || isInspecting
                                ? null
                                : () async {
                                    final modName = nameController.text.trim();
                                    final confirmed =
                                        await showLucianDeleteConfirmDialog(
                                      context: sheetCtx,
                                      title: 'Gỡ Module IoT này?',
                                      message:
                                          'Thiết bị "${modName.isEmpty ? '#$existingId' : modName}" sẽ bị ngắt kết nối và xóa cấu hình khỏi trang trại.',
                                      confirmLabel: 'Gỡ Module',
                                      cancelLabel: 'Hủy',
                                    );
                                    if (!confirmed || !sheetCtx.mounted) return;
                                    setSheetState(() {
                                      isSaving = true;
                                      formError = null;
                                    });
                                    final delRes = await _apiService
                                        .deleteIotModule(existingId);
                                    if (!sheetCtx.mounted) return;
                                    if (delRes['success'] == true) {
                                      Navigator.pop(sheetCtx, 'deleted');
                                    } else {
                                      setSheetState(() {
                                        isSaving = false;
                                        formError = (delRes['message'] ??
                                                'Không thể gỡ Module IoT.')
                                            .toString();
                                      });
                                    }
                                  },
                            icon: const Icon(
                              Icons.delete_outline_rounded,
                              size: 18,
                            ),
                            label: const Text('Gỡ Module khỏi trang trại'),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AdminTokens.dangerText,
                              backgroundColor: AdminTokens.dangerSoft,
                              side: const BorderSide(
                                color: AdminTokens.dangerBorder,
                              ),
                              minimumSize: const Size(
                                double.infinity,
                                AdminTokens.touchMin,
                              ),
                              shape: RoundedRectangleBorder(
                                borderRadius:
                                    BorderRadius.circular(AdminTokens.rMd),
                              ),
                              textStyle: const TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        );
      },
    );

    nameController.dispose();
    urlController.dispose();
    pollController.dispose();

    if (actionResult == 'saved' && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            isEdit
                ? 'Đã cập nhật cấu hình Module IoT thành công!'
                : 'Đã gắn Module IoT mới thành công!',
          ),
          backgroundColor: AdminTokens.brandDark,
          behavior: SnackBarBehavior.floating,
        ),
      );
      _loadData();
    } else if (actionResult == 'deleted' && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Đã gỡ Module IoT khỏi trang trại.'),
          backgroundColor: AdminTokens.brandDark,
          behavior: SnackBarBehavior.floating,
        ),
      );
      _loadData();
    }
  }

  Widget _buildSheetStepHeader({
    required String step,
    required String title,
    required String subtitle,
  }) {
    return Row(
      children: [
        Container(
          width: 24,
          height: 24,
          decoration: const BoxDecoration(
            color: AdminTokens.brandDark,
            shape: BoxShape.circle,
          ),
          alignment: Alignment.center,
          child: Text(
            step,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 12,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
        const SizedBox(width: AdminTokens.sp8),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w800,
                  color: AdminTokens.ink,
                ),
              ),
              Text(
                subtitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 11.5,
                  color: AdminTokens.inkMuted,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildInspectPreviewCard({
    required Map<String, dynamic> inspectResult,
    required List<Map<String, dynamic>> previewReadings,
    required int totalRawCount,
    required int visibleCount,
    required bool showAll,
    required VoidCallback onToggleShowAll,
  }) {
    final bool ok =
        inspectResult['success'] == true || inspectResult['ok'] == true;
    final dynamic statusCode =
        inspectResult['http_status'] ?? inspectResult['status'] ?? '—';
    final dynamic latency = inspectResult['latency_ms'] ?? 0;
    final String kind = (inspectResult['response_kind'] ?? '—').toString();
    final dynamic schema = inspectResult['iso_schema'];
    final String detectedUid =
        schema is Map && schema['detected_uid'] != null
            ? schema['detected_uid'].toString().trim()
            : '';
    final int metricsCount = int.tryParse(
          (inspectResult['preview_metrics_count'] ?? previewReadings.length)
              .toString(),
        ) ??
        previewReadings.length;

    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: BoxDecoration(
        color: ok ? AdminTokens.brandSoft : AdminTokens.dangerSoft,
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        border: Border.all(
          color: ok ? AdminTokens.brandBorder : AdminTokens.dangerBorder,
        ),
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
                borderColor:
                    ok ? AdminTokens.brandBorder : AdminTokens.dangerBorder,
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
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 8,
                    ),
                    decoration: const BoxDecoration(
                      color: AdminTokens.surfaceSubtle,
                      borderRadius: BorderRadius.vertical(
                        top: Radius.circular(AdminTokens.rSm),
                      ),
                    ),
                    child: const Row(
                      children: [
                        Expanded(
                          flex: 5,
                          child: Text(
                            'Chỉ số / Metric Key',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: AdminTokens.inkSecondary,
                            ),
                          ),
                        ),
                        Expanded(
                          flex: 3,
                          child: Text(
                            'Giá trị',
                            textAlign: TextAlign.right,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: AdminTokens.inkSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  for (int i = 0; i < visibleCount; i++) ...[
                    const Divider(height: 1, color: AdminTokens.border),
                    Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 7,
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            flex: 5,
                            child: Text(
                              (previewReadings[i]['label'] ??
                                      previewReadings[i]['metric_key'] ??
                                      '—')
                                  .toString(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AdminTokens.ink,
                              ),
                            ),
                          ),
                          Expanded(
                            flex: 3,
                            child: Text(
                              '${previewReadings[i]['value'] ?? previewReadings[i]['metric_value'] ?? '—'} ${(previewReadings[i]['unit'] ?? previewReadings[i]['metric_unit'] ?? '').toString()}'
                                  .trim(),
                              textAlign: TextAlign.right,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AdminTokens.brandDark,
                              ),
                            ),
                          ),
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
                  child: Text(
                    showAll
                        ? 'Thu gọn (chỉ xem chỉ số đại diện)'
                        : 'Xem tất cả $totalRawCount bản ghi',
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }

  Widget _buildFieldConfigCard({
    required IotFieldConfig field,
    required VoidCallback onChanged,
  }) {
    final String groupLabel =
        _kIsoGroupLabels[field.isoGroup] ?? field.isoGroup;
    final String sampleText = field.sampleValue != null
        ? '${field.sampleValue}${field.unit.isNotEmpty ? ' ${field.unit}' : ''}'
        : '';

    return Container(
      key: ValueKey('iot-field-${field.metricKey}'),
      margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: BoxDecoration(
        color: AdminTokens.surface,
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        border: Border.all(color: AdminTokens.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: AdminTokens.infoSoft,
                  borderRadius: BorderRadius.circular(AdminTokens.rSm),
                  border: Border.all(color: AdminTokens.infoBorder),
                ),
                child: Text(
                  field.metricKey,
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                    color: AdminTokens.info,
                  ),
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  sampleText.isNotEmpty ? '$groupLabel · $sampleText' : groupLabel,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.right,
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: AdminTokens.inkMuted,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp8),
          TextFormField(
            key: ValueKey('field-label-${field.metricKey}'),
            initialValue: field.labelVi,
            decoration: _compactInputDecoration(
              hint: 'Tên hiển thị tiếng Việt (VD: Nhiệt độ không khí)',
            ),
            onChanged: (v) {
              field.labelVi = v;
            },
          ),
          const SizedBox(height: AdminTokens.sp8),
          Wrap(
            spacing: AdminTokens.sp8,
            runSpacing: 6,
            children: [
              FilterChip(
                selected: field.showInKpi,
                showCheckmark: false,
                label: const Text('Dữ liệu Khối (KPI)'),
                avatar: Icon(
                  field.showInKpi
                      ? Icons.check_circle_rounded
                      : Icons.grid_view_rounded,
                  size: 16,
                  color: field.showInKpi
                      ? AdminTokens.brandDark
                      : AdminTokens.inkMuted,
                ),
                selectedColor: AdminTokens.brandSoft,
                backgroundColor: AdminTokens.surfaceSubtle,
                side: BorderSide(
                  color: field.showInKpi
                      ? AdminTokens.brandBorder
                      : AdminTokens.border,
                ),
                labelStyle: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: field.showInKpi
                      ? AdminTokens.brandDark
                      : AdminTokens.inkSecondary,
                ),
                materialTapTargetSize: MaterialTapTargetSize.padded,
                onSelected: (val) {
                  field.showInKpi = val;
                  onChanged();
                },
              ),
              FilterChip(
                selected: field.showInTable,
                showCheckmark: false,
                label: const Text('Dữ liệu Bảng'),
                avatar: Icon(
                  field.showInTable
                      ? Icons.check_circle_rounded
                      : Icons.table_chart_rounded,
                  size: 16,
                  color:
                      field.showInTable ? AdminTokens.info : AdminTokens.inkMuted,
                ),
                selectedColor: AdminTokens.infoSoft,
                backgroundColor: AdminTokens.surfaceSubtle,
                side: BorderSide(
                  color: field.showInTable
                      ? AdminTokens.infoBorder
                      : AdminTokens.border,
                ),
                labelStyle: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: field.showInTable
                      ? AdminTokens.info
                      : AdminTokens.inkSecondary,
                ),
                materialTapTargetSize: MaterialTapTargetSize.padded,
                onSelected: (val) {
                  field.showInTable = val;
                  onChanged();
                },
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp8),
          DropdownButtonFormField<String>(
            initialValue: _sanitizeChartType(field.chartType),
            isExpanded: true,
            decoration: _compactInputDecoration(
              label: 'Dữ liệu Đồ thị',
            ),
            dropdownColor: AdminTokens.surface,
            items: kIotChartTypeOptions
                .map(
                  (opt) => DropdownMenuItem<String>(
                    value: opt['value'],
                    child: Text(
                      opt['label'] ?? '',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12.5),
                    ),
                  ),
                )
                .toList(),
            onChanged: (val) {
              if (val == null) return;
              field.chartType = val;
              onChanged();
            },
          ),
        ],
      ),
    );
  }

  InputDecoration _compactInputDecoration({
    String? label,
    String? hint,
  }) {
    return InputDecoration(
      labelText: label,
      hintText: hint,
      isDense: true,
      labelStyle: const TextStyle(
        color: AdminTokens.inkSecondary,
        fontSize: 12,
        fontWeight: FontWeight.w600,
      ),
      hintStyle: const TextStyle(
        color: AdminTokens.inkSubtle,
        fontSize: 12,
      ),
      filled: true,
      fillColor: AdminTokens.surfaceSubtle,
      contentPadding: const EdgeInsets.symmetric(
        horizontal: 10,
        vertical: 10,
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AdminTokens.rSm),
        borderSide: const BorderSide(color: AdminTokens.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AdminTokens.rSm),
        borderSide: const BorderSide(color: AdminTokens.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AdminTokens.rSm),
        borderSide: const BorderSide(color: AdminTokens.brandDark, width: 1.4),
      ),
    );
  }

  Widget _buildLabeledField({
    required String label,
    required Widget child,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            color: AdminTokens.inkSecondary,
            fontSize: 12.5,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 6),
        child,
      ],
    );
  }

  InputDecoration _inputDecoration({
    required String hint,
    required IconData icon,
  }) {
    return InputDecoration(
      hintText: hint,
      hintStyle: const TextStyle(
        color: AdminTokens.inkSubtle,
        fontSize: 13,
      ),
      prefixIcon: Icon(icon, size: 19, color: AdminTokens.inkMuted),
      filled: true,
      fillColor: AdminTokens.surfaceSubtle,
      constraints: const BoxConstraints(minHeight: AdminTokens.touchMin),
      contentPadding: const EdgeInsets.symmetric(
        horizontal: AdminTokens.sp12,
        vertical: 13,
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        borderSide: const BorderSide(color: AdminTokens.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        borderSide: const BorderSide(color: AdminTokens.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        borderSide: const BorderSide(color: AdminTokens.brandDark, width: 1.5),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final int totalCount = _modules.length;
    final int activeCount =
        _modules.where((m) => m['is_active'] != false).length;
    final filtered = _filteredModules;

    return AdminScaffold(
      title: 'Gắn thiết bị IoT',
      subtitle: 'Quản lý Module API & UID theo trang trại',
      activeRoute: 'devices',
      showDrawer: !Navigator.canPop(context),
      onRefresh: _loadData,
      actions: [
        IconButton(
          icon: const Icon(Icons.list_alt_rounded),
          tooltip: 'Danh sách thiết bị IoT',
          onPressed: () {
            Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const AdminDeviceListPage()),
            );
          },
        ),
      ],
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openModuleFormSheet(),
        backgroundColor: AdminTokens.brandDark,
        foregroundColor: Colors.white,
        elevation: 2,
        icon: const Icon(Icons.add_rounded),
        label: const Text(
          'Gắn Module',
          style: TextStyle(fontWeight: FontWeight.w700),
        ),
      ),
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải cấu hình Module IoT...')
          : _errorMessage != null
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadData,
                )
              : Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AdminTokens.sp16,
                        AdminTokens.sp16,
                        AdminTokens.sp16,
                        AdminTokens.sp8,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          IntrinsicHeight(
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Expanded(
                                  child: LucianMetricCard(
                                    label: 'Module IoT',
                                    value: totalCount,
                                    unit: 'module',
                                    icon: Icons.hub_rounded,
                                    accentColor: AdminTokens.brandDark,
                                    softBg: AdminTokens.brandSoft,
                                    subtitle: 'Tổng cấu hình API',
                                  ),
                                ),
                                const SizedBox(width: AdminTokens.sp12),
                                Expanded(
                                  child: LucianMetricCard(
                                    label: 'Đang hoạt động',
                                    value: activeCount,
                                    unit: 'module',
                                    icon: Icons.sensors_rounded,
                                    accentColor: AdminTokens.info,
                                    softBg: AdminTokens.infoSoft,
                                    subtitle: 'Đang đồng bộ dữ liệu',
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          LucianSlidingTabs(
                            tabs: const ['Tất cả', 'Hoạt động', 'Tạm dừng'],
                            selectedIndex: _selectedTabIndex,
                            onChanged: (idx) {
                              setState(() => _selectedTabIndex = idx);
                            },
                          ),
                        ],
                      ),
                    ),
                    const Divider(
                      height: 1,
                      thickness: 1,
                      color: AdminTokens.border,
                    ),
                    Expanded(
                      child: _modules.isEmpty
                          ? LucianEmptyState(
                              icon: Icons.hub_rounded,
                              title: 'Chưa có Module IoT nào được gắn',
                              subtitle:
                                  'Kết nối REST API thiết bị IoT với trang trại để tự động đồng bộ thông số và UID.',
                              actionLabel: 'Gắn Module IoT đầu tiên',
                              actionIcon: Icons.add_rounded,
                              onAction: () => _openModuleFormSheet(),
                            )
                          : filtered.isEmpty
                              ? LucianEmptyState(
                                  icon: Icons.filter_list_off_rounded,
                                  title: 'Không có Module phù hợp',
                                  subtitle:
                                      'Không tìm thấy Module IoT ở trạng thái này.',
                                  actionLabel: 'Xem tất cả',
                                  actionIcon: Icons.clear_all_rounded,
                                  onAction: () =>
                                      setState(() => _selectedTabIndex = 0),
                                )
                              : RefreshIndicator(
                                  color: AdminTokens.brand,
                                  onRefresh: _loadData,
                                  child: ListView.builder(
                                    padding: const EdgeInsets.fromLTRB(
                                      AdminTokens.sp16,
                                      AdminTokens.sp16,
                                      AdminTokens.sp16,
                                      88,
                                    ),
                                    itemCount: filtered.length,
                                    itemBuilder: (context, idx) {
                                      return _buildModuleCard(filtered[idx]);
                                    },
                                  ),
                                ),
                    ),
                  ],
                ),
    );
  }

  Widget _buildModuleCard(Map<String, dynamic> mod) {
    final int? modId = int.tryParse((mod['id'] ?? '').toString());
    final String name = _resolveModuleName(mod);
    final String farmCustomer = _resolveFarmAndCustomer(mod);
    final String method =
        (mod['http_method'] ?? 'GET').toString().toUpperCase();
    final String apiUrl = _resolveApiUrl(mod);
    final int uidCount = _resolveUidCount(mod);
    final bool isActive = mod['is_active'] != false;
    final int pollSec =
        int.tryParse((mod['poll_interval_sec'] ?? '300').toString()) ?? 300;
    final String lastSyncStatus = (mod['last_sync_status'] ??
            (mod['last_http_status'] != null
                ? 'HTTP ${mod['last_http_status']}'
                : ''))
        .toString()
        .trim();
    final String lastError = (mod['last_error'] ?? '').toString().trim();
    final bool isTesting = modId != null && _testingModuleId == modId;
    final List<IotFieldConfig> savedFields =
        parseSavedIotChartConfig(mod['chart_config']);
    final int kpiCount = savedFields.where((f) => f.showInKpi).length;
    final int tableCount = savedFields.where((f) => f.showInTable).length;
    final int chartCount =
        savedFields.where((f) => f.chartType != 'none').length;

    return Container(
      key: ValueKey(mod['id']),
      margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
      padding: const EdgeInsets.all(AdminTokens.sp16),
      decoration: AdminTokens.cardDecoration(
        radius: AdminTokens.rLg,
        borderColor: isActive ? AdminTokens.border : AdminTokens.warningBorder,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color:
                      isActive ? AdminTokens.brandSoft : AdminTokens.warningSoft,
                  borderRadius: BorderRadius.circular(AdminTokens.rMd),
                  border: Border.all(
                    color: isActive
                        ? AdminTokens.brandBorder
                        : AdminTokens.warningBorder,
                  ),
                ),
                alignment: Alignment.center,
                child: Icon(
                  Icons.hub_rounded,
                  color: isActive ? AdminTokens.brandDark : AdminTokens.warning,
                  size: 21,
                ),
              ),
              const SizedBox(width: AdminTokens.sp12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                        color: AdminTokens.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      farmCustomer,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: AdminTokens.inkMuted,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              LucianStatusPill(
                label: isActive ? 'Hoạt động' : 'Tạm dừng',
                icon: isActive
                    ? Icons.check_circle_rounded
                    : Icons.pause_circle_rounded,
                color: isActive ? AdminTokens.brandDark : AdminTokens.warning,
                backgroundColor:
                    isActive ? AdminTokens.brandSoft : AdminTokens.warningSoft,
                borderColor: isActive
                    ? AdminTokens.brandBorder
                    : AdminTokens.warningBorder,
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          Container(
            padding: const EdgeInsets.symmetric(
              horizontal: AdminTokens.sp12,
              vertical: AdminTokens.sp8,
            ),
            decoration: BoxDecoration(
              color: AdminTokens.surfaceSubtle,
              borderRadius: BorderRadius.circular(AdminTokens.rMd),
              border: Border.all(color: AdminTokens.border),
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: method == 'POST'
                        ? AdminTokens.warningSoft
                        : AdminTokens.infoSoft,
                    borderRadius: BorderRadius.circular(AdminTokens.rSm),
                    border: Border.all(
                      color: method == 'POST'
                          ? AdminTokens.warningBorder
                          : AdminTokens.infoBorder,
                    ),
                  ),
                  child: Text(
                    method,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      color: method == 'POST'
                          ? AdminTokens.warning
                          : AdminTokens.info,
                    ),
                  ),
                ),
                const SizedBox(width: AdminTokens.sp8),
                Expanded(
                  child: Text(
                    apiUrl,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12.5,
                      color: AdminTokens.inkSecondary,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AdminTokens.sp12),
          Wrap(
            spacing: AdminTokens.sp8,
            runSpacing: AdminTokens.sp8,
            children: [
              LucianStatusPill(
                label: '$uidCount UID gắn kết',
                icon: Icons.nfc_rounded,
                color: AdminTokens.info,
                backgroundColor: AdminTokens.infoSoft,
                borderColor: AdminTokens.infoBorder,
              ),
              if (savedFields.isNotEmpty)
                LucianStatusPill(
                  label: 'KPI: $kpiCount · Bảng: $tableCount · Đồ thị: $chartCount',
                  icon: Icons.dashboard_customize_rounded,
                  color: AdminTokens.brandDark,
                  backgroundColor: AdminTokens.brandSoft,
                  borderColor: AdminTokens.brandBorder,
                ),
              LucianStatusPill(
                label: 'Chu kỳ ${pollSec}s',
                icon: Icons.schedule_rounded,
                color: AdminTokens.inkSecondary,
                backgroundColor: AdminTokens.surfaceMuted,
                borderColor: AdminTokens.border,
              ),
              if (lastSyncStatus.isNotEmpty)
                LucianStatusPill(
                  label: lastSyncStatus,
                  icon: lastError.isNotEmpty
                      ? Icons.error_outline_rounded
                      : Icons.sync_rounded,
                  color: lastError.isNotEmpty
                      ? AdminTokens.dangerText
                      : AdminTokens.brandDark,
                  backgroundColor: lastError.isNotEmpty
                      ? AdminTokens.dangerSoft
                      : AdminTokens.brandSoft,
                  borderColor: lastError.isNotEmpty
                      ? AdminTokens.dangerBorder
                      : AdminTokens.brandBorder,
                ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: isTesting || modId == null
                      ? null
                      : () => _testConnection(mod),
                  icon: isTesting
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.wifi_tethering_rounded, size: 18),
                  label: Text(
                    isTesting ? 'Đang test...' : 'Test kết nối',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AdminTokens.info,
                    backgroundColor: AdminTokens.infoSoft,
                    side: const BorderSide(color: AdminTokens.infoBorder),
                    minimumSize: const Size(0, AdminTokens.touchMin),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    ),
                    textStyle: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: () => _openModuleFormSheet(existing: mod),
                  icon: const Icon(Icons.edit_rounded, size: 18),
                  label: const Text(
                    'Chỉnh sửa',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AdminTokens.brandDark,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    minimumSize: const Size(0, AdminTokens.touchMin),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    ),
                    textStyle: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp8),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: modId == null || _togglingModuleId == modId
                      ? null
                      : () => _toggleModuleActive(mod),
                  icon: _togglingModuleId == modId
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Icon(
                          isActive
                              ? Icons.pause_circle_outline_rounded
                              : Icons.play_circle_outline_rounded,
                          size: 18,
                        ),
                  label: Text(
                    _togglingModuleId == modId
                        ? 'Đang lưu...'
                        : (isActive ? 'Vô hiệu hóa' : 'Kích hoạt lại'),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor:
                        isActive ? AdminTokens.warning : AdminTokens.brandDark,
                    backgroundColor: isActive
                        ? AdminTokens.warningSoft
                        : AdminTokens.brandSoft,
                    side: BorderSide(
                      color: isActive
                          ? AdminTokens.warningBorder
                          : AdminTokens.brandBorder,
                    ),
                    minimumSize: const Size(0, AdminTokens.touchMin),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    ),
                    textStyle: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: modId == null || _deletingModuleId == modId
                      ? null
                      : () => _confirmAndDeleteModule(mod),
                  icon: _deletingModuleId == modId
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.delete_outline_rounded, size: 18),
                  label: Text(
                    _deletingModuleId == modId ? 'Đang gỡ...' : 'Gỡ Module',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AdminTokens.dangerText,
                    backgroundColor: AdminTokens.dangerSoft,
                    side: const BorderSide(color: AdminTokens.dangerBorder),
                    minimumSize: const Size(0, AdminTokens.touchMin),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    ),
                    textStyle: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

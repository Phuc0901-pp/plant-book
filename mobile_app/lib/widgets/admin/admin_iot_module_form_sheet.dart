import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';
import 'admin_iot_field_card.dart';
import 'admin_iot_form_step1_fields.dart';
import 'admin_iot_headers_editor.dart';
import 'admin_iot_inspect_card.dart';
import 'admin_iot_models.dart';
import 'admin_iot_sheet_chrome.dart';
import 'admin_iot_styles.dart';

class AdminIotModuleFormSheet extends StatefulWidget {
  final Map<String, dynamic>? existing;
  final List<({int id, String label, int? customerId})> farmOptions;
  final ApiService apiService;
  const AdminIotModuleFormSheet({super.key, this.existing, required this.farmOptions, required this.apiService});

  @override
  State<AdminIotModuleFormSheet> createState() => _AdminIotModuleFormSheetState();
}

class _AdminIotModuleFormSheetState extends State<AdminIotModuleFormSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameCtrl, _urlCtrl, _pollCtrl;
  final List<IotHeaderRow> _headerRows = [];
  late List<IotFieldConfig> _fieldConfigs;
  int? _selectedFarmId;
  String _httpMethod = 'GET';
  bool _isActive = true, _isSaving = false, _isInspecting = false, _showAllPreview = false, _headersExpanded = false, _headersEdited = false;
  String? _formError, _inspectError;
  Map<String, dynamic>? _inspectResult;

  int? get _existingId => widget.existing != null ? int.tryParse((widget.existing!['id'] ?? '').toString()) : null;
  bool get _isEdit => widget.existing != null;

  @override
  void initState() {
    super.initState();
    final e = widget.existing;
    _nameCtrl = TextEditingController(text: e != null ? (e['device_name'] ?? e['name'] ?? '').toString() : '');
    final rawUrl = e != null ? (e['telemetry_api_url']?.toString().trim().isNotEmpty == true ? e['telemetry_api_url'] : (e['api_page_url'] ?? e['api_url'] ?? '')) : '';
    _urlCtrl = TextEditingController(text: rawUrl.toString());
    _pollCtrl = TextEditingController(text: e != null ? (e['poll_interval_sec'] ?? 300).toString() : '300');
    final initFarmId = e != null ? int.tryParse((e['farm_id'] ?? '').toString()) : (widget.farmOptions.isNotEmpty ? widget.farmOptions.first.id : null);
    _selectedFarmId = widget.farmOptions.any((f) => f.id == initFarmId) ? initFarmId : null;
    _httpMethod = e != null && (e['http_method'] ?? 'GET').toString().toUpperCase() == 'POST' ? 'POST' : 'GET';
    _isActive = e != null ? e['is_active'] != false : true;
    final rawMasked = e?['headers_masked'];
    if (rawMasked is List) {
      for (final h in rawMasked.whereType<Map>()) {
        final k = (h['key'] ?? '').toString().trim();
        if (k.isNotEmpty) _headerRows.add(IotHeaderRow(key: k, valueMasked: (h['value_masked'] ?? '').toString(), keepExisting: true));
      }
      _headersExpanded = _headerRows.isNotEmpty;
    }
    _fieldConfigs = parseSavedIotChartConfig(e?['chart_config']);
  }

  @override
  void dispose() { _nameCtrl.dispose(); _urlCtrl.dispose(); _pollCtrl.dispose(); super.dispose(); }

  List<Map<String, dynamic>> _collectHeaders() => _headerRows.map((h) => h.toPayload()).whereType<Map<String, dynamic>>().toList();

  Future<void> _inspectApi() async {
    final url = _urlCtrl.text.trim(), lower = url.toLowerCase();
    if (url.isEmpty || (!lower.startsWith('http://') && !lower.startsWith('https://'))) {
      setState(() => _inspectError = 'Vui lòng nhập API Endpoint URL hợp lệ (http:// hoặc https://) trước khi đọc dữ liệu.');
      return;
    }
    setState(() { _isInspecting = true; _inspectError = null; });
    final matchedFarm = widget.farmOptions.where((f) => f.id == _selectedFarmId).firstOrNull;
    final res = await widget.apiService.inspectIotModuleConnection({
      'http_method': _httpMethod, 'api_page_url': url, 'telemetry_api_url': url,
      if (_selectedFarmId != null) 'farm_id': _selectedFarmId,
      if (matchedFarm?.customerId != null) 'customer_id': matchedFarm!.customerId,
      if (_existingId != null) 'module_id': _existingId,
      if (_headersEdited || _headerRows.isNotEmpty) 'headers': _collectHeaders(),
      if (_nameCtrl.text.trim().isNotEmpty) 'device_name': _nameCtrl.text.trim(),
    });
    if (!mounted) return;
    final ok = res['success'] == true || res['ok'] == true;
    setState(() {
      _isInspecting = false; _inspectResult = res; _showAllPreview = false;
      if (ok) { _fieldConfigs = mergeDetectedIotFields(existing: _fieldConfigs, inspectResponse: res); _inspectError = null; }
      else { _inspectError = (res['message'] ?? 'Không đọc được dữ liệu từ API.').toString(); }
    });
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() { _isSaving = true; _formError = null; });
    final url = _urlCtrl.text.trim();
    final matchedFarm = widget.farmOptions.where((f) => f.id == _selectedFarmId).firstOrNull;
    final res = await widget.apiService.saveIotModule({
      'device_name': _nameCtrl.text.trim(), 'farm_id': _selectedFarmId,
      if (matchedFarm?.customerId != null) 'customer_id': matchedFarm!.customerId,
      'http_method': _httpMethod, 'api_page_url': url, 'telemetry_api_url': url,
      'poll_interval_sec': int.tryParse(_pollCtrl.text.trim()) ?? 300, 'is_active': _isActive,
      'chart_config': buildIotChartConfigPayload(_fieldConfigs),
      if (_headersEdited || _headerRows.isNotEmpty) 'headers': _collectHeaders(),
    }, id: _existingId);
    if (!mounted) return;
    if (res['success'] == true) { Navigator.pop(context, 'saved'); }
    else { setState(() { _isSaving = false; _formError = (res['message'] ?? 'Không thể lưu cấu hình module.').toString(); }); }
  }

  Future<void> _delete() async {
    final modName = _nameCtrl.text.trim();
    final okConfirm = await showLucianDeleteConfirmDialog(
      context: context, title: 'Gỡ Module IoT này?',
      message: 'Thiết bị "${modName.isEmpty ? '#$_existingId' : modName}" sẽ bị ngắt kết nối và xóa cấu hình khỏi trang trại.',
      confirmLabel: 'Gỡ Module', cancelLabel: 'Hủy',
    );
    if (!okConfirm || !mounted || _existingId == null) return;
    setState(() { _isSaving = true; _formError = null; });
    final res = await widget.apiService.deleteIotModule(_existingId!);
    if (!mounted) return;
    if (res['success'] == true) { Navigator.pop(context, 'deleted'); }
    else { setState(() { _isSaving = false; _formError = (res['message'] ?? 'Không thể gỡ Module IoT.').toString(); }); }
  }

  @override
  Widget build(BuildContext context) {
    final rawPreview = _inspectResult?['preview_readings'];
    final totalRaw = rawPreview is List ? rawPreview.length : 0;
    final displayPreview = computeIotPreviewReadings(_inspectResult, _showAllPreview);
    final visibleCount = _showAllPreview ? displayPreview.length : (displayPreview.length > 10 ? 10 : displayPreview.length);
    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.92),
      child: Padding(
        padding: EdgeInsets.fromLTRB(AdminTokens.sp16, AdminTokens.sp12, AdminTokens.sp16, AdminTokens.sp16 + MediaQuery.of(context).viewInsets.bottom),
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: AdminTokens.borderStrong, borderRadius: BorderRadius.circular(2)))),
              const SizedBox(height: AdminTokens.sp12),
              AdminIotSheetHeader(isEdit: _isEdit, busy: _isSaving || _isInspecting, onClose: () => Navigator.pop(context)),
              const SizedBox(height: AdminTokens.sp16),
              const IotStepHeader(step: '1', title: 'Kết nối REST API & Headers', subtitle: 'Nhập endpoint thiết bị và lấy mẫu dữ liệu'),
              const SizedBox(height: AdminTokens.sp12),
              AdminIotFormStep1Fields(nameController: _nameCtrl, urlController: _urlCtrl, pollController: _pollCtrl, farmOptions: widget.farmOptions, selectedFarmId: _selectedFarmId, httpMethod: _httpMethod, isSaving: _isSaving, onFarmChanged: (v) => setState(() => _selectedFarmId = v), onMethodChanged: (m) => setState(() => _httpMethod = m)),
              const SizedBox(height: AdminTokens.sp12),
              AdminIotHeadersEditor(headerRows: _headerRows, expanded: _headersExpanded, disabled: _isSaving, onAddHeader: () => setState(() { _headersExpanded = true; _headersEdited = true; _headerRows.add(IotHeaderRow()); }), onRemoveHeader: (idx) => setState(() { _headerRows.removeAt(idx); _headersEdited = true; }), onMutated: () => setState(() => _headersEdited = true)),
              const SizedBox(height: AdminTokens.sp12),
              AdminIotInspectButton(busy: _isSaving || _isInspecting, isInspecting: _isInspecting, onInspect: _inspectApi),
              if (_inspectError != null) ...[const SizedBox(height: AdminTokens.sp8), _errBox(_inspectError!)],
              if (_inspectResult != null) ...[const SizedBox(height: AdminTokens.sp16), const IotStepHeader(step: '2', title: 'Dữ liệu API trả về', subtitle: 'Mẫu dữ liệu thực tế chuẩn ISO-19156 từ API'), const SizedBox(height: AdminTokens.sp8), AdminIotInspectPreviewCard(inspectResult: _inspectResult!, previewReadings: displayPreview, totalRawCount: totalRaw, visibleCount: visibleCount, showAll: _showAllPreview, onToggleShowAll: () => setState(() => _showAllPreview = !_showAllPreview))],
              const SizedBox(height: AdminTokens.sp16),
              IotStepHeader(step: _inspectResult != null ? '3' : '2', title: 'Cấu hình Khối · Bảng · Đồ thị', subtitle: 'Chọn dữ liệu hiển thị lên Khối KPI, Bảng và Biểu đồ'),
              const SizedBox(height: AdminTokens.sp8),
              AdminIotFieldConfigSection(fieldConfigs: _fieldConfigs, onChanged: () => setState(() {})),
              const SizedBox(height: AdminTokens.sp12),
              AdminIotActiveSwitch(isActive: _isActive, disabled: _isSaving, onChanged: (v) => setState(() => _isActive = v)),
              if (_formError != null) ...[const SizedBox(height: AdminTokens.sp12), _errBox(_formError!)],
              const SizedBox(height: AdminTokens.sp16),
              AdminIotSheetActions(isEdit: _isEdit, showDelete: _isEdit && _existingId != null, isSaving: _isSaving, isInspecting: _isInspecting, onSave: _save, onDelete: _delete),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _errBox(String msg) => Container(padding: const EdgeInsets.all(AdminTokens.sp12), decoration: BoxDecoration(color: AdminTokens.dangerSoft, borderRadius: BorderRadius.circular(AdminTokens.rSm), border: Border.all(color: AdminTokens.dangerBorder)), child: Text(msg, style: const TextStyle(color: AdminTokens.dangerText, fontSize: 12.5, fontWeight: FontWeight.w600)));
}

import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../utils/theme.dart';

class AlertRuleFormSheet extends StatefulWidget {
  final List<Map<String, dynamic>> farms;
  final List<Map<String, dynamic>> fallbackMetrics;

  const AlertRuleFormSheet({super.key, required this.farms, required this.fallbackMetrics});

  @override
  State<AlertRuleFormSheet> createState() => _AlertRuleFormSheetState();
}

class _AlertRuleFormSheetState extends State<AlertRuleFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _thresholdCtrl = TextEditingController(text: '50');
  final _recCtrl = TextEditingController();

  int? _farmId;
  String? _deviceId;
  String _metricKey = 'soil_moisture_10cm';
  String _operator = '<';
  String _alertLevel = 'warning';
  String _channel = 'push_inapp';
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.farms.isNotEmpty) {
      _farmId = int.tryParse(widget.farms.first['id']?.toString() ?? '');
      _syncDeviceAndMetric(resetTitle: true);
    } else if (widget.fallbackMetrics.isNotEmpty) {
      _metricKey = widget.fallbackMetrics.first['metric_key']?.toString() ?? _metricKey;
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _thresholdCtrl.dispose();
    _recCtrl.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> _toMapList(dynamic raw) =>
      raw is List ? raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];

  List<Map<String, dynamic>> get _farmDevices {
    final farm = widget.farms.firstWhere((f) => int.tryParse(f['id']?.toString() ?? '') == _farmId, orElse: () => {});
    return _toMapList(farm['devices']);
  }

  List<Map<String, dynamic>> get _deviceMetrics {
    final dev = _farmDevices.firstWhere((d) => d['id']?.toString() == _deviceId, orElse: () => {});
    final list = _toMapList(dev['metrics']);
    return list.isNotEmpty ? list : widget.fallbackMetrics;
  }

  void _syncDeviceAndMetric({bool resetTitle = false}) {
    final devs = _farmDevices;
    _deviceId = devs.isNotEmpty ? devs.first['id']?.toString() : null;
    final metrics = _deviceMetrics;
    if (metrics.isNotEmpty) {
      _metricKey = metrics.first['metric_key']?.toString() ?? 'soil_moisture_10cm';
      if (resetTitle && _titleCtrl.text.isEmpty) _titleCtrl.text = 'Cảnh báo ${metrics.first['name'] ?? _metricKey}';
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() { _saving = true; _error = null; });
    final metric = _deviceMetrics.firstWhere((m) => m['metric_key']?.toString() == _metricKey, orElse: () => {'metric_key': _metricKey, 'unit': '%'});
    final val = double.parse(_thresholdCtrl.text.trim());
    final res = await ApiService().saveAlertRule({
      'farm_id': _farmId,
      'title': _titleCtrl.text.trim(),
      'category_type': _alertLevel,
      'alert_level': _alertLevel,
      'metric_key': _metricKey,
      'operator': _operator,
      'threshold_value': val,
      'action_type': 'Canh tác',
      'action_recommendation': _recCtrl.text.trim(),
      'frequency': _channel == 'push_email' ? 'once_per_day' : 'hourly',
      'notify_time_type': 'instant',
      'conditions_json': [
        {'device_source': _deviceId ?? 'ssot', 'metric_key': _metricKey, 'operator': _operator, 'threshold_value': val, 'unit': metric['unit'] ?? '%'}
      ],
    });
    if (!mounted) return;
    if (res['success'] == true) {
      Navigator.pop(context, true);
    } else {
      setState(() { _saving = false; _error = res['message']?.toString() ?? 'Không thể lưu quy tắc.'; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final devs = _farmDevices;
    final metrics = _deviceMetrics;
    final selectedMetric = metrics.any((m) => m['metric_key'] == _metricKey) ? _metricKey : (metrics.isNotEmpty ? metrics.first['metric_key']?.toString() : null);
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.of(context).viewInsets.bottom + 16),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Tạo Quy tắc Ngưỡng Cảnh báo IoT', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
              const SizedBox(height: 12),
              if (widget.farms.isNotEmpty) ...[
                DropdownButtonFormField<int?>(
                  key: const Key('rule_farm_dropdown'),
                  value: _farmId,
                  decoration: const InputDecoration(labelText: 'Trang trại sở hữu'),
                  items: widget.farms.map((f) {
                    final id = int.tryParse(f['id']?.toString() ?? '');
                    return DropdownMenuItem<int?>(value: id, child: Text(f['name']?.toString() ?? 'Vườn #$id'));
                  }).toList(),
                  onChanged: (v) => setState(() { _farmId = v; _syncDeviceAndMetric(); }),
                ),
                const SizedBox(height: 10),
              ],
              if (devs.isNotEmpty) ...[
                DropdownButtonFormField<String?>(
                  key: const Key('rule_device_dropdown'),
                  value: _deviceId,
                  decoration: const InputDecoration(labelText: 'Cảm biến IoT gắn với vườn'),
                  items: devs.map((d) => DropdownMenuItem<String?>(value: d['id']?.toString(), child: Text('${d['name']} (${d['status'] ?? 'ONLINE'})', overflow: TextOverflow.ellipsis))).toList(),
                  onChanged: (v) => setState(() { _deviceId = v; final m = _deviceMetrics; if (m.isNotEmpty) _metricKey = m.first['metric_key']?.toString() ?? _metricKey; }),
                ),
                const SizedBox(height: 10),
              ],
              DropdownButtonFormField<String>(
                key: const Key('rule_metric_dropdown'),
                value: selectedMetric,
                decoration: const InputDecoration(labelText: 'Chỉ số đo (Metric)'),
                items: metrics.map((m) => DropdownMenuItem<String>(value: m['metric_key']?.toString(), child: Text('${m['name']} (${m['unit'] ?? ''})', overflow: TextOverflow.ellipsis))).toList(),
                onChanged: (v) => setState(() => _metricKey = v ?? _metricKey),
              ),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(flex: 2, child: DropdownButtonFormField<String>(value: _operator, decoration: const InputDecoration(labelText: 'Toán tử'), items: const ['<', '<=', '>', '>=', '=', '!='].map((op) => DropdownMenuItem(value: op, child: Text(op))).toList(), onChanged: (v) => setState(() => _operator = v ?? '<'))),
                const SizedBox(width: 10),
                Expanded(flex: 3, child: TextFormField(key: const Key('rule_threshold_input'), controller: _thresholdCtrl, keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true), decoration: const InputDecoration(labelText: 'Ngưỡng kích hoạt *'), validator: (v) => double.tryParse((v ?? '').trim()) == null ? 'Nhập số hợp lệ' : null)),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: DropdownButtonFormField<String>(value: _alertLevel, decoration: const InputDecoration(labelText: 'Mức độ'), items: const [DropdownMenuItem(value: 'danger', child: Text('Nguy cấp')), DropdownMenuItem(value: 'warning', child: Text('Cảnh báo')), DropdownMenuItem(value: 'info', child: Text('Thông tin'))], onChanged: (v) => setState(() => _alertLevel = v ?? 'warning'))),
                const SizedBox(width: 10),
                Expanded(child: DropdownButtonFormField<String>(value: _channel, decoration: const InputDecoration(labelText: 'Kênh thông báo'), items: const [DropdownMenuItem(value: 'push_inapp', child: Text('Push + In-App')), DropdownMenuItem(value: 'push_email', child: Text('Push + Email'))], onChanged: (v) => setState(() => _channel = v ?? 'push_inapp'))),
              ]),
              const SizedBox(height: 10),
              TextFormField(key: const Key('rule_title_input'), controller: _titleCtrl, decoration: const InputDecoration(labelText: 'Tên quy tắc *'), validator: (v) => (v == null || v.trim().isEmpty) ? 'Nhập tên quy tắc' : null),
              const SizedBox(height: 10),
              TextFormField(key: const Key('rule_rec_input'), controller: _recCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Khuyến nghị xử lý *', hintText: 'Ví dụ: Bật tưới nhỏ giọt 15 phút...'), validator: (v) => (v == null || v.trim().isEmpty) ? 'Nhập khuyến nghị xử lý' : null),
              if (_error != null) ...[const SizedBox(height: 8), Text(_error!, style: const TextStyle(color: AppTheme.red, fontSize: 12))],
              const SizedBox(height: 14),
              ElevatedButton(key: const Key('save_alert_rule_btn'), onPressed: _saving ? null : _submit, style: ElevatedButton.styleFrom(backgroundColor: AppTheme.green), child: _saving ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2)) : const Text('Lưu quy tắc ngưỡng')),
            ],
          ),
        ),
      ),
    );
  }
}

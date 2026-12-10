import 'package:flutter/material.dart';
import '../components/loading_indicator.dart';
import '../core/security/rbac_policy.dart';
import '../core/state/app_state_and_concepts.dart';
import '../services/api_service.dart';
import '../utils/theme.dart';
import '../widgets/alert_rule_form_sheet.dart';

class AlertRulesPage extends StatefulWidget {
  final Map<String, dynamic>? initialUserProfile;
  const AlertRulesPage({super.key, this.initialUserProfile});

  @override
  State<AlertRulesPage> createState() => _AlertRulesPageState();
}

class _AlertRulesPageState extends State<AlertRulesPage> {
  final ApiService _api = ApiService();
  bool _loading = true;
  bool _isSubUser = false;
  List<Map<String, dynamic>> _rules = [];
  List<Map<String, dynamic>> _farms = [];
  List<Map<String, dynamic>> _fallbackMetrics = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    final profile = widget.initialUserProfile ?? AppStateStore().currentUser ?? await _api.fetchUserInfo();
    final subUser = RbacPolicy.isSubAccountUser(profile);
    final rulesRes = await _api.getAlertRules();
    final sourcesRes = subUser ? null : await _api.getAlertRuleSources();
    if (!mounted) return;
    setState(() {
      _isSubUser = subUser;
      _rules = (rulesRes['rules'] as List<Map<String, dynamic>>?) ?? [];
      _farms = (sourcesRes?['farms'] as List<Map<String, dynamic>>?) ?? [];
      _fallbackMetrics = (sourcesRes?['fallback_metrics'] as List<Map<String, dynamic>>?) ?? [];
      _loading = false;
    });
  }

  void _snack(String msg, Color bg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg), backgroundColor: bg));
  }

  Future<void> _openCreateSheet() async {
    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (_) => AlertRuleFormSheet(farms: _farms, fallbackMetrics: _fallbackMetrics),
    );
    if (created == true) {
      _loadData();
      _snack('Đã tạo quy tắc ngưỡng mới!', AppTheme.green);
    }
  }

  Future<void> _toggleRule(Map<String, dynamic> rule, bool nextVal) async {
    final id = int.tryParse(rule['id']?.toString() ?? '');
    if (id == null) return;
    final res = await _api.saveAlertRule({'is_enabled': nextVal}, id: id);
    if (res['success'] == true) {
      _loadData();
    } else {
      _snack(res['message']?.toString() ?? 'Lỗi cập nhật.', AppTheme.red);
    }
  }

  Future<void> _deleteRule(int id) async {
    final res = await _api.deleteAlertRule(id);
    _snack(res['message']?.toString() ?? '', res['success'] == true ? AppTheme.green : AppTheme.red);
    if (res['success'] == true) _loadData();
  }

  String _farmName(dynamic farmId) {
    final fid = int.tryParse(farmId?.toString() ?? '');
    if (fid == null) return 'Tất cả trang trại';
    final match = _farms.firstWhere((f) => int.tryParse(f['id']?.toString() ?? '') == fid, orElse: () => {});
    return match['name']?.toString() ?? 'Vườn #$fid';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Quy tắc Ngưỡng Cảnh báo IoT')),
      floatingActionButton: (!_loading && !_isSubUser)
          ? FloatingActionButton.extended(
              key: const Key('create_alert_rule_btn'),
              onPressed: _openCreateSheet,
              backgroundColor: AppTheme.green,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_alert_rounded),
              label: const Text('Tạo quy tắc ngưỡng'),
            )
          : null,
      body: _loading
          ? const LoadingIndicator(message: 'Đang tải quy tắc & cảm biến IoT...')
          : RefreshIndicator(
              onRefresh: _loadData,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
                children: [
                  if (_isSubUser) _buildRbacBanner() else if (_farms.isNotEmpty) _buildFarmChips(),
                  if (_rules.isEmpty)
                    const Padding(padding: EdgeInsets.all(32), child: Center(child: Text('Chưa có quy tắc cảnh báo nào.', style: TextStyle(color: AppTheme.textMuted))))
                  else
                    ..._rules.map(_buildRuleCard),
                ],
              ),
            ),
    );
  }

  Widget _buildRbacBanner() => Container(
        key: const Key('sub_user_rbac_banner'),
        padding: const EdgeInsets.all(14),
        margin: const EdgeInsets.only(bottom: 14),
        decoration: BoxDecoration(color: AppTheme.amberLight, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppTheme.amber.withOpacity(0.45))),
        child: const Row(children: [Icon(Icons.lock_outline_rounded, color: AppTheme.amber), SizedBox(width: 10), Expanded(child: Text('Tài khoản phụ (Sub-User): Chỉ Chủ vườn (Owner) mới có quyền tạo, chỉnh sửa hoặc xóa quy tắc ngưỡng cảnh báo IoT.', style: TextStyle(fontSize: 12.5, color: AppTheme.textMain)))]),
      );

  Widget _buildFarmChips() => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Wrap(spacing: 8, runSpacing: 6, children: _farms.map((f) {
          final devs = (f['devices'] is List) ? (f['devices'] as List).length : 0;
          return Chip(avatar: const Icon(Icons.sensors_rounded, size: 16, color: AppTheme.greenDark), label: Text('${f['name']} ($devs IoT)', style: const TextStyle(fontSize: 11.5)), backgroundColor: AppTheme.greenSurface);
        }).toList()),
      );

  Widget _buildRuleCard(Map<String, dynamic> r) {
    final id = int.tryParse(r['id']?.toString() ?? '');
    final enabled = r['is_enabled'] != false;
    final level = (r['alert_level'] ?? r['category_type'] ?? 'warning').toString();
    final levelColor = level == 'danger' ? AppTheme.red : (level == 'info' ? AppTheme.blue : AppTheme.amber);
    return Card(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 10),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: AppTheme.grayBorder)),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              Container(width: 8, height: 8, decoration: BoxDecoration(color: levelColor, shape: BoxShape.circle)),
              const SizedBox(width: 8),
              Expanded(child: Text(r['title']?.toString() ?? 'Quy tắc cảnh báo', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.textMain))),
              if (!_isSubUser) Switch(value: enabled, activeColor: AppTheme.green, onChanged: (v) => _toggleRule(r, v)),
            ]),
            const SizedBox(height: 4),
            Text('${_farmName(r['farm_id'])} · ${r['metric_name'] ?? r['metric_key']} ${r['operator']} ${r['threshold_value']}${r['unit'] ?? ''}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppTheme.greenDark)),
            const SizedBox(height: 4),
            Text(r['action_recommendation']?.toString() ?? '', style: const TextStyle(fontSize: 12, color: AppTheme.textMuted)),
            if (!_isSubUser && id != null)
              Align(alignment: Alignment.centerRight, child: TextButton.icon(onPressed: () => _deleteRule(id), icon: const Icon(Icons.delete_outline_rounded, size: 17, color: AppTheme.red), label: const Text('Xóa', style: TextStyle(color: AppTheme.red, fontSize: 12)))),
          ],
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/farm.dart';
import '../../services/api_service.dart';
import '../../widgets/admin/admin_device_filters.dart';
import '../../widgets/admin/admin_iot_module_card.dart';
import '../../widgets/admin/admin_iot_module_form_sheet.dart';
import 'admin_device_list_page.dart';

export '../../widgets/admin/admin_iot_models.dart';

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
    if (_selectedTabIndex == 1) return _modules.where((m) => m['is_active'] != false).toList();
    if (_selectedTabIndex == 2) return _modules.where((m) => m['is_active'] == false).toList();
    return _modules;
  }

  List<({int id, String label, int? customerId})> get _farmOptions {
    final map = <int, ({int id, String label, int? customerId})>{};
    for (final c in _customers) {
      final custId = int.tryParse((c['id'] ?? '').toString());
      final custName = (c['full_name']?.toString().trim().isNotEmpty == true ? c['full_name'] : (c['email'] ?? '')).toString().trim();
      final rawFarms = c['farms'];
      if (rawFarms is List) {
        for (final f in rawFarms.whereType<Map>()) {
          final fid = int.tryParse((f['id'] ?? '').toString());
          if (fid == null) continue;
          final fname = (f['name'] ?? 'Trang trại #$fid').toString();
          map[fid] = (id: fid, label: custName.isNotEmpty ? '$fname ($custName)' : fname, customerId: custId);
        }
      }
    }
    for (final farm in _farms) {
      map.putIfAbsent(farm.id, () {
        final owner = (farm.ownerName ?? '').trim();
        return (id: farm.id, label: owner.isNotEmpty ? '${farm.name} ($owner)' : farm.name, customerId: farm.userId);
      });
    }
    return map.values.toList()..sort((a, b) => a.label.toLowerCase().compareTo(b.label.toLowerCase()));
  }

  int _resolveUidCount(Map<String, dynamic> mod) {
    final bindings = mod['uid_bindings'] ?? mod['bound_uids'];
    if (bindings is List) return bindings.length;
    return int.tryParse((mod['uid_count'] ?? mod['bindings_count'] ?? '0').toString()) ?? 0;
  }

  String _resolveModuleName(Map<String, dynamic> mod) {
    final raw = (mod['device_name'] ?? mod['name'] ?? '').toString().trim();
    return raw.isNotEmpty ? raw : 'Module IoT #${mod['id'] ?? '—'}';
  }

  String _resolveApiUrl(Map<String, dynamic> mod) {
    final t = (mod['telemetry_api_url'] ?? '').toString().trim();
    if (t.isNotEmpty) return t;
    final p = (mod['api_page_url'] ?? '').toString().trim();
    if (p.isNotEmpty) return p;
    final l = (mod['api_url'] ?? '').toString().trim();
    return l.isNotEmpty ? l : '—';
  }

  String _resolveFarmAndCustomer(Map<String, dynamic> mod) {
    final f = (mod['farm_name'] ?? '').toString().trim();
    final c = (mod['customer_name'] ?? mod['owner_name'] ?? '').toString().trim();
    if (f.isNotEmpty && c.isNotEmpty) return '$f · $c';
    if (f.isNotEmpty) return f;
    if (c.isNotEmpty) return c;
    final fid = int.tryParse((mod['farm_id'] ?? '').toString());
    return fid != null ? 'Trang trại #$fid' : 'Chưa gắn trang trại';
  }

  void _snack(String msg, bool ok) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      content: Text(msg, maxLines: 3, overflow: TextOverflow.ellipsis),
      backgroundColor: ok ? AdminTokens.brandDark : AdminTokens.dangerText,
      behavior: SnackBarBehavior.floating,
    ));
  }

  Future<void> _testConnection(Map<String, dynamic> mod) async {
    final id = int.tryParse((mod['id'] ?? '').toString());
    if (id == null) return;
    setState(() => _testingModuleId = id);
    final res = await _apiService.testIotModule(id);
    if (!mounted) return;
    setState(() => _testingModuleId = null);
    final ok = res['success'] == true || res['ok'] == true;
    final statusCode = res['status'] ?? res['http_status'];
    final latency = res['latency_ms'] ?? res['elapsed_ms'];
    final msg = (res['message'] ?? res['diagnostic_message'] ?? res['error'] ?? '').toString().trim();
    final parts = <String>[
      if (statusCode != null && statusCode.toString().isNotEmpty) 'HTTP $statusCode',
      if (latency != null && latency.toString().isNotEmpty) '${latency}ms',
      msg.isNotEmpty ? msg : (ok ? 'Kết nối thành công!' : 'Kiểm tra kết nối thất bại.'),
    ];
    _snack(parts.join(' · '), ok);
    _loadData();
  }

  Future<void> _toggleModuleActive(Map<String, dynamic> mod) async {
    final id = int.tryParse((mod['id'] ?? '').toString());
    if (id == null || _togglingModuleId != null) return;
    final active = mod['is_active'] != false;
    final name = _resolveModuleName(mod);
    setState(() => _togglingModuleId = id);
    final res = await _apiService.saveIotModule({'is_active': !active}, id: id);
    if (!mounted) return;
    setState(() => _togglingModuleId = null);
    final ok = res['success'] == true;
    _snack(ok ? (active ? 'Đã vô hiệu hóa "$name".' : 'Đã kích hoạt lại "$name".') : (res['message'] ?? 'Không thể cập nhật trạng thái module.').toString(), ok);
    if (ok) _loadData();
  }

  Future<void> _confirmAndDeleteModule(Map<String, dynamic> mod) async {
    final id = int.tryParse((mod['id'] ?? '').toString());
    if (id == null || _deletingModuleId != null) return;
    final confirmed = await showLucianDeleteConfirmDialog(
      context: context, title: 'Gỡ Module IoT này?',
      message: 'Thiết bị "${_resolveModuleName(mod)}" (${_resolveFarmAndCustomer(mod)}) sẽ bị ngắt kết nối và xóa cấu hình khỏi trang trại. Hành động này không thể hoàn tác.',
      confirmLabel: 'Gỡ Module', cancelLabel: 'Hủy',
    );
    if (!confirmed || !mounted) return;
    setState(() => _deletingModuleId = id);
    final res = await _apiService.deleteIotModule(id);
    if (!mounted) return;
    setState(() => _deletingModuleId = null);
    final ok = res['success'] == true;
    _snack((res['message'] ?? (ok ? 'Đã gỡ Module IoT khỏi trang trại.' : 'Không thể gỡ Module IoT.')).toString(), ok);
    if (ok) _loadData();
  }

  Future<void> _openModuleFormSheet({Map<String, dynamic>? existing}) async {
    final actionResult = await showModalBottomSheet<String>(
      context: context, isScrollControlled: true, backgroundColor: AdminTokens.surface,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(AdminTokens.rXl))),
      builder: (_) => AdminIotModuleFormSheet(existing: existing, farmOptions: _farmOptions, apiService: _apiService),
    );
    if (actionResult == 'saved' && mounted) {
      _snack(existing != null ? 'Đã cập nhật cấu hình Module IoT thành công!' : 'Đã gắn Module IoT mới thành công!', true);
      _loadData();
    } else if (actionResult == 'deleted' && mounted) {
      _snack('Đã gỡ Module IoT khỏi trang trại.', true);
      _loadData();
    }
  }

  @override
  Widget build(BuildContext context) {
    final activeCount = _modules.where((m) => m['is_active'] != false).length;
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
          onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const AdminDeviceListPage())),
        ),
      ],
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openModuleFormSheet(),
        backgroundColor: AdminTokens.brandDark, foregroundColor: Colors.white, elevation: 2,
        icon: const Icon(Icons.add_rounded),
        label: const Text('Gắn Module', style: TextStyle(fontWeight: FontWeight.w700)),
      ),
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải cấu hình Module IoT...')
          : _errorMessage != null
              ? LucianErrorState(message: _errorMessage!, onRetry: _loadData)
              : Column(
                  children: [
                    AdminDeviceFiltersHeader(
                      totalCount: _modules.length,
                      activeCount: activeCount,
                      selectedTabIndex: _selectedTabIndex,
                      onTabChanged: (idx) => setState(() => _selectedTabIndex = idx),
                    ),
                    const Divider(height: 1, thickness: 1, color: AdminTokens.border),
                    Expanded(
                      child: _modules.isEmpty
                          ? LucianEmptyState(
                              icon: Icons.hub_rounded, title: 'Chưa có Module IoT nào được gắn',
                              subtitle: 'Kết nối REST API thiết bị IoT với trang trại để tự động đồng bộ thông số và UID.',
                              actionLabel: 'Gắn Module IoT đầu tiên', actionIcon: Icons.add_rounded, onAction: () => _openModuleFormSheet(),
                            )
                          : filtered.isEmpty
                              ? LucianEmptyState(
                                  icon: Icons.filter_list_off_rounded, title: 'Không có Module phù hợp',
                                  subtitle: 'Không tìm thấy Module IoT ở trạng thái này.',
                                  actionLabel: 'Xem tất cả', actionIcon: Icons.clear_all_rounded,
                                  onAction: () => setState(() => _selectedTabIndex = 0),
                                )
                              : RefreshIndicator(
                                  color: AdminTokens.brand, onRefresh: _loadData,
                                  child: ListView.builder(
                                    padding: const EdgeInsets.fromLTRB(AdminTokens.sp16, AdminTokens.sp16, AdminTokens.sp16, 88),
                                    itemCount: filtered.length,
                                    itemBuilder: (_, idx) {
                                      final mod = filtered[idx];
                                      final modId = int.tryParse((mod['id'] ?? '').toString());
                                      return AdminIotModuleCard(
                                        key: ValueKey(mod['id']), mod: mod,
                                        name: _resolveModuleName(mod), farmCustomer: _resolveFarmAndCustomer(mod),
                                        apiUrl: _resolveApiUrl(mod), uidCount: _resolveUidCount(mod),
                                        isTesting: modId != null && _testingModuleId == modId,
                                        isToggling: modId != null && _togglingModuleId == modId,
                                        isDeleting: modId != null && _deletingModuleId == modId,
                                        onTest: modId == null ? null : () => _testConnection(mod),
                                        onEdit: () => _openModuleFormSheet(existing: mod),
                                        onToggleActive: modId == null || _togglingModuleId == modId ? null : () => _toggleModuleActive(mod),
                                        onDelete: modId == null || _deletingModuleId == modId ? null : () => _confirmAndDeleteModule(mod),
                                      );
                                    },
                                  ),
                                ),
                    ),
                  ],
                ),
    );
  }
}

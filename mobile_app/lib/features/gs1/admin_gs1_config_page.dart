import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'gs1_admin_service.dart';
import 'gs1_outbox_card.dart';
import 'gs1_uri_parser.dart';

export 'gs1_outbox_card.dart' show Gs1OutboxEntry;

class AdminGs1ConfigPage extends StatefulWidget {
  final List<Gs1OutboxEntry> initialEntries;
  final Future<void> Function(String gtin, String lotCode)? onSaveLot;
  final Future<void> Function(int outboxId)? onRetryOutbox;
  final bool showDrawer;
  final bool autoLoad;

  const AdminGs1ConfigPage({
    super.key,
    this.initialEntries = const [],
    this.onSaveLot,
    this.onRetryOutbox,
    this.showDrawer = false,
    this.autoLoad = false,
  });

  @override
  State<AdminGs1ConfigPage> createState() => _AdminGs1ConfigPageState();
}

class _AdminGs1ConfigPageState extends State<AdminGs1ConfigPage> {
  static const int _pageSize = 5;
  final _gtinCtrl = TextEditingController(text: '08939999000291');
  final _lotCtrl = TextEditingController(text: 'LOT202612A');
  final _searchCtrl = TextEditingController();
  late List<Gs1OutboxEntry> _entries = List<Gs1OutboxEntry>.from(widget.initialEntries);
  String? _gtinError;
  String? _loadError;
  int _page = 1;
  bool _saving = false;
  final Set<int> _retryingIds = <int>{};

  @override
  void initState() {
    super.initState();
    if (widget.autoLoad) _loadLiveOutbox();
  }

  Future<void> _loadLiveOutbox() async {
    try {
      final list = await Gs1AdminService.fetchOutbox();
      if (mounted) setState(() { _entries = list; _loadError = null; });
    } catch (e) {
      if (mounted) setState(() => _loadError = e.toString());
    }
  }

  @override
  void dispose() {
    _gtinCtrl.dispose();
    _lotCtrl.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  String _fold(String s) {
    const a = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
    const b = 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd';
    final l = s.toLowerCase();
    return List.generate(l.length, (i) {
      final k = a.indexOf(l[i]);
      return k >= 0 ? b[k] : l[i];
    }).join();
  }

  void _validateGtin(String value) {
    setState(() => _gtinError = isValidGs1Numeric(value) ? null : 'GTIN chưa đạt chuẩn Mod-10 (8/12/13/14 số)');
  }

  void _autoFixDigit() {
    final digits = _gtinCtrl.text.replaceAll(RegExp(r'\D'), '');
    if (digits.length < 7) return;
    final base = kGs1AllowedGtinLengths.contains(digits.length) ? digits.substring(0, digits.length - 1) : digits;
    final fixed = suggestCompleteGs1Code(base);
    if (fixed != null) setState(() { _gtinCtrl.text = fixed; _gtinError = null; });
  }

  @override
  Widget build(BuildContext context) {
    final q = _fold(_searchCtrl.text.trim());
    final filtered = _entries.where((e) => q.isEmpty || _fold('${e.gs1Path} ${e.status} ${e.txHash ?? ''}').contains(q)).toList();
    final totalPages = (filtered.length / _pageSize).ceil().clamp(1, 999);
    final safePage = _page.clamp(1, totalPages);
    final pageItems = filtered.skip((safePage - 1) * _pageSize).take(_pageSize).toList();
    final pending = _entries.where((e) => e.status == 'pending').length;
    final anchored = _entries.where((e) => e.status == 'anchored' || e.status == 'dry_run').length;
    final failed = _entries.where((e) => e.status == 'failed').length;

    return AdminScaffold(
      title: 'Cấu hình GS1 & Outbox',
      subtitle: 'Chuẩn Mod-10 & EPCIS 2.0',
      activeRoute: 'gs1_config',
      showDrawer: widget.showDrawer,
      onRefresh: widget.autoLoad ? _loadLiveOutbox : null,
      body: ListView(
        padding: const EdgeInsets.all(AdminTokens.sp16),
        children: [
          LayoutBuilder(
            builder: (context, c) {
              final w = (c.maxWidth - AdminTokens.sp12) / 2;
              return Wrap(spacing: AdminTokens.sp12, runSpacing: AdminTokens.sp12, children: [
                SizedBox(width: w, child: LucianMetricCard(label: 'Tổng sự kiện', value: _entries.length, icon: Icons.layers_rounded)),
                SizedBox(width: w, child: LucianMetricCard(label: 'Chờ đồng bộ', value: pending, icon: Icons.schedule_rounded, accentColor: AdminTokens.warning)),
                SizedBox(width: w, child: LucianMetricCard(label: 'Đã xác thực', value: anchored, icon: Icons.verified_rounded, accentColor: AdminTokens.info)),
                SizedBox(width: w, child: LucianMetricCard(label: 'Lỗi gửi', value: failed, icon: Icons.error_outline_rounded, accentColor: AdminTokens.danger)),
              ]);
            },
          ),
          const SizedBox(height: AdminTokens.sp16),
          Container(
            padding: const EdgeInsets.all(AdminTokens.sp16),
            decoration: AdminTokens.cardDecoration(),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Mã GTIN (8/12/13/14 chữ số)', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                const SizedBox(height: AdminTokens.sp8),
                TextField(key: const Key('gs1_gtin_field'), controller: _gtinCtrl, keyboardType: TextInputType.number, onChanged: _validateGtin, decoration: InputDecoration(border: const OutlineInputBorder(), errorText: _gtinError)),
                const SizedBox(height: AdminTokens.sp8),
                Row(children: [
                  Expanded(child: SizedBox(height: AdminTokens.touchMin, child: OutlinedButton(key: const Key('gs1_calc_digit_btn'), onPressed: _autoFixDigit, child: const Text('Tự tính số kiểm tra')))),
                  const SizedBox(width: AdminTokens.sp8),
                  Expanded(child: SizedBox(height: AdminTokens.touchMin, child: FilledButton(onPressed: (_saving || _gtinError != null) ? null : () async {
                    setState(() => _saving = true);
                    try {
                      if (widget.onSaveLot != null) { await widget.onSaveLot!(_gtinCtrl.text.trim(), _lotCtrl.text.trim()); }
                      else { await Gs1AdminService.saveLot(_gtinCtrl.text.trim(), _lotCtrl.text.trim()); await _loadLiveOutbox(); }
                    } finally { if (mounted) setState(() => _saving = false); }
                  }, child: const Text('Lưu LGTIN')))),
                ]),
              ],
            ),
          ),
          const SizedBox(height: AdminTokens.sp16),
          TextField(key: const Key('gs1_outbox_search_field'), controller: _searchCtrl, onChanged: (_) => setState(() => _page = 1), decoration: const InputDecoration(prefixIcon: Icon(Icons.search_rounded), hintText: 'Tìm kiếm không dấu trong Outbox...', border: OutlineInputBorder())),
          const SizedBox(height: AdminTokens.sp12),
          if (_loadError != null)
            Padding(padding: const EdgeInsets.only(bottom: AdminTokens.sp8), child: Text(_loadError!, style: const TextStyle(color: AdminTokens.dangerText, fontSize: 12))),
          for (final item in pageItems)
            Gs1OutboxCard(
              entry: item,
              retrying: _retryingIds.contains(item.id),
              onRetry: () async {
                setState(() => _retryingIds.add(item.id));
                try {
                  if (widget.onRetryOutbox != null) { await widget.onRetryOutbox!(item.id); }
                  else { await Gs1AdminService.retryOutbox(item.id); await _loadLiveOutbox(); }
                } finally { if (mounted) setState(() => _retryingIds.remove(item.id)); }
              },
            ),
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            Text('Trang $safePage / $totalPages'),
            Row(children: [
              SizedBox(height: AdminTokens.touchMin, child: TextButton(onPressed: safePage > 1 ? () => setState(() => _page--) : null, child: const Text('Trước'))),
              SizedBox(height: AdminTokens.touchMin, child: TextButton(key: const Key('gs1_next_page_btn'), onPressed: safePage < totalPages ? () => setState(() => _page++) : null, child: const Text('Sau'))),
            ]),
          ]),
        ],
      ),
    );
  }
}

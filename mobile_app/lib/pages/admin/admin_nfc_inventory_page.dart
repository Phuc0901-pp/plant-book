import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../components/smart_list_controls.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/farm.dart';
import '../../services/api_service.dart';
import '../../utils/smart_list_engine.dart';

class _FarmNfcRecord {
  final Farm farm;
  final List<Map<String, dynamic>> tags;
  final String? error;

  const _FarmNfcRecord({
    required this.farm,
    required this.tags,
    this.error,
  });

  String get ownerDisplay {
    final owner = farm.ownerName?.trim() ?? '';
    return owner.isNotEmpty ? owner : 'Chưa gắn chủ trại';
  }

  int get totalCount => tags.length;

  int get assignedCount => tags.where(isNfcTagAssigned).length;

  int get unassignedCount => totalCount - assignedCount;
}

bool isNfcTagAssigned(Map<String, dynamic> tag) {
  final status = (tag['status'] ?? '').toString().toLowerCase().trim();
  return status == 'assigned' || tag['plant_id'] != null;
}

class AdminNfcInventoryPage extends StatefulWidget {
  final List<Farm>? initialFarms;
  final Map<int, List<Map<String, dynamic>>>? initialTagsByFarm;

  const AdminNfcInventoryPage({
    super.key,
    this.initialFarms,
    this.initialTagsByFarm,
  });

  @override
  State<AdminNfcInventoryPage> createState() => _AdminNfcInventoryPageState();
}

class _AdminNfcInventoryPageState extends State<AdminNfcInventoryPage> {
  final ApiService _apiService = ApiService();
  final TextEditingController _searchController = TextEditingController();

  bool _isLoading = true;
  String? _loadError;
  int _viewMode = 0; // 0: Theo Trang trại, 1: Theo Khách hàng, 2: Tất cả thẻ
  String _statusFilter = 'all'; // all, assigned, unassigned
  String _searchQuery = '';
  bool _showEmptyFarms = false;

  List<_FarmNfcRecord> _records = [];
  final Set<int> _expandedFarmIds = <int>{};
  final Set<String> _expandedCustomerKeys = <String>{};
  final Set<int> _syncingFarmIds = <int>{};
  final Map<int, int> _farmTagPages = <int, int>{};
  int _flatTagPage = 1;

  @override
  void initState() {
    super.initState();
    if (widget.initialFarms != null && widget.initialTagsByFarm != null) {
      _applyLoadedData(widget.initialFarms!, widget.initialTagsByFarm!, const {});
      _isLoading = false;
    } else {
      _loadInventory();
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _applyLoadedData(
    List<Farm> farms,
    Map<int, List<Map<String, dynamic>>> tagsByFarm,
    Map<int, String?> errorsByFarm,
  ) {
    final List<_FarmNfcRecord> records = farms
        .map(
          (f) => _FarmNfcRecord(
            farm: f,
            tags: tagsByFarm[f.id] ?? const [],
            error: errorsByFarm[f.id],
          ),
        )
        .toList();

    records.sort((a, b) {
      final cmpCount = b.totalCount.compareTo(a.totalCount);
      if (cmpCount != 0) return cmpCount;
      return a.farm.name.toLowerCase().compareTo(b.farm.name.toLowerCase());
    });

    _records = records;
    if (_expandedFarmIds.isEmpty) {
      final firstWithTags = records.where((r) => r.totalCount > 0).take(1);
      for (final r in firstWithTags) {
        _expandedFarmIds.add(r.farm.id);
      }
    }
    if (_expandedCustomerKeys.isEmpty) {
      final firstCustomer =
          records.where((r) => r.totalCount > 0).map((r) => r.ownerDisplay).take(1);
      _expandedCustomerKeys.addAll(firstCustomer);
    }
  }

  Future<void> _loadInventory() async {
    if (!mounted) return;
    setState(() {
      _isLoading = true;
      _loadError = null;
    });

    try {
      final farms = await _apiService.fetchFarms();
      final Map<int, List<Map<String, dynamic>>> tagsByFarm = {};
      final Map<int, String?> errorsByFarm = {};

      final results = await Future.wait(
        farms.map((f) => _apiService.fetchFarmNfcInventory(f.id)),
      );

      for (int i = 0; i < farms.length; i++) {
        final f = farms[i];
        final res = results[i];
        final rawItems = res['items'];
        if (rawItems is List) {
          tagsByFarm[f.id] = rawItems
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
        } else {
          tagsByFarm[f.id] = const [];
        }
        if (res['success'] == false && res['error'] != null) {
          errorsByFarm[f.id] = res['error'].toString();
        }
      }

      if (!mounted) return;
      setState(() {
        _applyLoadedData(farms, tagsByFarm, errorsByFarm);
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _loadError = 'Không thể tải kho thẻ NFC các trang trại: $e';
      });
    }
  }

  Future<void> _syncSingleFarm(_FarmNfcRecord record) async {
    setState(() => _syncingFarmIds.add(record.farm.id));
    final res = await _apiService.syncFarmNfcInventory(record.farm.id);
    if (!mounted) return;
    setState(() => _syncingFarmIds.remove(record.farm.id));

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          (res['message'] ?? 'Đã đồng bộ kho thẻ NFC.').toString(),
        ),
        backgroundColor:
            res['success'] == true ? AdminTokens.brandDark : AdminTokens.danger,
      ),
    );
    if (res['success'] == true) {
      await _loadInventory();
    }
  }

  Future<void> _confirmUnassignTag(
    _FarmNfcRecord record,
    Map<String, dynamic> tag,
  ) async {
    final int? tagId = tag['id'] is int
        ? tag['id'] as int
        : int.tryParse(tag['id']?.toString() ?? '');
    if (tagId == null) return;

    final String uid = (tag['nfc_uid'] ?? tag['uid'] ?? '—').toString();
    final String treeCode = (tag['tree_code'] ?? '').toString();

    final confirmed = await showLucianDeleteConfirmDialog(
      context: context,
      title: 'Gỡ gán thẻ NFC khỏi cây?',
      message:
          'Thẻ $uid${treeCode.isNotEmpty ? ' (đang gắn cây #$treeCode)' : ''} sẽ được chuyển về trạng thái "Chưa gắn" trong kho của "${record.farm.name}".',
      confirmLabel: 'Gỡ thẻ',
    );
    if (!confirmed || !mounted) return;

    final res = await _apiService.unassignFarmNfcTag(record.farm.id, tagId);
    if (!mounted) return;

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          (res['message'] ?? 'Đã cập nhật trạng thái thẻ NFC.').toString(),
        ),
        backgroundColor:
            res['success'] == true ? AdminTokens.brandDark : AdminTokens.danger,
      ),
    );
    if (res['success'] == true) {
      await _loadInventory();
    }
  }

  void _openAddBatchSheet({Farm? initialFarm}) {
    if (_records.isEmpty) return;
    Farm selectedFarm = initialFarm ?? _records.first.farm;
    final uidsController = TextEditingController();
    bool submitting = false;
    String? formError;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AdminTokens.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(AdminTokens.rXl)),
      ),
      builder: (sheetCtx) {
        return StatefulBuilder(
          builder: (sheetCtx, setSheetState) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                AdminTokens.sp16,
                AdminTokens.sp16,
                AdminTokens.sp16,
                MediaQuery.of(sheetCtx).viewInsets.bottom + AdminTokens.sp20,
              ),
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
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          ),
                          alignment: Alignment.center,
                          child: const Icon(
                            Icons.nfc_rounded,
                            color: AdminTokens.brandDark,
                          ),
                        ),
                        const SizedBox(width: AdminTokens.sp12),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Nhập lô thẻ NFC vào kho trang trại',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                  color: AdminTokens.ink,
                                ),
                              ),
                              Text(
                                'Mỗi dòng hoặc phân tách bằng dấu phẩy 1 mã UID thẻ',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12,
                                  color: AdminTokens.inkMuted,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AdminTokens.sp16),
                    DropdownButtonFormField<int>(
                      initialValue: selectedFarm.id,
                      isExpanded: true,
                      decoration: InputDecoration(
                        labelText: 'Trang trại nhận thẻ *',
                        filled: true,
                        fillColor: AdminTokens.surfaceSubtle,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          borderSide: const BorderSide(color: AdminTokens.border),
                        ),
                      ),
                      items: _records
                          .map(
                            (r) => DropdownMenuItem<int>(
                              value: r.farm.id,
                              child: Text(
                                '${r.farm.name} (${r.ownerDisplay})',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: (val) {
                        if (val == null) return;
                        final match = _records
                            .where((r) => r.farm.id == val)
                            .firstOrNull;
                        if (match != null) {
                          setSheetState(() => selectedFarm = match.farm);
                        }
                      },
                    ),
                    const SizedBox(height: AdminTokens.sp12),
                    TextField(
                      controller: uidsController,
                      minLines: 4,
                      maxLines: 7,
                      decoration: InputDecoration(
                        labelText: 'Danh sách mã UID thẻ NFC *',
                        hintText: 'VD:\n04:A1:2B:3C:4D:5E:80\n04:F2:19:8A:11:22:33',
                        alignLabelWithHint: true,
                        filled: true,
                        fillColor: AdminTokens.surfaceSubtle,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          borderSide: const BorderSide(color: AdminTokens.border),
                        ),
                      ),
                    ),
                    if (formError != null) ...[
                      const SizedBox(height: AdminTokens.sp8),
                      Text(
                        formError!,
                        style: const TextStyle(
                          color: AdminTokens.dangerText,
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                    const SizedBox(height: AdminTokens.sp16),
                    ElevatedButton.icon(
                      onPressed: submitting
                          ? null
                          : () async {
                              final parsedUids = uidsController.text
                                  .split(RegExp(r'[\n,;]+'))
                                  .map((e) => e.trim())
                                  .where((e) => e.isNotEmpty)
                                  .toList();
                              if (parsedUids.isEmpty) {
                                setSheetState(() {
                                  formError =
                                      'Vui lòng nhập ít nhất 1 mã UID thẻ NFC hợp lệ.';
                                });
                                return;
                              }
                              setSheetState(() {
                                submitting = true;
                                formError = null;
                              });
                              final res = await _apiService.addFarmNfcBatch(
                                selectedFarm.id,
                                parsedUids,
                              );
                              if (!sheetCtx.mounted) return;
                              setSheetState(() => submitting = false);
                              if (res['success'] == true) {
                                Navigator.pop(sheetCtx);
                                if (!mounted) return;
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(
                                      (res['message'] ??
                                              'Đã thêm thẻ vào kho trang trại.')
                                          .toString(),
                                    ),
                                    backgroundColor: AdminTokens.brandDark,
                                  ),
                                );
                                await _loadInventory();
                              } else {
                                setSheetState(() {
                                  formError = (res['message'] ??
                                          res['error'] ??
                                          'Không thể nhập lô thẻ NFC.')
                                      .toString();
                                });
                              }
                            },
                      icon: submitting
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.add_card_rounded, size: 18),
                      label: Text(
                        submitting ? 'Đang lưu...' : 'Lưu lô thẻ vào kho',
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AdminTokens.brandDark,
                        foregroundColor: Colors.white,
                        minimumSize: const Size(double.infinity, AdminTokens.touchMin),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AdminTokens.rMd),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    ).whenComplete(uidsController.dispose);
  }

  List<Map<String, dynamic>> _filterTags(
    _FarmNfcRecord record,
    List<Map<String, dynamic>> tags,
  ) {
    return tags.where((tag) {
      final assigned = isNfcTagAssigned(tag);
      if (_statusFilter == 'assigned' && !assigned) return false;
      if (_statusFilter == 'unassigned' && assigned) return false;
      if (_searchQuery.trim().isEmpty) return true;

      return matchesSmartQuery([
        (tag['nfc_uid'] ?? tag['uid'])?.toString(),
        tag['tree_code']?.toString(),
        tag['plant_type']?.toString(),
        record.farm.name,
        record.ownerDisplay,
      ], _searchQuery);
    }).toList();
  }

  bool _matchesFarmSearch(_FarmNfcRecord record) {
    if (_searchQuery.trim().isEmpty) return true;
    if (matchesSmartQuery([record.farm.name, record.ownerDisplay], _searchQuery)) {
      return true;
    }
    return _filterTags(record, record.tags).isNotEmpty;
  }

  @override
  Widget build(BuildContext context) {
    final int totalTags = _records.fold(0, (s, r) => s + r.totalCount);
    final int assignedTags = _records.fold(0, (s, r) => s + r.assignedCount);
    final int unassignedTags = totalTags - assignedTags;
    final int activeFarmsCount =
        _records.where((r) => r.totalCount > 0).length;

    return AdminScaffold(
      title: 'Kho thẻ NFC Trang trại',
      subtitle: '$totalTags thẻ · $activeFarmsCount/${_records.length} trại có thẻ',
      activeRoute: 'nfc_inventory',
      showDrawer: true,
      onRefresh: _loadInventory,
      floatingActionButton: _isLoading
          ? null
          : FloatingActionButton.extended(
              onPressed: _records.isEmpty ? null : () => _openAddBatchSheet(),
              backgroundColor: AdminTokens.brandDark,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_card_rounded),
              label: const Text(
                'Nhập lô thẻ',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải kho thẻ NFC các trang trại...')
          : (_loadError != null && _records.isEmpty)
              ? LucianErrorState(
                  message: _loadError!,
                  onRetry: _loadInventory,
                )
              : RefreshIndicator(
                  color: AdminTokens.brand,
                  onRefresh: _loadInventory,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(
                      AdminTokens.sp16,
                      AdminTokens.sp16,
                      AdminTokens.sp16,
                      88,
                    ),
                    children: [
                      _buildKpiGrid(
                        totalTags: totalTags,
                        assignedTags: assignedTags,
                        unassignedTags: unassignedTags,
                        activeFarmsCount: activeFarmsCount,
                      ),
                      const SizedBox(height: AdminTokens.sp16),
                      _buildSearchAndFilters(),
                      const SizedBox(height: AdminTokens.sp12),
                      LucianSlidingTabs(
                        tabs: const [
                          'Trang trại',
                          'Khách hàng',
                          'Tất cả thẻ',
                        ],
                        selectedIndex: _viewMode,
                        onChanged: (idx) => setState(() => _viewMode = idx),
                      ),
                      const SizedBox(height: AdminTokens.sp16),
                      if (_viewMode == 0) _buildByFarmView(),
                      if (_viewMode == 1) _buildByCustomerView(),
                      if (_viewMode == 2) _buildFlatTagView(),
                    ],
                  ),
                ),
    );
  }

  Widget _buildKpiGrid({
    required int totalTags,
    required int assignedTags,
    required int unassignedTags,
    required int activeFarmsCount,
  }) {
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: LucianMetricCard(
                label: 'Tổng thẻ kho',
                value: totalTags,
                unit: 'thẻ',
                icon: Icons.nfc_rounded,
                accentColor: AdminTokens.brandDark,
                subtitle: 'Toàn hệ thống trang trại',
              ),
            ),
            const SizedBox(width: AdminTokens.sp12),
            Expanded(
              child: LucianMetricCard(
                label: 'Đã gắn cây',
                value: assignedTags,
                unit: 'thẻ',
                icon: Icons.link_rounded,
                accentColor: AdminTokens.info,
                subtitle: totalTags > 0
                    ? '${((assignedTags / totalTags) * 100).round()}% đang hoạt động'
                    : 'Chưa có thẻ gắn',
              ),
            ),
          ],
        ),
        const SizedBox(height: AdminTokens.sp12),
        Row(
          children: [
            Expanded(
              child: LucianMetricCard(
                label: 'Chưa gắn (kho)',
                value: unassignedTags,
                unit: 'thẻ',
                icon: Icons.inventory_2_outlined,
                accentColor: AdminTokens.warning,
                subtitle: 'Sẵn sàng gán cây mới',
              ),
            ),
            const SizedBox(width: AdminTokens.sp12),
            Expanded(
              child: LucianMetricCard(
                label: 'Trại có kho thẻ',
                value: activeFarmsCount,
                unit: 'trại',
                icon: Icons.agriculture_rounded,
                accentColor: const Color(0xFF7C3AED),
                subtitle: 'Trên tổng ${_records.length} trang trại',
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildSearchAndFilters() {
    final chips = [
      ('all', 'Tất cả'),
      ('assigned', 'Đã gắn cây'),
      ('unassigned', 'Chưa gắn'),
    ];

    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _searchController,
            onChanged: (val) => setState(() {
              _searchQuery = val;
              _flatTagPage = 1;
              _farmTagPages.clear();
            }),
            decoration: InputDecoration(
              hintText: 'Tìm theo UID thẻ, mã cây, trang trại hoặc khách hàng...',
              hintStyle: const TextStyle(fontSize: 13, color: AdminTokens.inkSubtle),
              prefixIcon: const Icon(Icons.search_rounded, color: AdminTokens.inkMuted),
              suffixIcon: _searchQuery.isNotEmpty
                  ? IconButton(
                      icon: const Icon(Icons.clear_rounded, size: 18),
                      onPressed: () {
                        _searchController.clear();
                        setState(() {
                          _searchQuery = '';
                          _flatTagPage = 1;
                          _farmTagPages.clear();
                        });
                      },
                    )
                  : null,
              filled: true,
              fillColor: AdminTokens.surfaceSubtle,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: AdminTokens.sp12,
                vertical: 10,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AdminTokens.rMd),
                borderSide: const BorderSide(color: AdminTokens.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AdminTokens.rMd),
                borderSide: const BorderSide(color: AdminTokens.border),
              ),
            ),
          ),
          const SizedBox(height: AdminTokens.sp12),
          Wrap(
            spacing: AdminTokens.sp8,
            runSpacing: AdminTokens.sp8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              for (final chip in chips)
                ChoiceChip(
                  label: Text(chip.$2),
                  selected: _statusFilter == chip.$1,
                  selectedColor: AdminTokens.brandSoft,
                  labelStyle: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: _statusFilter == chip.$1
                        ? AdminTokens.brandDark
                        : AdminTokens.inkMuted,
                  ),
                  side: BorderSide(
                    color: _statusFilter == chip.$1
                        ? AdminTokens.brandBorder
                        : AdminTokens.border,
                  ),
                  onSelected: (_) => setState(() {
                    _statusFilter = chip.$1;
                    _flatTagPage = 1;
                    _farmTagPages.clear();
                  }),
                ),
              if (_viewMode == 0)
                FilterChip(
                  label: const Text('Hiện trại 0 thẻ'),
                  selected: _showEmptyFarms,
                  selectedColor: AdminTokens.surfaceMuted,
                  labelStyle: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AdminTokens.inkSecondary,
                  ),
                  onSelected: (v) => setState(() => _showEmptyFarms = v),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildByFarmView() {
    final visibleRecords = _records.where((r) {
      if (!_matchesFarmSearch(r)) return false;
      final filteredTags = _filterTags(r, r.tags);
      if (_statusFilter != 'all' || _searchQuery.trim().isNotEmpty) {
        return filteredTags.isNotEmpty ||
            (_searchQuery.trim().isNotEmpty &&
                (r.farm.name.toLowerCase().contains(_searchQuery.trim().toLowerCase()) ||
                    r.ownerDisplay.toLowerCase().contains(_searchQuery.trim().toLowerCase())));
      }
      return _showEmptyFarms || r.totalCount > 0;
    }).toList();

    if (visibleRecords.isEmpty) {
      return LucianEmptyState(
        icon: Icons.nfc_rounded,
        title: 'Không tìm thấy kho thẻ phù hợp',
        subtitle:
            'Thử đổi bộ lọc trạng thái hoặc bật "Hiện trại 0 thẻ" để xem toàn bộ trang trại.',
        actionLabel: _showEmptyFarms ? 'Làm mới' : 'Hiện tất cả trang trại',
        actionIcon: Icons.refresh_rounded,
        onAction: () {
          if (!_showEmptyFarms) {
            setState(() => _showEmptyFarms = true);
          } else {
            _loadInventory();
          }
        },
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AdminSectionHeader(
          title: 'Kho thẻ theo trang trại',
          count: visibleRecords.length,
        ),
        const SizedBox(height: AdminTokens.sp8),
        for (int idx = 0; idx < visibleRecords.length; idx++)
          _buildFarmAccordion(visibleRecords[idx], idx),
      ],
    );
  }

  Widget _buildFarmAccordion(_FarmNfcRecord record, int index) {
    final farmId = record.farm.id;
    final expanded = _expandedFarmIds.contains(farmId);
    final filteredTags = _filterTags(record, record.tags);
    final isSyncing = _syncingFarmIds.contains(farmId);

    return LucianAccordionCard(
      badgeLabel: (index + 1).toString().padLeft(2, '0'),
      title: record.farm.name,
      subtitle:
          '${record.ownerDisplay} · ${record.assignedCount} gắn · ${record.unassignedCount} trống',
      leadingIcon: Icons.nfc_rounded,
      accentColor:
          record.totalCount > 0 ? AdminTokens.brandDark : AdminTokens.inkMuted,
      softBg: record.totalCount > 0
          ? AdminTokens.brandSoft
          : AdminTokens.surfaceMuted,
      expanded: expanded,
      onToggle: () {
        setState(() {
          if (expanded) {
            _expandedFarmIds.remove(farmId);
          } else {
            _expandedFarmIds.add(farmId);
          }
        });
      },
      trailingPill: LucianStatusPill(
        label: '${record.totalCount} thẻ',
        icon: Icons.tag_rounded,
        color: record.totalCount > 0 ? AdminTokens.brandDark : AdminTokens.inkMuted,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: AdminTokens.sp8,
            runSpacing: AdminTokens.sp8,
            alignment: WrapAlignment.spaceBetween,
            children: [
              OutlinedButton.icon(
                onPressed: isSyncing ? null : () => _syncSingleFarm(record),
                icon: isSyncing
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.sync_rounded, size: 16),
                label: Text(isSyncing ? 'Đang đồng bộ...' : 'Đồng bộ kho thẻ'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AdminTokens.info,
                  side: const BorderSide(color: AdminTokens.borderStrong),
                  minimumSize: const Size(0, 40),
                ),
              ),
              ElevatedButton.icon(
                onPressed: () => _openAddBatchSheet(initialFarm: record.farm),
                icon: const Icon(Icons.add_card_rounded, size: 16),
                label: const Text('Nhập lô thẻ'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AdminTokens.brandDark,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  minimumSize: const Size(0, 40),
                ),
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          if (record.error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: AdminTokens.sp8),
              child: Text(
                record.error!,
                style: const TextStyle(
                  color: AdminTokens.dangerText,
                  fontSize: 12,
                ),
              ),
            ),
          if (filteredTags.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: AdminTokens.sp12),
              child: Text(
                'Chưa có thẻ NFC nào khớp bộ lọc trong kho trang trại này.',
                style: TextStyle(color: AdminTokens.inkMuted, fontSize: 13),
              ),
            )
          else ...[
            () {
              final tagPage = queryAndPaginate<Map<String, dynamic>>(
                items: filteredTags,
                searchFields: (_) => const [],
                page: _farmTagPages[farmId] ?? 1,
                pageSize: kDefaultSmartPageSize,
              );
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final tag in tagPage.pageItems) _buildTagRow(record, tag),
                  SmartPaginationBar(
                    pageResult: tagPage,
                    onPageChanged: (p) =>
                        setState(() => _farmTagPages[farmId] = p),
                  ),
                ],
              );
            }(),
          ],
        ],
      ),
    );
  }

  Widget _buildByCustomerView() {
    final Map<String, List<_FarmNfcRecord>> grouped = {};
    for (final r in _records) {
      if (!_matchesFarmSearch(r)) continue;
      if (!_showEmptyFarms &&
          _searchQuery.trim().isEmpty &&
          _statusFilter == 'all' &&
          r.totalCount == 0) {
        continue;
      }
      if (_statusFilter != 'all' && _filterTags(r, r.tags).isEmpty) continue;
      grouped.putIfAbsent(r.ownerDisplay, () => []).add(r);
    }

    final customers = grouped.entries.toList()
      ..sort((a, b) {
        final totalA = a.value.fold<int>(0, (s, r) => s + r.totalCount);
        final totalB = b.value.fold<int>(0, (s, r) => s + r.totalCount);
        return totalB.compareTo(totalA);
      });

    if (customers.isEmpty) {
      return const LucianEmptyState(
        icon: Icons.people_outline_rounded,
        title: 'Chưa có khách hàng khớp bộ lọc',
        subtitle: 'Hãy thử bỏ từ khóa tìm kiếm hoặc chọn "Tất cả".',
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AdminSectionHeader(
          title: 'Kho thẻ theo khách hàng',
          count: customers.length,
        ),
        const SizedBox(height: AdminTokens.sp8),
        for (int i = 0; i < customers.length; i++)
          () {
            final entry = customers[i];
            final customerName = entry.key;
            final farms = entry.value;
            final total = farms.fold<int>(0, (s, r) => s + r.totalCount);
            final assigned = farms.fold<int>(0, (s, r) => s + r.assignedCount);
            final unassigned = total - assigned;
            final expanded = _expandedCustomerKeys.contains(customerName);

            return LucianAccordionCard(
              badgeLabel: (i + 1).toString().padLeft(2, '0'),
              title: customerName,
              subtitle:
                  '${farms.length} trại · $assigned gắn · $unassigned trống',
              leadingIcon: Icons.person_outline_rounded,
              accentColor: const Color(0xFF7C3AED),
              softBg: const Color(0xFFF3E8FF),
              expanded: expanded,
              onToggle: () {
                setState(() {
                  if (expanded) {
                    _expandedCustomerKeys.remove(customerName);
                  } else {
                    _expandedCustomerKeys.add(customerName);
                  }
                });
              },
              trailingPill: LucianStatusPill(
                label: '$total thẻ',
                icon: Icons.nfc_rounded,
                color: AdminTokens.brandDark,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final r in farms) ...[
                    Container(
                      margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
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
                                Icons.agriculture_rounded,
                                size: 16,
                                color: AdminTokens.brandDark,
                              ),
                              const SizedBox(width: 6),
                              Expanded(
                                child: Text(
                                  r.farm.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                    fontSize: 13.5,
                                    color: AdminTokens.ink,
                                  ),
                                ),
                              ),
                              Text(
                                '${r.assignedCount}/${r.totalCount} đã gắn',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AdminTokens.brandDark,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AdminTokens.sp8),
                          for (final tag in _filterTags(r, r.tags))
                            _buildTagRow(r, tag),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            );
          }(),
      ],
    );
  }

  Widget _buildFlatTagView() {
    final List<({_FarmNfcRecord record, Map<String, dynamic> tag})> flat = [];
    for (final r in _records) {
      for (final tag in _filterTags(r, r.tags)) {
        flat.add((record: r, tag: tag));
      }
    }

    if (flat.isEmpty) {
      return const LucianEmptyState(
        icon: Icons.nfc_rounded,
        title: 'Không có thẻ NFC nào',
        subtitle: 'Hãy thử đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.',
      );
    }

    final flatPage = queryAndPaginate<({_FarmNfcRecord record, Map<String, dynamic> tag})>(
      items: flat,
      searchFields: (_) => const [],
      page: _flatTagPage,
      pageSize: kDefaultSmartPageSize,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AdminSectionHeader(
          title: 'Danh sách toàn bộ thẻ NFC',
          count: flat.length,
        ),
        const SizedBox(height: AdminTokens.sp8),
        for (final item in flatPage.pageItems)
          _buildTagRow(item.record, item.tag, showFarmBadge: true),
        SmartPaginationBar(
          pageResult: flatPage,
          onPageChanged: (p) => setState(() => _flatTagPage = p),
        ),
      ],
    );
  }

  Widget _buildTagRow(
    _FarmNfcRecord record,
    Map<String, dynamic> tag, {
    bool showFarmBadge = false,
  }) {
    final bool assigned = isNfcTagAssigned(tag);
    final String uid = (tag['nfc_uid'] ?? tag['uid'] ?? '—').toString();
    final String treeCode = (tag['tree_code'] ?? '').toString();
    final String plantType = (tag['plant_type'] ?? '').toString();
    final String healthStatus = (tag['health_status'] ?? '').toString();

    return Container(
      margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: BoxDecoration(
        color: AdminTokens.surface,
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        border: Border.all(
          color: assigned ? AdminTokens.brandBorder : AdminTokens.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: assigned ? AdminTokens.brandSoft : AdminTokens.warningSoft,
                  borderRadius: BorderRadius.circular(AdminTokens.rSm),
                ),
                alignment: Alignment.center,
                child: Icon(
                  Icons.nfc_rounded,
                  size: 18,
                  color: assigned ? AdminTokens.brandDark : AdminTokens.warning,
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      uid,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                        color: AdminTokens.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      assigned
                          ? 'Cây #${treeCode.isNotEmpty ? treeCode : (tag['plant_id'] ?? '?')}${plantType.isNotEmpty ? ' · $plantType' : ''}${healthStatus.isNotEmpty ? ' ($healthStatus)' : ''}'
                          : 'Thẻ trống trong kho · Sẵn sàng gán cây',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: assigned
                            ? AdminTokens.inkSecondary
                            : AdminTokens.inkMuted,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              LucianStatusPill(
                label: assigned ? 'Đã gắn' : 'Chưa gắn',
                icon: assigned
                    ? Icons.check_circle_outline_rounded
                    : Icons.inventory_2_outlined,
                color: assigned ? AdminTokens.brandDark : AdminTokens.warning,
                backgroundColor:
                    assigned ? AdminTokens.brandSoft : AdminTokens.warningSoft,
                borderColor:
                    assigned ? AdminTokens.brandBorder : AdminTokens.warningBorder,
              ),
            ],
          ),
          if (showFarmBadge || assigned) ...[
            const SizedBox(height: AdminTokens.sp8),
            Row(
              children: [
                if (showFarmBadge)
                  Expanded(
                    child: Text(
                      '${record.farm.name} · ${record.ownerDisplay}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AdminTokens.inkMuted,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  )
                else
                  const Spacer(),
                if (assigned)
                  TextButton.icon(
                    onPressed: () => _confirmUnassignTag(record, tag),
                    icon: const Icon(
                      Icons.link_off_rounded,
                      size: 15,
                      color: AdminTokens.dangerText,
                    ),
                    label: const Text(
                      'Gỡ gán',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AdminTokens.dangerText,
                      ),
                    ),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(48, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                    ),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

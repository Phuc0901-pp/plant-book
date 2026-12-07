import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../components/smart_list_controls.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';
import '../../utils/smart_list_engine.dart';

class AdminCostPage extends StatefulWidget {
  const AdminCostPage({super.key});

  @override
  State<AdminCostPage> createState() => _AdminCostPageState();
}

class _AdminCostPageState extends State<AdminCostPage>
    with SingleTickerProviderStateMixin {
  final ApiService _apiService = ApiService();
  late TabController _tabController;
  bool _isLoading = true;
  String? _errorMessage;
  int _activeTab = 0;

  List<Map<String, dynamic>> _consumables = [];
  List<Map<String, dynamic>> _suppliesCatalog = [];
  List<Map<String, dynamic>> _fixedAssets = [];

  double _totalConsumable = 0;
  double _totalFixed = 0;

  static const int _itemsPerPage = kDefaultSmartPageSize;
  int _consumablesPage = 1;
  int _suppliesCatalogPage = 1;
  int _fixedAssetsPage = 1;
  String _searchQuery = '';
  String _categoryFilter = 'all';
  final TextEditingController _searchController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _tabController.addListener(_onTabChanged);
    _loadCostData();
  }

  void _onTabChanged() {
    if (_tabController.index != _activeTab && mounted) {
      setState(() => _activeTab = _tabController.index);
    }
  }

  @override
  void dispose() {
    _tabController.removeListener(_onTabChanged);
    _tabController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadCostData() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final results = await Future.wait([
        _apiService.fetchCostConsumables(),
        _apiService.fetchAdminSupplies(),
        _apiService.fetchCostFixed(),
      ]);
      final cons = results[0];
      final supplies = results[1];
      final fixed = results[2];

      double sumCons = 0;
      for (final c in cons) {
        sumCons += (double.tryParse(
                c['total']?.toString() ?? c['total_cost']?.toString() ?? '0') ??
            0);
      }

      double sumFixed = 0;
      for (final f in fixed) {
        sumFixed += (double.tryParse(f['cost']?.toString() ?? '0') ?? 0);
      }

      if (!mounted) return;
      setState(() {
        _consumables = cons;
        _suppliesCatalog = supplies;
        _fixedAssets = fixed;
        _totalConsumable = sumCons;
        _totalFixed = sumFixed;
        _consumablesPage = 1;
        _suppliesCatalogPage = 1;
        _fixedAssetsPage = 1;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Không thể tải dữ liệu chi phí & vật tư. Vui lòng thử lại.';
        _isLoading = false;
      });
    }
  }

  String _formatCurrency(double val) {
    return '${val.toStringAsFixed(0).replaceAllMapped(RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'), (Match m) => '${m[1]}.')} ₫';
  }

  void _openSupplyImagePreview(String imageUrl, String title) {
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: AdminTokens.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AdminTokens.rXl),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ClipRRect(
              borderRadius: const BorderRadius.vertical(
                top: Radius.circular(AdminTokens.rXl),
              ),
              child: AspectRatio(
                aspectRatio: 4 / 3,
                child: InteractiveViewer(
                  minScale: 1.0,
                  maxScale: 4.0,
                  child: Image.network(
                    imageUrl,
                    fit: BoxFit.contain,
                    errorBuilder: (_, __, ___) => Container(
                      color: AdminTokens.surfaceMuted,
                      alignment: Alignment.center,
                      child: const Icon(
                        Icons.broken_image_rounded,
                        color: AdminTokens.inkSubtle,
                        size: 40,
                      ),
                    ),
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(AdminTokens.sp16),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 14.5,
                        color: AdminTokens.ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: AdminTokens.sp8),
                  TextButton(
                    onPressed: () => Navigator.pop(ctx),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(64, AdminTokens.touchMin),
                    ),
                    child: const Text(
                      'Đóng',
                      style: TextStyle(
                        color: AdminTokens.brandDark,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFallbackThumbnailBox(IconData fallbackIcon, Color accentColor) {
    final Color softBg = Color.lerp(Colors.white, accentColor, 0.10)!;
    final Color borderColor = Color.lerp(Colors.white, accentColor, 0.28)!;
    return Container(
      width: 48,
      height: 48,
      decoration: BoxDecoration(
        color: softBg,
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        border: Border.all(color: borderColor),
      ),
      alignment: Alignment.center,
      child: Icon(
        fallbackIcon,
        color: accentColor,
        size: 22,
      ),
    );
  }

  Widget _buildSupplyThumbnail(
    String? rawUrl,
    IconData fallbackIcon,
    Color accentColor, {
    String? previewTitle,
  }) {
    final resolved = _apiService.resolveMediaUrl(rawUrl);
    if (resolved.isEmpty) {
      return _buildFallbackThumbnailBox(fallbackIcon, accentColor);
    }

    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(AdminTokens.rMd),
      child: InkWell(
        onTap: () => _openSupplyImagePreview(
          resolved,
          previewTitle ?? 'Hình ảnh vật tư',
        ),
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(AdminTokens.rMd),
          child: Image.network(
            resolved,
            width: 48,
            height: 48,
            fit: BoxFit.cover,
            errorBuilder: (_, __, ___) =>
                _buildFallbackThumbnailBox(fallbackIcon, accentColor),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final double grandTotal = _totalConsumable + _totalFixed;

    return AdminScaffold(
      title: 'Chi phí Đầu tư & Vật tư',
      subtitle: 'Vật tư tiêu hao, danh mục kho & tài sản cố định',
      activeRoute: 'cost',
      onRefresh: _loadCostData,
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải dữ liệu chi phí & vật tư...')
          : _errorMessage != null
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadCostData,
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
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: LucianMetricCard(
                                  label: 'Vật tư tiêu hao',
                                  value: _totalConsumable.round(),
                                  formattedValue: _formatCurrency(_totalConsumable),
                                  icon: Icons.inventory_2_rounded,
                                  accentColor: AdminTokens.brandDark,
                                  subtitle: '${_consumables.length} khoản mục',
                                ),
                              ),
                              const SizedBox(width: AdminTokens.sp12),
                              Expanded(
                                child: LucianMetricCard(
                                  label: 'Tài sản cố định',
                                  value: _totalFixed.round(),
                                  formattedValue: _formatCurrency(_totalFixed),
                                  icon: Icons.precision_manufacturing_rounded,
                                  accentColor: AdminTokens.info,
                                  subtitle: '${_fixedAssets.length} tài sản',
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AdminTokens.sp8),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.symmetric(
                              horizontal: AdminTokens.sp16,
                              vertical: AdminTokens.sp12,
                            ),
                            decoration: AdminTokens.cardDecoration(
                              radius: AdminTokens.rMd,
                              borderColor: AdminTokens.warningBorder,
                              backgroundColor: AdminTokens.warningSoft,
                              withShadow: false,
                            ),
                            child: Row(
                              children: [
                                const Icon(
                                  Icons.account_balance_wallet_rounded,
                                  size: 18,
                                  color: AdminTokens.warning,
                                ),
                                const SizedBox(width: AdminTokens.sp8),
                                const Expanded(
                                  child: Text(
                                    'Tổng chi đầu tư',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      color: AdminTokens.inkSecondary,
                                      fontSize: 13,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: AdminTokens.sp8),
                                Text(
                                  _formatCurrency(grandTotal),
                                  style: const TextStyle(
                                    color: AdminTokens.warning,
                                    fontSize: 15,
                                    fontWeight: FontWeight.w800,
                                    fontFeatures: [FontFeature.tabularFigures()],
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          LucianSlidingTabs(
                            tabs: const [
                              'Vật tư tiêu hao',
                              'Danh mục Vật tư',
                              'Tài sản cố định',
                            ],
                            selectedIndex: _activeTab,
                            onChanged: (idx) {
                              setState(() => _activeTab = idx);
                              _tabController.animateTo(idx);
                            },
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          () {
                            final activeList = _activeTab == 0
                                ? _consumables
                                : (_activeTab == 1 ? _suppliesCatalog : _fixedAssets);
                            final catCounts = <String, int>{};
                            for (final item in activeList) {
                              final cat = (item['category'] ?? 'Khác').toString().trim();
                              final label = cat.isEmpty ? 'Khác' : cat;
                              catCounts[label] = (catCounts[label] ?? 0) + 1;
                            }
                            final sortedCats = catCounts.entries.toList()
                              ..sort((a, b) => b.value.compareTo(a.value));
                            final chips = <SmartFilterChipItem>[
                              SmartFilterChipItem(
                                key: 'all',
                                label: 'Tất cả',
                                count: activeList.length,
                              ),
                              for (final e in sortedCats.take(6))
                                SmartFilterChipItem(
                                  key: e.key,
                                  label: e.key,
                                  count: e.value,
                                ),
                            ];
                            return SmartSearchFilterBar(
                              controller: _searchController,
                              query: _searchQuery,
                              hintText: 'Tìm vật tư, tài sản, danh mục hoặc trang trại...',
                              filters: chips,
                              selectedFilterKey: _categoryFilter,
                              onQueryChanged: (val) => setState(() {
                                _searchQuery = val;
                                _consumablesPage = 1;
                                _suppliesCatalogPage = 1;
                                _fixedAssetsPage = 1;
                              }),
                              onFilterChanged: (key) => setState(() {
                                _categoryFilter = key;
                                _consumablesPage = 1;
                                _suppliesCatalogPage = 1;
                                _fixedAssetsPage = 1;
                              }),
                              onReset: () {
                                _searchController.clear();
                                setState(() {
                                  _searchQuery = '';
                                  _categoryFilter = 'all';
                                  _consumablesPage = 1;
                                  _suppliesCatalogPage = 1;
                                  _fixedAssetsPage = 1;
                                });
                              },
                            );
                          }(),
                        ],
                      ),
                    ),
                    Expanded(
                      child: TabBarView(
                        controller: _tabController,
                        children: [
                          _buildConsumablesTab(),
                          _buildSuppliesCatalogTab(),
                          _buildFixedAssetsTab(),
                        ],
                      ),
                    ),
                  ],
                ),
    );
  }

  SmartPageResult<Map<String, dynamic>> _paginateCostItems(
    List<Map<String, dynamic>> source,
    int page,
  ) {
    return queryAndPaginate<Map<String, dynamic>>(
      items: source,
      query: _searchQuery,
      page: page,
      pageSize: _itemsPerPage,
      searchFields: (m) => [
        m['name']?.toString(),
        m['supply_name']?.toString(),
        m['category']?.toString(),
        m['farm_name']?.toString(),
      ],
      filterPredicate: _categoryFilter == 'all'
          ? null
          : (m) {
              final cat = (m['category'] ?? 'Khác').toString().trim();
              return (cat.isEmpty ? 'Khác' : cat) == _categoryFilter;
            },
    );
  }

  Widget _buildConsumablesTab() {
    final result = _paginateCostItems(_consumables, _consumablesPage);
    if (result.totalItems == 0) {
      return const LucianEmptyState(
        icon: Icons.inventory_2_outlined,
        title: 'Không tìm thấy vật tư phù hợp',
        subtitle: 'Thử thay đổi từ khóa tìm kiếm hoặc làm mới dữ liệu.',
      );
    }

    final pageItems = result.pageItems;
    final startIndex = result.startItemIndex - 1;

    return Column(
      children: [
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.fromLTRB(
              AdminTokens.sp16,
              AdminTokens.sp4,
              AdminTokens.sp16,
              AdminTokens.sp12,
            ),
            itemCount: pageItems.length,
            itemBuilder: (context, index) {
              final c = pageItems[index];
              final String name = (c['name'] ?? c['supply_name'] ?? '—').toString();
              final String cat = (c['category'] ?? 'Vật tư').toString();
              final double total = double.tryParse(
                      c['total']?.toString() ?? c['total_cost']?.toString() ?? '0') ??
                  0;
              final String farm = (c['farm_name'] ?? '—').toString();

              return Container(
                key: ValueKey('consumable_${startIndex + index}_$name'),
                margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
                padding: const EdgeInsets.all(AdminTokens.sp12),
                decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd),
                child: Row(
                  children: [
                    _buildSupplyThumbnail(
                      c['image_url']?.toString(),
                      Icons.inventory_2_rounded,
                      AdminTokens.brandDark,
                      previewTitle: name,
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
                              fontSize: 13.5,
                              color: AdminTokens.ink,
                            ),
                          ),
                          const SizedBox(height: AdminTokens.sp4),
                          Wrap(
                            spacing: AdminTokens.sp8,
                            runSpacing: AdminTokens.sp4,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              LucianStatusPill(
                                label: cat,
                                icon: Icons.category_rounded,
                                color: AdminTokens.brandDark,
                                backgroundColor: AdminTokens.brandSoft,
                                borderColor: AdminTokens.brandBorder,
                              ),
                              Text(
                                farm,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  color: AdminTokens.inkSubtle,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: AdminTokens.sp8),
                    Text(
                      _formatCurrency(total),
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        color: AdminTokens.brandDark,
                        fontSize: 13.5,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AdminTokens.sp16,
            AdminTokens.sp4,
            AdminTokens.sp16,
            AdminTokens.sp12,
          ),
          child: SmartPaginationBar(
            pageResult: result,
            onPageChanged: (p) => setState(() => _consumablesPage = p),
          ),
        ),
      ],
    );
  }

  Widget _buildSuppliesCatalogTab() {
    final result = _paginateCostItems(_suppliesCatalog, _suppliesCatalogPage);
    if (result.totalItems == 0) {
      return const LucianEmptyState(
        icon: Icons.warehouse_outlined,
        title: 'Chưa có vật tư trong danh mục',
        subtitle: 'Thử thay đổi từ khóa tìm kiếm hoặc làm mới dữ liệu.',
      );
    }

    final pageItems = result.pageItems;
    final startIndex = result.startItemIndex - 1;

    return Column(
      children: [
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.fromLTRB(
              AdminTokens.sp16,
              AdminTokens.sp4,
              AdminTokens.sp16,
              AdminTokens.sp12,
            ),
            itemCount: pageItems.length,
            itemBuilder: (context, index) {
              final s = pageItems[index];
              final String name = (s['name'] ?? '—').toString();
              final String cat = (s['category'] ?? 'Vật tư').toString();
              final String unit = (s['unit'] ?? '').toString().trim();
              final double unitPrice =
                  double.tryParse(s['unit_price']?.toString() ?? '0') ?? 0;
              final double stockQty =
                  double.tryParse(s['stock_quantity']?.toString() ?? '0') ?? 0;
              final String farmName = (s['farm_name'] ?? '').toString().trim();

              final bool isUnlimited = stockQty >= 999000;
              final String qtyFormatted = stockQty == stockQty.roundToDouble()
                  ? stockQty.toInt().toString()
                  : stockQty.toStringAsFixed(1);
              final String stockText = isUnlimited
                  ? 'Vô hạn'
                  : 'Còn: $qtyFormatted${unit.isNotEmpty ? ' $unit' : ''}';

              final bool isOutOfStock = !isUnlimited && stockQty <= 0;
              final bool isLowStock = !isUnlimited &&
                  !isOutOfStock &&
                  (s['is_low_stock'] == true);

              final Color stockColor = isOutOfStock
                  ? AdminTokens.dangerText
                  : (isLowStock ? AdminTokens.warning : AdminTokens.info);
              final Color stockBg = isOutOfStock
                  ? AdminTokens.dangerSoft
                  : (isLowStock ? AdminTokens.warningSoft : AdminTokens.infoSoft);
              final Color stockBorder = isOutOfStock
                  ? AdminTokens.dangerBorder
                  : (isLowStock ? AdminTokens.warningBorder : AdminTokens.infoBorder);

              return Container(
                key: ValueKey('sup_${s['id'] ?? '${startIndex + index}'}'),
                margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
                padding: const EdgeInsets.all(AdminTokens.sp12),
                decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildSupplyThumbnail(
                      s['image_url']?.toString(),
                      Icons.warehouse_rounded,
                      AdminTokens.brandDark,
                      previewTitle: name,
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
                              fontSize: 13.5,
                              color: AdminTokens.ink,
                            ),
                          ),
                          const SizedBox(height: AdminTokens.sp4),
                          Wrap(
                            spacing: AdminTokens.sp8,
                            runSpacing: AdminTokens.sp4,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              LucianStatusPill(
                                label: cat,
                                icon: Icons.category_rounded,
                                color: AdminTokens.brandDark,
                                backgroundColor: AdminTokens.brandSoft,
                                borderColor: AdminTokens.brandBorder,
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: AdminTokens.sp8,
                                  vertical: 4,
                                ),
                                decoration: BoxDecoration(
                                  color: stockBg,
                                  borderRadius: BorderRadius.circular(AdminTokens.rFull),
                                  border: Border.all(color: stockBorder),
                                ),
                                child: Text(
                                  stockText,
                                  style: TextStyle(
                                    color: stockColor,
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    fontFeatures: const [FontFeature.tabularFigures()],
                                  ),
                                ),
                              ),
                            ],
                          ),
                          if (farmName.isNotEmpty) ...[
                            const SizedBox(height: AdminTokens.sp4),
                            Text(
                              'Trang trại: $farmName',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AdminTokens.inkSubtle,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(width: AdminTokens.sp8),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          _formatCurrency(unitPrice),
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            color: AdminTokens.brandDark,
                            fontSize: 13.5,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                        if (unit.isNotEmpty)
                          Text(
                            '/$unit',
                            style: const TextStyle(
                              fontSize: 11,
                              color: AdminTokens.inkSubtle,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AdminTokens.sp16,
            AdminTokens.sp4,
            AdminTokens.sp16,
            AdminTokens.sp12,
          ),
          child: SmartPaginationBar(
            pageResult: result,
            onPageChanged: (p) => setState(() => _suppliesCatalogPage = p),
          ),
        ),
      ],
    );
  }

  Widget _buildFixedAssetsTab() {
    final result = _paginateCostItems(_fixedAssets, _fixedAssetsPage);
    if (result.totalItems == 0) {
      return const LucianEmptyState(
        icon: Icons.precision_manufacturing_outlined,
        title: 'Không tìm thấy tài sản cố định phù hợp',
        subtitle: 'Thử thay đổi từ khóa tìm kiếm hoặc làm mới dữ liệu.',
      );
    }

    final pageItems = result.pageItems;
    final startIndex = result.startItemIndex - 1;

    return Column(
      children: [
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.fromLTRB(
              AdminTokens.sp16,
              AdminTokens.sp4,
              AdminTokens.sp16,
              AdminTokens.sp12,
            ),
            itemCount: pageItems.length,
            itemBuilder: (context, index) {
              final a = pageItems[index];
              final String name = (a['name'] ?? '—').toString();
              final String cat = (a['category'] ?? 'Tài sản').toString();
              final double cost = double.tryParse(a['cost']?.toString() ?? '0') ?? 0;
              final double rem =
                  double.tryParse(a['remaining']?.toString() ?? '0') ?? 0;
              final String farm = (a['farm_name'] ?? '—').toString();

              return Container(
                key: ValueKey('fixed_asset_${startIndex + index}_$name'),
                margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
                padding: const EdgeInsets.all(AdminTokens.sp12),
                decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFallbackThumbnailBox(
                      Icons.precision_manufacturing_rounded,
                      AdminTokens.info,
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
                              fontSize: 13.5,
                              color: AdminTokens.ink,
                            ),
                          ),
                          const SizedBox(height: AdminTokens.sp4),
                          Wrap(
                            spacing: AdminTokens.sp8,
                            runSpacing: AdminTokens.sp4,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              LucianStatusPill(
                                label: cat,
                                icon: Icons.handyman_rounded,
                                color: AdminTokens.info,
                                backgroundColor: AdminTokens.infoSoft,
                                borderColor: AdminTokens.infoBorder,
                              ),
                              Text(
                                'Còn lại: ${_formatCurrency(rem)}',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  color: AdminTokens.inkMuted,
                                  fontWeight: FontWeight.w600,
                                  fontFeatures: [FontFeature.tabularFigures()],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AdminTokens.sp4),
                          Text(
                            'Trang trại: $farm',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AdminTokens.inkSubtle,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: AdminTokens.sp8),
                    Text(
                      _formatCurrency(cost),
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        color: AdminTokens.info,
                        fontSize: 13.5,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AdminTokens.sp16,
            AdminTokens.sp4,
            AdminTokens.sp16,
            AdminTokens.sp12,
          ),
          child: SmartPaginationBar(
            pageResult: result,
            onPageChanged: (p) => setState(() => _fixedAssetsPage = p),
          ),
        ),
      ],
    );
  }
}

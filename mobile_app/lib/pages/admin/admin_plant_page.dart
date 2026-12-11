import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../components/smart_list_controls.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/farm.dart';
import '../../models/plant.dart';
import '../../services/api_service.dart';
import '../../utils/smart_list_engine.dart';
import '../../widgets/admin/admin_plant_card.dart';
import '../../widgets/admin/admin_plant_detail_sheet.dart';
import '../../widgets/admin/admin_plant_filter_bar.dart';
import '../../widgets/admin/admin_plant_groups_view.dart';
import '../../widgets/admin/admin_plant_models.dart';

export '../../widgets/admin/admin_plant_extractors.dart';
export '../../widgets/admin/admin_plant_models.dart';

class AdminPlantPage extends StatefulWidget {
  final String? initialPlantType;
  const AdminPlantPage({super.key, this.initialPlantType});

  @override
  State<AdminPlantPage> createState() => _AdminPlantPageState();
}

class _AdminPlantPageState extends State<AdminPlantPage> {
  final ApiService _apiService = ApiService();
  final TextEditingController _searchController = TextEditingController();

  bool _isLoading = true;
  String? _errorMessage;
  List<Plant> _plants = [];
  List<Farm> _farms = [];
  String _searchQuery = '';
  String? _selectedPlantType;
  String? _selectedCustomerKey;
  String? _selectedFarmKey;
  int _viewModeIndex = 0;
  int _flatPage = 1;
  final Map<String, int> _groupPlantPages = {};
  final Set<String> _expandedCustomerKeys = {};
  final Set<String> _expandedFarmKeys = {};

  @override
  void initState() {
    super.initState();
    _selectedPlantType = widget.initialPlantType != null ? normalizePlantTypeLabel(widget.initialPlantType!) : null;
    _loadPlants();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadPlants() async {
    if (!mounted) return;
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final results = await Future.wait<dynamic>([_apiService.fetchPlants(), _apiService.fetchFarms()]);
      if (!mounted) return;
      final plants = results[0] as List<Plant>;
      final farms = results[1] as List<Farm>;
      final customerGroups = groupPlantsByCustomerAndFarm(plants: plants, farms: farms);
      final farmGroups = groupPlantsByFarm(plants: plants, farms: farms);
      setState(() {
        _plants = plants;
        _farms = farms;
        if (_expandedCustomerKeys.isEmpty && customerGroups.isNotEmpty) _expandedCustomerKeys.add(customerGroups.first.customerKey);
        if (_expandedFarmKeys.isEmpty && farmGroups.isNotEmpty) _expandedFarmKeys.add(farmGroups.first.farmKey);
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _errorMessage = 'Không thể tải danh sách cây trồng. Vui lòng thử lại.';
      });
    }
  }

  Map<int, Farm> get _farmById => {for (final f in _farms) f.id: f};

  List<String> get _availablePlantTypes {
    final seen = <String, String>{};
    for (final p in _plants) {
      final norm = normalizePlantTypeLabel(p.plantType);
      if (norm.isNotEmpty) seen.putIfAbsent(norm.toLowerCase(), () => norm);
    }
    return seen.values.toList()..sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase()));
  }

  List<Plant> get _filteredPlants {
    final farmById = _farmById;
    var list = _plants;
    if (_selectedCustomerKey?.isNotEmpty == true) {
      list = list.where((p) => resolvePlantOwnership(p, farmById).customerKey == _selectedCustomerKey).toList();
    }
    if (_selectedFarmKey?.isNotEmpty == true) {
      list = list.where((p) => resolvePlantOwnership(p, farmById).farmKey == _selectedFarmKey).toList();
    }
    if (_selectedPlantType?.isNotEmpty == true) {
      final target = normalizePlantTypeLabel(_selectedPlantType!).toLowerCase();
      list = list.where((p) => normalizePlantTypeLabel(p.plantType).toLowerCase() == target).toList();
    }
    if (_searchQuery.trim().isEmpty) return list;
    return list.where((p) {
      final owner = resolvePlantOwnership(p, farmById);
      return matchesSmartQuery([p.plantType, p.treeCode, p.plantVariety, p.healthStatus, owner.farmName, owner.customerName], _searchQuery);
    }).toList();
  }

  bool get _hasActiveFilters =>
      _searchQuery.trim().isNotEmpty || (_selectedPlantType?.isNotEmpty ?? false) || (_selectedCustomerKey?.isNotEmpty ?? false) || (_selectedFarmKey?.isNotEmpty ?? false);

  void _clearAllFilters() {
    _searchController.clear();
    setState(() {
      _searchQuery = '';
      _selectedPlantType = null;
      _selectedCustomerKey = null;
      _selectedFarmKey = null;
      _flatPage = 1;
    });
  }

  void _showPlantDetailModal(Plant p) {
    final owner = resolvePlantOwnership(p, _farmById);
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AdminTokens.surface,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => AdminPlantDetailSheet(plant: p, resolvedCustomerName: owner.customerName, resolvedFarmName: owner.farmName, apiService: _apiService),
    );
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filteredPlants;
    final allCustomerGroups = groupPlantsByCustomerAndFarm(plants: _plants, farms: _farms);
    final availableFarmOptions = allCustomerGroups.where((c) => _selectedCustomerKey == null || c.customerKey == _selectedCustomerKey).expand((c) => c.farms).toList();
    final filteredCustomerGroups = groupPlantsByCustomerAndFarm(plants: filtered, farms: _farms);
    final filteredFarmGroups = groupPlantsByFarm(plants: filtered, farms: _farms);
    final farmById = _farmById;

    return AdminScaffold(
      title: 'Danh sách Cây trồng',
      subtitle: '${filtered.length} cây · ${filteredCustomerGroups.length} khách hàng · ${filteredFarmGroups.length} vườn',
      activeRoute: 'plants',
      showDrawer: !Navigator.canPop(context),
      onRefresh: _loadPlants,
      body: Column(
        children: [
          AdminPlantFilterBar(
            viewModeIndex: _viewModeIndex, searchController: _searchController, searchQuery: _searchQuery,
            customerGroups: allCustomerGroups, farmOptions: availableFarmOptions,
            selectedCustomerKey: _selectedCustomerKey, selectedFarmKey: _selectedFarmKey,
            availablePlantTypes: _availablePlantTypes, selectedPlantType: _selectedPlantType, totalPlantsCount: _plants.length,
            onViewModeChanged: (idx) => setState(() => _viewModeIndex = idx),
            onSearchChanged: (val) => setState(() => _searchQuery = val),
            onClearSearch: () { _searchController.clear(); setState(() => _searchQuery = ''); },
            onCustomerChanged: (val) => setState(() {
              _selectedCustomerKey = val;
              _selectedFarmKey = null;
              if (val != null) _expandedCustomerKeys.add(val);
            }),
            onFarmChanged: (val) => setState(() {
              _selectedFarmKey = val;
              if (val != null) _expandedFarmKeys.add(val);
            }),
            onPlantTypeChanged: (val) => setState(() => _selectedPlantType = val),
          ),
          const Divider(height: 1, thickness: 1, color: AdminTokens.border),
          Expanded(
            child: _isLoading
                ? const LoadingIndicator(message: 'Đang tải danh sách cây trồng...')
                : (_errorMessage != null && _plants.isEmpty)
                    ? LucianErrorState(message: _errorMessage!, onRetry: _loadPlants)
                    : filtered.isEmpty
                        ? LucianEmptyState(
                            icon: Icons.eco_outlined, title: 'Không có cây trồng phù hợp',
                            subtitle: _hasActiveFilters ? 'Thử xóa bộ lọc khách hàng, vườn, giống cây hoặc từ khóa tìm kiếm.' : 'Chưa có cây trồng nào được đăng ký trong hệ thống.',
                            actionLabel: _hasActiveFilters ? 'Xóa bộ lọc' : 'Tải lại',
                            actionIcon: _hasActiveFilters ? Icons.filter_alt_off_rounded : Icons.refresh_rounded,
                            onAction: _hasActiveFilters ? _clearAllFilters : _loadPlants,
                          )
                        : RefreshIndicator(
                            color: AdminTokens.brand,
                            onRefresh: _loadPlants,
                            child: _viewModeIndex == 0
                                ? AdminPlantCustomerGroupedList(
                                    groups: filteredCustomerGroups, expandedCustomerKeys: _expandedCustomerKeys, groupPlantPages: _groupPlantPages,
                                    onToggleCustomer: (k) => setState(() => _expandedCustomerKeys.contains(k) ? _expandedCustomerKeys.remove(k) : _expandedCustomerKeys.add(k)),
                                    onGroupPageChanged: (fk, p) => setState(() => _groupPlantPages[fk] = p),
                                    onOpenPlant: _showPlantDetailModal,
                                  )
                                : (_viewModeIndex == 1
                                    ? AdminPlantFarmGroupedList(
                                        farmGroups: filteredFarmGroups, expandedFarmKeys: _expandedFarmKeys, groupPlantPages: _groupPlantPages,
                                        onToggleFarm: (k) => setState(() => _expandedFarmKeys.contains(k) ? _expandedFarmKeys.remove(k) : _expandedFarmKeys.add(k)),
                                        onGroupPageChanged: (fk, p) => setState(() => _groupPlantPages[fk] = p),
                                        onOpenPlant: _showPlantDetailModal,
                                      )
                                    : _buildFlatList(filtered, farmById)),
                          ),
          ),
        ],
      ),
    );
  }

  Widget _buildFlatList(List<Plant> filtered, Map<int, Farm> farmById) {
    final pageResult = queryAndPaginate<Plant>(items: filtered, searchFields: (_) => const [], page: _flatPage, pageSize: kDefaultSmartPageSize);
    return Column(
      children: [
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.all(AdminTokens.sp16),
            itemCount: pageResult.pageItems.length,
            itemBuilder: (_, idx) {
              final p = pageResult.pageItems[idx];
              final owner = resolvePlantOwnership(p, farmById);
              return AdminFlatPlantCard(key: ValueKey(p.id), plant: p, customerName: owner.customerName, farmName: owner.farmName, onTap: () => _showPlantDetailModal(p));
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(AdminTokens.sp16, AdminTokens.sp4, AdminTokens.sp16, AdminTokens.sp12),
          child: SmartPaginationBar(pageResult: pageResult, onPageChanged: (p) => setState(() => _flatPage = p)),
        ),
      ],
    );
  }
}

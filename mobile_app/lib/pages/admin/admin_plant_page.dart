import 'dart:convert';
import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../components/smart_list_controls.dart';
import '../../core/state/app_state_and_concepts.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/farm.dart';
import '../../models/plant.dart';
import '../../services/api_service.dart';
import '../../utils/smart_list_engine.dart';

const String _kUnassignedCustomer = 'Chưa gán khách hàng';
const String _kUnassignedFarm = 'Chưa gán vườn trồng';

String normalizePlantTypeLabel(String raw) {
  final collapsed = raw.trim().replaceAll(RegExp(r'\s+'), ' ');
  if (collapsed.isEmpty) return '';
  return collapsed.replaceAllMapped(
    RegExp(r'([^\s])\('),
    (m) => '${m[1]} (',
  );
}

class PlantFarmGroup {
  final String farmKey;
  final int? farmId;
  final String farmName;
  final String customerKey;
  final String customerName;
  final List<Plant> plants;

  const PlantFarmGroup({
    required this.farmKey,
    this.farmId,
    required this.farmName,
    required this.customerKey,
    required this.customerName,
    required this.plants,
  });

  int get healthyCount =>
      plants.where((p) => !AppConcepts.isSickOrWatch(p.healthStatus)).length;

  int get watchCount => plants.length - healthyCount;
}

class PlantCustomerGroup {
  final String customerKey;
  final String customerName;
  final List<PlantFarmGroup> farms;

  const PlantCustomerGroup({
    required this.customerKey,
    required this.customerName,
    required this.farms,
  });

  int get totalPlants => farms.fold<int>(0, (sum, f) => sum + f.plants.length);

  int get healthyCount => farms.fold<int>(0, (sum, f) => sum + f.healthyCount);

  int get watchCount => farms.fold<int>(0, (sum, f) => sum + f.watchCount);
}

({String customerKey, String customerName, String farmKey, String farmName})
    resolvePlantOwnership(Plant plant, Map<int, Farm> farmById) {
  final Farm? farm = plant.farmId != null ? farmById[plant.farmId] : null;
  final String farmName = (farm?.name.trim().isNotEmpty == true)
      ? farm!.name.trim()
      : ((plant.farmName?.trim().isNotEmpty == true)
          ? plant.farmName!.trim()
          : _kUnassignedFarm);
  final String farmKey = plant.farmId != null
      ? 'id:${plant.farmId}'
      : 'name:${farmName.toLowerCase()}';

  final String owner = (farm?.ownerName ?? '').trim();
  final String customerName =
      owner.isNotEmpty ? owner : _kUnassignedCustomer;
  final String customerKey = owner.isNotEmpty
      ? (farm?.userId != null
          ? 'uid:${farm!.userId}'
          : 'name:${owner.toLowerCase()}')
      : 'unassigned';

  return (
    customerKey: customerKey,
    customerName: customerName,
    farmKey: farmKey,
    farmName: farmName,
  );
}

List<PlantCustomerGroup> groupPlantsByCustomerAndFarm({
  required List<Plant> plants,
  required List<Farm> farms,
}) {
  final farmById = <int, Farm>{for (final f in farms) f.id: f};
  final byCustomer = <String,
      ({String name, Map<String, ({int? farmId, String farmName, List<Plant> list})> farms})>{};

  for (final plant in plants) {
    final owner = resolvePlantOwnership(plant, farmById);
    final custBucket = byCustomer.putIfAbsent(
      owner.customerKey,
      () => (name: owner.customerName, farms: {}),
    );
    final farmBucket = custBucket.farms.putIfAbsent(
      owner.farmKey,
      () => (farmId: plant.farmId, farmName: owner.farmName, list: []),
    );
    farmBucket.list.add(plant);
  }

  final groups = <PlantCustomerGroup>[];
  for (final entry in byCustomer.entries) {
    final farmGroups = entry.value.farms.entries
        .map(
          (fe) => PlantFarmGroup(
            farmKey: fe.key,
            farmId: fe.value.farmId,
            farmName: fe.value.farmName,
            customerKey: entry.key,
            customerName: entry.value.name,
            plants: fe.value.list,
          ),
        )
        .toList()
      ..sort((a, b) {
        final byCount = b.plants.length.compareTo(a.plants.length);
        return byCount != 0
            ? byCount
            : a.farmName.toLowerCase().compareTo(b.farmName.toLowerCase());
      });

    groups.add(
      PlantCustomerGroup(
        customerKey: entry.key,
        customerName: entry.value.name,
        farms: farmGroups,
      ),
    );
  }

  groups.sort((a, b) {
    if (a.customerKey == 'unassigned' && b.customerKey != 'unassigned') return 1;
    if (b.customerKey == 'unassigned' && a.customerKey != 'unassigned') return -1;
    final byCount = b.totalPlants.compareTo(a.totalPlants);
    return byCount != 0
        ? byCount
        : a.customerName.toLowerCase().compareTo(b.customerName.toLowerCase());
  });
  return groups;
}

List<PlantFarmGroup> groupPlantsByFarm({
  required List<Plant> plants,
  required List<Farm> farms,
}) {
  final customerGroups =
      groupPlantsByCustomerAndFarm(plants: plants, farms: farms);
  final allFarms = customerGroups.expand((c) => c.farms).toList()
    ..sort((a, b) {
      if (a.farmName == _kUnassignedFarm && b.farmName != _kUnassignedFarm) {
        return 1;
      }
      if (b.farmName == _kUnassignedFarm && a.farmName != _kUnassignedFarm) {
        return -1;
      }
      final byCount = b.plants.length.compareTo(a.plants.length);
      return byCount != 0
          ? byCount
          : a.farmName.toLowerCase().compareTo(b.farmName.toLowerCase());
    });
  return allFarms;
}

Map<String, dynamic> _parseJsonMap(dynamic raw) {
  if (raw is Map) return Map<String, dynamic>.from(raw);
  if (raw is String && raw.trim().isNotEmpty) {
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } catch (_) {}
  }
  return const {};
}

List<dynamic> _parseJsonList(dynamic raw) {
  if (raw is List) return raw;
  if (raw is String && raw.trim().isNotEmpty) {
    try {
      final decoded = jsonDecode(raw);
      if (decoded is List) return decoded;
    } catch (_) {}
  }
  return const [];
}

List<({String key, String label, String value})> extractPlantAttributes(
  Map<String, dynamic> detail,
) {
  final result = <({String key, String label, String value})>[];
  final seenKeys = <String>{};
  final dataMap = _parseJsonMap(detail['data']);
  final schemaFields = _parseJsonList(detail['schema_fields']);

  for (final rawField in schemaFields) {
    if (rawField is! Map) continue;
    final key = (rawField['key'] ?? rawField['name'] ?? '').toString().trim();
    if (key.isEmpty || !seenKeys.add(key)) continue;
    final rawLabel = (rawField['label'] ?? key).toString().trim();
    final unit = (rawField['unit'] ?? '').toString().trim();
    final rawVal = dataMap[key];
    final valStr = rawVal == null ? '' : rawVal.toString().trim();
    final displayVal = valStr.isEmpty
        ? '—'
        : (unit.isNotEmpty && !valStr.endsWith(unit) ? '$valStr $unit' : valStr);
    result.add((
      key: key,
      label: unit.isNotEmpty && !rawLabel.contains(unit)
          ? '$rawLabel ($unit)'
          : rawLabel,
      value: displayVal,
    ));
  }

  for (final entry in dataMap.entries) {
    final key = entry.key.trim();
    if (key.isEmpty || key.startsWith('_') || !seenKeys.add(key)) continue;
    final val = entry.value == null ? '' : entry.value.toString().trim();
    if (val.isEmpty) continue;
    result.add((key: key, label: key, value: val));
  }

  void addMetric(String key, String label, dynamic rawVal, [String unit = '']) {
    if (rawVal == null || !seenKeys.add(key)) return;
    final val = rawVal.toString().trim();
    if (val.isEmpty) return;
    result.add((
      key: key,
      label: label,
      value: unit.isNotEmpty ? '$val $unit' : val,
    ));
  }

  addMetric('biomass_dbh_cm', 'Đường kính thân (DBH)', detail['biomass_dbh_cm'], 'cm');
  addMetric('canopy_height_m', 'Chiều cao tán', detail['canopy_height_m'], 'm');
  addMetric('phi_status', 'Trạng thái cách ly (PHI)', detail['phi_status']);
  addMetric('phi_until_date', 'Hết hạn cách ly (PHI)', detail['phi_until_date']);

  return result;
}

List<Map<String, dynamic>> extractPlantMediaItems(
  Map<String, dynamic> detail,
  String Function(String?) resolveUrl,
) {
  final result = <Map<String, dynamic>>[];
  final seenUrls = <String>{};

  void addCandidate({
    required dynamic rawUrl,
    dynamic rawType,
    dynamic caption,
    dynamic uploadedAt,
    required String source,
  }) {
    final rawStr = (rawUrl ?? '').toString().trim();
    if (rawStr.isEmpty) return;
    final resolved = resolveUrl(rawStr);
    if (resolved.isEmpty || !seenUrls.add(resolved)) return;
    final lower = resolved.toLowerCase();
    final typeStr = (rawType ?? '').toString().trim().toLowerCase();
    final isVideo = typeStr == 'video' ||
        lower.endsWith('.mp4') ||
        lower.endsWith('.mov') ||
        lower.endsWith('.webm');
    result.add({
      'url': resolved,
      'media_type': isVideo ? 'video' : 'image',
      'caption': (caption ?? '').toString().trim(),
      'uploaded_at': (uploadedAt ?? '').toString().trim(),
      'source': source,
    });
  }

  for (final item in _parseJsonList(detail['media'])) {
    if (item is String) {
      addCandidate(rawUrl: item, source: 'Thư viện');
    } else if (item is Map) {
      addCandidate(
        rawUrl: item['file_url'] ?? item['url'] ?? item['media_url'],
        rawType: item['media_type'] ?? item['type'],
        caption: item['caption'] ?? item['description'] ?? item['title'],
        uploadedAt: item['uploaded_at'] ?? item['created_at'],
        source: 'Thư viện',
      );
    }
  }

  for (final log in _parseJsonList(detail['logs'])) {
    if (log is! Map) continue;
    final logDate = log['log_date'] ?? log['created_at'];
    final logNote = log['note'] ?? log['log_type'];
    for (final m in _parseJsonList(log['media_urls'])) {
      if (m is String) {
        addCandidate(
          rawUrl: m,
          caption: logNote,
          uploadedAt: logDate,
          source: 'Nhật ký',
        );
      } else if (m is Map) {
        addCandidate(
          rawUrl: m['file_url'] ?? m['url'] ?? m['media_url'],
          rawType: m['media_type'] ?? m['type'],
          caption: m['caption'] ?? logNote,
          uploadedAt: m['uploaded_at'] ?? logDate,
          source: 'Nhật ký',
        );
      }
    }
  }

  return result;
}

List<Map<String, dynamic>> extractPlantLogs(Map<String, dynamic> detail) {
  return _parseJsonList(detail['logs'])
      .whereType<Map>()
      .map((e) => Map<String, dynamic>.from(e))
      .toList();
}

String formatVndCurrency(double amount) {
  final rounded = amount.round();
  final neg = rounded < 0;
  final digits = rounded.abs().toString();
  final buf = StringBuffer();
  for (int i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) {
      buf.write('.');
    }
    buf.write(digits[i]);
  }
  return '${neg ? '-' : ''}${buf.toString()} đ';
}

({
  double cost,
  double revenue,
  String materialName,
  String supplyImageUrl,
  String detailSummary,
}) extractLogFinanceAndSupply(
  Map<String, dynamic> log,
  String Function(String?) resolveUrl,
) {
  final details = _parseJsonMap(log['details']);
  final cost = double.tryParse(
        (log['cost'] ?? details['total_cost'] ?? '0').toString(),
      ) ??
      0;
  final revenue = double.tryParse(
        (log['revenue'] ??
                details['total_revenue'] ??
                details['revenue'] ??
                details['price_per_tree'] ??
                '0')
            .toString(),
      ) ??
      0;

  String firstNonEmpty(List<dynamic> candidates) {
    for (final c in candidates) {
      if (c == null) continue;
      final s = c.toString().trim();
      if (s.isNotEmpty) return s;
    }
    return '';
  }

  final materialName = firstNonEmpty([
    log['material_name'],
    details['material_name'],
    details['supply_name'],
    details['fertilizer_name'],
    details['pesticide_name'],
    details['work_content'],
  ]);

  final rawImg = firstNonEmpty([
    log['supply_image_url'],
    details['supply_image_url'],
  ]);
  final supplyImageUrl = resolveUrl(rawImg);

  final parts = <String>[];
  final usageQty = firstNonEmpty([log['usage_quantity'], details['usage_quantity']]);
  final supplyUnit = firstNonEmpty([log['supply_unit']]);
  if (usageQty.isNotEmpty && supplyUnit.isNotEmpty) {
    parts.add('$usageQty $supplyUnit');
  }
  final amount = firstNonEmpty([details['amount'], details['dosage']]);
  final unit = firstNonEmpty([details['unit']]);
  if (amount.isNotEmpty) {
    final amtStr = unit.isNotEmpty ? '$amount $unit' : amount;
    if (!parts.contains(amtStr)) parts.add(amtStr);
  }
  final workerCount = firstNonEmpty([details['worker_count']]);
  final timeRange = firstNonEmpty([details['time_range'], details['time']]);
  if (workerCount.isNotEmpty) parts.add('$workerCount người');
  if (timeRange.isNotEmpty) parts.add(timeRange);
  final method = firstNonEmpty([details['method'], details['quality']]);
  if (method.isNotEmpty) parts.add(method);

  return (
    cost: cost,
    revenue: revenue,
    materialName: materialName,
    supplyImageUrl: supplyImageUrl,
    detailSummary: parts.join(' · '),
  );
}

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
  int _viewModeIndex = 0; // 0: Theo Khách hàng, 1: Theo Vườn trồng, 2: Tất cả cây
  int _flatPage = 1;
  final Map<String, int> _groupPlantPages = {};
  final Set<String> _expandedCustomerKeys = {};
  final Set<String> _expandedFarmKeys = {};

  @override
  void initState() {
    super.initState();
    _selectedPlantType = widget.initialPlantType != null
        ? normalizePlantTypeLabel(widget.initialPlantType!)
        : null;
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
      final results = await Future.wait<dynamic>([
        _apiService.fetchPlants(),
        _apiService.fetchFarms(),
      ]);
      if (!mounted) return;
      final plants = results[0] as List<Plant>;
      final farms = results[1] as List<Farm>;
      final customerGroups =
          groupPlantsByCustomerAndFarm(plants: plants, farms: farms);
      final farmGroups = groupPlantsByFarm(plants: plants, farms: farms);
      setState(() {
        _plants = plants;
        _farms = farms;
        if (_expandedCustomerKeys.isEmpty && customerGroups.isNotEmpty) {
          _expandedCustomerKeys.add(customerGroups.first.customerKey);
        }
        if (_expandedFarmKeys.isEmpty && farmGroups.isNotEmpty) {
          _expandedFarmKeys.add(farmGroups.first.farmKey);
        }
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
      final normalized = normalizePlantTypeLabel(p.plantType);
      if (normalized.isEmpty) continue;
      seen.putIfAbsent(normalized.toLowerCase(), () => normalized);
    }
    final types = seen.values.toList()
      ..sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase()));
    return types;
  }

  List<Plant> get _filteredPlants {
    final farmById = _farmById;
    var list = _plants;

    if (_selectedCustomerKey != null && _selectedCustomerKey!.isNotEmpty) {
      list = list.where((p) {
        final owner = resolvePlantOwnership(p, farmById);
        return owner.customerKey == _selectedCustomerKey;
      }).toList();
    }

    if (_selectedFarmKey != null && _selectedFarmKey!.isNotEmpty) {
      list = list.where((p) {
        final owner = resolvePlantOwnership(p, farmById);
        return owner.farmKey == _selectedFarmKey;
      }).toList();
    }

    if (_selectedPlantType != null && _selectedPlantType!.isNotEmpty) {
      final targetType = normalizePlantTypeLabel(_selectedPlantType!).toLowerCase();
      list = list
          .where(
            (p) => normalizePlantTypeLabel(p.plantType).toLowerCase() == targetType,
          )
          .toList();
    }

    if (_searchQuery.trim().isEmpty) return list;
    return list.where((p) {
      final owner = resolvePlantOwnership(p, farmById);
      return matchesSmartQuery([
        p.plantType,
        p.treeCode,
        p.plantVariety,
        p.healthStatus,
        owner.farmName,
        owner.customerName,
      ], _searchQuery);
    }).toList();
  }

  bool get _hasActiveFilters =>
      _searchQuery.trim().isNotEmpty ||
      (_selectedPlantType?.isNotEmpty ?? false) ||
      (_selectedCustomerKey?.isNotEmpty ?? false) ||
      (_selectedFarmKey?.isNotEmpty ?? false);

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

  ({IconData icon, Color color, Color bg, Color border}) _healthStyle(
    String status,
  ) {
    if (status == AppConcepts.healthGood) {
      return (
        icon: Icons.check_circle_rounded,
        color: AdminTokens.brandDark,
        bg: AdminTokens.brandSoft,
        border: AdminTokens.brandBorder,
      );
    }
    final lower = status.trim().toLowerCase();
    if (lower.contains('bệnh')) {
      return (
        icon: Icons.error_rounded,
        color: AdminTokens.danger,
        bg: AdminTokens.dangerSoft,
        border: AdminTokens.dangerBorder,
      );
    }
    if (AppConcepts.isSickOrWatch(status)) {
      return (
        icon: Icons.warning_amber_rounded,
        color: AdminTokens.warning,
        bg: AdminTokens.warningSoft,
        border: AdminTokens.warningBorder,
      );
    }
    return (
      icon: Icons.eco_rounded,
      color: AdminTokens.inkSecondary,
      bg: AdminTokens.surfaceMuted,
      border: AdminTokens.border,
    );
  }

  void _showPlantDetailModal(Plant p) {
    final owner = resolvePlantOwnership(p, _farmById);

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AdminTokens.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) => _AdminPlantDetailSheet(
        plant: p,
        resolvedCustomerName: owner.customerName,
        resolvedFarmName: owner.farmName,
        apiService: _apiService,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filteredPlants;
    final allCustomerGroups =
        groupPlantsByCustomerAndFarm(plants: _plants, farms: _farms);
    final availableFarmOptions = allCustomerGroups
        .where(
          (c) =>
              _selectedCustomerKey == null ||
              c.customerKey == _selectedCustomerKey,
        )
        .expand((c) => c.farms)
        .toList();

    final filteredCustomerGroups =
        groupPlantsByCustomerAndFarm(plants: filtered, farms: _farms);
    final filteredFarmGroups =
        groupPlantsByFarm(plants: filtered, farms: _farms);
    final farmById = _farmById;

    return AdminScaffold(
      title: 'Danh sách Cây trồng',
      subtitle:
          '${filtered.length} cây · ${filteredCustomerGroups.length} khách hàng · ${filteredFarmGroups.length} vườn',
      activeRoute: 'plants',
      showDrawer: !Navigator.canPop(context),
      onRefresh: _loadPlants,
      body: Column(
        children: [
          Container(
            color: AdminTokens.surface,
            padding: const EdgeInsets.fromLTRB(
              AdminTokens.sp16,
              AdminTokens.sp12,
              AdminTokens.sp16,
              AdminTokens.sp8,
            ),
            child: Column(
              children: [
                LucianSlidingTabs(
                  tabs: const [
                    'Theo Khách hàng',
                    'Theo Vườn trồng',
                    'Tất cả cây',
                  ],
                  selectedIndex: _viewModeIndex,
                  onChanged: (idx) => setState(() => _viewModeIndex = idx),
                ),
                const SizedBox(height: AdminTokens.sp12),
                TextField(
                  controller: _searchController,
                  onChanged: (val) => setState(() => _searchQuery = val),
                  style: const TextStyle(
                    color: AdminTokens.ink,
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                  ),
                  decoration: InputDecoration(
                    hintText: 'Tìm cây, mã cây, vườn hoặc khách hàng...',
                    hintStyle: const TextStyle(
                      color: AdminTokens.inkSubtle,
                      fontSize: 13.5,
                    ),
                    prefixIcon: const Icon(
                      Icons.search_rounded,
                      size: 20,
                      color: AdminTokens.inkMuted,
                    ),
                    suffixIcon: _searchQuery.isNotEmpty
                        ? IconButton(
                            tooltip: 'Xóa tìm kiếm',
                            icon: const Icon(
                              Icons.close_rounded,
                              size: 18,
                              color: AdminTokens.inkMuted,
                            ),
                            onPressed: () {
                              _searchController.clear();
                              setState(() => _searchQuery = '');
                            },
                          )
                        : null,
                    filled: true,
                    fillColor: AdminTokens.surfaceSubtle,
                    constraints: const BoxConstraints(
                      minHeight: AdminTokens.touchMin,
                    ),
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: AdminTokens.sp12,
                      vertical: AdminTokens.sp12,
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
                      borderSide: const BorderSide(
                        color: AdminTokens.brand,
                        width: 1.5,
                      ),
                    ),
                  ),
                ),
                if (allCustomerGroups.isNotEmpty ||
                    availableFarmOptions.isNotEmpty) ...[
                  const SizedBox(height: AdminTokens.sp8),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String?>(
                          initialValue: allCustomerGroups.any(
                            (c) => c.customerKey == _selectedCustomerKey,
                          )
                              ? _selectedCustomerKey
                              : null,
                          isExpanded: true,
                          decoration: _filterDropdownDecoration(
                            icon: Icons.person_outline_rounded,
                          ),
                          dropdownColor: AdminTokens.surface,
                          items: [
                            const DropdownMenuItem<String?>(
                              value: null,
                              child: Text(
                                'Tất cả khách hàng',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 12.5),
                              ),
                            ),
                            ...allCustomerGroups.map(
                              (c) => DropdownMenuItem<String?>(
                                value: c.customerKey,
                                child: Text(
                                  '${c.customerName} (${c.totalPlants})',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 12.5),
                                ),
                              ),
                            ),
                          ],
                          onChanged: (val) {
                            setState(() {
                              _selectedCustomerKey = val;
                              _selectedFarmKey = null;
                              if (val != null) {
                                _expandedCustomerKeys.add(val);
                              }
                            });
                          },
                        ),
                      ),
                      const SizedBox(width: AdminTokens.sp8),
                      Expanded(
                        child: DropdownButtonFormField<String?>(
                          initialValue: availableFarmOptions.any(
                            (f) => f.farmKey == _selectedFarmKey,
                          )
                              ? _selectedFarmKey
                              : null,
                          isExpanded: true,
                          decoration: _filterDropdownDecoration(
                            icon: Icons.agriculture_rounded,
                          ),
                          dropdownColor: AdminTokens.surface,
                          items: [
                            const DropdownMenuItem<String?>(
                              value: null,
                              child: Text(
                                'Tất cả vườn trồng',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 12.5),
                              ),
                            ),
                            ...availableFarmOptions.map(
                              (f) => DropdownMenuItem<String?>(
                                value: f.farmKey,
                                child: Text(
                                  '${f.farmName} (${f.plants.length})',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 12.5),
                                ),
                              ),
                            ),
                          ],
                          onChanged: (val) {
                            setState(() {
                              _selectedFarmKey = val;
                              if (val != null) {
                                _expandedFarmKeys.add(val);
                              }
                            });
                          },
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          if (_availablePlantTypes.isNotEmpty)
            Container(
              width: double.infinity,
              color: AdminTokens.surface,
              padding: const EdgeInsets.fromLTRB(
                AdminTokens.sp16,
                AdminTokens.sp4,
                AdminTokens.sp16,
                AdminTokens.sp12,
              ),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _buildTypeChip(
                      label: 'Tất cả (${_plants.length})',
                      selected: _selectedPlantType == null ||
                          _selectedPlantType!.isEmpty,
                      onSelected: () {
                        setState(() => _selectedPlantType = null);
                      },
                    ),
                    const SizedBox(width: AdminTokens.sp8),
                    ..._availablePlantTypes.map((type) {
                      final isSelected = _selectedPlantType != null &&
                          normalizePlantTypeLabel(_selectedPlantType!)
                                  .toLowerCase() ==
                              type.toLowerCase();
                      return Padding(
                        padding: const EdgeInsets.only(right: AdminTokens.sp8),
                        child: _buildTypeChip(
                          label: type,
                          selected: isSelected,
                          onSelected: () {
                            setState(() {
                              _selectedPlantType = isSelected ? null : type;
                            });
                          },
                        ),
                      );
                    }),
                  ],
                ),
              ),
            ),
          const Divider(height: 1, thickness: 1, color: AdminTokens.border),
          Expanded(
            child: _isLoading
                ? const LoadingIndicator(
                    message: 'Đang tải danh sách cây trồng...',
                  )
                : (_errorMessage != null && _plants.isEmpty)
                    ? LucianErrorState(
                        message: _errorMessage!,
                        onRetry: _loadPlants,
                      )
                    : filtered.isEmpty
                        ? LucianEmptyState(
                            icon: Icons.eco_outlined,
                            title: 'Không có cây trồng phù hợp',
                            subtitle: _hasActiveFilters
                                ? 'Thử xóa bộ lọc khách hàng, vườn, giống cây hoặc từ khóa tìm kiếm.'
                                : 'Chưa có cây trồng nào được đăng ký trong hệ thống.',
                            actionLabel:
                                _hasActiveFilters ? 'Xóa bộ lọc' : 'Tải lại',
                            actionIcon: _hasActiveFilters
                                ? Icons.filter_alt_off_rounded
                                : Icons.refresh_rounded,
                            onAction: () {
                              if (_hasActiveFilters) {
                                _clearAllFilters();
                              } else {
                                _loadPlants();
                              }
                            },
                          )
                        : RefreshIndicator(
                            color: AdminTokens.brand,
                            onRefresh: _loadPlants,
                            child: _viewModeIndex == 0
                                ? _buildCustomerGroupedList(
                                    filteredCustomerGroups,
                                  )
                                : (_viewModeIndex == 1
                                    ? _buildFarmGroupedList(filteredFarmGroups)
                                    : _buildFlatPlantList(filtered, farmById)),
                          ),
          ),
        ],
      ),
    );
  }

  InputDecoration _filterDropdownDecoration({required IconData icon}) {
    return InputDecoration(
      isDense: true,
      prefixIcon: Icon(icon, size: 17, color: AdminTokens.inkMuted),
      filled: true,
      fillColor: AdminTokens.surfaceSubtle,
      constraints: const BoxConstraints(minHeight: AdminTokens.touchMin),
      contentPadding: const EdgeInsets.symmetric(
        horizontal: AdminTokens.sp8,
        vertical: 12,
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
        borderSide: const BorderSide(color: AdminTokens.brandDark, width: 1.4),
      ),
    );
  }

  Widget _buildCustomerGroupedList(List<PlantCustomerGroup> groups) {
    return ListView.builder(
      padding: const EdgeInsets.all(AdminTokens.sp16),
      itemCount: groups.length,
      itemBuilder: (context, idx) {
        final group = groups[idx];
        final bool expanded =
            _expandedCustomerKeys.contains(group.customerKey);
        return LucianAccordionCard(
          key: ValueKey('cust-group-${group.customerKey}'),
          badgeLabel: (idx + 1).toString().padLeft(2, '0'),
          title: group.customerName,
          subtitle:
              '${group.farms.length} vườn · ${group.healthyCount} khỏe${group.watchCount > 0 ? ' · ${group.watchCount} cần theo dõi' : ''}',
          leadingIcon: Icons.person_rounded,
          accentColor: AdminTokens.brandDark,
          softBg: AdminTokens.brandSoft,
          expanded: expanded,
          onToggle: () {
            setState(() {
              if (expanded) {
                _expandedCustomerKeys.remove(group.customerKey);
              } else {
                _expandedCustomerKeys.add(group.customerKey);
              }
            });
          },
          trailingPill: LucianStatusPill(
            label: '${group.totalPlants} cây',
            icon: Icons.eco_rounded,
            color: AdminTokens.brandDark,
            backgroundColor: AdminTokens.brandSoft,
            borderColor: AdminTokens.brandBorder,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (int fIdx = 0; fIdx < group.farms.length; fIdx++) ...[
                if (fIdx > 0) const SizedBox(height: AdminTokens.sp12),
                _buildFarmSectionInsideCustomer(group.farms[fIdx]),
              ],
            ],
          ),
        );
      },
    );
  }

  Widget _buildFarmSectionInsideCustomer(PlantFarmGroup farmGroup) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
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
                Icons.agriculture_rounded,
                size: 16,
                color: AdminTokens.info,
              ),
              const SizedBox(width: AdminTokens.sp8),
              Expanded(
                child: Text(
                  farmGroup.farmName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: AdminTokens.ink,
                  ),
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              Text(
                '${farmGroup.plants.length} cây',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AdminTokens.info,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AdminTokens.sp8),
        _buildPagedGroupPlants(farmGroup),
      ],
    );
  }

  Widget _buildPagedGroupPlants(PlantFarmGroup farmGroup) {
    final pageResult = queryAndPaginate<Plant>(
      items: farmGroup.plants,
      searchFields: (_) => const [],
      page: _groupPlantPages[farmGroup.farmKey] ?? 1,
      pageSize: kDefaultSmartPageSize,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final plant in pageResult.pageItems) _buildCompactPlantTile(plant),
        if (farmGroup.plants.length > kDefaultSmartPageSize)
          SmartPaginationBar(
            pageResult: pageResult,
            onPageChanged: (p) =>
                setState(() => _groupPlantPages[farmGroup.farmKey] = p),
            onViewDetail: () => openSmartListDetailModal<Plant>(
              context: context,
              title: farmGroup.farmName,
              items: farmGroup.plants,
              searchFields: (p) => [p.displayName, p.treeCode, p.plantType, p.plantVariety, p.healthStatus],
              itemBuilder: (_, p) => _buildCompactPlantTile(p),
            ),
          ),
      ],
    );
  }

  Widget _buildFarmGroupedList(List<PlantFarmGroup> farmGroups) {
    return ListView.builder(
      padding: const EdgeInsets.all(AdminTokens.sp16),
      itemCount: farmGroups.length,
      itemBuilder: (context, idx) {
        final farmGroup = farmGroups[idx];
        final bool expanded = _expandedFarmKeys.contains(farmGroup.farmKey);
        return LucianAccordionCard(
          key: ValueKey('farm-group-${farmGroup.farmKey}'),
          badgeLabel: (idx + 1).toString().padLeft(2, '0'),
          title: farmGroup.farmName,
          subtitle:
              'Khách hàng: ${farmGroup.customerName} · ${farmGroup.healthyCount} khỏe',
          leadingIcon: Icons.agriculture_rounded,
          accentColor: AdminTokens.info,
          softBg: AdminTokens.infoSoft,
          expanded: expanded,
          onToggle: () {
            setState(() {
              if (expanded) {
                _expandedFarmKeys.remove(farmGroup.farmKey);
              } else {
                _expandedFarmKeys.add(farmGroup.farmKey);
              }
            });
          },
          trailingPill: LucianStatusPill(
            label: '${farmGroup.plants.length} cây',
            icon: Icons.eco_rounded,
            color: AdminTokens.info,
            backgroundColor: AdminTokens.infoSoft,
            borderColor: AdminTokens.infoBorder,
          ),
          child: _buildPagedGroupPlants(farmGroup),
        );
      },
    );
  }

  Widget _buildCompactPlantTile(Plant p) {
    final health = _healthStyle(p.healthStatus);
    return Padding(
      key: ValueKey('compact-plant-${p.id}'),
      padding: const EdgeInsets.only(bottom: AdminTokens.sp8),
      child: Material(
        color: AdminTokens.surfaceSubtle,
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        child: InkWell(
          onTap: () => _showPlantDetailModal(p),
          borderRadius: BorderRadius.circular(AdminTokens.rMd),
          child: Container(
            padding: const EdgeInsets.symmetric(
              horizontal: AdminTokens.sp12,
              vertical: 10,
            ),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(AdminTokens.rMd),
              border: Border.all(color: AdminTokens.border),
            ),
            child: Row(
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: AdminTokens.brandSoft,
                    borderRadius: BorderRadius.circular(AdminTokens.rSm),
                    border: Border.all(color: AdminTokens.brandBorder),
                  ),
                  alignment: Alignment.center,
                  child: const Icon(
                    Icons.eco_rounded,
                    color: AdminTokens.brandDark,
                    size: 18,
                  ),
                ),
                const SizedBox(width: AdminTokens.sp12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        normalizePlantTypeLabel(p.plantType),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: AdminTokens.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Mã: ${(p.treeCode?.trim().isNotEmpty == true) ? p.treeCode : "#${p.id}"} · ${(p.plantAge?.trim().isNotEmpty == true) ? "Tuổi: ${p.plantAge}" : "ID #${p.id}"}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AdminTokens.inkMuted,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: AdminTokens.sp8),
                LucianStatusPill(
                  label: p.healthStatus,
                  icon: health.icon,
                  color: health.color,
                  backgroundColor: health.bg,
                  borderColor: health.border,
                ),
                const SizedBox(width: 4),
                const Icon(
                  Icons.chevron_right_rounded,
                  size: 18,
                  color: AdminTokens.inkSubtle,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildFlatPlantList(List<Plant> filtered, Map<int, Farm> farmById) {
    final pageResult = queryAndPaginate<Plant>(
      items: filtered,
      searchFields: (_) => const [],
      page: _flatPage,
      pageSize: kDefaultSmartPageSize,
    );
    return Column(
      children: [
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.all(AdminTokens.sp16),
            itemCount: pageResult.pageItems.length,
            itemBuilder: (context, idx) {
              final p = pageResult.pageItems[idx];
        final health = _healthStyle(p.healthStatus);
        final owner = resolvePlantOwnership(p, farmById);

        return Padding(
          key: ValueKey(p.id),
          padding: const EdgeInsets.only(bottom: AdminTokens.sp12),
          child: Material(
            color: AdminTokens.surface,
            borderRadius: BorderRadius.circular(AdminTokens.rLg),
            child: InkWell(
              onTap: () => _showPlantDetailModal(p),
              borderRadius: BorderRadius.circular(AdminTokens.rLg),
              child: Container(
                padding: const EdgeInsets.all(AdminTokens.sp16),
                decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                            color: AdminTokens.brandSoft,
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                            border: Border.all(color: AdminTokens.brandBorder),
                          ),
                          alignment: Alignment.center,
                          child: const Icon(
                            Icons.eco_rounded,
                            color: AdminTokens.brandDark,
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: AdminTokens.sp12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                normalizePlantTypeLabel(p.plantType),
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
                                'Mã: ${(p.treeCode?.trim().isNotEmpty == true) ? p.treeCode : "#${p.id}"} · ${(p.plantAge?.trim().isNotEmpty == true) ? "Tuổi: ${p.plantAge}" : "ID #${p.id}"}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: AdminTokens.inkMuted,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${owner.customerName} · ${owner.farmName}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AdminTokens.inkSubtle,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: AdminTokens.sp8),
                        LucianStatusPill(
                          label: p.healthStatus,
                          icon: health.icon,
                          color: health.color,
                          backgroundColor: health.bg,
                          borderColor: health.border,
                        ),
                      ],
                    ),
                    const SizedBox(height: AdminTokens.sp12),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        onPressed: () => _showPlantDetailModal(p),
                        icon: const Icon(Icons.analytics_outlined, size: 17),
                        label: const Text(
                          'Chi tiết 4 Tabs',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AdminTokens.brandDark,
                          backgroundColor: AdminTokens.brandSoft,
                          side: const BorderSide(color: AdminTokens.brandBorder),
                          minimumSize: const Size(0, AdminTokens.touchMin),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          ),
                          textStyle: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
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
            pageResult: pageResult,
            onPageChanged: (p) => setState(() => _flatPage = p),
          ),
        ),
      ],
    );
  }

  Widget _buildTypeChip({
    required String label,
    required bool selected,
    required VoidCallback onSelected,
  }) {
    return ChoiceChip(
      label: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
      ),
      selected: selected,
      onSelected: (_) => onSelected(),
      showCheckmark: false,
      materialTapTargetSize: MaterialTapTargetSize.padded,
      selectedColor: AdminTokens.brandSoft,
      backgroundColor: AdminTokens.surfaceMuted,
      side: BorderSide(
        color: selected ? AdminTokens.brandBorder : AdminTokens.border,
        width: 1,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AdminTokens.rFull),
      ),
      labelStyle: TextStyle(
        color: selected ? AdminTokens.brandDark : AdminTokens.inkMuted,
        fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
        fontSize: 12.5,
      ),
      padding: const EdgeInsets.symmetric(
        horizontal: AdminTokens.sp12,
        vertical: AdminTokens.sp8,
      ),
    );
  }
}

class _AdminPlantDetailSheet extends StatefulWidget {
  final Plant plant;
  final String resolvedCustomerName;
  final String resolvedFarmName;
  final ApiService apiService;

  const _AdminPlantDetailSheet({
    required this.plant,
    required this.resolvedCustomerName,
    required this.resolvedFarmName,
    required this.apiService,
  });

  @override
  State<_AdminPlantDetailSheet> createState() => _AdminPlantDetailSheetState();
}

class _AdminPlantDetailSheetState extends State<_AdminPlantDetailSheet> {
  bool _isLoading = true;
  String? _error;
  Map<String, dynamic>? _detail;

  @override
  void initState() {
    super.initState();
    _loadDetail();
  }

  Future<void> _loadDetail() async {
    if (!mounted) return;
    setState(() {
      _isLoading = true;
      _error = null;
    });
    final data = await widget.apiService.fetchPlantDetail(widget.plant.id);
    if (!mounted) return;
    if (data == null) {
      setState(() {
        _isLoading = false;
        _error = 'Không tải được dữ liệu chi tiết cây #${widget.plant.id}.';
      });
      return;
    }
    setState(() {
      _detail = data;
      _isLoading = false;
    });
  }

  String _pickText(List<dynamic> candidates, {String fallback = 'Chưa cập nhật'}) {
    for (final c in candidates) {
      if (c == null) continue;
      final s = c.toString().trim();
      if (s.isNotEmpty) return s;
    }
    return fallback;
  }

  String _formatDate(dynamic raw) {
    final s = (raw ?? '').toString().trim();
    if (s.isEmpty) return '—';
    return s.length >= 10 ? s.substring(0, 10) : s;
  }

  void _openMediaPreview(Map<String, dynamic> item) {
    final url = (item['url'] ?? '').toString();
    final caption = (item['caption'] ?? '').toString();
    final uploadedAt = _formatDate(item['uploaded_at']);
    final isVideo = item['media_type'] == 'video';

    showDialog<void>(
      context: context,
      builder: (dlgCtx) => Dialog(
        backgroundColor: AdminTokens.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AdminTokens.rXl),
        ),
        child: Padding(
          padding: const EdgeInsets.all(AdminTokens.sp12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      caption.isNotEmpty ? caption : 'Media cây trồng',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AdminTokens.ink,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Đóng',
                    onPressed: () => Navigator.pop(dlgCtx),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              const SizedBox(height: AdminTokens.sp8),
              ClipRRect(
                borderRadius: BorderRadius.circular(AdminTokens.rMd),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 360),
                  child: isVideo
                      ? Container(
                          height: 220,
                          color: AdminTokens.surfaceMuted,
                          alignment: Alignment.center,
                          child: const Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.play_circle_outline_rounded,
                                size: 48,
                                color: AdminTokens.brandDark,
                              ),
                              SizedBox(height: 8),
                              Text(
                                'Tệp video canh tác',
                                style: TextStyle(
                                  fontWeight: FontWeight.w600,
                                  color: AdminTokens.inkSecondary,
                                ),
                              ),
                            ],
                          ),
                        )
                      : InteractiveViewer(
                          child: AdminMediaImage(
                            url: url,
                            fit: BoxFit.contain,
                            errorWidget: Container(
                              height: 200,
                              color: AdminTokens.surfaceMuted,
                              alignment: Alignment.center,
                              child: const Icon(
                                Icons.broken_image_outlined,
                                size: 40,
                                color: AdminTokens.inkSubtle,
                              ),
                            ),
                          ),
                        ),
                ),
              ),
              const SizedBox(height: AdminTokens.sp8),
              Text(
                'Nguồn: ${item['source'] ?? 'Thư viện'} · Ngày: $uploadedAt',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  color: AdminTokens.inkMuted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final detail = _detail;
    final attributes = detail != null
        ? extractPlantAttributes(detail)
        : const <({String key, String label, String value})>[];
    final mediaItems = detail != null
        ? extractPlantMediaItems(detail, widget.apiService.resolveMediaUrl)
        : const <Map<String, dynamic>>[];
    final logs = detail != null
        ? extractPlantLogs(detail)
        : const <Map<String, dynamic>>[];

    final String plantType = normalizePlantTypeLabel(
      _pickText([detail?['plant_type'], widget.plant.plantType], fallback: 'Cây trồng'),
    );
    final String treeCode = _pickText(
      [detail?['tree_code'], widget.plant.treeCode],
      fallback: '#${widget.plant.id}',
    );
    final String variety = _pickText(
      [detail?['plant_variety'], widget.plant.plantVariety],
      fallback: '',
    );
    final String healthStatus = _pickText(
      [detail?['health_status'], widget.plant.healthStatus],
      fallback: AppConcepts.healthGood,
    );
    final bool isWatch = AppConcepts.isSickOrWatch(healthStatus);

    return DefaultTabController(
      length: 4,
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.85,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AdminTokens.sp16,
            AdminTokens.sp12,
            AdminTokens.sp16,
            AdminTokens.sp16,
          ),
          child: Column(
            children: [
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: AdminTokens.borderStrong,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              const SizedBox(height: AdminTokens.sp12),
              Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: AdminTokens.brandSoft,
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                      border: Border.all(color: AdminTokens.brandBorder),
                    ),
                    alignment: Alignment.center,
                    child: const Icon(
                      Icons.eco_rounded,
                      color: AdminTokens.brandDark,
                      size: 22,
                    ),
                  ),
                  const SizedBox(width: AdminTokens.sp12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          plantType,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 16.5,
                            color: AdminTokens.ink,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          variety.isNotEmpty
                              ? 'Mã: $treeCode · Giống: $variety'
                              : 'Mã cây: $treeCode · ID #${widget.plant.id}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AdminTokens.inkMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: AdminTokens.sp8),
                  LucianStatusPill(
                    label: healthStatus,
                    icon: isWatch
                        ? Icons.warning_amber_rounded
                        : Icons.check_circle_rounded,
                    color: isWatch ? AdminTokens.warning : AdminTokens.brandDark,
                    backgroundColor:
                        isWatch ? AdminTokens.warningSoft : AdminTokens.brandSoft,
                    borderColor: isWatch
                        ? AdminTokens.warningBorder
                        : AdminTokens.brandBorder,
                  ),
                  IconButton(
                    tooltip: 'Làm mới',
                    onPressed: _isLoading ? null : _loadDetail,
                    icon: const Icon(Icons.refresh_rounded, size: 20),
                  ),
                ],
              ),
              const SizedBox(height: AdminTokens.sp12),
              TabBar(
                labelColor: AdminTokens.brandDark,
                unselectedLabelColor: AdminTokens.inkMuted,
                indicatorColor: AdminTokens.brand,
                indicatorWeight: 2.5,
                labelPadding: const EdgeInsets.symmetric(horizontal: 4),
                labelStyle: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                ),
                tabs: [
                  const Tab(text: 'Thông tin'),
                  Tab(
                    text: attributes.isNotEmpty
                        ? 'Thuộc tính (${attributes.length})'
                        : 'Thuộc tính',
                  ),
                  Tab(
                    text: mediaItems.isNotEmpty
                        ? 'Media (${mediaItems.length})'
                        : 'Media',
                  ),
                  Tab(
                    text: logs.isNotEmpty
                        ? 'Nhật ký (${logs.length})'
                        : 'Nhật ký',
                  ),
                ],
              ),
              const Divider(
                height: 1,
                thickness: 1,
                color: AdminTokens.border,
              ),
              Expanded(
                child: _isLoading
                    ? const LoadingIndicator(
                        message: 'Đang tải dữ liệu chi tiết từ máy chủ...',
                      )
                    : _error != null && detail == null
                        ? LucianErrorState(
                            message: _error!,
                            onRetry: _loadDetail,
                          )
                        : TabBarView(
                            children: [
                              _buildInfoTab(
                                detail ?? const <String, dynamic>{},
                                treeCode: treeCode,
                                plantType: plantType,
                                variety: variety,
                                healthStatus: healthStatus,
                              ),
                              _buildAttributesTab(attributes),
                              _buildMediaTab(mediaItems),
                              _buildLogsTab(logs),
                            ],
                          ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildInfoTab(
    Map<String, dynamic> detail, {
    required String treeCode,
    required String plantType,
    required String variety,
    required String healthStatus,
  }) {
    final String age = _pickText([detail['plant_age'], widget.plant.plantAge]);
    final String customer = _pickText([
      detail['owner_name'],
      widget.resolvedCustomerName,
    ]);
    final String ownerPhone = _pickText([detail['owner_phone']], fallback: '');
    final String farmName = _pickText([
      detail['farm_name'],
      widget.resolvedFarmName,
    ]);
    final String plot = _pickText([detail['plot_name'], widget.plant.plotName], fallback: '');
    final String rowNum = _pickText([detail['row_number'], widget.plant.rowNumber], fallback: '');
    final String loc = _pickText([detail['location'], widget.plant.location], fallback: '');
    final String locationLine = [
      if (plot.isNotEmpty) 'Lô $plot',
      if (rowNum.isNotEmpty) 'Hàng $rowNum',
      if (loc.isNotEmpty) loc,
    ].join(' · ');

    final dynamic lat = detail['latitude'] ?? detail['lat'] ?? widget.plant.latitude;
    final dynamic lng = detail['longitude'] ?? detail['lng'] ?? widget.plant.longitude;
    final String gpsText = (lat != null &&
            lng != null &&
            lat.toString().trim().isNotEmpty &&
            lng.toString().trim().isNotEmpty)
        ? '$lat, $lng'
        : 'Chưa định vị GPS';

    final String nfcUid = _pickText(
      [detail['nfc_uid'], widget.plant.nfcUid],
      fallback: 'Chưa gắn thẻ NFC',
    );
    final String schemaName = _pickText([detail['schema_name']], fallback: 'Mặc định');
    final String lastCareType = _pickText([detail['last_care_type']], fallback: '');
    final String lastCareDate = _formatDate(detail['last_care_date']);
    final String lastCareOp = _pickText([detail['last_care_operator']], fallback: '');
    final String lastCareSummary = lastCareType.isNotEmpty
        ? '$lastCareType ($lastCareDate)${lastCareOp.isNotEmpty ? ' · $lastCareOp' : ''}'
        : 'Chưa có nhật ký chăm sóc';

    final rows = <({String label, String value})>[
      (label: 'Mã cây', value: treeCode),
      (label: 'Loại cây', value: plantType),
      (label: 'Giống cây', value: variety.isNotEmpty ? variety : 'Chưa cập nhật'),
      (label: 'Tuổi cây', value: age),
      (label: 'Sức khỏe', value: healthStatus),
      (
        label: 'Khách hàng',
        value: ownerPhone.isNotEmpty ? '$customer ($ownerPhone)' : customer
      ),
      (label: 'Trang trại', value: farmName),
      (label: 'Lô / Vị trí', value: locationLine.isNotEmpty ? locationLine : 'Chưa cập nhật'),
      (label: 'Tọa độ GPS', value: gpsText),
      (label: 'Thẻ NFC', value: nfcUid),
      (label: 'Bộ thuộc tính', value: schemaName),
      (label: 'Chăm sóc gần nhất', value: lastCareSummary),
    ];

    return SingleChildScrollView(
      padding: const EdgeInsets.only(top: AdminTokens.sp12),
      child: Container(
        padding: const EdgeInsets.symmetric(
          horizontal: AdminTokens.sp16,
          vertical: AdminTokens.sp8,
        ),
        decoration: AdminTokens.cardDecoration(
          radius: AdminTokens.rMd,
          withShadow: false,
        ),
        child: Column(
          children: [
            for (int i = 0; i < rows.length; i++) ...[
              if (i > 0) const Divider(height: 1, color: AdminTokens.border),
              _detailRow(rows[i].label, rows[i].value),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildAttributesTab(
    List<({String key, String label, String value})> attributes,
  ) {
    if (attributes.isEmpty) {
      return const LucianEmptyState(
        icon: Icons.tune_rounded,
        title: 'Chưa có thuộc tính đặc thù',
        subtitle:
            'Cây này chưa có dữ liệu schema động hoặc chỉ số sinh học được nhập.',
      );
    }
    return SingleChildScrollView(
      padding: const EdgeInsets.only(top: AdminTokens.sp12),
      child: Container(
        padding: const EdgeInsets.symmetric(
          horizontal: AdminTokens.sp16,
          vertical: AdminTokens.sp8,
        ),
        decoration: AdminTokens.cardDecoration(
          radius: AdminTokens.rMd,
          withShadow: false,
        ),
        child: Column(
          children: [
            for (int i = 0; i < attributes.length; i++) ...[
              if (i > 0) const Divider(height: 1, color: AdminTokens.border),
              _detailRow(attributes[i].label, attributes[i].value),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildMediaTab(List<Map<String, dynamic>> mediaItems) {
    if (mediaItems.isEmpty) {
      return const LucianEmptyState(
        icon: Icons.photo_library_rounded,
        title: 'Chưa có Ảnh / Video',
        subtitle: 'Cây trồng này chưa có tệp ảnh hoặc video canh tác nào.',
      );
    }
    return GridView.builder(
      padding: const EdgeInsets.only(top: AdminTokens.sp12),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: AdminTokens.sp12,
        crossAxisSpacing: AdminTokens.sp12,
        childAspectRatio: 0.92,
      ),
      itemCount: mediaItems.length,
      itemBuilder: (context, idx) {
        final item = mediaItems[idx];
        final url = (item['url'] ?? '').toString();
        final isVideo = item['media_type'] == 'video';
        final caption = (item['caption'] ?? '').toString();
        final dateStr = _formatDate(item['uploaded_at']);

        return Material(
          color: AdminTokens.surface,
          borderRadius: BorderRadius.circular(AdminTokens.rMd),
          child: InkWell(
            onTap: () => _openMediaPreview(item),
            borderRadius: BorderRadius.circular(AdminTokens.rMd),
            child: Container(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(AdminTokens.rMd),
                border: Border.all(color: AdminTokens.border),
              ),
              clipBehavior: Clip.antiAlias,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        if (isVideo)
                          Container(
                            color: AdminTokens.surfaceMuted,
                            alignment: Alignment.center,
                            child: const Icon(
                              Icons.play_circle_filled_rounded,
                              size: 40,
                              color: AdminTokens.brandDark,
                            ),
                          )
                        else
                          AdminMediaImage(
                            url: url,
                            fit: BoxFit.cover,
                            errorWidget: Container(
                              color: AdminTokens.surfaceMuted,
                              alignment: Alignment.center,
                              child: const Icon(
                                Icons.broken_image_outlined,
                                size: 30,
                                color: AdminTokens.inkSubtle,
                              ),
                            ),
                          ),
                        Positioned(
                          top: 6,
                          right: 6,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.65),
                              borderRadius: BorderRadius.circular(4),
                            ),
                            child: Text(
                              isVideo ? 'VIDEO' : (item['source'] ?? 'Ảnh').toString(),
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          caption.isNotEmpty ? caption : 'Ảnh thực địa',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AdminTokens.ink,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          dateStr,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11,
                            color: AdminTokens.inkMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildLogsTab(List<Map<String, dynamic>> logs) {
    if (logs.isEmpty) {
      return const LucianEmptyState(
        icon: Icons.history_edu_rounded,
        title: 'Chưa có nhật ký chăm sóc',
        subtitle:
            'Cây trồng này chưa ghi nhận hoạt động tưới nước, bón phân, phun thuốc hay kiểm tra.',
      );
    }

    double totalInputCost = 0;
    double totalHarvestRevenue = 0;
    for (final log in logs) {
      final fin = extractLogFinanceAndSupply(
        log,
        widget.apiService.resolveMediaUrl,
      );
      totalInputCost += fin.cost;
      totalHarvestRevenue += fin.revenue;
    }

    IconData _supplyIconForType(String logType) {
      final lower = logType.toLowerCase();
      if (lower.contains('tưới')) return Icons.water_drop_outlined;
      if (lower.contains('nhân công')) return Icons.engineering_outlined;
      if (lower.contains('thu hoạch')) return Icons.shopping_basket_outlined;
      return Icons.inventory_2_outlined;
    }

    return Column(
      children: [
        if (totalInputCost > 0 || totalHarvestRevenue > 0)
          Container(
            width: double.infinity,
            margin: const EdgeInsets.only(top: AdminTokens.sp12),
            padding: const EdgeInsets.symmetric(
              horizontal: AdminTokens.sp12,
              vertical: AdminTokens.sp8,
            ),
            decoration: BoxDecoration(
              color: AdminTokens.surfaceSubtle,
              borderRadius: BorderRadius.circular(AdminTokens.rMd),
              border: Border.all(color: AdminTokens.border),
            ),
            child: Wrap(
              spacing: AdminTokens.sp8,
              runSpacing: AdminTokens.sp8,
              children: [
                if (totalInputCost > 0)
                  LucianStatusPill(
                    label: 'Chi phí đầu vào: ${formatVndCurrency(totalInputCost)}',
                    icon: Icons.payments_outlined,
                    color: AdminTokens.warning,
                    backgroundColor: AdminTokens.warningSoft,
                    borderColor: AdminTokens.warningBorder,
                  ),
                if (totalHarvestRevenue > 0)
                  LucianStatusPill(
                    label: 'Thu hoạch: +${formatVndCurrency(totalHarvestRevenue)}',
                    icon: Icons.trending_up_rounded,
                    color: AdminTokens.brandDark,
                    backgroundColor: AdminTokens.brandSoft,
                    borderColor: AdminTokens.brandBorder,
                  ),
              ],
            ),
          ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.only(top: AdminTokens.sp12),
            itemCount: logs.length,
            itemBuilder: (context, idx) {
              final log = logs[idx];
              final String logType =
                  _pickText([log['log_type']], fallback: 'Chăm sóc');
              final String logDate =
                  _formatDate(log['log_date'] ?? log['created_at']);
              final String note = _pickText([log['note']], fallback: '');
              final String operatorName = _pickText(
                [log['operator_name'], log['creator_name'], log['creator_email']],
                fallback: '',
              );
              final fin = extractLogFinanceAndSupply(
                log,
                widget.apiService.resolveMediaUrl,
              );

              final List<String> logMedia = [];
              for (final m in _parseJsonList(log['media_urls'])) {
                final raw = m is Map ? (m['file_url'] ?? m['url']) : m;
                final resolved =
                    widget.apiService.resolveMediaUrl(raw?.toString());
                if (resolved.isNotEmpty) logMedia.add(resolved);
              }

              return Container(
                key: ValueKey('plant-log-${log['id'] ?? idx}'),
                margin: const EdgeInsets.only(bottom: AdminTokens.sp8),
                padding: const EdgeInsets.all(AdminTokens.sp12),
                decoration: AdminTokens.cardDecoration(
                  radius: AdminTokens.rMd,
                  withShadow: false,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        LucianStatusPill(
                          label: logType,
                          icon: Icons.event_note_rounded,
                          color: AdminTokens.brandDark,
                          backgroundColor: AdminTokens.brandSoft,
                          borderColor: AdminTokens.brandBorder,
                        ),
                        const SizedBox(width: AdminTokens.sp8),
                        Expanded(
                          child: Text(
                            logDate,
                            textAlign: TextAlign.right,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AdminTokens.inkMuted,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (fin.materialName.isNotEmpty ||
                        fin.supplyImageUrl.isNotEmpty ||
                        fin.cost > 0 ||
                        fin.revenue > 0) ...[
                      const SizedBox(height: AdminTokens.sp8),
                      Container(
                        padding: const EdgeInsets.all(AdminTokens.sp8),
                        decoration: BoxDecoration(
                          color: AdminTokens.surfaceSubtle,
                          borderRadius: BorderRadius.circular(AdminTokens.rSm),
                          border: Border.all(color: AdminTokens.border),
                        ),
                        child: Row(
                          children: [
                            if (fin.supplyImageUrl.isNotEmpty)
                              InkWell(
                                onTap: () => _openMediaPreview({
                                  'url': fin.supplyImageUrl,
                                  'media_type': 'image',
                                  'caption': fin.materialName.isNotEmpty
                                      ? fin.materialName
                                      : logType,
                                  'uploaded_at': logDate,
                                  'source': 'Vật tư',
                                }),
                                borderRadius:
                                    BorderRadius.circular(AdminTokens.rSm),
                                child: ClipRRect(
                                  borderRadius:
                                      BorderRadius.circular(AdminTokens.rSm),
                                  child: AdminMediaImage(
                                    url: fin.supplyImageUrl,
                                    width: 44,
                                    height: 44,
                                    fit: BoxFit.cover,
                                  ),
                                ),
                              )
                            else
                              Container(
                                width: 40,
                                height: 40,
                                decoration: BoxDecoration(
                                  color: AdminTokens.surface,
                                  borderRadius:
                                      BorderRadius.circular(AdminTokens.rSm),
                                  border:
                                      Border.all(color: AdminTokens.border),
                                ),
                                alignment: Alignment.center,
                                child: Icon(
                                  _supplyIconForType(logType),
                                  size: 19,
                                  color: AdminTokens.inkSecondary,
                                ),
                              ),
                            const SizedBox(width: AdminTokens.sp8),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    fin.materialName.isNotEmpty
                                        ? fin.materialName
                                        : logType,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w700,
                                      color: AdminTokens.ink,
                                    ),
                                  ),
                                  if (fin.detailSummary.isNotEmpty) ...[
                                    const SizedBox(height: 2),
                                    Text(
                                      fin.detailSummary,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 11.5,
                                        color: AdminTokens.inkMuted,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                            if (fin.cost > 0 || fin.revenue > 0) ...[
                              const SizedBox(width: AdminTokens.sp8),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  if (fin.cost > 0)
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AdminTokens.warningSoft,
                                        borderRadius: BorderRadius.circular(
                                          AdminTokens.rSm,
                                        ),
                                        border: Border.all(
                                          color: AdminTokens.warningBorder,
                                        ),
                                      ),
                                      child: Text(
                                        formatVndCurrency(fin.cost),
                                        style: const TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w800,
                                          color: AdminTokens.warning,
                                          fontFeatures: [
                                            FontFeature.tabularFigures(),
                                          ],
                                        ),
                                      ),
                                    ),
                                  if (fin.revenue > 0) ...[
                                    if (fin.cost > 0)
                                      const SizedBox(height: 4),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AdminTokens.brandSoft,
                                        borderRadius: BorderRadius.circular(
                                          AdminTokens.rSm,
                                        ),
                                        border: Border.all(
                                          color: AdminTokens.brandBorder,
                                        ),
                                      ),
                                      child: Text(
                                        '+${formatVndCurrency(fin.revenue)}',
                                        style: const TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w800,
                                          color: AdminTokens.brandDark,
                                          fontFeatures: [
                                            FontFeature.tabularFigures(),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                    if (note.isNotEmpty) ...[
                      const SizedBox(height: AdminTokens.sp8),
                      Text(
                        note,
                        style: const TextStyle(
                          fontSize: 13,
                          color: AdminTokens.inkSecondary,
                          height: 1.4,
                        ),
                      ),
                    ],
                    if (operatorName.isNotEmpty) ...[
                      const SizedBox(height: 6),
                      Text(
                        'Thực hiện: $operatorName',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11.5,
                          color: AdminTokens.inkMuted,
                        ),
                      ),
                    ],
                    if (logMedia.isNotEmpty) ...[
                      const SizedBox(height: AdminTokens.sp8),
                      SizedBox(
                        height: 60,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: logMedia.length,
                          separatorBuilder: (_, __) =>
                              const SizedBox(width: 8),
                          itemBuilder: (_, mIdx) {
                            final url = logMedia[mIdx];
                            return InkWell(
                              onTap: () => _openMediaPreview({
                                'url': url,
                                'media_type': 'image',
                                'caption': logType,
                                'uploaded_at': logDate,
                                'source': 'Nhật ký',
                              }),
                              borderRadius:
                                  BorderRadius.circular(AdminTokens.rSm),
                              child: ClipRRect(
                                borderRadius:
                                    BorderRadius.circular(AdminTokens.rSm),
                                child: AdminMediaImage(
                                  url: url,
                                  width: 60,
                                  height: 60,
                                  fit: BoxFit.cover,
                                  errorWidget: Container(
                                    width: 60,
                                    height: 60,
                                    color: AdminTokens.surfaceMuted,
                                    child: const Icon(
                                      Icons.broken_image_outlined,
                                      size: 20,
                                      color: AdminTokens.inkSubtle,
                                    ),
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _detailRow(String label, String val) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AdminTokens.sp8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            flex: 2,
            child: Text(
              label,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: AdminTokens.inkMuted,
                fontSize: 12.5,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
          const SizedBox(width: AdminTokens.sp12),
          Expanded(
            flex: 3,
            child: Text(
              val,
              textAlign: TextAlign.right,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontWeight: FontWeight.w700,
                fontSize: 13,
                color: AdminTokens.ink,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

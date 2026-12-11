import '../../core/state/app_state_and_concepts.dart';
import '../../models/farm.dart';
import '../../models/plant.dart';

const String _kUnassignedCustomer = 'Chưa gán khách hàng';
const String _kUnassignedFarm = 'Chưa gán vườn trồng';

String normalizePlantTypeLabel(String raw) {
  final collapsed = raw.trim().replaceAll(RegExp(r'\s+'), ' ');
  if (collapsed.isEmpty) return '';
  return collapsed.replaceAllMapped(RegExp(r'([^\s])\('), (m) => '${m[1]} (');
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

  int get healthyCount => plants.where((p) => !AppConcepts.isSickOrWatch(p.healthStatus)).length;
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

({String customerKey, String customerName, String farmKey, String farmName}) resolvePlantOwnership(
  Plant plant,
  Map<int, Farm> farmById,
) {
  final farm = plant.farmId != null ? farmById[plant.farmId] : null;
  final farmName = (farm?.name.trim().isNotEmpty == true)
      ? farm!.name.trim()
      : ((plant.farmName?.trim().isNotEmpty == true) ? plant.farmName!.trim() : _kUnassignedFarm);
  final farmKey = plant.farmId != null ? 'id:${plant.farmId}' : 'name:${farmName.toLowerCase()}';
  final owner = (farm?.ownerName ?? '').trim();
  final customerName = owner.isNotEmpty ? owner : _kUnassignedCustomer;
  final customerKey = owner.isNotEmpty
      ? (farm?.userId != null ? 'uid:${farm!.userId}' : 'name:${owner.toLowerCase()}')
      : 'unassigned';
  return (customerKey: customerKey, customerName: customerName, farmKey: farmKey, farmName: farmName);
}

List<PlantCustomerGroup> groupPlantsByCustomerAndFarm({required List<Plant> plants, required List<Farm> farms}) {
  final farmById = <int, Farm>{for (final f in farms) f.id: f};
  final byCustomer = <String, ({String name, Map<String, ({int? farmId, String farmName, List<Plant> list})> farms})>{};

  for (final plant in plants) {
    final owner = resolvePlantOwnership(plant, farmById);
    final custBucket = byCustomer.putIfAbsent(owner.customerKey, () => (name: owner.customerName, farms: {}));
    final farmBucket = custBucket.farms.putIfAbsent(owner.farmKey, () => (farmId: plant.farmId, farmName: owner.farmName, list: []));
    farmBucket.list.add(plant);
  }

  final groups = <PlantCustomerGroup>[];
  for (final entry in byCustomer.entries) {
    final farmGroups = entry.value.farms.entries
        .map((fe) => PlantFarmGroup(
              farmKey: fe.key,
              farmId: fe.value.farmId,
              farmName: fe.value.farmName,
              customerKey: entry.key,
              customerName: entry.value.name,
              plants: fe.value.list,
            ))
        .toList()
      ..sort((a, b) {
        final byCount = b.plants.length.compareTo(a.plants.length);
        return byCount != 0 ? byCount : a.farmName.toLowerCase().compareTo(b.farmName.toLowerCase());
      });
    groups.add(PlantCustomerGroup(customerKey: entry.key, customerName: entry.value.name, farms: farmGroups));
  }

  groups.sort((a, b) {
    if (a.customerKey == 'unassigned' && b.customerKey != 'unassigned') return 1;
    if (b.customerKey == 'unassigned' && a.customerKey != 'unassigned') return -1;
    final byCount = b.totalPlants.compareTo(a.totalPlants);
    return byCount != 0 ? byCount : a.customerName.toLowerCase().compareTo(b.customerName.toLowerCase());
  });
  return groups;
}

List<PlantFarmGroup> groupPlantsByFarm({required List<Plant> plants, required List<Farm> farms}) {
  final allFarms = groupPlantsByCustomerAndFarm(plants: plants, farms: farms).expand((c) => c.farms).toList()
    ..sort((a, b) {
      if (a.farmName == _kUnassignedFarm && b.farmName != _kUnassignedFarm) return 1;
      if (b.farmName == _kUnassignedFarm && a.farmName != _kUnassignedFarm) return -1;
      final byCount = b.plants.length.compareTo(a.plants.length);
      return byCount != 0 ? byCount : a.farmName.toLowerCase().compareTo(b.farmName.toLowerCase());
    });
  return allFarms;
}

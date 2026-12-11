import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/smart_list_controls.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/plant.dart';
import '../../utils/smart_list_engine.dart';
import 'admin_plant_card.dart';
import 'admin_plant_models.dart';

class AdminPlantCustomerGroupedList extends StatelessWidget {
  final List<PlantCustomerGroup> groups;
  final Set<String> expandedCustomerKeys;
  final Map<String, int> groupPlantPages;
  final ValueChanged<String> onToggleCustomer;
  final void Function(String farmKey, int page) onGroupPageChanged;
  final ValueChanged<Plant> onOpenPlant;

  const AdminPlantCustomerGroupedList({
    super.key,
    required this.groups,
    required this.expandedCustomerKeys,
    required this.groupPlantPages,
    required this.onToggleCustomer,
    required this.onGroupPageChanged,
    required this.onOpenPlant,
  });

  @override
  Widget build(BuildContext context) {
    return ListView.builder(
      padding: const EdgeInsets.all(AdminTokens.sp16),
      itemCount: groups.length,
      itemBuilder: (_, idx) {
        final g = groups[idx];
        return RepaintBoundary(
          child: LucianAccordionCard(
            key: ValueKey('cust-group-${g.customerKey}'),
            badgeLabel: (idx + 1).toString().padLeft(2, '0'),
            title: g.customerName,
            subtitle: '${g.farms.length} vườn · ${g.healthyCount} khỏe${g.watchCount > 0 ? ' · ${g.watchCount} cần theo dõi' : ''}',
            leadingIcon: Icons.person_rounded,
            accentColor: AdminTokens.brandDark,
            softBg: AdminTokens.brandSoft,
            expanded: expandedCustomerKeys.contains(g.customerKey),
            onToggle: () => onToggleCustomer(g.customerKey),
            trailingPill: LucianStatusPill(label: '${g.totalPlants} cây', icon: Icons.eco_rounded, color: AdminTokens.brandDark, backgroundColor: AdminTokens.brandSoft, borderColor: AdminTokens.brandBorder),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (int fIdx = 0; fIdx < g.farms.length; fIdx++) ...[
                  if (fIdx > 0) const SizedBox(height: AdminTokens.sp12),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12, vertical: AdminTokens.sp8),
                    decoration: BoxDecoration(color: AdminTokens.surfaceSubtle, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
                    child: Row(children: [
                      const Icon(Icons.agriculture_rounded, size: 16, color: AdminTokens.info),
                      const SizedBox(width: AdminTokens.sp8),
                      Expanded(child: Text(g.farms[fIdx].farmName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AdminTokens.ink))),
                      const SizedBox(width: AdminTokens.sp8),
                      Text('${g.farms[fIdx].plants.length} cây', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AdminTokens.info, fontFeatures: [FontFeature.tabularFigures()])),
                    ]),
                  ),
                  const SizedBox(height: AdminTokens.sp8),
                  AdminPagedGroupPlants(farmGroup: g.farms[fIdx], page: groupPlantPages[g.farms[fIdx].farmKey] ?? 1, onPageChanged: (p) => onGroupPageChanged(g.farms[fIdx].farmKey, p), onOpenPlant: onOpenPlant),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}

class AdminPlantFarmGroupedList extends StatelessWidget {
  final List<PlantFarmGroup> farmGroups;
  final Set<String> expandedFarmKeys;
  final Map<String, int> groupPlantPages;
  final ValueChanged<String> onToggleFarm;
  final void Function(String farmKey, int page) onGroupPageChanged;
  final ValueChanged<Plant> onOpenPlant;

  const AdminPlantFarmGroupedList({
    super.key,
    required this.farmGroups,
    required this.expandedFarmKeys,
    required this.groupPlantPages,
    required this.onToggleFarm,
    required this.onGroupPageChanged,
    required this.onOpenPlant,
  });

  @override
  Widget build(BuildContext context) {
    return ListView.builder(
      padding: const EdgeInsets.all(AdminTokens.sp16),
      itemCount: farmGroups.length,
      itemBuilder: (_, idx) {
        final fg = farmGroups[idx];
        return RepaintBoundary(
          child: LucianAccordionCard(
            key: ValueKey('farm-group-${fg.farmKey}'),
            badgeLabel: (idx + 1).toString().padLeft(2, '0'),
            title: fg.farmName,
            subtitle: 'Khách hàng: ${fg.customerName} · ${fg.healthyCount} khỏe',
            leadingIcon: Icons.agriculture_rounded,
            accentColor: AdminTokens.info,
            softBg: AdminTokens.infoSoft,
            expanded: expandedFarmKeys.contains(fg.farmKey),
            onToggle: () => onToggleFarm(fg.farmKey),
            trailingPill: LucianStatusPill(label: '${fg.plants.length} cây', icon: Icons.eco_rounded, color: AdminTokens.info, backgroundColor: AdminTokens.infoSoft, borderColor: AdminTokens.infoBorder),
            child: AdminPagedGroupPlants(farmGroup: fg, page: groupPlantPages[fg.farmKey] ?? 1, onPageChanged: (p) => onGroupPageChanged(fg.farmKey, p), onOpenPlant: onOpenPlant),
          ),
        );
      },
    );
  }
}

class AdminPagedGroupPlants extends StatelessWidget {
  final PlantFarmGroup farmGroup;
  final int page;
  final ValueChanged<int> onPageChanged;
  final ValueChanged<Plant> onOpenPlant;

  const AdminPagedGroupPlants({super.key, required this.farmGroup, required this.page, required this.onPageChanged, required this.onOpenPlant});

  @override
  Widget build(BuildContext context) {
    final pageResult = queryAndPaginate<Plant>(items: farmGroup.plants, searchFields: (_) => const [], page: page, pageSize: kDefaultSmartPageSize);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final plant in pageResult.pageItems) AdminCompactPlantTile(key: ValueKey('compact-plant-${plant.id}'), plant: plant, onTap: () => onOpenPlant(plant)),
        if (farmGroup.plants.length > kDefaultSmartPageSize)
          SmartPaginationBar(
            pageResult: pageResult,
            onPageChanged: onPageChanged,
            onViewDetail: () => openSmartListDetailModal<Plant>(
              context: context,
              title: farmGroup.farmName,
              items: farmGroup.plants,
              searchFields: (p) => [p.displayName, p.treeCode, p.plantType, p.plantVariety, p.healthStatus],
              itemBuilder: (_, p) => AdminCompactPlantTile(plant: p, onTap: () => onOpenPlant(p)),
            ),
          ),
      ],
    );
  }
}

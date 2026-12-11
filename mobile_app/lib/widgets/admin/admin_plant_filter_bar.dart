import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'admin_plant_models.dart';

class AdminPlantFilterBar extends StatelessWidget {
  final int viewModeIndex;
  final TextEditingController searchController;
  final String searchQuery;
  final List<PlantCustomerGroup> customerGroups;
  final List<PlantFarmGroup> farmOptions;
  final String? selectedCustomerKey;
  final String? selectedFarmKey;
  final List<String> availablePlantTypes;
  final String? selectedPlantType;
  final int totalPlantsCount;
  final ValueChanged<int> onViewModeChanged;
  final ValueChanged<String> onSearchChanged;
  final VoidCallback onClearSearch;
  final ValueChanged<String?> onCustomerChanged;
  final ValueChanged<String?> onFarmChanged;
  final ValueChanged<String?> onPlantTypeChanged;

  const AdminPlantFilterBar({
    super.key,
    required this.viewModeIndex,
    required this.searchController,
    required this.searchQuery,
    required this.customerGroups,
    required this.farmOptions,
    required this.selectedCustomerKey,
    required this.selectedFarmKey,
    required this.availablePlantTypes,
    required this.selectedPlantType,
    required this.totalPlantsCount,
    required this.onViewModeChanged,
    required this.onSearchChanged,
    required this.onClearSearch,
    required this.onCustomerChanged,
    required this.onFarmChanged,
    required this.onPlantTypeChanged,
  });

  InputDecoration _dropdownDecoration(IconData icon) => InputDecoration(
        isDense: true,
        prefixIcon: Icon(icon, size: 17, color: AdminTokens.inkMuted),
        filled: true,
        fillColor: AdminTokens.surfaceSubtle,
        constraints: const BoxConstraints(minHeight: AdminTokens.touchMin),
        contentPadding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp8, vertical: 12),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.border)),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.border)),
        focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.brandDark, width: 1.4)),
      );

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: Column(
        children: [
          Container(
            color: AdminTokens.surface,
            padding: const EdgeInsets.fromLTRB(AdminTokens.sp16, AdminTokens.sp12, AdminTokens.sp16, AdminTokens.sp8),
            child: Column(
              children: [
                LucianSlidingTabs(
                  tabs: const ['Theo Khách hàng', 'Theo Vườn trồng', 'Tất cả cây'],
                  selectedIndex: viewModeIndex,
                  onChanged: onViewModeChanged,
                ),
                const SizedBox(height: AdminTokens.sp12),
                TextField(
                  controller: searchController,
                  onChanged: onSearchChanged,
                  style: const TextStyle(color: AdminTokens.ink, fontSize: 14, fontWeight: FontWeight.w500),
                  decoration: InputDecoration(
                    hintText: 'Tìm cây, mã cây, vườn hoặc khách hàng...',
                    hintStyle: const TextStyle(color: AdminTokens.inkSubtle, fontSize: 13.5),
                    prefixIcon: const Icon(Icons.search_rounded, size: 20, color: AdminTokens.inkMuted),
                    suffixIcon: searchQuery.isNotEmpty
                        ? IconButton(tooltip: 'Xóa tìm kiếm', icon: const Icon(Icons.close_rounded, size: 18, color: AdminTokens.inkMuted), onPressed: onClearSearch)
                        : null,
                    filled: true,
                    fillColor: AdminTokens.surfaceSubtle,
                    constraints: const BoxConstraints(minHeight: AdminTokens.touchMin),
                    contentPadding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12, vertical: AdminTokens.sp12),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.border)),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.border)),
                    focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd), borderSide: const BorderSide(color: AdminTokens.brand, width: 1.5)),
                  ),
                ),
                if (customerGroups.isNotEmpty || farmOptions.isNotEmpty) ...[
                  const SizedBox(height: AdminTokens.sp8),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String?>(
                          value: customerGroups.any((c) => c.customerKey == selectedCustomerKey) ? selectedCustomerKey : null,
                          isExpanded: true,
                          decoration: _dropdownDecoration(Icons.person_outline_rounded),
                          dropdownColor: AdminTokens.surface,
                          items: [
                            const DropdownMenuItem<String?>(value: null, child: Text('Tất cả khách hàng', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5))),
                            ...customerGroups.map((c) => DropdownMenuItem<String?>(value: c.customerKey, child: Text('${c.customerName} (${c.totalPlants})', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5)))),
                          ],
                          onChanged: onCustomerChanged,
                        ),
                      ),
                      const SizedBox(width: AdminTokens.sp8),
                      Expanded(
                        child: DropdownButtonFormField<String?>(
                          value: farmOptions.any((f) => f.farmKey == selectedFarmKey) ? selectedFarmKey : null,
                          isExpanded: true,
                          decoration: _dropdownDecoration(Icons.agriculture_rounded),
                          dropdownColor: AdminTokens.surface,
                          items: [
                            const DropdownMenuItem<String?>(value: null, child: Text('Tất cả vườn trồng', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5))),
                            ...farmOptions.map((f) => DropdownMenuItem<String?>(value: f.farmKey, child: Text('${f.farmName} (${f.plants.length})', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5)))),
                          ],
                          onChanged: onFarmChanged,
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          if (availablePlantTypes.isNotEmpty)
            Container(
              width: double.infinity,
              color: AdminTokens.surface,
              padding: const EdgeInsets.fromLTRB(AdminTokens.sp16, AdminTokens.sp4, AdminTokens.sp16, AdminTokens.sp12),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _chip('Tất cả ($totalPlantsCount)', selectedPlantType == null || selectedPlantType!.isEmpty, () => onPlantTypeChanged(null)),
                    const SizedBox(width: AdminTokens.sp8),
                    ...availablePlantTypes.map((type) {
                      final sel = selectedPlantType != null && normalizePlantTypeLabel(selectedPlantType!).toLowerCase() == type.toLowerCase();
                      return Padding(padding: const EdgeInsets.only(right: AdminTokens.sp8), child: _chip(type, sel, () => onPlantTypeChanged(sel ? null : type)));
                    }),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _chip(String label, bool selected, VoidCallback onSelected) => ChoiceChip(
        label: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
        selected: selected,
        onSelected: (_) => onSelected(),
        showCheckmark: false,
        materialTapTargetSize: MaterialTapTargetSize.padded,
        selectedColor: AdminTokens.brandSoft,
        backgroundColor: AdminTokens.surfaceMuted,
        side: BorderSide(color: selected ? AdminTokens.brandBorder : AdminTokens.border, width: 1),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rFull)),
        labelStyle: TextStyle(color: selected ? AdminTokens.brandDark : AdminTokens.inkMuted, fontWeight: selected ? FontWeight.w700 : FontWeight.w600, fontSize: 12.5),
        padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12, vertical: AdminTokens.sp8),
      );
}

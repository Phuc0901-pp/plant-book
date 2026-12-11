import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/state/app_state_and_concepts.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/plant.dart';
import 'admin_plant_models.dart';

({IconData icon, Color color, Color bg, Color border}) adminPlantHealthStyle(String status) {
  if (status == AppConcepts.healthGood) {
    return (icon: Icons.check_circle_rounded, color: AdminTokens.brandDark, bg: AdminTokens.brandSoft, border: AdminTokens.brandBorder);
  }
  if (status.trim().toLowerCase().contains('bệnh')) {
    return (icon: Icons.error_rounded, color: AdminTokens.danger, bg: AdminTokens.dangerSoft, border: AdminTokens.dangerBorder);
  }
  if (AppConcepts.isSickOrWatch(status)) {
    return (icon: Icons.warning_amber_rounded, color: AdminTokens.warning, bg: AdminTokens.warningSoft, border: AdminTokens.warningBorder);
  }
  return (icon: Icons.eco_rounded, color: AdminTokens.inkSecondary, bg: AdminTokens.surfaceMuted, border: AdminTokens.border);
}

class AdminCompactPlantTile extends StatelessWidget {
  final Plant plant;
  final VoidCallback onTap;

  const AdminCompactPlantTile({super.key, required this.plant, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final health = adminPlantHealthStyle(plant.healthStatus);
    final code = (plant.treeCode?.trim().isNotEmpty == true) ? plant.treeCode : '#${plant.id}';
    final age = (plant.plantAge?.trim().isNotEmpty == true) ? 'Tuổi: ${plant.plantAge}' : 'ID #${plant.id}';
    return RepaintBoundary(
      child: Padding(
        padding: const EdgeInsets.only(bottom: AdminTokens.sp8),
        child: Material(
          color: AdminTokens.surfaceSubtle,
          borderRadius: BorderRadius.circular(AdminTokens.rMd),
          child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(AdminTokens.rMd),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12, vertical: 10),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
              child: Row(
                children: [
                  Container(
                    width: 36, height: 36,
                    decoration: BoxDecoration(color: AdminTokens.brandSoft, borderRadius: BorderRadius.circular(AdminTokens.rSm), border: Border.all(color: AdminTokens.brandBorder)),
                    alignment: Alignment.center,
                    child: const Icon(Icons.eco_rounded, color: AdminTokens.brandDark, size: 18),
                  ),
                  const SizedBox(width: AdminTokens.sp12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(normalizePlantTypeLabel(plant.plantType), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: AdminTokens.ink)),
                        const SizedBox(height: 2),
                        Text('Mã: $code · $age', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AdminTokens.inkMuted)),
                      ],
                    ),
                  ),
                  const SizedBox(width: AdminTokens.sp8),
                  LucianStatusPill(label: plant.healthStatus, icon: health.icon, color: health.color, backgroundColor: health.bg, borderColor: health.border),
                  const SizedBox(width: 4),
                  const Icon(Icons.chevron_right_rounded, size: 18, color: AdminTokens.inkSubtle),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class AdminFlatPlantCard extends StatelessWidget {
  final Plant plant;
  final String customerName;
  final String farmName;
  final VoidCallback onTap;

  const AdminFlatPlantCard({
    super.key,
    required this.plant,
    required this.customerName,
    required this.farmName,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final health = adminPlantHealthStyle(plant.healthStatus);
    final code = (plant.treeCode?.trim().isNotEmpty == true) ? plant.treeCode : '#${plant.id}';
    final age = (plant.plantAge?.trim().isNotEmpty == true) ? 'Tuổi: ${plant.plantAge}' : 'ID #${plant.id}';
    return RepaintBoundary(
      child: Padding(
        padding: const EdgeInsets.only(bottom: AdminTokens.sp12),
        child: Material(
          color: AdminTokens.surface,
          borderRadius: BorderRadius.circular(AdminTokens.rLg),
          child: InkWell(
            onTap: onTap,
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
                        width: 44, height: 44,
                        decoration: BoxDecoration(color: AdminTokens.brandSoft, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.brandBorder)),
                        alignment: Alignment.center,
                        child: const Icon(Icons.eco_rounded, color: AdminTokens.brandDark, size: 22),
                      ),
                      const SizedBox(width: AdminTokens.sp12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(normalizePlantTypeLabel(plant.plantType), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: AdminTokens.ink)),
                            const SizedBox(height: 2),
                            Text('Mã: $code · $age', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AdminTokens.inkMuted)),
                            const SizedBox(height: 2),
                            Text('$customerName · $farmName', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AdminTokens.inkSubtle)),
                          ],
                        ),
                      ),
                      const SizedBox(width: AdminTokens.sp8),
                      LucianStatusPill(label: plant.healthStatus, icon: health.icon, color: health.color, backgroundColor: health.bg, borderColor: health.border),
                    ],
                  ),
                  const SizedBox(height: AdminTokens.sp12),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      onPressed: onTap,
                      icon: const Icon(Icons.analytics_outlined, size: 17),
                      label: const Text('Chi tiết 4 Tabs', maxLines: 1, overflow: TextOverflow.ellipsis),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AdminTokens.brandDark, backgroundColor: AdminTokens.brandSoft,
                        side: const BorderSide(color: AdminTokens.brandBorder), minimumSize: const Size(0, AdminTokens.touchMin),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rMd)),
                        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

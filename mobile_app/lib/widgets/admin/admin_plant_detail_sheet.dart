import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/state/app_state_and_concepts.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../models/plant.dart';
import '../../services/api_service.dart';
import 'admin_plant_detail_tabs.dart';
import 'admin_plant_extractors.dart';
import 'admin_plant_logs_tab.dart';
import 'admin_plant_media_tab.dart';
import 'admin_plant_models.dart';

class AdminPlantDetailSheet extends StatefulWidget {
  final Plant plant;
  final String resolvedCustomerName;
  final String resolvedFarmName;
  final ApiService apiService;

  const AdminPlantDetailSheet({
    super.key,
    required this.plant,
    required this.resolvedCustomerName,
    required this.resolvedFarmName,
    required this.apiService,
  });

  @override
  State<AdminPlantDetailSheet> createState() => _AdminPlantDetailSheetState();
}

class _AdminPlantDetailSheetState extends State<AdminPlantDetailSheet> {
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
    setState(() { _isLoading = true; _error = null; });
    final data = await widget.apiService.fetchPlantDetail(widget.plant.id);
    if (!mounted) return;
    if (data == null) {
      setState(() { _isLoading = false; _error = 'Không tải được dữ liệu chi tiết cây #${widget.plant.id}.'; });
      return;
    }
    setState(() { _detail = data; _isLoading = false; });
  }

  @override
  Widget build(BuildContext context) {
    final detail = _detail;
    final attributes = detail != null ? extractPlantAttributes(detail) : const <({String key, String label, String value})>[];
    final mediaItems = detail != null ? extractPlantMediaItems(detail, widget.apiService.resolveMediaUrl) : const <Map<String, dynamic>>[];
    final logs = detail != null ? extractPlantLogs(detail) : const <Map<String, dynamic>>[];
    final plantType = normalizePlantTypeLabel(pickPlantText([detail?['plant_type'], widget.plant.plantType], fallback: 'Cây trồng'));
    final treeCode = pickPlantText([detail?['tree_code'], widget.plant.treeCode], fallback: '#${widget.plant.id}');
    final variety = pickPlantText([detail?['plant_variety'], widget.plant.plantVariety], fallback: '');
    final healthStatus = pickPlantText([detail?['health_status'], widget.plant.healthStatus], fallback: AppConcepts.healthGood);
    final isWatch = AppConcepts.isSickOrWatch(healthStatus);

    return DefaultTabController(
      length: 4,
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.85,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(AdminTokens.sp16, AdminTokens.sp12, AdminTokens.sp16, AdminTokens.sp16),
          child: Column(
            children: [
              Container(width: 40, height: 4, decoration: BoxDecoration(color: AdminTokens.borderStrong, borderRadius: BorderRadius.circular(2))),
              const SizedBox(height: AdminTokens.sp12),
              Row(children: [
                Container(width: 44, height: 44, decoration: BoxDecoration(color: AdminTokens.brandSoft, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.brandBorder)), alignment: Alignment.center, child: const Icon(Icons.eco_rounded, color: AdminTokens.brandDark, size: 22)),
                const SizedBox(width: AdminTokens.sp12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(plantType, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16.5, color: AdminTokens.ink)),
                  const SizedBox(height: 2),
                  Text(variety.isNotEmpty ? 'Mã: $treeCode · Giống: $variety' : 'Mã cây: $treeCode · ID #${widget.plant.id}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AdminTokens.inkMuted)),
                ])),
                const SizedBox(width: AdminTokens.sp8),
                LucianStatusPill(label: healthStatus, icon: isWatch ? Icons.warning_amber_rounded : Icons.check_circle_rounded, color: isWatch ? AdminTokens.warning : AdminTokens.brandDark, backgroundColor: isWatch ? AdminTokens.warningSoft : AdminTokens.brandSoft, borderColor: isWatch ? AdminTokens.warningBorder : AdminTokens.brandBorder),
                IconButton(tooltip: 'Làm mới', onPressed: _isLoading ? null : _loadDetail, icon: const Icon(Icons.refresh_rounded, size: 20)),
              ]),
              const SizedBox(height: AdminTokens.sp12),
              TabBar(
                labelColor: AdminTokens.brandDark, unselectedLabelColor: AdminTokens.inkMuted, indicatorColor: AdminTokens.brand, indicatorWeight: 2.5,
                labelPadding: const EdgeInsets.symmetric(horizontal: 4),
                labelStyle: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
                tabs: [
                  const Tab(text: 'Thông tin'),
                  Tab(text: attributes.isNotEmpty ? 'Thuộc tính (${attributes.length})' : 'Thuộc tính'),
                  Tab(text: mediaItems.isNotEmpty ? 'Media (${mediaItems.length})' : 'Media'),
                  Tab(text: logs.isNotEmpty ? 'Nhật ký (${logs.length})' : 'Nhật ký'),
                ],
              ),
              const Divider(height: 1, thickness: 1, color: AdminTokens.border),
              Expanded(
                child: _isLoading
                    ? const LoadingIndicator(message: 'Đang tải dữ liệu chi tiết từ máy chủ...')
                    : _error != null && detail == null
                        ? LucianErrorState(message: _error!, onRetry: _loadDetail)
                        : TabBarView(children: [
                            AdminPlantInfoTab(detail: detail ?? const {}, plant: widget.plant, resolvedCustomerName: widget.resolvedCustomerName, resolvedFarmName: widget.resolvedFarmName, treeCode: treeCode, plantType: plantType, variety: variety, healthStatus: healthStatus),
                            AdminPlantAttributesTab(attributes: attributes),
                            AdminPlantMediaTab(mediaItems: mediaItems),
                            AdminPlantLogsTab(logs: logs, apiService: widget.apiService),
                          ]),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

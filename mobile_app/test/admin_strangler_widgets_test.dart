import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/models/plant.dart';
import 'package:mobile_app/services/api_service.dart';
import 'package:mobile_app/widgets/admin/admin_device_filters.dart';
import 'package:mobile_app/widgets/admin/admin_iot_inspect_card.dart';
import 'package:mobile_app/widgets/admin/admin_iot_module_card.dart';
import 'package:mobile_app/widgets/admin/admin_plant_card.dart';
import 'package:mobile_app/widgets/admin/admin_plant_filter_bar.dart';
import 'package:mobile_app/widgets/admin/admin_plant_logs_tab.dart';
import 'package:mobile_app/widgets/admin/admin_plant_models.dart';

void main() {
  Future<void> setPhoneSize(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
  }

  testWidgets('Admin device strangler widgets render at 390x844 with 0 overflow', (tester) async {
    await setPhoneSize(tester);
    final errors = <FlutterErrorDetails>[];
    final prev = FlutterError.onError;
    FlutterError.onError = errors.add;
    addTearDown(() => FlutterError.onError = prev);

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ListView(
            children: [
              AdminDeviceFiltersHeader(totalCount: 3, activeCount: 2, selectedTabIndex: 0, onTabChanged: (_) {}),
              AdminIotModuleCard(
                mod: const {
                  'id': 7, 'http_method': 'GET', 'is_active': true, 'poll_interval_sec': 300, 'last_sync_status': 'HTTP 200',
                  'chart_config': [{'metric_key': 'soil_moisture_10cm', 'show_in_kpi': true, 'show_in_table': true, 'chart_type': 'line'}],
                },
                name: 'Trạm EcoFarm #07',
                farmCustomer: 'Vườn Sầu Riêng · Nguyễn Văn A',
                apiUrl: 'https://iot.example.com/api/v1/telemetry',
                uidCount: 18,
                onTest: () {}, onEdit: () {}, onToggleActive: () {}, onDelete: () {},
              ),
              AdminIotInspectPreviewCard(
                inspectResult: const {'success': true, 'http_status': 200, 'latency_ms': 42, 'response_kind': 'JSON', 'preview_metrics_count': 1},
                previewReadings: const [{'metric_key': 'soil_moisture_10cm', 'label': 'Độ ẩm đất 10cm', 'value': 64.5, 'unit': '%'}],
                totalRawCount: 1, visibleCount: 1, showAll: false, onToggleShowAll: () {},
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pump();

    expect(find.text('Trạm EcoFarm #07'), findsOneWidget);
    expect(find.text('18 UID gắn kết'), findsOneWidget);
    expect(find.text('HTTP 200 · 42ms'), findsOneWidget);
    expect(errors.where((e) => e.toString().contains('overflowed')), isEmpty);
  });

  testWidgets('Admin plant strangler widgets render at 390x844 with 0 overflow', (tester) async {
    await setPhoneSize(tester);
    final errors = <FlutterErrorDetails>[];
    final prev = FlutterError.onError;
    FlutterError.onError = errors.add;
    addTearDown(() => FlutterError.onError = prev);

    final searchCtrl = TextEditingController();
    addTearDown(searchCtrl.dispose);

    final samplePlant = Plant(
      id: 42, plantType: 'Sầu riêng Ri6', healthStatus: 'Tốt', farmId: 1,
      treeCode: 'SR-042', plantAge: '6 năm', plantVariety: 'Ri6', farmName: 'Vườn Đông Nai',
    );
    const farmGroup = PlantFarmGroup(
      farmKey: 'id:1', farmId: 1, farmName: 'Vườn Đông Nai',
      customerKey: 'uid:1', customerName: 'Nguyễn Văn A', plants: [],
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              AdminPlantFilterBar(
                viewModeIndex: 0, searchController: searchCtrl, searchQuery: '',
                customerGroups: const [PlantCustomerGroup(customerKey: 'uid:1', customerName: 'Nguyễn Văn A', farms: [farmGroup])],
                farmOptions: const [farmGroup], selectedCustomerKey: null, selectedFarmKey: null,
                availablePlantTypes: const ['Sầu riêng Ri6'], selectedPlantType: null, totalPlantsCount: 1,
                onViewModeChanged: (_) {}, onSearchChanged: (_) {}, onClearSearch: () {},
                onCustomerChanged: (_) {}, onFarmChanged: (_) {}, onPlantTypeChanged: (_) {},
              ),
              Expanded(
                child: ListView(
                  children: [
                    AdminFlatPlantCard(plant: samplePlant, customerName: 'Nguyễn Văn A', farmName: 'Vườn Đông Nai', onTap: () {}),
                    AdminCompactPlantTile(plant: samplePlant, onTap: () {}),
                    SizedBox(
                      height: 220,
                      child: AdminPlantLogsTab(
                        apiService: ApiService(),
                        logs: const [{'id': 1, 'log_type': 'Bón phân', 'log_date': '2026-12-09', 'note': 'Bón hữu cơ', 'material_name': 'NPK 20-20-15', 'cost': 250000}],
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
    await tester.pump();

    expect(find.text('Sầu riêng Ri6'), findsWidgets);
    expect(find.text('Chi tiết 4 Tabs'), findsOneWidget);
    expect(find.text('NPK 20-20-15'), findsOneWidget);
    expect(errors.where((e) => e.toString().contains('overflowed')), isEmpty);
  });
}

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/components/admin/admin_ui_kit.dart';
import 'package:mobile_app/components/admin_drawer.dart';
import 'package:mobile_app/core/theme/admin_design_tokens.dart';
import 'package:mobile_app/models/farm.dart';
import 'package:mobile_app/models/plant.dart';
import 'package:mobile_app/pages/admin/admin_device_page.dart';
import 'package:mobile_app/pages/admin/admin_nfc_inventory_page.dart';
import 'package:mobile_app/pages/admin/admin_plant_page.dart';
import 'package:mobile_app/pages/admin/admin_user_page.dart';
import 'package:mobile_app/services/api_service.dart';

void main() {
  group('Admin Light Enterprise UI & Lucian Kit (390x844)', () {
    testWidgets('AdminScaffold + LucianMetricCard + LucianSlidingTabs + LucianStatusPill render cleanly with 0 overflow', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      int selectedTab = 0;

      await tester.pumpWidget(
        MaterialApp(
          home: StatefulBuilder(
            builder: (context, setState) {
              return AdminScaffold(
                title: 'Bảng điều khiển Quản trị Hệ thống AgTech',
                subtitle: 'TanBao VietGAP • Live Console',
                activeRoute: 'dashboard',
                onRefresh: () {},
                body: ListView(
                  padding: const EdgeInsets.all(AdminTokens.sp16),
                  children: [
                    LucianSlidingTabs(
                      tabs: const ['Tổng quan', 'Giống cây', 'Công cụ Quản trị'],
                      selectedIndex: selectedTab,
                      onChanged: (idx) => setState(() => selectedTab = idx),
                    ),
                    const SizedBox(height: AdminTokens.sp16),
                    Row(
                      children: const [
                        Expanded(
                          child: LucianMetricCard(
                            label: 'Tổng Cây Trồng',
                            value: 1248,
                            unit: 'cây',
                            icon: Icons.park_rounded,
                            subtitle: 'Đang theo dõi VietGAP',
                          ),
                        ),
                        SizedBox(width: AdminTokens.sp12),
                        Expanded(
                          child: LucianMetricCard(
                            label: 'Thiết Bị IoT',
                            value: 24,
                            icon: Icons.sensors_rounded,
                            accentColor: AdminTokens.info,
                            subtitle: 'Đang trực tuyến',
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AdminTokens.sp16),
                    Wrap(
                      spacing: AdminTokens.sp8,
                      runSpacing: AdminTokens.sp8,
                      children: const [
                        LucianStatusPill(
                          label: 'Đạt chuẩn VietGAP',
                          icon: Icons.verified_rounded,
                        ),
                        LucianStatusPill(
                          label: 'Cảnh báo độ ẩm',
                          icon: Icons.warning_amber_rounded,
                          color: AdminTokens.warning,
                        ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text('Tổng Cây Trồng'), findsOneWidget);
      expect(find.text('1248'), findsOneWidget);
      expect(find.text('Đạt chuẩn VietGAP'), findsOneWidget);

      await tester.tap(find.text('Giống cây'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });

    testWidgets('LucianEmptyState & LucianErrorState render and trigger callbacks', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      bool actionTapped = false;
      bool retryTapped = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            backgroundColor: AdminTokens.pageBg,
            body: Column(
              children: [
                Expanded(
                  child: LucianEmptyState(
                    title: 'Chưa có dữ liệu',
                    subtitle: 'Vui lòng thêm mới bản ghi.',
                    actionLabel: 'Thêm mới',
                    onAction: () => actionTapped = true,
                  ),
                ),
                Expanded(
                  child: LucianErrorState(
                    message: 'Mất kết nối máy chủ.',
                    onRetry: () => retryTapped = true,
                  ),
                ),
              ],
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();
      await tester.tap(find.text('Thêm mới'));
      await tester.tap(find.text('Thử lại'));
      expect(actionTapped, isTrue);
      expect(retryTapped, isTrue);
    });

    testWidgets('AdminDrawer renders bright white enterprise navigation routes cleanly', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: AdminDrawer(activeRoute: 'dashboard'),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text('TANBAO AgTech'), findsOneWidget);
      expect(find.text('Dashboard Tổng quan'), findsOneWidget);
      expect(find.text('Gắn thiết bị IoT'), findsOneWidget);
      expect(find.text('Kho thẻ NFC Trang trại'), findsOneWidget);
      expect(find.text('Đăng xuất Admin'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    test('AdminUserPage.buildUserHierarchyTree sorts Admin -> Parents with Sub-users -> nested sub-users -> standalone', () {
      final raw = [
        {'id': 10, 'full_name': 'Nông dân lẻ', 'role': 'user'},
        {'id': 20, 'full_name': 'Chủ vườn Có Con', 'role': 'user', 'parent_user_id': null},
        {'id': 21, 'full_name': 'Quản lý Vườn A', 'role': 'user', 'parent_user_id': 20, 'sub_role': 'farm_manager'},
        {'id': 1, 'full_name': 'Admin Root', 'role': 'admin'},
        {'id': 22, 'full_name': 'Kỹ thuật Viên B', 'role': 'user', 'parent_user_id': 20, 'sub_role': 'care_worker'},
      ];

      final tree = AdminUserPage.buildUserHierarchyTree(raw);
      expect(tree.length, 5);
      expect(tree[0]['id'], 1);
      expect(tree[0]['_depth'], 0);
      expect(tree[1]['id'], 20);
      expect(tree[1]['_child_count'], 2);
      expect(tree[2]['id'], 21);
      expect(tree[2]['_depth'], 1);
      expect(tree[2]['_parent_name'], 'Chủ vườn Có Con');
      expect(tree[3]['id'], 22);
      expect(tree[3]['_depth'], 1);
      expect(tree[4]['id'], 10);
      expect(tree[4]['_depth'], 0);
    });

    test('ApiService.resolveMediaUrl normalizes relative, absolute, and empty URLs', () {
      final api = ApiService();
      final origin = '${Uri.parse(api.baseUrl).scheme}://${Uri.parse(api.baseUrl).host}${Uri.parse(api.baseUrl).hasPort ? ':${Uri.parse(api.baseUrl).port}' : ''}';
      expect(api.resolveMediaUrl('/assets/uploads/npk.jpg'), '$origin/assets/uploads/npk.jpg');
      expect(api.resolveMediaUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
      expect(api.resolveMediaUrl(''), '');
      expect(api.resolveMediaUrl(null), '');
    });

    test('IoT config helpers merge iso_schema + preview_readings and build sanitized chart_config payload', () {
      final saved = parseSavedIotChartConfig([
        {
          'metric_key': 'air_temp',
          'label_vi': 'Nhiệt độ không khí',
          'iso_group': 'atmosphere',
          'show_in_kpi': true,
          'show_in_table': false,
          'chart_type': 'line',
        },
      ]);
      expect(saved.length, 1);

      final merged = mergeDetectedIotFields(
        existing: saved,
        inspectResponse: {
          'iso_schema': {
            'fields': [
              {
                'metric_key': 'air_temp',
                'iso_group': 'atmosphere',
                'unit': '°C',
                'sample_value': 29.4,
                'suggested_chart_type': 'columnline',
                'suggested_show_in_kpi': true,
                'suggested_show_in_table': true,
              },
              {
                'metric_key': 'soil_moisture',
                'iso_group': 'soil_multidepth',
                'unit': '%',
                'sample_value': 42.1,
                'suggested_chart_type': 'linearea',
                'suggested_show_in_kpi': true,
                'suggested_show_in_table': true,
              },
            ],
          },
        },
      );

      expect(merged.length, 2);
      // Preserves existing user settings for air_temp while updating unit & sampleValue
      expect(merged[0].labelVi, 'Nhiệt độ không khí');
      expect(merged[0].showInTable, isFalse);
      expect(merged[0].chartType, 'line');
      expect(merged[0].sampleValue, 29.4);
      expect(merged[0].unit, '°C');
      // Initializes newly discovered field from suggestions
      expect(merged[1].metricKey, 'soil_moisture');
      expect(merged[1].chartType, 'linearea');

      // Fallback when iso_schema is absent
      final fallback = mergeDetectedIotFields(
        existing: const [],
        inspectResponse: {
          'preview_readings': [
            {'metric_key': 'rain_mm', 'metric_value': 12.5, 'metric_unit': 'mm'},
          ],
        },
      );
      expect(fallback.length, 1);
      expect(fallback[0].metricKey, 'rain_mm');
      expect(fallback[0].sampleValue, 12.5);

      final payload = buildIotChartConfigPayload(merged);
      expect(payload, [
        {
          'metric_key': 'air_temp',
          'chart_type': 'line',
          'iso_group': 'atmosphere',
          'show_in_kpi': true,
          'show_in_table': false,
          'label_vi': 'Nhiệt độ không khí',
        },
        {
          'metric_key': 'soil_moisture',
          'chart_type': 'linearea',
          'iso_group': 'soil_multidepth',
          'show_in_kpi': true,
          'show_in_table': true,
        },
      ]);
    });

    test('IotHeaderRow.toPayload serializes plain key/value, empty key, and keep_existing', () {
      expect(IotHeaderRow(key: '  ', value: 'x').toPayload(), isNull);
      expect(
        IotHeaderRow(key: 'X-Api-Key', value: 'secret123').toPayload(),
        {'key': 'X-Api-Key', 'value': 'secret123'},
      );
      expect(
        IotHeaderRow(key: 'Authorization', keepExisting: true).toPayload(),
        {'key': 'Authorization', 'keep_existing': true},
      );
    });

    test('Plant grouping helpers normalize plant labels and group by customer -> farm', () {
      expect(normalizePlantTypeLabel('Sầu riêng(durian)'), 'Sầu riêng (durian)');
      expect(normalizePlantTypeLabel('  Sầu   riêng (durian) '), 'Sầu riêng (durian)');

      final parsedFarm = Farm.fromJson({
        'id': 1,
        'name': 'Vườn Ri6',
        'user_id': 100,
        'user_name': 'Bùi Quang Sơn',
      });
      expect(parsedFarm.ownerName, 'Bùi Quang Sơn');

      final farms = [
        parsedFarm,
        Farm(id: 2, name: 'Vườn Na', userId: 100, ownerName: 'Bùi Quang Sơn'),
        Farm(id: 3, name: 'Vườn Demo', userId: 200, ownerName: 'Phạm Hoàng A'),
      ];
      final plants = [
        Plant(id: 1, plantType: 'Sầu riêng(durian)', healthStatus: 'Tốt', farmId: 1, farmName: 'Vườn Ri6'),
        Plant(id: 2, plantType: 'Dona', healthStatus: 'Cần theo dõi', farmId: 1, farmName: 'Vườn Ri6'),
        Plant(id: 3, plantType: 'Mushaking', healthStatus: 'Tốt', farmId: 2, farmName: 'Vườn Na'),
        Plant(id: 4, plantType: 'Dona', healthStatus: 'Tốt', farmId: 3, farmName: 'Vườn Demo'),
        Plant(id: 5, plantType: 'Dona', healthStatus: 'Tốt'),
      ];

      final byCustomer = groupPlantsByCustomerAndFarm(plants: plants, farms: farms);
      expect(byCustomer.length, 3);
      expect(byCustomer[0].customerName, 'Bùi Quang Sơn');
      expect(byCustomer[0].totalPlants, 3);
      expect(byCustomer[0].farms.length, 2);
      expect(byCustomer[0].farms[0].farmName, 'Vườn Ri6');
      expect(byCustomer[0].farms[0].plants.length, 2);
      expect(byCustomer[2].customerKey, 'unassigned');

      final byFarm = groupPlantsByFarm(plants: plants, farms: farms);
      expect(byFarm.first.farmName, 'Vườn Ri6');
      expect(byFarm.first.customerName, 'Bùi Quang Sơn');
    });

    testWidgets('LucianAccordionCard toggles cleanly and showLucianDeleteConfirmDialog returns bool at 390x844', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      bool expanded = false;
      bool? dialogResult;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) {
                return ListView(
                  padding: const EdgeInsets.all(AdminTokens.sp16),
                  children: [
                    LucianAccordionCard(
                      badgeLabel: '01',
                      title: 'Bùi Quang Sơn',
                      subtitle: '2 vườn · 3 khỏe',
                      expanded: expanded,
                      onToggle: () => setState(() => expanded = !expanded),
                      trailingPill: const LucianStatusPill(
                        label: '3 cây',
                        icon: Icons.eco_rounded,
                        color: AdminTokens.brandDark,
                      ),
                      child: const Text('Nội dung vườn trồng bên trong'),
                    ),
                    ElevatedButton(
                      onPressed: () async {
                        dialogResult = await showLucianDeleteConfirmDialog(
                          context: context,
                          title: 'Gỡ Module IoT này?',
                          message: 'Xác nhận gỡ thiết bị test.',
                          confirmLabel: 'Gỡ Module',
                        );
                      },
                      child: const Text('Mở xác nhận xóa'),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      );

      await tester.tap(find.text('Bùi Quang Sơn'));
      await tester.pumpAndSettle();
      expect(expanded, isTrue);
      expect(find.text('Nội dung vườn trồng bên trong'), findsOneWidget);

      await tester.tap(find.text('Mở xác nhận xóa'));
      await tester.pumpAndSettle();
      expect(find.text('Gỡ Module IoT này?'), findsOneWidget);
      await tester.tap(find.text('Gỡ Module'));
      await tester.pumpAndSettle();
      expect(dialogResult, isTrue);
      expect(tester.takeException(), isNull);
    });

    test('Plant detail extractors parse schema attributes, biometric metrics, logs, and deduplicated media', () {
      final detail = {
        'id': 42,
        'schema_fields': [
          {'key': 'soil_ph', 'label': 'Độ pH đất', 'unit': 'pH'},
          {'key': 'brix', 'label': 'Độ ngọt Brix'},
        ],
        'data': '{"soil_ph":"6.2","custom_note":"Lô đầu dòng"}',
        'biomass_dbh_cm': 18.5,
        'phi_status': 'An toàn',
        'media': [
          {
            'file_url': '/assets/uploads/tree_42.jpg',
            'media_type': 'image',
            'caption': 'Toàn cảnh cây',
            'uploaded_at': '2026-11-20T08:00:00Z',
          },
        ],
        'logs': [
          {
            'id': 9,
            'log_type': 'Bón phân',
            'log_date': '2026-11-22',
            'note': 'Bón NPK 20-20-15 quanh tán',
            'media_urls': '["/assets/uploads/tree_42.jpg","/assets/uploads/fertilizer.mp4"]',
          },
        ],
      };

      final attrs = extractPlantAttributes(detail);
      expect(attrs.map((a) => '${a.label}: ${a.value}').toList(), [
        'Độ pH đất: 6.2 pH',
        'Độ ngọt Brix: —',
        'custom_note: Lô đầu dòng',
        'Đường kính thân (DBH): 18.5 cm',
        'Trạng thái cách ly (PHI): An toàn',
      ]);

      final media = extractPlantMediaItems(
        detail,
        (url) => url == null || url.isEmpty ? '' : 'http://127.0.0.1:10000$url',
      );
      expect(media.length, 2);
      expect(media[0]['url'], 'http://127.0.0.1:10000/assets/uploads/tree_42.jpg');
      expect(media[0]['media_type'], 'image');
      expect(media[1]['url'], 'http://127.0.0.1:10000/assets/uploads/fertilizer.mp4');
      expect(media[1]['media_type'], 'video');

      final logs = extractPlantLogs(detail);
      expect(logs.length, 1);
      expect(logs[0]['log_type'], 'Bón phân');
    });

    testWidgets('AdminMediaImage decodes inline data:image base64 URIs via Image.memory with 0 exceptions', (tester) async {
      const tinyPngDataUri =
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      final decoded = AdminMediaImage.tryDecodeDataUri(tinyPngDataUri);
      expect(decoded, isNotNull);
      expect(decoded!.isNotEmpty, isTrue);

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: AdminMediaImage(url: tinyPngDataUri, width: 64, height: 64),
          ),
        ),
      );
      expect(find.byType(Image), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    test('Log finance and supply helpers format VND currency and extract cost, revenue & supply image', () {
      expect(formatVndCurrency(125000), '125.000 đ');
      expect(formatVndCurrency(36000000), '36.000.000 đ');

      final careFin = extractLogFinanceAndSupply(
        {
          'log_type': 'Bón phân',
          'cost': 18500,
          'material_name': 'NPK 20-20-15',
          'supply_image_url': '/assets/uploads/npk.jpg',
          'usage_quantity': 0.5,
          'supply_unit': 'kg',
          'details': {'amount': 500, 'unit': 'g', 'method': 'Bón gốc'},
        },
        (u) => u == null || u.isEmpty ? '' : 'http://127.0.0.1:10000$u',
      );
      expect(careFin.cost, 18500);
      expect(careFin.revenue, 0);
      expect(careFin.materialName, 'NPK 20-20-15');
      expect(careFin.supplyImageUrl, 'http://127.0.0.1:10000/assets/uploads/npk.jpg');
      expect(careFin.detailSummary, '0.5 kg · 500 g · Bón gốc');

      final harvestFin = extractLogFinanceAndSupply(
        {
          'log_type': 'Thu hoạch',
          'cost': 0,
          'details': {'amount': 600, 'unit': 'kg', 'total_revenue': 36000000},
        },
        (u) => u ?? '',
      );
      expect(harvestFin.revenue, 36000000);
      expect(harvestFin.cost, 0);
    });

    testWidgets('AdminNfcInventoryPage renders KPIs, farm accordions, customer tabs, and flat tag view with 0 overflow', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final farms = [
        Farm(
          id: 16,
          name: 'Bùi Quang Sơn_Sầu Riêng_330 cây',
          userId: 100,
          ownerName: 'Bùi Quang Sơn',
        ),
        Farm(
          id: 18,
          name: "XÍ NGHIỆP H'LEO",
          userId: 101,
          ownerName: 'THACO AGRIS',
        ),
      ];
      final tagsByFarm = <int, List<Map<String, dynamic>>>{
        16: [
          {
            'id': 1,
            'farm_id': 16,
            'nfc_uid': '04:A1:2B:3C:4D:5E:80',
            'status': 'assigned',
            'plant_id': 10,
            'tree_code': 'S-001',
            'plant_type': 'Sầu riêng',
            'health_status': 'Tốt',
          },
          {
            'id': 2,
            'farm_id': 16,
            'nfc_uid': '04:B2:3C:4D:5E:6F:90',
            'status': 'unassigned',
            'plant_id': null,
          },
        ],
        18: [
          {
            'id': 3,
            'farm_id': 18,
            'nfc_uid': '04:C3:4D:5E:6F:7A:01',
            'status': 'assigned',
            'plant_id': 20,
            'tree_code': 'HL-01',
            'plant_type': 'Dona',
            'health_status': 'Tốt',
          },
        ],
      };

      await tester.pumpWidget(
        MaterialApp(
          home: AdminNfcInventoryPage(
            initialFarms: farms,
            initialTagsByFarm: tagsByFarm,
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text('Kho thẻ NFC Trang trại'), findsOneWidget);
      expect(find.text('Tổng thẻ kho'), findsOneWidget);
      expect(find.text('Bùi Quang Sơn_Sầu Riêng_330 cây'), findsOneWidget);
      expect(find.text('04:A1:2B:3C:4D:5E:80'), findsOneWidget);

      await tester.tap(find.text('Khách hàng'));
      await tester.pumpAndSettle();
      expect(find.text('Bùi Quang Sơn'), findsOneWidget);
      expect(find.text('THACO AGRIS'), findsOneWidget);

      await tester.ensureVisible(find.text('Tất cả thẻ'));
      await tester.tap(find.text('Tất cả thẻ'));
      await tester.pumpAndSettle();
      expect(find.text('04:C3:4D:5E:6F:7A:01'), findsOneWidget);

      expect(tester.takeException(), isNull);
    });
  });
}

import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/pages/alert_rules_page.dart';
import 'package:mobile_app/services/api_service.dart';

http.Response _jsonRes(Map<String, dynamic> body, [int status = 200]) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

void main() {
  setUp(() => ApiService().resetForTesting());
  tearDown(() => ApiService().resetForTesting());

  MockClient mockOwnerClient({void Function(Map<String, dynamic>)? onPostRule}) {
    return MockClient((req) async {
      if (req.method == 'GET' && req.url.path.endsWith('/notifications/rule-sources')) {
        return _jsonRes({
          'success': true,
          'farms': [
            {
              'id': 12,
              'name': 'Vườn Sầu Riêng Ri6',
              'devices': [
                {
                  'id': 'module:7',
                  'source_type': 'iot_module',
                  'name': 'Trạm Cảm biến Đất A1',
                  'status': 'ONLINE',
                  'metrics': [
                    {'metric_key': 'soil_moisture_10cm', 'name': 'Độ ẩm đất tầng 10cm', 'unit': '%'},
                    {'metric_key': 'soil_ph', 'name': 'Độ pH đất', 'unit': 'pH'},
                  ],
                },
              ],
            },
          ],
          'fallback_metrics': [],
        });
      }
      if (req.method == 'GET' && req.url.path.endsWith('/notifications/rules')) {
        return _jsonRes({
          'success': true,
          'rules': [
            {
              'id': 101,
              'farm_id': 12,
              'title': 'Cảnh báo khô hạn',
              'metric_key': 'soil_moisture_10cm',
              'metric_name': 'Độ ẩm đất tầng 10cm',
              'operator': '<',
              'threshold_value': 45,
              'unit': '%',
              'alert_level': 'danger',
              'action_recommendation': 'Tưới bổ sung ngay',
              'is_enabled': true,
            },
          ],
        });
      }
      if (req.method == 'POST' && req.url.path.endsWith('/notifications/rules')) {
        final decoded = jsonDecode(req.body) as Map<String, dynamic>;
        onPostRule?.call(decoded);
        return _jsonRes({
          'success': true,
          'message': 'Đã tạo quy tắc cài đặt thông báo tự động thành công!',
          'rule': {'id': 102, ...decoded},
        });
      }
      return _jsonRes({'error': 'Not found'}, 404);
    });
  }

  testWidgets('Owner sees Tạo quy tắc ngưỡng and real farm/IoT sources', (tester) async {
    ApiService().setTokenForTesting('owner-jwt');
    ApiService().setHttpClientForTesting(mockOwnerClient());

    await tester.pumpWidget(
      const MaterialApp(
        home: AlertRulesPage(initialUserProfile: {'id': 1, 'role': 'user', 'sub_role': 'farm_owner'}),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('create_alert_rule_btn')), findsOneWidget);
    expect(find.text('Tạo quy tắc ngưỡng'), findsOneWidget);
    expect(find.text('Vườn Sầu Riêng Ri6 (1 IoT)'), findsOneWidget);
    expect(find.text('Cảnh báo khô hạn'), findsOneWidget);
    expect(find.byType(Switch), findsOneWidget);
    expect(find.text('Xóa'), findsOneWidget);

    await tester.tap(find.byKey(const Key('create_alert_rule_btn')));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('rule_farm_dropdown')), findsOneWidget);
    expect(find.byKey(const Key('rule_device_dropdown')), findsOneWidget);
    expect(find.textContaining('Trạm Cảm biến Đất A1'), findsWidgets);
  });

  testWidgets('sub_user is blocked from creating, toggling, or deleting rules', (tester) async {
    ApiService().setTokenForTesting('worker-jwt');
    ApiService().setHttpClientForTesting(mockOwnerClient());

    await tester.pumpWidget(
      const MaterialApp(
        home: AlertRulesPage(
          initialUserProfile: {'id': 9, 'role': 'user', 'parent_user_id': 1, 'sub_role': 'care_worker'},
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('sub_user_rbac_banner')), findsOneWidget);
    expect(find.byKey(const Key('create_alert_rule_btn')), findsNothing);
    expect(find.byType(Switch), findsNothing);
    expect(find.text('Xóa'), findsNothing);
    expect(find.text('Cảnh báo khô hạn'), findsOneWidget);
  });

  test('getAlertRuleSources & saveAlertRule serialize and deserialize accurately', () async {
    Map<String, dynamic>? sentPayload;
    final api = ApiService();
    api.setTokenForTesting('owner-jwt');
    api.setHttpClientForTesting(mockOwnerClient(onPostRule: (p) => sentPayload = p));

    final sources = await api.getAlertRuleSources();
    expect(sources['success'], isTrue);
    final farms = sources['farms'] as List<Map<String, dynamic>>;
    expect(farms.length, 1);
    expect(farms.first['name'], 'Vườn Sầu Riêng Ri6');
    final devices = farms.first['devices'] as List<Map<String, dynamic>>;
    expect(devices.first['id'], 'module:7');
    expect((devices.first['metrics'] as List).length, 2);

    final saveRes = await api.saveAlertRule({
      'farm_id': 12,
      'title': 'Cảnh báo pH đất thấp',
      'metric_key': 'soil_ph',
      'operator': '<',
      'threshold_value': 5.5,
      'action_recommendation': 'Bón vôi cải tạo đất',
    });
    expect(saveRes['success'], isTrue);
    expect(sentPayload?['farm_id'], 12);
    expect(sentPayload?['metric_key'], 'soil_ph');
    expect((saveRes['rule'] as Map)['id'], 102);
  });
}

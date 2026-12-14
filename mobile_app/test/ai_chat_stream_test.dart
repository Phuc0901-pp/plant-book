import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/pages/ai_chat_page.dart';
import 'package:mobile_app/services/api_service.dart';

void main() {
  setUp(() => ApiService().resetForTesting());
  tearDown(() => ApiService().resetForTesting());

  test('parseAiSseFrame parses status, delta, done and error frames cleanly', () {
    final statusEv = parseAiSseFrame(
      'event: status\ndata: {"step":"thinking","model":"gemini-3.5-flash-lite"}',
    );
    expect(statusEv, isNotNull);
    expect(statusEv!.type, 'status');
    expect(statusEv.statusLabel, contains('gemini-3.5-flash-lite'));

    final deltaEv = parseAiSseFrame('event: delta\ndata: {"text":"1 + 1 = 2"}');
    expect(deltaEv, isNotNull);
    expect(deltaEv!.type, 'delta');
    expect(deltaEv.text, '1 + 1 = 2');

    final doneEv = parseAiSseFrame(
      'event: done\ndata: {"reply":"Dạ 1+1 bằng 2 ạ","offlineMode":true,"followUpSuggestions":["A","B","C"]}',
    );
    expect(doneEv, isNotNull);
    expect(doneEv!.type, 'done');
    expect(doneEv.offlineMode, isTrue);
    expect(doneEv.followUpSuggestions, ['A', 'B', 'C']);

    final badEv = parseAiSseFrame('event: delta\ndata: {invalid-json');
    expect(badEv, isNull);
  });

  test('streamAiChatMessage emits SSE events and falls back to /api/ai/chat JSON when non-SSE', () async {
    ApiService().setTokenForTesting('mobile-jwt');
    ApiService().setHttpClientForTesting(
      MockClient.streaming((request, bodyStream) async {
        expect(request.url.path.endsWith('/ai/chat/stream'), isTrue);
        final payload =
            'event: status\ndata: {"step":"thinking","model":"gemini-3.5-flash-lite"}\n\n'
            'event: delta\ndata: {"text":"Dạ, "}\n\n'
            'event: delta\ndata: {"text":"1 + 1 = 2 ạ!"}\n\n'
            'event: done\ndata: {"reply":"Dạ, 1 + 1 = 2 ạ!","followUpSuggestions":["Xem vườn","Kiểm tra IoT","Tính liều"]}\n\n';
        return http.StreamedResponse(
          Stream<List<int>>.fromIterable([utf8.encode(payload)]),
          200,
          headers: const {'content-type': 'text/event-stream; charset=utf-8'},
        );
      }),
    );

    final events = await ApiService().streamAiChatMessage('1+1 bằng mấy?').toList();
    expect(events.map((e) => e.type).toList(), ['status', 'delta', 'delta', 'done']);
    expect(events.last.text, 'Dạ, 1 + 1 = 2 ạ!');
    expect(events.last.followUpSuggestions.length, 3);

    ApiService().setHttpClientForTesting(
      MockClient((request) async {
        if (request.url.path.endsWith('/ai/chat/stream')) {
          return http.Response('SSE disabled', 503);
        }
        if (request.url.path.endsWith('/ai/chat')) {
          return http.Response.bytes(
            utf8.encode(jsonEncode({
              'reply': 'Fallback JSON 2',
              'followUpSuggestions': ['Gợi ý 1', 'Gợi ý 2', 'Gợi ý 3'],
              'offlineMode': true,
            })),
            200,
            headers: const {'content-type': 'application/json; charset=utf-8'},
          );
        }
        return http.Response('Not found', 404);
      }),
    );

    final fbEvents = await ApiService().streamAiChatMessage('1+1').toList();
    expect(fbEvents.length, 1);
    expect(fbEvents.first.type, 'done');
    expect(fbEvents.first.text, 'Fallback JSON 2');
    expect(fbEvents.first.followUpSuggestions.length, 3);
  });

  testWidgets('AiChatPage streams response and renders >=48dp followUpSuggestions without overflow on 375x812', (tester) async {
    tester.view.physicalSize = const Size(375, 812);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    ApiService().setTokenForTesting('mobile-jwt');
    ApiService().setHttpClientForTesting(
      MockClient.streaming((request, bodyStream) async {
        final payload =
            'event: status\ndata: {"step":"thinking","model":"gemini-3.5-flash-lite"}\n\n'
            'event: delta\ndata: {"text":"1 + 1 = 2 ạ!"}\n\n'
            'event: done\ndata: {"reply":"1 + 1 = 2 ạ!","followUpSuggestions":["Tổng quan vườn","Cảm biến IoT","Tính liều lượng"]}\n\n';
        return http.StreamedResponse(
          Stream<List<int>>.fromIterable([utf8.encode(payload)]),
          200,
          headers: const {'content-type': 'text/event-stream; charset=utf-8'},
        );
      }),
    );

    await tester.pumpWidget(const MaterialApp(home: AiChatPage()));
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const Key('ai_chat_input')), '1+1 bằng mấy?');
    await tester.tap(find.byKey(const Key('ai_chat_send_button')));
    await tester.pumpAndSettle();

    expect(find.textContaining('1 + 1 = 2'), findsOneWidget);
    final chipsBar = find.byKey(const Key('ai_followup_chips_bar'));
    expect(chipsBar, findsOneWidget);

    final chipButtons = find.descendant(
      of: chipsBar,
      matching: find.byType(OutlinedButton),
    );
    expect(chipButtons, findsNWidgets(3));
    for (var i = 0; i < 3; i++) {
      final sz = tester.getSize(chipButtons.at(i));
      expect(sz.height, greaterThanOrEqualTo(48.0));
    }
    expect(tester.takeException(), isNull);
  });
}

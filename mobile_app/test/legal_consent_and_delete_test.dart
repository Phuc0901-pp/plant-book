import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/pages/legal_document_page.dart';
import 'package:mobile_app/services/api_service.dart';
import 'package:mobile_app/widgets/legal_consent_box.dart';

void main() {
  group('LegalConsentBox', () {
    testWidgets('"Đồng ý tất cả" toggles both checkboxes and individual toggle updates state', (tester) async {
      bool privacy = false;
      bool terms = false;
      LegalDocType? openedDoc;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) => LegalConsentBox(
                agreePrivacy: privacy,
                agreeTerms: terms,
                onChanged: (p, t) => setState(() {
                  privacy = p;
                  terms = t;
                }),
                onOpenDoc: (doc) => openedDoc = doc,
              ),
            ),
          ),
        ),
      );

      expect(privacy, isFalse);
      expect(terms, isFalse);

      await tester.tap(find.text('Đồng ý tất cả'));
      await tester.pump();
      expect(privacy, isTrue);
      expect(terms, isTrue);

      await tester.tap(find.byKey(const Key('consent_privacy_checkbox')));
      await tester.pump();
      expect(privacy, isFalse);
      expect(terms, isTrue);

      await tester.tap(find.byKey(const Key('consent_terms_checkbox')));
      await tester.pump();
      expect(privacy, isFalse);
      expect(terms, isFalse);

      await tester.tap(find.text('Chính sách Bảo mật'));
      await tester.pump();
      expect(openedDoc, LegalDocType.privacy);

      await tester.tap(find.text('Điều khoản Sử dụng'));
      await tester.pump();
      expect(openedDoc, LegalDocType.terms);
    });
  });

  group('LegalDocumentPage', () {
    testWidgets('renders Privacy Policy (Nghị định 13/2023/NĐ-CP)', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(home: LegalDocumentPage(docType: LegalDocType.privacy)),
      );
      expect(find.text('Chính sách Bảo mật'), findsOneWidget);
      expect(find.textContaining('Nghị định 13/2023/NĐ-CP'), findsWidgets);
      expect(find.text('Xem bản đầy đủ trên Web'), findsOneWidget);
    });

    testWidgets('renders Terms of Service (Điều khoản Sử dụng)', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(home: LegalDocumentPage(docType: LegalDocType.terms)),
      );
      expect(find.text('Điều khoản Sử dụng'), findsOneWidget);
      expect(find.text('Điều khoản Sử dụng Dịch vụ'), findsOneWidget);
      expect(find.text('1. Phạm vi dịch vụ'), findsOneWidget);
    });
  });

  group('ApiService.requestAccountDeletion', () {
    tearDown(() => ApiService().resetForTesting());

    test('posts to /auth/delete-account and returns parsed success response', () async {
      final api = ApiService();
      api.setTokenForTesting('test-jwt');
      api.setHttpClientForTesting(
        MockClient((req) async {
          expect(req.method, 'POST');
          expect(req.url.path, endsWith('/auth/delete-account'));
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          expect(body['password'], 'Secret123');
          expect(body['confirm_text'], 'XOA');
          return http.Response.bytes(
            utf8.encode(jsonEncode({'message': 'Đã xóa tài khoản thành công'})),
            200,
            headers: const {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );

      final res = await api.requestAccountDeletion(
        password: 'Secret123',
        confirmText: 'XOA',
      );
      expect(res['success'], isTrue);
      expect(res['message'], 'Đã xóa tài khoản thành công');
    });
  });
}

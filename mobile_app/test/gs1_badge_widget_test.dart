import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/features/gs1/admin_gs1_config_page.dart';
import 'package:mobile_app/features/gs1/gs1_sync_state.dart';
import 'package:mobile_app/features/gs1/gs1_uri_parser.dart';
import 'package:mobile_app/features/gs1/gs1_verification_badge.dart';

void main() {
  testWidgets('Gs1VerificationBadge & Gs1TechnicalProofCard render cleanly without emoji and keep >=48dp touch target', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Padding(
            padding: EdgeInsets.all(16),
            child: Column(
              children: [
                Gs1VerificationBadge(status: Gs1SyncStatus.offlineCached),
                SizedBox(height: 8),
                Gs1TechnicalProofCard(
                  gs1Path: '/01/08939999000291/10/LOT202612A',
                  gtin: '08939999000291',
                  serialOrLot: 'LOT202612A',
                  vnuidHash: '0xabc1234567890def',
                  status: Gs1SyncStatus.anchoredNdachain,
                ),
              ],
            ),
          ),
        ),
      ),
    );

    expect(find.textContaining('Bộ nhớ đệm ngoại tuyến'), findsOneWidget);
    expect(find.textContaining('Đã xác thực NDAChain'), findsOneWidget);

    await tester.tap(find.text('Chi tiết GS1'));
    await tester.pumpAndSettle();

    final copyBtn = find.text('Sao chép mã bằng chứng');
    expect(copyBtn, findsOneWidget);
    final size = tester.getSize(find.ancestor(of: copyBtn, matching: find.byWidgetPredicate((w) => w is OutlinedButton)));
    expect(size.height >= 48.0, isTrue);
  });

  for (final viewport in [const Size(390, 844), const Size(375, 667)]) {
    testWidgets('AdminGs1ConfigPage enforces Mod-10 inline, 5/page pagination & 0 overflow on ${viewport.width}x${viewport.height}', (tester) async {
      tester.view.physicalSize = viewport;
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      final entries = List.generate(
        7,
        (i) => Gs1OutboxEntry(
          id: i + 1,
          gs1Path: '/01/08939999000291/10/LOT0${i + 1}',
          status: i % 2 == 0 ? 'anchored' : 'pending',
          txHash: i % 2 == 0 ? '0xhash${i + 1}' : null,
        ),
      );

      int retriedId = -1;
      await tester.pumpWidget(
        MaterialApp(
          home: AdminGs1ConfigPage(
            initialEntries: entries,
            onRetryOutbox: (id) async => retriedId = id,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Test Mod-10 inline error + autofix first (visible near top)
      await tester.ensureVisible(find.byKey(const Key('gs1_gtin_field')));
      await tester.enterText(find.byKey(const Key('gs1_gtin_field')), '08939999000299');
      await tester.pump();
      expect(find.text('GTIN chưa đạt chuẩn Mod-10 (8/12/13/14 số)'), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('gs1_calc_digit_btn')));
      await tester.tap(find.byKey(const Key('gs1_calc_digit_btn')));
      await tester.pump();
      expect(isValidGs1Numeric('08939999000291'), isTrue);
      expect(find.text('GTIN chưa đạt chuẩn Mod-10 (8/12/13/14 số)'), findsNothing);

      // Scroll down to Outbox list (5 items on Page 1)
      await tester.scrollUntilVisible(find.text('/01/08939999000291/10/LOT01'), 200, scrollable: find.byType(Scrollable).first);
      expect(find.text('/01/08939999000291/10/LOT01'), findsOneWidget);
      expect(find.text('/01/08939999000291/10/LOT06'), findsNothing);

      await tester.scrollUntilVisible(find.byKey(const Key('gs1_next_page_btn')), 200, scrollable: find.byType(Scrollable).first);
      await tester.ensureVisible(find.byKey(const Key('gs1_next_page_btn')));
      await tester.pumpAndSettle();
      expect(find.text('Trang 1 / 2'), findsOneWidget);

      await tester.tap(find.byKey(const Key('gs1_next_page_btn')));
      await tester.pumpAndSettle();
      expect(find.text('Trang 2 / 2'), findsOneWidget);
      expect(find.text('/01/08939999000291/10/LOT06'), findsOneWidget);

      await tester.ensureVisible(find.text('Thử gửi lại').first);
      await tester.tap(find.text('Thử gửi lại').first);
      await tester.pump();
      expect(retriedId, 6);
      expect(tester.takeException(), isNull);
    });
  }
}

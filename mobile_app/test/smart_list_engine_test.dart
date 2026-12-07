import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/components/smart_list_controls.dart';
import 'package:mobile_app/utils/smart_list_engine.dart';

class _SamplePlant {
  final int id;
  final String code;
  final String type;
  final String health;

  const _SamplePlant(this.id, this.code, this.type, this.health);
}

void main() {
  group('SmartListEngine unit tests', () {
    test('normalizeVietnameseSearch strips Vietnamese diacritics, đ/Đ, case and extra whitespace', () {
      expect(
        normalizeVietnameseSearch('  Sầu Riêng   Đắk Lắk  TỐT  '),
        'sau rieng dak lak tot',
      );
      expect(
        normalizeVietnameseSearch('Bón Phân Hữu Cơ · Đậu Quả'),
        'bon phan huu co · dau qua',
      );
      expect(normalizeVietnameseSearch(''), '');
    });

    test('matchesSmartQuery supports multi-token out-of-order and diacritic-insensitive search', () {
      const fields = ['Cây #005', 'Sầu riêng Dona', 'Cần chú ý'];

      expect(matchesSmartQuery(fields, ''), isTrue);
      expect(matchesSmartQuery(fields, 'sau rieng'), isTrue);
      expect(matchesSmartQuery(fields, 'dona 005'), isTrue);
      expect(matchesSmartQuery(fields, 'chu y 005'), isTrue);
      expect(matchesSmartQuery(fields, 'dona 999'), isFalse);
      expect(matchesSmartQuery([null, '   '], 'abc'), isFalse);
    });

    test('queryAndPaginate handles empty, boundary counts (1, 5, 6, 20), and clamps out-of-range pages', () {
      // Empty list
      final emptyRes = queryAndPaginate<_SamplePlant>(
        items: const [],
        searchFields: (p) => [p.code, p.type],
        page: 3,
      );
      expect(emptyRes.totalItems, 0);
      expect(emptyRes.totalPages, 1);
      expect(emptyRes.currentPage, 1);
      expect(emptyRes.startItemIndex, 0);
      expect(emptyRes.endItemIndex, 0);
      expect(emptyRes.pageItems, isEmpty);
      expect(emptyRes.hasPrev, isFalse);
      expect(emptyRes.hasNext, isFalse);

      // Exactly 5 items -> 1 page
      final five = List.generate(
        5,
        (i) => _SamplePlant(i + 1, '00${i + 1}', 'Sầu riêng', 'Tốt'),
      );
      final fiveRes = queryAndPaginate<_SamplePlant>(
        items: five,
        searchFields: (p) => [p.code],
      );
      expect(fiveRes.totalPages, 1);
      expect(fiveRes.pageItems.length, 5);
      expect(fiveRes.startItemIndex, 1);
      expect(fiveRes.endItemIndex, 5);

      // 6 items -> 2 pages (5 + 1)
      final six = [...five, const _SamplePlant(6, '006', 'Dona', 'Cần chú ý')];
      final sixP2 = queryAndPaginate<_SamplePlant>(
        items: six,
        searchFields: (p) => [p.code],
        page: 2,
      );
      expect(sixP2.totalPages, 2);
      expect(sixP2.currentPage, 2);
      expect(sixP2.startItemIndex, 6);
      expect(sixP2.endItemIndex, 6);
      expect(sixP2.pageItems.map((e) => e.id).toList(), [6]);
      expect(sixP2.hasPrev, isTrue);
      expect(sixP2.hasNext, isFalse);

      // 20 items -> 4 pages of 5 + clamping
      final twenty = List.generate(
        20,
        (i) => _SamplePlant(
          i + 1,
          (i + 1).toString().padLeft(3, '0'),
          i.isEven ? 'Sầu riêng(durian)' : 'Sầu riêng Dona',
          i == 7 || i == 15 ? 'Cần chú ý' : (i == 19 ? 'Bị bệnh' : 'Tốt'),
        ),
      );
      final p0 = queryAndPaginate<_SamplePlant>(
        items: twenty,
        searchFields: (p) => [p.code, p.type],
        page: 0,
      );
      expect(p0.currentPage, 1);
      expect(p0.totalPages, 4);
      expect(p0.pageItems.map((e) => e.id).toList(), [1, 2, 3, 4, 5]);

      final p99 = queryAndPaginate<_SamplePlant>(
        items: twenty,
        searchFields: (p) => [p.code, p.type],
        page: 99,
      );
      expect(p99.currentPage, 4);
      expect(p99.pageItems.map((e) => e.id).toList(), [16, 17, 18, 19, 20]);

      // Shrinking filtered list while page == 4 clamps cleanly to page 1
      final filteredShrink = queryAndPaginate<_SamplePlant>(
        items: twenty,
        query: 'dona',
        filterPredicate: (p) => p.health == 'Cần chú ý',
        searchFields: (p) => [p.code, p.type, p.health],
        page: 4,
      );
      expect(filteredShrink.totalItems, 2);
      expect(filteredShrink.totalPages, 1);
      expect(filteredShrink.currentPage, 1);
      expect(filteredShrink.pageItems.map((e) => e.id).toList(), [8, 16]);
    });

    test('computeSmartFilterCounts computes accurate counts per SmartFilterOption', () {
      const items = [
        _SamplePlant(1, '001', 'Dona', 'Tốt'),
        _SamplePlant(2, '002', 'Dona', 'Cần chú ý'),
        _SamplePlant(3, '003', 'Ri6', 'Tốt'),
        _SamplePlant(4, '004', 'Mushaking', 'Bị bệnh'),
      ];
      final options = [
        SmartFilterOption<_SamplePlant>(
          key: 'all',
          label: 'Tất cả',
          predicate: (_) => true,
        ),
        SmartFilterOption<_SamplePlant>(
          key: 'good',
          label: 'Tốt',
          predicate: (p) => p.health == 'Tốt',
        ),
        SmartFilterOption<_SamplePlant>(
          key: 'watch',
          label: 'Cần chú ý',
          predicate: (p) => p.health == 'Cần chú ý',
        ),
      ];
      expect(computeSmartFilterCounts(items, options), {
        'all': 4,
        'good': 2,
        'watch': 1,
      });
    });
  });

  group('SmartListControls widget tests (390x844)', () {
    testWidgets('SmartSearchFilterBar + SmartPaginationBar search, filter, reset, paginate, and Xem chi tiết with 0 overflow', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final items = List.generate(
        12,
        (i) => _SamplePlant(
          i + 1,
          (i + 1).toString().padLeft(3, '0'),
          i < 6 ? 'Sầu riêng Dona' : 'Sầu riêng Ri6',
          i % 4 == 0 ? 'Cần chú ý' : 'Tốt',
        ),
      );

      final controller = TextEditingController();
      addTearDown(controller.dispose);
      String query = '';
      String filterKey = 'all';
      int page = 1;
      bool detailOpened = false;

      final options = [
        SmartFilterOption<_SamplePlant>(
          key: 'all',
          label: 'Tất cả',
          predicate: (_) => true,
        ),
        SmartFilterOption<_SamplePlant>(
          key: 'good',
          label: 'Tốt',
          predicate: (p) => p.health == 'Tốt',
        ),
        SmartFilterOption<_SamplePlant>(
          key: 'watch',
          label: 'Cần chú ý',
          predicate: (p) => p.health == 'Cần chú ý',
        ),
      ];

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) {
                final counts = computeSmartFilterCounts(items, options);
                final activeOpt =
                    options.where((o) => o.key == filterKey).firstOrNull;
                final pageRes = queryAndPaginate<_SamplePlant>(
                  items: items,
                  query: query,
                  searchFields: (p) => [p.code, p.type, p.health],
                  filterPredicate: activeOpt?.predicate,
                  page: page,
                );

                return Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SmartSearchFilterBar(
                        controller: controller,
                        query: query,
                        hintText: 'Tìm cây...',
                        filters: [
                          for (final o in options)
                            SmartFilterChipItem(
                              key: o.key,
                              label: o.label,
                              count: counts[o.key] ?? 0,
                            ),
                        ],
                        selectedFilterKey: filterKey,
                        onQueryChanged: (val) => setState(() {
                          query = val;
                          page = 1;
                        }),
                        onFilterChanged: (k) => setState(() {
                          filterKey = k;
                          page = 1;
                        }),
                        onReset: () {
                          controller.clear();
                          setState(() {
                            query = '';
                            filterKey = 'all';
                            page = 1;
                          });
                        },
                      ),
                      const SizedBox(height: 8),
                      Expanded(
                        child: ListView(
                          children: [
                            for (final p in pageRes.pageItems)
                              ListTile(
                                title: Text('Cây #${p.code} · ${p.type}'),
                                subtitle: Text(p.health),
                              ),
                          ],
                        ),
                      ),
                      SmartPaginationBar(
                        pageResult: pageRes,
                        onPageChanged: (p) => setState(() => page = p),
                        onViewDetail: () {
                          detailOpened = true;
                          openSmartListDetailModal<_SamplePlant>(
                            context: context,
                            title: 'Chi tiết cây',
                            items: items,
                            filters: options,
                            searchFields: (p) => [p.code, p.type, p.health],
                            itemBuilder: (_, p) => ListTile(
                              title: Text('Modal #${p.code} · ${p.type}'),
                            ),
                          );
                        },
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();
      // Initially shows 5 items (001..005), 3 pages
      expect(find.text('Hiển thị 1–5 / 12'), findsOneWidget);
      expect(find.text('Trang 1/3'), findsOneWidget);
      expect(find.text('Cây #005 · Sầu riêng Dona'), findsOneWidget);
      expect(find.text('Cây #006 · Sầu riêng Dona'), findsNothing);

      // Tap Sau -> page 2 (006..010)
      await tester.tap(find.text('Sau'));
      await tester.pumpAndSettle();
      expect(find.text('Hiển thị 6–10 / 12'), findsOneWidget);
      expect(find.text('Trang 2/3'), findsOneWidget);
      expect(find.text('Cây #006 · Sầu riêng Dona'), findsOneWidget);

      // Filter by Cần chú ý (3 items -> 1 page)
      await tester.ensureVisible(find.text('Cần chú ý (3)'));
      await tester.tap(find.text('Cần chú ý (3)'));
      await tester.pumpAndSettle();
      expect(find.text('Hiển thị 1–3 / 3'), findsOneWidget);
      expect(find.text('Xóa lọc'), findsOneWidget);

      // Reset filter back to 12 items
      await tester.tap(find.text('Xóa lọc'));
      await tester.pumpAndSettle();
      expect(find.text('Hiển thị 1–5 / 12'), findsOneWidget);

      // Diacritic-insensitive search
      await tester.enterText(find.byType(TextField), 'ri6');
      await tester.pumpAndSettle();
      expect(find.text('Hiển thị 1–5 / 6'), findsOneWidget);
      expect(find.text('Trang 1/2'), findsOneWidget);

      // Open Xem chi tiết modal
      await tester.tap(find.text('Xem chi tiết'));
      await tester.pumpAndSettle();
      expect(detailOpened, isTrue);
      expect(find.text('Chi tiết cây (12)'), findsOneWidget);
      expect(find.text('Modal #001 · Sầu riêng Dona'), findsOneWidget);
      expect(find.text('Modal #006 · Sầu riêng Dona'), findsNothing);

      expect(tester.takeException(), isNull);
    });
  });
}

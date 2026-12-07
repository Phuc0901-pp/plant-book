import 'dart:ui';

import 'package:flutter/material.dart';
import '../core/theme/admin_design_tokens.dart';
import '../utils/smart_list_engine.dart';

class SmartFilterChipItem {
  final String key;
  final String label;
  final int count;

  const SmartFilterChipItem({
    required this.key,
    required this.label,
    required this.count,
  });
}

class SmartSearchFilterBar extends StatelessWidget {
  final TextEditingController? controller;
  final String query;
  final ValueChanged<String> onQueryChanged;
  final String hintText;
  final List<SmartFilterChipItem> filters;
  final String selectedFilterKey;
  final ValueChanged<String>? onFilterChanged;
  final VoidCallback? onReset;

  const SmartSearchFilterBar({
    super.key,
    this.controller,
    required this.query,
    required this.onQueryChanged,
    this.hintText = 'Tìm kiếm nhanh (hỗ trợ không dấu)...',
    this.filters = const [],
    this.selectedFilterKey = 'all',
    this.onFilterChanged,
    this.onReset,
  });

  bool get _hasActiveFilter =>
      query.trim().isNotEmpty || selectedFilterKey != 'all';

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(
            controller: controller,
            onChanged: onQueryChanged,
            style: const TextStyle(
              fontSize: 13.5,
              color: AdminTokens.ink,
              fontWeight: FontWeight.w500,
            ),
            decoration: InputDecoration(
              hintText: hintText,
              hintStyle: const TextStyle(
                fontSize: 13,
                color: AdminTokens.inkSubtle,
              ),
              prefixIcon: const Icon(
                Icons.search_rounded,
                size: 20,
                color: AdminTokens.inkMuted,
              ),
              suffixIcon: query.isNotEmpty
                  ? IconButton(
                      tooltip: 'Xóa từ khóa',
                      icon: const Icon(
                        Icons.close_rounded,
                        size: 18,
                        color: AdminTokens.inkMuted,
                      ),
                      onPressed: () {
                        controller?.clear();
                        onQueryChanged('');
                      },
                    )
                  : null,
              filled: true,
              fillColor: AdminTokens.surfaceSubtle,
              isDense: true,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: AdminTokens.sp12,
                vertical: 12,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AdminTokens.rSm),
                borderSide: const BorderSide(color: AdminTokens.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AdminTokens.rSm),
                borderSide: const BorderSide(color: AdminTokens.border),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AdminTokens.rSm),
                borderSide: const BorderSide(
                  color: AdminTokens.brand,
                  width: 1.5,
                ),
              ),
            ),
          ),
          if (filters.isNotEmpty || (_hasActiveFilter && onReset != null)) ...[
            const SizedBox(height: AdminTokens.sp8),
            Row(
              children: [
                if (filters.isNotEmpty)
                  Expanded(
                    child: SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          for (int i = 0; i < filters.length; i++) ...[
                            if (i > 0) const SizedBox(width: 6),
                            _buildFilterPill(filters[i]),
                          ],
                        ],
                      ),
                    ),
                  )
                else
                  const Spacer(),
                if (_hasActiveFilter && onReset != null) ...[
                  const SizedBox(width: 6),
                  TextButton.icon(
                    onPressed: onReset,
                    icon: const Icon(
                      Icons.filter_alt_off_rounded,
                      size: 15,
                      color: AdminTokens.dangerText,
                    ),
                    label: const Text(
                      'Xóa lọc',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AdminTokens.dangerText,
                      ),
                    ),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(48, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                ],
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildFilterPill(SmartFilterChipItem chip) {
    final bool selected = chip.key == selectedFilterKey;
    return Material(
      color: selected ? AdminTokens.brandSoft : AdminTokens.surfaceMuted,
      borderRadius: BorderRadius.circular(AdminTokens.rFull),
      child: InkWell(
        onTap: onFilterChanged == null ? null : () => onFilterChanged!(chip.key),
        borderRadius: BorderRadius.circular(AdminTokens.rFull),
        child: Container(
          constraints: const BoxConstraints(minHeight: 34),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AdminTokens.rFull),
            border: Border.all(
              color: selected ? AdminTokens.brandBorder : AdminTokens.border,
            ),
          ),
          alignment: Alignment.center,
          child: Text(
            '${chip.label} (${chip.count})',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 12,
              fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
              color: selected ? AdminTokens.brandDark : AdminTokens.inkSecondary,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ),
      ),
    );
  }
}

class SmartPaginationBar extends StatelessWidget {
  final SmartPageResult<dynamic> pageResult;
  final ValueChanged<int> onPageChanged;
  final VoidCallback? onViewDetail;
  final String viewDetailLabel;

  const SmartPaginationBar({
    super.key,
    required this.pageResult,
    required this.onPageChanged,
    this.onViewDetail,
    this.viewDetailLabel = 'Xem chi tiết',
  });

  @override
  Widget build(BuildContext context) {
    final String rangeText = pageResult.totalItems == 0
        ? '0 / 0 bản ghi'
        : 'Hiển thị ${pageResult.startItemIndex}–${pageResult.endItemIndex} / ${pageResult.totalItems}';

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AdminTokens.sp12,
        vertical: AdminTokens.sp8,
      ),
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rMd),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  rangeText,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AdminTokens.inkSecondary,
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
              ),
              if (onViewDetail != null) ...[
                const SizedBox(width: AdminTokens.sp8),
                TextButton(
                  onPressed: onViewDetail,
                  style: TextButton.styleFrom(
                    foregroundColor: AdminTokens.brandDark,
                    minimumSize: const Size(48, 36),
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: Text(
                    viewDetailLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ],
          ),
          if (pageResult.totalPages > 1) ...[
            const SizedBox(height: AdminTokens.sp8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _pageButton(
                  label: 'Trước',
                  icon: Icons.chevron_left_rounded,
                  iconFirst: true,
                  enabled: pageResult.hasPrev,
                  onTap: () => onPageChanged(pageResult.currentPage - 1),
                ),
                Flexible(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    child: Text(
                      'Trang ${pageResult.currentPage}/${pageResult.totalPages}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: AdminTokens.ink,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),
                    ),
                  ),
                ),
                _pageButton(
                  label: 'Sau',
                  icon: Icons.chevron_right_rounded,
                  iconFirst: false,
                  enabled: pageResult.hasNext,
                  onTap: () => onPageChanged(pageResult.currentPage + 1),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _pageButton({
    required String label,
    required IconData icon,
    required bool iconFirst,
    required bool enabled,
    required VoidCallback onTap,
  }) {
    return OutlinedButton(
      onPressed: enabled ? onTap : null,
      style: OutlinedButton.styleFrom(
        foregroundColor: AdminTokens.ink,
        disabledForegroundColor: AdminTokens.inkSubtle,
        side: BorderSide(
          color: enabled ? AdminTokens.borderStrong : AdminTokens.border,
        ),
        minimumSize: const Size(48, 36),
        padding: const EdgeInsets.symmetric(horizontal: 10),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AdminTokens.rSm),
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (iconFirst) Icon(icon, size: 17),
          Text(
            label,
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
          ),
          if (!iconFirst) Icon(icon, size: 17),
        ],
      ),
    );
  }
}

Future<void> openSmartListDetailModal<T>({
  required BuildContext context,
  required String title,
  required List<T> items,
  required Iterable<String?> Function(T item) searchFields,
  required Widget Function(BuildContext context, T item) itemBuilder,
  List<SmartFilterOption<T>> filters = const [],
  String hintText = 'Tìm kiếm chi tiết...',
  String initialFilterKey = 'all',
  String initialQuery = '',
}) {
  final controller = TextEditingController(text: initialQuery);
  String query = initialQuery;
  String filterKey = initialFilterKey;
  int page = 1;

  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AdminTokens.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(AdminTokens.rXl)),
    ),
    builder: (sheetCtx) {
      return StatefulBuilder(
        builder: (sheetCtx, setSheetState) {
          final counts = computeSmartFilterCounts<T>(items, filters);
          final chipItems = [
            for (final f in filters)
              SmartFilterChipItem(
                key: f.key,
                label: f.label,
                count: counts[f.key] ?? 0,
              ),
          ];
          final activeOption =
              filters.where((f) => f.key == filterKey).firstOrNull;
          final pageResult = queryAndPaginate<T>(
            items: items,
            query: query,
            searchFields: searchFields,
            filterPredicate: activeOption?.predicate,
            page: page,
            pageSize: kDefaultSmartPageSize,
          );

          return DraggableScrollableSheet(
            expand: false,
            initialChildSize: 0.86,
            minChildSize: 0.55,
            maxChildSize: 0.95,
            builder: (_, scrollController) {
              return SafeArea(
                top: false,
                child: Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AdminTokens.sp16,
                        AdminTokens.sp12,
                        AdminTokens.sp8,
                        AdminTokens.sp8,
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              '$title (${pageResult.totalItems})',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w800,
                                color: AdminTokens.ink,
                              ),
                            ),
                          ),
                          IconButton(
                            tooltip: 'Đóng',
                            icon: const Icon(Icons.close_rounded),
                            onPressed: () => Navigator.pop(sheetCtx),
                          ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: AdminTokens.sp16,
                      ),
                      child: SmartSearchFilterBar(
                        controller: controller,
                        query: query,
                        hintText: hintText,
                        filters: chipItems,
                        selectedFilterKey: filterKey,
                        onQueryChanged: (val) => setSheetState(() {
                          query = val;
                          page = 1;
                        }),
                        onFilterChanged: (k) => setSheetState(() {
                          filterKey = k;
                          page = 1;
                        }),
                        onReset: () {
                          controller.clear();
                          setSheetState(() {
                            query = '';
                            filterKey = 'all';
                            page = 1;
                          });
                        },
                      ),
                    ),
                    const SizedBox(height: AdminTokens.sp8),
                    Expanded(
                      child: pageResult.pageItems.isEmpty
                          ? const Center(
                              child: Text(
                                'Không tìm thấy bản ghi phù hợp.',
                                style: TextStyle(
                                  color: AdminTokens.inkMuted,
                                  fontSize: 13.5,
                                ),
                              ),
                            )
                          : ListView.builder(
                              controller: scrollController,
                              padding: const EdgeInsets.symmetric(
                                horizontal: AdminTokens.sp16,
                                vertical: AdminTokens.sp4,
                              ),
                              itemCount: pageResult.pageItems.length,
                              itemBuilder: (ctx, idx) =>
                                  itemBuilder(ctx, pageResult.pageItems[idx]),
                            ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AdminTokens.sp16,
                        AdminTokens.sp4,
                        AdminTokens.sp16,
                        AdminTokens.sp12,
                      ),
                      child: SmartPaginationBar(
                        pageResult: pageResult,
                        onPageChanged: (p) => setSheetState(() => page = p),
                      ),
                    ),
                  ],
                ),
              );
            },
          );
        },
      );
    },
  ).whenComplete(controller.dispose);
}

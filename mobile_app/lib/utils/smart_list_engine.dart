const int kDefaultSmartPageSize = 5;

const Map<String, String> _vnCharMap = {
  'à': 'a', 'á': 'a', 'ạ': 'a', 'ả': 'a', 'ã': 'a',
  'â': 'a', 'ầ': 'a', 'ấ': 'a', 'ậ': 'a', 'ẩ': 'a', 'ẫ': 'a',
  'ă': 'a', 'ằ': 'a', 'ắ': 'a', 'ặ': 'a', 'ẳ': 'a', 'ẵ': 'a',
  'è': 'e', 'é': 'e', 'ẹ': 'e', 'ẻ': 'e', 'ẽ': 'e',
  'ê': 'e', 'ề': 'e', 'ế': 'e', 'ệ': 'e', 'ể': 'e', 'ễ': 'e',
  'ì': 'i', 'í': 'i', 'ị': 'i', 'ỉ': 'i', 'ĩ': 'i',
  'ò': 'o', 'ó': 'o', 'ọ': 'o', 'ỏ': 'o', 'õ': 'o',
  'ô': 'o', 'ồ': 'o', 'ố': 'o', 'ộ': 'o', 'ổ': 'o', 'ỗ': 'o',
  'ơ': 'o', 'ờ': 'o', 'ớ': 'o', 'ợ': 'o', 'ở': 'o', 'ỡ': 'o',
  'ù': 'u', 'ú': 'u', 'ụ': 'u', 'ủ': 'u', 'ũ': 'u',
  'ư': 'u', 'ừ': 'u', 'ứ': 'u', 'ự': 'u', 'ử': 'u', 'ữ': 'u',
  'ỳ': 'y', 'ý': 'y', 'ỵ': 'y', 'ỷ': 'y', 'ỹ': 'y',
  'đ': 'd',
};

/// Normalizes Vietnamese text for diacritic-insensitive, case-insensitive search.
String normalizeVietnameseSearch(String input) {
  if (input.isEmpty) return '';
  final lower = input.toLowerCase().replaceAll(RegExp(r'[\u0300-\u036f]'), '');
  final buf = StringBuffer();
  for (int i = 0; i < lower.length; i++) {
    final ch = lower[i];
    buf.write(_vnCharMap[ch] ?? ch);
  }
  return buf.toString().replaceAll(RegExp(r'\s+'), ' ').trim();
}

/// Returns true if every whitespace-separated token in [query] matches any field.
bool matchesSmartQuery(Iterable<String?> fields, String query) {
  final normQuery = normalizeVietnameseSearch(query);
  if (normQuery.isEmpty) return true;

  final haystack = fields
      .where((f) => f != null && f.trim().isNotEmpty)
      .map((f) => normalizeVietnameseSearch(f!))
      .join(' ');
  if (haystack.isEmpty) return false;

  final tokens = normQuery.split(' ');
  for (final token in tokens) {
    if (token.isNotEmpty && !haystack.contains(token)) {
      return false;
    }
  }
  return true;
}

class SmartFilterOption<T> {
  final String key;
  final String label;
  final bool Function(T item) predicate;

  const SmartFilterOption({
    required this.key,
    required this.label,
    required this.predicate,
  });
}

class SmartPageResult<T> {
  final List<T> allFiltered;
  final List<T> pageItems;
  final int currentPage;
  final int totalPages;
  final int totalItems;
  final int pageSize;
  final int startItemIndex;
  final int endItemIndex;

  const SmartPageResult({
    required this.allFiltered,
    required this.pageItems,
    required this.currentPage,
    required this.totalPages,
    required this.totalItems,
    required this.pageSize,
    required this.startItemIndex,
    required this.endItemIndex,
  });

  bool get hasPrev => currentPage > 1;
  bool get hasNext => currentPage < totalPages;
}

SmartPageResult<T> queryAndPaginate<T>({
  required List<T> items,
  String query = '',
  required Iterable<String?> Function(T item) searchFields,
  bool Function(T item)? filterPredicate,
  int page = 1,
  int pageSize = kDefaultSmartPageSize,
}) {
  final safePageSize = pageSize < 1 ? kDefaultSmartPageSize : pageSize;
  final normQuery = normalizeVietnameseSearch(query);

  final filtered = items.where((item) {
    if (filterPredicate != null && !filterPredicate(item)) return false;
    if (normQuery.isNotEmpty && !matchesSmartQuery(searchFields(item), normQuery)) {
      return false;
    }
    return true;
  }).toList();

  final totalItems = filtered.length;
  final totalPages = totalItems == 0 ? 1 : ((totalItems - 1) ~/ safePageSize) + 1;
  final currentPage = page.clamp(1, totalPages);
  final startZero = (currentPage - 1) * safePageSize;
  final endZero = (startZero + safePageSize).clamp(0, totalItems);
  final pageItems =
      totalItems == 0 ? <T>[] : filtered.sublist(startZero, endZero);

  return SmartPageResult<T>(
    allFiltered: filtered,
    pageItems: pageItems,
    currentPage: currentPage,
    totalPages: totalPages,
    totalItems: totalItems,
    pageSize: safePageSize,
    startItemIndex: totalItems == 0 ? 0 : startZero + 1,
    endItemIndex: endZero,
  );
}

Map<String, int> computeSmartFilterCounts<T>(
  List<T> items,
  List<SmartFilterOption<T>> options,
) {
  final counts = <String, int>{};
  for (final opt in options) {
    int count = 0;
    for (final item in items) {
      if (opt.predicate(item)) count++;
    }
    counts[opt.key] = count;
  }
  return counts;
}

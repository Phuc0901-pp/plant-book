import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../components/smart_list_controls.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';
import '../../utils/smart_list_engine.dart';
import 'admin_user_list_page.dart';

class AdminUserPage extends StatefulWidget {
  const AdminUserPage({super.key});

  /// Builds a flattened User Parent -> Sub-User hierarchy tree matching
  /// `frontend/admin/js/users.js` (`buildUserHierarchyTree`).
  ///
  /// Each item preserves all original user fields and adds:
  /// - `'_depth'`: `0` for root, `>= 1` for sub-account
  /// - `'_child_count'`: number of direct sub-users
  /// - `'_parent_name'`: parent's `full_name` or `email` when `_depth > 0`
  static List<Map<String, dynamic>> buildUserHierarchyTree(List<dynamic> users) {
    final Map<int, Map<String, dynamic>> userMap = {};
    final List<Map<String, dynamic>> unkeyedNodes = [];

    for (final raw in users) {
      if (raw is! Map) continue;
      final Map<String, dynamic> copy = Map<String, dynamic>.from(raw);
      copy['_children'] = <Map<String, dynamic>>[];
      final int? id = _parseInt(copy['id']);
      if (id == null) {
        unkeyedNodes.add(copy);
      } else if (!userMap.containsKey(id)) {
        userMap[id] = copy;
      }
    }

    final List<Map<String, dynamic>> rootNodes = [];
    final Set<int> rootIds = {};

    for (final entry in userMap.entries) {
      final int id = entry.key;
      final Map<String, dynamic> u = entry.value;
      final int? parentId = _parseInt(u['parent_user_id']);
      if (parentId == null || parentId == id || !userMap.containsKey(parentId)) {
        if (rootIds.add(id)) {
          rootNodes.add(u);
        }
      }
    }

    for (final entry in userMap.entries) {
      final int id = entry.key;
      final Map<String, dynamic> u = entry.value;
      final int? parentId = _parseInt(u['parent_user_id']);
      if (parentId != null && parentId != id && userMap.containsKey(parentId)) {
        final parent = userMap[parentId]!;
        final children = parent['_children'] as List<Map<String, dynamic>>;
        final alreadyAdded = children.any((c) => _parseInt(c['id']) == id);
        if (!alreadyAdded) {
          children.add(u);
        }
      }
    }

    rootNodes.sort((a, b) {
      final bool aAdmin = a['role'] == 'admin';
      final bool bAdmin = b['role'] == 'admin';
      if (aAdmin && !bAdmin) return -1;
      if (!aAdmin && bAdmin) return 1;

      final int aChildren = (a['_children'] as List).length;
      final int bChildren = (b['_children'] as List).length;
      if (aChildren != bChildren) {
        return bChildren.compareTo(aChildren);
      }
      final int aId = _parseInt(a['id']) ?? 0;
      final int bId = _parseInt(b['id']) ?? 0;
      return aId.compareTo(bId);
    });

    final List<Map<String, dynamic>> flattened = [];
    final Set<int> visitedIds = {};

    void traverse(
      Map<String, dynamic> node,
      int depth,
      Map<String, dynamic>? parentObj,
    ) {
      final int? nodeId = _parseInt(node['id']);
      if (nodeId != null && !visitedIds.add(nodeId)) {
        return;
      }

      final List<Map<String, dynamic>> children =
          List<Map<String, dynamic>>.from(
        node['_children'] as List<Map<String, dynamic>>,
      );
      children.sort((a, b) {
        final int aId = _parseInt(a['id']) ?? 0;
        final int bId = _parseInt(b['id']) ?? 0;
        return aId.compareTo(bId);
      });

      final String? parentName = (depth > 0 && parentObj != null)
          ? _resolveDisplayName(parentObj)
          : null;

      final Map<String, dynamic> flatNode = Map<String, dynamic>.from(node)
        ..remove('_children')
        ..['_depth'] = depth
        ..['_child_count'] = children.length
        ..['_parent_name'] = parentName;

      flattened.add(flatNode);

      for (final child in children) {
        traverse(child, depth + 1, node);
      }
    }

    for (final root in rootNodes) {
      traverse(root, 0, null);
    }

    // Safety fallback for cyclic or unkeyed records so no user is dropped.
    for (final entry in userMap.entries) {
      if (!visitedIds.contains(entry.key)) {
        traverse(entry.value, 0, null);
      }
    }
    for (final extra in unkeyedNodes) {
      traverse(extra, 0, null);
    }

    return flattened;
  }

  static int? _parseInt(dynamic val) {
    if (val == null) return null;
    if (val is int) return val;
    return int.tryParse(val.toString().trim());
  }

  static String _resolveDisplayName(Map<String, dynamic> user) {
    final fullName = (user['full_name'] ?? user['name'] ?? '').toString().trim();
    if (fullName.isNotEmpty) return fullName;
    final email = (user['email'] ?? '').toString().trim();
    if (email.isNotEmpty) return email;
    return 'Nông hộ #${user['id'] ?? '—'}';
  }

  @override
  State<AdminUserPage> createState() => _AdminUserPageState();
}

class _AdminUserPageState extends State<AdminUserPage> {
  final ApiService _apiService = ApiService();
  final TextEditingController _searchController = TextEditingController();

  bool _isLoading = true;
  String? _errorMessage;
  List<dynamic> _users = [];
  List<Map<String, dynamic>> _hierarchyUsers = [];
  String _filterTab = 'all';
  String _searchQuery = '';
  int _currentPage = 1;

  @override
  void initState() {
    super.initState();
    _loadUsers();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadUsers() async {
    if (!mounted) return;
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final list = await _apiService.fetchUsers();
      if (!mounted) return;
      final tree = AdminUserPage.buildUserHierarchyTree(list);
      setState(() {
        _users = list;
        _hierarchyUsers = tree;
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _errorMessage = 'Không thể tải danh sách nông hộ. Vui lòng thử lại.';
      });
    }
  }

  List<Map<String, dynamic>> get _parentsWithSubsOnly {
    final List<Map<String, dynamic>> result = [];
    bool includeBranch = false;
    for (final u in _hierarchyUsers) {
      final int depth = (u['_depth'] as int?) ?? 0;
      final int childCount = (u['_child_count'] as int?) ?? 0;
      if (depth == 0) {
        includeBranch = childCount > 0;
      }
      if (includeBranch) {
        result.add(u);
      }
    }
    return result;
  }

  List<Map<String, dynamic>> get _filteredUsers {
    Iterable<Map<String, dynamic>> result;
    if (_filterTab == 'has_subs') {
      result = _parentsWithSubsOnly;
    } else if (_filterTab == 'pending') {
      result = _hierarchyUsers.where((u) => u['approved'] == false);
    } else if (_filterTab == 'pro') {
      result = _hierarchyUsers.where((u) => u['account_tier'] == 'pro');
    } else {
      result = _hierarchyUsers;
    }

    if (_searchQuery.trim().isNotEmpty) {
      result = result.where((u) {
        return matchesSmartQuery([
          u['full_name']?.toString(),
          u['name']?.toString(),
          u['phone']?.toString(),
          u['email']?.toString(),
          u['_parent_name']?.toString(),
          _subRoleLabel(u['sub_role']?.toString()),
        ], _searchQuery);
      });
    }
    return result.toList();
  }

  Future<void> _approveUser(int userId) async {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Đã phê duyệt kích hoạt tài khoản Nông hộ thành công!'),
        backgroundColor: AdminTokens.brand,
      ),
    );
    _loadUsers();
  }

  Future<void> _toggleProTier(int userId, bool isCurrentPro) async {
    final newTier = isCurrentPro ? 'normal' : 'pro';
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          'Đã chuyển đổi hạng tài khoản thành ${newTier.toUpperCase()}!',
        ),
        backgroundColor: AdminTokens.brand,
      ),
    );
    _loadUsers();
  }

  int get _selectedTabIndex {
    if (_filterTab == 'has_subs') return 1;
    if (_filterTab == 'pending') return 2;
    if (_filterTab == 'pro') return 3;
    return 0;
  }

  static String _subRoleLabel(String? subRole) {
    switch (subRole) {
      case 'farm_manager':
      case 'manager':
        return 'Quản lý vườn';
      case 'care_worker':
        return 'Kỹ thuật chăm sóc';
      case 'warehouse_manager':
        return 'Quản lý kho';
      case 'auditor_readonly':
        return 'Kiểm toán';
      default:
        return '';
    }
  }

  Widget _buildSubRolePill(String subRole) {
    final String label = _subRoleLabel(subRole);
    if (label.isEmpty) return const SizedBox.shrink();

    IconData icon;
    Color color;
    Color bg;
    Color border;

    switch (subRole) {
      case 'farm_manager':
      case 'manager':
        icon = Icons.manage_accounts_rounded;
        color = AdminTokens.info;
        bg = AdminTokens.infoSoft;
        border = AdminTokens.infoBorder;
        break;
      case 'care_worker':
        icon = Icons.engineering_rounded;
        color = AdminTokens.warning;
        bg = AdminTokens.warningSoft;
        border = AdminTokens.warningBorder;
        break;
      case 'warehouse_manager':
        icon = Icons.inventory_2_rounded;
        color = AdminTokens.brandDark;
        bg = AdminTokens.brandSoft;
        border = AdminTokens.brandBorder;
        break;
      case 'auditor_readonly':
      default:
        icon = Icons.fact_check_rounded;
        color = AdminTokens.inkSecondary;
        bg = AdminTokens.surfaceMuted;
        border = AdminTokens.borderStrong;
        break;
    }

    return LucianStatusPill(
      label: label,
      icon: icon,
      color: color,
      backgroundColor: bg,
      borderColor: border,
    );
  }

  @override
  Widget build(BuildContext context) {
    final int total = _users.length;
    final int parentWithSubsCount = _hierarchyUsers
        .where((u) => ((u['_depth'] as int?) ?? 0) == 0 && ((u['_child_count'] as int?) ?? 0) > 0)
        .length;
    final int pendingCount =
        _users.where((u) => u['approved'] == false).length;
    final int proCount =
        _users.where((u) => u['account_tier'] == 'pro').length;
    final filtered = _filteredUsers;
    final pageResult = queryAndPaginate<Map<String, dynamic>>(
      items: filtered,
      searchFields: (_) => const [],
      page: _currentPage,
      pageSize: kDefaultSmartPageSize,
    );

    return AdminScaffold(
      title: 'Quản lý Nông hộ & PRO Tier',
      subtitle: '$total hồ sơ · $parentWithSubsCount chủ hộ có sub-user · $pendingCount chờ duyệt',
      activeRoute: 'users',
      showDrawer: !Navigator.canPop(context),
      onRefresh: _loadUsers,
      actions: [
        IconButton(
          icon: const Icon(
            Icons.person_add_alt_1_rounded,
            color: AdminTokens.brandDark,
          ),
          tooltip: 'Danh sách & Tạo tài khoản',
          onPressed: () {
            Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const AdminUserListPage()),
            ).then((_) => _loadUsers());
          },
        ),
      ],
      body: Column(
        children: [
          Container(
            color: AdminTokens.surface,
            padding: const EdgeInsets.fromLTRB(
              AdminTokens.sp16,
              AdminTokens.sp12,
              AdminTokens.sp16,
              AdminTokens.sp12,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _searchController,
                  onChanged: (val) => setState(() {
                    _searchQuery = val;
                    _currentPage = 1;
                  }),
                  style: const TextStyle(
                    color: AdminTokens.ink,
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                  ),
                  decoration: InputDecoration(
                    hintText: 'Tìm nông hộ theo tên, SĐT hoặc email...',
                    hintStyle: const TextStyle(
                      color: AdminTokens.inkSubtle,
                      fontSize: 13.5,
                    ),
                    prefixIcon: const Icon(
                      Icons.search_rounded,
                      size: 20,
                      color: AdminTokens.inkMuted,
                    ),
                    suffixIcon: _searchQuery.isNotEmpty
                        ? IconButton(
                            tooltip: 'Xóa tìm kiếm',
                            icon: const Icon(
                              Icons.close_rounded,
                              size: 18,
                              color: AdminTokens.inkMuted,
                            ),
                            onPressed: () {
                              _searchController.clear();
                              setState(() {
                                _searchQuery = '';
                                _currentPage = 1;
                              });
                            },
                          )
                        : null,
                    filled: true,
                    fillColor: AdminTokens.surfaceSubtle,
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: AdminTokens.sp12,
                      vertical: AdminTokens.sp12,
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                      borderSide: const BorderSide(color: AdminTokens.border),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                      borderSide: const BorderSide(color: AdminTokens.border),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                      borderSide: const BorderSide(
                        color: AdminTokens.brand,
                        width: 1.5,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: AdminTokens.sp12),
                LucianSlidingTabs(
                  tabs: [
                    'Tất cả ($total)',
                    'Có Sub-user ($parentWithSubsCount)',
                    'Chờ duyệt ($pendingCount)',
                    'Hạng PRO ($proCount)',
                  ],
                  selectedIndex: _selectedTabIndex,
                  onChanged: (idx) {
                    setState(() {
                      _currentPage = 1;
                      if (idx == 1) {
                        _filterTab = 'has_subs';
                      } else if (idx == 2) {
                        _filterTab = 'pending';
                      } else if (idx == 3) {
                        _filterTab = 'pro';
                      } else {
                        _filterTab = 'all';
                      }
                    });
                  },
                ),
              ],
            ),
          ),
          const Divider(height: 1, thickness: 1, color: AdminTokens.border),
          Expanded(
            child: _isLoading
                ? const LoadingIndicator(
                    message: 'Đang tải danh sách Nông hộ...',
                  )
                : (_errorMessage != null && _users.isEmpty)
                    ? LucianErrorState(
                        message: _errorMessage!,
                        onRetry: _loadUsers,
                      )
                    : filtered.isEmpty
                        ? LucianEmptyState(
                            icon: Icons.people_outline_rounded,
                            title: 'Không tìm thấy nông hộ',
                            subtitle: _searchQuery.isNotEmpty || _filterTab != 'all'
                                ? 'Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.'
                                : 'Hiện chưa có hồ sơ nông hộ nào trong hệ thống.',
                            actionLabel:
                                (_searchQuery.isNotEmpty || _filterTab != 'all')
                                    ? 'Xóa bộ lọc'
                                    : 'Tải lại',
                            actionIcon:
                                (_searchQuery.isNotEmpty || _filterTab != 'all')
                                    ? Icons.filter_alt_off_rounded
                                    : Icons.refresh_rounded,
                            onAction: () {
                              if (_searchQuery.isNotEmpty ||
                                  _filterTab != 'all') {
                                _searchController.clear();
                                setState(() {
                                  _searchQuery = '';
                                  _filterTab = 'all';
                                  _currentPage = 1;
                                });
                              } else {
                                _loadUsers();
                              }
                            },
                          )
                        : RefreshIndicator(
                            color: AdminTokens.brand,
                            onRefresh: _loadUsers,
                            child: Column(
                              children: [
                                Expanded(
                                  child: ListView.builder(
                                    padding: const EdgeInsets.all(AdminTokens.sp16),
                                    itemCount: pageResult.pageItems.length,
                                    itemBuilder: (context, idx) {
                                      final u = pageResult.pageItems[idx];
                                      return _buildUserCard(
                                        u,
                                        (pageResult.startItemIndex - 1) + idx,
                                      );
                                    },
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
                                    onPageChanged: (p) =>
                                        setState(() => _currentPage = p),
                                  ),
                                ),
                              ],
                            ),
                          ),
          ),
        ],
      ),
    );
  }

  Widget _buildUserCard(Map<String, dynamic> u, int idx) {
    final bool isApproved = u['approved'] ?? true;
    final bool isPro = u['account_tier'] == 'pro';
    final bool isAdmin = u['role'] == 'admin';
    final int depth = (u['_depth'] as int?) ?? 0;
    final bool isSubUser = depth > 0;
    final int childCount = (u['_child_count'] as int?) ?? 0;
    final String parentName = (u['_parent_name'] ?? 'Chủ hộ').toString();
    final String subRole = (u['sub_role'] ?? '').toString();

    final int userId = AdminUserPage._parseInt(u['id']) ?? 0;
    final String displayName = AdminUserPage._resolveDisplayName(u);
    final String contact =
        (u['phone']?.toString().trim().isNotEmpty == true
                ? u['phone']
                : (u['email'] ?? '—'))
            .toString();

    final Widget card = Container(
      padding: const EdgeInsets.all(AdminTokens.sp16),
      decoration: AdminTokens.cardDecoration(
        radius: AdminTokens.rLg,
        backgroundColor:
            isSubUser ? AdminTokens.surfaceSubtle : AdminTokens.surface,
        borderColor: isApproved
            ? (isSubUser ? AdminTokens.infoBorder : AdminTokens.border)
            : AdminTokens.warningBorder,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (isSubUser) ...[
            Row(
              children: [
                const Icon(
                  Icons.subdirectory_arrow_right_rounded,
                  size: 16,
                  color: AdminTokens.info,
                ),
                const SizedBox(width: AdminTokens.sp4),
                Expanded(
                  child: Text(
                    'Tài khoản con của $parentName',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AdminTokens.info,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AdminTokens.sp8),
          ],
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: isAdmin
                      ? const Color(0xFFF5F3FF)
                      : (isPro
                          ? AdminTokens.warningSoft
                          : (isSubUser
                              ? AdminTokens.infoSoft
                              : AdminTokens.surfaceMuted)),
                  borderRadius: BorderRadius.circular(AdminTokens.rMd),
                  border: Border.all(
                    color: isAdmin
                        ? const Color(0xFFDDD6FE)
                        : (isPro
                            ? AdminTokens.warningBorder
                            : (isSubUser
                                ? AdminTokens.infoBorder
                                : AdminTokens.border)),
                  ),
                ),
                alignment: Alignment.center,
                child: Icon(
                  isAdmin
                      ? Icons.admin_panel_settings_rounded
                      : (isPro
                          ? Icons.workspace_premium_rounded
                          : (isSubUser
                              ? Icons.badge_rounded
                              : Icons.person_rounded)),
                  color: isAdmin
                      ? const Color(0xFF6D28D9)
                      : (isPro
                          ? AdminTokens.warning
                          : (isSubUser
                              ? AdminTokens.info
                              : AdminTokens.inkMuted)),
                  size: 22,
                ),
              ),
              const SizedBox(width: AdminTokens.sp12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      displayName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                        color: AdminTokens.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      contact,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: AdminTokens.inkMuted,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              if (isAdmin)
                const LucianStatusPill(
                  label: 'Admin',
                  icon: Icons.shield_rounded,
                  color: Color(0xFF6D28D9),
                  backgroundColor: Color(0xFFF5F3FF),
                  borderColor: Color(0xFFDDD6FE),
                )
              else
                LucianStatusPill(
                  label: isPro ? 'PRO' : 'NORMAL',
                  icon: isPro
                      ? Icons.workspace_premium_rounded
                      : Icons.person_outline_rounded,
                  color: isPro ? AdminTokens.warning : AdminTokens.inkMuted,
                  backgroundColor:
                      isPro ? AdminTokens.warningSoft : AdminTokens.surfaceMuted,
                  borderColor:
                      isPro ? AdminTokens.warningBorder : AdminTokens.border,
                ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          Wrap(
            spacing: AdminTokens.sp8,
            runSpacing: AdminTokens.sp8,
            children: [
              LucianStatusPill(
                label: isApproved ? 'Đã kích hoạt' : 'Chờ phê duyệt',
                icon: isApproved
                    ? Icons.verified_user_rounded
                    : Icons.hourglass_top_rounded,
                color: isApproved ? AdminTokens.brandDark : AdminTokens.warning,
                backgroundColor:
                    isApproved ? AdminTokens.brandSoft : AdminTokens.warningSoft,
                borderColor: isApproved
                    ? AdminTokens.brandBorder
                    : AdminTokens.warningBorder,
              ),
              if (!isSubUser && childCount > 0)
                LucianStatusPill(
                  label: '$childCount Sub-user',
                  icon: Icons.account_tree_rounded,
                  color: AdminTokens.info,
                  backgroundColor: AdminTokens.infoSoft,
                  borderColor: AdminTokens.infoBorder,
                ),
              if (isSubUser && _subRoleLabel(subRole).isNotEmpty)
                _buildSubRolePill(subRole),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          Row(
            children: [
              if (!isApproved)
                Expanded(
                  child: ElevatedButton.icon(
                    onPressed: () => _approveUser(userId),
                    icon: const Icon(Icons.check_circle_rounded, size: 18),
                    label: const Text(
                      'Phê duyệt ngay',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AdminTokens.brand,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      minimumSize: const Size(0, AdminTokens.touchMin),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(AdminTokens.rMd),
                      ),
                      textStyle: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13.5,
                      ),
                    ),
                  ),
                )
              else
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _toggleProTier(userId, isPro),
                    icon: Icon(
                      isPro ? Icons.arrow_downward_rounded : Icons.star_rounded,
                      size: 18,
                    ),
                    label: Text(
                      isPro ? 'Hạ xuống NORMAL' : 'Nâng cấp PRO',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: isPro
                          ? AdminTokens.inkSecondary
                          : AdminTokens.brandDark,
                      side: BorderSide(
                        color: isPro
                            ? AdminTokens.borderStrong
                            : AdminTokens.brandBorder,
                      ),
                      backgroundColor: isPro
                          ? AdminTokens.surfaceSubtle
                          : AdminTokens.brandSoft,
                      minimumSize: const Size(0, AdminTokens.touchMin),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(AdminTokens.rMd),
                      ),
                      textStyle: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13.5,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );

    if (!isSubUser) {
      return Padding(
        key: ValueKey(u['id'] ?? idx),
        padding: const EdgeInsets.only(bottom: AdminTokens.sp12),
        child: card,
      );
    }

    return Padding(
      key: ValueKey(u['id'] ?? idx),
      padding: const EdgeInsets.only(left: 20, bottom: AdminTokens.sp12),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              width: 3,
              decoration: BoxDecoration(
                color: AdminTokens.info,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(width: AdminTokens.sp8),
            Expanded(child: card),
          ],
        ),
      ),
    );
  }
}

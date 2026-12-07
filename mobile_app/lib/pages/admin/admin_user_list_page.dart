import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';

class AdminUserListPage extends StatefulWidget {
  const AdminUserListPage({super.key});

  @override
  State<AdminUserListPage> createState() => _AdminUserListPageState();
}

class _AdminUserListPageState extends State<AdminUserListPage> {
  final ApiService _apiService = ApiService();
  final TextEditingController _searchController = TextEditingController();

  bool _isLoading = true;
  String? _errorMessage;
  List<Map<String, dynamic>> _users = [];
  String _searchQuery = '';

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
      setState(() {
        _users = list;
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _errorMessage = 'Không thể tải danh sách người dùng.';
      });
    }
  }

  List<Map<String, dynamic>> get _filteredUsers {
    final q = _searchQuery.trim().toLowerCase();
    if (q.isEmpty) return _users;
    return _users.where((u) {
      final name = (u['full_name'] ?? '').toString().toLowerCase();
      final email = (u['email'] ?? '').toString().toLowerCase();
      final role = (u['role'] ?? '').toString().toLowerCase();
      return name.contains(q) || email.contains(q) || role.contains(q);
    }).toList();
  }

  void _openCreateUserDialog() {
    final emailController = TextEditingController();
    final passwordController = TextEditingController();
    final nameController = TextEditingController();
    String role = 'user';
    final formKey = GlobalKey<FormState>();

    showDialog<bool>(
      context: context,
      builder: (dialogContext) {
        return StatefulBuilder(
          builder: (dialogContext, setDialogState) {
            return AlertDialog(
              backgroundColor: AdminTokens.surface,
              surfaceTintColor: Colors.transparent,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AdminTokens.rLg),
                side: const BorderSide(color: AdminTokens.border),
              ),
              title: const Text(
                'Thêm tài khoản mới',
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: AdminTokens.ink,
                ),
              ),
              content: Form(
                key: formKey,
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      TextFormField(
                        controller: nameController,
                        decoration: InputDecoration(
                          labelText: 'Họ và tên *',
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          ),
                        ),
                        validator: (v) =>
                            v == null || v.isEmpty ? 'Nhập họ và tên' : null,
                      ),
                      const SizedBox(height: AdminTokens.sp12),
                      TextFormField(
                        controller: emailController,
                        keyboardType: TextInputType.emailAddress,
                        decoration: InputDecoration(
                          labelText: 'Email *',
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          ),
                        ),
                        validator: (v) => v == null || !v.contains('@')
                            ? 'Nhập email hợp lệ'
                            : null,
                      ),
                      const SizedBox(height: AdminTokens.sp12),
                      TextFormField(
                        controller: passwordController,
                        obscureText: true,
                        decoration: InputDecoration(
                          labelText: 'Mật khẩu *',
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          ),
                        ),
                        validator: (v) => v == null || v.length < 6
                            ? 'Mật khẩu từ 6 ký tự'
                            : null,
                      ),
                      const SizedBox(height: AdminTokens.sp12),
                      DropdownButtonFormField<String>(
                        initialValue: role,
                        decoration: InputDecoration(
                          labelText: 'Vai trò',
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          ),
                        ),
                        items: const [
                          DropdownMenuItem(
                            value: 'user',
                            child: Text('Nông hộ (User)'),
                          ),
                          DropdownMenuItem(
                            value: 'admin',
                            child: Text('Quản trị viên (Admin)'),
                          ),
                        ],
                        onChanged: (val) {
                          if (val != null) {
                            setDialogState(() => role = val);
                          }
                        },
                      ),
                    ],
                  ),
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(dialogContext, false),
                  style: TextButton.styleFrom(
                    foregroundColor: AdminTokens.inkMuted,
                    minimumSize: const Size(64, AdminTokens.touchMin),
                  ),
                  child: const Text('Hủy'),
                ),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AdminTokens.brand,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    minimumSize: const Size(100, AdminTokens.touchMin),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    ),
                  ),
                  onPressed: () async {
                    if (!formKey.currentState!.validate()) return;
                    Navigator.pop(dialogContext, true);

                    final success = await _apiService.createUser(
                      emailController.text.trim(),
                      passwordController.text,
                      nameController.text.trim(),
                      role,
                    );

                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(
                            success
                                ? 'Thêm tài khoản thành công!'
                                : 'Lỗi khi tạo tài khoản.',
                          ),
                          backgroundColor: success
                              ? AdminTokens.brand
                              : AdminTokens.danger,
                        ),
                      );
                      _loadUsers();
                    }
                  },
                  child: const Text('Thêm mới'),
                ),
              ],
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filteredUsers;

    return AdminScaffold(
      title: 'Quản lý người dùng',
      subtitle: '${_users.length} tài khoản hệ thống',
      activeRoute: 'users',
      showDrawer: false,
      onRefresh: _loadUsers,
      floatingActionButton: FloatingActionButton(
        backgroundColor: AdminTokens.brand,
        foregroundColor: Colors.white,
        tooltip: 'Thêm tài khoản mới',
        onPressed: _openCreateUserDialog,
        child: const Icon(Icons.add_rounded),
      ),
      body: Column(
        children: [
          Container(
            color: AdminTokens.surface,
            padding: const EdgeInsets.all(AdminTokens.sp16),
            child: TextField(
              controller: _searchController,
              onChanged: (val) => setState(() => _searchQuery = val),
              style: const TextStyle(
                color: AdminTokens.ink,
                fontSize: 14,
                fontWeight: FontWeight.w500,
              ),
              decoration: InputDecoration(
                hintText: 'Tìm theo họ tên, email hoặc vai trò...',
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
                          setState(() => _searchQuery = '');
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
          ),
          const Divider(height: 1, thickness: 1, color: AdminTokens.border),
          Expanded(
            child: _isLoading
                ? const LoadingIndicator(
                    message: 'Đang tải danh sách người dùng...',
                  )
                : (_errorMessage != null && _users.isEmpty)
                    ? LucianErrorState(
                        message: _errorMessage!,
                        onRetry: _loadUsers,
                      )
                    : filtered.isEmpty
                        ? LucianEmptyState(
                            icon: Icons.manage_accounts_rounded,
                            title: 'Không có tài khoản nào',
                            subtitle: _searchQuery.isNotEmpty
                                ? 'Không có tài khoản phù hợp với "$_searchQuery".'
                                : 'Nhấn nút thêm mới để tạo tài khoản đầu tiên.',
                            actionLabel: _searchQuery.isNotEmpty
                                ? 'Xóa tìm kiếm'
                                : 'Thêm tài khoản',
                            actionIcon: _searchQuery.isNotEmpty
                                ? Icons.filter_alt_off_rounded
                                : Icons.person_add_rounded,
                            onAction: () {
                              if (_searchQuery.isNotEmpty) {
                                _searchController.clear();
                                setState(() => _searchQuery = '');
                              } else {
                                _openCreateUserDialog();
                              }
                            },
                          )
                        : RefreshIndicator(
                            color: AdminTokens.brand,
                            onRefresh: _loadUsers,
                            child: ListView.builder(
                              padding: const EdgeInsets.fromLTRB(
                                AdminTokens.sp16,
                                AdminTokens.sp16,
                                AdminTokens.sp16,
                                88,
                              ),
                              itemCount: filtered.length,
                              itemBuilder: (context, index) {
                                final u = filtered[index];
                                final String name =
                                    (u['full_name'] ?? 'Chưa cập nhật')
                                        .toString();
                                final String email =
                                    (u['email'] ?? '—').toString();
                                final bool isAdmin = u['role'] == 'admin';
                                final String roleLabel =
                                    isAdmin ? 'Quản trị viên' : 'Nông hộ';
                                final bool isOnline = u['is_online'] == true;

                                return Container(
                                  key: ValueKey(u['id'] ?? index),
                                  constraints: const BoxConstraints(
                                    minHeight: AdminTokens.touchMin,
                                  ),
                                  margin: const EdgeInsets.only(
                                    bottom: AdminTokens.sp12,
                                  ),
                                  padding:
                                      const EdgeInsets.all(AdminTokens.sp16),
                                  decoration: AdminTokens.cardDecoration(
                                    radius: AdminTokens.rLg,
                                  ),
                                  child: Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Container(
                                        width: 42,
                                        height: 42,
                                        decoration: BoxDecoration(
                                          color: isOnline
                                              ? AdminTokens.brandSoft
                                              : AdminTokens.surfaceMuted,
                                          borderRadius: BorderRadius.circular(
                                            AdminTokens.rMd,
                                          ),
                                          border: Border.all(
                                            color: isOnline
                                                ? AdminTokens.brandBorder
                                                : AdminTokens.border,
                                          ),
                                        ),
                                        alignment: Alignment.center,
                                        child: Icon(
                                          Icons.person_rounded,
                                          color: isOnline
                                              ? AdminTokens.brandDark
                                              : AdminTokens.inkMuted,
                                          size: 22,
                                        ),
                                      ),
                                      const SizedBox(width: AdminTokens.sp12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              name,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontWeight: FontWeight.w700,
                                                fontSize: 14.5,
                                                color: AdminTokens.ink,
                                              ),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              email,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 12.5,
                                                color: AdminTokens.inkMuted,
                                              ),
                                            ),
                                            const SizedBox(
                                              height: AdminTokens.sp8,
                                            ),
                                            Wrap(
                                              spacing: AdminTokens.sp8,
                                              runSpacing: AdminTokens.sp8,
                                              children: [
                                                LucianStatusPill(
                                                  label: roleLabel,
                                                  icon: isAdmin
                                                      ? Icons
                                                          .admin_panel_settings_rounded
                                                      : Icons
                                                          .agriculture_rounded,
                                                  color: isAdmin
                                                      ? AdminTokens.info
                                                      : AdminTokens.brandDark,
                                                  backgroundColor: isAdmin
                                                      ? AdminTokens.infoSoft
                                                      : AdminTokens.brandSoft,
                                                  borderColor: isAdmin
                                                      ? AdminTokens.infoBorder
                                                      : AdminTokens.brandBorder,
                                                ),
                                                LucianStatusPill(
                                                  label: isOnline
                                                      ? 'Trực tuyến'
                                                      : 'Ngoại tuyến',
                                                  icon: isOnline
                                                      ? Icons.circle
                                                      : Icons
                                                          .radio_button_unchecked_rounded,
                                                  color: isOnline
                                                      ? AdminTokens.brandDark
                                                      : AdminTokens.inkSubtle,
                                                  backgroundColor: isOnline
                                                      ? AdminTokens.brandSoft
                                                      : AdminTokens
                                                          .surfaceMuted,
                                                  borderColor: isOnline
                                                      ? AdminTokens.brandBorder
                                                      : AdminTokens.border,
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                          ),
          ),
        ],
      ),
    );
  }
}

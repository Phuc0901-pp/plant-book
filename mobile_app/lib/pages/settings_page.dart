import 'package:flutter/material.dart';
import '../core/constants/app_constants.dart';
import '../services/api_service.dart';
import '../utils/theme.dart';
import '../components/loading_indicator.dart';
import '../core/security/rbac_policy.dart';
import 'alert_rules_page.dart';
import 'login_page.dart';
import 'legal_document_page.dart';
import 'user/offline_manager_page.dart';

class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key});

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  final ApiService _apiService = ApiService();
  final _formKey = GlobalKey<FormState>();
  final _oldPasswordController = TextEditingController();
  final _newPasswordController = TextEditingController();

  bool _isLoading = true;
  bool _isSavingPassword = false;
  bool _notificationsEnabled = true;

  Map<String, dynamic>? _userProfile;

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  Future<void> _loadProfile() async {
    setState(() {
      _isLoading = true;
    });

    final info = await _apiService.fetchUserInfo();

    setState(() {
      _userProfile = info;
      _isLoading = false;
    });
  }

  @override
  void dispose() {
    _oldPasswordController.dispose();
    _newPasswordController.dispose();
    super.dispose();
  }

  Future<void> _handleChangePassword() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _isSavingPassword = true;
    });

    final oldPass = _oldPasswordController.text;
    final newPass = _newPasswordController.text;

    final result = await _apiService.changePassword(oldPass, newPass);

    if (!mounted) return;

    setState(() {
      _isSavingPassword = false;
    });

    if (result['success'] == true) {
      _oldPasswordController.clear();
      _newPasswordController.clear();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(result['message'] as String),
          backgroundColor: AppTheme.green,
        ),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(result['message'] as String),
          backgroundColor: AppTheme.red,
        ),
      );
    }
  }

  Future<void> _handleLogout() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Xác nhận đăng xuất'),
        content: const Text('Bạn có chắc chắn muốn đăng xuất khỏi tài khoản nông hộ không?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Hủy', style: TextStyle(color: AppTheme.textMuted)),
          ),
          TextButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Đăng xuất', style: TextStyle(color: AppTheme.red, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );

    if (confirm == true) {
      await _apiService.logout();
      if (!mounted) return;
      Navigator.pushAndRemoveUntil(
        context,
        MaterialPageRoute(builder: (context) => const LoginPage()),
        (route) => false,
      );
    }
  }

  Future<void> _handleDeleteAccount() async {
    final confirmCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    bool isDeleting = false;
    String? dialogError;

    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (dialogCtx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          final canConfirm = !isDeleting &&
              confirmCtrl.text.trim().toUpperCase() == 'XOA' &&
              passCtrl.text.isNotEmpty;
          return AlertDialog(
            title: const Row(
              children: [
                Icon(Icons.warning_amber_rounded, color: AppTheme.red),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Yêu cầu Xóa Tài Khoản',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                ),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Hành động này sẽ vô hiệu hóa tài khoản và ẩn dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP. Nhập XOA và mật khẩu hiện tại để xác nhận.',
                    style: TextStyle(fontSize: 12.5, color: AppTheme.textMuted),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    key: const Key('delete_confirm_input'),
                    controller: confirmCtrl,
                    onChanged: (_) => setDialogState(() {}),
                    decoration: const InputDecoration(
                      labelText: 'Nhập "XOA" để xác nhận',
                      hintText: 'XOA',
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    key: const Key('delete_password_input'),
                    controller: passCtrl,
                    obscureText: true,
                    onChanged: (_) => setDialogState(() {}),
                    decoration: const InputDecoration(
                      labelText: 'Mật khẩu hiện tại',
                      hintText: 'Nhập mật khẩu',
                    ),
                  ),
                  if (dialogError != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      dialogError!,
                      style: const TextStyle(color: AppTheme.red, fontSize: 12),
                    ),
                  ],
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: isDeleting ? null : () => Navigator.pop(dialogCtx),
                child: const Text('Hủy', style: TextStyle(color: AppTheme.textMuted)),
              ),
              ElevatedButton(
                key: const Key('delete_account_confirm_btn'),
                style: ElevatedButton.styleFrom(backgroundColor: AppTheme.red),
                onPressed: canConfirm
                    ? () async {
                        setDialogState(() {
                          isDeleting = true;
                          dialogError = null;
                        });
                        final res = await _apiService.requestAccountDeletion(
                          password: passCtrl.text,
                          confirmText: confirmCtrl.text.trim().toUpperCase(),
                        );
                        if (!mounted) return;
                        final msg = res['message']?.toString() ?? '';
                        if (res['success'] == true) {
                          if (dialogCtx.mounted) Navigator.pop(dialogCtx);
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(msg.isEmpty ? 'Đã gửi yêu cầu xóa tài khoản.' : msg),
                              backgroundColor: AppTheme.green,
                            ),
                          );
                          await _apiService.logout();
                          if (!mounted) return;
                          Navigator.pushAndRemoveUntil(
                            context,
                            MaterialPageRoute(builder: (_) => const LoginPage()),
                            (route) => false,
                          );
                        } else {
                          setDialogState(() {
                            isDeleting = false;
                            dialogError = msg.isEmpty ? 'Xác nhận xóa tài khoản thất bại.' : msg;
                          });
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(dialogError!),
                              backgroundColor: AppTheme.red,
                            ),
                          );
                        }
                      }
                    : null,
                child: isDeleting
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                      )
                    : const Text('Xác nhận Xóa'),
              ),
            ],
          );
        },
      ),
    );
    confirmCtrl.dispose();
    passCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Cài đặt hệ thống'),
      ),
      body: _isLoading
          ? const LoadingIndicator(message: 'Tải thông tin cấu hình...')
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                _buildProfileHeader(),
                const SizedBox(height: 24),

                _sectionTitle('Thông tin cá nhân'),
                Card(
                  elevation: 0,
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: const BorderSide(color: AppTheme.grayBorder),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      children: [
                        _profileDetailRow(Icons.person_outline_rounded, 'Họ và tên', _userProfile?['full_name'] ?? '—'),
                        const Divider(height: 24, color: AppTheme.grayBorder),
                        _profileDetailRow(Icons.phone_android_rounded, 'Số điện thoại', _userProfile?['phone'] ?? '—'),
                        const Divider(height: 24, color: AppTheme.grayBorder),
                        _profileDetailRow(Icons.wc_rounded, 'Giới tính', _userProfile?['gender'] ?? '—'),
                        const Divider(height: 24, color: AppTheme.grayBorder),
                        _profileDetailRow(Icons.location_city_rounded, 'Khu vực',
                            _userProfile?['city'] != null || _userProfile?['country'] != null
                            ? '${_userProfile?['city'] ?? ''}${_userProfile?['city'] != null && _userProfile?['country'] != null ? ', ' : ''}${_userProfile?['country'] ?? ''}'
                            : '—'),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 24),

                _sectionTitle('Thông báo ứng dụng'),
                Card(
                  elevation: 0,
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: const BorderSide(color: AppTheme.grayBorder),
                  ),
                  child: Column(
                    children: [
                      SwitchListTile(
                        value: _notificationsEnabled,
                        activeColor: AppTheme.green,
                        title: const Text('Nhận cảnh báo canh tác', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        subtitle: const Text('Nhắc nhở chậm tưới nước, bón phân, sâu bệnh hại...', style: TextStyle(fontSize: 12)),
                        onChanged: (val) {
                          setState(() {
                            _notificationsEnabled = val;
                          });
                        },
                      ),
                      if (!RbacPolicy.isSubAccountUser(_userProfile)) ...[
                        const Divider(height: 1, color: AppTheme.grayBorder),
                        ListTile(
                          key: const Key('settings_alert_rules_tile'),
                          leading: const Icon(Icons.tune_rounded, color: AppTheme.green),
                          title: const Text('Cấu hình Ngưỡng Cảnh báo IoT', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                          subtitle: const Text('Thiết lập ngưỡng cảm biến theo từng vườn sở hữu', style: TextStyle(fontSize: 12, color: AppTheme.textMuted)),
                          trailing: const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                          onTap: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => AlertRulesPage(initialUserProfile: _userProfile),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 24),

                _sectionTitle('Dữ liệu & Ngoại tuyến (Offline Mode)'),
                Card(
                  elevation: 0,
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: const BorderSide(color: AppTheme.grayBorder),
                  ),
                  child: ListTile(
                    leading: Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: const Color(0xFFECFDF5),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.offline_pin_rounded, color: Color(0xFF059669), size: 22),
                    ),
                    title: const Text('Trung Tâm Ngoại Tuyến & Đồng Bộ', style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.textMain)),
                    subtitle: const Text('Tải dữ liệu đi rẫy & quản lý hàng đợi đồng bộ máy chủ', style: TextStyle(fontSize: 12, color: AppTheme.textMuted)),
                    trailing: const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                    onTap: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(builder: (_) => const OfflineManagerPage()),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 24),

                _sectionTitle('Bảo mật tài khoản'),
                Card(
                  elevation: 0,
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: const BorderSide(color: AppTheme.grayBorder),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Text('Đổi mật khẩu', style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.textMain)),
                          const SizedBox(height: 12),
                          TextFormField(
                            controller: _oldPasswordController,
                            obscureText: true,
                            decoration: const InputDecoration(
                              labelText: 'Mật khẩu cũ',
                              hintText: 'Nhập mật khẩu hiện tại',
                              prefixIcon: Icon(Icons.lock_open_rounded, size: 20),
                            ),
                            validator: (value) {
                              if (value == null || value.isEmpty) {
                                return 'Vui lòng nhập mật khẩu cũ';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 12),
                          TextFormField(
                            controller: _newPasswordController,
                            obscureText: true,
                            decoration: const InputDecoration(
                              labelText: 'Mật khẩu mới',
                              hintText: 'Nhập mật khẩu tối thiểu 6 ký tự',
                              prefixIcon: Icon(Icons.lock_outline_rounded, size: 20),
                            ),
                            validator: (value) {
                              if (value == null || value.length < 6) {
                                return 'Mật khẩu mới phải từ 6 ký tự trở lên';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 16),
                          ElevatedButton(
                            onPressed: _isSavingPassword ? null : _handleChangePassword,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppTheme.greenDark,
                            ),
                            child: _isSavingPassword
                                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                                : const Text('Thay đổi mật khẩu'),
                          )
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 24),

                _sectionTitle('Pháp lý & Quyền riêng tư'),
                Card(
                  elevation: 0,
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: const BorderSide(color: AppTheme.grayBorder),
                  ),
                  child: Column(
                    children: [
                      ListTile(
                        leading: const Icon(Icons.privacy_tip_outlined, color: AppTheme.green),
                        title: const Text('Chính sách Bảo mật', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        trailing: const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                        onTap: () => Navigator.push(
                          context,
                          MaterialPageRoute(builder: (_) => const LegalDocumentPage(docType: LegalDocType.privacy)),
                        ),
                      ),
                      const Divider(height: 1, color: AppTheme.grayBorder),
                      ListTile(
                        leading: const Icon(Icons.description_outlined, color: AppTheme.green),
                        title: const Text('Điều khoản Sử dụng', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        trailing: const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                        onTap: () => Navigator.push(
                          context,
                          MaterialPageRoute(builder: (_) => const LegalDocumentPage(docType: LegalDocType.terms)),
                        ),
                      ),
                      const Divider(height: 1, color: AppTheme.grayBorder),
                      ListTile(
                        leading: const Icon(Icons.delete_forever_rounded, color: AppTheme.red),
                        title: const Text(
                          'Yêu cầu Xóa Tài Khoản',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.red),
                        ),
                        subtitle: const Text(
                          'Xóa vĩnh viễn quyền truy cập theo NĐ 13/2023/NĐ-CP',
                          style: TextStyle(fontSize: 12, color: AppTheme.textMuted),
                        ),
                        trailing: const Icon(Icons.chevron_right_rounded, color: AppTheme.red),
                        onTap: _handleDeleteAccount,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),

                ElevatedButton.icon(
                  onPressed: _handleLogout,
                  icon: const Icon(Icons.logout_rounded),
                  label: const Text('Đăng xuất khỏi thiết bị'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.red,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                ),
                const SizedBox(height: 24),

                Center(
                  child: Column(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppTheme.green.withOpacity(0.1),
                          borderRadius: BorderRadius.circular(100),
                          border: Border.all(color: AppTheme.green.withOpacity(0.3)),
                        ),
                        child: Text(
                          AppConstants.appVersion,
                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.green),
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Sổ Nông Tân Bảo · Bản quyền © 2026 TBSG Agtech',
                        style: TextStyle(fontSize: 11, color: AppTheme.textMuted, fontWeight: FontWeight.bold),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 32),
              ],
            ),
    );
  }

  Widget _sectionTitle(String title) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8, left: 4),
      child: Text(
        title,
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.textMuted, letterSpacing: 0.5),
      ),
    );
  }

  Widget _profileDetailRow(IconData icon, String label, String value) {
    return Row(
      children: [
        Icon(icon, size: 20, color: AppTheme.textMuted),
        const SizedBox(width: 12),
        Text(
          label,
          style: const TextStyle(fontSize: 13, color: AppTheme.textMuted),
        ),
        const Spacer(),
        Text(
          value,
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: AppTheme.textMain),
        ),
      ],
    );
  }

  Widget _buildProfileHeader() {
    final email = _userProfile?['email'] ?? '—';
    final name = _userProfile?['full_name'] ?? 'Nông hộ Tanbao';
    final role = _userProfile?['role'] == 'user' ? 'Nông hộ chính thức' : 'Quản trị viên';
    final avatarUrl = _userProfile?['avatar_url'];

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppTheme.greenDark,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(color: Colors.black.withOpacity(0.08), blurRadius: 10, offset: const Offset(0, 4))
        ],
      ),
      child: Row(
        children: [
          if (avatarUrl != null && avatarUrl.toString().isNotEmpty)
            CircleAvatar(
              radius: 32,
              backgroundImage: NetworkImage(avatarUrl.toString()),
              backgroundColor: Colors.white24,
            )
          else
            Container(
              padding: const EdgeInsets.all(12),
              decoration: const BoxDecoration(
                color: Colors.white24,
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.person_rounded, size: 40, color: Colors.white),
            ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                ),
                const SizedBox(height: 4),
                Text(
                  email,
                  style: const TextStyle(fontSize: 13, color: Colors.white70),
                ),
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppTheme.userAccent,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Text(
                    role,
                    style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.bold),
                  ),
                )
              ],
            ),
          )
        ],
      ),
    );
  }
}

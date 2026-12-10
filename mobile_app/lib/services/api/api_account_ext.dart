part of '../api_service.dart';

extension ApiAccountExt on ApiService {
  Future<Map<String, dynamic>> checkPhoneExists(String phone) async {
    try {
      final response = await http
          .get(Uri.parse('$baseUrl/auth/check-phone?phone=${Uri.encodeComponent(phone)}'))
          .timeout(const Duration(seconds: 10));
      final data = jsonDecode(utf8.decode(response.bodyBytes));
      return {
        'exists': data['exists'] == true,
        'message': data['message'] ?? 'Số điện thoại khả dụng.',
      };
    } catch (e) {
      return {'exists': false, 'message': ''};
    }
  }

  Future<Map<String, dynamic>> registerFarmerAccount(Map<String, dynamic> body) async {
    try {
      final response = await http
          .post(
            Uri.parse('$baseUrl/auth/register'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 15));
      final data = jsonDecode(utf8.decode(response.bodyBytes));
      if (response.statusCode == 201 || response.statusCode == 200) {
        return {'success': true, 'message': data['message'] ?? 'Đăng ký thành công!'};
      }
      return {'success': false, 'message': data['error'] ?? 'Đăng ký thất bại.'};
    } catch (e) {
      return {'success': false, 'message': 'Không thể kết nối tới máy chủ: $e'};
    }
  }

  Future<Map<String, dynamic>> requestAccountDeletion({
    required String password,
    required String confirmText,
    String? reason,
  }) async {
    try {
      final bodyJson = jsonEncode({
        'password': password,
        'confirm_text': confirmText,
        'reason': reason,
      });
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/auth/delete-account',
        bodyJson: bodyJson,
      );
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/auth/delete-account'),
            headers: headers,
            body: bodyJson,
          )
          .timeout(AppConcepts.defaultHttpTimeout);
      final data = jsonDecode(utf8.decode(response.bodyBytes));
      if (response.statusCode == 200 || response.statusCode == 202) {
        return {
          'success': true,
          'message': (data is Map ? data['message'] : null) ??
              'Tài khoản đã được đánh dấu xóa theo quy định.',
        };
      }
      return {
        'success': false,
        'message': (data is Map ? (data['error'] ?? data['message']) : null) ??
            'Yêu cầu xóa tài khoản thất bại.',
      };
    } catch (e) {
      return {'success': false, 'message': 'Không thể kết nối đến máy chủ.'};
    }
  }

  Future<bool> isLoggedIn() async {
    final t = await token;
    if (t == null) return false;
    final cachedProfile = CacheService().getCachedUserProfile();
    if (cachedProfile != null) {
      _verifyTokenInBackground();
      return true;
    }
    try {
      final headers = await _getHeaders();
      final response = await http
          .get(Uri.parse('$baseUrl/auth/me'), headers: headers)
          .timeout(const Duration(milliseconds: 2500));
      if (response.statusCode == 200) {
        final userMap = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
        await CacheService().cacheUserProfile(userMap);
        syncOfflineLogs();
        return true;
      }
      await logout();
      return false;
    } catch (e) {
      return true;
    }
  }

  void _verifyTokenInBackground() {
    Future.microtask(() async {
      try {
        final headers = await _getHeaders();
        final response = await http
            .get(Uri.parse('$baseUrl/auth/me'), headers: headers)
            .timeout(const Duration(seconds: 4));
        if (response.statusCode == 200) {
          final userMap = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
          await CacheService().cacheUserProfile(userMap);
          syncOfflineLogs();
        } else if (response.statusCode == 401 || response.statusCode == 403) {
          await logout();
        }
      } catch (_) {}
    });
  }

  Future<Map<String, dynamic>?> fetchUserInfo() async {
    try {
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/auth/me');
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/auth/me'), headers: headers)
          .timeout(const Duration(seconds: 6));
      if (response.statusCode == 200) {
        final userMap = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
        if (!_skipPersistenceForTesting) await CacheService().cacheUserProfile(userMap);
        return userMap;
      }
      return _skipPersistenceForTesting ? null : CacheService().getCachedUserProfile();
    } catch (e) {
      debugPrint('Error fetching user info: $e');
      return _skipPersistenceForTesting ? null : CacheService().getCachedUserProfile();
    }
  }

  Future<Map<String, dynamic>> changePassword(String oldPassword, String newPassword) async {
    try {
      final headers = await _getHeaders();
      final response = await http.post(
        Uri.parse('$baseUrl/auth/change-password'),
        headers: headers,
        body: jsonEncode({'oldPassword': oldPassword, 'newPassword': newPassword}),
      );
      final data = jsonDecode(utf8.decode(response.bodyBytes));
      if (response.statusCode == 200) {
        return {'success': true, 'message': data['message'] ?? 'Thành công'};
      }
      return {'success': false, 'message': data['error'] ?? 'Đổi mật khẩu thất bại'};
    } catch (e) {
      return {'success': false, 'message': 'Không thể kết nối đến máy chủ.'};
    }
  }
}

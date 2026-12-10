part of '../api_service.dart';

extension ApiAuthExt on ApiService {
  Future<Map<String, dynamic>> login(
    String email,
    String password, {
    String? totpCode,
  }) async {
    try {
      final Map<String, dynamic> reqBody = <String, dynamic>{
        'email': email,
        'password': password,
        if (totpCode != null && totpCode.trim().isNotEmpty)
          'totp_code': totpCode.trim(),
      };
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/auth/login'),
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': AppConcepts.userAgent,
            },
            body: jsonEncode(reqBody),
          )
          .timeout(AppConcepts.defaultHttpTimeout);

      final data = jsonDecode(utf8.decode(response.bodyBytes));
      if (response.statusCode == 200) {
        if (data is Map && data['mfa_required'] == true) {
          return {
            'success': false,
            'mfa_required': true,
            'code': data['code'] ?? 'MFA_TOTP_REQUIRED',
            'mfa_challenge_token': data['mfa_challenge_token'],
            'message': data['message'] ??
                'Vui lòng nhập mã xác thực 2 lớp (TOTP 6 số) từ ứng dụng Authenticator.',
          };
        }

        final dynamic rawToken = (data is Map) ? data['token'] : null;
        if (rawToken is! String || rawToken.isEmpty) {
          return {
            'success': false,
            'message': (data is Map ? data['error'] ?? data['message'] : null) ??
                'Phản hồi đăng nhập thiếu mã phiên hợp lệ.',
          };
        }
        _token = rawToken;

        final userObj = (data['user'] is Map)
            ? Map<String, dynamic>.from(data['user'] as Map)
            : <String, dynamic>{};

        if (!_skipPersistenceForTesting) {
          await _secureStorage.write(key: _secureTokenKey, value: _token!);
          final prefs = await SharedPreferences.getInstance();
          await prefs.remove('pb_token');

          final salt = _generateOfflineSalt();
          final normInput = email.toLowerCase().trim();
          final verifierHash =
              CryptoSecurityService.sha256Hex('$salt:$password:$normInput');
          await _secureStorage.write(
            key: _secureOfflineVerifierKey,
            value: jsonEncode({
              'email':
                  (userObj['email'] ?? normInput).toString().toLowerCase().trim(),
              'phone': (userObj['phone'] ?? '').toString().trim(),
              'login_id': normInput,
              'salt': salt,
              'verifier': verifierHash,
            }),
          );

          if (data['user'] != null && data['user'] is Map) {
            await CacheService().cacheUserProfile(userObj);
          }
        }
        if (userObj.isNotEmpty) {
          AppStateStore().setDashboardSnapshot(userProfile: userObj);
        }
        return {'success': true, 'user': userObj};
      }
      return {
        'success': false,
        'code': (data is Map) ? data['code'] : null,
        'message': (data is Map ? data['error'] : null) ?? 'Đăng nhập thất bại.',
      };
    } catch (e) {
      debugPrint('Login error: $e');
      if (!_skipPersistenceForTesting) {
        try {
          final cachedProfile = CacheService().getCachedUserProfile();
          final savedToken = await token;
          final rawVerifier =
              await _secureStorage.read(key: _secureOfflineVerifierKey);
          if (cachedProfile != null &&
              savedToken != null &&
              savedToken.isNotEmpty &&
              rawVerifier != null &&
              password.isNotEmpty) {
            final vMap = jsonDecode(rawVerifier) as Map<String, dynamic>;
            final cachedEmail =
                (cachedProfile['email'] ?? '').toString().toLowerCase().trim();
            final cachedPhone = (cachedProfile['phone'] ?? '').toString().trim();
            final input = email.toLowerCase().trim();
            final salt = (vMap['salt'] ?? '').toString();
            final expectedVerifier = (vMap['verifier'] ?? '').toString();
            final loginId = (vMap['login_id'] ?? cachedEmail).toString();
            final candidateVerifier =
                CryptoSecurityService.sha256Hex('$salt:$password:$loginId');
            final idMatches = input == cachedEmail ||
                (cachedPhone.isNotEmpty && input == cachedPhone);
            if (idMatches &&
                salt.isNotEmpty &&
                expectedVerifier.isNotEmpty &&
                CryptoSecurityService.constantTimeEquals(
                    candidateVerifier, expectedVerifier)) {
              AppStateStore().setDashboardSnapshot(userProfile: cachedProfile);
              return {
                'success': true,
                'is_offline_auth': true,
                'message':
                    'Đã đăng nhập ngoại tuyến từ bộ nhớ đệm an toàn trên máy.',
              };
            }
          }
        } catch (_) {}
      }
      return {
        'success': false,
        'message':
            'Không thể kết nối tới máy chủ hoặc thông tin xác thực ngoại tuyến không hợp lệ.',
      };
    }
  }

  Future<void> logout() async {
    try {
      final headers = await _getHeaders(method: 'POST', endpointPath: '/api/auth/logout');
      await _httpClient
          .post(Uri.parse('$baseUrl/auth/logout'), headers: headers)
          .timeout(const Duration(seconds: 5));
    } catch (e) {
      debugPrint('API logout error: $e');
    }

    _token = null;
    WebSocketService().close();
    AppStateStore().reset();
    if (!_skipPersistenceForTesting) {
      try {
        await _secureStorage.delete(key: _secureTokenKey);
        await _secureStorage.delete(key: _secureOfflineVerifierKey);
        final prefs = await SharedPreferences.getInstance();
        await prefs.remove('pb_token');
      } catch (_) {}
    }
  }
}

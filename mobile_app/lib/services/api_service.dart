import 'dart:convert';
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../models/farm.dart';
import '../models/plant.dart';
import '../models/plant_log.dart';
import '../models/supply.dart';
import '../core/security/crypto_security_service.dart';
import '../core/state/app_state_and_concepts.dart';
import '../utils/app_config.dart';
import 'cache_service.dart';
import 'offline_sync_service.dart';
import 'websocket_service.dart';

class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  http.Client _httpClient = http.Client();
  bool _skipPersistenceForTesting = false;

  @visibleForTesting
  void setHttpClientForTesting(
    http.Client client, {
    bool skipPersistence = true,
  }) {
    _httpClient = client;
    _skipPersistenceForTesting = skipPersistence;
  }

  @visibleForTesting
  void setTokenForTesting(String? token) {
    _token = token;
  }

  @visibleForTesting
  void resetForTesting() {
    _httpClient = http.Client();
    _skipPersistenceForTesting = false;
    _token = null;
    _cachedMapboxToken = null;
  }

  static const FlutterSecureStorage _secureStorage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );
  static const String _secureTokenKey = 'pb_token';
  static const String _secureOfflineVerifierKey = 'pb_offline_verifier';

  String get baseUrl => AppConcepts.baseUrl;
  String? _cachedMapboxToken;

  String resolveMediaUrl(String? rawUrl) {
    final trimmed = (rawUrl ?? '').trim();
    if (trimmed.isEmpty) return '';
    final lower = trimmed.toLowerCase();
    if (lower.startsWith('http://') ||
        lower.startsWith('https://') ||
        lower.startsWith('data:')) {
      return trimmed;
    }
    final uri = Uri.parse(baseUrl);
    final origin =
        '${uri.scheme}://${uri.host}${uri.hasPort ? ':${uri.port}' : ''}';
    final path = trimmed.startsWith('/') ? trimmed : '/$trimmed';
    return '$origin$path';
  }

  String? _token;

  Future<String?> get token async {
    if (_token != null) return _token;
    if (_skipPersistenceForTesting) return _token;
    final secureTok = await _secureStorage.read(key: _secureTokenKey);
    if (secureTok != null && secureTok.isNotEmpty) {
      _token = secureTok;
      return _token;
    }
    final prefs = await SharedPreferences.getInstance();
    final legacyTok = prefs.getString('pb_token');
    if (legacyTok != null && legacyTok.isNotEmpty) {
      await _secureStorage.write(key: _secureTokenKey, value: legacyTok);
      await prefs.remove('pb_token');
      _token = legacyTok;
    }
    return _token;
  }

  String _generateOfflineSalt() {
    final rng = Random.secure();
    final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
    return CryptoSecurityService.bytesToHex(bytes);
  }

  Future<Map<String, String>> _getHeaders({
    String method = 'GET',
    String endpointPath = '/api',
    String bodyJson = '',
  }) async {
    final t = await token;
    final signedHeaders = CryptoSecurityService.signRequestHeaders(
      method: method,
      endpointPath: endpointPath,
      bodyJson: bodyJson,
      jwtToken: t,
    );
    return {
      'Content-Type': 'application/json',
      'User-Agent': AppConcepts.userAgent,
      if (t != null) 'Authorization': 'Bearer $t',
      ...signedHeaders,
    };
  }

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
      print('Login error: $e');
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

  Future<Map<String, dynamic>> checkPhoneExists(String phone) async {
    try {
      final response = await http.get(
        Uri.parse('$baseUrl/auth/check-phone?phone=${Uri.encodeComponent(phone)}'),
      ).timeout(const Duration(seconds: 10));

      final data = jsonDecode(utf8.decode(response.bodyBytes));
      return {
        'exists': data['exists'] == true,
        'message': data['message'] ?? 'Số điện thoại khả dụng.'
      };
    } catch (e) {
      return {'exists': false, 'message': ''};
    }
  }

  Future<Map<String, dynamic>> registerFarmerAccount(Map<String, dynamic> body) async {

    try {
      final response = await http.post(
        Uri.parse('$baseUrl/auth/register'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode(body),
      ).timeout(const Duration(seconds: 15));

      final data = jsonDecode(utf8.decode(response.bodyBytes));
      if (response.statusCode == 201 || response.statusCode == 200) {
        return {'success': true, 'message': data['message'] ?? 'Đăng ký thành công!'};
      }
      return {'success': false, 'message': data['error'] ?? 'Đăng ký thất bại.'};
    } catch (e) {
      return {'success': false, 'message': 'Không thể kết nối tới máy chủ: $e'};
    }
  }

  Future<void> logout() async {
    try {
      final headers = await _getHeaders(method: 'POST', endpointPath: '/api/auth/logout');
      await _httpClient
          .post(Uri.parse('$baseUrl/auth/logout'), headers: headers)
          .timeout(const Duration(seconds: 5));
    } catch (e) {
      print('API logout error: $e');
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
      return {
        'success': false,
        'message': 'Không thể kết nối đến máy chủ.',
      };
    }
  }

  Future<void> syncOfflineLogs() async {
    await OfflineSyncService().syncPendingQueue();
  }

  void _triggerAutoSyncIfPending() {
    try {
      final pendingCount = CacheService().getPendingLogs().length + CacheService().getPendingFieldMutations().length;
      if (pendingCount > 0) {
        syncOfflineLogs();
      }
    } catch (_) {}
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
      final response = await http.get(Uri.parse('$baseUrl/auth/me'), headers: headers).timeout(const Duration(milliseconds: 2500));
      if (response.statusCode == 200) {
        final userMap = jsonDecode(response.body) as Map<String, dynamic>;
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
        final response = await http.get(Uri.parse('$baseUrl/auth/me'), headers: headers).timeout(const Duration(seconds: 4));
        if (response.statusCode == 200) {
          final userMap = jsonDecode(response.body) as Map<String, dynamic>;
          await CacheService().cacheUserProfile(userMap);
          syncOfflineLogs();
        } else if (response.statusCode == 401 || response.statusCode == 403) {
          await logout();
        }
      } catch (_) {}
    });
  }

  Future<void> warmUpOfflineCache({Function(String status, double progress)? onProgress}) async {
    try {
      onProgress?.call('Đang lưu thông tin tài khoản người dùng...', 0.15);
      final userInfo = await fetchUserInfo();
      if (userInfo != null) {
        await CacheService().cacheUserProfile(userInfo);
      }

      onProgress?.call('Đang tải danh sách nông trại...', 0.35);
      await fetchFarms();

      onProgress?.call('Đang tải danh sách cây trồng và lô thửa...', 0.55);
      final plants = await fetchPlants();

      onProgress?.call('Đang lưu trữ danh mục phân bón & vật tư...', 0.75);
      await fetchSupplies();

      onProgress?.call('Đang lưu lịch sử nhật ký 90 ngày gần nhất...', 0.90);
      await fetchRecentLogs(days: 90);

      if (plants.isNotEmpty && plants.length <= 50) {
        for (final plant in plants.take(20)) {
          try {
            await fetchPlantLogs(plant.id);
          } catch (_) {}
        }
      }

      await CacheService().setLastSyncTime(DateTime.now());
      await CacheService().setCacheWarmed(true);
      onProgress?.call('Hoàn tất đồng bộ dữ liệu ngoại tuyến!', 1.0);
    } catch (e) {
      print('Error warming up offline cache: $e');
    }
  }

  Future<List<Farm>> fetchFarms() async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/farms'), headers: headers).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        _triggerAutoSyncIfPending();
        final List<dynamic> body = jsonDecode(response.body);
        await CacheService().cacheFarms(body);
        return body.map((dynamic item) => Farm.fromJson(Map<String, dynamic>.from(item as Map))).toList();
      } else {
        throw Exception('Failed to load farms');
      }
    } catch (e) {
      final cached = CacheService().getCachedFarms();
      if (cached.isNotEmpty) {
        return cached.map((item) => Farm.fromJson(item)).toList();
      }
      return [];
    }
  }

  Future<List<Plant>> fetchPlants() async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/plants'), headers: headers).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        _triggerAutoSyncIfPending();
        final List<dynamic> body = jsonDecode(response.body);
        await CacheService().cachePlants(body);
        return body.map((dynamic item) => Plant.fromJson(Map<String, dynamic>.from(item as Map))).toList();
      } else {
        throw Exception('Failed to load plants');
      }
    } catch (e) {
      final cached = CacheService().getCachedPlants();
      if (cached.isNotEmpty) {
        return cached.map((item) => Plant.fromJson(item)).toList();
      }
      return [];
    }
  }

  Future<Map<String, dynamic>?> fetchPlantDetail(int plantId) async {
    try {
      final endpointPath = '/api/plants/$plantId';
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: endpointPath,
      );
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/plants/$plantId'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200 && response.body.isNotEmpty) {
        final dynamic decoded = jsonDecode(response.body);
        if (decoded is Map) {
          return Map<String, dynamic>.from(decoded);
        }
      }
      return null;
    } catch (e) {
      debugPrint('Error fetching plant detail #$plantId: $e');
      return null;
    }
  }

  Future<Map<String, dynamic>?> fetchFarmIoTData(int farmId) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/farms/$farmId/iot-data',
      );
      final response = await _httpClient
          .get(
            Uri.parse('$baseUrl/farms/$farmId/iot-data'),
            headers: headers,
          )
          .timeout(const Duration(seconds: 18));

      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(response.body);
        if (decoded is Map) {
          return Map<String, dynamic>.from(decoded);
        }
      }
      return null;
    } catch (e) {
      debugPrint('Error fetching IoT data: $e');
      return null;
    }
  }

  Future<Map<String, dynamic>?> refreshFarmIoTData(int farmId) async {
    try {
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/farms/$farmId/iot-data/refresh',
      );
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/farms/$farmId/iot-data/refresh'),
            headers: headers,
          )
          .timeout(const Duration(seconds: 18));

      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(response.body);
        if (decoded is Map) {
          return Map<String, dynamic>.from(decoded);
        }
      }
      return null;
    } catch (e) {
      debugPrint('Error refreshing IoT data: $e');
      return null;
    }
  }

  Future<List<PlantLog>> fetchPlantLogs(int plantId) async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/plants/$plantId/logs'), headers: headers).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        _triggerAutoSyncIfPending();
        final List<dynamic> body = jsonDecode(response.body);
        await CacheService().cachePlantLogs(plantId, body);
        return body.map((dynamic item) => PlantLog.fromJson(Map<String, dynamic>.from(item as Map))).toList();
      } else {
        throw Exception('Failed to load logs');
      }
    } catch (e) {
      final cached = CacheService().getCachedPlantLogs(plantId);
      if (cached.isNotEmpty) {
        return cached.map((item) => PlantLog.fromJson(item)).toList();
      }
      return [];
    }
  }

  Future<List<PlantLog>> fetchRecentLogs({int days = 30}) async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/plants/logs/recent?days=$days'), headers: headers).timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        _triggerAutoSyncIfPending();
        final List<dynamic> body = jsonDecode(response.body);
        await CacheService().cacheRecentLogs(body);
        return body.map((dynamic item) => PlantLog.fromJson(Map<String, dynamic>.from(item as Map))).toList();
      }
      final cached = CacheService().getCachedRecentLogs();
      return cached.map((item) => PlantLog.fromJson(item)).toList();
    } catch (e) {
      print('Error fetching recent logs: $e');
      final cached = CacheService().getCachedRecentLogs();
      return cached.map((item) => PlantLog.fromJson(item)).toList();
    }
  }

  Future<bool> createPlantLog(int plantId, String logType, String note, Map<String, dynamic> details, {bool isSyncing = false}) async {
    try {
      final headers = await _getHeaders();
      final response = await http.post(
        Uri.parse('$baseUrl/plants/$plantId/logs'),
        headers: headers,
        body: jsonEncode({
          'log_type': logType,
          'note': note,
          'details': details,
        }),
      ).timeout(const Duration(seconds: 5));

      if (response.statusCode == 201) {
        if (!isSyncing) {
          syncOfflineLogs();
        }
        return true;
      }
      return false;
    } catch (e) {
      if (!isSyncing) {
        await CacheService().addPendingLog(plantId, logType, note, details);
        return true;
      }
      rethrow;
    }
  }

  Future<bool> updatePlantLog(int plantId, int logId, String logDate, String logType, String note, Map<String, dynamic> details) async {
    try {
      final headers = await _getHeaders();
      final response = await http.put(
        Uri.parse('$baseUrl/plants/$plantId/logs/$logId'),
        headers: headers,
        body: jsonEncode({
          'log_date': logDate,
          'log_type': logType,
          'note': note,
          'details': details,
        }),
      );
      return response.statusCode == 200;
    } catch (e) {
      print('Error updating log: $e');
      return false;
    }
  }

  Future<Map<String, dynamic>?> fetchUserInfo() async {
    try {
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/auth/me');
      final response = await http.get(Uri.parse('$baseUrl/auth/me'), headers: headers).timeout(const Duration(seconds: 6));
      if (response.statusCode == 200) {
        final userMap = jsonDecode(response.body) as Map<String, dynamic>;
        await CacheService().cacheUserProfile(userMap);
        return userMap;
      }
      return CacheService().getCachedUserProfile();
    } catch (e) {
      print('Error fetching user info: $e');
      return CacheService().getCachedUserProfile();
    }
  }

  Future<Map<String, dynamic>> changePassword(String oldPassword, String newPassword) async {
    try {
      final headers = await _getHeaders();
      final response = await http.post(
        Uri.parse('$baseUrl/auth/change-password'),
        headers: headers,
        body: jsonEncode({
          'oldPassword': oldPassword,
          'newPassword': newPassword,
        }),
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

  Future<Map<String, dynamic>?> fetchPublicPlant(String slug) async {
    try {
      final response = await http.get(
        Uri.parse('$baseUrl/plants/public/$slug'),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'PlantBookMobileApp/1.3.5 (Android; Flutter)',
        },
      );
      if (response.statusCode == 200) {
        return jsonDecode(response.body) as Map<String, dynamic>;
      }
      return null;
    } catch (e) {
      print('Error fetching public plant: $e');
      return null;
    }
  }

  Future<bool> createPublicLog(String slug, String logType, String note, Map<String, dynamic> details) async {
    try {
      final response = await http.post(
        Uri.parse('$baseUrl/plants/public/$slug/logs'),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'PlantBookMobileApp/1.3.5 (Android; Flutter)',
        },
        body: jsonEncode({
          'log_type': logType,
          'note': note,
          'details': details,
        }),
      );
      return response.statusCode == 201;
    } catch (e) {
      print('Error creating public log: $e');
      return false;
    }
  }

  Future<bool> updatePublicHealth(String slug, String healthStatus) async {
    try {
      final response = await http.patch(
        Uri.parse('$baseUrl/plants/public/$slug/health'),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'PlantBookMobileApp/1.3.5 (Android; Flutter)',
        },
        body: jsonEncode({
          'health_status': healthStatus,
        }),
      );
      return response.statusCode == 200;
    } catch (e) {
      print('Error updating public health: $e');
      return false;
    }
  }

  Future<bool> updateNfcTag(int plantId, String? nfcUid) async {
    try {
      final headers = await _getHeaders();
      final response = await http.put(
        Uri.parse('$baseUrl/plants/$plantId/nfc'),
        headers: headers,
        body: jsonEncode({
          'nfc_uid': nfcUid,
        }),
      );
      return response.statusCode == 200;
    } catch (e) {
      print('Error updating NFC tag: $e');
      return false;
    }
  }

  Future<List<Map<String, dynamic>>> fetchUsers() async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/users'), headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(response.body);
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      print('Error fetching users: $e');
      return [];
    }
  }

  Future<bool> createUser(String email, String password, String fullName, String role) async {
    try {
      final headers = await _getHeaders();
      final response = await http.post(
        Uri.parse('$baseUrl/users'),
        headers: headers,
        body: jsonEncode({
          'email': email,
          'password': password,
          'full_name': fullName,
          'role': role,
        }),
      );
      return response.statusCode == 201;
    } catch (e) {
      print('Error creating user: $e');
      return false;
    }
  }

  Future<List<Map<String, dynamic>>> fetchDevices() async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/devices'), headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(response.body);
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      print('Error fetching devices: $e');
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> fetchSchemas() async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/schemas'), headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(response.body);
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      print('Error fetching schemas: $e');
      return [];
    }
  }

  Future<String> fetchMapboxToken() async {
    if (_cachedMapboxToken != null && _cachedMapboxToken!.isNotEmpty) {
      return _cachedMapboxToken!;
    }

    if (AppConfig.mapboxPublicToken.isNotEmpty) {
      _cachedMapboxToken = AppConfig.mapboxPublicToken;
      return _cachedMapboxToken!;
    }

    try {
      final response = await http.get(
        Uri.parse('$baseUrl/config/mapbox-token'),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'PlantBookMobileApp/1.3.5 (Android; Flutter)',
        },
      ).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        final data = jsonDecode(utf8.decode(response.bodyBytes));
        final token = data['token'] as String?;
        if (token != null && token.isNotEmpty) {
          _cachedMapboxToken = token;
          return token;
        }
      }
    } catch (e) {
      print('Error fetching mapbox token: $e');
    }

    return '';
  }

  Future<List<Supply>> fetchSupplies({String? category, String? search}) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{};
      if (category != null && category.isNotEmpty && category != 'all') {
        queryParams['category'] = category;
      }
      if (search != null && search.isNotEmpty) {
        queryParams['search'] = search;
      }

      Uri uri = Uri.parse('$baseUrl/supplies');
      if (queryParams.isNotEmpty) {
        uri = uri.replace(queryParameters: queryParams);
      }
      final response = await http.get(uri, headers: headers).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(response.body);
        if ((category == null || category == 'all') && (search == null || search.isEmpty)) {
          await CacheService().cacheSupplies(body);
        }
        return body.map((e) => Supply.fromJson(e as Map<String, dynamic>)).toList();
      }
      final cached = CacheService().getCachedSupplies();
      var list = cached.map((e) => Supply.fromJson(e)).toList();
      if (category != null && category.isNotEmpty && category != 'all') {
        list = list.where((s) => s.category.toLowerCase() == category.toLowerCase()).toList();
      }
      if (search != null && search.isNotEmpty) {
        list = list.where((s) => s.name.toLowerCase().contains(search.toLowerCase())).toList();
      }
      return list;
    } catch (e) {
      print('Error fetching supplies: $e');
      final cached = CacheService().getCachedSupplies();
      var list = cached.map((e) => Supply.fromJson(e)).toList();
      if (category != null && category.isNotEmpty && category != 'all') {
        list = list.where((s) => s.category.toLowerCase() == category.toLowerCase()).toList();
      }
      if (search != null && search.isNotEmpty) {
        list = list.where((s) => s.name.toLowerCase().contains(search.toLowerCase())).toList();
      }
      return list;
    }
  }

  Future<Supply?> createSupply(Map<String, dynamic> data) async {
    try {
      final headers = await _getHeaders();
      final response = await http.post(
        Uri.parse('$baseUrl/supplies'),
        headers: headers,
        body: jsonEncode(data),
      );
      if (response.statusCode == 201 || response.statusCode == 200) {
        return Supply.fromJson(jsonDecode(response.body));
      }
      return null;
    } catch (e) {
      print('Error creating supply: $e');
      return null;
    }
  }

  Future<String?> uploadSupplyImage(List<int> fileBytes, String filename) async {
    try {
      final headers = await _getHeaders();
      final requestHeaders = Map<String, String>.from(headers)..remove('Content-Type');

      final request = http.MultipartRequest('POST', Uri.parse('$baseUrl/supplies/upload-image'))
        ..headers.addAll(requestHeaders)
        ..files.add(http.MultipartFile.fromBytes(
          'file',
          fileBytes,
          filename: filename,
        ));

      final streamedResponse = await request.send();
      final response = await http.Response.fromStream(streamedResponse);

      if (response.statusCode == 200 || response.statusCode == 201) {
        final data = jsonDecode(utf8.decode(response.bodyBytes));
        return data['url'] as String?;
      }
      return null;
    } catch (e) {
      print('Error uploading supply image: $e');
      return null;
    }
  }

  Future<Supply?> updateSupply(int id, Map<String, dynamic> data) async {
    try {
      final headers = await _getHeaders();
      final response = await http.put(
        Uri.parse('$baseUrl/supplies/$id'),
        headers: headers,
        body: jsonEncode(data),
      );
      if (response.statusCode == 200) {
        return Supply.fromJson(jsonDecode(response.body));
      }
      return null;
    } catch (e) {
      print('Error updating supply: $e');
      return null;
    }
  }

  Future<bool> deleteSupply(int id) async {
    try {
      final headers = await _getHeaders();
      final response = await http.delete(
        Uri.parse('$baseUrl/supplies/$id'),
        headers: headers,
      );
      return response.statusCode == 200;
    } catch (e) {
      print('Error deleting supply: $e');
      return false;
    }
  }

  Future<bool> recordSupplyUsage(Map<String, dynamic> data) async {
    try {
      final headers = await _getHeaders();
      final response = await http.post(
        Uri.parse('$baseUrl/supplies/usages'),
        headers: headers,
        body: jsonEncode(data),
      );
      return response.statusCode == 201 || response.statusCode == 200;
    } catch (e) {
      print('Error recording supply usage: $e');
      return false;
    }
  }

  Future<List<Map<String, dynamic>>> fetchSupplyUsages({int? farmId, String? category, int? limit}) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{};
      if (farmId != null) {
        queryParams['farm_id'] = farmId.toString();
      }
      if (category != null && category.isNotEmpty && category != 'all') {
        queryParams['category'] = category;
      }
      if (limit != null) {
        queryParams['limit'] = limit.toString();
      }

      Uri uri = Uri.parse('$baseUrl/supplies/usages');
      if (queryParams.isNotEmpty) {
        uri = uri.replace(queryParameters: queryParams);
      }

      final response = await http.get(uri, headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(response.body);
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      print('Error fetching supply usages: $e');
      return [];
    }
  }

  Future<Map<String, dynamic>?> fetchSupplyAnalytics({String period = 'month', int? year, int? farmId}) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{
        'period': period,
        'year': (year ?? DateTime.now().year).toString(),
      };
      if (farmId != null) {
        queryParams['farm_id'] = farmId.toString();
      }

      Uri uri = Uri.parse('$baseUrl/supplies/analytics');
      uri = uri.replace(queryParameters: queryParams);

      final response = await http.get(uri, headers: headers);
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body) as Map<String, dynamic>;
        await CacheService().cacheSupplyAnalytics(data);
        return data;
      }
      return CacheService().getCachedSupplyAnalytics();
    } catch (e) {
      print('Error fetching supply analytics (falling back to offline cache): $e');
      return CacheService().getCachedSupplyAnalytics();
    }
  }

  Future<List<Map<String, dynamic>>> fetchCostConsumables({int? farmId, int? userId}) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{};
      if (farmId != null) queryParams['farm_id'] = farmId.toString();
      if (userId != null) queryParams['user_id'] = userId.toString();

      Uri uri = Uri.parse('$baseUrl/costs/consumables');
      if (queryParams.isNotEmpty) uri = uri.replace(queryParameters: queryParams);

      final response = await http.get(uri, headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(response.body);
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      print('Error fetching cost consumables: $e');
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> fetchCostFixed({int? farmId, int? userId}) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{};
      if (farmId != null) queryParams['farm_id'] = farmId.toString();
      if (userId != null) queryParams['user_id'] = userId.toString();

      Uri uri = Uri.parse('$baseUrl/costs/fixed');
      if (queryParams.isNotEmpty) uri = uri.replace(queryParameters: queryParams);

      final response = await http.get(uri, headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(response.body);
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      print('Error fetching cost fixed: $e');
      return [];
    }
  }

  Future<String?> sendAiChatMessage(
    String message, {
    List<Map<String, String>>? history,
    int? activeFarmId,
    int? activePlantId,
  }) async {
    try {
      final bodyStr = jsonEncode({
        'message': message,
        'history': history ?? [],
        if (activeFarmId != null) 'active_farm_id': activeFarmId,
        if (activePlantId != null) 'active_plant_id': activePlantId,
      });
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/ai/chat',
        bodyJson: bodyStr,
      );
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/ai/chat'),
            headers: headers,
            body: bodyStr,
          )
          .timeout(AppConcepts.aiChatTimeout);

      if (response.statusCode == 200) {
        final data = jsonDecode(utf8.decode(response.bodyBytes));
        return (data['reply'] ?? data['answer']) as String?;
      } else if (response.statusCode == 429) {
        final data = jsonDecode(utf8.decode(response.bodyBytes));
        return data['error'] ??
            '⏳ Thao tác quá nhanh! Giới hạn 50 yêu cầu/giây để bảo vệ hệ thống.';
      }
      return null;
    } catch (e) {
      print('Error sending AI chat: $e');
      return null;
    }
  }

  Future<Map<String, dynamic>?> verifyNfcScan({
    required String nfcUid,
    int? plantId,
    int? counter,
    String? token,
    int issueLevel = 1,
    double? latitude,
    double? longitude,
    double? gpsAccuracy,
    double? gpsAltitude,
    DateTime? capturedAt,
  }) async {
    final String cleanUid = CryptoSecurityService.normalizeNfcUid(nfcUid);
    final String computedHmac =
        CryptoSecurityService.generateNtag213HmacSignature(
      nfcUid: cleanUid,
      issueLevel: issueLevel,
    );
    final String bodyJson = jsonEncode({
      'nfc_uid': cleanUid,
      'plant_id': plantId,
      'counter': counter,
      'token': token ?? computedHmac,
      'issue_level': issueLevel,
      'latitude': latitude,
      'longitude': longitude,
      'gps_accuracy': gpsAccuracy,
      'gps_altitude': gpsAltitude,
      'gps_srid': 4326,
      'gps_captured_at':
          (latitude != null && longitude != null)
              ? (capturedAt ?? DateTime.now()).toUtc().toIso8601String()
              : null,
    });

    try {
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/plants/nfc/verify-scan',
        bodyJson: bodyJson,
      );
      final response = await http
          .post(
            Uri.parse('$baseUrl/plants/nfc/verify-scan'),
            headers: headers,
            body: bodyJson,
          )
          .timeout(const Duration(seconds: 6));

      if (response.statusCode == 200 ||
          response.statusCode == 400 ||
          response.statusCode == 404) {
        return jsonDecode(response.body) as Map<String, dynamic>;
      }
      return null;
    } catch (e) {
      print('Error verifying NFC scan online, switching to local 5-layer crypto check: $e');
      return null;
    }
  }

  Future<Map<String, dynamic>?> syncOfflineBatch({
    required List<Map<String, dynamic>> careLogs,
    required List<Map<String, dynamic>> fieldMutations,
  }) async {
    final String bodyJson = jsonEncode({
      'care_logs': careLogs,
      'field_mutations': fieldMutations,
      'client_sync_timestamp': DateTime.now().toUtc().toIso8601String(),
    });
    try {
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/plants/offline-batch-sync',
        bodyJson: bodyJson,
      );
      final response = await http
          .post(
            Uri.parse('$baseUrl/plants/offline-batch-sync'),
            headers: headers,
            body: bodyJson,
          )
          .timeout(const Duration(seconds: 12));

      if (response.statusCode == 200 || response.statusCode == 201) {
        final decoded = jsonDecode(response.body);
        if (decoded is Map<String, dynamic>) {
          return {'success': true, ...decoded};
        }
        return {'success': true};
      }
      return null;
    } catch (e) {
      print('Offline batch sync error: $e');
      return null;
    }
  }

  Future<Map<String, dynamic>?> fetchFarmAuditLedger(int farmId) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/plants/audit-ledger/$farmId',
      );
      final response = await http
          .get(
            Uri.parse('$baseUrl/plants/audit-ledger/$farmId'),
            headers: headers,
          )
          .timeout(const Duration(seconds: 8));
      if (response.statusCode == 200) {
        return jsonDecode(response.body) as Map<String, dynamic>;
      }
      return null;
    } catch (e) {
      print('Error fetching farm audit ledger: $e');
      return null;
    }
  }

  Future<List<Plant>> fetchNearbyPlantsByGps(
    double latitude,
    double longitude, {
    double radiusMeters = 50.0,
  }) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/plants/nearby/gps',
      );
      final uri = Uri.parse('$baseUrl/plants/nearby/gps').replace(
        queryParameters: {
          'lat': latitude.toString(),
          'lng': longitude.toString(),
          'radius': radiusMeters.toString(),
        },
      );
      final response =
          await http.get(uri, headers: headers).timeout(const Duration(seconds: 6));
      if (response.statusCode == 200) {
        final decoded = jsonDecode(response.body);
        final List<dynamic> list = decoded is List
            ? decoded
            : (decoded is Map && decoded['plants'] is List
                ? decoded['plants'] as List<dynamic>
                : <dynamic>[]);
        return list
            .whereType<Map<String, dynamic>>()
            .map(Plant.fromJson)
            .toList();
      }
      return <Plant>[];
    } catch (e) {
      print('Error fetching nearby plants by GPS: $e');
      return <Plant>[];
    }
  }

  Future<bool> batchSoftDeleteLogs(List<int> logIds, {String? reason}) async {
    if (logIds.isEmpty) return false;
    final String bodyJson = jsonEncode({
      'log_ids': logIds,
      if (reason != null) 'reason': reason,
    });
    try {
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/plants/logs/batch-soft-delete',
        bodyJson: bodyJson,
      );
      final response = await http
          .post(
            Uri.parse('$baseUrl/plants/logs/batch-soft-delete'),
            headers: headers,
            body: bodyJson,
          )
          .timeout(const Duration(seconds: 8));
      return response.statusCode == 200;
    } catch (e) {
      print('Error batch soft-deleting logs: $e');
      return false;
    }
  }

  Future<List<Map<String, dynamic>>> fetchRealWeatherForecast(double lat, double lng) async {
    try {
      final url = Uri.parse(
        'https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lng&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max,windspeed_10m_max,relative_humidity_2m_mean&timezone=Asia%2FHo_Chi_Minh'
      );
      final response = await http.get(url).timeout(const Duration(seconds: 5));
      if (response.statusCode == 200) {
        final data = jsonDecode(utf8.decode(response.bodyBytes));
        final daily = data['daily'] as Map<String, dynamic>?;
        if (daily != null) {
          final times = daily['time'] as List<dynamic>? ?? [];
          final maxTemps = daily['temperature_2m_max'] as List<dynamic>? ?? [];
          final minTemps = daily['temperature_2m_min'] as List<dynamic>? ?? [];
          final rainProbs = daily['precipitation_probability_max'] as List<dynamic>? ?? [];
          final winds = daily['windspeed_10m_max'] as List<dynamic>? ?? [];
          final humidities = daily['relative_humidity_2m_mean'] as List<dynamic>? ?? [];
          final codes = daily['weathercode'] as List<dynamic>? ?? [];

          final List<Map<String, dynamic>> forecast = [];
          final weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];

          for (int i = 0; i < times.length && i < 6; i++) {
            final dateStr = times[i].toString();
            final dt = DateTime.tryParse(dateStr) ?? DateTime.now().add(Duration(days: i));
            final dayName = i == 0 ? 'Hôm nay' : weekdays[dt.weekday - 1];
            final dateFormatted = '${dt.day}/${dt.month}';
            final maxT = (maxTemps.length > i ? maxTemps[i] : 32).round();
            final minT = (minTemps.length > i ? minTemps[i] : 24).round();
            final rainP = (rainProbs.length > i ? rainProbs[i] : 20).round();
            final windSp = (winds.length > i ? winds[i] : 12).round();
            final hum = (humidities.length > i ? humidities[i] : 75).round();
            final code = (codes.length > i ? codes[i] : 0).toInt();

            String condition = 'Nắng ráo';
            String iconEmoji = '☀️';
            String advice = 'Nắng ấm: Thích hợp bón phân rễ & tưới nước buổi sáng.';
            int statusColorVal = 0xFF10B981;

            if (code >= 95) {
              condition = 'Mưa giông lớn';
              iconEmoji = '⛈️';
              advice = 'Mưa giông: Khơi thông rãnh thoát nước vườn, tránh ngập úng rễ.';
              statusColorVal = 0xFF8B5CF6;
            } else if (code >= 51 || rainP >= 60) {
              condition = 'Mưa rào rải rác';
              iconEmoji = '🌦️';
              advice = 'Mưa rào: Hạn chế phun thuốc BVTV vì dễ bị rửa trôi hoạt chất.';
              statusColorVal = 0xFF3B82F6;
            } else if (code >= 1 && code <= 3) {
              condition = 'Nhiều mây mát';
              iconEmoji = '⛅';
              advice = 'Nhiều mây mát: Thời điểm tốt nhất để làm cỏ & tỉa cành tạo tán.';
              statusColorVal = 0xFF0D9488;
            } else if (maxT >= 34) {
              condition = 'Nắng gắt';
              iconEmoji = '🌞';
              advice = 'Nắng rực rỡ: Duy trì hệ thống tưới nhỏ giọt tự động sáng sớm.';
              statusColorVal = 0xFFF59E0B;
            } else {
              condition = 'Nắng ấm';
              iconEmoji = '☀️';
              advice = 'Nắng gián đoạn: Thích hợp phun phân bón lá & bổ sung vi lượng.';
              statusColorVal = 0xFF10B981;
            }

            forecast.add({
              'day_name': dayName,
              'date_formatted': dateFormatted,
              'temp_range': '$minT°C - $maxT°C',
              'min_temp': minT,
              'max_temp': maxT,
              'rain_prob': rainP,
              'humidity': hum,
              'wind_speed': windSp,
              'condition': condition,
              'icon': iconEmoji,
              'advice': advice,
              'color_val': statusColorVal,
            });
          }
          if (forecast.isNotEmpty) return forecast;
        }
      }
    } catch (e) {
      print('Open-Meteo live API fallback: $e');
    }

    final now = DateTime.now();
    final weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
    return List.generate(6, (i) {
      final dt = now.add(Duration(days: i));
      final dayName = i == 0 ? 'Hôm nay' : weekdays[dt.weekday - 1];
      final dateFormatted = '${dt.day}/${dt.month}';

      final defaultList = [
        {'day_name': dayName, 'date_formatted': dateFormatted, 'temp_range': '25°C - 33°C', 'rain_prob': 10, 'humidity': 73, 'wind_speed': 16, 'condition': 'Nắng ấm', 'icon': '☀️', 'advice': 'Nắng ấm: Thích hợp bón phân rễ & tưới nước buổi sáng.', 'color_val': 0xFF10B981},
        {'day_name': dayName, 'date_formatted': dateFormatted, 'temp_range': '24°C - 31°C', 'rain_prob': 65, 'humidity': 82, 'wind_speed': 15, 'condition': 'Mưa rào', 'icon': '🌦️', 'advice': 'Mưa rào rải rác: Hạn chế phun thuốc sâu vì dễ bị rửa trôi.', 'color_val': 0xFF3B82F6},
        {'day_name': dayName, 'date_formatted': dateFormatted, 'temp_range': '23°C - 30°C', 'rain_prob': 20, 'humidity': 75, 'wind_speed': 10, 'condition': 'Nhiều mây mát', 'icon': '⛅', 'advice': 'Nhiều mây mát: Thời điểm tốt nhất để làm cỏ & tạo tán cây.', 'color_val': 0xFF0D9488},
        {'day_name': dayName, 'date_formatted': dateFormatted, 'temp_range': '25°C - 32°C', 'rain_prob': 15, 'humidity': 68, 'wind_speed': 14, 'condition': 'Nắng gián đoạn', 'icon': '🌤️', 'advice': 'Nắng gián đoạn: Thích hợp phun phân bón lá & vi lượng.', 'color_val': 0xFF10B981},
        {'day_name': dayName, 'date_formatted': dateFormatted, 'temp_range': '23°C - 29°C', 'rain_prob': 85, 'humidity': 88, 'wind_speed': 22, 'condition': 'Mưa giông', 'icon': '⛈️', 'advice': 'Mưa giông chiều: Khơi thông rãnh thoát nước tránh ngập úng.', 'color_val': 0xFF8B5CF6},
        {'day_name': dayName, 'date_formatted': dateFormatted, 'temp_range': '26°C - 34°C', 'rain_prob': 5, 'humidity': 62, 'wind_speed': 11, 'condition': 'Nắng rực rỡ', 'icon': '🌞', 'advice': 'Nắng rực rỡ: Duy trì hệ thống tưới nhỏ giọt tự động.', 'color_val': 0xFFF59E0B},
      ];
      return defaultList[i % defaultList.length];
    });
  }

  Future<Map<String, dynamic>> fetchNotifications() async {
    try {
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/notifications');
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/notifications'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final decoded = jsonDecode(response.body);
        if (decoded is Map<String, dynamic>) return decoded;
      }
    } catch (_) {}
    return {'success': false, 'unread_count': 0, 'notifications': []};
  }

  Future<bool> markNotificationRead(int id) async {
    try {
      final endpoint = '/api/notifications/$id/read';
      final headers = await _getHeaders(method: 'PUT', endpointPath: endpoint);
      final response = await http
          .put(Uri.parse('$baseUrl/notifications/$id/read'), headers: headers)
          .timeout(const Duration(seconds: 8));
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<bool> markAllNotificationsRead() async {
    try {
      final headers = await _getHeaders(method: 'PUT', endpointPath: '/api/notifications/read-all');
      final response = await http
          .put(Uri.parse('$baseUrl/notifications/read-all'), headers: headers)
          .timeout(const Duration(seconds: 8));
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<bool> deleteNotification(int id) async {
    try {
      final endpoint = '/api/notifications/$id';
      final headers = await _getHeaders(method: 'DELETE', endpointPath: endpoint);
      final response = await http
          .delete(Uri.parse('$baseUrl/notifications/$id'), headers: headers)
          .timeout(const Duration(seconds: 8));
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<Map<String, dynamic>> fetchNotificationPreferences() async {
    try {
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/notifications/preferences');
      final response = await http
          .get(Uri.parse('$baseUrl/notifications/preferences'), headers: headers)
          .timeout(const Duration(seconds: 8));
      if (response.statusCode == 200) {
        final decoded = jsonDecode(response.body);
        if (decoded is Map<String, dynamic> && decoded['preferences'] is Map) {
          return Map<String, dynamic>.from(decoded['preferences'] as Map);
        }
      }
    } catch (_) {}
    return {
      'sound_enabled': true,
      'sound_profile': 'chime',
      'quiet_hours_enabled': false,
      'quiet_start': '22:00',
      'quiet_end': '06:00'
    };
  }

  Future<bool> updateNotificationPreferences(Map<String, dynamic> prefs) async {
    try {
      final bodyStr = jsonEncode(prefs);
      final headers = await _getHeaders(
        method: 'PUT',
        endpointPath: '/api/notifications/preferences',
        bodyJson: bodyStr,
      );
      final response = await http
          .put(Uri.parse('$baseUrl/notifications/preferences'), headers: headers, body: bodyStr)
          .timeout(const Duration(seconds: 8));
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<bool> registerPushToken({
    required String platform,
    required String token,
    String? deviceLabel,
  }) async {
    try {
      final bodyStr = jsonEncode({
        'platform': platform,
        'token': token,
        if (deviceLabel != null) 'device_label': deviceLabel,
      });
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/notifications/push-token',
        bodyJson: bodyStr,
      );
      final response = await http
          .post(Uri.parse('$baseUrl/notifications/push-token'), headers: headers, body: bodyStr)
          .timeout(const Duration(seconds: 8));
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<List<Map<String, dynamic>>> fetchIotModules({int? farmId}) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/admin/iot-modules',
      );
      Uri uri = Uri.parse('$baseUrl/admin/iot-modules');
      if (farmId != null) {
        uri = uri.replace(queryParameters: {'farm_id': farmId.toString()});
      }
      final response = await _httpClient
          .get(uri, headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(response.body);
        final List<dynamic> rawList = decoded is List
            ? decoded
            : (decoded is Map && decoded['modules'] is List
                ? decoded['modules'] as List<dynamic>
                : <dynamic>[]);
        var modules = rawList
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (farmId != null) {
          modules = modules
              .where((m) =>
                  int.tryParse(m['farm_id']?.toString() ?? '') == farmId)
              .toList();
        }
        return modules;
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching IoT modules: $e');
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> fetchIotCustomers() async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/admin/iot-modules/customers',
      );
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/admin/iot-modules/customers'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(response.body);
        final List<dynamic> rawList = decoded is List
            ? decoded
            : (decoded is Map && decoded['customers'] is List
                ? decoded['customers'] as List<dynamic>
                : <dynamic>[]);
        return rawList
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching IoT customers: $e');
      return [];
    }
  }

  Future<Map<String, dynamic>> saveIotModule(
    Map<String, dynamic> payload, {
    int? id,
  }) async {
    try {
      final isUpdate = id != null;
      final method = isUpdate ? 'PUT' : 'POST';
      final endpointPath =
          isUpdate ? '/api/admin/iot-modules/$id' : '/api/admin/iot-modules';
      final url = isUpdate
          ? '$baseUrl/admin/iot-modules/$id'
          : '$baseUrl/admin/iot-modules';
      final bodyJson = jsonEncode(payload);
      final headers = await _getHeaders(
        method: method,
        endpointPath: endpointPath,
        bodyJson: bodyJson,
      );
      final response = isUpdate
          ? await _httpClient
              .put(Uri.parse(url), headers: headers, body: bodyJson)
              .timeout(AppConcepts.defaultHttpTimeout)
          : await _httpClient
              .post(Uri.parse(url), headers: headers, body: bodyJson)
              .timeout(AppConcepts.defaultHttpTimeout);

      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(response.body) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = (response.statusCode == 200 || response.statusCode == 201) &&
            map['success'] != false;
        return {
          'success': ok,
          'message': map['message'] ??
              map['error'] ??
              (ok
                  ? 'Lưu cấu hình module IoT thành công.'
                  : 'Lưu cấu hình module IoT thất bại.'),
          'module': map['module'] is Map
              ? Map<String, dynamic>.from(map['module'] as Map)
              : null,
          if (map['code'] != null) 'code': map['code'],
        };
      }
      return {
        'success': response.statusCode == 200 || response.statusCode == 201,
        'message': response.statusCode == 200 || response.statusCode == 201
            ? 'Lưu cấu hình module IoT thành công.'
            : 'Lưu cấu hình module IoT thất bại (${response.statusCode}).',
        'module': null,
      };
    } catch (e) {
      return {
        'success': false,
        'message': 'Lỗi kết nối khi lưu module IoT: $e',
        'module': null,
      };
    }
  }

  Future<Map<String, dynamic>> testIotModule(int id) async {
    try {
      final endpointPath = '/api/admin/iot-modules/$id/test';
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: endpointPath,
        bodyJson: '{}',
      );
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/admin/iot-modules/$id/test'),
            headers: headers,
            body: '{}',
          )
          .timeout(const Duration(seconds: 20));
      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(response.body) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = response.statusCode == 200 &&
            (map['success'] == true || map['ok'] == true);
        return {
          ...map,
          'success': ok,
          if (!map.containsKey('status') && map.containsKey('http_status'))
            'status': map['http_status'],
          if (!map.containsKey('message'))
            'message': map['diagnostic_message'] ??
                map['error'] ??
                (ok ? 'Kết nối thành công.' : 'Kiểm tra kết nối thất bại.'),
        };
      }
      return {
        'success': false,
        'status': response.statusCode,
        'message': 'Phản hồi không hợp lệ (${response.statusCode}).',
      };
    } catch (e) {
      return {
        'success': false,
        'status': 0,
        'message': 'Không thể kiểm tra kết nối module IoT: $e',
      };
    }
  }

  Future<Map<String, dynamic>> inspectIotModuleConnection(
    Map<String, dynamic> payload,
  ) async {
    try {
      const endpointPath = '/api/admin/iot-modules/test-connection';
      final bodyJson = jsonEncode(payload);
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: endpointPath,
        bodyJson: bodyJson,
      );
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/admin/iot-modules/test-connection'),
            headers: headers,
            body: bodyJson,
          )
          .timeout(const Duration(seconds: 20));
      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(response.body) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = response.statusCode == 200 &&
            (map['ok'] == true || map['success'] == true);
        return {
          ...map,
          'success': ok,
          'http_status': map['http_status'] ?? response.statusCode,
          'message': map['diagnostic_message'] ??
              map['error'] ??
              (ok
                  ? 'Đọc REST API & phân tích trường ISO thành công!'
                  : 'Kiểm tra kết nối thất bại.'),
        };
      }
      return {
        'success': false,
        'http_status': response.statusCode,
        'message': 'Phản hồi không hợp lệ (${response.statusCode}).',
      };
    } catch (e) {
      return {
        'success': false,
        'http_status': 0,
        'message': 'Không thể đọc dữ liệu API module IoT: $e',
      };
    }
  }

  Future<Map<String, dynamic>> deleteIotModule(int id) async {
    try {
      final endpointPath = '/api/admin/iot-modules/$id';
      final headers = await _getHeaders(
        method: 'DELETE',
        endpointPath: endpointPath,
      );
      final response = await _httpClient
          .delete(
            Uri.parse('$baseUrl/admin/iot-modules/$id'),
            headers: headers,
          )
          .timeout(AppConcepts.defaultHttpTimeout);
      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(response.body) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = response.statusCode == 200 && map['success'] != false;
        return {
          'success': ok,
          'message': map['message'] ??
              map['error'] ??
              (ok
                  ? 'Đã gỡ Module IoT khỏi trang trại.'
                  : 'Không thể gỡ Module IoT.'),
        };
      }
      final ok = response.statusCode == 200 || response.statusCode == 204;
      return {
        'success': ok,
        'message': ok
            ? 'Đã gỡ Module IoT khỏi trang trại.'
            : 'Không thể gỡ Module IoT (${response.statusCode}).',
      };
    } catch (e) {
      return {
        'success': false,
        'message': 'Lỗi kết nối khi gỡ Module IoT: $e',
      };
    }
  }

  Future<List<Map<String, dynamic>>> fetchAllPlantMedia({
    String? mediaType,
  }) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/plants/media/all',
      );
      Uri uri = Uri.parse('$baseUrl/plants/media/all');
      if (mediaType != null &&
          mediaType.trim().isNotEmpty &&
          mediaType.trim().toLowerCase() != 'all') {
        uri = uri.replace(queryParameters: {'media_type': mediaType.trim()});
      }
      final response = await _httpClient
          .get(uri, headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(response.body);
        final List<dynamic> rawList = decoded is List
            ? decoded
            : (decoded is Map && decoded['media'] is List
                ? decoded['media'] as List<dynamic>
                : <dynamic>[]);
        var items = rawList
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mediaType != null &&
            mediaType.trim().isNotEmpty &&
            mediaType.trim().toLowerCase() != 'all') {
          final targetType = mediaType.trim().toLowerCase();
          items = items.where((item) {
            final itemType = (item['media_type'] ?? '').toString().toLowerCase();
            if (itemType.isNotEmpty) return itemType == targetType;
            final rawUrl =
                (item['file_url'] ?? item['url'] ?? '').toString().toLowerCase();
            final isVideo = rawUrl.endsWith('.mp4') ||
                rawUrl.endsWith('.mov') ||
                rawUrl.endsWith('.webm');
            return targetType == 'video' ? isVideo : !isVideo;
          }).toList();
        }
        return items;
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching plant media: $e');
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> fetchAdminSupplies({int? farmId}) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/supplies',
      );
      Uri uri = Uri.parse('$baseUrl/supplies');
      if (farmId != null) {
        uri = uri.replace(queryParameters: {'farm_id': farmId.toString()});
      }
      final response = await _httpClient
          .get(uri, headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(response.body);
        final List<dynamic> rawList = decoded is List
            ? decoded
            : (decoded is Map && decoded['supplies'] is List
                ? decoded['supplies'] as List<dynamic>
                : <dynamic>[]);
        return rawList
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching admin supplies: $e');
      return [];
    }
  }

  Future<Map<String, dynamic>> fetchFarmNfcInventory(int farmId) async {
    try {
      final endpointPath = '/api/plants/farms/$farmId/nfc-inventory';
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: endpointPath,
      );
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/plants/farms/$farmId/nfc-inventory'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(response.body);
        if (decoded is Map) {
          final map = Map<String, dynamic>.from(decoded);
          final rawItems = map['items'] is List
              ? map['items'] as List<dynamic>
              : (map['tags'] is List ? map['tags'] as List<dynamic> : <dynamic>[]);
          final items = rawItems
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
          final stats = map['stats'] is Map
              ? Map<String, dynamic>.from(map['stats'] as Map)
              : <String, dynamic>{
                  'total': items.length,
                  'assigned': items
                      .where((r) => r['status'] == 'assigned' || r['plant_id'] != null)
                      .length,
                  'unassigned': items
                      .where((r) => r['status'] != 'assigned' && r['plant_id'] == null)
                      .length,
                };
          return {
            'success': map['success'] != false,
            'stats': stats,
            'items': items,
            'tags': items,
          };
        }
      }
      return {
        'success': false,
        'error': 'Không thể tải kho thẻ NFC (${response.statusCode})',
        'stats': {'total': 0, 'assigned': 0, 'unassigned': 0},
        'items': <Map<String, dynamic>>[],
      };
    } catch (e) {
      return {
        'success': false,
        'error': 'Lỗi kết nối kho thẻ NFC: $e',
        'stats': {'total': 0, 'assigned': 0, 'unassigned': 0},
        'items': <Map<String, dynamic>>[],
      };
    }
  }

  Future<Map<String, dynamic>> syncFarmNfcInventory(int farmId) async {
    try {
      final endpointPath = '/api/plants/farms/$farmId/nfc-inventory/sync';
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: endpointPath,
        bodyJson: '{}',
      );
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/plants/farms/$farmId/nfc-inventory/sync'),
            headers: headers,
            body: '{}',
          )
          .timeout(AppConcepts.defaultHttpTimeout);
      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(response.body) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = response.statusCode == 200 && map['success'] != false;
        return {
          ...map,
          'success': ok,
          'message': map['message'] ??
              map['error'] ??
              (ok ? 'Đã đồng bộ kho thẻ NFC.' : 'Không thể đồng bộ kho thẻ.'),
        };
      }
      return {
        'success': response.statusCode == 200,
        'message': response.statusCode == 200
            ? 'Đã đồng bộ kho thẻ NFC.'
            : 'Lỗi đồng bộ (${response.statusCode}).',
      };
    } catch (e) {
      return {
        'success': false,
        'message': 'Lỗi kết nối khi đồng bộ kho thẻ NFC: $e',
      };
    }
  }

  Future<Map<String, dynamic>> addFarmNfcBatch(
    int farmId,
    List<String> uids,
  ) async {
    try {
      final endpointPath = '/api/plants/farms/$farmId/nfc-inventory/batch';
      final bodyJson = jsonEncode({'uids': uids});
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: endpointPath,
        bodyJson: bodyJson,
      );
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/plants/farms/$farmId/nfc-inventory/batch'),
            headers: headers,
            body: bodyJson,
          )
          .timeout(AppConcepts.defaultHttpTimeout);
      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(response.body) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = (response.statusCode == 200 || response.statusCode == 201) &&
            map['success'] != false;
        return {
          ...map,
          'success': ok,
          'message': map['message'] ??
              map['error'] ??
              (ok ? 'Đã nhập lô thẻ NFC vào kho.' : 'Nhập lô thẻ thất bại.'),
        };
      }
      return {
        'success': response.statusCode == 200 || response.statusCode == 201,
        'message': 'Phản hồi máy chủ (${response.statusCode}).',
      };
    } catch (e) {
      return {
        'success': false,
        'message': 'Lỗi kết nối khi nhập lô thẻ NFC: $e',
      };
    }
  }

  Future<Map<String, dynamic>> unassignFarmNfcTag(int farmId, int tagId) async {
    try {
      final endpointPath = '/api/plants/farms/$farmId/nfc-inventory/$tagId/unassign';
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: endpointPath,
        bodyJson: '{}',
      );
      final response = await _httpClient
          .post(
            Uri.parse('$baseUrl/plants/farms/$farmId/nfc-inventory/$tagId/unassign'),
            headers: headers,
            body: '{}',
          )
          .timeout(AppConcepts.defaultHttpTimeout);
      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(response.body) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = response.statusCode == 200 && map['success'] != false;
        return {
          ...map,
          'success': ok,
          'message': map['message'] ??
              map['error'] ??
              (ok ? 'Đã gỡ thẻ NFC về lại kho.' : 'Không thể gỡ thẻ NFC.'),
        };
      }
      return {
        'success': response.statusCode == 200,
        'message': response.statusCode == 200
            ? 'Đã gỡ thẻ NFC về lại kho.'
            : 'Không thể gỡ thẻ NFC (${response.statusCode}).',
      };
    } catch (e) {
      return {
        'success': false,
        'message': 'Lỗi kết nối khi gỡ thẻ NFC: $e',
      };
    }
  }
}

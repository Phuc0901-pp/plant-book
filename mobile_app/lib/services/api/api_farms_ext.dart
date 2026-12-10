part of '../api_service.dart';

extension ApiFarmsExt on ApiService {
  Future<void> warmUpOfflineCache({Function(String status, double progress)? onProgress}) async {
    try {
      onProgress?.call('Đang lưu thông tin tài khoản người dùng...', 0.15);
      final userInfo = await fetchUserInfo();
      if (userInfo != null) await CacheService().cacheUserProfile(userInfo);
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
      debugPrint('Error warming up offline cache: $e');
    }
  }

  Future<List<Farm>> fetchFarms() async {
    try {
      final headers = await _getHeaders();
      final response = await http
          .get(Uri.parse('$baseUrl/farms'), headers: headers)
          .timeout(const Duration(seconds: 5));
      if (response.statusCode == 200) {
        _triggerAutoSyncIfPending();
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        await CacheService().cacheFarms(body);
        return body.map((item) => Farm.fromJson(Map<String, dynamic>.from(item as Map))).toList();
      }
      throw Exception('Failed to load farms');
    } catch (e) {
      final cached = CacheService().getCachedFarms();
      if (cached.isNotEmpty) return cached.map((item) => Farm.fromJson(item)).toList();
      return [];
    }
  }

  Future<Map<String, dynamic>?> fetchFarmIoTData(int farmId) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/farms/$farmId/iot-data',
      );
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/farms/$farmId/iot-data'), headers: headers)
          .timeout(const Duration(seconds: 18));
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(utf8.decode(response.bodyBytes));
        if (decoded is Map) return Map<String, dynamic>.from(decoded);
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
          .post(Uri.parse('$baseUrl/farms/$farmId/iot-data/refresh'), headers: headers)
          .timeout(const Duration(seconds: 18));
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(utf8.decode(response.bodyBytes));
        if (decoded is Map) return Map<String, dynamic>.from(decoded);
      }
      return null;
    } catch (e) {
      debugPrint('Error refreshing IoT data: $e');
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
          .get(Uri.parse('$baseUrl/plants/audit-ledger/$farmId'), headers: headers)
          .timeout(const Duration(seconds: 8));
      if (response.statusCode == 200) {
        return jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
      }
      return null;
    } catch (e) {
      debugPrint('Error fetching farm audit ledger: $e');
      return null;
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
        final tok = data['token'] as String?;
        if (tok != null && tok.isNotEmpty) {
          _cachedMapboxToken = tok;
          return tok;
        }
      }
    } catch (e) {
      debugPrint('Error fetching mapbox token: $e');
    }
    return '';
  }
}

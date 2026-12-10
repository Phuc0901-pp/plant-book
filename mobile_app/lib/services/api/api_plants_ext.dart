part of '../api_service.dart';

extension ApiPlantsExt on ApiService {
  Future<List<Plant>> fetchPlants() async {
    try {
      final headers = await _getHeaders();
      final response = await http
          .get(Uri.parse('$baseUrl/plants'), headers: headers)
          .timeout(const Duration(seconds: 5));
      if (response.statusCode == 200) {
        _triggerAutoSyncIfPending();
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        await CacheService().cachePlants(body);
        return body.map((item) => Plant.fromJson(Map<String, dynamic>.from(item as Map))).toList();
      }
      throw Exception('Failed to load plants');
    } catch (e) {
      final cached = CacheService().getCachedPlants();
      if (cached.isNotEmpty) return cached.map((item) => Plant.fromJson(item)).toList();
      return [];
    }
  }

  Future<Map<String, dynamic>?> fetchPlantDetail(int plantId) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/plants/$plantId',
      );
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/plants/$plantId'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200 && response.body.isNotEmpty) {
        final dynamic decoded = jsonDecode(utf8.decode(response.bodyBytes));
        if (decoded is Map) return Map<String, dynamic>.from(decoded);
      }
      return null;
    } catch (e) {
      debugPrint('Error fetching plant detail #$plantId: $e');
      return null;
    }
  }

  Future<List<PlantLog>> fetchPlantLogs(int plantId) async {
    try {
      final headers = await _getHeaders();
      final response = await http
          .get(Uri.parse('$baseUrl/plants/$plantId/logs'), headers: headers)
          .timeout(const Duration(seconds: 5));
      if (response.statusCode == 200) {
        _triggerAutoSyncIfPending();
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        await CacheService().cachePlantLogs(plantId, body);
        return body.map((item) => PlantLog.fromJson(Map<String, dynamic>.from(item as Map))).toList();
      }
      throw Exception('Failed to load logs');
    } catch (e) {
      final cached = CacheService().getCachedPlantLogs(plantId);
      if (cached.isNotEmpty) return cached.map((item) => PlantLog.fromJson(item)).toList();
      return [];
    }
  }

  Future<List<PlantLog>> fetchRecentLogs({int days = 30}) async {
    try {
      final headers = await _getHeaders();
      final response = await http
          .get(Uri.parse('$baseUrl/plants/logs/recent?days=$days'), headers: headers)
          .timeout(const Duration(seconds: 8));
      if (response.statusCode == 200) {
        _triggerAutoSyncIfPending();
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        await CacheService().cacheRecentLogs(body);
        return body.map((item) => PlantLog.fromJson(Map<String, dynamic>.from(item as Map))).toList();
      }
      return CacheService().getCachedRecentLogs().map((item) => PlantLog.fromJson(item)).toList();
    } catch (e) {
      debugPrint('Error fetching recent logs: $e');
      return CacheService().getCachedRecentLogs().map((item) => PlantLog.fromJson(item)).toList();
    }
  }

  Future<bool> createPlantLog(
    int plantId,
    String logType,
    String note,
    Map<String, dynamic> details, {
    bool isSyncing = false,
  }) async {
    try {
      final headers = await _getHeaders();
      final response = await http
          .post(
            Uri.parse('$baseUrl/plants/$plantId/logs'),
            headers: headers,
            body: jsonEncode({'log_type': logType, 'note': note, 'details': details}),
          )
          .timeout(const Duration(seconds: 5));
      if (response.statusCode == 201) {
        if (!isSyncing) syncOfflineLogs();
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

  Future<bool> updatePlantLog(
    int plantId,
    int logId,
    String logDate,
    String logType,
    String note,
    Map<String, dynamic> details,
  ) async {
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
      debugPrint('Error updating log: $e');
      return false;
    }
  }

  Future<bool> batchSoftDeleteLogs(List<int> logIds, {String? reason}) async {
    if (logIds.isEmpty) return false;
    final bodyJson = jsonEncode({'log_ids': logIds, if (reason != null) 'reason': reason});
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
      debugPrint('Error batch soft-deleting logs: $e');
      return false;
    }
  }
}

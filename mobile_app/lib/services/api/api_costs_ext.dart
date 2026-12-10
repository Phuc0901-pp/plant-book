part of '../api_service.dart';

extension ApiCostsMediaExt on ApiService {
  Future<Map<String, dynamic>?> fetchSupplyAnalytics({
    String period = 'month',
    int? year,
    int? farmId,
  }) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{
        'period': period,
        'year': (year ?? DateTime.now().year).toString(),
        if (farmId != null) 'farm_id': farmId.toString(),
      };
      final uri = Uri.parse('$baseUrl/supplies/analytics').replace(queryParameters: queryParams);
      final response = await http.get(uri, headers: headers);
      if (response.statusCode == 200) {
        final data = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
        await CacheService().cacheSupplyAnalytics(data);
        return data;
      }
      return CacheService().getCachedSupplyAnalytics();
    } catch (e) {
      debugPrint('Error fetching supply analytics: $e');
      return CacheService().getCachedSupplyAnalytics();
    }
  }

  Future<List<Map<String, dynamic>>> fetchCostConsumables({int? farmId, int? userId}) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{
        if (farmId != null) 'farm_id': farmId.toString(),
        if (userId != null) 'user_id': userId.toString(),
      };
      Uri uri = Uri.parse('$baseUrl/costs/consumables');
      if (queryParams.isNotEmpty) uri = uri.replace(queryParameters: queryParams);
      final response = await http.get(uri, headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching cost consumables: $e');
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> fetchCostFixed({int? farmId, int? userId}) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{
        if (farmId != null) 'farm_id': farmId.toString(),
        if (userId != null) 'user_id': userId.toString(),
      };
      Uri uri = Uri.parse('$baseUrl/costs/fixed');
      if (queryParams.isNotEmpty) uri = uri.replace(queryParameters: queryParams);
      final response = await http.get(uri, headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching cost fixed: $e');
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> fetchAllPlantMedia({String? mediaType}) async {
    try {
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/plants/media/all');
      Uri uri = Uri.parse('$baseUrl/plants/media/all');
      final trimmedType = mediaType?.trim();
      if (trimmedType != null && trimmedType.isNotEmpty && trimmedType.toLowerCase() != 'all') {
        uri = uri.replace(queryParameters: {'media_type': trimmedType});
      }
      final response = await _httpClient
          .get(uri, headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(utf8.decode(response.bodyBytes));
        final List<dynamic> rawList = decoded is List
            ? decoded
            : (decoded is Map && decoded['media'] is List ? decoded['media'] as List<dynamic> : <dynamic>[]);
        var items = rawList.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
        if (trimmedType != null && trimmedType.isNotEmpty && trimmedType.toLowerCase() != 'all') {
          final targetType = trimmedType.toLowerCase();
          items = items.where((item) {
            final itemType = (item['media_type'] ?? '').toString().toLowerCase();
            if (itemType.isNotEmpty) return itemType == targetType;
            final rawUrl = (item['file_url'] ?? item['url'] ?? '').toString().toLowerCase();
            final isVideo = rawUrl.endsWith('.mp4') || rawUrl.endsWith('.mov') || rawUrl.endsWith('.webm');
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
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/supplies');
      Uri uri = Uri.parse('$baseUrl/supplies');
      if (farmId != null) uri = uri.replace(queryParameters: {'farm_id': farmId.toString()});
      final response = await _httpClient
          .get(uri, headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(utf8.decode(response.bodyBytes));
        final List<dynamic> rawList = decoded is List
            ? decoded
            : (decoded is Map && decoded['supplies'] is List ? decoded['supplies'] as List<dynamic> : <dynamic>[]);
        return rawList.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching admin supplies: $e');
      return [];
    }
  }
}

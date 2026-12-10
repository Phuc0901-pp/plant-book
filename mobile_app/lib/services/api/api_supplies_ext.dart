part of '../api_service.dart';

extension ApiSuppliesExt on ApiService {
  List<Supply> _filterCachedSupplies(String? category, String? search) {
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
      if (queryParams.isNotEmpty) uri = uri.replace(queryParameters: queryParams);
      final response = await http.get(uri, headers: headers).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        if ((category == null || category == 'all') && (search == null || search.isEmpty)) {
          await CacheService().cacheSupplies(body);
        }
        return body.map((e) => Supply.fromJson(e as Map<String, dynamic>)).toList();
      }
      return _filterCachedSupplies(category, search);
    } catch (e) {
      debugPrint('Error fetching supplies: $e');
      return _filterCachedSupplies(category, search);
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
        return Supply.fromJson(jsonDecode(utf8.decode(response.bodyBytes)));
      }
      return null;
    } catch (e) {
      debugPrint('Error creating supply: $e');
      return null;
    }
  }

  Future<String?> uploadSupplyImage(List<int> fileBytes, String filename) async {
    try {
      final headers = await _getHeaders();
      final requestHeaders = Map<String, String>.from(headers)..remove('Content-Type');
      final request = http.MultipartRequest('POST', Uri.parse('$baseUrl/supplies/upload-image'))
        ..headers.addAll(requestHeaders)
        ..files.add(http.MultipartFile.fromBytes('file', fileBytes, filename: filename));
      final streamedResponse = await request.send();
      final response = await http.Response.fromStream(streamedResponse);
      if (response.statusCode == 200 || response.statusCode == 201) {
        final data = jsonDecode(utf8.decode(response.bodyBytes));
        return data['url'] as String?;
      }
      return null;
    } catch (e) {
      debugPrint('Error uploading supply image: $e');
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
        return Supply.fromJson(jsonDecode(utf8.decode(response.bodyBytes)));
      }
      return null;
    } catch (e) {
      debugPrint('Error updating supply: $e');
      return null;
    }
  }

  Future<bool> deleteSupply(int id) async {
    try {
      final headers = await _getHeaders();
      final response = await http.delete(Uri.parse('$baseUrl/supplies/$id'), headers: headers);
      return response.statusCode == 200;
    } catch (e) {
      debugPrint('Error deleting supply: $e');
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
      debugPrint('Error recording supply usage: $e');
      return false;
    }
  }

  Future<List<Map<String, dynamic>>> fetchSupplyUsages({
    int? farmId,
    String? category,
    int? limit,
  }) async {
    try {
      final headers = await _getHeaders();
      final queryParams = <String, String>{};
      if (farmId != null) queryParams['farm_id'] = farmId.toString();
      if (category != null && category.isNotEmpty && category != 'all') {
        queryParams['category'] = category;
      }
      if (limit != null) queryParams['limit'] = limit.toString();
      Uri uri = Uri.parse('$baseUrl/supplies/usages');
      if (queryParams.isNotEmpty) uri = uri.replace(queryParameters: queryParams);
      final response = await http.get(uri, headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching supply usages: $e');
      return [];
    }
  }
}

part of '../api_service.dart';

extension ApiIotModulesExt on ApiService {
  Future<List<Map<String, dynamic>>> fetchIotModules({int? farmId}) async {
    try {
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/admin/iot-modules');
      Uri uri = Uri.parse('$baseUrl/admin/iot-modules');
      if (farmId != null) uri = uri.replace(queryParameters: {'farm_id': farmId.toString()});
      final response = await _httpClient.get(uri, headers: headers).timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(utf8.decode(response.bodyBytes));
        final List<dynamic> rawList = decoded is List
            ? decoded
            : (decoded is Map && decoded['modules'] is List ? decoded['modules'] as List<dynamic> : <dynamic>[]);
        var modules = rawList.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
        if (farmId != null) {
          modules = modules.where((m) => int.tryParse(m['farm_id']?.toString() ?? '') == farmId).toList();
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
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/admin/iot-modules/customers');
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/admin/iot-modules/customers'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(utf8.decode(response.bodyBytes));
        final List<dynamic> rawList = decoded is List
            ? decoded
            : (decoded is Map && decoded['customers'] is List ? decoded['customers'] as List<dynamic> : <dynamic>[]);
        return rawList.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching IoT customers: $e');
      return [];
    }
  }

  Future<Map<String, dynamic>> saveIotModule(Map<String, dynamic> payload, {int? id}) async {
    try {
      final isUpdate = id != null;
      final endpointPath = isUpdate ? '/api/admin/iot-modules/$id' : '/api/admin/iot-modules';
      final url = isUpdate ? '$baseUrl/admin/iot-modules/$id' : '$baseUrl/admin/iot-modules';
      final bodyJson = jsonEncode(payload);
      final headers = await _getHeaders(
        method: isUpdate ? 'PUT' : 'POST',
        endpointPath: endpointPath,
        bodyJson: bodyJson,
      );
      final response = isUpdate
          ? await _httpClient.put(Uri.parse(url), headers: headers, body: bodyJson).timeout(AppConcepts.defaultHttpTimeout)
          : await _httpClient.post(Uri.parse(url), headers: headers, body: bodyJson).timeout(AppConcepts.defaultHttpTimeout);
      final dynamic decoded = response.body.isNotEmpty ? jsonDecode(utf8.decode(response.bodyBytes)) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = (response.statusCode == 200 || response.statusCode == 201) && map['success'] != false;
        return {
          'success': ok,
          'message': map['message'] ?? map['error'] ?? (ok ? 'Lưu cấu hình module IoT thành công.' : 'Lưu cấu hình module IoT thất bại.'),
          'module': map['module'] is Map ? Map<String, dynamic>.from(map['module'] as Map) : null,
          if (map['code'] != null) 'code': map['code'],
        };
      }
      final ok = response.statusCode == 200 || response.statusCode == 201;
      return {
        'success': ok,
        'message': ok ? 'Lưu cấu hình module IoT thành công.' : 'Lưu cấu hình module IoT thất bại (${response.statusCode}).',
        'module': null,
      };
    } catch (e) {
      return {'success': false, 'message': 'Lỗi kết nối khi lưu module IoT: $e', 'module': null};
    }
  }

  Future<Map<String, dynamic>> deleteIotModule(int id) async {
    try {
      final headers = await _getHeaders(method: 'DELETE', endpointPath: '/api/admin/iot-modules/$id');
      final response = await _httpClient
          .delete(Uri.parse('$baseUrl/admin/iot-modules/$id'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      final dynamic decoded = response.body.isNotEmpty ? jsonDecode(utf8.decode(response.bodyBytes)) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = response.statusCode == 200 && map['success'] != false;
        return {
          'success': ok,
          'message': map['message'] ?? map['error'] ?? (ok ? 'Đã gỡ Module IoT khỏi trang trại.' : 'Không thể gỡ Module IoT.'),
        };
      }
      final ok = response.statusCode == 200 || response.statusCode == 204;
      return {
        'success': ok,
        'message': ok ? 'Đã gỡ Module IoT khỏi trang trại.' : 'Không thể gỡ Module IoT (${response.statusCode}).',
      };
    } catch (e) {
      return {'success': false, 'message': 'Lỗi kết nối khi gỡ Module IoT: $e'};
    }
  }
}

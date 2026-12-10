part of '../api_service.dart';

extension ApiAdminExt on ApiService {
  Future<List<Map<String, dynamic>>> fetchUsers() async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/users'), headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching users: $e');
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
      debugPrint('Error creating user: $e');
      return false;
    }
  }

  Future<List<Map<String, dynamic>>> fetchDevices() async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/devices'), headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching devices: $e');
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> fetchSchemas() async {
    try {
      final headers = await _getHeaders();
      final response = await http.get(Uri.parse('$baseUrl/schemas'), headers: headers);
      if (response.statusCode == 200) {
        final List<dynamic> body = jsonDecode(utf8.decode(response.bodyBytes));
        return body.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching schemas: $e');
      return [];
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
          .post(Uri.parse('$baseUrl/admin/iot-modules/$id/test'), headers: headers, body: '{}')
          .timeout(const Duration(seconds: 20));
      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(utf8.decode(response.bodyBytes)) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = response.statusCode == 200 && (map['success'] == true || map['ok'] == true);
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
      return {'success': false, 'status': response.statusCode, 'message': 'Phản hồi không hợp lệ (${response.statusCode}).'};
    } catch (e) {
      return {'success': false, 'status': 0, 'message': 'Không thể kiểm tra kết nối module IoT: $e'};
    }
  }

  Future<Map<String, dynamic>> inspectIotModuleConnection(Map<String, dynamic> payload) async {
    try {
      const endpointPath = '/api/admin/iot-modules/test-connection';
      final bodyJson = jsonEncode(payload);
      final headers = await _getHeaders(method: 'POST', endpointPath: endpointPath, bodyJson: bodyJson);
      final response = await _httpClient
          .post(Uri.parse('$baseUrl/admin/iot-modules/test-connection'), headers: headers, body: bodyJson)
          .timeout(const Duration(seconds: 20));
      final dynamic decoded =
          response.body.isNotEmpty ? jsonDecode(utf8.decode(response.bodyBytes)) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = response.statusCode == 200 && (map['ok'] == true || map['success'] == true);
        return {
          ...map,
          'success': ok,
          'http_status': map['http_status'] ?? response.statusCode,
          'message': map['diagnostic_message'] ??
              map['error'] ??
              (ok ? 'Đọc REST API & phân tích trường ISO thành công!' : 'Kiểm tra kết nối thất bại.'),
        };
      }
      return {'success': false, 'http_status': response.statusCode, 'message': 'Phản hồi không hợp lệ (${response.statusCode}).'};
    } catch (e) {
      return {'success': false, 'http_status': 0, 'message': 'Không thể đọc dữ liệu API module IoT: $e'};
    }
  }
}

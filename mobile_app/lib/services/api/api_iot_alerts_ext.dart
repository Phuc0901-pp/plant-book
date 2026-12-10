part of '../api_service.dart';

extension ApiIotAlertsExt on ApiService {
  List<Map<String, dynamic>> _mapList(dynamic raw) =>
      raw is List ? raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];

  dynamic _decodeBody(http.Response res) =>
      res.bodyBytes.isNotEmpty ? jsonDecode(utf8.decode(res.bodyBytes)) : null;

  Future<Map<String, dynamic>> getAlertRuleSources() async {
    try {
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/notifications/rule-sources');
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/notifications/rule-sources'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      final decoded = _decodeBody(response);
      if (response.statusCode == 200 && decoded is Map) {
        final farms = _mapList(decoded['farms']).map((f) {
          final devs = _mapList(f['devices']).map((d) {
            return {...d, 'metrics': _mapList(d['metrics'])};
          }).toList();
          return {...f, 'devices': devs};
        }).toList();
        return {
          'success': decoded['success'] != false,
          'farms': farms,
          'fallback_metrics': _mapList(decoded['fallback_metrics']),
        };
      }
      final err = decoded is Map ? (decoded['error'] ?? decoded['message']) : null;
      return {
        'success': false,
        'status_code': response.statusCode,
        'farms': <Map<String, dynamic>>[],
        'fallback_metrics': <Map<String, dynamic>>[],
        'message': err?.toString() ?? 'Không thể tải danh sách trang trại & cảm biến (${response.statusCode}).',
      };
    } catch (e) {
      return {
        'success': false,
        'farms': <Map<String, dynamic>>[],
        'fallback_metrics': <Map<String, dynamic>>[],
        'message': 'Lỗi kết nối nguồn cảm biến IoT: $e',
      };
    }
  }

  Future<Map<String, dynamic>> getAlertRules() async {
    try {
      final headers = await _getHeaders(method: 'GET', endpointPath: '/api/notifications/rules');
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/notifications/rules'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      final decoded = _decodeBody(response);
      if (response.statusCode == 200 && decoded is Map) {
        return {'success': decoded['success'] != false, 'rules': _mapList(decoded['rules'])};
      }
      final err = decoded is Map ? (decoded['error'] ?? decoded['message']) : null;
      return {
        'success': false,
        'rules': <Map<String, dynamic>>[],
        'message': err?.toString() ?? 'Không thể tải quy tắc cảnh báo (${response.statusCode}).',
      };
    } catch (e) {
      return {'success': false, 'rules': <Map<String, dynamic>>[], 'message': 'Lỗi kết nối quy tắc cảnh báo: $e'};
    }
  }

  Future<Map<String, dynamic>> saveAlertRule(Map<String, dynamic> payload, {int? id}) async {
    try {
      final isUpdate = id != null;
      final endpointPath = isUpdate ? '/api/notifications/rules/$id' : '/api/notifications/rules';
      final url = '$baseUrl${isUpdate ? '/notifications/rules/$id' : '/notifications/rules'}';
      final bodyJson = jsonEncode(payload);
      final headers = await _getHeaders(
        method: isUpdate ? 'PUT' : 'POST',
        endpointPath: endpointPath,
        bodyJson: bodyJson,
      );
      final response = isUpdate
          ? await _httpClient.put(Uri.parse(url), headers: headers, body: bodyJson).timeout(AppConcepts.defaultHttpTimeout)
          : await _httpClient.post(Uri.parse(url), headers: headers, body: bodyJson).timeout(AppConcepts.defaultHttpTimeout);
      final decoded = _decodeBody(response);
      if (decoded is Map) {
        final ok = (response.statusCode == 200 || response.statusCode == 201) && decoded['success'] != false;
        return {
          'success': ok,
          'message': (decoded['message'] ?? decoded['error'])?.toString() ??
              (ok ? 'Đã lưu quy tắc cảnh báo.' : 'Lưu quy tắc thất bại.'),
          'rule': decoded['rule'] is Map ? Map<String, dynamic>.from(decoded['rule'] as Map) : null,
        };
      }
      return {'success': false, 'message': 'Phản hồi máy chủ không hợp lệ (${response.statusCode}).', 'rule': null};
    } catch (e) {
      return {'success': false, 'message': 'Lỗi kết nối khi lưu quy tắc: $e', 'rule': null};
    }
  }

  Future<Map<String, dynamic>> deleteAlertRule(int id) async {
    try {
      final headers = await _getHeaders(method: 'DELETE', endpointPath: '/api/notifications/rules/$id');
      final response = await _httpClient
          .delete(Uri.parse('$baseUrl/notifications/rules/$id'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      final decoded = _decodeBody(response);
      if (decoded is Map) {
        final ok = response.statusCode == 200 && decoded['success'] != false;
        return {
          'success': ok,
          'message': (decoded['message'] ?? decoded['error'])?.toString() ??
              (ok ? 'Đã xóa quy tắc cảnh báo.' : 'Xóa quy tắc thất bại.'),
        };
      }
      return {'success': response.statusCode == 200, 'message': 'Phản hồi máy chủ (${response.statusCode}).'};
    } catch (e) {
      return {'success': false, 'message': 'Lỗi kết nối khi xóa quy tắc: $e'};
    }
  }
}

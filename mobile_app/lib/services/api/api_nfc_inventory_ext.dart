part of '../api_service.dart';

extension ApiNfcInventoryExt on ApiService {
  Future<Map<String, dynamic>> fetchFarmNfcInventory(int farmId) async {
    try {
      final endpointPath = '/api/plants/farms/$farmId/nfc-inventory';
      final headers = await _getHeaders(method: 'GET', endpointPath: endpointPath);
      final response = await _httpClient
          .get(Uri.parse('$baseUrl/plants/farms/$farmId/nfc-inventory'), headers: headers)
          .timeout(AppConcepts.defaultHttpTimeout);
      if (response.statusCode == 200) {
        final dynamic decoded = jsonDecode(utf8.decode(response.bodyBytes));
        if (decoded is Map) {
          final map = Map<String, dynamic>.from(decoded);
          final rawItems = map['items'] is List
              ? map['items'] as List<dynamic>
              : (map['tags'] is List ? map['tags'] as List<dynamic> : <dynamic>[]);
          final items = rawItems.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
          final stats = map['stats'] is Map
              ? Map<String, dynamic>.from(map['stats'] as Map)
              : <String, dynamic>{
                  'total': items.length,
                  'assigned': items.where((r) => r['status'] == 'assigned' || r['plant_id'] != null).length,
                  'unassigned': items.where((r) => r['status'] != 'assigned' && r['plant_id'] == null).length,
                };
          return {'success': map['success'] != false, 'stats': stats, 'items': items, 'tags': items};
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

  Future<Map<String, dynamic>> _postNfcInventoryAction(
    String endpointPath,
    String urlPath,
    String bodyJson,
    String okMsg,
    String errMsg, {
    bool allow201 = false,
  }) async {
    try {
      final headers = await _getHeaders(method: 'POST', endpointPath: endpointPath, bodyJson: bodyJson);
      final response = await _httpClient
          .post(Uri.parse('$baseUrl$urlPath'), headers: headers, body: bodyJson)
          .timeout(AppConcepts.defaultHttpTimeout);
      final statusOk = response.statusCode == 200 || (allow201 && response.statusCode == 201);
      final dynamic decoded = response.body.isNotEmpty ? jsonDecode(utf8.decode(response.bodyBytes)) : null;
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        final ok = statusOk && map['success'] != false;
        return {...map, 'success': ok, 'message': map['message'] ?? map['error'] ?? (ok ? okMsg : errMsg)};
      }
      return {'success': statusOk, 'message': statusOk ? okMsg : '$errMsg (${response.statusCode}).'};
    } catch (e) {
      return {'success': false, 'message': '$errMsg: $e'};
    }
  }

  Future<Map<String, dynamic>> syncFarmNfcInventory(int farmId) => _postNfcInventoryAction(
        '/api/plants/farms/$farmId/nfc-inventory/sync',
        '/plants/farms/$farmId/nfc-inventory/sync',
        '{}',
        'Đã đồng bộ kho thẻ NFC.',
        'Không thể đồng bộ kho thẻ',
      );

  Future<Map<String, dynamic>> addFarmNfcBatch(int farmId, List<String> uids) =>
      _postNfcInventoryAction(
        '/api/plants/farms/$farmId/nfc-inventory/batch',
        '/plants/farms/$farmId/nfc-inventory/batch',
        jsonEncode({'uids': uids}),
        'Đã nhập lô thẻ NFC vào kho.',
        'Nhập lô thẻ thất bại',
        allow201: true,
      );

  Future<Map<String, dynamic>> unassignFarmNfcTag(int farmId, int tagId) => _postNfcInventoryAction(
        '/api/plants/farms/$farmId/nfc-inventory/$tagId/unassign',
        '/plants/farms/$farmId/nfc-inventory/$tagId/unassign',
        '{}',
        'Đã gỡ thẻ NFC về lại kho.',
        'Không thể gỡ thẻ NFC',
      );
}

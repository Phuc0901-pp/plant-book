part of '../api_service.dart';

extension ApiPublicAiExt on ApiService {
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
        return jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
      }
      return null;
    } catch (e) {
      debugPrint('Error fetching public plant: $e');
      return null;
    }
  }

  Future<bool> createPublicLog(
    String slug,
    String logType,
    String note,
    Map<String, dynamic> details,
  ) async {
    try {
      final response = await http.post(
        Uri.parse('$baseUrl/plants/public/$slug/logs'),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'PlantBookMobileApp/1.3.5 (Android; Flutter)',
        },
        body: jsonEncode({'log_type': logType, 'note': note, 'details': details}),
      );
      return response.statusCode == 201;
    } catch (e) {
      debugPrint('Error creating public log: $e');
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
        body: jsonEncode({'health_status': healthStatus}),
      );
      return response.statusCode == 200;
    } catch (e) {
      debugPrint('Error updating public health: $e');
      return false;
    }
  }

  Future<bool> updateNfcTag(int plantId, String? nfcUid) async {
    try {
      final headers = await _getHeaders();
      final response = await http.put(
        Uri.parse('$baseUrl/plants/$plantId/nfc'),
        headers: headers,
        body: jsonEncode({'nfc_uid': nfcUid}),
      );
      return response.statusCode == 200;
    } catch (e) {
      debugPrint('Error updating NFC tag: $e');
      return false;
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
          .post(Uri.parse('$baseUrl/ai/chat'), headers: headers, body: bodyStr)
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
      debugPrint('Error sending AI chat: $e');
      return null;
    }
  }
}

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

  Future<Map<String, dynamic>?> sendAiChatDetailed(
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
        return jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
      } else if (response.statusCode == 429) {
        final data = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
        return {
          'reply': data['error'] ??
              '⏳ Thao tác quá nhanh! Giới hạn 50 yêu cầu/giây để bảo vệ hệ thống.',
          'offlineMode': false,
        };
      }
      return null;
    } catch (e) {
      debugPrint('Error sending AI chat: $e');
      return null;
    }
  }

  Future<String?> sendAiChatMessage(
    String message, {
    List<Map<String, String>>? history,
    int? activeFarmId,
    int? activePlantId,
  }) async {
    final data = await sendAiChatDetailed(
      message,
      history: history,
      activeFarmId: activeFarmId,
      activePlantId: activePlantId,
    );
    if (data == null) return null;
    return (data['reply'] ?? data['answer']) as String?;
  }

  Stream<AiStreamEvent> streamAiChatMessage(
    String message, {
    List<Map<String, String>>? history,
    int? activeFarmId,
    int? activePlantId,
  }) async* {
    try {
      final bodyStr = jsonEncode({
        'message': message,
        'history': history ?? [],
        if (activeFarmId != null) 'active_farm_id': activeFarmId,
        if (activePlantId != null) 'active_plant_id': activePlantId,
      });
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/ai/chat/stream',
        bodyJson: bodyStr,
      );
      final req = http.Request('POST', Uri.parse('$baseUrl/ai/chat/stream'))
        ..headers.addAll(headers)
        ..body = bodyStr;

      final streamed = await _httpClient
          .send(req)
          .timeout(AppConcepts.aiChatTimeout);
      final contentType = (streamed.headers['content-type'] ?? '').toLowerCase();

      if (streamed.statusCode != 200 || !contentType.contains('text/event-stream')) {
        await streamed.stream.drain<void>();
        final fallback = await sendAiChatDetailed(
          message,
          history: history,
          activeFarmId: activeFarmId,
          activePlantId: activePlantId,
        );
        if (fallback != null) {
          final rawFollowUps = fallback['followUpSuggestions'];
          yield AiStreamEvent(
            type: 'done',
            text: ((fallback['reply'] ?? fallback['answer']) ?? '').toString(),
            model: fallback['model']?.toString(),
            provider: fallback['provider']?.toString(),
            offlineMode: fallback['offlineMode'] == true,
            followUpSuggestions: rawFollowUps is List
                ? rawFollowUps.map((e) => e.toString()).toList()
                : const [],
          );
          return;
        }
        yield const AiStreamEvent(
          type: 'error',
          text: 'Không thể kết nối tới luồng AI.',
        );
        return;
      }

      final buffer = StringBuffer();
      final frameSep = RegExp(r'\r?\n\r?\n');
      var doneEmitted = false;
      final accumulated = StringBuffer();

      await for (final chunk in streamed.stream.transform(utf8.decoder)) {
        buffer.write(chunk);
        final raw = buffer.toString();
        final matches = frameSep.allMatches(raw).toList();
        if (matches.isEmpty) continue;
        var start = 0;
        for (final m in matches) {
          final frame = raw.substring(start, m.start);
          start = m.end;
          final ev = parseAiSseFrame(frame);
          if (ev != null) {
            if (ev.type == 'delta') accumulated.write(ev.text);
            if (ev.type == 'done') doneEmitted = true;
            yield ev;
          }
        }
        buffer
          ..clear()
          ..write(raw.substring(start));
      }

      final rem = buffer.toString().trim();
      if (rem.isNotEmpty) {
        final ev = parseAiSseFrame(rem);
        if (ev != null) {
          if (ev.type == 'delta') accumulated.write(ev.text);
          if (ev.type == 'done') doneEmitted = true;
          yield ev;
        }
      }

      if (!doneEmitted && accumulated.isNotEmpty) {
        yield AiStreamEvent(type: 'done', text: accumulated.toString());
      }
    } catch (e) {
      debugPrint('SSE stream error, falling back to JSON: $e');
      final fallback = await sendAiChatDetailed(
        message,
        history: history,
        activeFarmId: activeFarmId,
        activePlantId: activePlantId,
      );
      if (fallback != null) {
        final rawFollowUps = fallback['followUpSuggestions'];
        yield AiStreamEvent(
          type: 'done',
          text: ((fallback['reply'] ?? fallback['answer']) ?? '').toString(),
          model: fallback['model']?.toString(),
          provider: fallback['provider']?.toString(),
          offlineMode: true,
          followUpSuggestions: rawFollowUps is List
              ? rawFollowUps.map((item) => item.toString()).toList()
              : const [],
        );
      } else {
        yield AiStreamEvent(type: 'error', text: e.toString());
      }
    }
  }
}

class AiStreamEvent {
  final String type;
  final String text;
  final String? statusLabel;
  final String? model;
  final String? provider;
  final bool offlineMode;
  final List<String> followUpSuggestions;

  const AiStreamEvent({
    required this.type,
    this.text = '',
    this.statusLabel,
    this.model,
    this.provider,
    this.offlineMode = false,
    this.followUpSuggestions = const [],
  });
}

AiStreamEvent? parseAiSseFrame(String rawFrame) {
  final lines = rawFrame.split(RegExp(r'\r?\n'));
  var eventName = 'message';
  final dataLines = <String>[];
  for (final line in lines) {
    if (line.startsWith('event:')) {
      eventName = line.substring(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.add(line.substring(5).trim());
    }
  }
  if (dataLines.isEmpty) return null;
  dynamic payload;
  try {
    payload = jsonDecode(dataLines.join('\n'));
  } catch (_) {
    return null;
  }
  if (payload is! Map<String, dynamic>) return null;

  if (eventName == 'status') {
    final step = payload['step']?.toString();
    final model = payload['model']?.toString();
    String label = 'Bé Mầm đang suy nghĩ...';
    if (step == 'offline_fallback') {
      label = 'Đang tra cứu chế độ Ngoại tuyến...';
    } else if (step == 'cached') {
      label = 'Đang tổng hợp kết quả tức thì...';
    } else if (model != null && model.isNotEmpty) {
      label = 'Bé Mầm ($model) đang phân tích...';
    }
    return AiStreamEvent(type: 'status', statusLabel: label, model: model);
  }
  if (eventName == 'delta') {
    return AiStreamEvent(
      type: 'delta',
      text: (payload['text'] ?? '').toString(),
    );
  }
  if (eventName == 'done') {
    final rawFollowUps = payload['followUpSuggestions'];
    return AiStreamEvent(
      type: 'done',
      text: ((payload['reply'] ?? payload['answer']) ?? '').toString(),
      model: payload['model']?.toString(),
      provider: payload['provider']?.toString(),
      offlineMode: payload['offlineMode'] == true,
      followUpSuggestions: rawFollowUps is List
          ? rawFollowUps.map((e) => e.toString()).toList()
          : const [],
    );
  }
  if (eventName == 'error') {
    return AiStreamEvent(
      type: 'error',
      text: (payload['error'] ?? 'SSE stream error').toString(),
    );
  }
  return null;
}

part of '../api_service.dart';

extension ApiFieldSyncExt on ApiService {
  Future<Map<String, dynamic>?> verifyNfcScan({
    required String nfcUid,
    int? plantId,
    int? counter,
    String? token,
    int issueLevel = 1,
    double? latitude,
    double? longitude,
    double? gpsAccuracy,
    double? gpsAltitude,
    DateTime? capturedAt,
  }) async {
    final cleanUid = CryptoSecurityService.normalizeNfcUid(nfcUid);
    final computedHmac = CryptoSecurityService.generateNtag213HmacSignature(
      nfcUid: cleanUid,
      issueLevel: issueLevel,
    );
    final bodyJson = jsonEncode({
      'nfc_uid': cleanUid,
      'plant_id': plantId,
      'counter': counter,
      'token': token ?? computedHmac,
      'issue_level': issueLevel,
      'latitude': latitude,
      'longitude': longitude,
      'gps_accuracy': gpsAccuracy,
      'gps_altitude': gpsAltitude,
      'gps_srid': 4326,
      'gps_captured_at': (latitude != null && longitude != null)
          ? (capturedAt ?? DateTime.now()).toUtc().toIso8601String()
          : null,
    });

    try {
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/plants/nfc/verify-scan',
        bodyJson: bodyJson,
      );
      final response = await http
          .post(
            Uri.parse('$baseUrl/plants/nfc/verify-scan'),
            headers: headers,
            body: bodyJson,
          )
          .timeout(const Duration(seconds: 6));

      if (response.statusCode == 200 ||
          response.statusCode == 400 ||
          response.statusCode == 404) {
        return jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
      }
      return null;
    } catch (e) {
      debugPrint('Error verifying NFC scan online: $e');
      return null;
    }
  }

  Future<Map<String, dynamic>?> syncOfflineBatch({
    required List<Map<String, dynamic>> careLogs,
    required List<Map<String, dynamic>> fieldMutations,
  }) async {
    final bodyJson = jsonEncode({
      'care_logs': careLogs,
      'field_mutations': fieldMutations,
      'client_sync_timestamp': DateTime.now().toUtc().toIso8601String(),
    });
    try {
      final headers = await _getHeaders(
        method: 'POST',
        endpointPath: '/api/plants/offline-batch-sync',
        bodyJson: bodyJson,
      );
      final response = await http
          .post(
            Uri.parse('$baseUrl/plants/offline-batch-sync'),
            headers: headers,
            body: bodyJson,
          )
          .timeout(const Duration(seconds: 12));

      if (response.statusCode == 200 || response.statusCode == 201) {
        final decoded = jsonDecode(utf8.decode(response.bodyBytes));
        if (decoded is Map<String, dynamic>) return {'success': true, ...decoded};
        return {'success': true};
      }
      return null;
    } catch (e) {
      debugPrint('Offline batch sync error: $e');
      return null;
    }
  }

  Future<List<Plant>> fetchNearbyPlantsByGps(
    double latitude,
    double longitude, {
    double radiusMeters = 50.0,
  }) async {
    try {
      final headers = await _getHeaders(
        method: 'GET',
        endpointPath: '/api/plants/nearby/gps',
      );
      final uri = Uri.parse('$baseUrl/plants/nearby/gps').replace(
        queryParameters: {
          'lat': latitude.toString(),
          'lng': longitude.toString(),
          'radius': radiusMeters.toString(),
        },
      );
      final response =
          await http.get(uri, headers: headers).timeout(const Duration(seconds: 6));
      if (response.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(response.bodyBytes));
        final List<dynamic> list = decoded is List
            ? decoded
            : (decoded is Map && decoded['plants'] is List
                ? decoded['plants'] as List<dynamic>
                : <dynamic>[]);
        return list.whereType<Map<String, dynamic>>().map(Plant.fromJson).toList();
      }
      return <Plant>[];
    } catch (e) {
      debugPrint('Error fetching nearby plants by GPS: $e');
      return <Plant>[];
    }
  }
}

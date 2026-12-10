import 'dart:convert';
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../models/farm.dart';
import '../models/plant.dart';
import '../models/plant_log.dart';
import '../models/supply.dart';
import '../core/security/crypto_security_service.dart';
import '../core/state/app_state_and_concepts.dart';
import '../utils/app_config.dart';
import 'cache_service.dart';
import 'offline_sync_service.dart';
import 'websocket_service.dart';

part 'api/api_auth_ext.dart';
part 'api/api_account_ext.dart';
part 'api/api_farms_ext.dart';
part 'api/api_weather_ext.dart';
part 'api/api_plants_ext.dart';
part 'api/api_field_sync_ext.dart';
part 'api/api_public_ai_ext.dart';
part 'api/api_supplies_ext.dart';
part 'api/api_costs_ext.dart';
part 'api/api_admin_ext.dart';
part 'api/api_iot_modules_ext.dart';
part 'api/api_nfc_inventory_ext.dart';
part 'api/api_notifications_ext.dart';
part 'api/api_iot_alerts_ext.dart';

const FlutterSecureStorage _secureStorage = FlutterSecureStorage(
  aOptions: AndroidOptions(encryptedSharedPreferences: true),
);
const String _secureTokenKey = 'pb_token';
const String _secureOfflineVerifierKey = 'pb_offline_verifier';

class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  http.Client _httpClient = http.Client();
  bool _skipPersistenceForTesting = false;

  @visibleForTesting
  void setHttpClientForTesting(
    http.Client client, {
    bool skipPersistence = true,
  }) {
    _httpClient = client;
    _skipPersistenceForTesting = skipPersistence;
  }

  @visibleForTesting
  void setTokenForTesting(String? token) {
    _token = token;
  }

  @visibleForTesting
  void resetForTesting() {
    _httpClient = http.Client();
    _skipPersistenceForTesting = false;
    _token = null;
    _cachedMapboxToken = null;
  }

  String get baseUrl => AppConcepts.baseUrl;
  String? _cachedMapboxToken;
  String? _token;

  String resolveMediaUrl(String? rawUrl) {
    final trimmed = (rawUrl ?? '').trim();
    if (trimmed.isEmpty) return '';
    final lower = trimmed.toLowerCase();
    if (lower.startsWith('http://') ||
        lower.startsWith('https://') ||
        lower.startsWith('data:')) {
      return trimmed;
    }
    final uri = Uri.parse(baseUrl);
    final origin =
        '${uri.scheme}://${uri.host}${uri.hasPort ? ':${uri.port}' : ''}';
    final path = trimmed.startsWith('/') ? trimmed : '/$trimmed';
    return '$origin$path';
  }

  Future<String?> get token async {
    if (_token != null) return _token;
    if (_skipPersistenceForTesting) return _token;
    final secureTok = await _secureStorage.read(key: _secureTokenKey);
    if (secureTok != null && secureTok.isNotEmpty) {
      _token = secureTok;
      return _token;
    }
    final prefs = await SharedPreferences.getInstance();
    final legacyTok = prefs.getString('pb_token');
    if (legacyTok != null && legacyTok.isNotEmpty) {
      await _secureStorage.write(key: _secureTokenKey, value: legacyTok);
      await prefs.remove('pb_token');
      _token = legacyTok;
    }
    return _token;
  }

  String _generateOfflineSalt() {
    final rng = Random.secure();
    final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
    return CryptoSecurityService.bytesToHex(bytes);
  }

  Future<Map<String, String>> _getHeaders({
    String method = 'GET',
    String endpointPath = '/api',
    String bodyJson = '',
  }) async {
    final t = await token;
    final signedHeaders = CryptoSecurityService.signRequestHeaders(
      method: method,
      endpointPath: endpointPath,
      bodyJson: bodyJson,
      jwtToken: t,
    );
    return {
      'Content-Type': 'application/json',
      'User-Agent': AppConcepts.userAgent,
      if (t != null) 'Authorization': 'Bearer $t',
      ...signedHeaders,
    };
  }

  Future<void> syncOfflineLogs() async {
    await OfflineSyncService().syncPendingQueue();
  }

  void _triggerAutoSyncIfPending() {
    try {
      final pendingCount = CacheService().getPendingLogs().length +
          CacheService().getPendingFieldMutations().length;
      if (pendingCount > 0) {
        syncOfflineLogs();
      }
    } catch (_) {}
  }
}

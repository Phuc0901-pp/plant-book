import 'dart:convert';
import 'package:http/http.dart' as http;
import '../../services/api_service.dart';
import 'gs1_outbox_card.dart';

class Gs1AdminService {
  static Future<Map<String, String>> _headers() async {
    final t = await ApiService().token;
    return {
      'Content-Type': 'application/json',
      if (t != null && t.isNotEmpty) 'Authorization': 'Bearer $t',
    };
  }

  static Future<List<Gs1OutboxEntry>> fetchOutbox() async {
    final uri = Uri.parse('${ApiService().baseUrl}/admin/gs1/outbox?page=1&page_size=20');
    final res = await http.get(uri, headers: await _headers());
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('HTTP ${res.statusCode}');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final list = (data['items'] as List?) ?? const [];
    return list.map((raw) {
      final m = raw as Map<String, dynamic>;
      return Gs1OutboxEntry(
        id: int.tryParse((m['id'] ?? '0').toString()) ?? 0,
        gs1Path: (m['gs1_path'] ?? '').toString(),
        status: (m['status'] ?? 'pending').toString(),
        txHash: m['tx_hash']?.toString(),
      );
    }).toList();
  }

  static Future<void> saveLot(String gtin, String lotCode) async {
    final uri = Uri.parse('${ApiService().baseUrl}/admin/gs1/lots');
    final res = await http.post(
      uri,
      headers: await _headers(),
      body: jsonEncode({'farm_id': 1, 'gtin': gtin, 'lot_code': lotCode, 'quantity_kg': 250}),
    );
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('Lưu LGTIN thất bại (${res.statusCode})');
    }
  }

  static Future<void> retryOutbox(int id) async {
    final uri = Uri.parse('${ApiService().baseUrl}/admin/gs1/outbox/$id/retry');
    final res = await http.post(uri, headers: await _headers(), body: '{}');
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('Thử gửi lại thất bại (${res.statusCode})');
    }
  }
}

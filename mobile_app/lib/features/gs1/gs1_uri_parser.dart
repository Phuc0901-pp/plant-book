import 'gs1_models.dart';

const List<int> kGs1AllowedGtinLengths = [8, 12, 13, 14];
final RegExp _digitsOnly = RegExp(r'^\d+$');
final RegExp _expiryRegex = RegExp(r'^\d{6}$');
final RegExp _rfid15Regex = RegExp(r'^\d{15}$');
final RegExp _safeSegmentRegex = RegExp(r'^[A-Za-z0-9._-]+$');

/// Standard GS1 Modulo-10 check digit (right-to-left weight 3, 1).
int? computeGs1CheckDigit(String bodyDigits) {
  final raw = bodyDigits.trim();
  if (raw.isEmpty || !_digitsOnly.hasMatch(raw)) return null;

  int sum = 0;
  for (int i = raw.length - 1, pos = 0; i >= 0; i--, pos++) {
    final digit = raw.codeUnitAt(i) - 48;
    sum += pos.isEven ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10;
}

bool isValidGs1Numeric(
  String code, {
  List<int> allowedLengths = kGs1AllowedGtinLengths,
}) {
  final clean = code.trim();
  if (!_digitsOnly.hasMatch(clean) || !allowedLengths.contains(clean.length)) {
    return false;
  }
  final expected = computeGs1CheckDigit(clean.substring(0, clean.length - 1));
  final actual = int.tryParse(clean[clean.length - 1]);
  return expected != null && actual == expected;
}

String? suggestCompleteGs1Code(String bodyDigits) {
  final clean = bodyDigits.trim();
  final digit = computeGs1CheckDigit(clean);
  return digit == null ? null : '$clean$digit';
}

/// Domain-agnostic GS1 Digital Link parser (works 100% offline across Render, NAS, or path-only).
Gs1DigitalLink? parseGs1DigitalLink(String rawInput) {
  final raw = rawInput.trim();
  if (raw.isEmpty) return null;

  String path;
  Map<String, String> query = const {};
  if (raw.toLowerCase().startsWith('http://') ||
      raw.toLowerCase().startsWith('https://')) {
    final uri = Uri.tryParse(raw);
    if (uri == null) return null;
    path = uri.path;
    query = uri.queryParameters;
  } else if (raw.contains('?')) {
    final idx = raw.indexOf('?');
    path = raw.substring(0, idx);
    query = Uri.splitQueryString(raw.substring(idx + 1));
  } else {
    path = raw;
  }

  final segments = path.split('/').where((s) => s.isNotEmpty).toList();
  final aiIdx = segments.indexOf('01');
  if (aiIdx < 0 || aiIdx + 1 >= segments.length) return null;

  final gtin = segments[aiIdx + 1].trim();
  if (!isValidGs1Numeric(gtin)) return null;

  String? lot;
  String? serial;
  for (int i = aiIdx + 2; i + 1 < segments.length; i += 2) {
    final ai = segments[i];
    final val = Uri.decodeComponent(segments[i + 1]).trim();
    if (val.isEmpty || !_safeSegmentRegex.hasMatch(val)) continue;
    if (ai == '10') lot = val;
    if (ai == '21') serial = val;
  }

  final expRaw = query['17']?.trim();
  final expiry = (expRaw != null && _expiryRegex.hasMatch(expRaw)) ? expRaw : null;

  final buf = StringBuffer('/01/$gtin');
  if (lot != null) buf.write('/10/$lot');
  if (serial != null) buf.write('/21/$serial');
  if (expiry != null) buf.write('?17=$expiry');

  return Gs1DigitalLink(
    gtin: gtin,
    lotCode: lot,
    serialNumber: serial,
    expiryYymmdd: expiry,
    gs1Path: buf.toString(),
  );
}

Gs1RfidTag? parseIso11784Rfid(String rawInput) {
  final clean = rawInput.replaceAll(RegExp(r'[\s:-]'), '').trim();
  if (!_rfid15Regex.hasMatch(clean)) return null;
  return Gs1RfidTag(
    rfid15Digit: clean,
    countryCode: clean.substring(0, 3),
    nationalId: clean.substring(3),
  );
}

Gs1ScanResult classifyOfflineScan(String rawInput) {
  final raw = rawInput.trim();
  if (raw.isEmpty) return const Gs1ScanResult(kind: Gs1ScanKind.unknown);

  final gs1 = parseGs1DigitalLink(raw);
  if (gs1 != null) {
    return Gs1ScanResult(kind: Gs1ScanKind.gs1DigitalLink, digitalLink: gs1);
  }

  final rfid = parseIso11784Rfid(raw);
  if (rfid != null) {
    return Gs1ScanResult(kind: Gs1ScanKind.rfidIso11784, rfidTag: rfid);
  }

  if (raw.contains('/p/') || raw.contains('/public/') || raw.contains('/tree/')) {
    return Gs1ScanResult(kind: Gs1ScanKind.legacyPublicUrl, legacyUrl: raw);
  }

  return const Gs1ScanResult(kind: Gs1ScanKind.unknown);
}

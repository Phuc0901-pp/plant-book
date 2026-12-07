enum Gs1ScanKind {
  gs1DigitalLink,
  rfidIso11784,
  legacyPublicUrl,
  unknown,
}

class Gs1DigitalLink {
  final String gtin;
  final String? lotCode;
  final String? serialNumber;
  final String? expiryYymmdd;
  final String gs1Path;

  const Gs1DigitalLink({
    required this.gtin,
    this.lotCode,
    this.serialNumber,
    this.expiryYymmdd,
    required this.gs1Path,
  });

  String formatWithOrigin(String origin) {
    final cleanOrigin = origin.trim().replaceAll(RegExp(r'/+$'), '');
    return cleanOrigin.isEmpty ? gs1Path : '$cleanOrigin$gs1Path';
  }
}

class Gs1RfidTag {
  final String rfid15Digit;
  final String countryCode;
  final String nationalId;

  const Gs1RfidTag({
    required this.rfid15Digit,
    required this.countryCode,
    required this.nationalId,
  });
}

class Gs1ScanResult {
  final Gs1ScanKind kind;
  final Gs1DigitalLink? digitalLink;
  final Gs1RfidTag? rfidTag;
  final String? legacyUrl;

  const Gs1ScanResult({
    required this.kind,
    this.digitalLink,
    this.rfidTag,
    this.legacyUrl,
  });
}

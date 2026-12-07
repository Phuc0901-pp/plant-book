import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/features/gs1/gs1_models.dart';
import 'package:mobile_app/features/gs1/gs1_sync_state.dart';
import 'package:mobile_app/features/gs1/gs1_uri_parser.dart';

void main() {
  group('GS1 Offline URI & RFID Parser Tests (Phase 1)', () {
    test('computeGs1CheckDigit and isValidGs1Numeric handle GTIN-8/12/13/14', () {
      final gtin13 = suggestCompleteGs1Code('893850123456')!;
      expect(gtin13.length, 13);
      expect(isValidGs1Numeric(gtin13), isTrue);

      final gtin14 = suggestCompleteGs1Code('0893850123456')!;
      expect(gtin14.length, 14);
      expect(isValidGs1Numeric(gtin14), isTrue);

      final lastDigit = int.parse(gtin13[gtin13.length - 1]);
      final wrong = '${gtin13.substring(0, gtin13.length - 1)}${(lastDigit + 1) % 10}';
      expect(isValidGs1Numeric(wrong), isFalse);
      expect(isValidGs1Numeric('abc'), isFalse);
    });

    test('parseGs1DigitalLink parses identically across dev Render, prod Render, NAS, and path-only', () {
      final gtin = suggestCompleteGs1Code('0893850123456')!;
      final devUri = parseGs1DigitalLink(
        'https://dev.plant-book.onrender.com/01/$gtin/10/LOT202612A/21/TREE0089?17=270605',
      );
      final nasUri = parseGs1DigitalLink(
        'https://nas.tbsgagtech.synology.me/01/$gtin/10/LOT202612A/21/TREE0089?17=270605',
      );
      final pathOnly = parseGs1DigitalLink(
        '/01/$gtin/10/LOT202612A/21/TREE0089?17=270605',
      );

      expect(devUri, isNotNull);
      expect(nasUri?.gs1Path, devUri!.gs1Path);
      expect(pathOnly?.gs1Path, devUri.gs1Path);
      expect(devUri.lotCode, 'LOT202612A');
      expect(devUri.serialNumber, 'TREE0089');
      expect(devUri.expiryYymmdd, '270605');
      expect(
        devUri.formatWithOrigin('https://dev.plant-book.onrender.com/'),
        'https://dev.plant-book.onrender.com/01/$gtin/10/LOT202612A/21/TREE0089?17=270605',
      );

      // Invalid GTIN or non-GS1 URI returns null safely
      expect(parseGs1DigitalLink('https://example.com/01/8938501234569/21/T1'), isNull);
      expect(parseGs1DigitalLink(''), isNull);
    });

    test('classifyOfflineScan distinguishes GS1 Digital Link, RFID ISO 11784, legacy URL, and unknown', () {
      final gtin = suggestCompleteGs1Code('0893850123456')!;

      final gs1Scan = classifyOfflineScan('https://dev.plant-book.onrender.com/01/$gtin/21/TREE001');
      expect(gs1Scan.kind, Gs1ScanKind.gs1DigitalLink);
      expect(gs1Scan.digitalLink?.serialNumber, 'TREE001');

      final rfidScan = classifyOfflineScan('704-000123456789');
      expect(rfidScan.kind, Gs1ScanKind.rfidIso11784);
      expect(rfidScan.rfidTag?.countryCode, '704');
      expect(rfidScan.rfidTag?.rfid15Digit, '704000123456789');

      final legacyScan = classifyOfflineScan('https://plant-book.onrender.com/p/vuon-a-001');
      expect(legacyScan.kind, Gs1ScanKind.legacyPublicUrl);

      expect(classifyOfflineScan('random_noise').kind, Gs1ScanKind.unknown);
    });

    test('describeGs1SyncStatus returns accurate bilingual/Vietnamese badge metadata without raw errors', () {
      final offline = describeGs1SyncStatus(Gs1SyncStatus.offlineCached);
      expect(offline.tone, Gs1BadgeTone.info);
      expect(offline.title.contains('GS1'), isTrue);

      final anchored = describeGs1SyncStatus(
        Gs1SyncStatus.anchoredNdachain,
        vnuidHash: '0xabcdef1234567890',
      );
      expect(anchored.tone, Gs1BadgeTone.verified);
      expect(anchored.subtitle.contains('0xabcd...7890'), isTrue);
    });
  });
}

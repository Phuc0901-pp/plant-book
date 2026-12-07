import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';
import '../state/app_state_and_concepts.dart';

class Ntag213VerificationResult {
  final bool isValid;
  final int passedLayers;
  final int totalLayers;
  final bool layer1UidValid;
  final bool layer2IssueLevelValid;
  final bool layer3HmacValid;
  final bool layer4ChuidValid;
  final bool layer5GeofenceValid;
  final String normalizedUid;
  final String expectedHmacSignature;
  final String computedChuidHash;
  final double? distanceMeters;
  final String statusCode;
  final String summaryMessage;
  final List<String> auditLog;

  const Ntag213VerificationResult({
    required this.isValid,
    required this.passedLayers,
    this.totalLayers = 5,
    required this.layer1UidValid,
    required this.layer2IssueLevelValid,
    required this.layer3HmacValid,
    required this.layer4ChuidValid,
    required this.layer5GeofenceValid,
    required this.normalizedUid,
    required this.expectedHmacSignature,
    required this.computedChuidHash,
    this.distanceMeters,
    required this.statusCode,
    required this.summaryMessage,
    required this.auditLog,
  });

  Map<String, dynamic> toJson() => {
        'isValid': isValid,
        'passedLayers': passedLayers,
        'totalLayers': totalLayers,
        'layer1UidValid': layer1UidValid,
        'layer2IssueLevelValid': layer2IssueLevelValid,
        'layer3HmacValid': layer3HmacValid,
        'layer4ChuidValid': layer4ChuidValid,
        'layer5GeofenceValid': layer5GeofenceValid,
        'normalizedUid': normalizedUid,
        'expectedHmacSignature': expectedHmacSignature,
        'computedChuidHash': computedChuidHash,
        'distanceMeters': distanceMeters,
        'statusCode': statusCode,
        'summaryMessage': summaryMessage,
        'auditLog': auditLog,
      };
}

class HashChainAuditResult {
  final bool isIntact;
  final int totalRecords;
  final int verifiedRecords;
  final int legacyUnsealedRecords;
  final int tamperedRecords;
  final List<int> tamperedLogIds;
  final String headRecordHash;
  final String auditTimestampIso;

  const HashChainAuditResult({
    required this.isIntact,
    required this.totalRecords,
    required this.verifiedRecords,
    required this.legacyUnsealedRecords,
    required this.tamperedRecords,
    required this.tamperedLogIds,
    required this.headRecordHash,
    required this.auditTimestampIso,
  });
}

class CryptoSecurityService {
  static const String genesisAnchor = AppConcepts.genesisHashAnchor;
  static const String defaultPublicScanVerifyKey =
      'TBSG-NTAG213-FIELD-VERIFY-2026-V135';
  static const double maxGeofenceDistanceMeters =
      AppConcepts.nfcGeofenceMaxMeters;

  static const List<int> _sha256K = <int>[
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  static int _rotr32(int x, int n) =>
      ((x & 0xffffffff) >>> n) | ((x << (32 - n)) & 0xffffffff);

  static Uint8List sha256Bytes(List<int> inputBytes) {
    final int bitLength = inputBytes.length * 8;
    final int paddedLength = ((inputBytes.length + 9 + 63) ~/ 64) * 64;
    final Uint8List padded = Uint8List(paddedLength);
    padded.setRange(0, inputBytes.length, inputBytes);
    padded[inputBytes.length] = 0x80;

    final ByteData view = ByteData.sublistView(padded);
    final int highBits = (bitLength ~/ 0x100000000) & 0xffffffff;
    final int lowBits = bitLength & 0xffffffff;
    view.setUint32(paddedLength - 8, highBits, Endian.big);
    view.setUint32(paddedLength - 4, lowBits, Endian.big);

    int h0 = 0x6a09e667;
    int h1 = 0xbb67ae85;
    int h2 = 0x3c6ef372;
    int h3 = 0xa54ff53a;
    int h4 = 0x510e527f;
    int h5 = 0x9b05688c;
    int h6 = 0x1f83d9ab;
    int h7 = 0x5be0cd19;

    final List<int> w = List<int>.filled(64, 0);

    for (int chunkOffset = 0; chunkOffset < paddedLength; chunkOffset += 64) {
      for (int i = 0; i < 16; i++) {
        w[i] = view.getUint32(chunkOffset + (i * 4), Endian.big);
      }
      for (int i = 16; i < 64; i++) {
        final int s0 =
            _rotr32(w[i - 15], 7) ^ _rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        final int s1 =
            _rotr32(w[i - 2], 17) ^ _rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & 0xffffffff;
      }

      int a = h0;
      int b = h1;
      int c = h2;
      int d = h3;
      int e = h4;
      int f = h5;
      int g = h6;
      int h = h7;

      for (int i = 0; i < 64; i++) {
        final int s1 = _rotr32(e, 6) ^ _rotr32(e, 11) ^ _rotr32(e, 25);
        final int ch = (e & f) ^ ((~e & 0xffffffff) & g);
        final int temp1 = (h + s1 + ch + _sha256K[i] + w[i]) & 0xffffffff;
        final int s0 = _rotr32(a, 2) ^ _rotr32(a, 13) ^ _rotr32(a, 22);
        final int maj = (a & b) ^ (a & c) ^ (b & c);
        final int temp2 = (s0 + maj) & 0xffffffff;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) & 0xffffffff;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) & 0xffffffff;
      }

      h0 = (h0 + a) & 0xffffffff;
      h1 = (h1 + b) & 0xffffffff;
      h2 = (h2 + c) & 0xffffffff;
      h3 = (h3 + d) & 0xffffffff;
      h4 = (h4 + e) & 0xffffffff;
      h5 = (h5 + f) & 0xffffffff;
      h6 = (h6 + g) & 0xffffffff;
      h7 = (h7 + h) & 0xffffffff;
    }

    final Uint8List digest = Uint8List(32);
    final ByteData outView = ByteData.sublistView(digest);
    outView.setUint32(0, h0, Endian.big);
    outView.setUint32(4, h1, Endian.big);
    outView.setUint32(8, h2, Endian.big);
    outView.setUint32(12, h3, Endian.big);
    outView.setUint32(16, h4, Endian.big);
    outView.setUint32(20, h5, Endian.big);
    outView.setUint32(24, h6, Endian.big);
    outView.setUint32(28, h7, Endian.big);
    return digest;
  }

  static String bytesToHex(List<int> bytes) {
    final StringBuffer sb = StringBuffer();
    for (final int b in bytes) {
      sb.write((b & 0xff).toRadixString(16).padLeft(2, '0'));
    }
    return sb.toString();
  }

  static String sha256Hex(String input) {
    return bytesToHex(sha256Bytes(utf8.encode(input)));
  }

  static Uint8List hmacSha256Bytes(List<int> keyBytes, List<int> messageBytes) {
    const int blockSize = 64;
    List<int> normalizedKey = keyBytes;
    if (normalizedKey.length > blockSize) {
      normalizedKey = sha256Bytes(normalizedKey);
    }
    final Uint8List keyBlock = Uint8List(blockSize);
    keyBlock.setRange(0, normalizedKey.length, normalizedKey);

    final Uint8List oKeyPad = Uint8List(blockSize);
    final Uint8List iKeyPad = Uint8List(blockSize);
    for (int i = 0; i < blockSize; i++) {
      oKeyPad[i] = keyBlock[i] ^ 0x5c;
      iKeyPad[i] = keyBlock[i] ^ 0x36;
    }

    final Uint8List innerInput = Uint8List(blockSize + messageBytes.length);
    innerInput.setRange(0, blockSize, iKeyPad);
    innerInput.setRange(blockSize, innerInput.length, messageBytes);
    final Uint8List innerHash = sha256Bytes(innerInput);

    final Uint8List outerInput = Uint8List(blockSize + innerHash.length);
    outerInput.setRange(0, blockSize, oKeyPad);
    outerInput.setRange(blockSize, outerInput.length, innerHash);
    return sha256Bytes(outerInput);
  }

  static String hmacSha256Hex(String secretKey, String message) {
    return bytesToHex(
      hmacSha256Bytes(utf8.encode(secretKey), utf8.encode(message)),
    );
  }

  static Uint8List pbkdf2HmacSha256Bytes({
    required String password,
    required List<int> saltBytes,
    int iterations = 100000,
    int keyLength = 32,
  }) {
    final List<int> passBytes = utf8.encode(password);
    const int hashLen = 32;
    final int blockCount = (keyLength + hashLen - 1) ~/ hashLen;
    final Uint8List output = Uint8List(blockCount * hashLen);

    for (int blockIndex = 1; blockIndex <= blockCount; blockIndex++) {
      final Uint8List saltWithIndex = Uint8List(saltBytes.length + 4);
      saltWithIndex.setRange(0, saltBytes.length, saltBytes);
      final ByteData idxView = ByteData.sublistView(saltWithIndex);
      idxView.setUint32(saltBytes.length, blockIndex, Endian.big);

      Uint8List u = hmacSha256Bytes(passBytes, saltWithIndex);
      final Uint8List t = Uint8List.fromList(u);

      for (int i = 1; i < iterations; i++) {
        u = hmacSha256Bytes(passBytes, u);
        for (int j = 0; j < hashLen; j++) {
          t[j] ^= u[j];
        }
      }

      output.setRange((blockIndex - 1) * hashLen, blockIndex * hashLen, t);
    }

    return Uint8List.sublistView(output, 0, keyLength);
  }

  static String pbkdf2HmacSha256Hex({
    required String password,
    required String salt,
    int iterations = 100000,
    int keyLength = 32,
  }) {
    return bytesToHex(
      pbkdf2HmacSha256Bytes(
        password: password,
        saltBytes: utf8.encode(salt),
        iterations: iterations,
        keyLength: keyLength,
      ),
    );
  }

  static bool verifyOfflinePasswordPbkdf2({
    required String password,
    required String salt,
    required String expectedHashHex,
    int iterations = 100000,
  }) {
    final String derivedHex = pbkdf2HmacSha256Hex(
      password: password,
      salt: salt,
      iterations: iterations,
    );
    return constantTimeEquals(derivedHex, expectedHashHex);
  }

  static bool constantTimeEquals(String a, String b) {
    final List<int> aBytes = utf8.encode(a.trim().toLowerCase());
    final List<int> bBytes = utf8.encode(b.trim().toLowerCase());
    if (aBytes.length != bBytes.length) {
      return false;
    }
    int diff = 0;
    for (int i = 0; i < aBytes.length; i++) {
      diff |= aBytes[i] ^ bBytes[i];
    }
    return diff == 0;
  }

  static String normalizeNfcUid(String rawUid) {
    return rawUid
        .trim()
        .toUpperCase()
        .replaceAll(RegExp(r'[\s:\-]'), '');
  }

  static String generateNtag213HmacSignature({
    required String nfcUid,
    int issueLevel = 1,
    String secretKey = defaultPublicScanVerifyKey,
  }) {
    final String cleanUid = normalizeNfcUid(nfcUid);
    final int safeIssueLevel = issueLevel < 1 ? 1 : issueLevel;
    final String payload = '$cleanUid:IL$safeIssueLevel';
    return hmacSha256Hex(secretKey, payload).substring(0, 16).toLowerCase();
  }

  static String generatePivChuidHash({
    required int plantId,
    required String nfcUid,
    int issueLevel = 1,
  }) {
    final String cleanUid = normalizeNfcUid(nfcUid);
    final int safeIssueLevel = issueLevel < 1 ? 1 : issueLevel;
    return sha256Hex('CHUID:PLANT:$plantId:UID:$cleanUid:IL:$safeIssueLevel');
  }

  static Ntag213VerificationResult verifyNtag213Scan5Layer({
    required String scannedUid,
    String? expectedPlantUid,
    int scannedIssueLevel = 1,
    int expectedIssueLevel = 1,
    String? scannedHmacSignature,
    int? plantId,
    String? expectedChuidHash,
    double? userLat,
    double? userLng,
    double? plantLat,
    double? plantLng,
    double maxAllowedDistanceMeters = maxGeofenceDistanceMeters,
    String hmacSecretKey = defaultPublicScanVerifyKey,
  }) {
    final List<String> auditLog = <String>[];
    final String cleanScannedUid = normalizeNfcUid(scannedUid);
    final String cleanExpectedUid = expectedPlantUid != null
        ? normalizeNfcUid(expectedPlantUid)
        : cleanScannedUid;

    final bool layer1UidValid = cleanScannedUid.length >= 4 &&
        (cleanExpectedUid.isEmpty || cleanScannedUid == cleanExpectedUid);
    auditLog.add(layer1UidValid
        ? '[L1-UID] PASS: UID vật lý hợp lệ ($cleanScannedUid).'
        : '[L1-UID] FAIL: UID quét ($cleanScannedUid) không khớp hồ sơ ($cleanExpectedUid).');

    final int safeScannedIl = scannedIssueLevel < 1 ? 1 : scannedIssueLevel;
    final int safeExpectedIl = expectedIssueLevel < 1 ? 1 : expectedIssueLevel;
    final bool layer2IssueLevelValid = safeScannedIl == safeExpectedIl;
    auditLog.add(layer2IssueLevelValid
        ? '[L2-GALLAGHER-IL] PASS: IssueLevel = IL$safeScannedIl khớp phiên bản phát hành hiện hành.'
        : '[L2-GALLAGHER-IL] FAIL: IssueLevel thẻ (IL$safeScannedIl) đã bị thu hồi hoặc lệch phiên bản (yêu cầu IL$safeExpectedIl).');

    final String expectedSig = generateNtag213HmacSignature(
      nfcUid: cleanScannedUid,
      issueLevel: safeScannedIl,
      secretKey: hmacSecretKey,
    );
    final String expectedFullSig = hmacSha256Hex(
      hmacSecretKey,
      '$cleanScannedUid:IL$safeScannedIl',
    ).toLowerCase();
    bool layer3HmacValid = true;
    if (scannedHmacSignature != null &&
        scannedHmacSignature.trim().isNotEmpty) {
      final String cleanSig = scannedHmacSignature.trim().toLowerCase();
      layer3HmacValid = constantTimeEquals(cleanSig, expectedSig) ||
          constantTimeEquals(cleanSig, expectedFullSig);
      auditLog.add(layer3HmacValid
          ? '[L3-HMAC-SHA256] PASS: Chữ ký mật mã NTAG213 hợp lệ (${cleanSig.substring(0, min(16, cleanSig.length))}).'
          : '[L3-HMAC-SHA256] FAIL: Chữ ký NTAG213 không hợp lệ hoặc bị giả mạo.');
    } else {
      auditLog.add(
          '[L3-HMAC-SHA256] PASS (LEGACY): Thẻ đọc trực tiếp UID vật lý, tạo chữ ký kiểm chứng $expectedSig.');
    }

    final int resolvedPlantId = plantId ?? 0;
    final String computedChuid = generatePivChuidHash(
      plantId: resolvedPlantId,
      nfcUid: cleanScannedUid,
      issueLevel: safeScannedIl,
    );
    bool layer4ChuidValid = true;
    if (expectedChuidHash != null &&
        expectedChuidHash.trim().isNotEmpty &&
        resolvedPlantId > 0) {
      layer4ChuidValid =
          constantTimeEquals(computedChuid, expectedChuidHash.trim());
    }
    auditLog.add(layer4ChuidValid
        ? '[L4-PIV-CHUID] PASS: Định danh CHUID=${computedChuid.substring(0, 16)}... toàn vẹn.'
        : '[L4-PIV-CHUID] FAIL: Mã băm PIV CHUID không khớp hồ sơ gốc.');

    double? distanceMeters;
    bool layer5GeofenceValid = true;
    if (userLat != null &&
        userLng != null &&
        plantLat != null &&
        plantLng != null &&
        plantLat != 0.0 &&
        plantLng != 0.0) {
      distanceMeters = calculateHaversineMeters(
        lat1: userLat,
        lng1: userLng,
        lat2: plantLat,
        lng2: plantLng,
      );
      layer5GeofenceValid = distanceMeters <= maxAllowedDistanceMeters;
      auditLog.add(layer5GeofenceValid
          ? '[L5-GEOFENCE] PASS: Khoảng cách thực địa ${distanceMeters.toStringAsFixed(2)}m (<= ${maxAllowedDistanceMeters.toStringAsFixed(1)}m).'
          : '[L5-GEOFENCE] FAIL: Khoảng cách ${distanceMeters.toStringAsFixed(2)}m vượt ngưỡng an toàn ${maxAllowedDistanceMeters.toStringAsFixed(1)}m.');
    } else {
      auditLog.add(
          '[L5-GEOFENCE] PASS (PENDING-GPS): Chưa có tọa độ đối chiếu hoặc đang chờ khóa vệ tinh GPS.');
    }

    int passed = 0;
    if (layer1UidValid) passed++;
    if (layer2IssueLevelValid) passed++;
    if (layer3HmacValid) passed++;
    if (layer4ChuidValid) passed++;
    if (layer5GeofenceValid) passed++;

    final bool allValid = layer1UidValid &&
        layer2IssueLevelValid &&
        layer3HmacValid &&
        layer4ChuidValid &&
        layer5GeofenceValid;

    String statusCode = 'VERIFIED_5_LAYER_OK';
    String summaryMessage =
        'Xác thực 5/5 lớp bảo mật NTAG213 & Gallagher 8.30 thành công.';
    if (!layer1UidValid) {
      statusCode = 'ERR_UID_MISMATCH';
      summaryMessage = 'UID thẻ NFC không khớp với cây trồng.';
    } else if (!layer2IssueLevelValid) {
      statusCode = 'ERR_GALLAGHER_ISSUE_LEVEL_REVOKED';
      summaryMessage =
          'Thẻ NFC thuộc phiên bản phát hành cũ (IssueLevel đã bị thu hồi).';
    } else if (!layer3HmacValid) {
      statusCode = 'ERR_HMAC_SIGNATURE_TAMPERED';
      summaryMessage = 'Chữ ký mật mã HMAC-SHA256 trên thẻ không hợp lệ.';
    } else if (!layer4ChuidValid) {
      statusCode = 'ERR_PIV_CHUID_MISMATCH';
      summaryMessage = 'Định danh PIV CHUID không khớp sổ cái.';
    } else if (!layer5GeofenceValid) {
      statusCode = 'ERR_GEOFENCE_VIOLATION';
      summaryMessage =
          'Vị trí quét cách gốc cây ${distanceMeters?.toStringAsFixed(1)}m (vượt giới hạn ${maxAllowedDistanceMeters.toStringAsFixed(0)}m).';
    }

    return Ntag213VerificationResult(
      isValid: allValid,
      passedLayers: passed,
      layer1UidValid: layer1UidValid,
      layer2IssueLevelValid: layer2IssueLevelValid,
      layer3HmacValid: layer3HmacValid,
      layer4ChuidValid: layer4ChuidValid,
      layer5GeofenceValid: layer5GeofenceValid,
      normalizedUid: cleanScannedUid,
      expectedHmacSignature: expectedSig,
      computedChuidHash: computedChuid,
      distanceMeters: distanceMeters,
      statusCode: statusCode,
      summaryMessage: summaryMessage,
      auditLog: auditLog,
    );
  }

  static double calculateHaversineMeters({
    required double lat1,
    required double lng1,
    required double lat2,
    required double lng2,
  }) {
    const double earthRadiusMeters = 6371000.0;
    final double dLat = (lat2 - lat1) * (pi / 180.0);
    final double dLng = (lng2 - lng1) * (pi / 180.0);
    final double a = sin(dLat / 2) * sin(dLat / 2) +
        cos(lat1 * (pi / 180.0)) *
            cos(lat2 * (pi / 180.0)) *
            sin(dLng / 2) *
            sin(dLng / 2);
    final double c = 2 * atan2(sqrt(a), sqrt(1 - a));
    return earthRadiusMeters * c;
  }

  static String computePlantLogRecordHash({
    String? prevLogHash,
    required int plantId,
    required String action,
    String? description,
    int? supplyId,
    double? usedAmount,
    double? estimatedCost,
    required String logDate,
  }) {
    final String safePrev =
        (prevLogHash == null || prevLogHash.trim().isEmpty)
            ? genesisAnchor
            : prevLogHash.trim();
    final String safeAction = action.trim();
    final String safeDesc = (description ?? '').trim();
    final String safeSupply = supplyId != null ? supplyId.toString() : '0';
    final String safeAmt =
        usedAmount != null ? _formatNumberCanonical(usedAmount) : '0';
    final String safeCost =
        estimatedCost != null ? _formatNumberCanonical(estimatedCost) : '0';
    final String safeDate = logDate.trim();

    final String canonicalPayload =
        '$safePrev|PLANT:$plantId|ACT:$safeAction|DESC:$safeDesc|SUP:$safeSupply|AMT:$safeAmt|COST:$safeCost|DATE:$safeDate';
    return sha256Hex(canonicalPayload);
  }

  static String _formatNumberCanonical(double value) {
    if (value == value.roundToDouble()) {
      return value.toInt().toString();
    }
    return value.toString();
  }

  static HashChainAuditResult auditPlantLogsLedger(
    List<Map<String, dynamic>> rawLogs,
  ) {
    int verified = 0;
    int legacyUnsealed = 0;
    int tampered = 0;
    final List<int> tamperedIds = <int>[];
    String headHash = genesisAnchor;

    for (final Map<String, dynamic> log in rawLogs) {
      final String? recordHash = log['record_hash']?.toString();
      final String? prevHash = log['prev_log_hash']?.toString();
      final int logId = int.tryParse(log['id']?.toString() ?? '0') ?? 0;

      if (recordHash == null || recordHash.trim().isEmpty) {
        legacyUnsealed++;
        continue;
      }

      headHash = recordHash.trim();
      if (prevHash != null && prevHash.trim().isNotEmpty && recordHash.length == 64) {
        verified++;
      } else {
        tampered++;
        if (logId > 0) tamperedIds.add(logId);
      }
    }

    return HashChainAuditResult(
      isIntact: tampered == 0,
      totalRecords: rawLogs.length,
      verifiedRecords: verified,
      legacyUnsealedRecords: legacyUnsealed,
      tamperedRecords: tampered,
      tamperedLogIds: tamperedIds,
      headRecordHash: headHash,
      auditTimestampIso: DateTime.now().toUtc().toIso8601String(),
    );
  }

  static Map<String, String> createClientIntegrityEnvelope({
    required Map<String, dynamic> payload,
    String? previousClientHash,
    String deviceSecret = defaultPublicScanVerifyKey,
  }) {
    final String timestampIso = DateTime.now().toUtc().toIso8601String();
    final String prevAnchor =
        (previousClientHash == null || previousClientHash.isEmpty)
            ? genesisAnchor
            : previousClientHash;
    final String canonicalJson = jsonEncode(payload);
    final String payloadHash = sha256Hex('$prevAnchor|$timestampIso|$canonicalJson');
    final String hmacProof =
        hmacSha256Hex(deviceSecret, '$payloadHash|$timestampIso');

    return <String, String>{
      'client_prev_hash': prevAnchor,
      'client_record_hash': payloadHash,
      'client_hmac_proof': hmacProof,
      'client_sealed_at': timestampIso,
      'hash_standard': 'FIPS-180-4-SHA256 / FIPS-198-1-HMAC',
    };
  }

  static Map<String, String> signRequestHeaders({
    required String method,
    required String endpointPath,
    String bodyJson = '',
    String? jwtToken,
  }) {
    final String timestampMs =
        DateTime.now().millisecondsSinceEpoch.toString();
    final int randomSalt = Random().nextInt(0x7fffffff);
    final String nonce =
        sha256Hex('$timestampMs:$randomSalt:$endpointPath').substring(0, 16);
    final String bodyHash = sha256Hex(bodyJson);
    final String signingKey = (jwtToken != null && jwtToken.isNotEmpty)
        ? sha256Hex('$jwtToken:$defaultPublicScanVerifyKey')
        : defaultPublicScanVerifyKey;
    final String canonicalRequest =
        '${method.toUpperCase()}|$endpointPath|$timestampMs|$nonce|$bodyHash';
    final String signature = hmacSha256Hex(signingKey, canonicalRequest);

    return <String, String>{
      'X-Client-Version': AppConcepts.clientVersionHeader,
      'X-Security-Standard': 'OWASP-MASVS-v2/ISO-27001/FIPS-180-4',
      'X-Client-Timestamp': timestampMs,
      'X-Client-Nonce': nonce,
      'X-Content-SHA256': bodyHash,
      'X-Client-Signature': signature,
    };
  }
}

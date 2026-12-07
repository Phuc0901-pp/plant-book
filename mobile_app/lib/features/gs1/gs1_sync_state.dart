enum Gs1SyncStatus {
  offlineCached,
  localSigned,
  queuedVnuid,
  anchoredNdachain,
}

enum Gs1BadgeTone {
  neutral,
  info,
  warning,
  verified,
}

class Gs1SyncBadgeMeta {
  final String title;
  final String subtitle;
  final Gs1BadgeTone tone;

  const Gs1SyncBadgeMeta({
    required this.title,
    required this.subtitle,
    required this.tone,
  });
}

Gs1SyncBadgeMeta describeGs1SyncStatus(
  Gs1SyncStatus status, {
  String? vnuidHash,
}) {
  switch (status) {
    case Gs1SyncStatus.offlineCached:
      return const Gs1SyncBadgeMeta(
        title: 'Bộ nhớ đệm ngoại tuyến · Đã nhận diện GS1',
        subtitle: 'Dữ liệu đọc trực tiếp từ bộ nhớ thiết bị, sẽ đồng bộ khi có mạng.',
        tone: Gs1BadgeTone.info,
      );
    case Gs1SyncStatus.localSigned:
      return const Gs1SyncBadgeMeta(
        title: 'Đã niêm phong SHA-256 nội bộ',
        subtitle: 'Sẵn sàng đóng gói sự kiện EPCIS 2.0 chuẩn xuất khẩu.',
        tone: Gs1BadgeTone.neutral,
      );
    case Gs1SyncStatus.queuedVnuid:
      return const Gs1SyncBadgeMeta(
        title: 'Đang chờ đồng bộ VNUID',
        subtitle: 'Sự kiện đã vào hàng đợi Outbox để ký số đẩy lên cổng quốc gia.',
        tone: Gs1BadgeTone.warning,
      );
    case Gs1SyncStatus.anchoredNdachain:
      final shortHash = (vnuidHash != null && vnuidHash.length > 10)
          ? '${vnuidHash.substring(0, 6)}...${vnuidHash.substring(vnuidHash.length - 4)}'
          : (vnuidHash ?? 'Đã xác thực');
      return Gs1SyncBadgeMeta(
        title: 'Đã xác thực NDAChain',
        subtitle: 'Mã bằng chứng số: $shortHash',
        tone: Gs1BadgeTone.verified,
      );
  }
}

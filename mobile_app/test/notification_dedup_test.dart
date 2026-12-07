import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/services/notification_service.dart';

void main() {
  test('NotificationService deduplicates by id/dedup_key and handles silent_update cleanly', () async {
    final svc = NotificationService();
    svc.notifications.value = [];
    svc.unreadCount.value = 0;

    await svc.handleWsMessageForTest({
      'event': 'new_notification',
      'data': {
        'silent_update': false,
        'sound_profile': 'alert_double',
        'notification': {
          'id': 101,
          'title': 'Cảnh báo độ ẩm',
          'message': 'Độ ẩm = 32%',
          'severity': 'warning',
          'is_read': false,
          'metadata': {'dedup_key': 'iot_rule:5:farm:1', 'batch_count': 1},
        },
      },
    });

    expect(svc.notifications.value.length, 1);
    expect(svc.unreadCount.value, 1);

    await svc.handleWsMessageForTest({
      'event': 'new_notification',
      'data': {
        'silent_update': true,
        'sound_profile': 'silent',
        'notification': {
          'id': 101,
          'title': 'Cảnh báo độ ẩm',
          'message': 'Độ ẩm = 30% (đã gộp 2 lần đo liên tiếp)',
          'severity': 'warning',
          'is_read': false,
          'metadata': {'dedup_key': 'iot_rule:5:farm:1', 'batch_count': 2},
        },
      },
    });

    expect(svc.notifications.value.length, 1);
    expect(svc.notifications.value.first['message'], contains('gộp 2 lần'));
    expect(svc.unreadCount.value, 1);
  });
}

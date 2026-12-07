import 'dart:io' show Platform;
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'notification_service.dart';

@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  try {
    await Firebase.initializeApp();
  } catch (_) {}
}

class FcmService {
  static final FcmService _instance = FcmService._internal();
  factory FcmService() => _instance;
  FcmService._internal();

  bool _initialized = false;

  Future<void> init() async {
    if (_initialized || kIsWeb) return;
    if (!Platform.isAndroid) return;

    try {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(firebaseMessagingBackgroundHandler);

      final messaging = FirebaseMessaging.instance;
      await messaging.requestPermission(alert: true, badge: true, sound: true);

      final token = await messaging.getToken();
      if (token != null && token.trim().isNotEmpty) {
        await NotificationService().registerPushToken(
          token.trim(),
          platform: 'android',
          deviceLabel: 'Android FCM',
        );
      }

      messaging.onTokenRefresh.listen((newToken) {
        if (newToken.trim().isNotEmpty) {
          NotificationService().registerPushToken(
            newToken.trim(),
            platform: 'android',
            deviceLabel: 'Android FCM',
          );
        }
      });

      FirebaseMessaging.onMessage.listen((RemoteMessage msg) {
        NotificationService().handleFcmForegroundMessage(
          title: msg.notification?.title ?? msg.data['title']?.toString() ?? 'Tân Bảo AgTech',
          body: msg.notification?.body ?? msg.data['message']?.toString() ?? '',
          data: msg.data,
        );
      });

      _initialized = true;
    } catch (_) {}
  }
}

# 📱 PHÂN KHÚC 05: NATIVE MOBILE APP (FLUTTER ANDROID & IOS)
> **Phạm vi:** `mobile_app/lib/` (`61` files Dart), `mobile_app/test/` (`3` files Dart), `mobile_app/android/`, `mobile_app/ios/`, `mobile_app/pubspec.yaml`  
> **Phiên bản SSOT:** `v1.3.7+21` · **Trạng thái tổng quan:** 🟢 CI Android APK/AAB & iOS IPA **GREEN** · ⚠️ Còn nợ kỹ thuật GPS (`geolocator`) & refactor P2

---

## 1. Kiến Trúc & Các Thay Đổi Cốt Lõi Đã Triển Khai

1. **Single Source of Truth — State & Domain Concepts (`lib/core/state/app_state_and_concepts.dart`):**
   - Gom toàn bộ hằng số khái niệm, trạng thái sức khỏe, danh mục, vai trò RBAC (`AppConcepts`) và quản lý trạng thái tập trung (`AppStateStore extends ChangeNotifier`) vào 1 file chuẩn.
   - Đã kết nối đồng bộ vào `app_constants.dart`, `theme.dart`, `rbac_policy.dart`, `crypto_security_service.dart`, `api_service.dart`, `offline_sync_service.dart`, `geo_fence_service.dart`, `websocket_service.dart`, `notification_service.dart`, `login_page.dart`, `user_dashboard_page.dart`, `admin_dashboard_page.dart`, `ai_chat_page.dart`.
2. **Bảo Mật & Lưu Trữ Ngoại Tuyến:**
   - **Hive AES-256 Hardened (`services/cache_service.dart`):** Đã gỡ bỏ hoàn toàn các fallback lưu plaintext/không mã hóa khi khởi tạo box Hive.
   - **Admin TOTP MFA (`pages/login_page.dart`):** Bổ sung `_MfaOtpDialog` (`StatefulWidget`) xử lý nhập mã OTP 6 số, cố định kích thước nút (`minimumSize: Size(110, 44)`) tránh lỗi `AlertDialog` overflow và disposal controller.
   - **NTAG213 5-Layer Crypto & RBAC 4 Cấp:** `core/security/crypto_security_service.dart` & `rbac_policy.dart`.
3. **Đồng Bộ, Real-Time & Thông Báo:**
   - **Offline Sync (`services/offline_sync_service.dart`):** Khử trùng lặp hàng đợi trước khi đồng bộ batch.
   - **WebSocket (`services/websocket_service.dart`):** Exponential backoff tự kết nối lại (`5s` → `60s`).
   - **Notifications (`services/notification_service.dart`):** 2 kênh Android (`vietgap_alerts`, `general_updates`) + **Quiet Hours**, đã bật Android `isCoreLibraryDesugaringEnabled = true` (`desugar_jdk_libs:2.0.4`) trong `android/app/build.gradle.kts`.
4. **Sửa Lỗi P0/P1 Vận Hành & AI Chat:**
   - Xóa hàm `fetchNotifications()` bị khai báo trùng trong `services/api_service.dart`.
   - Sửa lỗi `TypeError` tại `user_dashboard_page.dart` & căn chỉnh đơn vị hiển thị `ha`/`m²`.
   - Bổ sung `SimpleMarkdownText` + đồng bộ lịch sử/ngữ cảnh cây & trang trại vào `ai_chat_page.dart`.
5. **Kiểm Thử (`mobile_app/test/` — 3 files):**
   - `comprehensive_mobile_suite_test.dart` (6 trụ cột: Logic, Backend `MockClient`, UI Widgets, Data/State, Vận hành, Tính năng cơ bản→chuyên sâu).
   - `security_and_map_test.dart` & `widget_test.dart`.

---

## 2. Bảng Trạng Thái Phân Khúc 05 (Đã Làm vs Chưa Làm)

| Hạng mục | Trạng thái | Mức ưu tiên / Chi tiết thực tế |
| :--- | :---: | :--- |
| Chuẩn hóa `AppConcepts` & `AppStateStore` SSOT toàn app | ✅ Đã xong | Đồng bộ trên 13+ file services/pages & vượt qua ISO Suites `17`, `18`, `30` |
| Admin TOTP MFA `_MfaOtpDialog` + Hive AES-256 + Offline Dedup + WS Backoff | ✅ Đã xong | Đã đóng gói & pass `flutter test` trên GitHub Actions (`75b24ce`) |
| Android Core Library Desugaring (`desugar_jdk_libs:2.0.4`) + APK/AAB/IPA CI | ✅ Đã xong | Build `v1.3.7+21` thành công trên cả Android & iOS |
| Xóa tính năng Ký số PDF `.p12` PAdES theo yêu cầu | ℹ️ Quyết định thiết kế | Giữ xuất/in PDF báo cáo chuẩn & CSV, không dùng `.p12` |
| **Gắn thư viện Native GPS (`geolocator`) cho `GeoFenceService`** | ⚠️ **Chưa xong (P1)** | `geo_fence_service.dart` đã có kiến trúc injectable `positionProvider`, nhưng `pubspec.yaml` chưa thêm `geolocator` nên chạy thực địa trả về fallback `NO_GPS_PROVIDER` |
| **Xóa fallback diện tích `5733.9` tại `user_farm_detail_page.dart:170`** | ⚠️ **Chưa xong (P1)** | Khi `farms` rỗng, dòng `170` vẫn gán cứng `area: 5733.9`; cần đổi về `0.0` và hiển thị trạng thái chưa có nông trại rõ ràng |
| **Dọn `48` lời gọi `print()` thô trong `mobile_app/lib/`** | ⏳ Nợ kỹ thuật (P2) | Kiểm đếm chính xác còn `48` chỗ dùng `print(...)`; cần thay bằng logger tập trung chỉ in ở debug mode (`kDebugMode` / `debugPrint`) |
| **Đóng gói Font `Inter` thực tế trong `pubspec.yaml`** | ⏳ Nợ kỹ thuật (P2) | `theme.dart` tham chiếu `Inter` nhưng `pubspec.yaml` chỉ khai báo `assets: assets/images/`, chưa có mục `fonts:` |
| **Tách God-classes >1.000 LOC & tối ưu WebView GIS** | ⏳ Nợ kỹ thuật (P2) | 6 file lớn (`api_service.dart`, `log_edit_dialog.dart`, `supplies_page.dart`, `plant_detail_page.dart`, `interactive_gis_map_widget.dart`, `public_plant_profile_page.dart`); `InteractiveGisMapWidget` đang reload nguyên HTML thay vì `runJavaScript` diffing |
| **Dark Mode UI, Tablet Split Layout & Riverpod/go_router** | ⏳ Chưa làm (P2) | Hiện dùng `Navigator` truyền thống + `ChangeNotifier`, giao diện Light Mode tối ưu cho điện thoại |
| **Môi trường build cục bộ trên máy Windows dev** | ℹ️ Giới hạn môi trường | Máy dev không cài Flutter SDK; mọi `flutter analyze`/`test`/`build` thực thi qua GitHub Actions |

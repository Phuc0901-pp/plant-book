# Kế hoạch Tổng thể Chuẩn hóa Tính năng Cài đặt Ngưỡng Thông báo (`plant-book`)

**Phạm vi:** Vá lỗi quy tắc Web không kích hoạt, bổ sung cơ chế **Deduplication / Cooldown** chống bão thông báo IoT (DB ↔ WebSocket ↔ WebPush ↔ FCM ↔ Email), đồng bộ hợp đồng **FCM ↔ Flutter Mobile ↔ ISO/GS1 (UN/CEFACT Rec 20 + GLN `414` + `qc_flag` + ISO 8601)**, và chuẩn hóa giao diện + hiệu ứng âm thanh chuẩn **WCAG 2.2 AA** (`/ui-ux-pro-max` + `/lucian-uxui`).  
**Nguyên tắc code:** `/ponytail` — module mới **≤ 180 dòng/file**, tách biệt *Definitions / Pure Logic / Dispatcher Guard / Audio-UI*, tái sử dụng bảng & hạ tầng sẵn có.

---

## 1. Hai ràng buộc kiến trúc bắt buộc

1. **Single Cooldown + Deduplication Guard (`dedup_key = iot_rule:<rule_id>:farm:<farm_id>`):**
   - Cửa sổ cooldown theo `rule.frequency`: `always` → `60s`, `hourly` → `3600s`, `daily` / `once_per_day` → `86400s`.
   - Trong cửa sổ cooldown: gộp `batch_count` trong DB, phát WS kèm `silent_update: true` để cập nhật badge mà không kêu chuông lặp, đồng thời **chặn bắn lặp** WebPush / FCM / Email.
   - Telemetry gắn `qc_flag = 'BAD'` (ISO 25012) bị lọc bỏ trước khi xét ngưỡng nông học.
2. **SSOT 25 Chỉ số + GS1/UN-CEFACT + FCM Parity:**
   - 1 SSOT duy nhất (`backend/modules/alerts/alert.metrics.ssot.js`) chuẩn hóa ~25 chỉ số IoT, biên vật lý (`min`/`max`), mã đơn vị **UN/CEFACT Rec 20** (`CEL`, `P1`, `D10`...), `gs1_measurement_type`, và gắn `farm_gln` (`414`) vào metadata cảnh báo.
   - Kênh Android FCM đồng bộ tuyệt đối với Flutter: `tbsg_critical_alerts` & `tbsg_general_updates`, bổ sung `notification_id`, `sound_profile`, `farm_id`, `rule_id`, `dedup_key`, `event_time` (ISO 8601), `collapse_key`, và `apns`.

---

## 2. Cơ cấu Đội ngũ 5 Khối & Phân công Stage-Gate

| Khối | Trách nhiệm triển khai | Cổng nghiệm thu |
| :--- | :--- | :--- |
| **BA & PO** | Chốt SSOT 25 chỉ số ↔ UN/CEFACT ↔ biên vật lý ↔ Cooldown (`60s/3600s/86400s`), 3 mẫu quick-template, chính sách `danger` vượt Giờ yên lặng. | Khóa Field Contract trước Bước 1. |
| **Database Team** | Rà soát tương thích `conditions_json` (`value`/`threshold`/`threshold_value`), `metadata->>'dedup_key'` & index tra cứu cooldown thuần PostgreSQL (NAS ↔ Supabase). | Database Lead duyệt parity Dual-DB. |
| **Backend Team** | `alert.metrics.ssot.js`, `alert.evaluator.js`, vá `notifications.js` (validate + RBAC `PUT/DELETE` + `audit_logs`), `devices.js` (`qc_flag`, `farm_gln`, `dedupKey`), `notificationDispatcher.js` (`cooldownSec`, `silent_update`), `fcmPushService.js` (`tbsg_*`, `collapse_key`, `apns`). | Backend Lead đối soát WS ↔ FCM ↔ API. |
| **Frontend UX/UI Team** | Web: `alert-audio.js` (ADSR mượt), `profile.html` + `settings.js` + `notifications.js` (Lucian Light, WCAG AA, 3 mẫu 1-click, nút Nghe thử, fix `esc()` XSS). Mobile: `notification_service.dart` (`silent_update`, 3 mức rung/âm). | Frontend Lead duyệt parity Web ↔ Mobile & `375px`/`1366px`. |
| **QC / QA Team** | Suites BE `60_alert_threshold_iso_gs1.test.js`, `61_alert_dedup_fcm_parity.test.js`; Flutter `notification_dedup_test.dart`; Playwright E2E + kiểm chứng trình duyệt thật. | QC/QA Lead chỉ đóng khi 100% PASS. |

---

## 3. Lộ trình 4 Giai đoạn (Stage-Gate)
- **Giai đoạn 1:** Backend SSOT, Cooldown/Dedup, RBAC, FCM/GS1 Parity + Suites `60` & `61`.
- **Giai đoạn 2:** Flutter `NotificationService` (`silent_update`, 3 mức phản hồi) + `notification_dedup_test.dart`.
- **Giai đoạn 3:** Web UI Lucian Enterprise Light + `alert-audio.js` ADSR + rebuild HTML.
- **Giai đoạn 4:** Chạy full `npm run test:iso`, `playwright-portals.e2e.js`, `flutter test`, và kiểm chứng trực quan trình duyệt (`1366px` & `375px`).

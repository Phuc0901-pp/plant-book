# 🧪 PHÂN KHÚC 07: KIỂM ĐỊNH (QA/QC), CI/CD & HẠ TẦNG DEVOPS
> **Phạm vi:** `backend/tests/`, `.github/workflows/`, `docker-compose*`, `NAS_DEPLOYMENT.md`, `backend/services/apmMetricsService.js`  
> **Trạng thái tổng quan:** 🟡 ISO Master Suite (`222/222`) & Mobile CI (Android/iOS) **GREEN** · **🔴 PostgreSQL 16 + Playwright CI đang FAIL ở bước Migration**

---

## 1. Hệ Thống Kiểm Thử Tự Động

### 1.1 Backend ISO/IEC 29119-3 & 25010 Master Suite (`backend/tests/`)
- **Runner:** `node backend/tests/run-iso-qc-qa.js` (hoặc `npm run test:iso`).
- **Quy mô hiện tại:** **34 files suite** trong `backend/tests/suites/` (`01` → `32` + `test_nas_units.js`, lưu ý có cặp `12_*` và `13_*` gồm 2 file), tổng cộng **222 / 222 test cases PASSED (0 Failed)**.
- **Suite bổ sung:** `test-smart-performance-suite.js`, `backend/scripts/run-qc-audit.js`.

### 1.2 Flutter Mobile Test Suite (`mobile_app/test/`)
- Có 3 file test, trọng tâm là `comprehensive_mobile_suite_test.dart` phủ **6 trụ cột**:
  1. **Logic:** `AppConcepts`, RBAC, PHI quarantine, tính giá trị tồn kho/diện tích.
  2. **Backend Integration:** HTTP `MockClient` UTF-8 (`fetchNotifications`, `fetchFarms`, login/MFA).
  3. **UI Widgets:** Render `LoginPage`, `_MfaOtpDialog` không tràn màn hình, `SimpleMarkdownText`.
  4. **Data & State:** `AppStateStore` singleton/ChangeNotifier, Hive/Cache security.
  5. **Operational Flows:** Offline enqueue, WebSocket backoff calculation.
  6. **Basic → Advanced Features:** Traceability public redaction, NTAG213 5-layer validation.

---

## 2. CI/CD Workflows (`.github/workflows/`) & Triển Khai

| Workflow / Môi trường | Mục đích | Trạng thái mới nhất |
| :--- | :--- | :---: |
| **`ci-quality-gate.yml` → Job `iso-qc-qa`** | `node --check` toàn bộ JS + `build-html.js` + `npm run test:iso` (`222/222`) | 🟢 **GREEN** |
| **`ci-quality-gate.yml` → Job `postgres-and-playwright-e2e`** | Chạy `npm run migrate:up` x2 trên Postgres 16 + Redis 7 + Playwright Chromium + k6 | 🔴 **FAIL tại `Run Migrations on Real PostgreSQL 16`** |
| **`build-apk.yml`** | Chạy `flutter test` + Build APK Universal/Split + AAB (`v1.3.7+21`) + GitHub Release | 🟢 **GREEN** (Run `45930831585`, commit `75b24ce`) |
| **`build-ios.yml`** | Build iOS `.ipa` + OTA `manifest.plist` (`v1.3.7+21`) + GitHub Release | 🟢 **GREEN** (Run `45930831538`, commit `75b24ce`) |
| **`keep-awake.yml`** | Ping healthcheck giữ server miễn phí/Render không ngủ đông | 🟢 Hoạt động |
| **Synology NAS On-Premise (`NAS_DEPLOYMENT.md`)** | Triển khai Docker Compose nội bộ tại nông trại/văn phòng | 🟢 Tài liệu & unit test (`test_nas_units.js`) sẵn sàng |

---

## 3. Bảng Trạng Thái Phân Khúc 07 (Đã Làm vs Chưa Làm)

| Hạng mục | Trạng thái | Chi tiết thực tế & Hành động cần làm |
| :--- | :---: | :--- |
| Bộ ISO Backend 222/222 test cases + `node --check` + `build-html.js` gate | ✅ Đã xong | Chạy ~2–3s, đạt 100% mỗi commit |
| GitHub Actions tự động test & đóng gói Android APK/AAB + iOS IPA | ✅ Đã xong | Phát hành `v1.3.7` thành công trên GitHub Releases |
| OpenMetrics `/metrics` + APM `p50/p95/p99` (`apmMetricsService.js`) | ✅ Đã xong | Bảo vệ bằng `APM_METRICS_TOKEN` |
| **Sửa lỗi `Run Migrations on Real PostgreSQL 16` trong `ci-quality-gate.yml`** | ⚠️ **ĐANG LỖI (P0)** | Phải đọc log lỗi chạy `npm run migrate:up` trên Postgres 16 sạch, sửa SQL/runner để thông suốt bước Migration lẫn Playwright E2E phía sau |
| **Chạy lại Playwright Chromium E2E & kiểm tra U417/U460 tự động** | ⏳ Bị chặn bởi lỗi DB | Ngay khi sửa xong migration Postgres 16, bổ sung assertion Playwright cho U417 sidebar & U460 Bé Mầm radial menu |
| **Cấu hình Production Code Signing (Google Play Keystore & Apple Distribution Cert)** | ⏳ Chưa làm | Hiện CI build bản debug/unsigned/ad-hoc phục vụ test nội bộ; chưa nạp secrets keystore & provisioning profile để đẩy thẳng Google Play Console / App Store Connect |
| **k6 200-VU Load Test định kỳ trên Staging** | ⏳ Làm một phần | Đã có cấu hình/biến `k6_target_url` trong workflow dispatch, chưa chạy tự động theo lịch trên môi trường staging thật |

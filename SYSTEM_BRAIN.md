# 🧠 SYSTEM BRAIN — SỔ NÔNG TÂN BẢO AGTECH ERP (`v1.3.7`)

> **Tệp Bộ Não Tổng Hợp tại Thư Mục Gốc Git** · **Single Source of Truth (SSOT)**  
> **Phiên bản:** `v1.3.7` (Mobile Build `21` · Enterprise Suite `v3.0`) · **Thư mục chi tiết 9 phân khúc:** [docs/brain/](./docs/brain/)

---

## 1. Bản Đồ 8 Phân Khúc Bộ Não + Bảng Tổng Hợp

Mở bất kỳ phân khúc nào dưới đây để xem **kiến trúc chi tiết**, **danh sách file nguồn** và **ghi chú rõ cái nào ĐÃ XONG (`✅`) vs CHƯA XONG / ĐANG LỖI (`⚠️ / ⏳`)**:

| # | Phân khúc | Tài liệu chi tiết | Trạng thái nhanh |
| :---: | :--- | :--- | :---: |
| **00** | **Chỉ mục & Topology 4 tầng** | [docs/brain/00_INDEX.md](./docs/brain/00_INDEX.md) | 🟢 Chuẩn hóa |
| **01** | **Backend API & PostgreSQL** | [docs/brain/01_BACKEND_API_DATABASE.md](./docs/brain/01_BACKEND_API_DATABASE.md) | 🟢 18 routes + 19 services · Postgres 16 CI GREEN |
| **02** | **An ninh ISO/IEC 27001 & RBAC** | [docs/brain/02_SECURITY_COMPLIANCE.md](./docs/brain/02_SECURITY_COMPLIANCE.md) | 🟢 9 middlewares + TOTP MFA + DLP |
| **03** | **Trợ lý AI Bé Mầm v3** | [docs/brain/03_BE_MAM_AI_AGENT.md](./docs/brain/03_BE_MAM_AI_AGENT.md) | 🟢 7 Gemini tools · ⏳ Mobile Vision & pgvector |
| **04** | **Web PWA 3 Cổng (U417 + U460)** | [docs/brain/04_WEB_PORTALS_UI_UX.md](./docs/brain/04_WEB_PORTALS_UI_UX.md) | 🟢 Build SHA-256 + Playwright E2E GREEN · ⏳ Dark toggle UI |
| **05** | **Flutter Mobile App (`v1.3.7+21`)** | [docs/brain/05_MOBILE_FLUTTER_APP.md](./docs/brain/05_MOBILE_FLUTTER_APP.md) | 🟢 APK/AAB/IPA CI Green · ⏳ `geolocator` & P2 refactor |
| **06** | **GIS, IoT, NFC NTAG213 & VietGAP** | [docs/brain/06_GIS_IOT_NFC_TRACEABILITY.md](./docs/brain/06_GIS_IOT_NFC_TRACEABILITY.md) | 🟢 Phần mềm đủ · ⏳ Phần cứng MQTT/ESP32 |
| **07** | **QA/QC, CI/CD & DevOps** | [docs/brain/07_TESTING_CICD_DEVOPS.md](./docs/brain/07_TESTING_CICD_DEVOPS.md) | 🟢 222/222 ISO · Postgres 16 + Playwright & Mobile GREEN |
| **08** | **Bảng Tổng Hợp Đã Làm vs Chưa Làm** | [docs/brain/08_MASTER_STATUS_TRACKER.md](./docs/brain/08_MASTER_STATUS_TRACKER.md) | 📌 Bảng ưu tiên `P0 → P2` |

---

## 2. Tóm Tắt Nhanh: Đã Xong vs Chưa Xong

### ✅ Đã Hoàn Thành & Đã Kiểm Chứng
- **Backend & DB:** 18 routes + 5 sub-routes `plants/*`, 19 services, 20 SQL migrations (`001`–`019`), `migrate.js` đã bổ sung tương thích cả Supabase Postgres lẫn Vanilla PostgreSQL 16 (CI / Synology NAS), SHA-256 hash-chain, `SAVEPOINT` offline batch sync, `POST /api/farms/audit-normalize-areas`, Redis/RAM + `singleflight.js`.
- **An ninh ISO 27001:** Admin TOTP MFA (Web + Mobile), `adminIpGuard`, `dlpAntiExfiltration`, Session Kill-Switch (`token_version`), AES-256-GCM vault, RBAC 4 vai trò phụ, khóa cập nhật GPS công khai (`403 PUBLIC_GPS_UPDATE_LOCKED`), ẩn giá vốn trên Public QR.
- **AI Bé Mầm v3:** Native Gemini Function Calling (7 tools), vấn đáp 3 bước, PII redaction, Prompt-Injection sanitizer, DLP scanner, Biosecurity/PHI Post-Verifier, L0 Cache + CircuitBreaker.
- **Web PWA 3 Cổng:** Biên dịch SSOT `build-html.js` kèm SHA-256 cache-busting, `SmartAutoRefresh`, **U417 Collapsible Sidebar** (`260px ↔ 72px`), **U460 Bé Mầm Gooey Radial Menu** (đã sửa z-index không che mặt Bé Mầm & không bị topbar che nút thu gọn).
- **Flutter Mobile `v1.3.7+21`:** `AppConcepts` & `AppStateStore` SSOT, `_MfaOtpDialog`, Hive AES-256 không plaintext fallback, WS exponential backoff, Desugaring Android, 6-pillar test suite, **CI Android APK/AAB & iOS IPA GREEN**.
- **QA Tự Động & CI/CD:** **34 suites · 222 / 222 PASSED (0 Failed)** + **Real PostgreSQL 16 + Playwright Chromium E2E GREEN** (`9a1b656`, sửa `init.js` `deleted_at`, `migrate.js` Vanilla PG16, `reportQueryService.js` join `farm_plots`).

### ⏳ Chưa Làm / Đang Tồn Đọng (Xem chi tiết ở [08_MASTER_STATUS_TRACKER.md](./docs/brain/08_MASTER_STATUS_TRACKER.md))
- **P1 (Mobile thực địa):** Chưa gắn package `geolocator` vào `mobile_app/pubspec.yaml` (nên thiết bị thật trả `NO_GPS_PROVIDER`), còn fallback `area: 5733.9` tại `mobile_app/lib/pages/user/user_farm_detail_page.dart:170`.
- **P1 (Web Mobile Viewport):** Cần bổ sung assertion Playwright trên mobile viewport (`375x812`) riêng cho tương tác thu gọn U417 & menu U460.
- **P2 (Nợ kỹ thuật & Mở rộng):** Dọn `48` `print()` trong `mobile_app/lib/`, bundle font `Inter`, tách 6 file Flutter >1.000 LOC, nút Dark Mode Toggle trên Web portals, nâng cấp offline password verifier lên PBKDF2, Mobile AI Vision (gửi ảnh bệnh cây) + `pgvector` RAG, đấu nối IoT MQTT/ESP32 thực địa, keystore/signing production lên Store.
- **ℹ️ Quyết định thiết kế:** Đã gỡ bỏ hoàn toàn ký số PDF PAdES (`.p12`) theo yêu cầu (giữ in PDF chuẩn & CSV).

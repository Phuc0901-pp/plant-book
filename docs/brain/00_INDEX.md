# 🧠 BỘ NÃO HỆ THỐNG CHUẨN HÓA (MASTER SYSTEM BRAIN)
> **Dự án:** Sổ Nông Tân Bảo AgTech ERP (**Plant Book**) — TBSG AgTech  
> **Phiên bản SSOT:** `v1.3.7` (Mobile Build `21` · Enterprise Suite `v3.0`) · **Baseline Commit:** `0e28414`  
> **Cập nhật lần cuối:** `2026-11-30` · **Phạm vi:** Backend · Security · AI Bé Mầm · Web PWA · Flutter Mobile · GIS/IoT/NFC · Testing/CI/CD

---

## 1. Mục đích & Nguyên tắc "Single Source of Truth" (SSOT)
Thư mục `docs/brain/` là **Bộ Não Kiến Trúc & Trạng Thái Sống** của toàn bộ hệ sinh thái **Plant Book**, được tách thành **8 phân khúc chuyên biệt + 1 bảng tổng hợp** để:
1. Mỗi kỹ sư hoặc AI Agent đọc đúng 1 phân khúc mình chạm vào mà không bị nhiễu ngữ cảnh.
2. Phân định minh bạch và trung thực **100% theo mã nguồn thực tế**:
   - `✅ Đã xong`: Đã code, đã tích hợp và có kiểm chứng thực tế (file, test, hoặc CI run).
   - `⚠️ Đang lỗi / Cảnh báo`: Đã tồn tại nhưng đang có sự cố hoặc chặn pipeline (ví dụ: Postgres 16 CI migration failure).
   - `⏳ Chưa làm / Nợ kỹ thuật`: Chưa triển khai hoặc mới làm một phần (fallback, TODO, nâng cấp kiến trúc).
   - `ℹ️ Quyết định thiết kế`: Tính năng được chủ động lược bỏ/hoãn theo yêu cầu nghiệp vụ (ví dụ: chữ ký số PDF `.p12` PAdES).

---

## 2. Bản Đồ 9 Tài Liệu Bộ Não Theo Phân Khúc

| # | Tài liệu | Phân khúc quản lý | Sức khỏe hiện tại |
| :---: | :--- | :--- | :---: |
| **00** | [00_INDEX.md](./00_INDEX.md) | Chỉ mục trung tâm, Topology 4 tầng & Quy ước cập nhật Brain | 🟢 Chuẩn hóa |
| **01** | [01_BACKEND_API_DATABASE.md](./01_BACKEND_API_DATABASE.md) | Express Routes (`18` + `5` sub-routes), Services (`19`), PostgreSQL (`20` migrations), Cache/WS | 🟡 Core 100% · ⚠️ Postgres 16 CI migration fail |
| **02** | [02_SECURITY_COMPLIANCE.md](./02_SECURITY_COMPLIANCE.md) | ISO/IEC 27001 Zero-Trust (`9` middlewares), MFA TOTP, DLP, IP Guard, Hash-Chain, RBAC 4 cấp | 🟢 Production Hardened |
| **03** | [03_BE_MAM_AI_AGENT.md](./03_BE_MAM_AI_AGENT.md) | Bé Mầm AI Agent v3 (`Gemini Function Calling`, 7 tools, PII/DLP/Prompt-Injection, AI Training) | 🟢 Web Full · 🟡 Mobile Text/Context only |
| **04** | [04_WEB_PORTALS_UI_UX.md](./04_WEB_PORTALS_UI_UX.md) | 3 Cổng Web PWA (Admin/User/Public), `build-html.js` SHA-256, `SmartAutoRefresh`, U417 Sidebar, U460 Gooey Menu | 🟢 Build SSOT OK · 🟡 Chưa nút Dark UI & E2E bị chặn bởi DB CI |
| **05** | [05_MOBILE_FLUTTER_APP.md](./05_MOBILE_FLUTTER_APP.md) | Flutter `v1.3.7+21` (`61` file Dart), `AppConcepts` & `AppStateStore`, Offline Hive AES-256, MFA, 6-pillar tests | 🟢 Android/iOS CI Green · ⚠️ Còn `geolocator` & P2 tech debt |
| **06** | [06_GIS_IOT_NFC_TRACEABILITY.md](./06_GIS_IOT_NFC_TRACEABILITY.md) | Mapbox GL v3 + Chaikin contour, Farm Area Audit, Gallagher NTAG213 5 lớp, VietGAP PHI Lock, Carbon MRV, Public QR | 🟢 Phần mềm hoàn thiện · ⏳ Chưa nối hardware IoT thực địa |
| **07** | [07_TESTING_CICD_DEVOPS.md](./07_TESTING_CICD_DEVOPS.md) | `34` ISO Backend Suites (`222/222`), Flutter 6-pillar suite, `4` GitHub Workflows, NAS/Render DevOps | 🟡 ISO 222/222 & Mobile Green · 🔴 Postgres 16 + Playwright CI Fail |
| **08** | [08_MASTER_STATUS_TRACKER.md](./08_MASTER_STATUS_TRACKER.md) | Bảng tổng hợp toàn hệ thống: **Đã xong vs Chưa làm**, ưu tiên `P0 / P1 / P2` & Definition of Done (DoD) | 📌 Bảng điều hành tổng |

---

## 3. Topology Kiến Trúc Tổng Thể (4 Tầng)

```
Tầng 1 — Client Presentation
  ├─ Web PWA 3 Cổng (Admin 17 JS · User 26 JS · Public 12 JS · Shared Assets 7 files)
  │    └─ Biên dịch qua backend/scripts/build-html.js (SHA-256 cache-busting) + IndexedDB tanbao_offline_db
  └─ Flutter Mobile App (v1.3.7+21 · 61 Dart files · Hive AES-256 + AppStateStore SSOT)
         │
         ▼
Tầng 2 — Gateway & ISO/IEC 27001 Security Middlewares (backend/middleware/ — 9 files)
  └─ securityHeaders → adminIpGuard → antiScraper → userRateLimiter → auth → admin/checkTier → dlpAntiExfiltration → errorHandler
         │
         ▼
Tầng 3 — Domain Routes, Core Services, AI & Real-Time (backend/routes/ + backend/services/)
  ├─ 18 Route Modules + 5 routes/plants/* sub-modules
  ├─ 19 Services (BeMamAgent v3, RBAC, NFC 5-layer, TOTP MFA, Singleflight, EventBus, NotificationHub, APM, Weather)
  └─ WebSocket Hub (Broadcast real-time + Mobile Exponential Backoff)
         │
         ▼
Tầng 4 — Persistence, Cache, Storage & CI/CD
  ├─ PostgreSQL (20 SQL Migrations 001..019, GIN JSONB, SHA-256 Hash-Chain, SAVEPOINT offline sync)
  ├─ Redis / In-Memory L0 Cache
  ├─ Cloud Object Storage (Supabase / Cloudflare R2 / AWS S3 / Local fallback)
  └─ GitHub Actions (ci-quality-gate, build-apk, build-ios, keep-awake) + Synology NAS Docker + Render
```

---

## 4. Chỉ Số Sức Khỏe Hệ Thống Tại Baseline `0e28414`

| Chỉ số | Giá trị kiểm chứng thực tế | Nguồn kiểm chứng |
| :--- | :--- | :--- |
| **Backend ISO/IEC 29119-3 & 25010** | **222 / 222 PASSED (0 Failed)** | `node backend/tests/run-iso-qc-qa.js` & GitHub Job `iso-qc-qa` |
| **Android Build (`build-apk.yml`)** | **SUCCESS** (`v1.3.7+21` APK + AAB + `flutter test`) | GitHub Actions (`75b24ce`, Run `45930831585`) |
| **iOS Build (`build-ios.yml`)** | **SUCCESS** (`v1.3.7+21` IPA + `manifest.plist`) | GitHub Actions (`75b24ce`, Run `45930831538`) |
| **PostgreSQL 16 + Playwright CI** | **FAIL tại `Run Migrations on Real PostgreSQL 16`** | `.github/workflows/ci-quality-gate.yml` |
| **Flutter Local SDK** | **Không cài trên máy dev Windows** | Build & test qua GitHub Actions |

---

## 5. Quy Ước Cập Nhật Bộ Não Khi Phát Triển Tiếp
- Mọi PR sửa backend API/schema phải cập nhật `01_BACKEND_API_DATABASE.md` và `08_MASTER_STATUS_TRACKER.md`.
- Mọi thay đổi liên quan đến auth/crypto/RBAC/DLP phải cập nhật `02_SECURITY_COMPLIANCE.md`.
- Mọi thay đổi UI Web (`frontend/`) hoặc Mobile (`mobile_app/`) phải cập nhật `04_WEB_PORTALS_UI_UX.md` hoặc `05_MOBILE_FLUTTER_APP.md` kèm ảnh hưởng tới Playwright / `flutter test`.
- Không ghi tính năng vào cột `✅ Đã xong` nếu chưa có file nguồn cụ thể hoặc chưa chạy pass kiểm thử sau lần sửa cuối.

# 🗄️ PHÂN KHÚC 01: BACKEND API, SERVICES & CƠ SỞ DỮ LIỆU
> **Phạm vi:** `backend/server.js`, `backend/routes/`, `backend/services/`, `backend/db/`, `backend/config/`, `backend/utils/`  
> **Trạng thái tổng quan:** 🟡 Core & Modular Architecture hoàn thiện (**222/222 ISO static/unit tests PASS**) · **⚠️ Đang lỗi migration trên PostgreSQL 16 CI**

---

## 1. Kiến Trúc Backend Modular (Express.js / Node.js)

### 1.1 Danh mục Route Modules (`backend/routes/` — 18 files top-level + 5 sub-files)
- **Xác thực & Người dùng:** `auth.js`, `users.js`, `schemas.js`
- **Nông trại & Không gian:** `farms.js` (bao gồm audit & chuẩn hóa diện tích `POST /api/farms/audit-normalize-areas`), `gis.js`, `devices.js`
- **Cây trồng (`routes/plants.js` + `routes/plants/`):**
  - `plants.js` (orchestrator/barrel)
  - `routes/plants/core.routes.js` (CRUD, matrix batch generation, PHI status)
  - `routes/plants/media-logs.routes.js` (append-only media, nhật ký VietGAP, PDF/CSV export)
  - `routes/plants/nfc.routes.js` (định danh & khóa thẻ NTAG213 1-Cây-1-Thẻ)
  - `routes/plants/public.routes.js` (truy xuất QR công khai, bóc tách giá vốn, khóa cập nhật GPS `403 PUBLIC_GPS_UPDATE_LOCKED`)
  - `routes/plants/helpers.js`
- **Kho vật tư & Tài chính:** `supplies.js`, `costs.js`, `analytics.js`
- **Nhật ký, Cảnh báo & Hệ thống:** `history.js`, `notifications.js`, `diagnostics.js`, `database.js`, `config.js`, `version.js`
- **AI Agent:** `ai.js`, `ai_training.js`

### 1.2 Danh mục Core Services (`backend/services/` — 19 files)
| Nhóm | Service Files | Chức năng cốt lõi |
| :--- | :--- | :--- |
| **AI & Trí tuệ** | `beMamAgentEngine.js`, `beMamAgentTools.js`, `aiAgentSecurity.js` | ReAct / Native Gemini Function Calling, 7 tools, PII/DLP/Injection guard |
| **Bảo mật & Quyền** | `totpMfaService.js`, `nfcSecurityService.js`, `rbacScopeService.js`, `auditLogger.js` | RFC 6238 TOTP MFA, 5-layer NFC, RBAC 4 cấp, Hash-Chain Audit |
| **Hiệu năng & Concurrency** | `singleflight.js`, `eventBus.js`, `queueService.js`, `apmMetricsService.js` | Chống thundering herd, Cache invalidation, Background queue, OpenMetrics `p50/p95/p99` |
| **Thông báo đa kênh** | `notificationDispatcher.js`, `agriReminder.js`, `emailService.js`, `zaloService.js` | Hub điều phối Web/Mobile/Push/Email/Zalo + nhắc lịch nông vụ |
| **Nghiệp vụ & Dữ liệu** | `reportQueryService.js`, `storageService.js`, `unitConversionService.js`, `weatherService.js` | Truy vấn BI không N+1, S3/R2/Supabase/Local storage, Quy đổi đơn vị, Open-Meteo ET0 |

---

## 2. Cơ Sở Dữ Liệu PostgreSQL & Migrations (`backend/db/`)

- **Khởi tạo & Runner:** `backend/db/init.js`, `backend/db/migrate.js` (chạy bằng `npm run migrate:up`).
- **20 Tệp Migration (`backend/db/migrations/`):**
  1. `001_initial_schema.sql` — Bảng cốt lõi `users`, `farms`, `plants`, `plant_logs`, `plant_media`
  2. `002_vietgap_and_supplies.sql` — `farm_supplies`, PHI, tồn kho vật tư
  3. `003_gin_and_performance_indexes.sql` — Index `GIN jsonb_path_ops`, composite index
  4. `004_nfc_inventory_and_public_url.sql` — Kho thẻ NFC & public slug
  5. `005_nfc_security_and_geofence.sql` & `005_plant_logs_soft_delete.sql` *(lưu ý: trùng tiền tố `005_`)*
  6. `006_ai_training_and_knowledge_base.sql` — Bảng tri thức & training Bé Mầm
  7. `007_gallagher_api_iso27001.sql` — ISO 27001 telemetry & NFC Gallagher schema
  8. `008_utf8_and_hashchain_optimization.sql` — UTF-8 & SHA-256 hash-chain
  9. `009_enterprise_iso_hardening.sql` — Ràng buộc ISO enterprise
  10. `010_phase2_optimization_and_vault.sql` — AES-256-GCM vault & tối ưu truy vấn
  11. `011_iso_19115_gps_gis_hardening.sql` — Metadata địa lý ISO 19115 & GIS polygon
  12. `012_enterprise_cleanup_and_security.sql` — Làm sạch schema & audit security
  13. `013_be_mam_agent_encyclopedia_seed.sql` — Dữ liệu bách khoa nông học Bé Mầm
  14. `014_security_hardening_and_saved_reports.sql` — Saved BI reports & security hardening
  15. `015_erp_subaccount_wms_and_hardening.sql` — Sub-accounts RBAC 4 cấp & WMS kho
  16. `016_iso_schema_parity_and_perf.sql` — Đối chiếu parity schema `init.js` vs migrations
  17. `017_signed_pdf_registry.sql` — Lịch sử bảng registry PDF *(tính năng `.p12` PAdES đã gỡ trên tầng route/UI)*
  18. `018_admin_zero_trust_security.sql` — `totp_secret_encrypted`, `token_version`, IP allowlist, DLP events
  19. `019_notification_hub_multichannel.sql` — Bảng thông báo đa kênh, device tokens & preferences

---

## 3. Bảng Trạng Thái Phân Khúc 01 (Đã Làm vs Chưa Làm)

| Hạng mục | Trạng thái | Chi tiết thực tế & Bằng chứng |
| :--- | :---: | :--- |
| Tách modular `routes/plants/*`, `18` routes, `19` services | ✅ Đã xong | Không còn file router đơn khối; kiểm chứng qua `node --check` & Suite `23` |
| Chuẩn hóa đơn vị & Audit diện tích Farm (`m²` ↔ `ha`) | ✅ Đã xong | `unitConversionService.js` + `POST /api/farms/audit-normalize-areas` + Suite `32` |
| Hash-chain chống sửa lùi nhật ký (`withFarmHashChainLock`) | ✅ Đã xong | Bảo vệ đồng thời theo Farm + `SAVEPOINT` cho Offline Batch Sync (Suite `17`) |
| Cache Redis/RAM + `singleflight.js` + `EventBus` | ✅ Đã xong | Tránh duplicate query đồng thời và invalidate cache tức thì |
| Chuẩn bị kiến trúc Event Sourcing / Soft-delete | ✅ Đã xong | `deleted_at IS NULL` nhất quán trên query cây & nhật ký (Suite `12`) |
| **Chạy `npm run migrate:up` 2 lần trên PostgreSQL 16 CI sạch** | ⚠️ **Đang lỗi** | Job `Real PostgreSQL 16 + Playwright Chromium E2E` trong `.github/workflows/ci-quality-gate.yml` đang **FAIL** ở bước `Run Migrations on Real PostgreSQL 16`. Cần debug nguyên nhân trên Postgres 16 sạch (xung đột idempotency / `005_*` trùng số / `init.js` vs migration). |
| Bảng `017_signed_pdf_registry.sql` thừa so với quyết định bỏ `.p12` | ⏳ Tồn đọng nhỏ | Route/UI PAdES `.p12` đã gỡ, nhưng file SQL `017` vẫn chạy trong migrations; nên đánh dấu deprecated hoặc giữ no-op an toàn để không gãy lịch sử migration. |
| Read-Replica DB & PgBouncer Connection Pooler | ⏳ Chưa làm | Hiện chạy single Postgres pool; chưa có cấu hình tự động tách read/write cho quy mô >10.000 users đồng thời. |
| Partitioning tự động cho `plant_logs` & `audit_logs` trong runtime | ⏳ Làm một phần | Mới có script chuẩn bị `backend/scripts/migrate_partitioning.js`, chưa bật cron/tự động rotate partition theo năm trên production. |

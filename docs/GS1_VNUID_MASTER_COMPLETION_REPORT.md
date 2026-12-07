# BÁO CÁO NGHIỆM THU TỔNG THỂ: CHUẨN HÓA GS1 / VNUID / EPCIS 2.0 / SEO SSR / RFC 3986 (`plant-book`)

- **Ngày lập báo cáo:** `2026-12-07`
- **Phạm vi hoàn thành:** Giai đoạn 1 → Giai đoạn 4 + Nâng cấp `linkType` / Redirect `/nfc/:uid` / Router Web App (`/user` & `/admin`)
- **Trạng thái Kiểm định Master Gate:** **PASSED 100%**
  - Backend ISO QC/QA (`npm run test:iso`): **59/59 Suites | 323 Passed | 0 Failed (100.0%)** (`15661ms`)
  - Flutter Mobile (`flutter test --concurrency=1`): **+63/63 Test Cases PASS (100.0%)**
  - Dual-DB Migrations (`027`, `028`, `029`): Đã áp dụng đồng bộ thành công trên cả **PostgreSQL local (`plantbook-postgres-laptop`)** và **Supabase Cloud**

---

## 1. Kiến trúc Cốt lõi & Ràng buộc Chiến lược Đã Đạt

1. **Dual-DB Idempotent (Local/NAS PostgreSQL 16 ↔ Supabase Cloud):**
   - Toàn bộ bảng mới dùng **Natural Key / UUID** + `ON CONFLICT ... DO UPDATE` / `DO NOTHING` và SQL thuần PostgreSQL (`027`, `028`, `029`), không phụ thuộc thứ tự `SERIAL`.
   - Worker `vnuid.outbox.worker.js` khóa theo cờ `VNUID_SYNC_WORKER_ENABLED=true` (chỉ bật ở 1 đầu duy nhất khi chạy thật), chống gửi trùng bằng `event_id` SHA-256.
2. **Dynamic Public Origin 5 Tầng (Không hardcode domain):**
   - Trong CSDL chỉ lưu `gs1_path` (VD: `/01/08939999000291/21/P001-228` hoặc `/01/08939999000291/10/LOT202612A`).
   - `gs1.origin.js` tự động nhận `GS1_PUBLIC_ORIGIN` → `PUBLIC_BASE_URL`/`BASE_URL` → `RENDER_EXTERNAL_URL` (chạy đúng cho cả `dev.plant-book.onrender.com` lẫn `plant-book.onrender.com`) → `x-forwarded-host`/`host` (có Host-Header guard) → `localhost`.
   - Khi chuyển sang NAS chỉ cần cấu hình `GS1_REDIRECT_ORIGIN` để bật `301` redirect mà không phải sửa QR/NFC đã in.

---

## 2. Danh mục Code Đã Triển khai Theo Giai đoạn

### Giai đoạn 1 — Định danh GS1 / RFID ISO 11784 & Backfill Dữ liệu Thật
| Nhóm | File | Số dòng | Vai trò |
| --- | --- | :---: | --- |
| DB Migration | `backend/db/migrations/027_gs1_vnuid_identities.sql` | 50 | Tạo `gs1_identities`, `rfid_epc_mapping` + index B-Tree |
| Definitions | `backend/modules/gs1/gs1.constants.js` | 47 | AI (`01,10,17,21`), `CBV_BIZ_STEPS`, regex GS1 & ISO 11784 |
| Config/Origin | `backend/modules/gs1/gs1.origin.js` | 62 | Resolve Public Origin 5 tầng + Host-Header Guard |
| Pure Logic | `backend/modules/gs1/gs1.checkdigit.js` | 58 | Thuật toán Mod-10 (GTIN-8/12/13/14, GLN-13, SSCC-18) |
| Pure Logic | `backend/modules/gs1/gs1.digitalLink.js` | 130 | Build/parse GS1 Digital Link path-only & ghép origin động |
| Repository | `backend/modules/gs1/gs1.repository.js` | 197 | CRUD & upsert idempotent + DTO chuẩn đa nền tảng |
| API Routes | `backend/modules/gs1/gs1.routes.js` | 214 | API `/api/gs1/identities`, `/resolve`, `/rfid-map` |
| Data Backfill | `backend/modules/gs1/gs1.backfill.js` | 147 | Nạp **215 bản ghi thật** (14 farms, 155 plants, 46 animals) |
| Mobile Offline | `mobile_app/lib/features/gs1/gs1_models.dart` | 53 | Models bất biến `Gs1DigitalLink`, `Gs1RfidTag`, `Gs1ScanResult` |
| Mobile Offline | `mobile_app/lib/features/gs1/gs1_uri_parser.dart` | 125 | Parser GS1 URI & RFID 15 số (`704...`) 100% offline |
| Mobile State | `mobile_app/lib/features/gs1/gs1_sync_state.dart` | 60 | State badge 4 mức (`offlineCached`, `localSigned`, `queuedVnuid`, `anchoredNdachain`) |

### Giai đoạn 2 — GS1 Digital Link SSR Resolver, Backend SEO & UX 3 Tầng (`VI / EN / ZH`)
| Nhóm | File | Số dòng | Vai trò |
| --- | --- | :---: | --- |
| I18N | `backend/modules/gs1/gs1.i18n.js` | 122 | Từ điển 3 ngôn ngữ (`vi`, `en`, `zh`) + `resolveLang` + dịch sự kiện |
| SEO & DLP | `backend/modules/gs1/gs1.seo.schema.js` | 91 | `escapeHtml`, Weak `ETag`, Schema.org JSON-LD (`Product`/`Place`), lọc sạch tài chính/PII |
| Styles | `backend/modules/gs1/gs1.seo.styles.js` | 36 | CSS Bright Light Enterprise (`max-width:680px`, `aspect-ratio:16/9`, `min-height:44px`, `prefers-reduced-motion`) |
| SSR HTML | `backend/modules/gs1/gs1.seo.renderer.js` | 167 | HTML 3 tầng Progressive Disclosure (`0` emoji, SVG `aria-hidden`, timeline 5 sự kiện + `<details>`) |
| Route Resolver | `backend/modules/gs1/gs1.resolver.routes.js` | 190 | `/01/*`, `/414/:gln`, `/robots.txt`, `/sitemap-gs1.xml`, `301`/`304`/`404`/`410`, `LruCache` + `singleflight` |

### Giai đoạn 3 — LGTIN `harvest_lots`, EPCIS 2.0 (DLP), Outbox Worker & Admin Web/Mobile
| Nhóm | File | Số dòng | Vai trò |
| --- | --- | :---: | --- |
| DB Migration | `backend/db/migrations/028_gs1_harvest_lots_epcis_outbox.sql` | 50 | Tạo `harvest_lots` (`uq_harvest_lots_farm_code`, `lgtin_path`) & `vnuid_sync_outbox` (`event_id` UNIQUE) |
| Pure Logic | `backend/modules/gs1/epcis.serializer.js` | 170 | JSON-LD **EPCIS 2.0** (`4W + CBV +07:00`) + `scrubSensitiveFields` DLP |
| Repository | `backend/modules/gs1/vnuid.outbox.repository.js` | 157 | Transaction lot+outbox, `FOR UPDATE SKIP LOCKED`, backoff retry, phân trang **5 dòng/trang** |
| Worker | `backend/modules/gs1/vnuid.outbox.worker.js` | 105 | Xử lý outbox theo cờ `VNUID_SYNC_WORKER_ENABLED`, `dry_run` sinh `0x...` hoặc gateway live |
| Admin API | `backend/modules/gs1/gs1.admin.routes.js` | 155 | `/api/admin/gs1/lots`, `/outbox` (5/trang), `/outbox/:id/retry`, `/outbox/process`, `/epcis/preview` |
| Web Admin UI | `frontend/admin/src/views/gs1-console.html` | 110 | 4 KPI cards, form Mod-10 + nút *Tự tính số kiểm tra*, bảng Outbox 5 dòng/trang |
| Web Admin JS | `frontend/admin/js/gs1-console.js` | 178 | Validate Mod-10 inline, load `/admin/gs1/outbox`, đồng bộ deep-link `?p=&q=`, link `[VietGAP]` / `[GPS]` |
| Mobile UI | `mobile_app/lib/features/gs1/gs1_verification_badge.dart` | 178 | Badge vector 4 trạng thái + thẻ bằng chứng kỹ thuật có nút Copy `48dp` |
| Mobile UI | `mobile_app/lib/features/gs1/gs1_outbox_card.dart` | 66 | Card bản ghi Outbox kèm nút *Thử gửi lại* (`48dp`, loading guard) |
| Mobile Service | `mobile_app/lib/features/gs1/gs1_admin_service.dart` | 53 | Gọi API `/admin/gs1/outbox`, `/lots`, `/retry` (parse `BIGSERIAL id` an toàn) |
| Mobile Page | `mobile_app/lib/features/gs1/admin_gs1_config_page.dart` | 170 | Màn hình Admin GS1 Config (2x2 KPIs, Mod-10 inline, tìm không dấu, 5/trang) gắn vào `admin_drawer.dart` |

### Nâng cấp `linkType`, `/nfc/:uid` Redirect & Web App Routers (`/user` + `/admin`)
| Nhóm | File | Số dòng | Vai trò |
| --- | --- | :---: | --- |
| GS1 LinkType | `backend/modules/gs1/gs1.linktype.js` | 114 | Hỗ trợ `?linkType=gs1:certificationInfo` (VietGAP/audit) & `?linkType=gs1:locationInfo` (GLN/PUC/GPS) cho HTML & JSON |
| NFC Redirect | `backend/server.js` (`/nfc/:uid`) | — | JOIN `gs1_identities` ưu tiên `302` redirect sang `/01/:gtin/21/:serial` (giữ `lang` & `linkType`) |
| User Router | `frontend/user/js/router.js` | 140 | Router chuẩn RFC 3986 (`/user/<page>?tab=&modal=&id=&p=`), 2 chiều `pushState`/`popstate`, khôi phục F5/Back/Forward |
| User Fixes | `frontend/user/js/core/router.js`, `frontend/user/js/modules/plants.js` | — | Ủy quyền lịch sử về `UserRouter` & tắt ghi đè `#/u/...` hash để Back/Forward không nhảy cóc |
| Admin DeepLink | `frontend/admin/js/app.js`, `frontend/admin/js/plants.js` | — | Chuẩn hóa URL `/admin/<route>?tab=&modal=&id=&p=&q=` (giữ tương thích `/adm-*`) + nút `GS1` trên từng cây |

### Giai đoạn 4 — Đặc tả Dữ liệu IoT Thương mại hóa 2027+
| Nhóm | File | Số dòng | Vai trò |
| --- | --- | :---: | --- |
| DB Migration | `backend/db/migrations/029_iot_telemetry_qc_grid_commercial_2027.sql` | 35 | Thêm `qc_flag` (`1,2,3,9`), `region_grid_id`, `commercial_consent`, partial index & View K-Anonymity `v_iot_regional_commercial_2027` (`>= 3` farms) |
| Pure Logic | `backend/modules/gs1/iot.commercial.qc.js` | 62 | `evaluateTelemetryQcFlag`, `quantizeToRegionGrid` (`~5.5km` `VN-G5KM-...`), `buildAnonymizedTelemetryRecord` |
| Tài liệu Spec | `docs/IOT_COMMERCIAL_DATA_SPEC_2027.md` | 38 | Đặc tả WMO QC flags, lưới K-Anonymity & cơ chế Opt-in consent |

---

## 3. Kết quả Kiểm định QC/QA & Kiểm chứng Thực tế trên Trình duyệt

### 3.1 Bộ Test Tự động ISO/IEC 29119 & Flutter Test (Chạy sau bản vá cuối)
- **Backend ISO (`npm run test:iso`)** — chi tiết tại `backend/tests/reports/ISO_29119_QC_QA_REPORT.md`: **59/59 Suites | 323 Passed | 0 Failed (100.0%)** (`15661ms`), gồm 6 suite GS1 mới:
  - `Suite 54`: `gs1_checkdigit_and_origin` (`4/4 PASS`)
  - `Suite 55`: `gs1_dualdb_rfid_api` (`4/4 PASS`)
  - `Suite 56`: `gs1_seo_ssr_resolver` (`4/4 PASS`)
  - `Suite 57`: `gs1_epcis_outbox_worker` (`3/3 PASS`)
  - `Suite 58`: `gs1_linktype_nfc_and_web_routers` (`3/3 PASS`)
  - `Suite 59`: `iot_commercial_qc_grid_2027` (`3/3 PASS`)
- **Flutter Mobile (`flutter test --concurrency=1`)**: **+63/63 PASS (100.0%)** (bao gồm `gs1_uri_parser_test.dart` và `gs1_badge_widget_test.dart` kiểm tra `390×844` & `375×667` đạt `0` overflow và nút `>= 48dp`).

### 3.2 Các Lỗi Thực tế Đã Phát hiện & Vá Kịp thời Khi Chạy Live / Trình duyệt
1. **Sai tên cột PostgreSQL thật trên SSR Resolver:** Đổi sang `farms.vietgap_cert_number` & `plants.cover_image` (alias tương thích ngược).
2. **`/robots.txt` bị file tĩnh `frontend/robots.txt` che khuất:** Đưa `gs1.resolver.routes` lên trước `express.static` trong `server.js` để trả `Sitemap` theo domain động.
3. **Nút *Tự tính số kiểm tra* bị đè trên Web Admin (`1123px`):** Thêm `min-width: 0` & `flex-wrap: wrap` trong `gs1-console.html`.
4. **Flutter Mobile hiện KPI `0` do PostgreSQL trả `BIGSERIAL id` dạng chuỗi:** Sửa sang `int.tryParse` trong `gs1_admin_service.dart` và hiện lỗi tường minh nếu fail.
5. **Nút Back/Forward trên `/user` bị nhảy cóc và chèn `#/u/...`:** Ủy quyền lịch sử về `UserRouter` và tắt ghi `window.location.hash` khi `UserRouter` hoạt động trong `plants.js`, kiểm chứng lại Pass 100% (`Back x2`, `Forward x2`, `F5` trên `/user/settings` và `/admin/database?tab=nfc`, `0` lỗi Console).

---

## 4. Trạng thái Git & Checklist Kiểm tra Sau Deploy Render

### 4.1 Cảnh báo Trạng thái Git Hiện tại (**Cần Commit & Push trước khi gọi Render**)
- Nhánh hiện tại: `main` (`origin/main` đang ở commit `d983ae0 docs(brain): mark Real PostgreSQL 16 + Playwright Chromium E2E CI as GREEN (run 46373487320)`).
- **Toàn bộ code Giai đoạn 1 → 4 hiện đang nằm ở working tree local (chưa `git commit` và chưa `git push origin main`).** Vì vậy nếu gọi Render ngay lúc này, Render sẽ chỉ chạy code cũ `d983ae0` chưa có hệ thống GS1.
- Đã kiểm tra `git check-ignore -v backend/.env .env`: tệp chứa mật khẩu/secret đều đã nằm trong `.gitignore` (an toàn khi `git add`).

### 4.2 Cấu hình & URL Kiểm tra trên Render (`dev.plant-book.onrender.com` / `plant-book.onrender.com`)
- **Env vars khuyên dùng trên Render Dashboard:**
  - `VNUID_SYNC_WORKER_ENABLED=true` (nếu Render làm đầu ghi outbox chính; nếu bật ở NAS thì giữ `false` trên Render).
  - Các biến sẵn có theo `render.yaml`: `DATABASE_URL` (Supabase), `JWT_SECRET`, `NFC_HMAC_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`; `RENDER_EXTERNAL_URL` do Render tự cấp.
- **Checklist URL kiểm tra ngay sau khi Render deploy xong:**
  1. `GET /api/health` → `200 OK`
  2. `GET /01/08939999000291/21/P001-228` (thử `?lang=vi`, `?lang=en`, `?lang=zh`, `?format=json`) → SSR 3 tầng & Schema.org JSON-LD (`canonical` tự khớp URL Render)
  3. `GET /01/08939999000291/21/P001-228?linkType=gs1:certificationInfo` & `?linkType=gs1:locationInfo` → chứng nhận VietGAP & tọa độ GPS
  4. `GET /nfc/228` → `302` redirect tự động sang `/01/08939999000291/21/P001-228`
  5. `GET /robots.txt` & `GET /sitemap-gs1.xml` → trỏ đúng domain Render hiện hành
  6. `GET /admin/gs1-console` & `GET /user/myplants` → Deep-link + F5 + Back/Forward

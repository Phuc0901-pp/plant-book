# Kế hoạch Tổng thể Chuẩn hóa GS1 / VNUID / NDAChain / EPCIS 2.0 (`plant-book`)

**Phạm vi:** Chuẩn hóa định danh (Identify), thu thập QR/NFC/RFID (Capture), chia sẻ sự kiện truy xuất EPCIS 2.0 & Neo NDAChain (Share), tối ưu Backend SEO, bảo toàn hiệu năng Dual-DB (**NAS PostgreSQL ↔ Supabase**) và linh hoạt Public URL (**Render động → NAS**).  
**Nguyên tắc code:** `/ponytail` — tách module gọn, **≤ 180 dòng/file**, tách biệt *Definitions / State / Pure Logic / Repository / UI-Route*, tái sử dụng tối đa hạ tầng sẵn có.

---

## 1. Hai ràng buộc kiến trúc bắt buộc

### 1.1 Song song NAS PostgreSQL ↔ Supabase (Dual-DB Idempotent)
- **Natural Key / UUID là khóa đồng bộ:** Mọi bảng mới (`gs1_identities`, `rfid_epc_mapping`, `harvest_lots`, `vnuid_sync_outbox`) dùng khóa nghiệp vụ duy nhất + `updated_at` cho upsert 2 chiều (`ON CONFLICT ... DO UPDATE`), không phụ thuộc `SERIAL` để tránh lệch `*_id_seq`.
- **SQL thuần PostgreSQL 100%:** Đặt trong `backend/db/migrations/` và chạy thống nhất qua `backend/db/migrate.js` + `init.js` trên cả NAS lẫn Supabase.
- **Single-Writer Outbox Worker:** `vnuid_sync_outbox` dùng `event_id` (deterministic SHA-256) chống gửi trùng. Cờ env `VNUID_SYNC_WORKER_ENABLED=true` **chỉ bật ở 1 đầu duy nhất** (Render hoặc NAS); đầu còn lại chỉ đồng bộ `tx_hash`.

### 1.2 Dynamic Public Origin (Không hardcode domain)
- Trong database **chỉ lưu `gs1_path`** (VD: `/01/08938501234567/10/LOT202612A/21/TREE0089`), tuyệt đối không lưu cứng domain.
- Helper duy nhất `backend/modules/gs1/gs1.origin.js` resolve origin động theo **5 tầng ưu tiên**:
  1. `GS1_PUBLIC_ORIGIN` (ép domain cố định khi chuyển sang NAS hoặc custom domain `id.tbsg.vn`).
  2. `PUBLIC_BASE_URL` / `BASE_URL` (cấu hình thủ công).
  3. `RENDER_EXTERNAL_URL` (Render tự bơm đúng URL cho `plant-book`, `dev.plant-book`, hay preview branch).
  4. Origin từ HTTP request (`x-forwarded-proto` + `x-forwarded-host`/`host`, lọc regex hostname chống Host-Header Injection theo ISO 27001).
  5. Fallback local (`http://localhost:<PORT>`).
- Mobile App parse **theo path** (`/01/.../10/.../21/...`), hoạt động độc lập domain ở chế độ offline. Khi chuyển NAS, bật `301/302 Redirect` `/01/*` từ Render sang NAS.

---

## 2. Cấu trúc file tách nhỏ theo chuẩn quốc tế (≤ 180 dòng/file)

### 2.1 Backend (`plant-book/backend/modules/gs1/`)
| Nhóm | File | Trách nhiệm duy nhất |
| --- | --- | --- |
| **Definitions** | `gs1.constants.js` | AI codes (`01, 10, 21, 17`), CBV `bizStep`, trạng thái outbox, regex GS1 & ISO 11784/11785. |
| **Config/Origin** | `gs1.origin.js` | Resolve Public Origin động 5 tầng + Host-Header Injection guard. |
| **Pure Logic** | `gs1.checkdigit.js` | Mod-10 check digit (GTIN-8/12/13/14, GLN-13, SSCC-18) tính & validate. |
| **Pure Logic** | `gs1.digitalLink.js` | Build & parse GS1 Digital Link path-only và ghép origin động. |
| **Pure Logic** | `epcis.serializer.js` | Chuyển `plant_logs` / `harvest_lots` / `livestock` -> JSON-LD EPCIS 2.0 (4W + CBV), tích hợp `dlpGuard.service.js` chặn dữ liệu tài chính/PII nhạy cảm. |
| **Repository** | `gs1.repository.js` | CRUD & idempotent upsert cho 4 bảng GS1/VNUID. |
| **Feature — SEO** | `gs1.seo.renderer.js` | Render SSR HTML truy xuất 3 tầng + **Schema.org JSON-LD** (`Product`, `gtin14`, `batchNumber`, `Organization`, `hasCertification`), `og:*`, `canonical`, song ngữ `VI/EN`. |
| **Feature — Route** | `gs1.resolver.routes.js` | `/01/:gtin/21/:serial`, `/01/:gtin/10/:lot/21/:serial`, `/robots.txt`, `/sitemap-gs1.xml`, HTTP `200/301/404/410`, `ETag`/`304`, `singleflight.js` + LRU cache. |
| **Feature — Route** | `gs1.admin.routes.js` | API cấu hình `GLN/GTIN/GCP`, quản lý lô thu hoạch, xem hàng đợi outbox (5 bản ghi/trang). |
| **Worker / State** | `vnuid.outbox.worker.js` | Worker gắn trên `queueService.js` (ký SHA-256 qua `hashChain.service.js`, backoff retry, `dry_run` / live adapter, lưu `tx_hash`). |
| **Migration** | `backend/db/migrations/20261207_gs1_vnuid_core.sql` | 4 bảng thuần PostgreSQL + index B-Tree tối ưu. |

### 2.2 Mobile App (`plant-book/mobile_app/lib/features/gs1/`)
| Nhóm | File | Trách nhiệm duy nhất |
| --- | --- | --- |
| **Definitions** | `gs1_models.dart` | Data class bất biến (`Gs1DigitalLink`, `Gs1Identity`, `EpcisSyncStatus`). |
| **Pure Logic** | `gs1_uri_parser.dart` | Parse GS1 Digital Link path & RFID 15 số (`704...`) 100% offline. |
| **State** | `gs1_sync_state.dart` | State hiển thị xác thực (`localSigned`, `queued`, `anchoredNdachain`, `offlineCached`). |
| **UI — Trace** | `gs1_verification_badge.dart` | Badge vector (icon + text, WCAG AA) & tấm thẻ bằng chứng kỹ thuật có nút Sao chép `48×48dp`. |
| **UI — Admin** | `admin_gs1_config_page.dart` | Màn cấu hình `GLN/GTIN/GCP` + kiểm tra Check Digit Mod-10 inline + Outbox **5 bản ghi/trang**. |

---

## 3. Tiêu chuẩn Giao diện Quốc tế (`/ui-ux-pro-max` + `/lucian-uxui`)

5 nâng cấp UX/UI bắt buộc cho cả Web Public SSR (`/01/:gtin/...`) và Mobile App:

1. **Progressive Disclosure 3 tầng trên Trang Public SSR (`/01/:gtin/...`):**
   - Khung đọc tối đa `680px` trên desktop, mobile-first `375px`, ảnh đặt `aspect-ratio` cố định (`CLS < 0.1`):
   - *Tầng 1 — Tin cậy trong 3 giây đầu:* Ảnh sản phẩm/vườn, tên sản phẩm + chứng nhận VietGAP, huy hiệu xác thực **SVG/vector thuần (cấm emoji)**, tên nông trại & vùng trồng.
   - *Tầng 2 — Hành trình 4W Timeline dọc:* Ngôn ngữ dễ hiểu cho người mua/hải quan (Gieo trồng → Chăm sóc & an toàn PHI → Kiểm toán quả → Thu hoạch lô), mặc định **5 sự kiện gần nhất + nút Xem chi tiết**.
   - *Tầng 3 — Bằng chứng kỹ thuật (Accordion thu gọn mặc định):* `GTIN / LGTIN / Serial`, `GS1 Digital Link`, `SHA-256`, `tx_hash` NDAChain kèm nút **Sao chép** (`>= 44×44px`) có toast xác nhận + link JSON-LD EPCIS 2.0.
2. **WCAG 2.2 AA, Touch Target & Reduced Motion:**
   - Semantic HTML (`<header>`, `<main>`, `<section>`), `aria-hidden="true"` cho icon trang trí cạnh chữ, không biểu thị trạng thái chỉ bằng màu (luôn **icon + label**).
   - Chữ chính/phụ đạt độ tương phản `>= 4.5:1`; vùng chạm tối thiểu `44×44pt` (Web/iOS) / `48×48dp` (Android), khoảng cách nút `>= 8px`.
   - Hỗ trợ `@media (prefers-reduced-motion: reduce)` trên Web SSR và `MediaQuery.disableAnimationsOf(context)` trên Flutter.
3. **Song ngữ xuất khẩu `VI / EN` trên Public SSR:**
   - Tự nhận theo `Accept-Language` và có nút chuyển **`VI | EN`** đạt chuẩn kích thước chạm ngay đầu trang truy xuất.
4. **Offline-first UX ngoài vườn (Mobile Capture):**
   - Phân biệt rõ bằng pill thông tin trung tính/xanh: *"Đang xem từ bộ nhớ đệm ngoại tuyến · Đã nhận diện GS1"* (không hiện banner lỗi đỏ). Thẻ NFC/QR hợp lệ nhưng chưa gắn cây hiện CTA 1 chạm *"Gắn thẻ cho cây"*.
5. **Admin GS1 Config & Outbox Console:**
   - Form `GLN / GTIN / GCP` đặt **nhãn cố định phía trên ô nhập** (không dùng placeholder thay label), báo lỗi **inline ngay dưới ô** khi sai Check Digit Mod-10 kèm nút *"Tự tính số kiểm tra"*.
   - Màn Outbox dùng 4 `LucianMetricCard`, bảng **5 bản ghi/trang** + `SmartSearchFilterBar` (tìm không dấu) + nút `Thử gửi lại` có loading guard chống bấm đúp.
   - Tái sử dụng 7 component Lucian đã kiểm chứng trong `admin_ui_kit.dart` (`#098`, `#039`, `#243`, `#044`, `#440`, `#090`, `#436`); các component mới (Timeline & Copy Hash) sẽ tra ID thật từ catalog Lucian trước khi port.

---

## 4. Cơ cấu Đội ngũ & Quản trị Chốt cổng (Team Topology & Stage-Gate)

### 4.1 Bố cục 4 Khối chuyên môn & Product/Quality Governance
| Khối | Vai trò & Trách nhiệm cốt lõi | Quyền giám sát & Chốt nghiệm thu |
| --- | --- | --- |
| **BA & PO** | - **BA:** Chuẩn hóa từ điển dữ liệu (*Data Dictionary*), đặc tả chi tiết từng trường (`gln`, `gtin`, `lot_code`, `serial`, `epcis`, `tx_hash`), kiểu dữ liệu, độ dài, rule bắt buộc/tùy chọn, luồng nghiệp vụ VietGAP/Chăn nuôi.<br>- **PO:** Chốt thứ tự ưu tiên theo giá trị xuất khẩu & vận hành thực tế, nghiệm thu đầu ra từng pha theo tiêu chí nghiệp vụ. | Khóa đặc tả **Field Contract (SSOT)** trước khi các đội DB / Backend / Frontend code. |
| **Database Team** | - **Database Architect:** Thiết kế lược đồ 4 bảng GS1/VNUID, Natural Key/UUID đồng bộ NAS ↔ Supabase, chiến lược Partition & Index.<br>- **Database Logic:** Viết migration SQL thuần PostgreSQL, constraint toàn vẹn, trigger/hàm upsert idempotent (`ON CONFLICT`), kiểm tra chuyển đổi dữ liệu.<br>- **Data Database:** Dọn dẹp, đối soát dữ liệu mẫu/thực (136 NFC, 155 cây, 46 vật nuôi), kiểm tra parity giữa NAS PostgreSQL và Supabase. | **Database Lead:** Giám sát, rà soát và đánh giá **toàn bộ tính năng, logic, và kiến trúc dữ liệu** trên cả 2 DB trước khi mở tầng API. |
| **Backend Team** | - **Backend Web:** API Admin/Portal (`gs1.admin.routes.js`), **GS1 Resolver + SEO SSR** (`gs1.resolver.routes.js`, `gs1.seo.renderer.js`), `robots.txt`, `sitemap-gs1.xml`.<br>- **Backend Mobile:** API tối ưu payload nhẹ cho app offline (`batch sync`, `gs1_path` lookup, EPCIS event ingestion từ thực địa, NFC/RFID mapping). | **Backend Lead:** Đánh giá sự **khớp nhau tuyệt đối về dữ liệu & API contract đa nền tảng** (cùng dùng chung `gs1.origin.js`, `gs1.checkdigit.js`, `gs1.digitalLink.js`, `epcis.serializer.js`, `gs1.repository.js` -> không lệch schema Web ↔ Mobile). |
| **Frontend UX/UI Team** | - **Frontend UX/UI Web:** Trang Public SSR truy xuất 3 tầng (`VI/EN`), Admin Web GS1 Config + Outbox console, JSON-LD preview.<br>- **Frontend UX/UI Mobile:** Offline GS1/RFID Scanner UX, `Gs1VerificationBadge`, màn Admin GS1 Config (Mod-10 inline + Outbox **5 bản ghi/trang** + tìm không dấu). | **Frontend Lead:** Giám sát và đánh giá sự **đồng bộ dữ liệu hiển thị & tương đồng thông tin** giữa Web và Mobile (cùng trạng thái, cùng ý nghĩa, cùng ngôn ngữ nghiệp vụ), **không gò bó sáng tạo & đột phá UX/UI** riêng của từng agent theo đặc thù Web vs Mobile. |
| **QC / QA Team** | - **QC (Unit / Integration / Regression):** Thực thi unit test chia nhỏ theo từng logic, biên lỗi, check digit, parse offline, DLP, SEO, idempotent.<br>- **QA (System / Perf / UX Audit):** Kiểm tra quy trình E2E, WCAG 2.2 AA, layout `375px / 390px / desktop`, đo benchmark p95 & LRU cache. | **QC/QA Lead:** Chia nhỏ bộ test theo từng bước; **chỉ cho phép chuyển sang bước/pha tiếp theo khi 100% test của bước hiện tại PASS và đạt ngưỡng hiệu suất**. |

---

## 5. Lộ trình 4 Giai đoạn & Phân công Chi tiết (Theo Stage-Gate)

> **Nguyên tắc chuyển bước:** Mỗi bước chỉ được đóng khi **Lead chuyên môn ký duyệt + QC/QA Lead xác nhận 100% Unit Test PASS + đạt ngưỡng hiệu suất**.

### Bước 0 — Chốt Contract (BA & PO + Leads)
- **BA & PO** ban hành bảng đặc tả trường dữ liệu SSOT (mapping nội bộ ↔ GS1/EPCIS/NDAChain).
- **Database Lead, Backend Lead, Frontend Lead, QC/QA Lead** ký duyệt contract trước khi lập trình.

### Giai đoạn 1 — Định danh & Dual-DB (`Identify` + `Capture` nền tảng)
- **DB (`Architect` + `Logic` + `Data`, `Database Lead` duyệt):** Migration `20261207_gs1_vnuid_core.sql` (`gs1_identities`, `rfid_epc_mapping`) thuần PostgreSQL, Natural Key upsert 2 chiều NAS ↔ Supabase, đối soát dữ liệu mẫu không lệch sequence.
- **Backend (`Web` + `Mobile`, `Backend Lead` duyệt):** `gs1.constants.js`, `gs1.origin.js` (5 tầng, tự nhận `RENDER_EXTERNAL_URL`), `gs1.checkdigit.js`, `gs1.digitalLink.js`, `gs1.repository.js`; API gán/tra cứu GS1 cho cả Web và Mobile dùng chung một DTO chuẩn.
- **Frontend (`UX/UI Web` + `UX/UI Mobile`, `Frontend Lead` duyệt):** Giao diện nhận diện GS1/RFID thống nhất thông tin hiển thị Web ↔ Mobile; Mobile có `gs1_models.dart`, `gs1_uri_parser.dart` đọc GS1 path 100% offline & trạng thái thẻ chưa gắn cây.
- **Gate GĐ 1 (QC/QA Lead):** Chạy tách 4 file test GĐ 1 + đo query index lookup (`< 5ms`) -> PASS 100% mới mở GĐ 2.

### Giai đoạn 2 — GS1 Digital Link Resolver & Backend SEO (`Capture` + `SEO`)
- **Backend Web (`Backend Lead` duyệt):** `gs1.seo.renderer.js` + `gs1.resolver.routes.js` (`200/301/404/410`, JSON vs HTML, `ETag/304`, `singleflight.js` + LRU `< 15ms` warm), `/robots.txt`, `/sitemap-gs1.xml`.
- **Frontend UX/UI Web (`Frontend Lead` duyệt):** Trang SSR 3 tầng Progressive Disclosure (`375px` mobile-first, max `680px`), JSON-LD Schema.org `Product/VietGAP`, song ngữ `VI/EN`, 100% icon vector, WCAG 2.2 AA (`CLS < 0.1`).
- **Gate GĐ 2 (QC/QA Lead):** Chạy suite SEO/SSR + kiểm tra tải đồng thời + kiểm tra hiển thị mobile/desktop `0` lỗi -> PASS 100% mới mở GĐ 3.

### Giai đoạn 3 — Lô thu hoạch (`LGTIN`), EPCIS 2.0 & Outbox NDAChain (`Share`)
- **DB (`Database Lead` duyệt):** Bảng `harvest_lots` & `vnuid_sync_outbox` (`event_id` UNIQUE + `updated_at` sync NAS ↔ Supabase).
- **Backend (`Web` + `Mobile`, `Backend Lead` duyệt):** `epcis.serializer.js` (4W + CBV + DLP Guard), ghi outbox trong cùng transaction DB với `plant_logs`/`harvest_lots` (**0ms trễ mạng khi nông dân thao tác**), `vnuid.outbox.worker.js` (cờ `VNUID_SYNC_WORKER_ENABLED` chỉ bật 1 đầu, `dry_run` + sẵn sàng adapter live), `gs1.admin.routes.js` (phân trang `5`/trang).
- **Frontend (`UX/UI Web` + `UX/UI Mobile`, `Frontend Lead` duyệt):** Form GS1 Mod-10 inline + Outbox **5 bản ghi/trang** + `Gs1VerificationBadge`; đối chiếu khớp 100% dữ liệu Web Admin ↔ Mobile App.
- **Gate GĐ 3 (QC/QA Lead):** Chạy suite EPCIS DLP + Outbox Idempotency + Benchmark transaction + Widget UX `390×844` -> PASS 100% mới mở GĐ 4.

### Giai đoạn 4 — Chuẩn bị Thương mại hóa Dữ liệu IoT (2027+)
- **Data Database & Architect (`Database Lead` duyệt):** Đặc tả QC flag & ẩn danh tọa độ trang trại sang lưới vùng trên `iot_telemetry_partitioned`; không code thừa sàn dữ liệu khi chưa mở cổng (`/ponytail`).

---

## 6. Ma trận Chia nhỏ Unit Test cho QC & QA (Stage-Gate Matrix)

**QC/QA Lead** phân tách kiểm thử thành từng hạt nhỏ (*granular unit tests*) cho từng **hàm – biên – API – hiệu suất – UI** để QC/QA kiểm tra độc lập trước khi cho qua bước kế tiếp:

| Giai đoạn | Phụ trách kiểm thử | File Test | Hạt kiểm thử chia nhỏ & Ngưỡng bắt buộc (Gate) |
| --- | --- | --- | --- |
| GĐ 1 | QC Logic + DB QA | `backend/tests/suites/gs1-checkdigit.test.js` | **Unit thuần:** Mod-10 cho GTIN-8/12/13/14, GLN-13, SSCC-18; sai độ dài/ký tự lạ/check digit -> reject 100%; tính gợi ý digit đúng 100%. |
| GĐ 1 | QC Logic + BE QA | `backend/tests/suites/gs1-digital-link.test.js` | **Unit Origin & URI:** 5 tầng `gs1.origin.js` (`dev.plant-book`, `plant-book`, NAS, Host Injection guard); build/parse `/01/10/21?17=`; đối chiếu output BE Web == BE Mobile. |
| GĐ 1 | QC DB + Data QA | `backend/tests/suites/gs1-rfid-dualdb.test.js` | **Dual-DB & ISO 11784:** Mã RFID 15 số (`704...`); upsert idempotent 2 lần không trùng/không lỗi; mô phỏng sync NAS ↔ Supabase không lệch sequence; query B-Tree `< 5ms`. |
| GĐ 1 | QC Mobile | `mobile_app/test/gs1_uri_parser_test.dart` | **Unit Offline:** Parse URI từ mọi domain Render/NAS; parse RFID 15 số; fallback URL cũ & input rỗng/hỏng không crash (`0` exception). |
| GĐ 2 | QC SEO + Perf QA | `backend/tests/suites/gs1-seo-resolver.test.js` | **SEO & Perf:** HTTP `200/301/404/410`; thẻ `<title>`, `canonical`, `og:*`, Schema.org JSON-LD; `VI/EN`; `robots.txt`; `ETag -> 304`; warm response `< 20ms`; `0` emoji. |
| GĐ 3 | QC Security + BE QA | `backend/tests/suites/epcis-serializer.test.js` | **Unit EPCIS & DLP:** Chuẩn JSON-LD 4W + CBV + ISO 8601 `+07:00`; kiểm tra 100% payload không rò `cost`, `revenue`, `unit_price`, `labor_cost`, `phone`, `email`. |
| GĐ 3 | QC Worker + Perf QA | `backend/tests/suites/vnuid-outbox-worker.test.js` | **Outbox & Perf:** Chống trùng `event_id`; exponential backoff; khóa an toàn `VNUID_SYNC_WORKER_ENABLED=false`; ghi `tx_hash`; transaction log + outbox cộng thêm `< 5ms`. |
| GĐ 3 | QC UI + UX QA | `mobile_app/test/gs1_badge_widget_test.dart` | **Widget & Parity:** Render 3 trạng thái badge, Mod-10 lỗi inline, Outbox 5/trang ở `390×844` & `375×667` (`0` overflow, đạt WCAG AA & `48dp` touch target). |

---

## 7. Cổng chất lượng tổng thể (Definition of Done)
- Mọi file mới **≤ 180 dòng**, tách đúng vai trò (*Definitions / Origin / Pure Logic / Repository / State / Route-UI*).
- Đủ chữ ký rà soát từ **4 Lead chuyên môn** (**Database Lead**, **Backend Lead**, **Frontend Lead**, **QC/QA Lead**) cùng **BA/PO** ở các cột mốc chuyển pha.
- `npm run test:iso` (53 suites hiện tại + toàn bộ suites GS1) đạt **100% PASS**.
- `flutter analyze --no-fatal-infos` báo **0 error**; `flutter test --concurrency=1` (56 tests hiện tại + tests GS1) đạt **100% PASS**.
- Benchmark `test-smart-performance-suite.js`: API ghi nhật ký p95 không suy giảm; GS1 Resolver warm cache `< 20ms`; truy vấn DB theo khóa GS1 `< 5ms`.

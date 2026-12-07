# 09 — Từ Điển Dữ Liệu & Quản Trị Dữ Liệu (Data Governance Dictionary)

Tài liệu chuẩn hóa theo **ISO/IEC 25012**, **ISO 8000**, **ISO/IEC 27001** và **Nghị định 13/2023/NĐ-CP** (bảo vệ dữ liệu cá nhân).

---

## 1. Phân loại Dữ liệu (Data Classification)

| Cấp độ | Định nghĩa | Yêu cầu bảo vệ bắt buộc |
|---|---|---|
| **PII / Restricted** | Dữ liệu định danh cá nhân & bí mật xác thực (`email`, `phone`, `password_hash`, `totp_secret`, `ip_address`, `token`) | Mã hóa AES-256-GCM / bcrypt(12); tra cứu bằng `email_bidx`/`phone_bidx` HMAC-SHA256; ẩn trong log & API công khai (`anti-exfiltration`, `dlpGuard`). |
| **Confidential** | Chi phí, giá vốn vật tư, công thức pha chế, khóa API IoT (`unit_price`, `total_cost`, `formula_secret`, `auth_config_enc`) | Chỉ Owner/Manager có `allow_view_finance=true`; lọc bỏ khỏi trang công khai & tài khoản `care_worker`/`auditor_readonly`. |
| **Internal** | Nhật ký canh tác, tọa độ thửa/cây, thẻ NFC, telemetry IoT (`plants`, `plant_logs`, `iot_readings`) | Cách ly tenant theo `farm_id`; bảo vệ toàn vẹn bằng Hash-Chain SHA-256 & Advisory Lock. |
| **Public** | Hồ sơ truy xuất nguồn gốc đã bật `is_public = true` (`plant.html`, `report.html`, `map.html`) | Đã scrub toàn bộ PII và tài chính; chỉ chứa thông tin nông học, PUC, chuẩn VietGAP/ISO 22005. |

---

## 2. Data Dictionary Các Bảng Cốt Lõi

| Bảng | Khóa chính & Định danh | Trường trọng yếu & Ràng buộc | Phân loại | Chủ sở hữu (Data Owner) |
|---|---|---|---|---|
| `users` | `id`, `iso_public_id` | `email`, `phone`, `email_bidx`, `phone_bidx`, `password_hash`, `role`, `sub_role`, `token_version` | **PII / Restricted** | System Security Admin |
| `farms` | `id`, `global_did` (`did:agtech:vn:farm:<id>`) | `user_id`, `puc_code`, `latitude/longitude` (WGS84 `CHECK`), `boundary_geojson`, `is_deleted` | **Internal** | Farm Owner |
| `plants` | `id`, `global_did` (`did:agtech:vn:plant:<farm>:<id>`) | `farm_id`, `tree_code`, `nfc_uid`, `latitude/longitude` (WGS84), `is_public` | **Internal / Public** | Farm Owner |
| `plant_logs` | `id`, `batch_code`, `record_hash` | `plant_id`, `log_type`, `log_date`, `prev_log_hash`, `record_hash`, `is_locked`, `is_deleted` | **Internal (Immutable)** | Farm Manager / Auditor |
| `supplies` & `supply_usages` | `id` | `farm_id`, `currency_code` (ISO 4217 `CHECK`), `unit_price >= 0`, `stock_quantity >= 0`, `expiry_date` | **Confidential** | Farm Owner / Accountant |
| `farm_iot_modules` & `iot_readings` | `id` | `farm_id`, `auth_config_enc` (AES-256-GCM + AAD), `metric_key`, `value`, `recorded_at` | **Confidential / Internal** | IoT Engineer / Farm Owner |
| `audit_logs` & `data_audit_logs` | `id` | `actor_user_id`, `action`, `entity_type`, `entity_id`, `created_at` (append-only trigger chặn `UPDATE/DELETE`) | **Restricted (Audit)** | Compliance Officer |
| `user_notifications` | `id` | `user_id`, `farm_id`, `event_code`, `severity`, `sound_profile`, `is_read`, `is_archived` | **Internal / PII** | Notification Hub Service |

---

## 3. Chính Sách Lưu Trữ & Hủy Bỏ (Retention & Archival Policy)

| Nhóm dữ liệu | Thời gian lưu nóng (Hot DB) | Lưu trữ nguội / Offsite (3-2-1) | Xóa / Ẩn danh hóa (NĐ 13/2023) |
|---|---|---|---|
| `audit_logs`, `data_audit_logs`, `plant_logs` (locked) | **≥ 5 năm** (hoặc trọn vòng đời cây trồng) | Backup mã hóa AES-256-GCM `.enc` + `.sha256` đồng bộ offsite | Không xóa vật lý log đã khóa chuỗi băm; chỉ soft-delete khi được Owner phê duyệt. |
| `iot_readings` | **90 ngày** (tổng hợp ngày/tuần giữ dài hạn) | Archive dump theo tháng | Dọn dữ liệu chi tiết > 90 ngày sau khi đã gộp báo cáo. |
| `user_notifications` | **90 ngày** (với bản ghi đã đọc/archive) | Không cần giữ dài hạn sau archival | Tự động purge thông báo đã đọc > 90 ngày; giữ cảnh báo `danger` 1 năm. |
| `password_reset_requests` | **24 giờ** hiệu lực token | Audit 180 ngày | Tự động từ chối token quá `24 hours`. |
| PII người dùng khi yêu cầu xóa tài khoản | Xử lý trong **72 giờ** | Vô hiệu hóa token ngay (`token_version + 1`) | Xóa/ẩn danh `full_name`, `phone`, `email` cá nhân; giữ mã giả danh trong lịch sử nông vụ VietGAP. |

---

## 4. Data Lineage & Quy Ước Master Data (`ISO 8000`)

1. **Chuỗi dòng chảy dữ liệu (Data Lineage)**:
   - `Nguồn thu thập`: App Nông hộ PWA (Offline IndexedDB) / Mobile Flutter / NFC NTAG213 / Trạm IoT (`iotPullService` qua `iotSsrfGuard`).
   - `Tầng kiểm soát`: Express Validator (`requestValidator.js`) → Chuẩn hóa tọa độ WGS84 (`geoIsoValidator.js`) → Khử dữ liệu tài chính nếu public.
   - `Tầng lưu trữ`: PostgreSQL 16 (`CHECK` WGS84/ISO-4217/DID + `plant_logs` SHA-256 Hash-Chain + Advisory Lock).
   - `Tầng đầu ra`: BI Analytics, Báo cáo truy xuất `ISO 22005 / VietGAP`, Cảnh báo In-App WebSocket & Gmail SMTP (`emailService.js`).
2. **Quy ước chuẩn hóa `global_did` (Thống nhất DB Trigger & API)**:
   - Trang trại: `did:agtech:vn:farm:<farm_id>` (dùng dấu `:`, không dùng `farm-<id>`).
   - Cây trồng: `did:agtech:vn:plant:<farm_id>:<plant_id>`.

# 11 — Khung Quản Trị Doanh Nghiệp (ISO 22301 · ISO/IEC 27031 · ISO/IEC 20000-1 · SRE/SLO)

Tài liệu vận hành & quản trị cấp doanh nghiệp (Phase 3) cho hệ thống **Plant-Book** triển khai trên NAS Synology và Mobile Flutter.

---

## 1. Liên tục Kinh doanh — ISO 22301 (BCMS)

| Quy trình trọng yếu | Tác động nếu gián đoạn (BIA) | Cơ chế duy trì khi sự cố (Fallback) |
|---|---|---|
| **Ghi nhật ký canh tác thực địa** | Gián đoạn tuân thủ VietGAP/PHI | PWA Offline IndexedDB (`offline-db.js` + `offline-sync.js`) & Flutter Hive tự lưu cục bộ, tự đồng bộ khi có mạng lại. |
| **Quét thẻ NFC & Định vị GPS** | Không xác thực được cây tại vườn | App lưu cache danh sách cây/thẻ; xác thực chữ ký NTAG213 cục bộ trên Mobile trước khi đẩy server. |
| **Cảnh báo An ninh & Nông vụ** | Chậm xử lý sâu bệnh / vi phạm geofence | Kênh kép **In-App WebSocket** + **Gmail SMTP** (`emailService.js`); tự fallback sang lưu hộp thư In-App nếu SMTP gián đoạn. |
| **Truy xuất nguồn gốc Public QR** | Khách hàng/đối tác không xem được hồ sơ | Nginx cache + bản sao offsite; khôi phục toàn hệ thống trong RTO mục tiêu. |

---

## 2. Khôi phục Thảm họa — ISO/IEC 27031 (DR Runbook & Diễn tập)

### Mục tiêu Phục hồi
- **RTO (Recovery Time Objective):** **≤ 2 giờ** (dựng lại Docker Compose + khôi phục DB & thư mục `nas_storage/uploads`).
- **RPO (Recovery Point Objective):** **≤ 24 giờ** với lịch backup ngày (`backup-nas.ps1`); rút xuống **≤ 15 phút** khi bật WAL archiving liên tục trên PostgreSQL 16.
- **Quy tắc 3-2-1:** Tối thiểu 3 bản sao (`PostgreSQL data`, `./nas_storage/backups/*.enc`, và `-OffsiteDir` ngoài NAS chính), gồm 2 loại lưu trữ và 1 bản offsite.

### Quy trình Khôi phục (DR Runbook — Step-by-Step)
1. **Xác minh toàn vẹn file backup (.sha256):**
   ```powershell
   Get-FileHash .\nas_storage\backups\plant_book_YYYYMMDD_HHMMSS.dump.enc -Algorithm SHA256
   Get-Content .\nas_storage\backups\plant_book_YYYYMMDD_HHMMSS.dump.enc.sha256
   ```
2. **Giải mã streaming AES-256-GCM:**
   ```powershell
   $env:BACKUP_ENCRYPTION_KEY = "<khóa_>=32_ký_tự>"
   node .\backend\scripts\backup-crypto.js decrypt .\nas_storage\backups\plant_book_YYYYMMDD.dump.enc .\tmp\restore.dump
   ```
3. **Khôi phục DB & Media:**
   ```powershell
   docker cp .\tmp\restore.dump tanbao-postgres-nas:/tmp/restore.dump
   docker exec tanbao-postgres-nas pg_restore -U plantbook -d plant_book --clean --if-exists --no-owner --no-acl /tmp/restore.dump
   Remove-Item .\tmp\restore.dump -Force
   docker exec tanbao-postgres-nas rm -f /tmp/restore.dump
   # Giải nén media nếu cần: Expand-Archive .\nas_storage\backups\media_YYYYMMDD.zip .\nas_storage\uploads -Force
   ```

### Lịch Diễn tập Định kỳ (Disaster Recovery Testing)
- **Tần suất:** Hàng tháng (kiểm tra tự động bằng cờ `-VerifyRestore`) và diễn tập phục hồi toàn phần mỗi quý.
- **Lệnh thực thi chuẩn:**
  ```powershell
  .\scripts\backup-nas.ps1 -VerifyRestore -IncludeMedia -OffsiteDir "\\OFFSITE_NAS\PlantBookBackups"
  ```
- **Lưu hồ sơ:** Ghi nhận ngày thực hiện, thời gian hoàn tất thực tế (so sánh với RTO 2h), SHA-256 và kết quả kiểm tra ngẫu nhiên dữ liệu `plants`/`plant_logs`.

---

## 3. Quản trị Dịch vụ CNTT — ISO/IEC 20000-1 (ITSM)

### Phân loại & SLA Xử lý Sự cố (Incident Management)
| Mức độ | Định nghĩa | Thời gian phản hồi | Thời gian khắc phục mục tiêu |
|---|---|---|---|
| **SEV-1 (Critical)** | Hệ thống sập hoàn toàn, mất dữ liệu hoặc sự cố bảo mật P0 (`ADMIN_IP_FORBIDDEN`, rò rỉ dữ liệu) | ≤ 15 phút | ≤ 2 giờ |
| **SEV-2 (High)** | Chức năng cốt lõi hỏng trên diện rộng (không ghi được nhật ký, hỏng đồng bộ IoT/Gmail) | ≤ 30 phút | ≤ 4 giờ |
| **SEV-3 (Medium)** | Lỗi cục bộ 1 màn hình/báo cáo nhưng có phương án thay thế | ≤ 4 giờ | ≤ 1 ngày làm việc |
| **SEV-4 (Low)** | Lỗi giao diện nhỏ, cải tiến văn bản/UI | ≤ 1 ngày | Đưa vào Sprint kế tiếp |

### Quy trình Thay đổi (Change Management)
1. Mọi thay đổi bắt buộc qua `.github/workflows/ci-quality-gate.yml` (`npm run test:iso`, PG16 E2E, `npm run sbom`) và `flutter test`.
2. Trước khi `docker compose up -d --build` trên NAS: chụp snapshot/backup bằng `backup-nas.ps1 -IncludeMedia`.
3. Rollback ngay về image digest trước đó nếu `/healthz` trả `503` hoặc error rate vượt ngưỡng SLO.

---

## 4. SRE · SLI / SLO · Error Budget & Alerting

| Chỉ số (SLI) | Mục tiêu (SLO) | Error Budget / Tháng | Luật Cảnh báo (`monitoring/alert_rules.yml`) |
|---|---|---|---|
| **Availability** (`/healthz`, `/api/health`) | **99.5%** | ~3 giờ 36 phút downtime | `PlantBookBackendDown` (`up == 0` quá `1m`) |
| **Error Rate** (HTTP 5xx / tổng requests) | **< 1.0%** | 1% request lỗi | `PlantBookHighErrorRate` (`> 0.01` trong `5m`) |
| **Latency p95** | **≤ 400 ms** | — | `PlantBookHighLatencyP95` (`> 400ms` trong `5m`) |
| **Latency p99** | **≤ 800 ms** | — | Kiểm soát định kỳ qua `k6-summary-gate.js` |
| **Saturation** (Event Loop Lag) | **≤ 250 ms** | — | `PlantBookEventLoopLag` (`> 0.25s` trong `5m`) |

- **Chính sách đóng băng tính năng (Error Budget Policy):** Nếu tỷ lệ downtime hoặc lỗi 5xx tiêu thụ > **100%** Error Budget trong tháng, dừng triển khai tính năng mới và ưu tiên 100% nguồn lực cho ổn định & sửa lỗi.

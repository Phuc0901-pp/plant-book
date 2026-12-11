# ĐÁNH GIÁ TÁC ĐỘNG XỬ LÝ DỮ LIỆU CÁ NHÂN (DPIA) — NGHỊ ĐỊNH 13/2023/NĐ-CP

**Hệ thống:** Plant Book AgTech ERP & Nhật ký Điện tử Nông nghiệp  
**Đơn vị kiểm soát & xử lý dữ liệu:** Công ty TNHH Tân Bảo Sài Gòn AgTech  
**Phiên bản chính sách đồng thuận:** `2026-12-v1` | **Căn cứ pháp lý:** Điều 24 Nghị định 13/2023/NĐ-CP  

---

## 1. Phạm vi, Mục đích và Căn cứ Pháp lý
- **Mục đích xử lý:** Quản lý tài khoản nông hộ/nhân sự trang trại, nhật ký canh tác, định danh vị trí vườn/cây trồng (GS1/VNUID/NFC), giám sát cảm biến IoT và gửi cảnh báo thời tiết/ngưỡng nông học.
- **Sự đồng ý rõ ràng (Opt-in):** Người dùng phải xác nhận đồng ý trước khi tạo tài khoản (`POST /api/auth/register` với `consent_accepted: true`), hệ thống lưu dấu thời gian `consent_accepted_at`, `consent_version` và ghi nhật ký `LEGAL_CONSENT_ACCEPTED` (bất biến trong `audit_logs`).

## 2. Phân loại Dữ liệu Cá nhân Được Xử lý
| Nhóm dữ liệu | Trường dữ liệu cụ thể | Phân loại theo NĐ 13 | Biện pháp bảo vệ |
| :--- | :--- | :--- | :--- |
| Định danh cơ bản | `full_name`, `phone`, `email`, `address`, `avatar_url`, `gender`, `dob` | Dữ liệu cơ bản (Khoản 3 Điều 2) | Blind index HMAC (`email_bidx`, `phone_bidx`), RBAC theo `farm_id` |
| Xác thực & Phiên | `password_hash`, `token_version`, `totp_secret_enc`, `user_push_tokens` | Dữ liệu nhạy cảm / Bảo mật | `bcryptjs` cost 12, AES-256-GCM TOTP vault, JWT revoke ngay lập tức |
| Vị trí & Hoạt động | `farms(latitude, longitude)`, `plants(latitude, longitude)`, `user_activities` | Dữ liệu vị trí (Khoản 4 Điều 2) | Kiểm soát sở hữu `verifyFarmOwnership`, lọc DLP trên API công khai |

## 3. Quyền của Chủ thể Dữ liệu & Quy trình Xóa 30 Ngày
1. **Quyền truy cập & chỉnh sửa:** Chủ thể dữ liệu xem và cập nhật thông tin qua `/api/auth/me` hoặc ứng dụng Web/Flutter.
2. **Quyền rút lại sự đồng ý & Xóa tài khoản (Điều 16 NĐ 13):**
   - Người dùng chủ động gửi `POST /api/auth/delete-account` kèm mật khẩu hiện tại và từ khóa xác nhận `XOA` (tài khoản `admin` bị chặn tự xóa để đảm bảo trách nhiệm giải trình).
   - Hệ thống khóa đăng nhập ngay lập tức (`approved = false`), tăng `token_version` thu hồi mọi phiên JWT/WebSocket, xóa push tokens và ghi `ACCOUNT_DELETION_REQUESTED`.
3. **Ẩn danh hóa tự động sau 30 ngày (`piiAnonymizer.worker.js`):**
   - Worker chạy định kỳ với `pg_try_advisory_lock` đảm bảo đơn nhất trên nhiều replica.
   - Sau 30 ngày (`deletion_requested_at <= NOW() - 30 days`), PII được thay bằng `'Người dùng đã xóa'`, `'deleted_<id>@anonymized.local'`, `'DEL<id>'`, `address = NULL`, `avatar_url = NULL`.
   - Bản ghi `audit_logs` hiện có được giữ nguyên vẹn bất biến (tuân thủ trigger `prevent_audit_mutation()` và ISO 27001), chỉ nối thêm sự kiện `PII_ANONYMIZED_30D` không chứa PII.

## 4. Đánh giá Rủi ro & Biện pháp Giảm thiểu Kỹ thuật
| Rủi ro tiềm ẩn | Mức độ trước | Biện pháp kiểm soát hiện hữu | Mức độ còn lại |
| :--- | :---: | :--- | :---: |
| Truy cập chéo nông hộ (IDOR / WS Leak) | Cao | `verifyFarmOwnership`, `shouldDeliverBroadcast` cô lập theo `user_id`/`farm_id`, Redis Pub/Sub envelope filter | Thấp |
| Rò rỉ bản sao lưu PostgreSQL | Cao | `backup-pg-encrypted.sh` mã hóa AES-256-CBC PBKDF2 + kiểm toàn vẹn SHA-256 trước khi lưu ngoại vi | Thấp |
| Xâm nhập phiên Quản trị (CSRF / XSS) | Trung bình | Cookie `HttpOnly` + Double-Submit `X-CSRF-Token`, CSP nonces, khóa `token_version` | Thấp |

## 5. Lưu trữ, Sao lưu & Chuyển giao Dữ liệu
- Dữ liệu vận hành tại hạ tầng Việt Nam (NAS/VPS Docker Compose `docker-compose.production.vn.yml`, múi giờ `Asia/Ho_Chi_Minh`).
- Thời hạn lưu giữ nhật ký canh tác/truy xuất nguồn gốc phục vụ kiểm toán chuỗi cung ứng được tách khỏi danh tính cá nhân sau khi ẩn danh hóa 30 ngày.
- Liên hệ DPO / Đầu mối bảo vệ dữ liệu: `phphuc0539@gmail.com` / Quản trị viên hệ thống Tân Bảo Sài Gòn AgTech.

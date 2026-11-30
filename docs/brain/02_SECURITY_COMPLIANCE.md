# 🔐 PHÂN KHÚC 02: AN NINH MẠNG & TUÂN THỦ (ISO/IEC 27001 · RBAC · ZERO-TRUST)
> **Phạm vi:** `backend/middleware/` (`9` files), `totpMfaService.js`, `nfcSecurityService.js`, `rbacScopeService.js`, `auditLogger.js`, Mobile `crypto_security_service.dart` & `rbac_policy.dart`  
> **Trạng thái tổng quan:** 🟢 Production Hardened (Đã pass các bộ test ISO `20`, `25`, `29`, `32`)

---

## 1. Kiến Trúc Zero-Trust 5 Lớp (`backend/middleware/`)

1. **`securityHeaders.js`** — Thiết lập CSP (Content-Security-Policy), `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, HTTPS HSTS.
2. **`adminIpGuard.js`** — Kiểm soát IP/CIDR allowlist cho toàn bộ endpoint `/api/admin/*` khi kích hoạt chế độ bảo vệ nội bộ.
3. **`antiScraper.js` & `userRateLimiter.js`** — Giới hạn tần suất theo IP & User (`10 req/s`), chặn bot quét mã QR hàng loạt hoặc brute-force OTP/login.
4. **`auth.js`, `admin.js`, `checkTier.js`** —
   - Xác thực JWT + kiểm tra `token_version` trong DB (cơ chế **Session Kill-Switch** tức thời khi khóa tài khoản hoặc phát hiện DLP).
   - Phiên Admin tách riêng với TTL ngắn **30 phút** + cookie `HttpOnly; SameSite=Strict`.
   - Kiểm tra gói cước/hạn mức (`checkTier.js`) trước khi dùng tính năng PRO.
5. **`dlpAntiExfiltration.js`** — Phát hiện và chặn hành vi rút dữ liệu hàng loạt (bulk export bất thường, vượt ngưỡng scrape), ghi log vi phạm và kích hoạt thu hồi phiên (`token_version++`).
6. **`errorHandler.js`** — Không rò rỉ stack trace SQL/server ra response production.

---

## 2. Cơ Chế Mã Hóa, Xác Thực & Phân Quyền Cốt Lõi

| Thành phần | Cơ chế đã triển khai | Nơi cài đặt |
| :--- | :--- | :--- |
| **Admin TOTP MFA** | Chuẩn RFC 6238 (mã 6 số, chu kỳ 30s, backup codes), secret mã hóa AES-256-GCM trong vault | `services/totpMfaService.js`, `018_admin_zero_trust_security.sql`, Web Admin & Mobile `_MfaOtpDialog` |
| **AES-256-GCM Vault** | Mã hóa trường nhạy cảm bằng `FIELD_ENCRYPTION_KEY` (32 bytes hex), hỗ trợ key rotation | `backend/utils/`, `services/aiAgentSecurity.js` |
| **SHA-256 Hash-Chain** | Liên kết `prev_hash -> record_hash` cho nhật ký canh tác, khóa đồng thời theo Farm | `routes/plants/media-logs.routes.js`, `008_utf8_and_hashchain_optimization.sql` |
| **RBAC 4 Vai Trò Phụ** | `FARM_OWNER`, `FARM_MANAGER`, `AGRONOMIST`, `FIELD_WORKER` — phân tách quyền tài chính, xóa cây, duyệt kho | `services/rbacScopeService.js`, `mobile_app/lib/core/security/rbac_policy.dart` |
| **Chống lộ Bí Mật Kinh Doanh** | Tự động bóc tách `unit_price`, tổng chi phí vật tư, số điện thoại riêng tư khỏi Public QR endpoint | `routes/plants/public.routes.js`, Mobile `public_plant_profile_page.dart` |
| **Khóa sửa GPS công khai** | Chặn cập nhật tọa độ từ trang Public QR để chống phá hoại bản đồ vườn | `routes/plants/public.routes.js` (`403 PUBLIC_GPS_UPDATE_LOCKED`) |

---

## 3. Bảng Trạng Thái Phân Khúc 02 (Đã Làm vs Chưa Làm)

| Hạng mục | Trạng thái | Chi tiết thực tế & Ghi chú kỹ thuật |
| :--- | :---: | :--- |
| Middleware 9 lớp (`adminIpGuard`, `dlpAntiExfiltration`, `securityHeaders`, `userRateLimiter`...) | ✅ Đã xong | Kiểm định qua Suites `15`, `20`, `25`, `29` |
| Admin TOTP MFA (Backend + Web Admin + Mobile `_MfaOtpDialog`) | ✅ Đã xong | Hoạt động cả 2 luồng Web và Mobile Flutter `v1.3.7+21` |
| Session Kill-Switch (`token_version`) + Cookie `HttpOnly; SameSite=Strict` | ✅ Đã xong | Có test xác nhận thu hồi JWT tức thời trong Suite `29` |
| Khóa cập nhật GPS từ Public QR (`403 PUBLIC_GPS_UPDATE_LOCKED`) | ✅ Đã xong | Ngăn người quét QR vãng lai làm lệch tọa độ gốc cây |
| Xóa sạch tính năng Ký số PDF PAdES (`.p12`) theo yêu cầu nghiệp vụ | ℹ️ Quyết định thiết kế | Đã gỡ khỏi backend route & Flutter Mobile (giữ xuất in PDF chuẩn & CSV); chỉ còn file lịch sử DB `017_signed_pdf_registry.sql` |
| Mobile Offline Password Verifier (hiện dùng SHA-256 1 vòng) | ⏳ Chưa nâng cấp | Cần nâng cấp lên **PBKDF2-HMAC-SHA256** (hoặc Argon2id qua FFI) + random salt riêng trên mỗi user trong `crypto_security_service.dart` |
| `defaultPublicScanVerifyKey` trên Mobile client | ⏳ Lưu ý thiết kế | Nằm trong mã client nên chỉ dùng xác thực mức UI offline; mọi chữ ký NFC/QR quan trọng vẫn lấy Server làm thẩm quyền cuối |
| Automated SAST / Dependency Security Gate (CodeQL, `npm audit` blocking) | ⏳ Chưa làm | Chưa cấu hình workflow GitHub riêng để quét lỗ hổng CVE phụ thuộc tự động trước khi merge |
| External WAF & Bot Management (Cloudflare WAF rules) | ⏳ Chưa làm | Bảo mật hiện nằm ở tầng Node.js middleware; chưa cấu hình rule WAF ở tầng CDN/Proxy ngoài |

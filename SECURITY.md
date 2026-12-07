# Security Policy — Plant-Book (Tân Bảo AgTech)

Tài liệu tuân thủ khung **NIST SSDF (SP 800-218)** và **OWASP ASVS 5.0**.

## 1. Phiên bản được hỗ trợ (Supported Versions)

| Phiên bản | Hỗ trợ vá bảo mật |
|---|---|
| `1.3.x` (hiện tại) | ✅ Hỗ trợ đầy đủ |
| `< 1.3.0` | ❌ Ngừng hỗ trợ — nâng cấp lên `1.3.7` |

## 2. Quy trình báo cáo lỗ hổng (Responsible Disclosure)

- **Không** tạo Issue công khai cho lỗ hổng bảo mật chưa được vá.
- Gửi báo cáo chi tiết (bước tái hiện, mức độ ảnh hưởng, đề xuất khắc phục) về địa chỉ: `phphuc0539@gmail.com`.
- Thời gian phản hồi tiếp nhận tối đa: **24 giờ**; đánh giá mức độ (CVSS) và vá lỗi P0: **≤ 48 giờ**.

## 3. Kiểm soát chuỗi cung ứng (Supply Chain & SSDF)

- Toàn bộ container production (`Dockerfile`, `docker-compose.synology.yml`, `docker-compose.nas.yml`) sử dụng immutable `@sha256:` image digest.
- Dependencies khóa cứng bằng `package-lock.json` & `pubspec.lock`, cài đặt bằng `npm ci`.
- Sinh **SBOM CycloneDX 1.5** (`backend/sbom.cdx.json`) qua `npm run sbom` trong quy trình CI.
- Dữ liệu nhạy cảm & bí mật không lưu trong repo; xoay khóa định kỳ qua `MASTER_KEY_RING`, `BLIND_INDEX_PEPPER` và `BACKUP_ENCRYPTION_KEY`.

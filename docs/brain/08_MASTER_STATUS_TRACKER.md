# 📌 PHÂN KHÚC 08: MA TRẬN TỔNG HỢP TRẠNG THÁI (ĐÃ XONG vs CHƯA LÀM)
> **Mục đích:** Bảng điều hành nhanh toàn hệ thống **Plant Book `v1.3.7 Build 21`** tại baseline `0e28414`.  
> Mọi mục dưới đây được đối chiếu trực tiếp từ mã nguồn, test suite và kết quả CI thực tế.

---

## 1. Tổng Kết Nhanh Theo Mức Độ Sẵn Sàng

| Phân khúc | Đã hoàn thiện cốt lõi | Đang lỗi / Cần xử lý ngay (P0–P1) | Backlog nâng cấp (P2) |
| :--- | :---: | :--- | :--- |
| **01. Backend & DB** | 🟢 95% | 🔴 `npm run migrate:up` fail trên Postgres 16 CI | Read-replica, PgBouncer, Auto-partition |
| **02. An ninh ISO 27001** | 🟢 95% | — | PBKDF2 offline verifier, CodeQL/WAF |
| **03. AI Bé Mầm v3** | 🟢 90% | — | Mobile Vision chụp lá, `pgvector` RAG, LLM Eval CI |
| **04. Web Portals & UI** | 🟢 90% | 🟡 Playwright E2E bị chặn bởi DB CI · Verify mobile U417/U460 | Nút Dark Mode Toggle UI, i18n Admin/User |
| **05. Flutter Mobile App** | 🟢 88% | 🟠 Thêm `geolocator` GPS thật · Xóa `5733.9` ở `user_farm_detail_page.dart:170` | Dọn `48` `print()`, bundle font `Inter`, tách 6 God-files, WebView JS diffing, Dark Mode/Tablet |
| **06. GIS / IoT / NFC** | 🟢 85% | — | Nối MQTT/ESP32 thực địa, Offline map tiles, GS1 Quốc gia |
| **07. Testing & CI/CD** | 🟢 85% | 🔴 Sửa job `postgres-and-playwright-e2e` trong `ci-quality-gate.yml` | Keystore Play Store & Apple Dist Signing, k6 staging cron |

---

## 2. Danh Sách Hạng Mục ĐÃ HOÀN THÀNH (✅ Verified)

1. **Backend Modular & DB Core:** 18 route modules + 5 sub-routes `plants/*`, 19 core services, 20 SQL migrations, Soft-delete, `withFarmHashChainLock` SHA-256, `SAVEPOINT` offline batch sync, `POST /api/farms/audit-normalize-areas`, Redis/RAM cache + `singleflight.js` + `EventBus`.
2. **ISO/IEC 27001 Zero-Trust:** 9 security middlewares (`adminIpGuard`, `dlpAntiExfiltration`, `securityHeaders`, `antiScraper`, `userRateLimiter`...), Admin TOTP MFA (Web + Mobile), Session Kill-Switch (`token_version`), AES-256-GCM vault, RBAC 4 cấp phụ, khóa GPS public QR (`403 PUBLIC_GPS_UPDATE_LOCKED`), ẩn giá vốn trên Public QR.
3. **Bé Mầm AI Agent v3:** Native Gemini Function Calling (`7` tools), vấn đáp 3 bước, PII redaction, Prompt-Injection sanitizer, DLP leak scanner, Biosecurity/PHI Post-Verifier, RateLimiter + Bulkhead + CircuitBreaker + L0 Cache, Admin AI Training Studio.
4. **Web PWA 3 Cổng:** Biên dịch SSOT `build-html.js` kèm SHA-256 cache-busting, `SmartAutoRefresh` không giật lag, IndexedDB `tanbao_offline_db`, Notification Bell + Web Push SW, **U417 Collapsible Sidebar** + **U460 Bé Mầm Gooey Radial Menu** (đã fix lỗi che mặt & bị topbar che ở `0e28414`).
5. **Flutter Mobile `v1.3.7+21`:** SSOT `AppConcepts` & `AppStateStore`, `_MfaOtpDialog`, Hive AES-256 hardened, Offline sync chống trùng, WS backoff `5s..60s`, `SimpleMarkdownText` AI Chat, Desugaring Android, 6-pillar test suite `comprehensive_mobile_suite_test.dart`, **CI Android APK/AAB & iOS IPA GREEN** (`v1.3.7` Release).
6. **Nghiệp Vụ Nông Nghiệp & Kiểm Định:** Mapbox GL v3 + Chaikin contour, NTAG213 5 lớp, PHI Quarantine Lock + mã lô `PUC-YYYYMMDD-Code`, Open-Meteo ET0, Carbon MRV IPCC Tier-2, **222/222 Backend ISO Tests PASSED**.

---

## 3. Danh Sách Việc CHƯA XONG / CẦN LÀM TIẾP (Theo Thứ Tự Ưu Tiên)

### 🔴 P0 — Khẩn cấp (Chặn Quality Gate CI)
| ID | Hạng mục | File / Vị trí | Tiêu chí hoàn thành (DoD) |
| :--- | :--- | :--- | :--- |
| **P0-1** | Sửa lỗi step `Run Migrations on Real PostgreSQL 16` | `.github/workflows/ci-quality-gate.yml`, `backend/db/migrate.js`, `backend/db/migrations/*` | `npm run migrate:up` chạy 2 lần liên tiếp trên Postgres 16 sạch exit 0; toàn bộ job `postgres-and-playwright-e2e` (gồm Playwright Chromium) xanh 🟢 trên `main` |

### 🟠 P1 — Quan trọng (Ảnh hưởng trực tiếp trải nghiệm thực địa & độ tin cậy)
| ID | Hạng mục | File / Vị trí | Tiêu chí hoàn thành (DoD) |
| :--- | :--- | :--- | :--- |
| **P1-1** | Tích hợp `geolocator` lấy GPS thực trên Mobile | `mobile_app/pubspec.yaml`, `mobile_app/lib/services/geo_fence_service.dart`, `AndroidManifest.xml`, `Info.plist` | Truyền `positionProvider` thật từ `geolocator`; không còn trả `NO_GPS_PROVIDER` trên thiết bị có quyền vị trí; pass `build-apk.yml` & `build-ios.yml` |
| **P1-2** | Gỡ fallback diện tích cứng `5733.9` | `mobile_app/lib/pages/user/user_farm_detail_page.dart:170` | Thay `5733.9` bằng `0.0` + UI empty-state rõ ràng khi chưa có trang trại |
| **P1-3** | Kiểm thử Playwright & Responsive Mobile cho U417 + U460 | `frontend/assets/css/u417-*.css`, `u460-*.css`, Playwright E2E spec | Xác nhận trên trình duyệt desktop & mobile (`375x812`) không che khuất, collapse/expand & mở menu Bé Mầm mượt |

### 🟡 P2 — Nợ kỹ thuật & Mở rộng Enterprise
| ID | Hạng mục | Phân khúc | Tiêu chí hoàn thành (DoD) |
| :--- | :--- | :---: | :--- |
| **P2-1** | Thay `48` lời gọi `print()` trong Mobile bằng logger có kiểm soát | 05 Mobile | `0` lời gọi `print()` thô trong `mobile_app/lib/` |
| **P2-2** | Bundle Font `Inter` vào `mobile_app/pubspec.yaml` | 05 Mobile | File `.ttf` có trong `assets/fonts/` & khai báo `fonts:` khớp `theme.dart` |
| **P2-3** | Tách 6 file Flutter >1.000 LOC & tối ưu GIS WebView (`runJavaScript`) | 05 Mobile | Mỗi file <600 LOC, bản đồ không nháy reload HTML khi cập nhật marker |
| **P2-4** | Nâng cấp Mobile Offline Password Verifier lên PBKDF2-HMAC-SHA256 | 02 Security | Không còn hash 1 vòng SHA-256; có migration/re-hash khi đăng nhập lại |
| **P2-5** | Thêm nút chuyển Dark Mode (`data-theme="dark"`) trên Web Admin/User | 04 Web UX | Toggle đồng bộ `localStorage` + CSS tokens cả portal (không chỉ U417/U460) |
| **P2-6** | Mobile AI Vision (chụp ảnh bệnh cây) + Backend `pgvector` RAG + LLM Eval CI | 03 AI | Upload ảnh từ Flutter vào Gemini Vision; benchmark Q&A chạy tự động |
| **P2-7** | Ký phát hành Production Store (Android Release Keystore & Apple Dist Cert) | 07 DevOps | Secrets được cấu hình để xuất AAB ký phát hành Play Store & IPA TestFlight |
| **P2-8** | Đấu nối phần cứng IoT thực tế (MQTT/ESP32/LoRaWAN) & GS1 Quốc gia | 06 IoT | Telemetry thực chạy vào `/api/devices` + đồng bộ chuẩn GS1/VNPT Check |
| **P2-9** | Read-Replica DB, PgBouncer, CodeQL/WAF & k6 200-VU staging schedule | 01/02/07 | Sẵn sàng chịu tải >10.000 concurrent users |

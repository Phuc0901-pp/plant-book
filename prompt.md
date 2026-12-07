# PLANT BOOK ERP (`v1.3.7`) — TỔNG HỢP NÂNG CẤP CHUẨN ISO, HIỆU NĂNG & TRIỂN KHAI NAS

## 1. Quy Chuẩn Kiến Trúc & Mã Nguồn Áp Dụng
- **Tách tầng rõ ràng:** Hằng số bất biến đặt tại `backend/constants/*` (`Object.freeze`); thuật toán thuần không phụ thuộc I/O đặt tại `backend/utils/*`; nghiệp vụ đặt tại `backend/services/*`; middleware giữ mỏng tại `backend/middleware/*`; cấu hình proxy đặt tại `infra/nginx/nas.conf`.
- **Mã nguồn sạch:** Toàn bộ tệp JS mới và các khối mã sửa đổi không chứa comment dư thừa.
- **Tương thích ngược:** Bảo toàn toàn bộ API/exports hiện hữu của 32 bộ test gốc (`222` test cases).

---

## 2. Chi Tiết Các Tính Năng & Thao Tác Đã Triển Khai

### 2.0 Hằng Số & Thuật Toán Thuần (`backend/constants/`, `backend/utils/`)
- `backend/constants/security.constants.js`: `COOKIE_NAMES` (`pb_admin_session`, `pb_csrf`), `HEADER_NAMES` (`authorization`, `x-csrf-token`, `x-request-id`, `X-Accel-Redirect`), `MUTATING_HTTP_METHODS`, `HKDF_DOMAINS`, `CRYPTO_POLICY`, `DLP_DEFAULTS`.
- `backend/constants/cache.constants.js`: `CACHE_PREFIXES` (`auth:u:`, `dlp:ops:`, `dlp:farms:`, `pb:stream:`, `pb:dlq:`), `CACHE_TTL_SEC`, `CACHE_LIMITS`, `BACKOFF_POLICY`, `STREAM_POLICY`.
- `backend/constants/database.constants.js`: `DB_TIMEOUTS` (`STATEMENT_TIMEOUT_MS: 10000`, `IDLE_IN_TX_TIMEOUT_MS: 15000`), `DB_POOL_DEFAULTS`, `DB_ROLES` (`plantbook_migrator`, `plantbook_app`, `plantbook_readonly`), `PAGINATION_LIMITS`.
- `backend/constants/storage.constants.js`: `STORAGE_LIMITS` (`MAX_FILE_BYTES: 25MB`, `SHARD_PREFIX_LENGTH: 2`), `ALLOWED_VISIBILITIES`, `DEFAULT_ALLOWED_TYPES`.
- `backend/utils/lruCache.js`: Lớp `LruCache` chuẩn O(1) dựa trên thứ tự chèn `Map`, giới hạn `maxEntries`, tự loại bỏ phần tử hết TTL và cung cấp `getStats()`.
- `backend/utils/backoff.js`: Hàm `computeFullJitterBackoff(attempt, baseMs, capMs, rng)` chuẩn Exponential Backoff + Full Jitter.
- `backend/utils/cursorCodec.js`: `encodeCursor()` và `decodeCursor()` sử dụng `base64url` + chữ ký HMAC-SHA256 kiểm tra qua `crypto.timingSafeEqual`.
- `backend/utils/magicBytes.js`: `detectFileType()` và `validateBufferMatchesAllowed()` kiểm tra định dạng O(1) qua byte đầu file (`jpeg`, `png`, `webp`, `gif`, `pdf`, `mp4`).
- `backend/utils/etagHelper.js`: `computeWeakEtag()` (SHA-256 prefix) và `checkConditionalEtag()` phục vụ HTTP `304 Not Modified`.

### 2.1 Module 1 — Chuẩn Hóa PostgreSQL 16 Trên NAS (ISO Parity & Query Safety)
- `database_init_nas.sql`: Bổ sung `CREATE EXTENSION IF NOT EXISTS "pgcrypto";` bên cạnh `uuid-ossp`, `pg_trgm`, `unaccent`, `postgis`.
- `backend/db/migrations/020_nas_iso_parity_and_perf.sql`:
  - Khôi phục đầy đủ bảo vệ chuẩn PG16 độc lập Supabase: `prevent_audit_mutation()` + trigger bất biến cho `audit_logs`, `data_audit_logs`, `nfc_security_audit_logs`; `trg_fn_nfc_anti_replay()`; `trg_fn_plant_logs_hash_chain()`.
  - Loại bỏ hoàn toàn chuỗi bí mật hardcode khỏi SQL.
  - Bổ sung `CHECK` WGS84 (`plants`, `farms`), `CHECK` không âm (`supplies`, `supply_usages`, `fixed_assets`), `CHECK` ISO 4217 currency, `CHECK` W3C DID, 35 FK indexes.
  - Thêm cột `phone_bidx`, `email_bidx` kèm partial B-Tree index trên `users` và 3 Partial/Covering Indexes: `idx_plants_farm_active_cursor`, `idx_plant_logs_phi_timeline`, `idx_plants_public_slug_active`.
- `backend/config/db.js`: Bổ sung `statement_timeout`, `idle_in_transaction_session_timeout`, `application_name: 'plantbook_nas_api'`, và `writePool.withAdvisoryXactLock(lockKey, callback)` dùng `pg_advisory_xact_lock(hashtextextended($1, 0))`.

### 2.2 Module 2 — Redis Reconnect, Unified LRU & Redis Streams Consumer
- `backend/config/redis.js`:
  - Thay giới hạn dừng sau 3 lần lỗi trong `retryStrategy` bằng `computeFullJitterBackoff` (tự nối lại liên tục với trần `10000ms`).
  - Chuẩn hóa bộ nhớ đệm fallback bằng `LruCache`, xử lý sự kiện `ready` / `connect` / `close` / `end` / `error`, bổ sung `evalLua()` và `getRedisClient()`.
- `backend/config/cache.js`: Thay `Map` không giới hạn trong `MemoryCacheEngine` bằng `LruCache` (`maxEntries: 2000`) và gắn `.unref()` cho timer dọn rác.
- `backend/services/queueService.js`: Bổ sung `ensureConsumerGroup()`, `consumeRedisStreamBatch()` (`XREADGROUP` + `XACK`) và `sendToDeadLetter()` (`pb:dlq:<topic>`) khi Redis sẵn sàng, giữ nguyên cơ chế fallback in-memory khi không có Redis.
- `backend/services/authSession.service.js`: Cache snapshot user 2 tầng (`L1 LruCache 5s` + `L2 Redis 60s`), `invalidateUserAuthCache()` xóa tức thì khi thu hồi phiên, `parseCookies()`, `extractAuthCredential()`, `verifyDoubleSubmitCsrf()`, `generateCsrfToken()`.

### 2.3 Module 3 — Mã Hóa ISO Envelope v2 & Vá Lỗ Hổng An Ninh
- `backend/utils/cryptoVault.js`:
  - Envelope AEAD `enc:gcm:v2:<kid>:<iv>:<tag>:<ct>` dùng AES-256-GCM + `deriveDomainKey()` (HKDF-SHA256 + `LruCache` 64 khóa con) + AAD chống tráo bản ghi + xoay khóa `rotateField()` + `resolveKeyRing()` + `computeBlindIndex()`.
  - Fail-closed (`CRITICAL_SECURITY_CONFIG`) trong `NODE_ENV=production` nếu thiếu hoặc khóa `< 32` ký tự; vẫn tương thích `enc:gcm:v1:`.
- `backend/services/aiAgentSecurity.js`: `deriveEncryptionKey()` fail-closed trong `NODE_ENV=production` nếu thiếu khóa mã hóa.
- `backend/middleware/clientIp.js` & `backend/middleware/adminIpGuard.js`: `extractTrustedClientIp()` chỉ tin cậy header chuyển tiếp khi peer trực tiếp là trusted proxy và lấy hop ngoài cùng bên phải (chống giả mạo `X-Forwarded-For`).
- `backend/middleware/securityHeaders.js`: Chỉ cho phép origin `localhost`/`192.168.*`/`10.*` khi `NODE_ENV !== 'production'`, bật `credentials: true` + header `X-CSRF-Token`, loại bỏ `'unsafe-eval'` khỏi CSP `script-src`.
- `backend/services/dlpGuard.service.js` & `backend/middleware/dlpAntiExfiltration.js`: Theo dõi cửa sổ trượt nguyên tử qua Redis Lua Script (`ZREMRANGEBYSCORE` + `ZADD` + `ZCARD` + `PEXPIRE`) với fallback `LruCache`; mặc định `DLP_AUTO_REVOKE=true` trong `production` và gọi `invalidateUserAuthCache()` khi khóa phiên.
- `backend/middleware/auth.js` & `backend/routes/auth.js`: Hỗ trợ xác thực cả `Authorization: Bearer` lẫn `pb_admin_session` (`HttpOnly`) cookie kèm kiểm tra Double-Submit CSRF (`pb_csrf` === `X-CSRF-Token`) trên `POST/PUT/PATCH/DELETE`; cấp `pb_csrf` khi admin đăng nhập/refresh; xóa auth cache khi logout, đổi mật khẩu, duyệt reset mật khẩu, và `revoke-all-sessions`.

### 2.4 Module 4 — Sửa Memory Leak Khóa Chuỗi Băm & Phân Trang Con Trỏ
- `backend/services/hashChain.service.js` & `backend/routes/plants/helpers.js`:
  - Xóa `_farmHashChainLocks` bị rò rỉ bộ nhớ khỏi `helpers.js`.
  - Chuyển `withFarmHashChainLock(farmKey, fn, dbClient)` vào `hashChain.service.js`: dùng `pg_advisory_xact_lock` khi có `dbClient` và hàng đợi tail-promise tự giải phóng 100% entry khi chạy in-memory.

### 2.5 Module 5 — Lưu Trữ NAS Bất Đồng Bộ, Magic Bytes & Nginx Offload
- `backend/services/storageService.js`:
  - Chuyển hoàn toàn sang `fs.promises` (không block Event Loop).
  - Kiểm tra Path Traversal (`assertSafeObjectName`, `resolveSafeLocalTarget`), kiểm tra Magic Bytes (`validateMagicBytes: true`), phân nhánh thư mục `uploads/<public|private>/YYYY/MM/<sha256_2chars>/<filename>`, và cung cấp `buildAccelRedirectHeader()` trả về `/_internal_media/...`.
- `backend/routes/auth.js`: Chuyển route `/avatar` từ gọi trực tiếp `config/supabase.js` sang dùng `storageService`.
- `infra/nginx/nas.conf`: Cấu hình Nginx bật `sendfile on`, `gzip on`, cache tài nguyên public `/assets/uploads/public/`, khóa nội bộ `/_internal_media/` (`internal;`), và proxy WebSocket + `X-Real-IP` sang `web:10000`.

### 2.6 Module 6 — Hạ Tầng Docker NAS Chuẩn Production
- `docker-compose.nas.yml`:
  - Tách 2 mạng `tanbao-edge` và `tanbao-data` (`internal: true`).
  - Đóng cổng host `5432` (PostgreSQL) và `6379` (Redis); đưa `pgadmin` sang `profiles: [admin-tools]` bind `127.0.0.1:5050` với `PGADMIN_CONFIG_SERVER_MODE: 'True'`.
  - Pin phiên bản image (`postgis/postgis:16-3.4-alpine`, `redis:7.4-alpine`, `nginx:1.27-alpine`, `dpage/pgadmin4:8.14`, `cloudflare/cloudflared:2025.2.0`, `edoburu/pgbouncer:v1.23.1-p0` dưới `profiles: [scale]`).
  - Đặt Redis `--maxmemory-policy volatile-lru`; tối ưu tham số Postgres (`max_connections=60`, `work_mem=4MB`, `statement_timeout=10000`, `idle_in_transaction_session_timeout=15000`, `log_min_duration_statement=300`).
- `.env.nas.example`: Bổ sung `MASTER_KEY_RING`, `BLIND_INDEX_PEPPER`, `AI_DATA_ENCRYPTION_KEY`, `DLP_AUTO_REVOKE=true`, `ADMIN_IP_ALLOWLIST`.

### 2.7 Module 7 — Admin Frontend HttpOnly Cookie + CSRF & Smart Guard
- `frontend/admin/js/core/csrf-client.js`: Cung cấp `getCookie()`, `getAdminCsrfToken()`, `buildAdminFetchOptions()` (`credentials: 'include'` + gắn `X-CSRF-Token` từ cookie `pb_csrf` trên `POST/PUT/PATCH/DELETE`).
- `frontend/admin/js/app.js`, `frontend/admin/js/auth.js`, `frontend/admin/src/layout/scripts.html`: Chuyển toàn bộ luồng `fetch()` Admin (gồm login, refresh, logout, API calls) sang dùng `HttpOnly` cookie + CSRF; loại bỏ lưu JWT Admin trong `localStorage`; biên dịch lại `frontend/admin/index.html` qua `build-html.js`.
- `frontend/assets/js/enterprise-security-guard.js`: Duy trì chặn phím tắt DevTools ở production và mở chuột phải khi người dùng bôi đen văn bản hoặc trỏ vào `input`/`textarea`.

### 2.8 Module 8 — Gắn Cursor Pagination, ETag 304 & Private Media `X-Accel-Redirect` Vào Route Thật
- `backend/routes/media.js` & `backend/server.js`: Mở endpoint `/api/media/private/*` xác thực `authMiddleware`, chặn Path Traversal (`400 INVALID_STORAGE_PATH`), trả header `X-Accel-Redirect: /_internal_media/...` khi chạy sau Nginx hoặc trả file an toàn khi chạy trực tiếp.
- `backend/routes/plants/core.routes.js`: Tích hợp `cursorCodec` (`?pagination=cursor` / `?cursor=<token>&limit=<n>` trả `{ items, next_cursor, has_more }`) và `checkConditionalEtag()` (`304 Not Modified`) nhưng vẫn giữ nguyên payload mảng khi không truyền tham số cursor.

### 2.9 Module 9 — Role Phân Quyền NAS & Backup Mã Hóa AES-256-GCM
- `scripts/init-nas-roles.sql`: Tạo 3 role PostgreSQL (`plantbook_migrator`, `plantbook_app`, `plantbook_readonly`), thu hồi quyền `UPDATE, DELETE, TRUNCATE` của `plantbook_app` trên `audit_logs`, `data_audit_logs`, `nfc_security_audit_logs`, `security_incidents`.
- `backend/scripts/backup-crypto.js` & `scripts/backup-nas.ps1`: Đóng gói dump PostgreSQL bằng `pg_dump --format=custom`, mã hóa AES-256-GCM (AAD `PBBK1`, fail-closed nếu thiếu `BACKUP_ENCRYPTION_KEY >= 32` ký tự), xuất `.sha256` và hỗ trợ `-VerifyRestore` diễn tập khôi phục tự động.

### 2.10 Module 10 — Hoàn Thiện P1 Flutter Mobile
- `mobile_app/pubspec.yaml` & `mobile_app/lib/services/geo_fence_service.dart`: Tích hợp `geolocator: ^13.0.2` cung cấp `_defaultGeolocatorProvider` lấy GPS thực địa (vẫn giữ constructor injection cho unit test).
- `mobile_app/lib/pages/user/user_farm_detail_page.dart`: Thay giá trị diện tích mặc định cứng `5733.9` thành `0.0`.
- `mobile_app/lib/core/security/crypto_security_service.dart`: Bổ sung `pbkdf2HmacSha256Bytes()`, `pbkdf2HmacSha256Hex()` và `verifyOfflinePasswordPbkdf2()` (`100000` vòng PBKDF2-HMAC-SHA256).

---

## 3. Bộ Unit Test Mới (`Suites 33–40`) & Kết Quả Kiểm Chứng

Đăng ký tại `backend/tests/run-all-tests.js`:
- `backend/tests/suites/33_iso_envelope_crypto_and_rotation.test.js`: Test AAD anti-cipher-swap, tamper bit, HKDF domain isolation, key rotation `k1 -> k2`, fail-closed production, Blind Index, benchmark 1.000 ops AES-256-GCM.
- `backend/tests/suites/34_network_ip_spoof_and_admin_cookie.test.js`: Test chống `X-Forwarded-For` spoof, xác thực `pb_admin_session` cookie + Double-Submit CSRF, CORS production, CSP bỏ `unsafe-eval`, `DLP_AUTO_REVOKE` mặc định `true` và Redis Lua DLP.
- `backend/tests/suites/35_nas_pg16_parity_and_least_privilege.test.js`: Test parity migration `020` + `pgcrypto`, timeouts và `pg_advisory_xact_lock` trong `db.js`.
- `backend/tests/suites/36_redis_reconnect_auth_cache_and_streams.test.js`: Test Full-Jitter backoff, `LruCache` O(1), Auth L1/L2 cache + invalidation + Redis fallback, Redis Streams `XREADGROUP` / `XACK` / `DLQ`.
- `backend/tests/suites/37_nas_async_storage_magic_bytes_acl.test.js`: Test Magic Bytes, upload 20 file song song non-blocking sharded, chặn Path Traversal, header `X-Accel-Redirect`.
- `backend/tests/suites/38_cursor_pagination_etag_and_perf_budget.test.js`: Test HMAC Keyset Cursor không trùng/sót khi chèn xen giữa, Weak ETag `304`, `hashChain.service` 0 memory leak sau 500 khóa, pipeline overhead `< 2ms/op`.
- `backend/tests/suites/39_module7_8_admin_csrf_routes_media_acl.test.js`: Test `csrf-client.js`, smart right-click trong `enterprise-security-guard.js`, `routes/media.js` (`401`/`400`/`X-Accel-Redirect`), và `GET /api/plants` Keyset Cursor + ETag `304`.
- `backend/tests/suites/40_module9_10_backup_crypto_and_mobile_p1.test.js`: Test `backup-crypto.js` AES-256-GCM + SHA-256, `init-nas-roles.sql` least-privilege, và các bản vá P1 Flutter Mobile (`geolocator`, gỡ `5733.9`, PBKDF2 `100000` vòng).

**Kết quả kiểm chứng thực tế:**
- **Node.js `v22.23.5` (`node tests/run-iso-qc-qa.js`):** `42` suites, **249 / 249 PASSED (100.0%, 0 Failed)** trong `1912ms` (`backend/tests/reports/ISO_29119_QC_QA_REPORT.md`).
- **Docker `node:20-alpine` (`node tests/run-all-tests.js`):** **249 / 249 PASSED (100.0%, 0 Failed)** trong `8367ms`.
- **PostgreSQL 16 Container (`postgres:16-alpine`):** Chạy `database_init_nas.sql` + `node db/migrate.js up` **2 lần liên tiếp** (`21/21` migrations áp dụng sạch và idempotent lần 2), kiểm chứng `init-nas-roles.sql` (`plantbook_app` bị chặn `DELETE FROM public.audit_logs`), `pg_advisory_xact_lock`, và toàn bộ 4 index mới trong `pg_indexes`.
- **Cú pháp & comment:** Toàn bộ tệp JS mới/sửa đạt `node --check`; `0` comment trong các tệp JS mới.

---

## 4. Lệnh Vận Hành & Kiểm Thử Nhanh

```powershell
# Chạy toàn bộ 40 suites + xuất báo cáo ISO
cd d:\Project\2026_SATO\plant-book\backend
node tests/run-iso-qc-qa.js

# Chạy kiểm thử trong container chuẩn Linux Alpine
docker run --rm -v "D:/Project/2026_SATO/plant-book:/app" -w /app/backend node:20-alpine node tests/run-all-tests.js

# Khởi chạy stack NAS chuẩn bảo mật (kèm Nginx offload)
docker compose -f docker-compose.nas.yml --env-file .env.nas up -d --build
```

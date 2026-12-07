# 10 — Hồ Sơ Nghiệm Thu Giai Đoạn 2 (Phase 2 Release Acceptance)

**Vai trò ký duyệt:** Product Owner (PO) · Business Analyst (BA) · QC/QA Lead  
**Phạm vi:** Chuẩn hóa cấp doanh nghiệp Phase 2 (`/ponytail`, `/ui-ux-pro-max`, `/lucian-uxui`, WCAG 2.2 AA, ISO 9241, ISO 8000, Observability).

---

## Bảng Tiêu Chí Nghiệm Thu (Acceptance Criteria — Góc Nhìn Người Dùng & Vận Hành)

| Mã AC | Nhóm hạng mục | Tiêu chí đạt chuẩn (Definition of Done) | Người kiểm | Kết quả |
|---|---|---|---|---|
| **AC-2.1** | Design System (`tokens.css`) | User, Admin và 4 trang Public nạp chung `/assets/css/tokens.css`; đồng bộ bảng màu emerald `#059669`, font `tabular-nums`, Lucian spring easing và `prefers-reduced-motion`. | Frontend / PO | ✅ PASS |
| **AC-2.2** | NAS Offline LAN | 4 thư viện tĩnh (`lucide@0.469.0`, `chart.js@4.4.2`, `hammerjs@2.0.8`, `chartjs-plugin-zoom@2.0.1`) được self-host tại `/assets/vendor/`; bỏ hoàn toàn `unpkg.com/lucide@latest` và duplicate `lucide-auto-hydrator.js`. | Frontend / QA | ✅ PASS |
| **AC-2.3** | Public A11y & UI Bugfix | 4 trang `plant.html`, `map.html`, `report.html`, `sub.html` có `.skip-link` + `<main id="main-content">`; `map.html` hiện đủ icon Lucide cho nút đồng mức/CAD; `plant.html` không lộ `#bind-selected-preview` sẵn và bỏ `onrender.com`; `report.html` có `alt` logo; `sub.html` hỗ trợ Enter/Space trên `role="button"`. | Frontend / PO | ✅ PASS |
| **AC-2.4** | Observability & WS Security | Mọi HTTP request có `X-Request-Id` + structured JSON logger (`backend/utils/logger.js`) tự ẩn secret; WebSocket kiểm tra `token_version` (`TOKEN_REVOKED`) và giới hạn kết nối ẩn danh `MAX_ANON_WS_CLIENTS`. | Backend / QA | ✅ PASS |
| **AC-2.5** | Quiet Hours VN & Logic Consistency | `isWithinQuietHours` hỗ trợ chuẩn `Asia/Ho_Chi_Minh` không lệch UTC trên Docker; Hash-Chain dùng `dbClient` Advisory Lock & thứ tự thống nhất; `global_did` thống nhất `did:agtech:vn:farm:<id>`; `/onboard-lead` gắn `tv`; `iotPullService` có `isPullTickRunning`. | Backend / BA / QA | ✅ PASS |
| **AC-2.6** | NAS Infra, CI & Data Governance | `nas.conf` bật `X-Nginx-Proxy 1`; Synology/NAS compose bật `ENABLE_ACCEL_REDIRECT=true`, `TZ=Asia/Ho_Chi_Minh`, `mem_limit`, log rotation; có `.github/dependabot.yml`; `build-ios.yml` không nuốt lỗi `flutter test`; hoàn thành `09_DATA_GOVERNANCE_DICTIONARY.md`. | Infra / BA / QA | ✅ PASS |

---

## Ký Xác Nhận Go/No-Go (Sau Khi QC/QA Chạy Suite 47)

- **Kiểm thử tự động (`npm run test:iso`):** `47/47 suites · 279/279 test cases PASSED (0 failed)`
- **Phán quyết PO:** **Đạt chuẩn phát hành Giai đoạn 2 (APPROVED FOR PHASE 2 RELEASE)**

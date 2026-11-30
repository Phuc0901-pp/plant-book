# 🎨 PHÂN KHÚC 04: FRONTEND WEB PORTALS (3 CỔNG PWA & UI/UX COMPONENTS)
> **Phạm vi:** `frontend/admin/`, `frontend/user/`, `frontend/public/`, `frontend/assets/`, `frontend/i18n/`, `backend/scripts/build-html.js`  
> **Trạng thái tổng quan:** 🟢 SSOT Build & Components mới nhất (U417 + U460) hoàn tất · 🟡 Chưa có Dark Mode Toggle UI & Playwright E2E CI đang bị kẹt ở bước Postgres 16

---

## 1. Cấu Trúc 3 Cổng Web PWA & Assets Dùng Chung

| Cổng / Thư mục | Vai trò | Thành phần & Số lượng file JS/CSS |
| :--- | :--- | :--- |
| **`frontend/admin/`** | Bảng điều khiển Quản trị & Vận hành | **17 JS files**: `ai-training.js`, `app.js`, `auth.js`, `countup.js`, `dashboard.js`, `database.js`, `devices.js`, `gis.js`, `gis-export.js`, `gis-gps-tools.js`, `mascot-chibi.js`, `media.js`, `notifications.js`, `plants.js`, `schemas.js`, `users.js`, `websocket.js` |
| **`frontend/user/`** | Cổng Nông Hộ PWA (Offline-First) | **26 JS files** (`app.js`, `auth.js`, `supplies.js`, `core/*` gồm `api`, `config`, `offline-db`, `offline-sync`, `router`, `utils`, `websocket`, và `16` files `modules/*` gồm `care-modal`, `dashboard`, `fab`, `logs`, `map`, `mascot-chibi`, `media`, `nfc`, `notifications`, `plants`, `plants-iot-weather`, `plants-profile-erp`, `reminders`, `settings`, `weather-clock`, `countup`) + `sw.js` |
| **`frontend/public/`** | Truy xuất QR Công khai & Báo cáo | **12 JS files**: `bi-analytics-widget.js`, `i18n-engine.js`, `plant.js`, `plant-care-modals.js`, `plant-export-certs.js`, `plant-nfc-gateway.js`, `plant-timeline.js`, `report.js`, `smart-auto-refresh.js`, `sub-gateway.js`, `sub-gps-engine.js`, `sub-nfc-bridge.js` |
| **`frontend/assets/`** | Giao diện chuẩn hóa tái sử dụng | CSS: `u417-collapsible-sidebar.css`, `u460-mascot-goo-menu.css` · JS: `chibi-iso-icons.js`, `enterprise-security-guard.js`, `lucide-auto-hydrator.js`, `u417-collapsible-sidebar.js`, `u460-mascot-goo-menu.js` |
| **`frontend/i18n/`** | Đa ngôn ngữ Web | Bộ từ điển i18n cho Public/User (`i18n-engine.js`) |

---

## 2. Cơ Chế Kỹ Thuật & Nâng Cấp UI Mới Nhất (Commit `0e28414`)

1. **SSOT Build & SHA-256 Content-Hash Cache-Busting (`backend/scripts/build-html.js`):**
   - Tự động tiêm danh sách script/CSS và tính hash SHA-256 (`?v=<hash>`) vào `frontend/user/index.html`, `frontend/admin/index.html`, `frontend/public/*` để trình duyệt cập nhật tức thì mỗi lần deploy mà không dính cache cũ.
2. **Zero-Lag `SmartAutoRefresh` (`smart-auto-refresh.js`):**
   - Chu kỳ làm mới **60 giây**, chạy trong `requestIdleCallback`, tự tạm dừng khi user đang mở modal/form hoặc tab ẩn, giữ nguyên vị trí cuộn (`scrollY`) và DOM focus.
3. **U417 Collapsible Sidebar (`u417-collapsible-sidebar.css` & `.js` — Lucian #417):**
   - Thu gọn/mở rộng mượt mà (`260px` ↔ `72px` icon rail) với đường cong spring, highlight pill trượt theo mục active (đã sửa ưu tiên `getActiveItem()` ở `0e28414`).
   - Nút tròn thu gọn `.u417-tg` nâng `z-index: 160` (`sidebar` `z-index: 150` > `.topbar` `100`) để không bị thanh topbar che khuất. Hỗ trợ bàn phím & `prefers-reduced-motion`.
4. **U460 Bé Mầm Gooey Radial Menu (`u460-mascot-goo-menu.css` & `.js` — Lucian #460):**
   - Menu 4 hành động bung tỏa quanh linh vật Bé Mầm với bộ lọc SVG metaball gooey (`stdDeviation="7"`), tính góc phần tư động theo vị trí linh vật trên màn hình User & Admin.
   - Đã sửa phân lớp `z-index` (`.u460-sh` `z-index: 1` nằm sau avatar Bé Mầm `z-index: 5`, nút tương tác `z-index: 10`), nới bán kính (`112px`/`96px`) và góc `36°` để không che mặt Bé Mầm.

---

## 3. Bảng Trạng Thái Phân Khúc 04 (Đã Làm vs Chưa Làm)

| Hạng mục | Trạng thái | Chi tiết thực tế & Bằng chứng |
| :--- | :---: | :--- |
| Compile HTML SSOT + SHA-256 Cache-Busting (`build-html.js`) | ✅ Đã xong | Xác thực mỗi lần chạy CI `iso-qc-qa` & Suite `07`, `32` |
| Offline-First PWA (`sw.js` + IndexedDB `tanbao_offline_db` + Sync queue) | ✅ Đã xong | Ghi nhật ký/ảnh ngoại tuyến trên cổng User PWA |
| `SmartAutoRefresh` + Notification Bell + Web Audio + Service Worker Push | ✅ Đã xong | Kiểm định qua Suites `30` & `32` |
| U417 Collapsible Sidebar + U460 Bé Mầm Gooey Menu + Fix 3 lỗi UI screenshot | ✅ Đã xong | Commit `d9a758a` & `0e28414`, verified 222/222 static QA |
| **Kiểm thử thị giác trực tiếp (Playwright Chromium E2E + Mobile Viewport cho U417/U460)** | ⚠️ **Chưa verify thực địa** | Job `Real PostgreSQL 16 + Playwright Chromium E2E` đang bị chặn ở bước chạy migration Postgres 16 trước khi tới bước chạy Playwright; đồng thời cần kiểm tra thực tế U417/U460 trên màn hình mobile hẹp (`360px–430px`) |
| **Nút bật/tắt Dark Mode (`data-theme="dark"`) trên Web Portals** | ⏳ Chưa làm | Token màu tối đã khai báo sẵn trong `u417` và `u460`, nhưng portal chính (`admin/user/public`) vẫn chạy giao diện Sáng cố định, chưa có toggle chuyển theme toàn trang |
| **Đa ngôn ngữ toàn diện trên Admin & User Portal** | ⏳ Làm một phần | `i18n-engine.js` mới phủ tốt cổng Public/Report; cổng User & Admin chủ yếu hardcode tiếng Việt |

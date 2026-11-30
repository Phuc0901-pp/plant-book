# 🛰️ PHÂN KHÚC 06: GIS BẢN ĐỒ, IOT CẢM BIẾN, NFC & TRUY XUẤT NGUỒN GỐC
> **Phạm vi:** `backend/routes/gis.js`, `devices.js`, `farms.js`, `plants/nfc.routes.js`, `plants/public.routes.js`, `nfcSecurityService.js`, `weatherService.js`, Web `gis*.js` & `plant-nfc-gateway.js`, Mobile `geo_fence_service.dart`, `qr_nfc_scanner.dart`, `interactive_gis_map_widget.dart`  
> **Trạng thái tổng quan:** 🟢 Phần mềm GIS/NFC/VietGAP/MRV hoàn thiện · ⏳ Chưa đấu nối phần cứng IoT thực địa & cổng GS1 quốc gia

---

## 1. Các Phân Hệ Nghiệp Vụ Đã Triển Khai

1. **GIS & Không Gian Vùng Trồng (ISO 19115):**
   - **Mapbox GL v3 + Chaikin Smooth Contour Lines:** Vẽ ranh giới đa giác Polygon trang trại, làm mịn đường đồng mức, định vị từng gốc cây không trôi tọa độ (`latitude`, `longitude`).
   - **Chuẩn hóa diện tích (`POST /api/farms/audit-normalize-areas` + `unitConversionService.js`):** Tự phát hiện và quy đổi chính xác `m²` ↔ `ha`, tính toán mật độ cây trồng.
   - **Geofencing (`geo_fence_service.dart` & `005_nfc_security_and_geofence.sql`):** Kiểm tra khoảng cách Haversine giữa vị trí quét/ghi nhật ký và ranh giới trang trại.
2. **Định Danh NFC RFID 1-Cây-1-Thẻ (Gallagher / NTAG213 5 Lớp):**
   - Lớp 1: Ràng buộc duy nhất `nfc_uid` ↔ `tree_code` trên DB (`004`, `005`, `007`).
   - Lớp 2: Ký chữ ký **HMAC-SHA256** chống giả mạo payload thẻ (`NFC_HMAC_SECRET`).
   - Lớp 3: Bộ đếm chống sao chép (**Anti-clone Rolling/Scan Counter**).
   - Lớp 4: Geofence verify khi chạm thẻ ngoài vườn.
   - Lớp 5: Khóa cập nhật GPS công khai (`403 PUBLIC_GPS_UPDATE_LOCKED`) bảo vệ bản đồ gốc cây.
3. **Tuân Thủ VietGAP, PHI Quarantine & Carbon MRV:**
   - Tự động tính `safe_harvest_date = log_date + phi_days`, **khóa cưỡng chế nút Thu Hoạch** nếu chưa hết hạn cách ly thuốc BVTV.
   - Sinh mã lô nông sản chuẩn xuất khẩu **`PUC-YYYYMMDD-Code`**.
   - Ước tính hấp thụ Carbon (**Carbon MRV IPCC Tier-2**) & Nhật ký truy xuất công khai QR (`/plant/:slug`, bóc tách giá vốn/bí mật kinh doanh).
4. **Khí Tượng Nông Nghiệp (`weatherService.js`):**
   - Dự báo vệ tinh 24h (**Open-Meteo**), tính chỉ số bốc thoát hơi nước **ET0**, đánh giá khung giờ vàng/không an toàn để phun thuốc BVTV.

---

## 2. Bảng Trạng Thái Phân Khúc 06 (Đã Làm vs Chưa Làm)

| Hạng mục | Trạng thái | Chi tiết thực tế & Bằng chứng |
| :--- | :---: | :--- |
| Mapbox GL v3 + Polygon + Chaikin contour + Farm Area Audit (`m²`/`ha`) | ✅ Đã xong | `routes/gis.js`, `routes/farms.js`, Suites `02`, `22`, `32` |
| Định danh 1-Cây-1-Thẻ NFC NTAG213 5 lớp + HMAC-SHA256 + Anti-clone | ✅ Đã xong | `nfcSecurityService.js`, `routes/plants/nfc.routes.js`, Suites `11`, `12` |
| Khóa an toàn cách ly thuốc BVTV (PHI Quarantine) + Mã lô `PUC-YYYYMMDD-Code` | ✅ Đã xong | `routes/plants/media-logs.routes.js`, Suite `05` |
| Thời tiết Open-Meteo 24h + ET0 + Khuyến nghị phun thuốc | ✅ Đã xong | `weatherService.js`, Suite `10` |
| Carbon MRV IPCC Tier-2 + Public QR Traceability + Ẩn giá vốn | ✅ Đã xong | `routes/plants/public.routes.js`, `public/js/plant*.js` |
| **Đấu nối phần cứng IoT thực địa (MQTT Broker / LoRaWAN / ESP32-MCU)** | ⏳ Chưa làm | Đã có REST ingestion (`routes/devices.js`, Suite `14`) và bảng `devices`, nhưng chưa có MQTT broker thực chiến hoặc firmware gateway ESP32/LoRaWAN kết nối cảm biến độ ẩm đất/EC/pH ngoài vườn |
| **Native GPS ngoài thực địa trên Flutter App** | ⏳ Chưa gắn driver | Xem chi tiết ở Phân khúc 05 (`geolocator` chưa thêm vào `pubspec.yaml`) |
| **Offline Map Vector Tiles cho vườn mất sóng hoàn toàn** | ⏳ Chưa làm | Mapbox / WebView map hiện cần mạng khi tải tile mới |
| **Liên thông Webhook/API với Cổng Truy Xuất Quốc Gia (GS1 / VNPT Check)** | ⏳ Chưa làm | Dữ liệu chuẩn hóa nội bộ sẵn sàng (`DID` / `PUC` code), chưa nối API đối tác quốc gia |

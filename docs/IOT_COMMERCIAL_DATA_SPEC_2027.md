# Đặc tả Thương mại hóa Dữ liệu IoT Nông nghiệp (2027+) — Giai đoạn 4

**Mục tiêu:** Chuẩn bị hạ tầng chất lượng dữ liệu (*Quality Control*) và ẩn danh địa lý (*K-Anonymity*) ngay trên bảng `public.iot_telemetry_partitioned` theo nguyên tắc `/ponytail` — không xây sàn giao dịch/thanh toán dư thừa trước khi mở thương mại.

---

## 1. Chuẩn Chất lượng Dữ liệu (WMO / ISO 19157 `qc_flag`)
| Giá trị `qc_flag` | Ý nghĩa | Quy tắc gán tự động (`iot.commercial.qc.js`) |
| :---: | --- | --- |
| `1` | **GOOD** | Giá trị nằm trong ngưỡng vật lý cảm biến (`temperature_c`, `air_humidity`, `soil_moisture_10cm`, `soil_ph`, `ec_ms_cm`, `rainfall_mm`). |
| `2` | **SUSPECT** | Số liệu hợp lệ về kiểu nhưng lệch bất thường (`\|value\| > 1e6`) đối với metric tùy biến. |
| `3` | **BAD** | Ngoài ngưỡng vật lý thực tế (VD: ẩm đất `< 0` hoặc `> 100`, pH `< 2.5` hoặc `> 10.5`). |
| `9` | **MISSING** | Giá trị `null`, rỗng hoặc `NaN` / `Infinity`. |

---

## 2. Ẩn danh Lưới Vùng (`region_grid_id`) & K-Anonymity (`k >= 3`)
- **Lưới địa lý ~5.5 km (`0.05°`):** `quantizeToRegionGrid(lat, lng, 0.05, 'VN')` làm tròn xuống theo bội `0.05°` → định danh `VN-G5KM-<lat>_<lng>`, tuyệt đối **không lưu tọa độ WGS-84 chính xác hoặc `farm_id`** vào tập dữ liệu đầu ra thương mại.
- **Quyền đồng thuận Opt-In (`commercial_consent`):** Mặc định `false` trên mọi bản ghi telemetry. Chỉ dữ liệu từ nông trại đã ký thỏa thuận chia sẻ (`commercial_consent = true`) mới được đưa vào view tổng hợp.
- **View thương mại hóa `public.v_iot_regional_commercial_2027`:**
  - Lọc `WHERE qc_flag = 1 AND commercial_consent = true AND region_grid_id IS NOT NULL`.
  - Gom nhóm theo `(region_grid_id, metric_key, date_trunc('hour', recorded_at))`.
  - Chặn tái định danh ngược bằng **`HAVING COUNT(DISTINCT farm_id) >= 3`** (chỉ xuất ô lưới có từ 3 trang trại độc lập trở lên trong cùng khung giờ).

---

## 3. Áp dụng Dual-DB (NAS PostgreSQL ↔ Supabase Cloud)
- Migration thuần PostgreSQL: `backend/db/migrations/029_iot_telemetry_qc_grid_commercial_2027.sql`.
- Partial Index `idx_iot_telemetry_commercial_grid` chỉ lập chỉ mục trên các bản ghi sạch có `qc_flag = 1 AND commercial_consent = true`, giúp chi phí lưu trữ/index lúc chưa mở bán gần như bằng `0`.

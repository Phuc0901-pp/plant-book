# 🌱 PHÂN KHÚC 03: TRỢ LÝ AI NÔNG HỌC BÉ MẦM v3 (ISO/IEC 42001 & OWASP LLM TOP 10)
> **Phạm vi:** `backend/services/beMamAgentEngine.js`, `beMamAgentTools.js`, `aiAgentSecurity.js`, `backend/routes/ai.js`, `ai_training.js`, Web `ai-training.js` & `mascot-chibi.js`, Mobile `ai_chat_page.dart`  
> **Trạng thái tổng quan:** 🟢 Enterprise v3 hoạt động hoàn chỉnh trên Backend & Web · 🟡 Mobile đã hỗ trợ Chat Markdown + History/Context

---

## 1. Kiến Trúc AI Agent Bé Mầm v3

1. **Engine Điều Phối (`beMamAgentEngine.js`):**
   - Sử dụng **Native Gemini Function Calling** theo vòng lặp ReAct nhiều bước.
   - Quy trình **vấn đáp 3 bước (Diagnostic Triage)** cho các câu hỏi bệnh cây/chăm sóc trước khi kê đơn phân/thuốc.
   - **L0 Semantic/Exact Cache** giảm độ trễ và chi phí token cho câu hỏi lặp lại.
   - **Resilience Patterns:** Tích hợp **RateLimiter + Bulkhead + CircuitBreaker** để không làm treo Express Server nếu API Gemini chậm hoặc quá tải.
2. **Hệ Sinh Thái Tools (`beMamAgentTools.js` — 7 nhóm công cụ thực thi DB/Realtime):**
   - Tra cứu thông tin vườn, lô, cá thể cây trồng theo `farm_id` / `tree_code` (tuân thủ RBAC scope).
   - Tra cứu tồn kho vật tư nông nghiệp (`farm_supplies`) & giá/lịch sử sử dụng.
   - Kiểm tra trạng thái cách ly thuốc BVTV (**PHI Quarantine**) đang hiệu lực.
   - Lấy dữ liệu thời tiết vệ tinh 24h & chỉ số **ET0** (`weatherService.js`) để tư vấn lịch phun/tưới.
   - Tính toán liều lượng pha thuốc / bón phân theo diện tích (`Calculator`).
   - Truy vấn **Knowledge Base Bách khoa nông học** (`006_ai_training_and_knowledge_base.sql`, `013_be_mam_agent_encyclopedia_seed.sql`).
3. **Lá Chắn Bảo Mật AI (`aiAgentSecurity.js` — OWASP LLM Top 10 & ISO/IEC 42001):**
   - **PII Redaction:** Ẩn số điện thoại, email, tên tài khoản, token nội bộ trước khi gửi prompt ra LLM.
   - **Indirect Prompt-Injection Sanitizer:** Lọc mã độc/chỉ thị giả mạo nằm trong dữ liệu người dùng hoặc tên cây/ghi chú vườn.
   - **DLP Output Leak Scanner:** Chặn LLM làm lộ secret key, chuỗi kết nối DB hoặc dữ liệu trang trại khác.
   - **Payload Encryption:** Mã hóa nội dung hội thoại/audit nhạy cảm bằng **AES-256-GCM**.
   - **Biosecurity & PHI Post-Verifier:** Hậu kiểm câu trả lời AI để chắc chắn không khuyến nghị thu hoạch khi còn hạn PHI hoặc dùng hoạt chất cấm.
4. **AI Training Studio (`routes/ai_training.js` + `frontend/admin/js/ai-training.js`):**
   - Admin có giao diện quản trị tri thức nông học, rule phản hồi, lịch sử huấn luyện và audit chất lượng AI.

---

## 2. Bảng Trạng Thái Phân Khúc 03 (Đã Làm vs Chưa Làm)

| Hạng mục | Trạng thái | Chi tiết thực tế & Bằng chứng |
| :--- | :---: | :--- |
| Native Gemini Function Calling (`7` tools DB/Kho/Thời tiết/PHI/KB) | ✅ Đã xong | `beMamAgentEngine.js`, `beMamAgentTools.js`, kiểm định Suites `24` & `31` |
| Bảo mật LLM: PII Redaction, Prompt-Injection Sanitizer, DLP Scanner, AES-256-GCM | ✅ Đã xong | `aiAgentSecurity.js`, kiểm định Suites `13`, `24`, `31` |
| Biosecurity / PHI Post-Verifier + RateLimiter + Bulkhead + CircuitBreaker + L0 Cache | ✅ Đã xong | Đã verify trong Suite `31` (`31_enterprise_ai_agent_v3.test.js`) |
| Admin AI Training Studio & Encyclopedia Seed (`006`, `013`) | ✅ Đã xong | Có route & UI Admin quản trị kho tri thức Bé Mầm |
| Web Mascot Chibi + Generative UI Cards + Smart Suggestions | ✅ Đã xong | Tích hợp cùng U460 Gooey Radial Menu trên User & Admin Web |
| Mobile AI Chat (`ai_chat_page.dart`) — Markdown + History + Plant/Farm Context | ✅ Đã xong | Đã thêm `SimpleMarkdownText`, đồng bộ ngữ cảnh từ `AppStateStore` (`7079e46`) |
| **Mobile Multimodal Vision (chụp/gửi ảnh bệnh cây cho Bé Mầm qua Flutter)** | ⏳ Chưa làm | Mobile `ai_chat_page.dart` hiện chỉ gửi text prompt; chưa truyền ảnh từ camera/gallery lên Gemini Vision endpoint như hướng chẩn đoán hình ảnh |
| **Nâng cấp RAG Vector Search (`pgvector`) cho Knowledge Base** | ⏳ Chưa làm | Hiện truy vấn kho tri thức bằng SQL/keyword matching; chưa sinh embedding vector để tìm ngữ nghĩa nâng cao |
| **LLM Automated Evaluation Pipeline (Golden Q&A Benchmark trên CI)** | ⏳ Chưa làm | Mới test kiến trúc, security guard và mocking tool calls trong Suite `24` & `31`; chưa chạy chấm điểm độ chính xác nông học tự động bằng dataset thực trên CI |
| **Voice TTS/STT hai chiều tiếng Việt cho nông dân ngoài vườn** | ⏳ Làm một phần | `pubspec.yaml` đã có `speech_to_text: ^7.0.0`, chưa hoàn thiện hội thoại rảnh tay full-duplex kèm đọc phản hồi TTS cho Bé Mầm |

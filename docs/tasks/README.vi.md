# Tasks: Campus context & grounding hardening (2026-12-24)

Xuất phát từ điều tra sự cố "không set được campus active Bình Lợi Trung" trong conversation Chatwoot `ce504d58-5dcb-4ec7-890f-1aaaa335074c` (xem `docs/operations/CAMPUS_KNOWLEDGE_SCOPE_FINDINGS_2026-12-24.vi.md` cho phần điều tra liên quan trước đó cùng ngày). 4 task dưới đây độc lập nhưng chạm chung 2 package: `app-plugin-knowledge-tools`, `app-plugin-chatwoot-bridge`, và cấu hình AI employee `ai_assistant_service`.

| # | Task | File |
|---|---|---|
| 1 | Auto-select campus không hardcode từ khóa, chịu được lỗi chính tả/dấu | [TASK_01_CAMPUS_AUTOSELECT_NO_HARDCODE.vi.md](TASK_01_CAMPUS_AUTOSELECT_NO_HARDCODE.vi.md) |
| 2 | Lịch sử thay đổi active campus (old → new, gắn message) | [TASK_02_CAMPUS_CONTEXT_HISTORY.vi.md](TASK_02_CAMPUS_CONTEXT_HISTORY.vi.md) |
| 3 | Đóng lỗ hổng scope-leak của `dataSourceQuery` + luôn trả đủ field qua tool scoped mới | [TASK_03_SCOPED_CAMPUS_PROFILE_TOOL.vi.md](TASK_03_SCOPED_CAMPUS_PROFILE_TOOL.vi.md) |
| 4 | Prompt bắt buộc tra cứu trước khi từ chối + cấm so sánh cơ sở/trường ngoài | [TASK_04_PROMPT_GROUNDING_AND_SCOPE_RULES.vi.md](TASK_04_PROMPT_GROUNDING_AND_SCOPE_RULES.vi.md) |

**Lưu ý quan trọng phát hiện khi viết task 3:** báo cáo `CAMPUS_KNOWLEDGE_SCOPE_FINDINGS_2026-12-24.vi.md` (cùng ngày, trước đó) đã ghi nhận một lỗ hổng **nghiêm trọng hơn** yêu cầu gốc của người dùng ("dataSourceQuery lấy chưa đủ field"): `dataSourceQuery` không chỉ thiếu field mà còn **bỏ qua hoàn toàn ranh giới `allowedCampusIds` của integration**, cho phép agent trả lời thông tin của một campus ngoài phạm vi được phép tư vấn. Giải pháp đã đề xuất trong báo cáo đó (`getActiveScopeProfile`, gỡ `data-query`/`data-metadata`) **chưa từng được commit** — code mẫu chỉ còn lại trong docs, không có trong `plugin.ts` hiện tại (đã xác minh bằng `git log -S` trên toàn bộ lịch sử). Task 3 dưới đây kế thừa đúng hướng giải pháp đó thay vì chỉ "yêu cầu model lấy đủ field", vì nếu chỉ sửa prompt để lấy đủ field mà không đóng scope-leak, mức độ rò rỉ dữ liệu ngoài phạm vi sẽ **tăng lên** (rò nhiều field hơn thay vì ít field hơn).

Thứ tự triển khai: 1 → 2 → 3 → 4 (task 3 và 4 cùng sửa `default_prompt`, áp dụng gộp một lần ở bước 4 để tránh ghi đè nhau).

## Tasks: Human handoff & PII redaction (2026-12-25)

Xuất phát từ `docs/raw.md` (2 note của user). Chỉ nghiên cứu và tạo task theo đúng yêu cầu gốc; chưa code hay commit.

| # | Task | File |
|---|---|---|
| 5 | Handoff cho nhân viên Chatwoot khi khách hỏi về campus ngoài phạm vi (tận dụng đúng `OUT_OF_SCOPE` đã có từ Task 1) | [TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md](TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md) |
| 6 | Ẩn PII (số điện thoại, email) khỏi LLM bằng shortcode, phục hồi giá trị thật khi trả lời | [TASK_06_PII_SHORTCODE_REDACTION.vi.md](TASK_06_PII_SHORTCODE_REDACTION.vi.md) |

Task 5 phụ thuộc trực tiếp vào cơ chế `autoSelectExplicitCampus`/`OUT_OF_SCOPE` của Task 1 (đã triển khai) nên không cần sửa lại phần match campus — chỉ thêm nhánh xử lý sau khi có kết quả. Task 5 có 3 điểm cần user xác nhận trước khi code (id team Chatwoot nhận handoff, cơ chế "trả lại AI" sau handoff, path API Chatwoot chính xác theo version đang chạy) — xem mục "Mở" trong file. Task 6 độc lập với Task 5, có thể triển khai song song.

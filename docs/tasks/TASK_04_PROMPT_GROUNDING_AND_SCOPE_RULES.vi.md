# Task 4 — Bắt buộc tra cứu trước khi từ chối + cấm so sánh cơ sở/trường ngoài

**Nơi áp dụng:** `ai_employees.ai_assistant_service.default_prompt` / `knowledge_base_prompt` (data, áp dụng cùng một lần PATCH với Task 3)

## Hiện trạng

`default_prompt` hiện tại ("Answer only from successful tool results returned in the current turn... If the evidence is insufficient, give only: ...") đúng tinh thần chỉ trả lời từ evidence, nhưng **không bắt buộc** model phải thử gọi tool trong lượt hiện tại trước khi kết luận "không có thông tin". Quan sát thực tế trong conversation `ce504d58-...`: sau một chuỗi câu hỏi trả về "chưa có thông tin", 2 lượt cuối cùng (kể cả lúc `active_campus_id` đã đúng là Bình Lợi Trung) model **không hề gọi** `search_native_knowledge` nữa — trả thẳng câu từ chối mẫu. Framework native không có cơ chế ép buộc tool-call (đã kiểm tra `agent-service-factory.js`/`context.js`: không có `tool_choice`/forced-call nào); `autoCall: true` trong `skillSettings` chỉ nghĩa là tool được tự động cho phép, không phải tự động bị gọi.

Ngoài ra, hiện không có nguyên tắc tường minh nào cấm so sánh giữa các cơ sở hoặc với trường ngoài hệ thống. Việc câu `"so sánh cơ sở vật chất giữa vĩnh hội và hiệp bình"` bị từ chối trong thực tế chỉ là **tác dụng phụ** của cơ chế AMBIGUOUS (2 campus khớp → không chọn được context) — không phải một chủ đích được viết ra, nên không đảm bảo luôn đúng trong mọi tình huống (ví dụ nếu sau này model tự gọi `search_native_knowledge` riêng cho từng cơ sở rồi tự so sánh trong câu trả lời, không gì ngăn được).

## Goal

- Với mọi câu hỏi có thể liên quan org/brand/campus hoặc FAQ, model phải thử tra cứu (tool tương ứng) **trong lượt hiện tại** trước khi kết luận thiếu thông tin — không được suy ra từ việc các lượt trước đã từng trả "chưa có thông tin" cho câu hỏi tương tự.
- Model không bao giờ so sánh cơ sở đang tư vấn với một cơ sở khác trong hệ thống, hay với bất kỳ trường/đối thủ nào bên ngoài — kể cả khi khách chủ động yêu cầu.
- Evidence dùng cho mỗi câu trả lời vẫn truy vết được (đã đạt một phần qua `ai_tool_messages` sẵn có + Task 2's history log; không cần thêm cơ chế lưu trữ mới).

## Solution (ngắn gọn)

Bổ sung vào `default_prompt` các mệnh đề sau (giữ nguyên phần hiện có):

- "Before concluding information is unavailable, you must attempt the relevant tool call in the current turn (`get_active_scope_profile` for campus/brand/organization facts, `search_native_knowledge` for FAQ/policy). A prior turn's refusal for a similar question is never grounds to skip trying again this turn."
- "Never compare the active campus with another campus in the system, nor with any outside/competitor school — no rankings, no relative judgments, even if the customer insists. Answer strictly within the verified knowledge already retrieved for the active campus only."

Áp dụng cùng một lệnh PATCH với Task 3 (tránh 2 PATCH riêng ghi đè nhau trên cùng field `default_prompt`).

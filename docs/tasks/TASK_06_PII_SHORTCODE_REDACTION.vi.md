**Đã triển khai (2026-12-25):** `packages/app-plugin-chatwoot-bridge/server/pii-redaction.ts` (+ test `tests/chatwoot-bridge-pii-redaction.test.ts`, 6 case), wired vào `execute.ts` đúng điểm chèn mô tả bên dưới; prompt `ai_assistant_service.about` đã thêm quy tắc về shortcode token (mục 9).

# Task 6 — Ẩn thông tin cá nhân khỏi LLM bằng shortcode, phục hồi khi trả lời

**Package:** `app-plugin-chatwoot-bridge` (tiện ích redact/rehydrate, tái dùng `secret-crypto.ts`), `workflows/chatwoot-ai-response/server/execute.ts` (điểm chèn redact trước `agent.invoke`, rehydrate sau khi có `content`), AI employee `ai_assistant_service` prompt (giải thích token cho model)

Nguồn: `docs/raw.md` (note của user, 2026-12-25): "các thông tin cá nhân thì lưu lại trong database và không gửi lên LLM, thay thế bằng các shortcode, khi trả lời nếu cần thì sẽ replace shortcode thành các thông tin thật."

## Hiện trạng

Dữ liệu duy nhất đi từ khách hàng tới LLM hiện nay là nguyên văn tin nhắn Chatwoot: `execute.ts:189` đưa thẳng `String(contentInput ?? '')` (chính là `payload.content` lấy từ webhook, không qua bất kỳ xử lý nào) vào `agent.invoke({ userMessages: [{ role: 'user', content: { type: 'text', content: ... } }] })`. Đã `grep` xác nhận không có bước masking/redaction/PII nào tồn tại ở `app-plugin-chatwoot-bridge` hay `workflows/chatwoot-ai-response`. Khách hàng gõ tự do nên tin nhắn có thể chứa số điện thoại, email, CCCD/CMND do chính khách chủ động cung cấp (ví dụ: "em tên Tín, sđt 0901234567, muốn hỏi lớp cho bé") — toàn bộ đi thẳng tới provider LLM bên ngoài (OpenAI/Anthropic/...), và (theo cấu trúc hiện có) cũng được framework `@nocobase/app-plugin-ai-employee` lưu lại trong lịch sử hội thoại (`ai_messages`) để dựng lại context cho các turn sau — nghĩa là nếu không xử lý tại đúng điểm này, PII vừa rò ra ngoài LLM provider, vừa tồn tại nguyên văn trong lịch sử được replay lại ở mọi turn kế tiếp.

`socialEvents.content` (`app-plugin-chatwoot-bridge/database/migrations/202612220001_create_chatwoot_bridge.ts:28`) đã lưu nguyên văn tin nhắn gốc trong DB ứng dụng — cột DB thông thường, không đi qua LLM nào — nên bản thân việc "lưu lại trong database" cho mục đích vận hành/audit **đã có sẵn**; phần còn thiếu đúng như note của user là: không gửi bản PII thật lên LLM, và có khả năng phục hồi lại giá trị thật khi model cần nhắc lại nó trong câu trả lời.

Dự án đã có sẵn tiện ích mã hoá đối xứng dùng cho secret (`app-plugin-chatwoot-bridge/server/secret-crypto.ts`: `encryptSecret`/`decryptSecret`, AES-256-GCM) — nên tái dùng cho việc lưu giá trị PII thật nếu cần lưu trữ có mã hoá, thay vì viết thêm một cơ chế crypto riêng.

## Goal

- Văn bản khách hàng gõ, trước khi tới bất kỳ lời gọi LLM nào (bao gồm cả lịch sử được lưu lại để replay cho các turn sau), không còn chứa nguyên văn các loại PII có thể nhận diện đáng tin cậy bằng pattern cấu trúc (số điện thoại, email) — các vùng này được thay bằng shortcode dạng `[PHONE_1]`, `[EMAIL_1]`, ...
- Giá trị thật đằng sau mỗi shortcode được giữ lại đủ lâu trong phạm vi xử lý turn đó để phục hồi đúng vào câu trả lời cuối cùng gửi cho khách, nếu model có nhắc lại token đó (ví dụ xác nhận lại số điện thoại).
- Không hardcode danh sách tên riêng/từ khoá để "đoán" PII dạng tự do (họ tên, địa chỉ) — các loại này không có pattern cấu trúc đáng tin cậy; task này nêu rõ giới hạn thay vì giả vờ giải quyết bằng một từ điển tên cố định (sẽ vi phạm đúng nguyên tắc "không hardcode" nặng hơn).

## Solution (ngắn gọn)

- Tiện ích mới `redactPii(text): { redacted: string; tokens: Map<string, string> }` trong `app-plugin-chatwoot-bridge` (ví dụ `server/pii-redaction.ts`):
  - Pattern cấu trúc, không mang nghĩa nghiệp vụ (khác bản chất với danh sách từ khoá tiếng Việt đã gỡ ở Task 1 cũ): regex số điện thoại Việt Nam (`(?:\+84|0)(?:3|5|7|8|9)\d{8}`) và email (RFC-lite). Mỗi match → thay bằng `[PHONE_n]`/`[EMAIL_n]` tăng dần, lưu `token -> giá trị thật` vào `tokens` (Map, chỉ tồn tại trong bộ nhớ của lượt xử lý hiện tại).
  - Hàm đối xứng `rehydratePii(text, tokens): string` — thay mọi `[PHONE_n]`/`[EMAIL_n]` xuất hiện trong text bằng giá trị thật tương ứng từ `tokens`; token không khớp map nào thì giữ nguyên (an toàn khi model bịa token không tồn tại).
- **`execute.ts`**: ngay trước khi dựng `userMessages` (dòng ~188), gọi `const { redacted, tokens } = redactPii(String(contentInput ?? ''))`, dùng `redacted` thay cho `contentInput` khi gọi `agent.invoke`. Sau khi có `content` (câu trả lời thô của model, dòng ~194-207), gọi `content = rehydratePii(content, tokens)` **trước khi** gửi outbound Chatwoot (dòng ~229) và trước khi `persist({ aiResponse: content, ... })` — `socialEvents.aiResponse` lưu đúng bản thật đã gửi cho khách, phục vụ audit, không ảnh hưởng gì vì cột này không đi qua LLM.
- Vì `userMessages` chỉ chứa đúng bản `redacted`, và framework tự lưu lại đúng nội dung được truyền vào làm lịch sử hội thoại (`ai_messages`), lịch sử replay cho các turn sau cũng tự động không còn PII thật — không cần sửa gì thêm ở tầng framework.
- Cập nhật nhỏ vào prompt (`about`/`default_prompt` của `ai_assistant_service`, áp dụng cùng đợt với các prompt khác nếu có): giải thích model có thể thấy token dạng `[PHONE_1]`/`[EMAIL_1]` thay cho thông tin cá nhân thật; nếu cần nhắc lại giá trị đó cho khách (ví dụ xác nhận số điện thoại), chèn nguyên văn token đó vào câu trả lời — hệ thống sẽ tự thay bằng giá trị thật; không bao giờ hỏi lại khách "token đó nghĩa là gì".
- Test mới cho `redactPii`/`rehydratePii` (số điện thoại/email đơn, nhiều giá trị trong một câu, token giả không khớp map) và một test tích hợp ở mức `execute.ts`-style (fake `agent.invoke` trả về câu có chứa token) xác nhận bản gửi Chatwoot là bản đã phục hồi.

## Giới hạn đã biết / không thuộc phạm vi task này

- Họ tên và địa chỉ tự do: không có pattern cấu trúc đáng tin cậy để redact bằng regex mà không hardcode một từ điển tên riêng (chính nó là một dạng hardcode tệ hơn, lại không đầy đủ với tên ngoài danh sách). Nếu nghiệp vụ thực sự cần che cả tên/địa chỉ, hướng khả thi là một mô hình NER (nhận dạng thực thể) riêng — ngoài phạm vi nghiên cứu/triển khai của task này, cần quyết định riêng vì phát sinh thêm một lời gọi model/chi phí mỗi turn.
- Tin nhắn đã xử lý **trước** khi tính năng này triển khai (lịch sử cũ trong `ai_messages`) không được hồi tố làm sạch — chỉ áp dụng cho các turn từ thời điểm triển khai trở đi, giống cách các migration trong dự án không hồi tố dữ liệu cũ.

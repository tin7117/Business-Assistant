# Task 1 — Auto-select campus không hardcode từ khóa, chịu lỗi chính tả/dấu

**Package:** `src/nocobase/packages/app-plugin-knowledge-tools/server/plugin.ts`
**Hàm liên quan:** `autoSelectExplicitCampus` (dòng 299-333)

## Hiện trạng

`autoSelectExplicitCampus` chạy tự động trước mỗi lượt agent (gọi từ `workflows/chatwoot-ai-response/server/execute.ts:153-159`, không qua model), quyết định có nên đổi `activeCampusId` của conversation hay không, dựa trên text thô của tin nhắn khách.

Hai vấn đề cụ thể, phát hiện khi điều tra conversation `ce504d58-...`:

1. **Không chịu được lỗi chính tả/dấu.** Khách gõ `"cơ sở bình lợi trưng có gì nổi bậc"` (lỗi chính tả: "trưng" thay vì tên thật "Trung"). Việc so khớp hiện tại là substring/regex chính xác (`text.includes(candidate)` ở dòng 310-313), nên không có campus nào khớp → `NO_MATCH`. Theo logic hàm, `NO_MATCH` **không đổi** `activeCampusId` — context âm thầm giữ nguyên giá trị cũ (Vĩnh Hội, chọn từ câu trước đó), khiến `search_native_knowledge` tiếp tục trả lời sai phạm vi mà không có cảnh báo nào. Đã verify bằng Node: `"...trưng...".includes("bình lợi trung")` → `false`.
2. **Dòng 301 hardcode một danh sách từ khóa tiếng Việt** (`bao nhiêu|mấy|danh sách|liệt kê|so sánh|khu vực|ở đâu`) để đoán "đây là câu hỏi chung chung, đừng đổi context" — vi phạm nguyên tắc "không hardcode" của dự án. Tệ hơn, do JS `\b` chỉ nhận ASCII là word-character, cụm có dấu như "ở đâu" **không khớp** được regex loại trừ này (verify bằng Node: match = `false`) — tức hàng rào này vốn đã không hoạt động như ý định với tiếng Việt có dấu.

Mô phỏng lại toàn bộ 24 tin nhắn thật của conversation với thuật toán chuẩn hoá (NFD + xoá dấu kết hợp + gộp khoảng trắng) thay cho blacklist cho thấy: logic đếm số campus khớp (`allMatches.length`: 0 → không đổi, 1 → chọn, ≥2 → AMBIGUOUS không đổi) **tự nó đã đủ** để bảo vệ mọi câu hỏi chung/so sánh/liệt kê trong dữ liệu thật — blacklist chưa từng thực sự cần thiết trong toàn bộ conversation này.

## Goal

- Sửa đúng lỗi gốc: một lỗi chính tả/dấu phổ biến của tên campus không được làm "kẹt" active campus ở giá trị cũ một cách im lặng.
- Xoá hoàn toàn danh sách từ khóa hardcode; không thay bằng một config/danh sách từ khóa nào khác (đúng yêu cầu: không hardcode, không cần config từ khóa).
- Không đổi hành vi bảo vệ câu hỏi chung/so sánh/liệt kê (vẫn phải không mutate khi 0 hoặc ≥2 campus khớp).

## Solution (ngắn gọn)

- Thêm hàm `normalizeForMatch(s)`: Unicode NFD → xoá mọi combining mark (`\u0300-\u036f`, bắt cả dấu thanh và dấu móc/trăng) → `đ/Đ` → `d` → gộp khoảng trắng liên tiếp → lowercase.
- Áp dụng `normalizeForMatch` lên cả text tin nhắn và từng `campus.name`/`campus.code` trước khi so khớp (thay cho so khớp thô ở dòng 310-313); giữ nguyên kỹ thuật word-boundary bằng regex dựng động từ giá trị đã chuẩn hoá (không phải hardcode — vẫn là dữ liệu từ DB).
- Xoá dòng 301 (regex loại trừ) — không thay thế bằng cơ chế nào khác; dựa hoàn toàn vào `allMatches.length !== 1` đã có sẵn để quyết định mutate hay không.
- Test mới trong `tests/`: lặp lại chính xác 2 tình huống đã quan sát — lỗi chính tả chọn đúng campus; câu so sánh 2 campus vẫn không mutate.

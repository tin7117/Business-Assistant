# R3-A — Organization Structure Context Runtime Evidence

Ngày kiểm tra: 2026-12-22

## Kết luận

`ROOT_CAUSE_CONFIRMED`: `ai_assistant_service` chỉ được cấp `search_native_knowledge`. Vì vậy câu hỏi về số lượng cơ sở không có native tool để truy vấn `campuses`; AI đã trả lời fail-closed đúng theo system prompt.

NocoBase runtime đã cung cấp các native read-only tools phù hợp:

- `getCollectionNames`
- `getCollectionMetadata`
- `dataSourceCounting`
- `dataSourceQuery`

Các tool này dùng cùng authorization/data scope native của execution principal; không nhận identity override và không cần custom Organization tool.

## Evidence dữ liệu

Truy vấn PostgreSQL runtime `nocobase_v3` cho thấy:

- Organization: `Busy Bees` (id 1)
- Brand: `Small Wonder` (id 1)
- Campuses thuộc Brand: 8
- Không hardcode kết quả vào source.

Trace gần nhất của câu hỏi `trường mình có mấy cơ sở?` trước thay đổi:

- `social_events.id=22`
- `status=completed`
- response là fallback “chưa có thông tin...”
- các bản ghi `ai_tool_messages` gần đó chỉ có `search_native_knowledge`; không có `dataSourceCounting` hoặc `dataSourceQuery`.

## Thay đổi

Đã bật cho `ai_assistant_service` đúng 5 tool cần thiết, chỉ gồm read-only:

1. `search_native_knowledge`
2. `getCollectionNames`
3. `getCollectionMetadata`
4. `dataSourceCounting`
5. `dataSourceQuery`

Đã cập nhật bootstrap source tại:

`src/nocobase/packages/app-plugin-knowledge-tools/server/plugin.ts`

System prompt yêu cầu dùng `dataSourceCounting`/`dataSourceQuery` cho Organization Structure, không suy đoán, không nhận ID hoặc thay đổi scope từ LLM; Knowledge vẫn đi qua `search_native_knowledge` riêng.

## Runtime status

- Cấu hình runtime PATCH đã thành công và đọc lại xác nhận đủ 5 tool.
- `search_native_knowledge` vẫn giữ nguyên authorization resolver và Space binding.
- Không thay đổi schema, dữ liệu Knowledge, Chatwoot routing hoặc outbound guard.
- Chưa đánh dấu E2E câu hỏi Organization là PASS cho tới khi có một message mới và trace native tool tương ứng.

## UAT cần thực hiện

Gửi lần lượt qua integration hiện tại:

1. `Trường có bao nhiêu cơ sở?` — kỳ vọng gọi `dataSourceCounting` trên `campuses` và trả số lượng được phép.
2. `Các cơ sở nằm ở đâu?` — kỳ vọng gọi `dataSourceQuery` trên `campuses` và liệt kê dữ liệu được phép.
3. Một câu hỏi FAQ — kỳ vọng vẫn gọi `search_native_knowledge`, không dùng data tool thay thế.

Kiểm tra `ai_tool_messages` sau mỗi lượt: tên tool, status, kết quả và correlation với `social_events`. Nếu không có native tool trace, không coi là đạt.

## Giới hạn còn lại

Integration hiện chưa có trường context tường minh cho Brand/Campus. Do đó chưa thể tuyên bố strict campus-context isolation cho các câu hỏi Organization Structure. Native authorization hiện là ranh giới duy nhất; không bổ sung mapping hoặc ACL engine trong thay đổi này.

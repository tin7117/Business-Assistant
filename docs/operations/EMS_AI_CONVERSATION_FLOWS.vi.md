# Các case và luồng hoạt động của AI Admission Consultant

AI Admission Consultant là tên hiển thị dành cho người dùng cuối. Trong hệ thống, dịch vụ này vẫn được thực thi bởi NocoBase AI Employee.

## 1. Luồng tổng quát

```text
Messenger/Telegram trên EMS
  → EMS webhook
  → Chatwoot Bridge inbound
  → xác thực + resolve Integration
  → social_events idempotency
  → Native Workflow revision
  → active campus/context
  → AI Employee + native tools
  → Knowledge/structured data
  → grounding/handoff decision
  → EMS outbound hoặc handoff
```

Thông tin cá nhân không cần thiết phải được che hoặc loại khỏi log/evidence. Chỉ giữ dữ liệu tối thiểu cho xử lý, phân quyền, handoff và đối soát sự kiện.

## 2. Inbound event

Bridge chuẩn hóa các trường chính:

- account ID
- inbox ID
- conversation ID
- message ID
- message type
- sender/private flags
- content
- integration ID

Message outgoing, bot hoặc private bị bỏ qua theo chính sách inbound.

Mỗi message identity chỉ được chấp nhận một lần. Webhook duplicate hoặc retry không tạo thêm `social_events` và không chạy thêm workflow.

## 3. Chưa có Campus context

Ví dụ khách hỏi:

```text
Trường có những cơ sở nào?
```

Hệ thống có thể dùng structured data để liệt kê các campus active trong phạm vi được phép. Đây là câu hỏi directory/count nên không tự động đổi `activeCampusId`.

Khi khách hỏi Knowledge nhưng chưa có Campus được tin cậy:

```text
Bé có được uống sữa ở trường không?
```

Knowledge tool phải fail-closed:

```text
CAMPUS_SELECTION_REQUIRED
content = []
```

Không được tự chọn campus từ suy luận của LLM hoặc lấy campus cuối cùng của một conversation khác.

## 4. Khách chọn Campus được phép

Ví dụ:

```text
Tôi muốn được tư vấn cơ sở Thạnh Mỹ Tây.
```

Luồng:

1. Backend tìm campus active trong Organization/Brand scope của Integration.
2. Chỉ khi có đúng một candidate và candidate nằm trong `allowedCampusIds` mới chọn.
3. Kiểm tra Campus, Brand và Organization đều active.
4. Ghi `activeCampusId` vào server-owned `chatwoot_conversation_contexts`.
5. Knowledge tool đọc lại context ở mỗi lần gọi.
6. Chỉ tìm Knowledge của Campus hiện tại và các Space cha được phép.

Ví dụ context:

```text
activeCampusId = 5
```

Session AI có thể tiếp tục dùng, nhưng phạm vi Knowledge vẫn phải đọc từ context server hiện tại, không tin history hoặc câu trả lời cũ.

## 5. Khách nêu Campus ngoài scope

Ví dụ Integration chỉ cho phép `[5]`, khách hỏi:

```text
Tư vấn cơ sở Nhà Bè.
```

Nhà Bè có thể tồn tại trong Campus collection nhưng ngoài phạm vi Integration. Luồng đúng:

1. Nhận diện đây là campus active nhưng ngoài scope.
2. Xóa `activeCampusId` cũ nếu có.
3. Không tìm Knowledge Nhà Bè.
4. Không giữ lại Knowledge của campus trước đó.
5. Có thể mời handoff theo chính sách.

Nếu khách hỏi Knowledge ngay sau đó, hệ thống phải trả lời an toàn hoặc `CAMPUS_SELECTION_REQUIRED`, không được sử dụng campus cũ.

## 6. Chuyển từ Campus A sang Campus B

Ví dụ:

```text
Tư vấn Thạnh Mỹ Tây
→ activeCampusId = 5

Tư vấn Bình Lợi Trung
→ activeCampusId = 4
```

Mọi Knowledge call sau lượt thứ hai chỉ được dùng Campus ID 4 và parent Space hợp lệ. Không được giữ kết quả Knowledge từ Campus 5.

Nếu Campus B ngoài scope:

```text
activeCampusId = null
```

Không có fallback về Campus A.

## 7. Directory query không đổi Campus

Các câu hỏi sau không được mutate active campus:

- Trường có bao nhiêu cơ sở?
- Danh sách các cơ sở.
- Các cơ sở ở khu vực nào?
- So sánh Vĩnh Hội và Hiệp Bình.
- Tôi ở Bình Thạnh, có cơ sở nào gần không?

Các câu này có thể trả dữ liệu directory trong scope, nhưng không được dùng kết quả đó để tự set campus.

## 8. Knowledge retrieval

`search_native_knowledge`:

- Đọc `activeCampusId` từ server context tại thời điểm tool call.
- Kiểm tra Campus/Brand/Organization active.
- Đi qua native Knowledge authorization.
- Chỉ trả tài liệu verified, không archived/pending/draft.
- Không lấy sibling Campus Space.
- Trả evidence thực tế như document ID, version, scope và nội dung đã truy xuất.

Nếu không có evidence hợp lệ, AI không được tự bổ sung kiến thức từ model hoặc nguồn ngoài.

## 9. Structured organization data

Các câu hỏi về số lượng/danh sách/thông tin hành chính dùng native data tools khi được cấu hình và cấp quyền:

- `getSkill(data-metadata)`
- `getSkill(data-query)`
- `getCollectionNames`
- `getCollectionMetadata`
- `dataSourceQuery`
- `dataSourceCounting`

Dữ liệu phải lọc theo collection native và actor thực tế. Campus draft/inactive không được tính khi câu hỏi yêu cầu cơ sở đang hoạt động.

Knowledge search và structured data là hai nhánh riêng; một nhánh lỗi không được giả lập kết quả cho nhánh còn lại.

## 10. Handoff

### 10.1 Mời handoff

Khi không thể tư vấn campus ngoài scope hoặc không có evidence, AI có thể trả lời:

```text
Dạ em không có thông tin để tư vấn cơ sở này, anh/chị có muốn gặp nhân viên tư vấn không ạ?
```

Workflow phải lưu:

```text
awaitingHandoffConfirmation = true
```

### 10.2 Khách xác nhận

Khách có thể trả lời tự nhiên như “ok”, “được”, “đồng ý” hoặc câu xác nhận tương đương. AI Employee cần hiểu ngữ cảnh và gọi `confirm_human_handoff(decision=yes)`; không dùng danh sách keyword cứng làm cơ chế duy nhất.

Khi xác nhận:

```text
awaitingHandoffConfirmation = false
aiHandedOff = true
```

Workflow thực hiện handoff Chatwoot nếu outbound/handoff integration đã được bật, đồng thời không tiếp tục tư vấn AI như một câu hỏi mới.

Inbox EMS phải được cấu hình sẵn team nhận handoff. Khi workflow chuyển cuộc trò chuyện, EMS dùng team đã cấu hình cho Inbox để tiếp nhận và assign cho nhân viên theo cơ chế phân công nội bộ. Business Assistant không tự tạo team, không tự chọn nhân viên và không thay thế cơ chế phân công của EMS.

### 10.3 Từ chối handoff

Nếu khách từ chối, tool ghi `decision=no`, xóa trạng thái chờ và AI có thể tiếp tục hỏi khách muốn hỗ trợ nội dung nào trong phạm vi được phép.

## 11. Outbound safety

Outbound mặc định có thể bị tắt bằng server-side flag. Khi tắt:

- Workflow vẫn có thể chạy và ghi execution/evidence.
- Không gửi message ra EMS.
- Không giả lập trạng thái sent.

Khi bật, outbound phải đi qua API token của đúng Integration/account/inbox và lưu delivery result/message ID. Không được gửi trước khi event được claim thành công.

## 12. Các trạng thái cần quan sát

### `social_events`

- `received`
- `processing`
- `completed`
- `failed`
- `handed_off`
- `suppressed_handed_off`
- outbound status `disabled`, `sent`, `suppressed`

### `chatwoot_conversation_contexts`

- `activeCampusId`
- `awaitingHandoffConfirmation`
- `aiHandedOff`
- `pendingSilentHandoff`

### Workflow

Ghi nhận:

- execution ID
- workflow/revision/artifact hash
- actor ID
- session ID
- tool calls/results
- final decision

Không ghi secret, token, nội dung PII hoặc toàn bộ prompt vào log.

Nếu log/evidence cần chứa số điện thoại, email, địa chỉ hoặc thông tin của trẻ, các trường đó phải được mask trước khi ghi nhận hoặc chia sẻ.

## 13. Checklist UAT tổng hợp

1. Messenger incoming → một `social_event`.
2. Telegram incoming → một `social_event`.
3. Duplicate webhook → không tạo event thứ hai.
4. Chọn campus được phép → context được set.
5. Chuyển campus → context đổi theo campus mới.
6. Campus ngoài scope → context bị clear, không truy xuất Knowledge cũ.
7. Knowledge verified → trả evidence đúng Space/document.
8. Knowledge không có evidence → không bịa câu trả lời.
9. Handoff offer → lưu trạng thái chờ xác nhận.
10. Handoff confirmation tự nhiên → gọi confirm và chuyển người thật.
11. Outbound disabled → không có tin nhắn gửi ra EMS.

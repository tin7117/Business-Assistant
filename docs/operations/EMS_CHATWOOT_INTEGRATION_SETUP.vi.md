# Hướng dẫn tích hợp EMS/Chatwoot Custom với AI Admission Consultant

## 1. Phạm vi

AI Admission Consultant là tên sản phẩm hiển thị cho khách hàng; Business Assistant/NocoBase là nền tảng phía sau cung cấp workflow và AI Employee.

EMS là phiên bản custom của Chatwoot nhưng vẫn giữ hai hợp đồng cần thiết:

- Webhook gửi sự kiện message vào Business Assistant.
- API token của account/inbox để NocoBase gửi phản hồi hoặc thực hiện handoff khi được bật.

EMS có thể quản lý nhiều kênh như Messenger, Telegram và Zalo. Tài liệu này hướng dẫn Messenger và Telegram; Zalo dùng cùng mô hình account/inbox/webhook nhưng cần kiểm tra payload riêng của EMS trước khi bật.

## 2. Thông tin cần chuẩn bị

Chuẩn bị cho mỗi integration:

- EMS base URL có thể truy cập từ NocoBase.
- Account ID.
- Inbox ID tương ứng với kênh.
- API token có quyền gửi message trong account/inbox.
- Webhook secret do owner đặt riêng cho integration.
- Organization bắt buộc.
- Brand tùy chọn.
- Danh sách Campus được phép tư vấn, nếu integration không được phép dùng toàn bộ campus.
- AI Employee username đã cấu hình trong NocoBase.
- Team/nhóm nhân viên nhận handoff của Inbox.

API token và webhook secret được nhập trong form Integration của NocoBase. Plugin mã hóa và lưu giá trị trong database; không ghi secret vào log, Git hoặc URL webhook.

## 3. Tạo Integration trong NocoBase

Mở:

```text
/main/chatwoot-integrations
```

Tạo integration với các giá trị:

1. Base URL của EMS.
2. Account ID.
3. Inbox ID.
4. API token.
5. Webhook secret.
6. Organization.
7. Brand nếu muốn giới hạn theo Brand.
8. Allowed Campus IDs, nhập danh sách ID cách nhau bằng dấu phẩy, ví dụ:

```text
1,2,3,4,5
```

9. AI Employee: chọn `ai_assistant_service` hoặc AI Employee đã được owner phê duyệt.
10. Enabled: chỉ bật sau khi test webhook hợp lệ.
11. Handoff team: chọn team EMS sẽ tiếp nhận các cuộc trò chuyện được chuyển cho nhân viên.

Team nhận handoff phải được cấu hình trước trong EMS và gắn với đúng Inbox. Nếu không có team hợp lệ, hãy để outbound/handoff tắt cho đến khi cấu hình xong.

Nếu `allowedCampusIds` chỉ chứa `5`, integration chỉ được tư vấn Campus ID 5. Campus khác vẫn có thể xuất hiện trong dữ liệu directory nếu được phép đọc, nhưng không được dùng Knowledge và không được chọn làm active campus.

## 4. URL webhook

Với runtime có `APP_BASE_PATH=/main`, URL webhook là:

```text
https://<nocobase-public-domain>/main/chatwootBridge:inbound
```

Không tự thêm `/api` nếu runtime hiện tại đang expose route dưới `/main/chatwootBridge:inbound`.

Ví dụ:

```text
https://example.example.com/main/chatwootBridge:inbound
```

Webhook secret phải được cấu hình ở cả EMS và Integration tương ứng trong NocoBase. Không dùng secret của integration khác.

## 5. Tích hợp Messenger

### Trên EMS

1. Tạo hoặc chọn Messenger inbox.
2. Kết nối Facebook Page theo cơ chế của EMS.
3. Xác nhận Messenger inbox có account ID và inbox ID riêng.
4. Trong phần webhook/integration của EMS, thêm:
   - URL: `https://<nocobase-domain>/main/chatwootBridge:inbound`
   - Event: message created/incoming message.
   - Secret/signature theo cơ chế webhook EMS hỗ trợ.
5. Lưu cấu hình và gửi một tin nhắn thử từ Messenger.

### Kỳ vọng

- EMS tạo incoming message trong inbox Messenger.
- EMS gửi webhook tới NocoBase.
- NocoBase xác thực webhook, resolve integration theo account/inbox.
- Một `social_events` được tạo cho message đó.
- Workflow native xử lý event.
- Nếu outbound được bật và AI có quyền trả lời, phản hồi được gửi lại qua API message của EMS.

## 6. Tích hợp Telegram

### Trên EMS

1. Tạo Telegram inbox.
2. Kết nối bot/token Telegram theo giao diện EMS.
3. Xác nhận account ID và inbox ID của Telegram inbox.
4. Cấu hình webhook EMS với cùng URL NocoBase:

```text
https://<nocobase-domain>/main/chatwootBridge:inbound
```

5. Chọn event incoming message.
6. Gửi tin nhắn từ Telegram tới bot.

### Kỳ vọng

Luồng xử lý giống Messenger. Khác biệt chỉ nằm ở payload/kênh do EMS tạo; Bridge dùng account ID, inbox ID và message identity để chuẩn hóa sự kiện.

## 7. Kiểm thử an toàn

Kiểm thử theo thứ tự:

1. Missing secret → reject, không tạo `social_events`.
2. Secret sai → reject, không tạo event.
3. Webhook hợp lệ → tạo đúng một event.
4. Gửi lại cùng webhook → duplicate, không tạo event thứ hai.
5. Outgoing/bot/private message → ignore.
6. Account/inbox không map → reject.
7. Integration disabled → reject.
8. Chỉ sau khi inbound và workflow ổn định mới xin owner bật outbound.

Theo dõi tại NocoBase:

- Workflow executions.
- `social_events` với event/message ID.
- processing status và error.
- outbound status.

Không đưa API token, webhook secret, nội dung nhạy cảm hoặc PII vào log/evidence.
Thông tin cá nhân không cần thiết phải được mask trước khi ghi log, xuất evidence hoặc gửi báo cáo.

## 8. Troubleshooting nhanh

### Không có execution

- Kiểm tra EMS có gửi webhook thật không.
- Kiểm tra URL có `/main` đúng với `APP_BASE_PATH` không.
- Kiểm tra account/inbox có khớp Integration không.
- Kiểm tra webhook có bị auth middleware chặn trước HMAC không.

### HTTP 401/403

Phân biệt:

- Bị NocoBase auth middleware: request chưa tới HMAC verifier.
- Bị HMAC/webhook secret: request tới Bridge nhưng secret sai/thiếu.
- Integration disabled hoặc account/inbox mismatch: reject sau bước xác thực.

### AI không trả lời

Kiểm tra execution log, actor, AI Employee revision, Knowledge scope và `outboundStatus`. Outbound có thể vẫn bị disabled theo chủ ý an toàn.

### Handoff không chuyển tới nhân viên

- Kiểm tra Inbox đã có team nhận handoff trong EMS chưa.
- Kiểm tra Integration đã chọn đúng handoff team chưa.
- Kiểm tra team có nhân viên đang hoạt động và có quyền nhận cuộc hội thoại không.
- Kiểm tra execution có ghi nhận quyết định handoff và conversation ID không.
- Không tự đổi team bằng cách sửa trực tiếp database; cập nhật trong EMS hoặc form Integration.

### `INVALID_ORIGIN`

Origin phải khớp chính xác, không có slash cuối:

```yaml
trustedOrigins:
  - https://<nocobase-public-domain>
```

Sau khi đổi auth config, cần restart NocoBase dev/runtime để Better Auth nạp lại provider.

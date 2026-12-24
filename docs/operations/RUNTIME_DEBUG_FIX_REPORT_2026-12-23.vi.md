# Báo cáo sửa lỗi runtime — 3 giờ gần đây

**Repository:** `Business-Assistant`  
**Branch:** `feature/v3-runtime-bootstrap`  
**Runtime:** `nocobase-dev` (`http://localhost:13000/main`)  
**Thời điểm báo cáo:** 2026-12-23 (Asia/Ho_Chi_Minh)

## Tóm tắt

Đã xử lý chuỗi lỗi khiến webhook Chatwoot vào được NocoBase nhưng Workflow không hoàn tất. Runtime hiện boot thành công và HTTP trả `200`. Chatwoot, PostgreSQL, Redis và Sidekiq không bị restart trong các bước sửa cuối.

Lỗi còn cần xác nhận bằng một message Chatwoot mới: `search_native_knowledge` phải chạy thành công qua Native Knowledge service. Trước đó execution vẫn fail ở bước chuẩn bị tool do service token chưa được resolve đúng.

## Timeline và nguyên nhân

### 1. Webhook route và boundary xác thực

**Triệu chứng:** Gọi `/api/chatwootBridge:inbound` không hoạt động; route thực tế là `/main/chatwootBridge:inbound`.

**Đã xác minh:**

- Chatwoot gửi tới `https://weights-wireless-connector-cds.trycloudflare.com/main/chatwootBridge:inbound`.
- Webhook tới đúng plugin; log có `Received Chatwoot webhook`.
- Request thiếu hoặc sai HMAC trả `401`.
- `/api/chatwootBridge:inbound` không phải route hiện tại.
- `senderType: undefined` không phải nguyên nhân của lỗi hiện tại; event vẫn được nhận với `messageType: incoming`.

**Trạng thái:** `PASS` cho ingress và HMAC boundary.

### 2. Workflow artifact lỗi cú pháp

**Triệu chứng:**

```text
Transform failed ... execute.ts:269:0
ERROR: Unexpected "}"
```

**Root cause:** `chatwoot-ai-response/server/execute.ts` có một `};` dư sau hàm `unwrap`.

**Đã sửa:** Xóa dấu đóng thừa. Source kiểm tra được bằng esbuild và artifact mới được sinh; execution đã chạy qua bước transform.

**Trạng thái:** `PASS`.

### 3. Migration legacy còn trong database

**Triệu chứng khi restart:**

```text
Executed migration "202612210004_create_knowledge_memberships" is missing from migration sources
```

**Root cause:** Source migration đã được loại bỏ nhưng bản ghi lịch sử vẫn còn trong `__nocobase_migrations`. Ngoài ra còn có artifact build cũ trong `dist`.

**Đã xử lý:**

- Backup database trước khi thay đổi:
  `backups/nocobase_v3_before_legacy_migration_cleanup_20261223_223349.dump`
- Xóa đúng bản ghi migration legacy khỏi `__nocobase_migrations`.
- Loại artifact `202612210004_create_knowledge_memberships` còn sót trong generated `dist` bằng cách đưa ra khỏi đường migration discovery.
- Không reset database và không xóa dữ liệu Knowledge/FAQ.

**Trạng thái:** `PASS`; runtime boot không còn dừng vì migration legacy.

### 4. Native Knowledge service không resolve được

**Triệu chứng:**

```text
Tool "search_native_knowledge" declares dependency "knowledge"
Service "@nocobase/app-plugin-knowledge/knowledge" is not registered.
```

**Execution bị ảnh hưởng:**

- `404783357755392`
- `404784379068416`
- `404784901259264`
- Artifact lúc đó: `68643ef9c4bf94553a2a2032048129ab3a09c850591a43c3579a26dad18b7184`

**Root cause:** Dev runtime source-mounted và bundled `dist` resolve hai package instance khác nhau của `@nocobase/app-plugin-knowledge`. Hai instance tạo hai token object có cùng tên nhưng khác identity trong `ServiceContainer`.

**Bằng chứng:**

- Native Knowledge provider có đăng ký `knowledgeToken`.
- Tool có đăng ký `search_native_knowledge`.
- Nhưng `createToolContext()` không tìm thấy binding tương ứng trong container.
- Route `/main/api/knowledge` trả `401` khi chưa đăng nhập, chứng minh route native đã được mount; lỗi nằm ở service-token binding trong server execution.

**Đã sửa:**

- Thêm cơ chế lấy token đã đăng ký trong container theo public token name.
- Đồng bộ alias cho `knowledgeToken` và `knowledgeAccessToken` giữa source-mounted plugin và native provider.
- Không dùng hardcode path `/workspace/dist/...`.
- Không sửa NocoBase Core và không thay thế Native Knowledge bằng custom store.

**Trạng thái hiện tại:** Runtime boot `PASS`; chưa đánh dấu Knowledge E2E `PASS` cho đến khi có execution Chatwoot mới chứng minh tool gọi thành công.

## Runtime sau sửa

- `nocobase-dev`: HTTP `200`.
- Startup log: `AI resources loaded`.
- Native Knowledge route: `/main/api/knowledge` tồn tại và yêu cầu authentication.
- Chatwoot/Redis/PostgreSQL/Sidekiq: không restart trong bước cuối.
- Outbound Chatwoot: vẫn giữ theo cấu hình hiện hành, không kích hoạt thêm trong quá trình debug.

## Các cảnh báo còn tồn tại

NocoBase vẫn ghi cảnh báo checksum cho một số migration đã bị chỉnh sửa sau khi chạy, gồm các migration Organization Foundation và Chatwoot Bridge. Các cảnh báo này không chặn boot hiện tại nhưng cần được xử lý riêng bằng quy trình migration chính thức; không tự ý `db redo` hoặc reset dữ liệu.

CLI `chatwoot-bridge r3c-trigger` hiện không phải bằng chứng runtime đầy đủ vì tiến trình CLI độc lập không khởi tạo `AI Employee manager` như HTTP application runtime. Validation cuối phải dùng một webhook synthetic qua route hoặc message test từ Chatwoot.

## Acceptance matrix

| Hạng mục | Kết quả |
|---|---|
| Chatwoot gửi đúng route `/main/chatwootBridge:inbound` | PASS |
| Missing/invalid HMAC bị từ chối | PASS |
| Webhook vào được NocoBase | PASS |
| Duplicate/legacy migration không làm app dừng | PASS |
| Workflow artifact không còn lỗi `Unexpected "}"` | PASS |
| AI Employee resources load khi boot | PASS |
| Native Knowledge route được mount | PASS |
| `search_native_knowledge` resolve được Native Knowledge service | CHỜ E2E mới |
| Chatwoot → AI Employee → Knowledge → reply | CHƯA PASS |

## Bước kiểm tra tiếp theo

Gửi một message synthetic mới từ Chatwoot, sau đó kiểm tra log execution mới. Kết quả cần thấy:

1. Không có `Service ... knowledge is not registered`.
2. Có tool call `search_native_knowledge`.
3. Có kết quả `content`/document evidence hoặc lỗi authorization cụ thể.
4. Workflow cập nhật execution status bình thường.


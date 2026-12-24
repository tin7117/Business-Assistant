# Hướng dẫn triển khai Native Knowledge

## Điều kiện bắt buộc

Native Knowledge không tự tạo Space mặc định sau khi cài plugin. Ứng dụng phải:

1. Đăng ký `@nocobase/app-plugin-knowledge` bằng cơ chế chính thức:

   ```bash
   pnpm nocobase plugin register @nocobase/app-plugin-knowledge
   ```

2. Đăng ký `KnowledgeAccessResolver` qua `knowledgeAccessToken`.
3. Tạo ít nhất một Space trong bảng native `kb_spaces` tương ứng với scope của ứng dụng.

Nếu thiếu Space, `/knowledge` sẽ báo `Unable to load the knowledge` và API trả `No such knowledge space`.

## Space mặc định của Business-Assistant

Development sử dụng Space mặc định:

```text
id: default
scope: default
scopeId: ""
```

Space Organization có thể dùng:

```text
scope: organization
scopeId: <organization-id>
```

Không tạo Space bằng collection tùy biến hoặc import FAQ trong bước bootstrap.

## Checklist sau deployment

- Kiểm tra plugin có trong `client/plugins.ts` và `server/plugins.ts`.
- Chạy migration native Knowledge.
- Kiểm tra `kb_spaces` có Space hợp lệ.
- Kiểm tra `KnowledgeAccessResolver` chỉ cho phép scope đã được ứng dụng hỗ trợ.
- Mở `/main/knowledge` và xác nhận `GET /api/knowledge/spaces` trả HTTP 200.
- Chỉ sau khi UI hoạt động mới tạo folders/articles hoặc import dữ liệu đã được duyệt.

## Knowledge seed từ Business-System V2

`seeds/knowledge-native.json` là manifest V3 được chuẩn hóa từ `knowledge_ready.json` của Business-System V2:

- 78 FAQ ready;
- giữ `external_id`, `topic`, `source_ids` và campus codes;
- chuyển `question + answer` thành `title/content`;
- tất cả giữ trạng thái `pending_review`;
- không bao gồm 30 FAQ blocked, admin notes hoặc source URLs.

Seed này chỉ được apply sau khi Owner duyệt import. Trước khi apply phải kiểm tra đủ Space theo `organization/brand/campus`, backup database và validate parent codes; không tự động publish hoặc tạo embeddings.

## Evidence Development

Triển khai Space Mapping trên Development phải backup `nocobase_v3` trước khi restart NocoBase. Chỉ restart service `nocobase`; không restart Chatwoot, Gateway, Redis hoặc Sidekiq. Sau restart xác nhận `GET /api/knowledge/spaces`, `GET /api/knowledge/indexing` và `GET /api/knowledge/proposals` trả HTTP 200. Không coi Space provisioning là bằng chứng rằng Folder/Article CRUD đã được kiểm thử; hai thao tác đó cần authenticated browser UAT riêng.

## Rollback

Tắt plugin khỏi composition roots và rollback migration theo runbook của release. Không xóa `kb_*` tables khi chưa có backup và phê duyệt.
# Space Binding update

Knowledge Space bindings are managed in `/main/knowledge-space-bindings`. The binding collection is application-level and does not modify native Knowledge tables. Validate bindings before enabling them; Native Folder/Article ACL remains the content authorization layer.

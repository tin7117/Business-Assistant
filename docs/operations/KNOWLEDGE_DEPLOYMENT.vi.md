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

## Rollback

Tắt plugin khỏi composition roots và rollback migration theo runbook của release. Không xóa `kb_*` tables khi chưa có backup và phê duyệt.

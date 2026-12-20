# V3.3-B Native Knowledge — Disposable Proof Evidence

Ngày: 2026-12-20

## Kết quả tổng quát

Package compatibility PASS; disposable runtime bootstrap và native migration PASS. Các bài test nghiệp vụ cần authenticated fixture vẫn chưa hoàn tất.

## Package

Đã xác minh package chính thức `@nocobase/app-plugin-knowledge@0.1.0-beta.0` có peer dependency khớp release cohort hiện tại. Các export đã kiểm tra gồm `server`, `server/tokens`, `shared/access`, `shared/knowledge`, `client`, `client/plugin`, `client/routes`, `client/pages`, `client/api`. `KnowledgePage` có trong client pages; `knowledgeAccessToken` có trong server tokens.

Typecheck trong disposable worktree:

- `pnpm exec tsc --noEmit -p tsconfig.server.json`: PASS
- `pnpm exec tsc --noEmit -p tsconfig.json`: PASS

## Disposable runtime

Worktree tạm và database/volume riêng đã được tạo, sau đó đã dọn sạch. Lần thử đầu không qua được bước khởi động:

```text
Corepack is about to download pnpm@11.7.0
getaddrinfo EAI_AGAIN registry.npmjs.org
```

Đã giải quyết bằng cách mount cache `/home/huynhtin/.cache/node/corepack` chứa đúng `pnpm@11.7.0` vào disposable container. Runtime sau đó khởi động trên `13030` và trả HTTP 200. Migration tạo các bảng native `kb_spaces`, `kb_docs`, `kb_doc_versions`, `kb_chunks`, `kb_files`, `kb_proposals`, `kb_snapshots`, `kb_doc_access`, `kb_upload_tickets`. Các route `/main/knowledge`, `/main/kb`, `/main/knowledge-base` trả HTTP 200. Không có thay đổi tới runtime `13000` hoặc database `nocobase_v3`; disposable database/volumes đã được dọn.

## Playwright evidence

Playwright chạy bằng Chrome hệ thống ở viewport `1440x900`. Truy cập `/main/knowledge` chuyển tới `/main/login`, xác nhận route và form đăng nhập hoạt động. Đăng nhập không thành công vì `NOCOBASE_ADMIN`/`NOCOBASE_ADMIN_PASSWORD` là credentials của runtime hiện hữu, không tồn tại trong database disposable mới. Không tạo user bằng SQL hoặc bypass password/role bootstrap; do đó chưa thực hiện được browser CRUD authenticated.

## Acceptance matrix

| Tiêu chí | Trạng thái | Evidence |
|---|---|---|
| `PACKAGE_COMPATIBILITY_PASS` | PASS | package metadata + peer cohort + exports |
| `NATIVE_KNOWLEDGE_RUNTIME_PASS/BLOCKED` | PASS | disposable HTTP 200 + native `kb_*` migrations |
| `KNOWLEDGE_UI_PASS/BLOCKED` | BLOCKED | route HTTP 200; authenticated browser CRUD chưa chạy |
| `SPACE_SCOPE_PASS/BLOCKED` | BLOCKED | resolver contract source-checked only |
| `KNOWLEDGE_ACCESS_PASS/BLOCKED` | BLOCKED | token/wiring typechecked only |
| `KNOWLEDGE_SEARCH_PASS/BLOCKED` | BLOCKED | search API chưa được test với fixture |
| `AI_INTEGRATION_PATH_VERIFIED/UNVERIFIED` | UNVERIFIED | explicitly out of implementation scope |

## Safety

Không import 78 FAQ, không sửa schema/runtime hiện hữu, không sửa Core, không push/deploy. Disposable volumes và worktree đã được xóa sau khi thu evidence.

## Next step cần owner approval

Cho phép tiếp tục disposable proof với authenticated synthetic user để kiểm tra Space, folder, Markdown, version, search và ACL. Plugin chưa được thêm vào app chính và chưa deploy.

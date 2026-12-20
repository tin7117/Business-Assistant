# V3.3-B Native Knowledge — Disposable Proof Evidence

Ngày: 2026-12-20

## Kết quả tổng quát

Package compatibility PASS; runtime proof BLOCKED trước bước migration bởi môi trường build container không tải được package manager.

## Package

Đã xác minh package chính thức `@nocobase/app-plugin-knowledge@0.1.0-beta.0` có peer dependency khớp release cohort hiện tại. Các export đã kiểm tra gồm `server`, `server/tokens`, `shared/access`, `shared/knowledge`, `client`, `client/plugin`, `client/routes`, `client/pages`, `client/api`. `KnowledgePage` có trong client pages; `knowledgeAccessToken` có trong server tokens.

Typecheck trong disposable worktree:

- `pnpm exec tsc --noEmit -p tsconfig.server.json`: PASS
- `pnpm exec tsc --noEmit -p tsconfig.json`: PASS

## Disposable runtime

Worktree tạm và database/volume riêng đã được tạo, sau đó đã dọn sạch. Runtime không qua được bước khởi động:

```text
Corepack is about to download pnpm@11.7.0
getaddrinfo EAI_AGAIN registry.npmjs.org
```

Vì vậy chưa có migration, HTTP/UI, API, search, permission hay browser evidence. Không có thay đổi nào tới runtime `13000` hoặc database `nocobase_v3`.

## Acceptance matrix

| Tiêu chí | Trạng thái | Evidence |
|---|---|---|
| `PACKAGE_COMPATIBILITY_PASS` | PASS | package metadata + peer cohort + exports |
| `NATIVE_KNOWLEDGE_RUNTIME_PASS/BLOCKED` | BLOCKED | container stopped at Corepack DNS failure |
| `KNOWLEDGE_UI_PASS/BLOCKED` | BLOCKED | browser not run because runtime unavailable |
| `SPACE_SCOPE_PASS/BLOCKED` | BLOCKED | resolver contract source-checked only |
| `KNOWLEDGE_ACCESS_PASS/BLOCKED` | BLOCKED | token/wiring typechecked only |
| `KNOWLEDGE_SEARCH_PASS/BLOCKED` | BLOCKED | no runtime migration/API |
| `AI_INTEGRATION_PATH_VERIFIED/UNVERIFIED` | UNVERIFIED | explicitly out of implementation scope |

## Safety

Không import 78 FAQ, không sửa schema/runtime hiện hữu, không sửa Core, không push/deploy. Disposable volumes và worktree đã được xóa sau khi thu evidence.

## Next step cần owner approval

Cho phép chạy lại disposable proof khi container có thể truy cập package store/registry (hoặc cung cấp pnpm binary/cache hợp lệ trong image). Sau đó mới kiểm tra migration, Knowledge UI, search và ACL thực tế.

# Quyết định kiến trúc Knowledge Native

## Phạm vi

Tài liệu này ghi nhận kết quả V3.3-B đối với NocoBase 3 Core đang ghim trong repository. Chưa triển khai plugin vào runtime Development hiện hữu và chưa import FAQ.

## Quyết định

- Ưu tiên `@nocobase/app-plugin-knowledge` chính thức, không tạo collection Knowledge hoặc CRUD UI thay thế.
- Cohort tương thích với app hiện tại là `@nocobase/app-plugin-knowledge@0.1.0-beta.0`. Peer dependencies khớp app-server `2.0.0-beta.1`, app-client `2.0.0-beta.2`, db `1.0.0-beta.18`, authentication `2.0.0-beta.2`, file `1.0.0-beta.20` và authorization `1.0.0-beta.25`.
- Các bản `0.1.0-beta.31+` yêu cầu app-server 5, không được trộn vào release cohort hiện tại.
- Plugin có các export chính thức cho server, client, routes, pages, API, access token và shared knowledge; không cần sửa Core.
- `scope`/`scopeId` có thể giữ tham chiếu Organization/Brand/Campus ở lớp resolver, nhưng plugin không tự cung cấp semantics nghiệp vụ cho ba loại này. Cần resolver của ứng dụng và test ACL riêng.

## Access resolver

Knowledge yêu cầu ứng dụng cung cấp `knowledgeAccessToken`. Disposable proof dùng resolver tối thiểu để kiểm tra wiring; resolver đó permissive và không được dùng production. Production phải trả access theo principal, organization, brand, campus và trạng thái tài liệu bằng native authorization hiện có.

## AI/Agents

Basic Knowledge storage/UI không đồng nghĩa với AI retrieval. Tài liệu chính thức mô tả Knowledge là nền tảng cho Agents, nhưng đường binding cụ thể giữa Knowledge và AI Employee/Agents phải được xác minh trên runtime của đúng cohort trước khi thiết kế integration. V3.3-B không implement AI integration, embeddings hoặc semantic search.

## Trạng thái V3.3-B

| Gate | Kết quả |
|---|---|
| Package compatibility | `PACKAGE_COMPATIBILITY_PASS` |
| Native runtime/migrations | `NATIVE_KNOWLEDGE_RUNTIME_PASS` — disposable HTTP 200 và các bảng `kb_*` được tạo; chưa deploy app hiện hữu |
| Official Knowledge UI | `KNOWLEDGE_UI_BLOCKED` — route HTTP 200, chưa có authenticated browser CRUD evidence |
| Space scope | `SPACE_SCOPE_BLOCKED` — source-compatible, chưa runtime verify |
| Access resolver | `KNOWLEDGE_ACCESS_BLOCKED` — type/wiring verified trong disposable source, chưa runtime verify |
| Search | `KNOWLEDGE_SEARCH_BLOCKED` — chưa runtime verify |
| AI integration path | `AI_INTEGRATION_PATH_UNVERIFIED` |

## Bằng chứng nguồn

- Official docs: [Knowledge base](https://docs.nocobase.com/core/using-plugins/agents-and-knowledge/knowledge/).
- Official plugin index: [NocoBase plugins](https://docs.nocobase.com/core/reference/plugins/).
- Package exports và peer dependencies được kiểm tra từ package `0.1.0-beta.0` trong disposable worktree; typecheck server/client đã PASS.

## Runtime gate update — 2026-12-21

Disposable runtime xác nhận native plugin khởi động, chạy migration và render UI sau login; tuy nhiên thao tác tạo Knowledge article bị permission-denied dưới user bootstrap/root. Vì vậy route HTTP 200 không được coi là bằng chứng CRUD hoặc ACL PASS. Cần provision permission bằng cơ chế chính thức của NocoBase trong disposable fixture trước khi đánh giá folder, article, version, search và scope isolation.


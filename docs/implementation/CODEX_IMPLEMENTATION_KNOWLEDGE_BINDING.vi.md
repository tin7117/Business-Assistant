# Knowledge Space Binding — Implementation

## Đã triển khai

- Collection `knowledge_space_bindings` với `spaceId`, `entityType`, `entityId`, `enabled`, `status`.
- Native repository API CRUD `knowledgeSpaceBindings`.
- Admin page `/main/knowledge-space-bindings` với list, create, edit, enable/disable và refresh.
- Native entity selectors cho Organization, Brand và Campus.
- Migration idempotency/unique constraints ở database layer.

## Giới hạn cần hoàn thiện

Runtime deployment chưa thực hiện theo yêu cầu owner. Reconciliation preview/apply, lifecycle hooks tức thời, transaction/concurrency guard và resolver live-read binding cần được validation tiếp trên disposable runtime trước khi deploy `nocobase_v3`.

## An toàn

Không sửa Core, không sửa native Knowledge tables, không import FAQ và không thay đổi Chatwoot/Gateway. Binding không thay thế Native Folder/Article ACL.

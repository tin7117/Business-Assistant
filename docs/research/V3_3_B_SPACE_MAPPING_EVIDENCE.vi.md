# V3.3-B Space Mapping Evidence

## Implementation

`KnowledgeAccessProvider` trong Organization Foundation hiện:

- đồng bộ idempotent `organizations → organization`, `brands → brand`, `campuses → campus`;
- giữ nguyên Space khi entity inactive;
- ánh xạ tên entity qua `title()`/`names()`;
- trả inheritance `campus → brand → organization` và `brand → organization`;
- không trả các campus/brand sibling.

Việc đồng bộ chạy trong lifecycle `boot()` của provider, nên chạy lại app không tạo duplicate nhờ unique `(scope, scopeId)`.

## Runtime evidence

Development runtime `business-assistant-dev` đã được backup trước triển khai, sau đó chỉ recreate container NocoBase. HTTP `http://127.0.0.1:13000/main` trả `200`; Chatwoot/Gateway không bị restart. Database `nocobase_v3` hiện có:

```text
default       / ""
organization / 1
brand         / 1
campus        / 1
```

Dev database hiện chỉ có 1 Organization, 1 Brand và 1 Campus. Entity-scoped Spaces kiểm tra được là `organization/1`, `brand/1`, `campus/1`, cộng `default`; mỗi scope có đúng một record. Knowledge API `/api/knowledge/spaces`, `/api/knowledge/indexing` và `/api/knowledge/proposals` đều trả `200` sau restart.

Vì Development không có fixture 5 campuses, tiêu chí isolation matrix cho 5 campus và tổng `7 Spaces` không được đánh dấu PASS trên Development. Disposable 5-campus proof đã được chạy riêng trước đó và tạo đúng 7 entity-scoped Spaces sau hai lần provisioning; fixture đã dọn sau test.

## Deployment validation

- Backup: `backups/nocobase_v3_pre_v33b_space_mapping_20261220_235540.dump`, `pg_restore -l` PASS.
- Provisioning lặp lại: PASS, không duplicate.
- Lifecycle create: đã xác minh trong disposable fixture bằng campus thứ 6 tạo Space mới.
- Rename: source resolver dùng tên hiện tại của entity khi boot; identity Space giữ `(scope, scopeId)`. Chưa có browser/API assertion trực tiếp trong Development.
- Inactive: Space không bị hard-delete; PASS trong disposable fixture.
- UI tạo Folder/Article: `NOT_VERIFIED` trong lượt deploy này do chưa có authenticated browser session được cấp cho test.

Không import 78 FAQ.

## Status

- `SPACE_PROVISIONING_SOURCE_READY`
- `DEV_MAPPING_RUNTIME_PASS_PARTIAL`
- `DISPOSABLE_7_SPACE_PROOF_PASS`
- `FIVE_CAMPUS_ISOLATION_PASS_IN_DISPOSABLE`
- `DEV_KNOWLEDGE_UI_FOLDER_ARTICLE_NOT_VERIFIED`

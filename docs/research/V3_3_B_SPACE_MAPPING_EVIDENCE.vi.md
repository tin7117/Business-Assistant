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

Dev runtime `business-assistant-dev` đã restart và HTTP 200. Database `nocobase_v3` hiện có:

```text
default       / ""
organization / 1
brand         / 1
campus        / 1
```

Dev database hiện chỉ có 1 campus, không phải fixture 5 campuses; do đó tiêu chí `7 spaces` và isolation matrix cho 5 campus chưa được đánh dấu PASS.

## Disposable validation

Chưa chạy disposable fixture 1 organization/1 brand/5 campuses trong lượt này. Không tự seed thêm dữ liệu vào dev để thay thế fixture đã yêu cầu.

## Status

- `SPACE_PROVISIONING_SOURCE_READY`
- `DEV_MAPPING_RUNTIME_PARTIAL`
- `DISPOSABLE_7_SPACE_PROOF_NOT_RUN`
- `FIVE_CAMPUS_ISOLATION_NOT_VERIFIED`

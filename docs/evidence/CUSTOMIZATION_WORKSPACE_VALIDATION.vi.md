# Customization Workspace Validation

## Result

`BLOCKED` — build/runtime validation chưa thể hoàn tất an toàn vì repository
chưa có generated NocoBase 3 application scaffold. Runtime hiện tại vẫn không bị
đụng tới.

## Source

- Core repository: `nocobase/nocobase3`
- Pinned commit: `88bc9ebbfea34933a713c04926267786f1cb3378`
- Core checkout đã được kiểm tra sạch sau validation.
- Core không bị fork hoặc commit thay đổi.

## Plugin source

`packages/app-plugin-smoke` đã có:

- Development exports: `./server/index.ts`.
- Production exports: `./dist/server/index.js` và declaration tương ứng.
- Server entrypoint dùng `defineServerPlugin`.
- Một API smoke không ghi database, không migration và không external call.

## Scaffold attempt

Đã chạy official command:

```bash
PNPM_CONFIG_MINIMUM_RELEASE_AGE=0 \
npm_config_registry=https://npm.nocobase.ai \
pnpm create @nocobase/app@beta <generated-app-name> \
  --template-tag=beta --json
```

Kết quả: process dừng ở bước `Downloading @nocobase/app-template-default@beta`
do registry không hoàn tất phản hồi trong môi trường hiện tại. Không có app
scaffold hoàn chỉnh để tích hợp plugin, lockfile hoặc composition roots.

## Validation matrix

| Hạng mục | Trạng thái | Evidence |
|---|---|---|
| Source structure | `SOURCE_PASS` | Plugin package/exports/server entrypoint đã kiểm tra |
| Core pinned | `SOURCE_PASS` | Core checkout sạch tại commit pinned |
| Application workspace | `BLOCKED` | Official scaffold download không hoàn tất |
| Plugin build | `NOT_RUN` | Chưa có workspace dependency resolution hợp lệ |
| Candidate image | `NOT_RUN` | Chưa thể build app có plugin |
| Isolated runtime | `NOT_RUN` | Không tạo DB/container/volume/network tạm |
| Existing runtime impact | `PASS` | Container hiện tại không restart; DB/shared services không đổi |
| Lifecycle unregister | `NOT_RUN` | Chưa có application runtime để kiểm tra an toàn |

## Safety

- Không restart `business-assistant-nocobase-1`.
- Không migrate/reset `nocobase_v3`.
- Không tạo database, volume hoặc network tạm.
- Không thay đổi PostgreSQL, Redis, Chatwoot hoặc Sidekiq.
- Không commit `.env`, `config.yml` hoặc credentials.

## Next step

Cần một trong hai điều kiện trước khi tiếp tục:

1. Registry `npm.nocobase.ai` hoạt động ổn định để tạo generated app scaffold;
2. Owner cung cấp generated NocoBase 3 application scaffold/artifact đã xác
   minh tương thích với Core commit pinned.

Sau đó mới có thể đăng ký plugin trong `server/plugins.ts`, build candidate
image và chạy isolated smoke runtime.

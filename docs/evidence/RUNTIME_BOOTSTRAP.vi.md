# Runtime Bootstrap Evidence

## Trạng thái

`SOURCE_VERIFIED` — source NocoBase 3 Core đã được checkout riêng tại
`/mnt/nvme/projects/nocobase-v3-dev`, không đưa source core vào repository
Business-Assistant.

- Repository: `nocobase/nocobase3`
- Branch: `develop`
- Commit đã kiểm tra: `88bc9ebbfea34933a713c04926267786f1cb3378`
- Node runtime: `v24.22.3`
- Database đích trong Compose: `nocobase_v3`
- HTTP port nội bộ đã xác minh từ template: `13000`
- Storage mount đã xác minh từ Dockerfile chính thức: `/app/storage`
- Config mount đã xác minh: `/app/config.yml`
- Health endpoint: `/main/api/healthz` với `APP_BASE_PATH=/main`

## Đã kiểm tra

- Template chính thức `packages/templates/app-template-default` có Dockerfile
  multi-stage, build bằng `pnpm build`, runtime `node dist/server/standalone.js`.
- Template dùng `DB_DIALECT`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`,
  `DB_USERNAME`, `DB_PASSWORD` cho connection chính.
- Source config mặc định lắng nghe port 13000.
- Compose chỉ khai báo NocoBase; PostgreSQL, Redis và Chatwoot vẫn là external
  infrastructure.

## Chưa thực hiện

- Chưa chạy `docker compose up`.
- Chưa chạy migration hoặc ghi database.
- Chưa build image vì repository Business-Assistant chưa có generated app
  scaffold/lockfile; registry package NocoBase 3 không hoàn tất tải trong môi
  trường này.
- Chưa kiểm tra runtime kết nối PostgreSQL/Redis.

## Blocker còn lại

Cần tạo app scaffold chính thức bằng `pnpm create @nocobase/app@beta` từ
`npm.nocobase.ai`, hoặc owner cung cấp artifact/registry mirror đã được xác
minh. Không được thay bằng image/tag tự đặt tên.

## Safety

Không đọc hoặc commit `.env`, không dùng credential thật trong validation, và
không tác động service/runtime hiện hữu.

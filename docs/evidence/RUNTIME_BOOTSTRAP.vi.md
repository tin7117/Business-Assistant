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
- Đã build image thành công từ source chính thức, không dùng image NocoBase
  không xác minh:
  `business-assistant:nocobase3-bootstrap`
- Build command:
  `docker build --platform linux/amd64 -f packages/templates/app-template-default/Dockerfile --build-arg APP_DIR=packages/templates/app-template-default -t business-assistant:nocobase3-bootstrap .`
- Build result: PASS; client/server build, production dependency packaging và
  relocatable runtime đều hoàn tất.
- Chưa kiểm tra runtime kết nối PostgreSQL/Redis.

## Blocker còn lại

Image hiện là local build artifact từ checkout chính thức. Trước deployment
cần owner quyết định cách phân phối image (local daemon, registry hoặc tar
file), sau đó kiểm tra digest và cấu hình `NOCOBASE_IMAGE` tương ứng.

## Safety

Không đọc hoặc commit `.env`, không dùng credential thật trong validation, và
không tác động service/runtime hiện hữu.

## Dev runtime verification

Sau khi được owner yêu cầu khởi tạo dev runtime:

- Image local được build lại với `@nocobase/db-postgres` và lockfile đồng bộ.
- Database mới `nocobase_v3` được tạo trong PostgreSQL hiện hữu; database legacy
  không bị tác động.
- `node dist/cli/index.js config check --connect`: PASS.
- Container `business-assistant-nocobase-1`: running, health `healthy`.
- `GET http://127.0.0.1:13000/main/api/healthz`: PASS, trả `ok: true`.
- Database `nocobase_v3`: 48 bảng public sau lần khởi tạo đầu tiên.
- Không restart Redis, Chatwoot hoặc ngrok/cloudflared.

Runtime đã được khởi tạo ở Development; chưa cấu hình nghiệp vụ hoặc migrate dữ
liệu từ hệ thống cũ.

# NocoBase 3 — Môi trường phát triển

Tài liệu này mô tả runtime hot-reload cho NocoBase 3 trong Business-Assistant. Runtime dev dùng source tại `src/nocobase`, PostgreSQL riêng với database `nocobase_v3` và không dùng database/runtime NocoBase cũ.

## Thành phần

- Compose chính: `compose.yaml`.
- Override hot-reload: `compose.dev.yaml`.
- Container ứng dụng: `business-assistant-dev-nocobase-1`.
- HTTP: `http://localhost:13000/main`.
- PostgreSQL: service `nocobase-db`, database `nocobase_v3`.
- Source mount: `./src/nocobase:/workspace`.
- Storage dev: volume `business-assistant-dev_nocobase_v3_dev_storage`.
- `node_modules` và pnpm store được giữ trong named volumes để tránh đưa cache vào Git.

## Khởi động

Tạo `.env` local với các biến bắt buộc trong `.env.example`, sau đó chạy:

```bash
docker compose -f compose.yaml -f compose.dev.yaml up --build nocobase-db nocobase
```

`compose.dev.yaml` chỉ override NocoBase để hot-reload; các service hạ tầng được lấy từ Compose chính. Không dùng `docker compose down -v` nếu muốn giữ database/storage dev.

Kiểm tra:

```bash
docker compose -f compose.yaml -f compose.dev.yaml ps
curl -I http://localhost:13000/main
docker compose -f compose.yaml -f compose.dev.yaml logs -f nocobase
```

## Cập nhật plugin khi đang chạy Development

`compose.dev.yaml` mount trực tiếp `src/nocobase` vào `/workspace` và bật watcher. Vì vậy, khi sửa source plugin server/client, ưu tiên build/reload bằng `pnpm`; không cần recreate toàn bộ stack.

Build toàn bộ workspace trong container:

```bash
docker compose -f compose.yaml -f compose.dev.yaml exec nocobase \
  pnpm build
```

Build riêng plugin nếu package có script build độc lập:

```bash
docker compose -f compose.yaml -f compose.dev.yaml exec nocobase \
  pnpm --filter @business-assistant/app-plugin-knowledge-tools build
```

Sau khi build, kiểm tra app tự reload và readiness:

```bash
curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://localhost:13000/main
docker compose -f compose.yaml -f compose.dev.yaml logs --since 2m nocobase
```

Không cần restart container nếu watcher đã nạp thay đổi. Chỉ restart riêng NocoBase dev khi module server vẫn dùng cache cũ, watcher không nhận file, hoặc process dev bị treo:

```bash
docker compose -f compose.yaml -f compose.dev.yaml restart nocobase
```

Không dùng `restart` hoặc `down` cho Chatwoot, Gateway, Redis, Sidekiq hay PostgreSQL khi chỉ cập nhật plugin NocoBase.

### Khi nào cần cài lại dependency

Chỉ chạy lại `pnpm install` nếu `package.json` hoặc lockfile thay đổi, hoặc log báo thiếu module:

```bash
docker compose -f compose.yaml -f compose.dev.yaml exec nocobase \
  pnpm install --frozen-lockfile
```

Không xóa named volume `node_modules`, pnpm store, database hoặc storage chỉ để xử lý lỗi hot-reload.

### Quy trình an toàn sau mỗi thay đổi

1. Kiểm tra `git diff` và xác nhận thay đổi nằm trong source/plugin dự kiến.
2. Chạy typecheck hoặc test liên quan ở `/workspace`.
3. Chạy `pnpm build` trong container nếu thay đổi được dùng bởi server runtime.
4. Kiểm tra HTTP readiness và log boot/reload.
5. Chỉ khi watcher không reload mới restart `nocobase` riêng lẻ.
6. Kiểm tra lại workflow/revision hoặc UI trước khi kết luận runtime đã nhận code mới.

### Lưu ý về workflow artifact

Workflow revision được lưu trong storage của NocoBase và có thể không tự cập nhật chỉ vì source plugin thay đổi. Khi sửa code của workflow instruction, cần build artifact/revision theo cơ chế workflow đã cấu hình, sau đó xác nhận execution mới dùng đúng revision/hash. Không sửa hash trực tiếp trong database.

## Config và dependency

`config.yml` ở root là file local, được mount read-only vào `/run/config/business-assistant.yml`. Không commit file này nếu chứa secret; dùng `config.example.yml` làm mẫu.

Container cài dependency từ `src/nocobase/pnpm-lock.yaml` vào named volume trước khi chạy `pnpm dev`. Nếu dependency trong volume cũ không đồng bộ sau khi đổi lockfile:

```bash
docker compose -f compose.yaml -f compose.dev.yaml exec nocobase \
  pnpm install --force --ignore-scripts
docker compose -f compose.yaml -f compose.dev.yaml restart nocobase
```

## Seed và dữ liệu dev

`pnpm dev` không tự chạy seed mỗi lần restart. Sample data của NocoBase chỉ chạy trong lần cài database đầu tiên khi được bật; seed idempotent của ứng dụng phải được chạy bằng lệnh seed riêng sau khi runtime đã khởi động.

Database dev và storage dev là volume riêng, nên dữ liệu không tự xuất hiện từ runtime khác. Không dùng database legacy để khôi phục dữ liệu.

## Troubleshooting

- `EISDIR ... config.yml`: host path phải là file regular, không phải thư mục; kiểm tra `ls -l config.yml`.
- `Notification core requires the jobs service dependency`: `jobs.default: memory` chỉ là cấu hình backend. Lỗi này xảy ra khi dependency graph nạp nhiều peer-instance của `@nocobase/app-server`; kiểm tra dependency trong container trước khi thay đổi plugin.
- HTTP không sẵn sàng: xem log NocoBase và xác nhận `nocobase-db` healthy.
- Muốn làm lại hoàn toàn dev database, phải được owner xác nhận trước khi xóa volume; thao tác đó không ảnh hưởng database legacy nhưng làm mất dữ liệu dev.

## Git hygiene

`node_modules`, `dist`, `.pnpm-store`, `.agent-annotations`, cache, test reports và log đã được loại khỏi Git bằng `.gitignore`. Cache vẫn có thể tồn tại local để phục vụ hot-reload.

# Vận hành local

Runtime production dùng `compose.yaml`; runtime development dùng `compose.dev.yaml` và có hạ tầng riêng hoàn toàn.

Tất cả thao tác runtime dùng một script duy nhất:

```bash
scripts/runtime.sh init
scripts/runtime.sh start-dev
```

Script chỉ start `nocobase-dev` và dependency `nocobase-db`; không start Chatwoot, Redis hoặc Sidekiq. Các volume dev có hậu tố `_dev`.

Khởi động runtime image:

```bash
scripts/runtime.sh start
```

Hai script không chạy đồng thời vì cùng dùng port `13000` và database `nocobase_v3`. Script sẽ dừng nếu phát hiện container còn lại đang chạy; không tự ý stop service khác.

Development source được mount trực tiếp vào container và có watcher. Sau khi sửa plugin, ưu tiên:

```bash
docker compose -f compose.yaml -f compose.dev.yaml exec nocobase-dev pnpm build
```

Chỉ restart `nocobase-dev` nếu watcher không reload hoặc module server còn cache cũ:

```bash
docker compose -f compose.yaml -f compose.dev.yaml restart nocobase-dev
```

Các lệnh còn lại:

```bash
scripts/runtime.sh status
scripts/runtime.sh stop
scripts/runtime.sh update @business-assistant/app-plugin-knowledge-tools
scripts/runtime.sh update all
```

`start-dev` và `start` sẽ bỏ qua nếu đúng runtime tương ứng đã chạy. Nếu runtime đối nghịch đang chạy, script hỏi xác nhận trước khi stop; không tự động dừng service khác.

`update <package>` build một plugin trong Development; `update all` build toàn bộ workspace. Development phải đang chạy vì source được mount tại `/workspace`. Sau build, watcher tiếp tục reload server/client; chỉ restart `nocobase-dev` nếu module server không được nạp lại.

Các script cũ đã được hợp nhất vào `scripts/runtime.sh`:

```bash
scripts/runtime.sh init         # kiểm tra .env, config và Compose; không start
scripts/runtime.sh status       # trạng thái container + HTTP
scripts/backup-postgres.sh      # backup custom-format của nocobase_v3
```

`backup-postgres.sh` tạo backup mới dưới
`/mnt/nvme/backups/business-assistant/` hoặc thư mục được chỉ định qua
`BACKUP_DIR`. Script không in credential và kiểm tra dump bằng `pg_restore --list`.

# Vận hành local

Runtime production dùng `compose.yaml`; runtime development dùng `compose.dev.yaml` và có hạ tầng riêng hoàn toàn.

Khởi động development bằng một lệnh:

```bash
docker compose -f compose.yaml -f compose.dev.yaml up --build nocobase
```

Lệnh trên chỉ start NocoBase source-mounted và dependency `nocobase-db`; không start Chatwoot, Redis hoặc Sidekiq. Các volume dev có hậu tố `_dev`, không dùng volume production.

Các script dưới đây quản lý stack mặc định từ `compose.yaml`:

```bash
scripts/init.sh                 # kiểm tra .env, config, Compose và DB; không start
scripts/status.sh               # trạng thái container + HTTP health
scripts/backup-postgres.sh      # backup custom-format của nocobase_v3
scripts/restart.sh              # recreate riêng NocoBase và chờ healthy
scripts/restart.sh --status
```

`backup-postgres.sh` tạo backup mới dưới
`/mnt/nvme/backups/business-assistant/` hoặc thư mục được chỉ định qua
`BACKUP_DIR`. Script không in credential và kiểm tra dump bằng `pg_restore --list`.

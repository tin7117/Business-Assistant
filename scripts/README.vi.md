# Vận hành local

Các script này chỉ quản lý NocoBase 3 và database `nocobase_v3`. Không script
nào tạo lại, dừng hoặc restart PostgreSQL, Redis hay Chatwoot.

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

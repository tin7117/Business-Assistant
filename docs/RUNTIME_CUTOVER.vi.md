# Business Assistant — Runtime Deployment

## Runtime model

Business Assistant là một Docker Compose stack độc lập gồm NocoBase 3, PostgreSQL riêng cho NocoBase, Redis, PostgreSQL riêng cho Chatwoot, Chatwoot và Sidekiq. Stack sử dụng network và volume do chính Compose project `business-assistant` quản lý.

Database chính của NocoBase là `nocobase_v3`. Chatwoot dùng database `chatwoot`; hai database nằm trong hai volume PostgreSQL riêng.

## Preflight

1. Tạo `.env` từ `.env.example` và điền đầy đủ secret.
2. Kiểm tra cấu hình bằng `docker compose config --quiet`.
3. Xác nhận port `13000` cho NocoBase và `13001` cho Chatwoot đang sẵn sàng.
4. Xác nhận image NocoBase đã được build từ source và có tag cụ thể.

## Deploy

```bash
docker compose up -d
./scripts/status.sh
```

Compose tự khởi động PostgreSQL và Redis trước, sau đó khởi động NocoBase, Chatwoot và Sidekiq theo health checks. Không cần hoặc không được tham gia vào một Compose project khác.

## Backup and rollback

Backup từng database bằng `scripts/backup-postgres.sh` trước migration hoặc thay đổi dữ liệu. Rollback ứng dụng bằng cách pin lại `NOCOBASE_IMAGE` về image đã kiểm chứng trước đó rồi chạy `scripts/restart.sh`. Không dùng `docker compose down -v` vì sẽ xoá dữ liệu persistent.

## Acceptance

- NocoBase health API trả HTTP 200 tại `http://127.0.0.1:13000/main/api/healthz`.
- Chatwoot lắng nghe tại `http://127.0.0.1:13001`.
- PostgreSQL NocoBase chỉ chứa database `nocobase_v3` của stack này.
- Các volume đều có prefix `business-assistant` và không dùng volume bên ngoài.

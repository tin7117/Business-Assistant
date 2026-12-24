# Báo cáo thay đổi sau `e21f899`

## Phạm vi

Báo cáo này tổng hợp các thay đổi từ commit `e21f899` đến `HEAD` trên branch
`feature/v3-runtime-bootstrap`.

Khoảng thay đổi kết thúc tại commit `666d003`:

```text
e21f899..666d003
```

## Tóm tắt commit

| Commit | Nội dung |
|---|---|
| `b54c655` | Đồng bộ bộ development tooling, scripts, tests, skills và UI library NocoBase 3 vào `src/nocobase/`. |
| `30eee9c` | Thêm hướng dẫn root `AGENTS.md`, trỏ agent tới `src/nocobase/.agents/skills/`. |
| `f5c2da7` | Xóa 204 file skills trùng lặp tại root `.agents/skills/`. |
| `666d003` | Đồng bộ generated collection metadata cho `campuses` và migration head. |

## Chi tiết đã thực hiện

### 1. Chuẩn hóa nguồn skill cho agent

- Nguồn chính thức hiện tại: `src/nocobase/.agents/skills/`.
- Root `AGENTS.md` yêu cầu agent đọc theo thứ tự:
  1. `AGENTS.md` ở root.
  2. `src/nocobase/AGENTS.md`.
  3. `SKILL.md` phù hợp trong `src/nocobase/.agents/skills/`.
- Đã xóa root `.agents/skills/` để tránh agent chọn nhầm bộ skill cũ hoặc trùng lặp.

### 2. Đồng bộ tooling NocoBase 3

Đã đưa vào repository các tài nguyên phục vụ phát triển và kiểm thử NocoBase 3:

- `src/nocobase/dev/`
- `src/nocobase/local/`
- `src/nocobase/scripts/`
- `src/nocobase/skills/`
- `src/nocobase/tests/`
- `src/nocobase/ui-library/`
- `src/nocobase/AGENTS.md`

Các file này là tooling/phụ trợ phát triển, không thay thế NocoBase Core và không tạo runtime/service mới.

### 3. Generated database metadata

- `src/nocobase/database/main/collections/_manifest.json` được cập nhật:
  `migrationHead = 202612200002_add_campus_details`.
- `src/nocobase/database/main/collections/campuses/schema.json` được đồng bộ lại `ordinalPosition` sau migration campus details.

## Validation

- Branch hiện tại: `feature/v3-runtime-bootstrap`.
- `HEAD`: `666d003`.
- Remote branch đã đồng bộ với local tại thời điểm lập báo cáo.
- Không commit secrets, `.env`, `config.yml`, cache hoặc `node_modules`.
- Không thay đổi runtime/database trong chuỗi commit này.
- Các thay đổi trước `e21f899` không thuộc phạm vi báo cáo.

## Ghi chú

Việc xóa root `.agents/skills/` là có chủ đích. Agent và contributor phải dùng bộ skill trong
`src/nocobase/.agents/skills/`; không khôi phục bộ root cũ.

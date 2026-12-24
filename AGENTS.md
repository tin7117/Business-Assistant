# Business-Assistant — NocoBase 3 Agent Rules

## Agent skill source

The canonical NocoBase 3 skills are stored under:

`src/nocobase/.agents/skills/`

The former root-level `.agents/skills/` directory is intentionally removed and must not be used. Before changing NocoBase code, read this file, then `src/nocobase/AGENTS.md`, followed by the relevant `SKILL.md` under `src/nocobase/.agents/skills/`.

## 1. Nền tảng & phạm vi
- Dự án độc lập trên **NocoBase 3 Core** (code-first TypeScript, `pnpm` workspace) đặt tại `src/nocobase/`. Không fork, patch hoặc chỉnh sửa source Core.
- Điểm vào bắt buộc: đọc `src/nocobase/.agents/skills/nocobase-app-development/SKILL.md`, `src/nocobase/.agents/skills/nocobase-plugin-development/SKILL.md` và `SKILL.md` của plugin liên quan trước khi sửa code. Không sửa thủ công nội dung trong `src/nocobase/.agents/skills/`.
- Tuyệt đối KHÔNG dùng kiến thức, API hoặc Skill no-code của NocoBase 2 (`nocobase-data-modeling`, `nocobase-ui-builder`, FlowEngine/RunJS, Page Designer, DB-backed UI schema).
- Không tự xây Plugin Manager, Customization Registry hoặc extension framework mới.

## 2. Cấu trúc plugin, dependency & database
- Plugin local đặt trong `src/nocobase/packages/<plugin-name>/`, khai báo cả `exports` (source `./client/index.ts`, `./server/index.ts`) và `publishConfig.exports` (`./dist/...`), đăng ký qua `src/nocobase/client/plugins.ts` và `src/nocobase/server/plugins.ts` (giữ nguyên thứ tự mảng).
- Package `@nocobase/*` resolve từ `https://npmjs.org` qua `src/nocobase/.npmrc`, pin exact version (không dùng `latest`, `^` hoặc đường dẫn tuyệt đối của máy host trong `package.json` / `pnpm-lock.yaml`).
- NocoBase 3 không tự sinh `id` ngầm: mọi bảng và thao tác tạo bản ghi phải dùng chiến lược ID đã chốt tường minh trong ADR/migration, không giả định `autoGenId`.
- Giữ ranh giới đa tenant `Organization -> Brand -> Campus` ở tầng dữ liệu/server; không giao LLM tự quyết định phạm vi truy cập.

## 3. Quy chuẩn UI (`shadcn/ui` + NocoBase UI Library)
- Đọc `src/nocobase/.agents/skills/shadcn/SKILL.md` khi tạo hoặc sửa giao diện. Chỉ dùng component `shadcn/ui` và NocoBase UI Library đã cấu hình trong workspace (`components.json`, `client/styles.css`, `#components/*`); không cài thêm UI library ngoài (Ant Design, MUI, Chakra).
- Trang quản trị CRUD có header (tiêu đề, tìm kiếm/lọc, nút `Create`), form tạo/sửa trong `Dialog` hoặc `Sheet` kèm `Label` đầy đủ, dùng `Select` của `shadcn/ui` thay cho `<select>` gốc.
- Danh sách dùng `Table` có padding chuẩn, `Badge` cho trạng thái, `AlertDialog` xác nhận khi xóa, và chế độ xem chi tiết (`Sheet`/`Card`) hiển thị lưới nhãn/giá trị 2 cột (`—` cho trường trống).

## 4. An toàn runtime & kiểm chứng
- Không commit secrets, `.env` hoặc `config.yml`; không ghi đè hoặc xóa `/app/config.yml` và `/app/storage`.
- Không reset database `nocobase_v3`, không restart hoặc thay đổi container/service hiện hữu (`business-assistant-nocobase-1`, PostgreSQL, Redis, Chatwoot, Sidekiq) khi chưa có owner approval.
- Kiểm thử migration, CRUD và Playwright trên disposable runtime/database tách biệt và dọn sạch sau khi chạy; không push, merge hoặc deploy nếu chưa được duyệt.

# Business-Assistant — NocoBase 3 Rules

- Nền tảng: NocoBase 3 Core (code-first TypeScript, pnpm workspace). Không fork hoặc chỉnh sửa source Core.
- Điểm vào bắt buộc: đọc `.agents/skills/nocobase-app-development/SKILL.md` và `.agents/skills/nocobase-plugin-development/SKILL.md` (cùng `SKILL.md` của plugin liên quan) trước khi sửa code.
- Tuyệt đối KHÔNG dùng kiến thức hoặc Skill no-code của NocoBase 2 (`nocobase-data-modeling`, `nocobase-ui-builder`, FlowEngine/RunJS).
- Plugin local đặt trong `src/nocobase/packages/`, khai báo `exports` (source) và `publishConfig.exports` (`./dist/...`), đăng ký qua `src/nocobase/client/plugins.ts` và `src/nocobase/server/plugins.ts`.
- Không chỉnh sửa thủ công nội dung trong `.agents/skills/`.
- Không commit secrets, `.env` hoặc `config.yml`, và không ghi đè `/app/config.yml` hay `/app/storage`.

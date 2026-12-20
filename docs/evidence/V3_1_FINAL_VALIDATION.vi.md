# V3.1 — Final Validation & Runtime Readiness

Ngày kiểm tra: 2026-12-20. Branch: `feature/v3-runtime-bootstrap`. Commit kiểm tra: `3d34178`.

## Kết luận

**V3.1 NOT_READY.** Cấu trúc source và composition root đã được xác minh, nhưng workspace chưa resolve được dependency chính thức do `npm.nocobase.ai` trả HTTP 530. Vì vậy chưa thể tạo lockfile, build ứng dụng, build image candidate hoặc chạy isolated runtime từ source mới.

## Validation matrix

| Check | Status | Evidence |
|---|---|---|
| Repository layout | PASS | Source NocoBase nằm dưới `src/nocobase/`; `compose.yaml`, `.env.example`, `scripts/`, `docs/` ở root. |
| Core integrity | PASS | `git -C /mnt/nvme/projects/nocobase-v3-dev status --short --branch` chỉ hiển thị branch clean; pinned commit `88bc9ebbfea34933a713c04926267786f1cb3378`. |
| Application scaffold | PASS | Có `src/nocobase/package.json`, `pnpm-workspace.yaml`, `client/`, `server/`, `database/`, Dockerfile chính thức. |
| Workspace dependencies | BLOCKED | `pnpm install --no-frozen-lockfile` bị timeout sau 45 giây; các package `@nocobase/*` trả HTTP 530 từ `https://npm.nocobase.ai`. Không có `pnpm-lock.yaml` được tạo. |
| Plugin registration | PASS (source) | `src/nocobase/server/plugins.ts` import `@business-assistant/app-plugin-smoke/server` và đăng ký `smoke` trong `defineServerPlugins`. |
| Plugin build | NOT_RUN | Không có dependency tree/TypeScript compiler khả dụng trong workspace. |
| Application build | NOT_RUN | Phụ thuộc workspace install. |
| Docker image | NOT_RUN | Chưa build `business-assistant:v3.1-validation`; không ghi đè image `business-assistant:nocobase3-bootstrap`. |
| Isolated runtime | NOT_RUN | Không provision container/database/volume tạm khi image chưa build. |
| Smoke endpoint | FAIL for current runtime / NOT_VERIFIED for candidate | `GET http://127.0.0.1:13000/main/api/healthz` trả `{"ok":true}`; smoke endpoint trả HTTP 404 vì container đang chạy image bootstrap hiện hữu, chưa phải candidate từ source relocation. |
| Plugin lifecycle | NOT_RUN | Chỉ kiểm tra source registration; không chạy register/unregister trên runtime hiện hữu. |
| Operational scripts | PASS (static) | `bash -n scripts/*.sh` PASS; `docker compose config --quiet` PASS. Restart/backup không được chạy trên runtime hiện hữu. |
| Security/isolation | PASS | Không commit `.env`/`config.yml`; không restart service; không đổi database; không đổi Core checkout; compose chỉ expose `127.0.0.1:13000`. |

## Repository and Docker audit

- `src/nocobase/Dockerfile` dùng application directory làm build context, đúng khi chạy `docker build` từ `src/nocobase`.
- `src/nocobase/Dockerfile` yêu cầu `pnpm-lock.yaml`; file này hiện chưa tồn tại do dependency resolution bị block.
- `compose.yaml` chỉ tham chiếu `NOCOBASE_IMAGE`, không tự build source. Đây là chủ ý an toàn: candidate image phải được build/tag riêng rồi mới được owner phê duyệt để dùng.
- Compose giữ hợp đồng runtime: `APP_BASE_PATH=/main`, `/app/config.yml` read-only và volume `nocobase_v3_storage:/app/storage`.
- Plugin package có source export `./server` và production `publishConfig.exports` trỏ tới `./dist/server/index.js`.

## Dependency blocker evidence

Registry configuration tại `src/nocobase/.npmrc` là:

```text
@nocobase:registry=https://npm.nocobase.ai
strict-peer-dependencies=false
```

Probe bounded:

```text
curl -I https://npm.nocobase.ai/@nocobase%2fapp-server
HTTP/2 530
server: cloudflare
```

Install bounded thực tế báo lỗi HTTP 530 cho các package gồm `@nocobase/app-server`, `@nocobase/app-client`, `@nocobase/db`, `@nocobase/ai-employee`, các plugin authorization/authentication/workflow/users và nhiều package chính thức khác. Không sử dụng mirror không được xác minh, không đổi version và không đổi global registry.

Không tìm thấy application `node_modules` hoặc lockfile hoàn chỉnh trong `src/nocobase`. Core checkout có `node_modules` riêng nhưng không cung cấp một installation artifact được xác minh cho application workspace này.

## Runtime evidence

Container hiện hữu được giữ nguyên:

```text
business-assistant-nocobase-1  business-assistant:nocobase3-bootstrap  Up (healthy)  127.0.0.1:13000->13000/tcp
```

Health probe:

```json
{"ok":true,"app":{"name":"main","basePath":"/main"},"basePath":"/main"}
```

Smoke probe:

```text
GET /main/api/businessAssistantSmoke -> HTTP 404 ROUTE_NOT_FOUND
```

Đây không phải bằng chứng plugin source hiện tại bị lỗi; candidate chưa được build/load. Không restart hoặc thay thế container để thử.

## Chưa thực hiện theo ràng buộc

- Không tạo lockfile giả.
- Không build candidate image.
- Không tạo database/container/volume isolated.
- Không restart, migrate hoặc thay đổi `nocobase_v3`.
- Không chạy plugin register/unregister trên runtime hiện hữu.
- Không push commit này.

## Next step cần owner cung cấp/quyết định

Khôi phục đường truy cập registry chính thức `npm.nocobase.ai` hoặc cung cấp offline package cache/artifact chính thức tương ứng với pinned Core. Sau đó chạy lại từ `src/nocobase`:

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm --filter @business-assistant/app-plugin-smoke build
pnpm build
docker build -t business-assistant:v3.1-validation src/nocobase
```

Chỉ khi các bước trên PASS mới được tạo isolated runtime với database/port/storage riêng và kiểm tra endpoint `/main/api/businessAssistantSmoke`.

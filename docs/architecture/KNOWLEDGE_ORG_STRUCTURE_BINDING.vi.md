# Knowledge ↔ Organization Structure: Kiến trúc & quyết định binding

**Dự án:** Business-Assistant V3 · **Trạng thái:** APPROVED DESIGN — chờ Codex kiểm tra source và triển khai · **Ngày:** 2026-12-21

## 1. Quyết định

Admin **phải** quản lý binding giữa Native Knowledge Space và Organization / Brand / Campus trên UI: xem, gán, thay đổi, bật/tắt, kiểm tra quan hệ kế thừa, phát hiện orphan/invalid, đồng bộ có kiểm soát. Không chấp nhận giải pháp chỉ có boot-time provisioning hoặc UI chỉ đọc. UI quản trị là **acceptance bắt buộc cùng đợt**, không hoãn sang phase không xác định.

Giữ Native Knowledge làm nơi quản lý Space/Folder/Article và ACL. Không sửa Core, không thay đổi schema các bảng native Knowledge; không tạo Knowledge Engine/ACL Engine khác. Dữ liệu org hierarchy từ `organizations`, `brands`, `campuses` là nguồn chân lý duy nhất về quan hệ cha–con.

## 2. Baseline đã báo cáo (phải kiểm tra lại khi triển khai)

Branch `feature/v3-runtime-bootstrap`, route `/main/knowledge`, 7 entity Spaces + 1 default, 78 FAQ đã seed vào `nocobase_v3`, 30 FAQ chưa import. Selector đã hiển thị Organization/Brand/Campus. Hiện mapping suy ra từ `(scope, scopeId)` và provisioning boot; chưa có UI chỉnh binding. Hai metadata `_manifest.json` và `campuses/schema.json` từng chưa commit: kiểm tra diff, không tự động bỏ hoặc commit.

## 3. Mô hình dữ liệu

Tạo collection application-level `knowledge_space_bindings` (tên trường theo convention thực tế của repo, giữ hợp đồng logic):

| Field | Ý nghĩa |
|---|---|
| `id` | Khóa binding |
| `space_id` | ID thực của Native Knowledge Space; FK logic, kiểm tra tồn tại bằng service |
| `entity_type` | `organization`, `brand`, `campus` |
| `entity_id` | ID entity tương ứng, dạng canonical string |
| `enabled` | Admin bật/tắt binding |
| `status` | `valid`, `invalid`, `orphan`, `disabled` (có thể là trạng thái tính toán) |
| `display_name` | Nhãn quản trị, không làm khóa định danh |
| `created_at`, `updated_at` | Audit timestamps |

**Không lưu đồng thời `organization_id`, `brand_id`, `campus_id` làm nguồn chân lý trong binding.** Truy vấn quan hệ cha–con từ org tables để tránh dữ liệu lặp bị lệch. Nếu cần cache/denormalize cho hiệu năng, phải có invalidation và không dùng cache cũ để cấp quyền.

**Identity:** `(entity_type, entity_id)` là đối tượng được gán; `space_id` trỏ đến Native Space. `scope/scopeId` hiện có vẫn là metadata nhận dạng Space; khi bind/rebind phải kiểm tra tương thích với identity native, tuyệt đối không đổi scopeId của Space đã có Article để 'chuyển quyền sở hữu' ngầm. Nếu native Space identity không hỗ trợ rebind tùy ý, UI phải giới hạn lựa chọn Space tương thích, giải thích lý do và cung cấp quy trình chuyển nội dung riêng (ngoài phạm vi đợt này). Không giả định mọi Space có thể bind với mọi entity.

**Ràng buộc:** một entity tối đa một binding enabled; một Space tối đa một binding enabled; unique/index được enforce ở DB nơi khả thi và luôn kiểm tra transactionally ở service. Binding disabled được lưu lịch sử, không được tự động kích hoạt lại khi Sync. Chống race condition khi 2 admin cùng sửa. Không xóa cứng Space/Article/binding bằng thao tác Sync.

## 4. Resolver và quyền truy cập

- Organization: chỉ Space của Organization.
- Brand: Space của Brand và Organization cha.
- Campus: Space của Campus, Brand cha và Organization cha.
- Không trả Space của Campus/Brand anh em; default Space không được tự động thêm vào chain.
- Chỉ lấy binding enabled, hợp lệ, Space tồn tại, identity phù hợp; hierarchy lấy từ org tables hiện tại. Thiếu/invalid/orphan => **default deny** phần liên quan, không fallback sang Space khác. Nếu context cần binding của chính nó mà không hợp lệ, fail-closed toàn bộ truy vấn context.
- Quyền hiệu lực là **giao** của (1) Space resolver / actor authorization và (2) Native Folder/Article ACL. Hiển thị Space trên UI không chứng minh được quyền đọc nội dung.
- `ctx.actor` phải là principal thực của execution context. Không hardcode hoặc giả lập user service; không tự cấp quyền AI Employee. Không tự động grant mọi Campus role vào tài liệu Brand/Organization; chỉ provision ACL theo chính sách được duyệt, nguyên tắc least privilege. Quyền read/propose/edit/manage vẫn do Native Knowledge quyết định.

## 5. Hành vi UI quản trị — bắt buộc

Đặt entry **Knowledge → Space Bindings** cạnh `/main/knowledge` (không phá route native hiện hữu). Admin có thể:

1. Xem bảng: Space, scope, entity liên kết, trạng thái, enabled, inheritance chain, cảnh báo; lọc theo Organization/Brand/Campus và tìm kiếm.
2. Create/Bind: chọn scope, chọn Organization → Brand phụ thuộc → Campus phụ thuộc; chọn Space native tương thích hoặc yêu cầu tạo Space mới.
3. Edit/Rebind: thay entity/Space trong giới hạn identity native, có preview tác động và xác nhận; không âm thầm di chuyển Article.
4. Enable/Disable: hiệu lực ngay với resolver; disabled không bị Sync bật lại.
5. Sync/Reconcile: **preview diff trước khi apply**, phân loại create/update/conflict/orphan/skip; apply idempotent, không ghi đè lựa chọn Admin hoặc ACL chỉnh tay.
6. Xem inheritance và trạng thái ACL (chỉ trạng thái/đường dẫn; chỉnh ACL vẫn dùng Native UI), lỗi rõ ràng khi không đủ quyền.

Chỉ Admin được quản lý binding; user thường không được gọi mutation API. API phải tự enforce quyền, không dựa vào ẩn nút UI. Ưu tiên NocoBase native UI/Flow APIs có thật; nếu native block thiếu, Codex phải kiểm chứng capability và triển khai UI plugin nhỏ nhất cần thiết, **không được lấy giới hạn UI làm lý do bỏ acceptance**. Không ghi metadata bằng thủ thuật không được framework hỗ trợ.

## 6. Lifecycle & reconciliation

- Tạo entity: tạo Space + binding mặc định nếu không có override/admin decision; cập nhật ngay, không phụ thuộc restart. Nếu không thể tạo đồng bộ, ghi pending/error và cung cấp retry an toàn.
- Rename: cập nhật nhãn Space nếu tên do hệ thống quản lý; không ghi đè tên tùy chỉnh của Admin.
- Reparent Brand/Campus: tính lại chain từ org tables, invalidate cache/permission tức thời; kiểm tra binding/ACL, cảnh báo nếu chưa đủ quyền. Không tự cấp quyền rộng hơn.
- Inactive: giữ Space/binding/Article; chính sách retrieval mặc định deny cho entity inactive, không xóa dữ liệu.
- Sync: dry-run/preview trước, idempotent, không phục hồi binding bị Admin disable, không thay đổi ACL thủ công, không xóa cứng. Thao tác tạo folder gốc và ACL mặc định là **tùy chọn có cấu hình**, không được auto-grant read rộng khi chưa có policy phê duyệt.

## 7. Migration trên runtime đang có dữ liệu

Backup và kiểm chứng khả năng restore `nocobase_v3` trước migration. Import mapping từ 7 Space entity hiện có bằng `scope/scopeId`, giữ nguyên 78 FAQ, folders, articles, history, ACL và default Space. Report conflict/orphan, không đoán binding; cần admin quyết định. Có rollback migration/code độc lập, không drop dữ liệu native. Không động Chatwoot/Gateway. Không import 30 FAQ blocked.

## 8. Acceptance bắt buộc

- Admin có thể thực sự bind, sửa binding hợp lệ, disable/enable, preview/apply Sync trên UI; thay đổi phản ánh vào API và resolver mà không restart.
- 7 entity Spaces + default giữ nguyên, 78 FAQ không mất, không duplicate sau Sync hai lần.
- Invalid hierarchy, Space missing, duplicate binding, identity mismatch, orphan đều bị từ chối/cảnh báo phù hợp; không cấp quyền nhầm.
- Campus A chỉ resolve A + Brand cha + Organization cha; Campus B không lộ; test reparent và disable có hiệu lực ngay.
- Native ACL vẫn chặn article khi actor không có quyền; actor hợp lệ có thể đọc nội dung được phép. Test cả UI và retrieval path thực, không chỉ HTTP 200.
- Audit thay đổi admin; permission mutation API; concurrent update; rollback; build/typecheck/regression PASS.
- Không sửa native tables/Core, không phá `/main/knowledge`, không đổi Chatwoot/Gateway.

## 9. Chưa thuộc phạm vi

Không tự động chuyển Article giữa Spaces; không tạo multi-binding active cho một entity; không mở rộng AI invocation/caller; không thêm custom ACL engine; không import FAQ blocked.

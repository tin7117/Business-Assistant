# Codex task — Native Knowledge ↔ Organization Binding (Admin UI bắt buộc)

**Branch:** `feature/v3-runtime-bootstrap`  
**Đọc trước:** `KNOWLEDGE_ORG_STRUCTURE_BINDING.vi.md`, `KNOWLEDGE_DEPLOYMENT.vi.md`, `V3_3_B_SPACE_MAPPING_EVIDENCE.vi.md` và source thực tế.  
**Yêu cầu:** Implement + test + docs + commit local; **không push/deploy khi chưa được duyệt**.

## Mục tiêu không được cắt giảm

Admin chủ động quản lý binding Knowledge Space ↔ Organization/Brand/Campus bằng UI thực sự hoạt động. Không chấp nhận chỉ có data model, API, boot-time sync, mock UI hoặc dời UI sang phase khác.

## Trình tự

1. **Inspect first:** xác minh API/schema chính xác của Native Knowledge v3, ID Space vs scopeId, Folder/Article ACL, UI extension APIs, source resolver, current 7 Spaces/78 FAQ, metadata chưa commit. Báo sai khác so với design trước khi thay đổi phá vỡ dữ liệu.
2. **Data model:** tạo `knowledge_space_bindings` theo architecture doc; constraints, migration an toàn, seed idempotent từ các Spaces hiện có; bảo vệ admin override, xử lý orphan/conflict, giữ default ngoài hierarchy.
3. **Service:** create/bind/rebind/enable/disable, lifecycle hooks, reconciliation, preview/apply Sync, transaction/concurrency guards, audit, ACL admin. Không tự cấp native ACL rộng.
4. **Resolver:** đọc binding enabled và hợp lệ; validate org hierarchy trực tiếp; fail-closed; chain Organization/Brand/Campus chính xác; Native ACL và actor thực tế là lớp kiểm tra bắt buộc.
5. **UI:** tạo Knowledge → Space Bindings, bảng/filter, cascading entity selector, create/edit/rebind/enable/disable, chain preview, conflict/orphan indicators, Sync preview/apply, error states. Native-first; nếu không có block hỗ trợ thì làm custom UI tối thiểu, có kiểm chứng framework API. Giữ `/main/knowledge`.
6. **Validation:** backup trước write; test với runtime dev hoặc fixture an toàn; kiểm chứng bảo toàn 78 FAQ, 7+1 Spaces, không duplicate, isolation, quyền admin/user, disabled/reparent, ACL, race/rollback. Chỉ deploy lên `nocobase_v3` sau khi có chấp thuận riêng.
7. **Docs/evidence:** cập nhật deployment guide, kiến trúc, migration/rollback, screenshots UI, test matrix expected/actual, logs, blockers; commit local riêng biệt và báo hash + trạng thái.

## Các trường hợp phải test

- Admin tạo binding cho entity chưa bind; chọn Space không tương thích => từ chối, không di chuyển Article.
- Admin disable binding => resolver deny ngay; Sync không bật lại.
- Đổi Brand cha của Campus => chain thay đổi ngay, không lộ Brand cũ.
- Hai admin bind cùng Space đồng thời => chỉ một giao dịch thành công.
- Campus A không truy xuất Campus B; actor không có native ACL không đọc được dù Space được resolve.
- Sync chạy 2 lần => không trùng; không ghi đè ACL/naming đã chỉnh tay.
- Default Space không tự xuất hiện trong inheritance; 78 FAQ không thay đổi.
- API mutation từ user thường => forbidden.

## Stop conditions

Nếu không xác minh được native Space identity, ACL contract, hoặc đường mở rộng UI an toàn: dừng và báo blocker với bằng chứng, **không tự sửa Core/schema native, không tạo giả UI, không giả actor**. Nếu migration có nguy cơ mất dữ liệu: dừng trước write.

## Deliverables

- Source + migrations + UI hoàn chỉnh.
- Tests, screenshots và evidence.
- Cập nhật `docs/operations/KNOWLEDGE_DEPLOYMENT.vi.md` và tài liệu kiến trúc tại `docs/architecture/KNOWLEDGE_ORG_STRUCTURE_BINDING.vi.md` (đặt đường dẫn phù hợp repo).
- Commit local trên branch yêu cầu; không push/deploy.

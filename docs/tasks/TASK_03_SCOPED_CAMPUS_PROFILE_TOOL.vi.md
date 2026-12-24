# Task 3 — Đóng scope-leak của `dataSourceQuery` + luôn trả đủ field qua tool scoped mới

**Package:** `app-plugin-knowledge-tools` (tool mới + refactor), cấu hình `ai_employees.ai_assistant_service` (data, không phải migration)

## Hiện trạng

Hai vấn đề cùng một gốc, một đã biết từ trước (ghi trong `docs/operations/CAMPUS_KNOWLEDGE_SCOPE_FINDINGS_2026-12-24.vi.md`, **chưa từng được vá** — đã xác minh bằng `git log -S getActiveScopeProfile` trên toàn bộ lịch sử: chỉ xuất hiện trong văn bản docs, không có trong code đã commit), một mới phát hiện hôm nay:

1. **Scope-leak đã xác nhận bằng log thật** (session `f6b85693-...`): AI employee `ai_assistant_service` có skill `data-metadata`/`data-query` bật song song với 2 tool fail-closed của ta (`search_native_knowledge`, `select_active_campus`). Tool `dataSourceQuery` (framework native, `@nocobase/app-plugin-ai-employee`) chỉ kiểm tra ACL/role tĩnh của user chạy agent — **không biết** "integration này chỉ được tư vấn các campus trong `allowedCampusIds`". Khách hỏi về một campus ngoài phạm vi (`Vĩnh Hội`, integration chỉ cho phép campus 5) vẫn được agent trả lời đầy đủ địa chỉ/email/trạng thái của Vĩnh Hội qua `dataSourceQuery`, trong khi `active_campus_id` nội bộ (dùng cho `search_native_knowledge`) không đổi — khách nhận nhầm thông tin cơ sở.
2. **Thiếu field** (phát hiện hôm nay): cùng vì đi qua `dataSourceQuery`, model tự chọn field cần lấy (bắt buộc theo schema native: `fields: z.array(name).min(1).max(50)`, không có "lấy tất cả" mặc định) và luôn chọn một tập con hẹp (6-8 trong 17 field của `campuses`), bỏ sót `ward`, `openingHours`, `addressLine`, `province`, `mapUrl`, `timezone`.

Cả hai cùng một nguyên nhân: thông tin campus/brand/organization được lấy qua con đường generic, không scoped, để model tự quyết field — đúng phần `AGENTS.md` cảnh báo: "không giao LLM tự quyết định phạm vi truy cập". **Quan trọng:** nếu chỉ sửa theo hướng "yêu cầu model luôn lấy đủ field" mà không đóng scope-leak, mức rò rỉ sẽ **tăng** (rò nhiều field hơn của một campus ngoài phạm vi, thay vì ít field hơn).

## Goal

- Thông tin campus/brand/organization trả cho model luôn giới hạn đúng **một** campus đang active, đã được integration cho phép (và brand/org cha của nó) — không bao giờ là một campus bất kỳ được nêu tên trong câu hỏi.
- Thông tin đó luôn **đầy đủ mọi field** có liên quan, không phụ thuộc vào việc model có nhớ chọn đủ field hay không.

## Solution (ngắn gọn)

- Factor `resolveActiveScope(ctx)` ra khỏi `searchNativeKnowledge` hiện có (dòng 99-155: lấy `activeCampusId` từ `chatwootConversationContexts`, xác thực cả chuỗi Campus → Brand → Organization đều `active`, fail-closed ở mọi bước) thành hàm dùng chung; `searchNativeKnowledge` gọi lại hàm này, không đổi hành vi.
- Tool mới `get_active_scope_profile` (không nhận tham số nào — không thể bị lợi dụng để tra campus khác theo tên): dùng `resolveActiveScope`, trả **toàn bộ field** của campus/brand/organization đang active (địa chỉ, ward, district, province, phone, email, description, openingHours, mapUrl, timezone...).
- Cập nhật `ai_employees.ai_assistant_service` (qua admin API, không phải migration — đây là dữ liệu cấu hình sống, không có trong version control từ trước): gỡ `getCollectionNames`, `getCollectionMetadata`, `dataSourceCounting`, `dataSourceQuery` khỏi `enabledTools`/`skillSettings.tools`, gỡ skill `data-metadata`/`data-query` khỏi `enabledSkills`; thêm `get_active_scope_profile`. (`campus_schedules` hiện 0 dòng dữ liệu nên không mất chức năng thực tế nào.)
- Cập nhật `default_prompt`: câu hỏi địa chỉ/sđt/email/giờ hoạt động của cơ sở đang tư vấn → `get_active_scope_profile`; câu hỏi "có bao nhiêu/những cơ sở nào" → `select_active_campus` (`intentType: inquire_area`, đã scoped đúng từ trước); câu hỏi FAQ/chính sách → `search_native_knowledge` (không đổi). Áp dụng cùng lúc với Task 4 (một PATCH duy nhất lên `default_prompt`).
- Test mới cho `get_active_scope_profile`: fail-closed không có context hợp lệ; không bao giờ trả thông tin của campus khác ngoài active, dù tool không nhận tham số.

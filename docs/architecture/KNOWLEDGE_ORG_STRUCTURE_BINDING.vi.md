# Knowledge ↔ Organization Structure Binding

Business-Assistant giữ một Native Knowledge Space cho mỗi Organization, Brand và Campus. Binding application-level dùng `(spaceId, entityType, entityId)`; không sửa bảng Knowledge native.

Chuỗi kế thừa được tính từ Organization Structure hiện tại: `Campus → Brand → Organization`. Chỉ binding `enabled` và `valid`, Space tồn tại và hierarchy hợp lệ mới được resolver sử dụng. Mọi trường hợp thiếu, orphan hoặc conflict đều fail-closed.

Admin quản lý binding tại `/main/knowledge-space-bindings`: xem, tạo, sửa, bật/tắt và refresh. Native folder/article ACL vẫn là lớp quyền nội dung độc lập; binding không tự cấp ACL.

Migration `202612210003_create_knowledge_space_bindings` tạo collection application-level với unique Space và unique entity binding. Sync hiện tại giữ Space/Article/FAQ, không xóa cứng và không tự bật lại binding disabled.

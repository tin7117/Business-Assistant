# Knowledge — Trạng thái và bàn giao

Ngày cập nhật: 2026-12-21

## Trạng thái hiện tại

Knowledge native NocoBase 3 đã được triển khai trên Development runtime `nocobase_v3`.

Evidence runtime hiện tại:

- NocoBase container: healthy.
- `/main/`: HTTP 200.
- Native Knowledge Space: 11.
- Space Binding Organization/Brand/Campus: 11.
- Native Knowledge documents: 80. Hai document ngoài bộ FAQ ban đầu là dữ liệu synthetic/POC đã tồn tại trong Development và cần được phân loại hoặc dọn riêng trước khi production import.
- Không sử dụng Native Knowledge thương mại, vector database hoặc custom RAG engine.

## Đã hoàn thành

- Native Knowledge UI duy nhất tại `/main/knowledge`.
- Tạo Folder và Article qua Native Knowledge UI.
- Metadata topic được quản lý bằng panel companion khi edit article.
- Space được provision theo Organization, Brand và Campus.
- Space Binding admin page tại `/main/knowledge-space-bindings`; route vẫn hoạt động nhưng đã ẩn khỏi sidebar để debug.
- Space mới được nạp động từ danh sách entity, không còn giới hạn Campus cố định.
- Space label hiển thị theo dạng `type: name (id)`.
- Tạo Organization/Brand/Campus mới provision Space và binding tương ứng.
- Parent selector hiển thị title thay vì ID.
- Xóa entity cập nhật danh sách UI ngay.
- Backup trước các thay đổi runtime đã được tạo trong `/mnt/nvme/backups/business-assistant`.

## Giới hạn còn lại

- Chưa có mapping native trực tiếp `Permission Set → từng Space`.
- Phần `knowledgeMemberships` đã được rollback theo quyết định owner; không dùng custom membership ACL.
- Quyền Knowledge hiện vẫn phụ thuộc Permission Set/native resolver và Space Binding hiện có; chưa nghiệm thu ACL theo từng user/campus.
- Chưa triển khai Chatwoot integration trong V3.
- Chưa đánh dấu Knowledge production-ready hoặc AI grounding PASS.

## Điểm dừng để chuyển phase

Knowledge được chốt ở mức Development foundation. Bước tiếp theo là tích hợp Chatwoot với AI Employee để kiểm tra khả năng hội thoại và execution thực tế. Không tiếp tục mở rộng Knowledge ACL, import thêm dữ liệu hoặc xây retrieval engine trong phase này.

## Runtime deployment

- Image: `business-assistant:nocobase3-space-binding`
- Container: `business-assistant-nocobase-1`
- Database: `nocobase_v3`
- Services Chatwoot, Gateway, PostgreSQL và Redis không bị thay đổi trong lần cập nhật cuối.

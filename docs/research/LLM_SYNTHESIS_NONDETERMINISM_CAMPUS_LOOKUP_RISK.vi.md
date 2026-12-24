# Rủi ro: LLM tổng hợp câu trả lời không ổn định khi tra cứu campus qua `dataSourceQuery`

**Repository:** `Business-Assistant`
**Branch:** `feature/v3-runtime-bootstrap`
**Trạng thái:** CẦN NGHIÊN CỨU LẠI / THEO DÕI THÊM — chưa kết luận chắc chắn, chưa có fix
**Liên quan:** `docs/operations/CAMPUS_KNOWLEDGE_SCOPE_FINDINGS_2026-12-24.vi.md` (Fix #2 — `get_active_scope_profile`)
**Thời điểm ghi nhận:** 2026-12-24 (Asia/Ho_Chi_Minh)

## Tóm tắt

Cùng một câu hỏi ("tôi muốn tư vấn cơ sở Thạnh Mỹ Tây"), cùng một luồng tool-call (`getSkill` → `getCollectionNames` → `getCollectionMetadata` → `getSkill` → `dataSourceQuery`), cùng một kết quả tool trả về (đầy đủ và đúng, gồm cả Thạnh Mỹ Tây), nhưng AI employee trả lời **sai ở một lần, đúng ở lần khác**. Đây là hiện tượng không ổn định (non-deterministic) ở chính bước LLM tổng hợp câu trả lời cuối, chưa rõ nguyên nhân sâu xa, cần theo dõi thêm trước khi kết luận chắc chắn.

## Diễn biến đã quan sát

### Lần 1 — FAIL (conversation Chatwoot 40, session `ce6ff2a0-95cf-4d3f-b1bc-14a8da32c1ec`, 2026-12-24 00:24)

- Khách: "tôi muốn tư vấn cơ sở Thạnh Mỹ Tây"
- Agent gọi tuần tự: `getSkill(data-metadata)` → `getCollectionNames` → `getCollectionMetadata(campuses)` → `getSkill(data-query)` → `dataSourceQuery({collection:"campuses", filter:[{field:"status",operator:"eq",value:"active"}]})` (không lọc theo tên).
- Kết quả tool trả về **đầy đủ 6 campus active**, gồm **Thạnh Mỹ Tây với địa chỉ đúng** ("591 Điện Biên Phủ", ward "Thạnh Mỹ Tây"...).
- Câu trả lời cuối của agent: *"Dạ,, hiện tại em chưa có thông tin chính xác về nội dung này để tư vấn cho Anh/Chị ạ..."* — **sai**, dù dữ liệu đúng đã có sẵn trong context ngay trước đó.

### Lần 2 — PASS (conversation Chatwoot mới, session `b3e464cf-e902-4f3a-a806-16342f3875d0`, 2026-12-24 00:38)

- Khách: "xin chào, tôi muốn tư vấn cơ sở Thạnh Mỹ Tây"
- Agent gọi **đúng cùng chuỗi tool** với **cùng dạng filter** (`status=active`, không lọc tên).
- Kết quả tool trả về **cùng format, cùng 6 campus**, Thạnh Mỹ Tây vẫn ở vị trí thứ 5 trong danh sách (Vĩnh Hội đứng đầu ở cả 2 lần).
- Câu trả lời cuối của agent: *"Dạ, hiện tại bên em có cơ sở Thạnh Mỹ Tây với thông tin như sau ạ: Địa chỉ: 591 Điện Biên Phủ..."* — **đúng**.

### Đã loại trừ các nguyên nhân sau (bằng chứng cụ thể)

- **Không phải do dữ liệu tool sai/thiếu**: đã kiểm tra `content` đầy đủ (không bị cắt bớt) của cả 2 lần gọi `dataSourceQuery` — cả hai đều trả về chính xác và đầy đủ như nhau.
- **Không phải do thay đổi cấu hình AI employee**: `ai_employees.updated_at = 2026-12-21 16:52:41`, không đổi từ trước cả 2 lần test — `skill_settings`, `about`, `defaultPrompt` giống hệt nhau ở cả 2 lần.
- **Không phải do code của `app-plugin-knowledge-tools`**: `dataSourceQuery`/`getCollectionNames`/`getCollectionMetadata` là tool/skill có sẵn của `@nocobase/app-plugin-ai-employee`, không bị đụng tới bởi các thay đổi trong phiên làm việc này (chỉ sửa `searchNativeKnowledge`, chạy sau và không liên quan tới collection `campuses`).
- **Không phải do thiếu điều kiện lọc tên nói chung**: đã so khớp lịch sử — trong 39/41 lần gọi `dataSourceQuery` trên `campuses` trước đó, hầu hết có lọc theo tên khi khách hỏi về 1 campus cụ thể; 2 lần gần nhất (cả fail và pass) đều KHÔNG lọc tên nhưng 1 lần fail, 1 lần pass — nên bản thân việc thiếu filter tên không phải là biến số quyết định kết quả đúng/sai (nó trả về đủ dữ liệu, chỉ là danh sách thay vì 1 bản ghi).

### Giả thuyết hiện tại

Khác biệt nằm ở **bước LLM đọc một danh sách nhiều phần tử (6 campus) và tự trích ra đúng 1 phần tử khách cần**, thay vì nhận thẳng dữ liệu đã được lọc sẵn chỉ còn 1 campus. Đây là hành vi xác suất (sampling) của model `gemini-3.5-flash-lite` — cùng input nhưng không đảm bảo cùng output ở bước tổng hợp câu trả lời. Chưa có bằng chứng chỉ ra pattern/điều kiện cụ thể gây ra lần fail — cần thêm dữ liệu để kết luận chắc chắn (ví dụ: do độ dài danh sách, do vị trí Thạnh Mỹ Tây không phải đầu/cuối danh sách, do nhiệt độ/sampling của model, hay do một yếu tố khác chưa quan sát được).

## Vì sao cần theo dõi thêm, chưa kết luận chắc chắn

- Chỉ có **1 lần fail quan sát được** trong số nhiều lần hỏi tương tự — chưa đủ để xác định tỷ lệ lỗi (ví dụ: 1/5, 1/20...) hay điều kiện kích hoạt cụ thể.
- Chưa thử nghiệm có kiểm soát (ví dụ: lặp lại cùng câu hỏi N lần liên tiếp trong môi trường test để đo tần suất fail) để xác nhận đây đúng là nondeterminism ngẫu nhiên chứ không phải một điều kiện ẩn (ví dụ: thời điểm trong ngày, tải hệ thống, độ dài hội thoại trước đó...).
- Chưa loại trừ hoàn toàn khả năng có liên quan tới thời điểm dev server vừa restart nhiều lần trước conversation 40 (dù bằng chứng timing cho thấy request này chạy ~90 giây sau khi server đã ổn định trở lại) — nên vẫn ghi nhận là một biến số chưa kiểm chứng kỹ.

## Liên hệ tới Fix #2 đã đề xuất (chưa áp dụng)

Dù chưa kết luận chắc nguyên nhân gốc, hướng khắc phục **`get_active_scope_profile`** (tool mới, không nhận tham số, trả thẳng đúng 1 campus/brand/organization đang active — không phải danh sách để model tự chọn lọc) đã mô tả trong `docs/operations/CAMPUS_KNOWLEDGE_SCOPE_FINDINGS_2026-12-24.vi.md` sẽ **loại bỏ hoàn toàn lớp rủi ro này**, vì không còn bước "model tự trích đúng 1 phần tử từ danh sách nhiều phần tử" nữa — bất kể nguyên nhân gốc của nondeterminism này là gì.

## Việc cần làm tiếp (đề xuất, chưa thực hiện)

1. Nếu muốn xác nhận chắc chắn đây là nondeterminism ngẫu nhiên: lặp lại câu hỏi "tôi muốn tư vấn cơ sở Thạnh Mỹ Tây" nhiều lần (ví dụ 10–20 lần) trong môi trường test riêng, đo tỷ lệ agent trả lời đúng/sai, không cần thay đổi code.
2. Theo dõi thêm các conversation thật tiếp theo (trước khi áp dụng Fix #2) để xem tần suất hiện tượng này tái diễn.
3. Khi áp dụng Fix #2, so sánh tỷ lệ lỗi trước/sau để xác nhận giả thuyết (nếu lỗi biến mất hoàn toàn sau Fix #2, càng củng cố kết luận nguyên nhân nằm ở bước model tự chọn lọc danh sách).

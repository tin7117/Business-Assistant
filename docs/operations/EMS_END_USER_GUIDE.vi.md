# Hướng dẫn sử dụng AI Admission Consultant

AI Admission Consultant là trợ lý tư vấn tuyển sinh trên EMS. Tài liệu này dành cho nhân viên chăm sóc khách hàng, tư vấn viên và người quản lý vận hành.

## 1. Trợ lý có thể hỗ trợ gì?

Trợ lý có thể:

- Chào hỏi và tiếp nhận nhu cầu của phụ huynh.
- Giới thiệu các cơ sở đang hoạt động.
- Tư vấn thông tin của cơ sở mà phụ huynh đang chọn.
- Trả lời dựa trên các tài liệu đã được nhà trường duyệt.
- Chuyển cuộc trò chuyện cho nhân viên khi câu hỏi nằm ngoài phạm vi hoặc cần tư vấn riêng.

Trợ lý không được tự đoán thông tin. Khi không có tài liệu phù hợp, trợ lý phải nói rõ chưa có thông tin hoặc đề nghị gặp nhân viên.

## 2. Phạm vi và nguyên tắc trả lời

Trợ lý chỉ trả lời dựa trên:

- Thông tin của Organization, Brand và Campus đang được phép tư vấn.
- Các tài liệu Knowledge đã được nhà trường kiểm duyệt.
- Thông tin hành chính đang hoạt động trong hệ thống.
- Những lời chào hỏi và giao tiếp cơ bản, lịch sự.

Trợ lý sẽ không:

- Tự bịa hoặc suy đoán khi không tìm thấy thông tin được kiểm duyệt.
- Dùng kiến thức chung của mô hình để thay thế cho tài liệu của nhà trường.
- Trả lời câu hỏi về cơ sở nằm ngoài phạm vi được duyệt.
- Lấy thông tin của cơ sở khác để trả lời thay cho cơ sở đang được hỏi.
- Tự so sánh các cơ sở nếu không có nội dung so sánh được nhà trường phê duyệt.
- So sánh trường với trường khác, tổ chức khác hoặc đối thủ nếu không có tài liệu được duyệt.
- Tự đưa ra cam kết về chất lượng, học phí, chương trình, chính sách hoặc dịch vụ.
- Thêm các tính từ quảng bá như “rộng rãi”, “thoáng mát”, “an toàn”, “tốt nhất” nếu tài liệu không nêu rõ.

Khi câu hỏi vượt ngoài phạm vi, trợ lý sẽ nói chưa có thông tin đã được xác minh hoặc đề nghị chuyển sang nhân viên tư vấn.

## Bảo vệ thông tin cá nhân

AI Admission Consultant chỉ sử dụng thông tin cá nhân khi cần thiết cho yêu cầu hiện tại. Số điện thoại, email, địa chỉ nhà riêng, mã định danh, thông tin sức khỏe của trẻ và nội dung riêng tư không cần thiết sẽ được hạn chế sử dụng và che/mask trong log, evidence hoặc báo cáo.

- Không tự yêu cầu thêm thông tin nhạy cảm nếu chưa cần thiết.
- Không lặp lại thông tin cá nhân trong câu trả lời nếu không phục vụ trực tiếp cho câu hỏi.
- Không dùng thông tin của một phụ huynh để trả lời cho phụ huynh khác.
- Khi handoff, chỉ chuyển phần thông tin cần thiết cho nhân viên tiếp tục hỗ trợ.
- Ẩn thông tin trong log không đồng nghĩa với xóa cuộc trò chuyện gốc trong EMS.

### Trường hợp bắt đầu bằng cơ sở ngoài phạm vi

Nếu tin nhắn đầu tiên đã chỉ rõ một cơ sở không thuộc phạm vi của kênh tư vấn, ví dụ:

```text
Tôi muốn được tư vấn cơ sở Nhà Bè
```

hệ thống phải xử lý theo nguyên tắc an toàn:

- Không trả lời nội dung Knowledge của cơ sở đó.
- Không tự chuyển sang một cơ sở khác để trả lời thay.
- Không dùng lại Knowledge hoặc Campus của cuộc trò chuyện trước.
- Không để AI tự suy đoán câu trả lời.
- Có thể im lặng ở phía AI và chuyển yêu cầu cho nhân viên theo cấu hình handoff của EMS.

Nếu kênh được cấu hình để gửi thông báo, trợ lý chỉ được gửi lời mời chuyển nhân viên đã được phê duyệt. Trong mọi trường hợp, không được tiếp tục tư vấn như thể cơ sở ngoài phạm vi là cơ sở hợp lệ.

## 3. Cách bắt đầu cuộc trò chuyện

Phụ huynh có thể nhắn tự nhiên, ví dụ:

```text
Xin chào
```

```text
Tôi muốn tìm hiểu về cơ sở Thạnh Mỹ Tây
```

```text
Cho tôi hỏi chương trình học của trường
```

Không cần dùng câu lệnh đặc biệt hay cú pháp cố định.

## 4. Khi phụ huynh chọn một cơ sở

Ví dụ:

```text
Tôi muốn tư vấn cơ sở Thạnh Mỹ Tây
```

Nếu cơ sở này thuộc phạm vi được phép tư vấn, trợ lý sẽ ghi nhớ cơ sở đó cho cuộc trò chuyện hiện tại. Những câu hỏi tiếp theo sẽ được hiểu trong phạm vi cơ sở này.

Ví dụ:

```text
Địa chỉ ở đâu?
```

```text
Bé có được uống sữa ở trường không?
```

Trợ lý sẽ ưu tiên thông tin của cơ sở Thạnh Mỹ Tây và các thông tin chung được nhà trường cho phép sử dụng.

## 5. Khi đổi sang cơ sở khác

Phụ huynh chỉ cần nói rõ cơ sở mới:

```text
Bây giờ tư vấn cho tôi cơ sở Bình Lợi Trung
```

Từ thời điểm đó, trợ lý sẽ chuyển sang cơ sở Bình Lợi Trung nếu cơ sở này được phép tư vấn.

Nếu cơ sở mới không nằm trong phạm vi của kênh tư vấn, trợ lý sẽ không sử dụng thông tin của cơ sở cũ để trả lời thay thế.

Trường hợp phụ huynh bắt đầu bằng một cơ sở ngoài phạm vi cũng áp dụng nguyên tắc này: AI không tiếp tục trả lời bằng dữ liệu của Campus trước đó và có thể im lặng để chờ quy trình handoff.

## 6. Khi hỏi danh sách hoặc số lượng cơ sở

Các câu hỏi tổng quan như sau không làm thay đổi cơ sở đang được tư vấn:

```text
Trường có bao nhiêu cơ sở?
```

```text
Các cơ sở của trường nằm ở đâu?
```

```text
Cho tôi danh sách các cơ sở đang hoạt động
```

Trợ lý chỉ tính các cơ sở đang hoạt động và chỉ hiển thị những cơ sở thuộc phạm vi được phép.

## 7. Khi không có thông tin phù hợp

Nếu tài liệu được duyệt không có câu trả lời, trợ lý có thể trả lời theo hướng:

```text
Dạ, hiện tại em chưa có thông tin đã được xác minh về nội dung này. Anh/Chị có muốn gặp nhân viên tư vấn không ạ?
```

Trợ lý không được tự thêm các nhận xét như “rộng rãi”, “thoáng mát”, “an toàn” hoặc các thông tin quảng bá nếu tài liệu được duyệt không có nội dung đó.

## 8. Khi cần gặp nhân viên tư vấn

Trợ lý có thể đề nghị chuyển người thật khi:

- Phụ huynh hỏi về một cơ sở ngoài phạm vi tư vấn.
- Câu hỏi không có trong tài liệu được duyệt.
- Phụ huynh cần tư vấn riêng hoặc cần xử lý thủ công.
- Phụ huynh đồng ý gặp nhân viên sau khi được đề nghị.

### Handoff hoạt động như thế nào?

Mỗi Inbox trên EMS cần được cấu hình sẵn một team/nhóm nhân viên tiếp nhận handoff. Khi handoff xảy ra:

1. Trợ lý dừng tư vấn AI trong phạm vi của yêu cầu đó.
2. Hệ thống ghi nhận cuộc trò chuyện cần nhân viên hỗ trợ.
3. EMS tự chuyển cuộc trò chuyện cho team đã gắn với Inbox.
4. EMS assign cuộc trò chuyện cho nhân viên phù hợp trong team theo cơ chế phân công của EMS.
5. Nhân viên tiếp tục trao đổi trực tiếp với phụ huynh.

Người vận hành không cần tự sao chép nội dung cuộc trò chuyện sang một kênh khác. Tuy nhiên, team và nhân viên nhận handoff phải được cấu hình sẵn trong EMS; nếu Inbox chưa có team nhận, handoff có thể không đến đúng người.

Khi được hỏi:

```text
Anh/Chị có muốn gặp nhân viên tư vấn không ạ?
```

Phụ huynh có thể trả lời tự nhiên như:

```text
Được
```

```text
Đồng ý
```

```text
Ok, nhờ nhân viên hỗ trợ
```

Hệ thống sẽ ghi nhận yêu cầu chuyển tiếp. Tùy cấu hình vận hành, nhân viên có thể tiếp nhận trực tiếp trên EMS.

Sau khi phụ huynh xác nhận, không nên tiếp tục đặt câu hỏi mới cho AI trong cùng yêu cầu handoff. Hãy chờ nhân viên được assign tiếp nhận cuộc trò chuyện.

## 9. Những điều nhân viên cần lưu ý

- Không xóa hoặc sửa nội dung cuộc trò chuyện để làm thay đổi phạm vi cơ sở.
- Khi muốn đổi cơ sở, hãy yêu cầu phụ huynh nói rõ tên cơ sở mới.
- Nếu trợ lý trả lời thiếu thông tin, không tự khẳng định nội dung đó là chính xác; hãy chuyển cho nhân viên.
- Nếu phụ huynh hỏi về học phí, lịch học, chính sách hoặc thông tin cụ thể, cần kiểm tra câu trả lời có nguồn từ tài liệu của trường.
- Khi thấy câu trả lời không phù hợp, ghi nhận lại câu hỏi để người quản lý cập nhật tài liệu Knowledge.

## 10. Ví dụ các luồng thường gặp

### Tư vấn thành công

```text
Phụ huynh: Tôi muốn tìm hiểu cơ sở Thạnh Mỹ Tây
Trợ lý: Dạ, em sẽ hỗ trợ thông tin về cơ sở Thạnh Mỹ Tây ạ.
Phụ huynh: Bé có được uống sữa ở trường không?
Trợ lý: [Trả lời theo tài liệu đã duyệt của cơ sở Thạnh Mỹ Tây]
```

### Không có thông tin

```text
Phụ huynh: Phòng học rộng bao nhiêu mét vuông?
Trợ lý: Dạ, hiện tại em chưa có thông tin đã được xác minh về nội dung này ạ.
```

### Cơ sở ngoài phạm vi

```text
Phụ huynh: Tư vấn giúp tôi cơ sở Nhà Bè
Trợ lý: Dạ, em chưa thể tư vấn cơ sở này trong kênh hiện tại. Anh/Chị có muốn gặp nhân viên tư vấn không ạ?
```

### Hỏi tổng quan

```text
Phụ huynh: Trường có bao nhiêu cơ sở đang hoạt động?
Trợ lý: [Trả số lượng thực tế từ dữ liệu đang hoạt động]
```

## 11. Khi cần báo lỗi

Gửi cho người quản lý:

- Nội dung câu hỏi của phụ huynh.
- Tên kênh: Messenger hoặc Telegram.
- Tên cơ sở đang được tư vấn, nếu có.
- Câu trả lời của trợ lý.
- Thời điểm xảy ra lỗi.

Không gửi API token, webhook secret hoặc thông tin đăng nhập trong báo cáo lỗi.

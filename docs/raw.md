Nghiên cứu và tạo Task handofff cho human chatwoot -> mục đích là khi tin nhắn tới, chỉ trả lời các cơ sở trong phạm vi cho phép. Trường hợp xác định được cơ sở tồn tại (nghiên cứu thêm có thể phân biệt được đó là câu hỏi để cốt cơ sở hay không, vd cần biết thông tin về chi nhánh Quận 6 -> chốt cơ sở vẫn là quận 6) 
1. Nếu AI Employee chưa từng tham gia chat (chưa từng gửi message nào trong conversation ), hãy im lặng, không trả lời, -> handofff cho nhân viên chatwoot
2. Nếu đã từng có tham gia hội thoại -> chốt trả lời: em không có thông tin để tư vấn cơ sở này, anh/chị có muốn gặp nhân viên tư vấn không ạ? -> nếu khách chốt thì handofff -> trả lời đã chuyển thông tin cho nhân viên, vui lòng chờ giây lát
Chỉ nghiên cứu và tạo task, chưa code hay commit

=> có 6 cơ sở active, được phép tư vấn 5 cơ sở, lúc này cần trả lời danh sách cơ sở là 6, nhưng báo rằng chỉ được quyền tư vấn 5

các thông tin cá nhân thì lưu lại trong database và không gửi lên LLM, thay thế bằng các shortcode, khi trả lời nếu cần thì sẽ replace shortcode thành các thông tin thật
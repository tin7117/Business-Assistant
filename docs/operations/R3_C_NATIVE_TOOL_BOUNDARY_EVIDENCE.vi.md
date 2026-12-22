# R3-C — Native Tool Boundary Evidence

## Phạm vi

Execution kiểm thử câu hỏi `Small Wonder có bao nhiêu cơ sở?` trên Development runtime. Không gửi outbound mới ra Chatwoot.

## Kết quả runtime

- Container: `business-assistant-nocobase-1` — `running/healthy`.
- Image hiện tại: `sha256:2fc4aef0...`.
- Workflow active: `chatwoot-ai-response`, `version-8`.
- Event kiểm thử mới nhất: `social_events.id=60`.
- Workflow execution: `404591952789504`.
- Nội dung: `Small Wonder có bao nhiêu cơ sở?`.
- Workflow status: `completed`.

## Phát hiện artifact

Container mới chứa artifact workflow:

```text
/app/dist/workflows/chatwoot-ai-response/ea329a4f1961852daa3bf2aacd3a0bbd6e5efe97c3991ac6044dfdd8417e3a68/
```

Artifact này có mã diagnostic `r3c_ai_tool_boundary`.

Tuy nhiên log runtime của execution mới ghi rõ:

```text
artifactDigest=603d73c4f9f53bc45cd80f4728b34585766f90222865a1b88c21f5b6226982a4
```

Do đó revision đang chạy vẫn tham chiếu artifact cũ `603d73c4...`, không phải artifact mới `ea329a4f...`. Vì vậy `r3c_ai_tool_boundary` không thể xuất hiện trong log dù source và image đã được cập nhật.

## Đối chiếu source

Source mới đã dùng native lifecycle:

- `AgentServiceFactory.createAIEmployee()`.
- actor thực tế từ Workflow principal.
- `state.sessionId`.
- `conversation.options.skillSettings`.
- `enabledSkills`: `data-metadata`, `data-query`.
- `enabledTools`: `search_native_knowledge`, `dataSourceCounting`, `dataSourceQuery`, `getCollectionNames`, `getCollectionMetadata`.

Instrumentation chỉ ghi metadata tool/actor/session, không ghi prompt, secret hoặc nội dung khách hàng.

## Đồng bộ artifact sau kiểm tra

Đã kích hoạt pending artifact bằng native Workflow API:

```text
POST /api/workflows/ea329a4f1961852daa3bf2aacd3a0bbd6e5efe97c3991ac6044dfdd8417e3a68/enable
```

Kết quả runtime:

```text
workflow id: 9
version: version-9
hash: ea329a4f1961852daa3bf2aacd3a0bbd6e5efe97c3991ac6044dfdd8417e3a68
enabled: true
current: true
pendingArtifact: null
```

Artifact mới hiện là artifact active. Execution cũ `404591952789504` không được replay tự động; cần event mới để xác minh boundary log trên version-9.

## Kết luận

```text
R3_C_EXECUTION_TRIGGER: PASS
R3_C_IMAGE_DEPLOYMENT: PASS
R3_C_WORKFLOW_ARTIFACT_SYNC: PASS
R3_C_EFFECTIVE_TOOL_LIST: NOT_VERIFIED
R3_C_DATA_SOURCE_COUNTING: NOT_VERIFIED
R3_C_DATA_SOURCE_QUERY: NOT_VERIFIED
R3_C_STRUCTURED_DATA_GROUNDING: BLOCKED

`R3_C_EFFECTIVE_TOOL_LIST` và các gate data tool vẫn `NOT_VERIFIED` cho đến khi có execution mới trên `version-9`.

## Synthetic trigger attempt

Đã kiểm tra các public API routes trong runtime:

```text
POST /api/workflows/9/trigger -> 404 ROUTE_NOT_FOUND
POST /api/workflows/9/execute -> 404 ROUTE_NOT_FOUND
POST /api/workflows:trigger -> 404 ROUTE_NOT_FOUND
```

Các route này không phải contract của NocoBase 3. Không sử dụng chúng để giả lập execution. `workflow.trigger()` chỉ được resolve nội bộ trong `app-plugin-chatwoot-bridge` sau webhook authentication; không có public route tương đương để gọi trực tiếp mà không sửa plugin hoặc bypass boundary.

Vì vậy chưa thể tạo execution synthetic từ runtime hiện tại mà không thêm một harness tạm thời hoặc gửi một webhook hợp lệ. Không đọc secret, không bypass HMAC và không mở outbound.
```

## Bản vá tối thiểu đề xuất — chưa triển khai

Đồng bộ/rebuild artifact của revision `version-8` để runtime sử dụng artifact chứa source mới, sau đó chạy lại đúng một execution synthetic và thu log `r3c_ai_tool_boundary`. Chưa thay đổi outbound, collection, permission hoặc NocoBase Core.

Không cần tạo conversation mới để sửa lỗi này; lỗi nằm ở artifact digest của Workflow.

## Runtime CLI execution — version-9

Đã chạy CLI nội bộ `chatwoot-bridge r3c-trigger` trong container. CLI gọi cùng `workflow.trigger()` nội bộ của Bridge, không đi qua HTTP webhook và không đọc secret.

```text
executionId: 404596331642880
workflowId: 9
artifactDigest: ea329a4f1961852daa3bf2aacd3a0bbd6e5efe97c3991ac6044dfdd8417e3a68
actorId: 404381474226176
employee: ai_assistant_service
sessionId: 606f2b25-26fd-4c56-a961-12333c286152
outbound: disabled
```

Registry thực tế có `getSkill`, `dataSourceCounting`, `dataSourceQuery`, `getCollectionNames`, `getCollectionMetadata` và `search_native_knowledge`.

Database trace của session:

```text
search_native_knowledge -> success
dataSourceCounting -> not called
dataSourceQuery -> not called
getCollectionNames -> not called
getCollectionMetadata -> not called
getSkill -> not called
```

## Root cause

Artifact sync đã PASS và native tools đã có trong registry. Theo source `AIEmployeeAgentContextProvider.getAgentTools()` của `@nocobase/app-plugin-ai-employee`, các tool thuộc skill chỉ được kích hoạt sau khi Skill được load; `getSkill` là system tool dùng để load skill. Runtime trace chứng minh model không gọi `getSkill(data-query)`, nên `dataSourceCounting`/`dataSourceQuery` chưa được kích hoạt. Model chỉ chọn `search_native_knowledge`.

```text
R3_C_WORKFLOW_ARTIFACT_SYNC: PASS
R3_C_SYNTHETIC_EXECUTION: PASS
R3_C_REGISTERED_TOOLS: PASS
R3_C_GET_SKILL_CALLED: FAIL
R3_C_DATA_SOURCE_COUNTING_CALLED: FAIL
R3_C_DATA_SOURCE_QUERY_CALLED: FAIL
R3_C_STRUCTURED_DATA_GROUNDING: BLOCKED
```

Chưa có bằng chứng cho `COLLECTION_NOT_DISCOVERABLE` hoặc `RESOURCE_NOT_AUTHORIZED`, vì structured tools chưa được gọi.

## Version-10 deployment and runtime result

Đã build đúng commit `c559e69`, recreate duy nhất service `nocobase --no-deps`, giữ nguyên `nocobase_v3` và volume storage. Artifact mới được native Workflow API kích hoạt:

```text
workflow: chatwoot-ai-response
version: version-10
workflowId: 10
artifactDigest: 383d2c492d5fcedfdba037816d4fff7fc9c7e9b02695055518e2ba298c640efe
enabled: true
current: true
pendingArtifact: null
```

CLI trigger nội bộ đã chạy đúng một execution synthetic, outbound disabled:

```text
executionId: 404597713666048
actorId: 404381474226176
employee: ai_assistant_service
sessionId: dcdbb15c-a811-4f41-a529-ce29db40ec1c
artifactDigest: 383d2c492d5fcedfdba037816d4fff7fc9c7e9b02695055518e2ba298c640efe
```

Kết quả tool trace:

```text
getSkill                -> not called
dataSourceCounting      -> not called
dataSourceQuery         -> not called
getCollectionNames      -> not called
getCollectionMetadata   -> not called
search_native_knowledge -> called, success, content=[]
```

AI response thực tế là fallback vì không có structured evidence; không trả ra số `5`. Vì vậy prompt/tool-selection change chưa đủ để model tự progressive-load `data-query`.

```text
R3_C_DEPLOY_VERSION_10: PASS
R3_C_ARTIFACT_EXECUTION: PASS
R3_C_GET_SKILL_CALLED: FAIL
R3_C_DATA_SOURCE_COUNTING_CALLED: FAIL
R3_C_DATA_SOURCE_QUERY_CALLED: FAIL
R3_C_STRUCTURED_DATA_GROUNDING: FAIL
R3_C_OVERALL: BLOCKED
```

## R3-C prompt/tool-selection attempt

Đã cập nhật source theo hướng tối thiểu:

- `search_native_knowledge` không còn `autoCall: true`.
- Mô tả tool nêu rõ chỉ dùng cho FAQ/article/policy/procedure, không dùng cho structured Organization Structure.
- System prompt yêu cầu `getSkill(data-metadata)` → `getSkill(data-query)` → `dataSourceCounting`/`dataSourceQuery` cho câu hỏi số lượng, danh sách và thông tin hành chính.
- CLI synthetic đặt `R3C_OUTBOUND_DISABLED=1`.

Build tạo artifact mới:

```text
383d2c492d5fcedfdba037816d4fff7fc9c7e9b02695055518e2ba298c640efe
```

Artifact mới chưa được publish vào registry của app process hiện tại. NocoBase kiểm tra checksum và từ chối việc thay payload trong thư mục hash active; không sửa hash thủ công. Artifact active nguyên bản đã được khôi phục từ image để tránh làm hỏng runtime.

Vì vậy chưa chạy lại execution với prompt mới và chưa thể đánh dấu R3-C PASS. Kết quả cuối cùng có bằng chứng vẫn là execution `404596331642880`: model không gọi `getSkill` và không gọi structured tools.

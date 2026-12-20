# V3.3-A — Native Knowledge Capability Assessment

Ngày đánh giá: 20-12-2026  
Baseline: `a8e96c2`  
Runtime: NocoBase 3, `http://localhost:13000/main`, database `nocobase_v3`

## Kết luận

`V3.3_A_DESIGN_READY`.

Trong release set đang cài, chưa tìm thấy package Knowledge, Vector hoặc Embedding chính thức trong `src/nocobase/package.json` và `node_modules/.pnpm`. Không có bằng chứng để tái sử dụng Knowledge plugin của NocoBase 2. Khuyến nghị **Option B — native collections + Repository + code-first UI**, với PostgreSQL filtering/FTS/trigram được benchmark trước khi cân nhắc semantic retrieval.

Đây là research-only; chưa tạo collection, migration, import hoặc thay đổi runtime.

## Capability matrix

| Capability | Status | Evidence |
|---|---|---|
| NocoBase 3 app/server | `RUNTIME_VERIFIED` | Runtime `/main` HTTP 200; pinned dependencies trong `src/nocobase/package.json` |
| Native Repository/API | `RUNTIME_VERIFIED` | Organization Foundation routes và CRUD đang chạy |
| Native relations/constraints | `RUNTIME_VERIFIED` | `database/main/migrations/202612200001_create_organization_foundation.ts` |
| Official Knowledge package | `TO_VERIFY_IN_RELEASE_SOURCE` | Không có dependency Knowledge trong manifest hiện tại |
| Knowledge Base/Space/Documents/FAQ lifecycle | `UNKNOWN` | Chưa có implementation tương ứng trong installed release set |
| Native vector/embedding retrieval | `UNSUPPORTED_IN_CURRENT_SET` | Không có package vector/embedding trong dependency set |
| Native ACL | `RUNTIME_VERIFIED` nền tảng, Knowledge scope `TO_VERIFY` | Authorization packages có; chưa test Knowledge dưới non-admin |
| Attachments/versioning/import-export | `TO_VERIFY_IN_RELEASE_SOURCE` | Chưa có Knowledge-specific contract |

Không suy diễn capability từ package name; các kết luận trên dựa trên manifest, pnpm tree và source cài đặt.

## Business scope

Knowledge độc lập Chatwoot và AI Employee. Một entry cần hỗ trợ Organization, Brand, một Campus hoặc nhiều Campuses; knowledge cấp Brand không bắt buộc Campus. Không dùng một `campus_id` đơn cho trường hợp multi-campus. Tenant ACL chưa triển khai trong phase này.

## V2 source audit

Đọc source-only từ `/mnt/nvme/projects/Business-System`:

| Asset | Kết quả |
|---|---:|
| `knowledge/knowledge_ready.json` | 78 FAQ |
| `knowledge/knowledge_gaps_admin.json` | 30 records cần xác nhận/xử lý |
| `knowledge/faq_notes_admin.json` | ghi chú quản trị |
| `knowledge/source_registry_admin.json` | provenance/source registry |
| `knowledge/IMPORT_CONTRACT.md` | import contract |
| `docs/planning/R1_NATIVE_MODEL.json` | organization/brand/campus mapping |

Không sửa V2 và không import trong assessment. Duplicate/overlap, multi-campus applicability, missing content và status approval cần dry-run riêng ở phase implementation.

## Vietnamese retrieval assessment

- Native filtering: baseline cho code, status và Organization/Brand/Campus; dễ bảo trì và phân trang.
- PostgreSQL FTS: cần benchmark parser tiếng Việt với query có dấu/không dấu; không mặc định stemming đã phù hợp.
- `pg_trgm`: ứng viên cho partial phrase, typo nhẹ và query không dấu sau normalization; cần đo index size và p95 latency.
- Embedding/vector: để future option; chưa thêm package, pgvector hay service trong V3.3-A.

Benchmark đề xuất: fixture 1.000 và 10.000 documents; đo p50/p95 latency, top-k precision, wrong-campus rate, abstain khi không có evidence và chi phí index.

## Evidence contract

Retrieval tương lai nên trả về 0–N entries gồm `id`, `external_id`, `title`, scope Organization/Brand/Campuses, content/excerpt, version/hash, publication status và `source_ids`. Tách riêng access authorization, retrieval relevance và answer grounding; không đưa admin notes vào customer-facing context.

## Architecture comparison

| Option | Kết luận |
|---|---|
| A — Official native Knowledge plugin | Chưa đủ source/license evidence trong Community release set |
| B — Native collections + Repository + UI | **Khuyến nghị**; tương thích native foundation, hỗ trợ multi-campus và dễ benchmark |
| C — Minimal extension | Chỉ xem xét sau khi Option B có gap được đo; không xây custom engine trước |

## Proposed phases

1. V3.3-B: schema và dry-run mapping 78 FAQ, chưa import.
2. V3.3-C: benchmark filtering/FTS/trigram trên 1k/10k fixture.
3. V3.3-D: native ACL E2E dưới non-admin.
4. V3.3-E: owner-approved import, lifecycle và evidence contract.

## Decisions

- `DECIDED`: Knowledge độc lập Chatwoot/AI Employee; hỗ trợ 0–N Campus associations.
- `TO_VERIFY_IN_RELEASE_SOURCE`: official Knowledge package đúng NocoBase 3 cohort và Community license.
- `DEFERRED`: FAQ import, ACL Knowledge, FTS index, embeddings, RAG và grounding enforcement.
- `V3.3_A_DESIGN_READY`: recommendation có evidence; chưa phải working Knowledge implementation.

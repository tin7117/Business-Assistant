# V3.3-A — Native Knowledge Capability Assessment

Ngày đánh giá: 20-12-2026  
Baseline: `a8e96c2`  
Runtime: NocoBase 3, `http://localhost:13000/main`, database `nocobase_v3`

## Kết luận

`V3.3_A_RESEARCH_CORRECTED`.

NocoBase 3 có **official `@nocobase/app-plugin-knowledge`** thuộc Core/open-source. Tài liệu NocoBase 3 mô tả spaces, folders, Markdown articles, files, versions, search và change proposals; basic Knowledge không cần Agents hoặc semantic indexing. Đây là capability khác với Knowledge Base Professional của NocoBase 2.2.57.

Plugin Knowledge chưa được cài trong `Business-Assistant` hiện tại, nên compatibility exact với dependency cohort đang chạy vẫn là bước cần verify trước khi thêm dependency. Không được kết luận “không có Knowledge” chỉ vì manifest hiện tại chưa cài plugin.

Đây là research-only; chưa tạo collection, migration, import hoặc thay đổi runtime.

## Capability matrix

| Capability | Status | Evidence |
|---|---|---|
| NocoBase 3 app/server | `RUNTIME_VERIFIED` | Runtime `/main` HTTP 200; pinned dependencies trong `src/nocobase/package.json` |
| Native Repository/API | `RUNTIME_VERIFIED` | Organization Foundation routes và CRUD đang chạy |
| Native relations/constraints | `RUNTIME_VERIFIED` | `database/main/migrations/202612200001_create_organization_foundation.ts` |
| Official Knowledge package | `SUPPORTED` ở NocoBase 3 Core; `NOT_INSTALLED` trong app hiện tại | `@nocobase/app-plugin-knowledge`, NocoBase 3 docs/plugin index |
| Knowledge spaces/folders/Markdown/files/versions/search/proposals | `SOURCE_VERIFIED` | Official NocoBase 3 Knowledge base documentation |
| Basic Knowledge without Agents/semantic indexing | `SOURCE_VERIFIED` | Official docs nêu rõ basic management độc lập Agents và semantic indexing |
| Native vector/semantic indexing | `OPTIONAL / TO_VERIFY` | Docs mô tả semantic search là optional; chưa cài/configure trong app |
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
| A — Official native Knowledge plugin | **Khuyến nghị ưu tiên**; Core/open-source, spaces/version/search/proposals; cần verify exact package cohort và bind access resolver |
| B — Native collections + Repository + UI | Fallback nếu package chưa tương thích hoặc cần business-specific fields; không nên shadow native Knowledge nếu A dùng được |
| C — Minimal extension | Chỉ sau khi A/B có gap được đo; không xây custom engine trước |

## Proposed phases

1. V3.3-B: schema và dry-run mapping 78 FAQ, chưa import.
2. V3.3-C: benchmark filtering/FTS/trigram trên 1k/10k fixture.
3. V3.3-D: native ACL E2E dưới non-admin.
4. V3.3-E: owner-approved import, lifecycle và evidence contract.

## Decisions

- `DECIDED`: ưu tiên official NocoBase 3 Knowledge plugin; không áp dụng kết luận Professional-only của NocoBase 2.2.57.
- `SOURCE_VERIFIED`: `@nocobase/app-plugin-knowledge` là plugin NocoBase 3 Core/open-source; basic Knowledge không cần Agents hoặc semantic indexing.
- `TO_VERIFY_IN_RELEASE_SOURCE`: exact package version/cohort tương thích với app hiện tại và cách bind `knowledgeAccessToken` cho Organization/Brand/Campus.
- `DEFERRED`: FAQ import, ACL Knowledge, FTS index, embeddings, RAG và grounding enforcement.
- `V3.3_A_RESEARCH_CORRECTED`: capability đã được xác minh; chưa cài plugin, chưa migration, chưa import.

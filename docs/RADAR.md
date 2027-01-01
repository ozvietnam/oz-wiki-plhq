# Sổ Radar Công Nghệ & Chống Lỗi Thời — `oz-wiki-plhq`

> Nguồn máy đọc tự động: [`docs/tech-radar.json`](tech-radar.json) (đồng bộ với `radar-check.mjs` theo chuẩn `ADR-0029` & kết quả đối chứng thực nghiệm `oz-deep-research#2` ngày `03/12/2026`).

## 1. Bất Biến Kiến Trúc & Pháp Lý Cốt Tử
1. **`0%` chồng lấn với `hs-code-api`:** Không phân loại mô tả hàng hóa sang mã `HS`, không giải thích quy tắc `GIR 1–6`, không lưu hay tính thuế suất biểu thuế.
2. **Cổng an toàn tuyệt đối trên đấu trường 200 ca khó (`eval/cau-hoi-kho-200.yaml`):** `expiredTop1 = 0`, `hsBoundaryLeak = 0`, `oosFalsePositive = 0`.
3. **Thuần `Node.js 22+` trên luồng tra cứu:** `0` thư viện ngoài mới (ngoài `js-yaml`); mọi đoạn `NGUYEN_VAN_NGUON_A` bắt buộc chuẩn hóa `NFC` trước khi cắt tọa độ `slice(start, end)` và đóng dấu băm `SHA-256`.
4. **Sạch giấy phép thương mại `100%`:** Chỉ chấp nhận `Apache-2.0` hoặc `MIT`; **cấm tuyệt đối** `GPL / AGPL / CC-BY-NC` và cấm đưa địa chỉ mạng nội bộ cứng vào kho công khai (chỉ truyền qua biến môi trường `OZ_GPU_OCR_URL`, `OZ_GPU_EMBED_URL`).

---

## 2. Danh Mục 3 Mũi Công Nghệ & Hạn Sử Dụng (`30 / 60 / 90` Ngày)

| Mã mũi (`id`) | Trạng thái | Công nghệ đang dùng / đang thử | Đầu nối mỏng (`adapterFile`) | Chu kỳ & Hạn xét lại |
| :--- | :---: | :--- | :--- | :---: |
| `oz-wiki-plhq:semantic-embed-and-dream-llm` | `THỬ` | **Đang dùng:** Từ điển đồng nghĩa XNK tất định + `Dream Data` Pha 1 (`0 token`) + nhúng `nomic-embed-text-v2-moe` `bit(768)` (`59/60 = 98,3%` top-10, `60/60 = 100%` top-20 trên `15.959` mục hậu cắt chuyển `01/01/2027`).<br/>**Đang thử:** Đối chứng thêm `BAAI/bge-m3` (`#1218`: `59/60 = 98,3%` top-10/20, `60/60 = 100%` top-50 trên `15.959` mục ngày `01/01/2027`, `p50 = 2,024ms`) & `qwen3-embedding:0.6b` (`#1245` đang chạy đối chứng hậu cắt chuyển trên `15.959` mục) định tâm `RaBitQ → bit(768)` + `gemma4:31b` soát chéo `Dream Data` Pha 2. | [`tools/lib/adapters/embed-bit768-adapter.mjs`](../tools/lib/adapters/embed-bit768-adapter.mjs) | **`30` ngày**<br/>(`2027-01-02`) |
| `oz-wiki-plhq:ocr-vi-zh-structured-gpu` | `THỬ` | **Đang dùng:** `pdftoppm` + `Tesseract` CPU dự phòng (`tools/ocr-raw.mjs`) + bộ giải mã bảng `OTSL/HTML`, nối xuyên trang & kiểm ô `CAS mod-10` thuần `Node 22+` (`tools/lib/bang-bieu-ocr.mjs`, Kit `oz-deep-research` PR #115).<br/>**Đang thử:** `pypdfium2` (`Apache-2.0`) + `pdfplumber` (`MIT`) + Lọc dấu đỏ `HSV` (`V < 85`) + `PaddleOCR-VL-1.8` (`Apache-2.0`, `0.9B`) + leo thang `Qwen3-VL-8B-Instruct` (`Apache-2.0`) qua `OZ_GPU_OCR_URL` (giữ `Granite-Docling-V2` đối chứng bảng đa ngữ). | [`tools/lib/adapters/ocr-gpu-adapter.mjs`](../tools/lib/adapters/ocr-gpu-adapter.mjs) | **`60` ngày**<br/>(`2027-02-17`) |
| `oz-wiki-plhq:zero-dep-csr-ppr-bit768-engine` | `DÙNG` | `Okapi BM25` tiếng Việt 2 kênh + Đồ thị lưỡng thời gian `CSR` `hippo-ppr@1` (`Float64Array`, `~6ms`) + Lược đồ mệnh đề `do-thi-plhq@2` (`Akoma Ntoso / LegalRuleML / Catala / KAG` trên `node:sqlite`) + Gói bằng chứng `MCP <= 8 KB` + Khung nhìn `Uint32Array(db64.buffer)` `SWAR popcnt32` (`p50 = 0,40ms` trên `18.648` đoạn). | [`tools/lib/tra-cuu-plhq.mjs`](../tools/lib/tra-cuu-plhq.mjs) | **`60` ngày**<br/>(`2027-02-06`) |

---

## 3. Sổ Đen Công Nghệ Đã Loại (`daBo` — Cấm Đề Xuất Lại Khi Chưa Đổi Điều Kiện Gốc)
- **`laws-africa/bluebell` (`GPL-3.0`) & `laws-africa/indigo`, `laws-africa/cobalt` (`LGPL-3.0 / NOASSERTION`):** Lây nhiễm giấy phép hoặc thiếu giấy phép thương mại sạch — bắt sống tại thẩm định `oz-deep-research#49`.
- **Đẻ thêm tệp `JSON` rời theo từng chủ đề trong `dist/` hoặc kéo `Neo4j` / `Qdrant` / `Postgres` / `Docker` vào đường chạy `MCP` tĩnh:** Mọi nghiệp vụ XNK (chế tài, khai bổ sung `60` ngày, KTSTQ `5` năm, thủ tục, miễn trừ, PVTM, FTA) hợp nhất qua `4` bảng `node:sqlite` + `CSR` và tự chiếu ra `13` tệp `dist/*.json` `1.7.0`.
- **`PyMuPDF` (`fitz`):** Giấy phép lây nhiễm `AGPL-3.0` → thay bằng `pypdfium2` (`Apache-2.0`) hoặc `pdftoppm`.
- **`opendatalab/MinerU`:** Giấy phép riêng `MinerU Open Source License` (`NOASSERTION`) có ràng buộc ngưỡng thương mại.
- **`VikParuchuri/marker` & `datalab-to/surya`:** Tách giấy phép mã nguồn và trọng số mô hình (`AI Pubs Open Rail-M` giới hạn doanh thu thương mại).
- **`Qwen2.5-VL` bản `3B` và `72B`:** Vướng `Qwen License` riêng (chỉ được phép dùng bản `Qwen3-VL-8B` / `Qwen2.5-VL-7B` chuẩn `Apache-2.0`).
- **Vòng lặp `BigInt` trực tiếp trên `BigUint64Array` trong `Node.js V8`:** Bị cấp phát đối tượng `BigInt` trên `Heap` mất `13,78 ms/câu` (chậm hơn `34,6 lần` so với mở khung nhìn `Uint32Array` + `SWAR popcnt32`).
- **Quét vector `bit(768)` độc lập không qua 3 cổng an toàn:** Gây `expiredTop1 = 19` và `hsBoundaryLeak = 20` trên `eval-hard-200` — bắt buộc luôn đặt sau cổng ranh giới `HS`, cổng `OOS` và cổng hiệu lực ngày `tai_ngay`.

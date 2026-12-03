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
| `oz-wiki-plhq:semantic-embed-and-dream-llm` | `THỬ` | **Đang dùng:** Từ điển đồng nghĩa XNK tất định + `Dream Data` Pha 1 (`0 token`).<br/>**Đang thử:** Nhúng ngoại tuyến `BAAI/bge-m3` (`MIT`) / `gte-multilingual-base` (`Apache-2.0`) định tâm `RaBitQ → bit(768)` trên `GPU` nội bộ + `gemma4:31b` soát chéo `Dream Data` Pha 2. | [`tools/lib/adapters/embed-bit768-adapter.mjs`](../tools/lib/adapters/embed-bit768-adapter.mjs) | **`30` ngày**<br/>(`2027-01-02`) |
| `oz-wiki-plhq:ocr-vi-zh-structured-gpu` | `THỬ` | **Đang dùng:** `pdftoppm` + `Tesseract` CPU dự phòng (`tools/ocr-raw.mjs`).<br/>**Đang thử:** `pypdfium2` (`Apache-2.0`) + Lọc dấu đỏ `HSV` (giữ mực đen `V < 85`) + `PaddleOCR PP-StructureV3` (`Apache-2.0`) + `Docling` (`MIT`) + leo thang `Qwen3-VL-8B-Instruct` (`Apache-2.0`) qua `OZ_GPU_OCR_URL` (dùng chung với `oz-shtt`). | [`tools/lib/adapters/ocr-gpu-adapter.mjs`](../tools/lib/adapters/ocr-gpu-adapter.mjs) | **`60` ngày**<br/>(`2027-02-01`) |
| `oz-wiki-plhq:zero-dep-csr-ppr-bit768-engine` | `DÙNG` | `Okapi BM25` tiếng Việt 2 kênh + Đồ thị lưỡng thời gian `CSR` `hippo-ppr@1` (`Float64Array`, `~6ms`) + Khung nhìn `Uint32Array(db64.buffer)` `SWAR popcnt32` (`p50 = 0,40ms` trên `18.648` đoạn). | [`tools/lib/tra-cuu-plhq.mjs`](../tools/lib/tra-cuu-plhq.mjs) | **`90` ngày**<br/>(`2027-03-03`) |

---

## 3. Sổ Đen Công Nghệ Đã Loại (`daBo` — Cấm Đề Xuất Lại Khi Chưa Đổi Điều Kiện Gốc)
- **`PyMuPDF` (`fitz`):** Giấy phép lây nhiễm `AGPL-3.0` → thay bằng `pypdfium2` (`Apache-2.0`) hoặc `pdftoppm`.
- **`opendatalab/MinerU`:** Giấy phép riêng `MinerU Open Source License` (`NOASSERTION`) có ràng buộc ngưỡng thương mại.
- **`VikParuchuri/marker` & `datalab-to/surya`:** Tách giấy phép mã nguồn và trọng số mô hình (`AI Pubs Open Rail-M` giới hạn doanh thu thương mại).
- **`Qwen2.5-VL` bản `3B` và `72B`:** Vướng `Qwen License` riêng (chỉ được phép dùng bản `Qwen3-VL-8B` / `Qwen2.5-VL-7B` chuẩn `Apache-2.0`).
- **Vòng lặp `BigInt` trực tiếp trên `BigUint64Array` trong `Node.js V8`:** Bị cấp phát đối tượng `BigInt` trên `Heap` mất `13,78 ms/câu` (chậm hơn `34,6 lần` so với mở khung nhìn `Uint32Array` + `SWAR popcnt32`).
- **Quét vector `bit(768)` độc lập không qua 3 cổng an toàn:** Gây `expiredTop1 = 19` và `hsBoundaryLeak = 20` trên `eval-hard-200` — bắt buộc luôn đặt sau cổng ranh giới `HS`, cổng `OOS` và cổng hiệu lực ngày `tai_ngay`.

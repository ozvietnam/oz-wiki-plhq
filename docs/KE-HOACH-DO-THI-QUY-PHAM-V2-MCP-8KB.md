# Kế Hoạch Kiến Trúc & Thi Công `oz-wiki-plhq` Thế Hệ 2 (`do-thi-quy-pham-v2` + `mcp-decision-pack-v2` `≤ 8 KB`)

> **Căn cứ thẩm định thực chứng:** Báo cáo [`ozvietnam/oz-deep-research#49` (`PR #51 @ 25053664`)](https://github.com/ozvietnam/oz-deep-research/issues/49) do La Hán Công Nghệ (`oz/oz-tech-radar`) hoàn tất ngày `08/12/2026` (`FACT 100/100`, `12/12` nguồn sống, đo trực tiếp trên `169-2026-nd-cp.pdf` 54 trang).

---

## 1. Mục tiêu kiến trúc: 1 Cây Nguyên Tử · 1 Đồ Thị Mệnh Đề · 1 Gói Bằng Chứng `≤ 8 KB`

Khắc phục triệt để 3 điểm nghẽn thực đo (`Cắt cụt điều luật dài & ranh giới trang PDF`, `Nguy cơ đẻ tệp JSON rời chắp vá theo từng chủ đề`, `Lọt wiki HET_HIEU_LUC & trộn thuế nội địa 125/2020/NĐ-CP vào câu hỏi hải quan`) theo chuẩn hợp nhất không đẻ tệp `dist/*.json` mới:

```mermaid
flowchart TD
  PDF["Tệp PDF / OCR Bậc A"] --> D1["(D1) Máy Trạng Thái Cây Phân Cấp Xuyên Trang\nLọc header Công báo + chữ ký số + Đóng cấp Chương/Mục/Điều/Khoản\nKiểm khớp 2 luồng Poppler (layout + -raw) chuẩn NFC"]
  D1 --> D2["(D2) Đồ Thị Mệnh Đề Quy Phạm Thống Nhất (do-thi-plhq@2)\nnode:sqlite 4 bảng (legal_units, legal_norms, norm_unit_anchors, norm_edges)\n+ Bộ đệm CSR RAM (Int32Array/Float64Array/Uint8Array, 0 BigInt)\n+ Tự chiếu ngược ra 13 tệp dist/*.json 1.7.0 (0 đẻ tệp rời)"]
  D2 --> D3["(D3) Tường lửa Miền (HAI_QUAN_XNK vs THUE_NOI_DIA)\n+ Khóa cứng HET_HIEU_LUC & Bắc cầu THAY_THE (gamma = 0,85)"]
  D3 --> D4["(D4) Gói Bằng Chứng Quyết Định MCP <= 8.192 byte (4 Ngăn)\nNgăn 1 Kết luận/AI Live | Ngăn 2 LUAT NFC | Ngăn 3 Ngoại lệ/Cửa khắc phục | Ngăn 4 Phả hệ"]
  D2 --> D5["(D5) Ngủ Mơ ngu-mo-plhq@2\nGom cụm [miss]/demand kéo cạnh NGOAI_LE_CUA & KHAC_PHUC_CHO\nKhóa dep_units SHA-256 tự bật dirty khi luật nguồn đổi"]
```

## 2. Năm (05) Bất Biến Ràng Buộc
1. **`0%` chồng lấn `hs-code-api`:** Không áp mã `HS` từ mô tả hàng, không giải `GIR 1–6`, không tính thuế suất biểu thuế.
2. **Thuần `Node.js 22+` trên luồng chạy (`0` thư viện ngoài mới):** Chỉ dùng `node:sqlite`, mảng `CSR` và `js-yaml` sẵn có; giữ `eval:hard-200` `expiredTop1 = 0`, `hsBoundaryLeak = 0`, `oosFalsePositive = 0`, `p95 < 10 ms`.
3. **Bằng chứng `luatdo` `100% NFC`:** Mọi trích dẫn tầng `LUAT` phải khớp nguyên văn lớp chữ `PDF/OCR` qua hai luồng `Poppler` (`layout` + `-raw`) kèm `sha256_pdf` và vân tay `van`.
4. **`0` đẻ tệp `JSON` rời trong `dist/`:** Toàn bộ nghiệp vụ xử phạt, tự khai bổ sung `60` ngày, kiểm tra sau thông quan `5` năm, thủ tục chuyên ngành, miễn trừ, `FTA`, `PVTM` dùng chung `1` lược đồ `do-thi-plhq@2` và tự chiếu ra bộ `dist/*.json` `1.7.0` hiện hữu.
5. **Sạch bản quyền thương mại:** Chỉ dùng chuẩn mở & mã `Apache-2.0` / `MIT`; cấm tuyệt đối `laws-africa/bluebell` (`GPL-3.0`), `indigo`, `cobalt`, `PyMuPDF`, `MinerU`, `Surya`.

## 3. Hạng mục & Chỉ số Kiểm Chứng Bắt Buộc

| Hạng mục | Tệp đích chính | Chỉ số đo đạt chuẩn |
|---|---|---|
| `(D1)` Cây phân cấp xuyên trang & đối chiếu 2 luồng | `tools/trich-dieu-khoan.mjs`, `tools/trich-dieu-khoan-day-du.mjs`, `tools/kiem-tra-dieu-khoan.mjs`, `tools/lib/dieu-khoan-dist.mjs` | `169-2026-nd-cp` `Điều 10` đủ `8/8` Khoản (`~4.749` ký tự, có `10%`, `20%`, `500k/2M`), `0` dính tiêu đề Chương, `npm run kiem-tra:dieu-khoan` = `0` lỗi |
| `(D2)` Lược đồ Mệnh đề `do-thi-plhq@2` | `tools/lib/adapters/norm-graph-sqlite-adapter.mjs`, `tools/lib/do-thi-plhq.mjs` | `4` bảng `node:sqlite` + `CSR` `0 BigInt`, tương thích ngược `13` tệp `dist/*.json` `1.7.0` |
| `(D3)` Bắc cầu kế nhiệm & Tường lửa miền | `tools/lib/tra-cuu-plhq.mjs`, `tools/lib/hippo-ppr-plhq.mjs` | `eval:retrieval` `60/60`, `expiredTop1 = 0`, `125/2020/NĐ-CP` bị chặn `100%` khỏi câu hỏi hải quan |
| `(D4)` Gói Bằng Chứng `MCP <= 8.192 byte` | `tools/lib/tra-cuu-plhq.mjs`, `tools/mcp-server.mjs`, `tools/tra-cuu.mjs` | `goi_bang_chung_quyet_dinh` `4` ngăn `<= 8.192 byte UTF-8`, bảo toàn `Ngăn 1 + 3 + 4` khi cắt ngân sách |
| `(D5)` Ngủ mơ `ngu-mo-plhq@2` & Cẩm nang xử phạt | `tools/lib/ngu-mo-plhq.mjs`, `wiki/concepts/xu-phat-khai-sai-va-khai-bo-sung-hai-quan.md` | `dep_units` khóa `SHA-256` tự bật `dirty = true`, Lumina `lint` `0` lỗi / `0` cảnh báo |
| `(D6–D10 · V2.1)` Thực thể `DOANH_NGHIEP` (`AP_DUNG_CHO`) & `2` Trụ Túi tiền + Danh dự (`#52`) | `tools/lib/thuc-the-plhq.mjs`, `tools/lib/do-thi-plhq.mjs`, `tools/lib/adapters/norm-graph-sqlite-adapter.mjs`, `tools/kiem-tac-dong-doanh-nghiep.mjs` | `8` chủ thể `CHU_THE_TUAN_THU` neo `luatdo`, `11` cờ `TT_01..06` & `DD_01..05` (`Uint8Array`+`Uint16Array`), hệ số Tổ chức `169/2026`/`119/2017`/`45/2022`/`98/2020`, `0` ảo giác & `MCP <= 8 KB` |

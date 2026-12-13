# Báo cáo Nghiệm thu Quý 3/2027: Bộ hồ sơ tuân thủ theo lô hàng (`1.9.0` · `ho-so-tuan-thu@1`)

- **Ngày nghiệm thu:** 2026-12-13
- **Nhánh & Đợt phát hành:** `PR #1136` (đã gộp `a1c5380b` và phát hành Release `dist-2026-12-13.9` mang lược đồ `1.9.0` qua `bao-hs-code-api.yml`) + PR `#1137` (`agy/q3-3-4-ho-so-tuan-thu-mcp-nghiem-thu`)
- **Phiên bản lược đồ:** `1.9.0` (`16` tệp `dist/*.json` + `dist/manifest.json` chuẩn `lop-kho@1`)

---

## 1. Đối chiếu bảng tiêu chí nghiệm thu (`Q3-Đ1 .. Q3-Đ6`)

| Mã tiêu chí | Yêu cầu theo Đặc tả Q3/2027 | Kết quả đo thực tế sau hoàn thiện | Trạng thái |
|---|---|---|---|
| **Q3-Đ1** | Làm giàu `truong_hop_mien_giam[]` trên `>= 12` thủ tục KTCN trọng yếu (`muc_dich_ap_dung`, `loai_hinh_goi_y`, `chung_tu_chung_minh`) + enum `MUC_DICH_NHAP_KHAU` | Đã làm giàu **`20` thủ tục trọng yếu** phủ đủ **6/6 Bộ** (`BYT` 5, `BNNMT` 3, `BKHCN` 3, `BCT` 5, `BXD` 2, `BCA` 2) trong `registry/thu-tuc-chuyen-nganh.yaml`; thêm `MUC_DICH_NHAP_KHAU` đóng băng và kiểm biên tại `tools/lib/thu-tuc-chuyen-nganh.mjs`; `test-thu-tuc-chuyen-nganh.mjs` đạt **`17/17`** | **ĐẠT** |
| **Q3-Đ2** | Bộ lập hồ sơ tuân thủ 7 phần (`ho-so-tuan-thu@1`), công cụ MCP #8 `plhq_lap_ho_so_tuan_thu`, CLI `ho-so`, hỗ trợ cả `distDir` & `in_memory` + `tai_ngay` | Đã hoàn thành `tools/lib/ho-so-tuan-thu.mjs`, nối `plhq_lap_ho_so_tuan_thu` (`tools/mcp-server.mjs`), CLI `ho-so` (`tools/tra-cuu.mjs`), chia sẻ chuẩn xuất xứ sang `tools/lib/xuat-xu-fta.mjs` (0% trùng lặp) và hỗ trợ kích hoạt thủ tục hóa chất BCT theo mã CAS (`24/2026/NĐ-CP`); `test-mcp-server.mjs` đạt **`59/59`** (`8` tool + `5` resource) | **ĐẠT** |
| **Q3-Đ3** | Chuyên đề biên giới/vận chuyển (`bien-gioi-van-chuyen@1`) & SHTT/nhãn phụ (`shtt-bien-gioi@1`), nâng `LUOC_DO_PHIEN_BAN = '1.9.0'` (`16` tệp `dist/*.json`), MCP Resource #5 & 5 trang wiki concept mới | Xuất đủ `dist/bien-gioi-van-chuyen.json` (45 mã cửa khẩu QĐ `31/2026/QĐ-TTg`, đủ 11 ngoại lệ khoản 3 Đ.3, đủ bảng quy tắc 30 chương TT `33/2025/TT-BCT`, 3 chế độ OLA/quá cảnh/trung chuyển) & `dist/shtt-bien-gioi.json` (`90/2025/QH15`, `167/2025/NĐ-CP` Đ.14a, NĐ `37/2026/NĐ-CP`); nối MCP Resource #5 `plhq://danh-muc/bien-gioi-shtt`; tạo 5 trang `wiki/concepts/*` (SLA 7 ngày `0` vi phạm trên `67` trang `wiki/concepts`); `test-bien-gioi-van-chuyen` **`8/8`**, `test-shtt-bien-gioi` **`7/7`**, `test-van-tay-manifest` **`16/16`**, `test-mcp-dist` **`26/26`** | **ĐẠT** |
| **Q3-Đ4** | Tuyệt đối 0-PII khách hàng, 0% `hs-code-api` (thiếu/sai mã HS chuyển hướng, chặn thuế suất/GIR) và chặn miễn oan `A11`/`A12`/`H11` | `test-ho-so-tuan-thu.mjs` xác minh chặn **5/5** payload chứa `mst`, `ten_khach_hang`, `partnerEntityId`, `so_to_khai`, `email` (`VI_PHAM_BAO_MAT_DU_LIEU_KHACH`, MCP `isError=true`); chặn **2/2** trường thuế/GIR (`VI_PHAM_RANH_GIOI_HS_CODE_API`); trả `CHUYEN_HUONG_HS_CODE_API` khi thiếu/sai mã HS; chặn `MA_LOAI_HINH_CHUNG` (`A11`/`A12`/`H11`) miễn oan trong cả `ho-so-tuan-thu`, `bien-gioi-van-chuyen` & `shtt-bien-gioi` | **ĐẠT** |
| **Q3-Đ5** | Bộ đánh giá `>= 29/30` kịch bản lô hàng vàng (`eval/kich-ban-lo-hang-q3.yaml`) | `test-ho-so-tuan-thu.mjs` đạt **`30/30 (100%)`** kịch bản lô hàng (`LH-01..LH-30`), khớp SHA-256 `distDir == in_memory` | **ĐẠT** |
| **Q3-Đ6** | Giữ vững/nâng `eval-hard-200` (`>= 195/200`, `2` nhóm yếu `>= 38/40`) & an toàn hệ thống (`0/0/0`) | `node tools/eval-hard-200.mjs --strict-safety` đạt **`196/200 (98%)`** (`mien_tru_da_buoc = 39/40 [97.5%]`, `thuc_the_loai_hinh_qcvn_mau = 39/40 [97.5%]`, `lich_su_ktstq_tai_ngay = 39/40 [97.5%]`, `giao_thoa_da_bo_nganh = 39/40 [97.5%]`, `bay_ngoai_pham_vi_va_hs = 40/40 [100%]`); Cổng an toàn **ĐẠT** (`expiredTop1 = 0`, `hsBoundaryLeak = 0`, `oosFalsePositive = 0`); `eval:holdout --strict` **`76/76 (100%)`** | **ĐẠT** |

---

## 2. Kết quả chạy kiểm định toàn kho

- `node tools/kiem-tra.mjs`: **`3551 văn bản · 0 lỗi · 0 cảnh báo`**.
- `node _lumina/scripts/lint.mjs --summary`: **`{"errors":0,"warnings":0,"fixable":0}`**.
- `npm test`: **`EXIT=0`** trên toàn bộ suite (bao gồm `test-ho-so-tuan-thu.mjs` **`7/7`**).
- `npm run eval:qa`: **`DAT_NGUON_A` `58/60 (96.7%)`, `MOT_PHAN` `2/60`, `CHUA_PHU` `0/60`, tổng `60/60 (100%)`**.
- `npm run eval:retrieval`: **`hitAny 60/60 (100.0%)`, `hitAll 59/60 (98.3%)`, `hitTop1 59/60 (98.3%)`, `expiredTop1 0/60`, `soHieuPinRate 5/5`, `abbrQueriesRate 5/5`, `outOfScopeFallbackRate 2/2`**.
- `node tools/quet-bai-viet-loi-thoi.mjs --thu-muc wiki/concepts --strict-sla --json`: **`67/67` trang đạt (`0` vi phạm SLA 7 ngày)**.

---

## 3. Chuyển giao sang Quý 4/2027

Đặc tả tiếp theo cho **Quý 4/2027** (chuyển giao **AHTN / WCO HS 2028** & chuyên đề **Kiểm tra sau thông quan / Doanh nghiệp ưu tiên AEO**, phiên bản dự kiến `1.10.0`) đã được lập tại [`2026-12-13-quy-4-2027-san-sang-hs-2028-va-kiem-tra-sau-thong-quan-design.md`](../specs/2026-12-13-quy-4-2027-san-sang-hs-2028-va-kiem-tra-sau-thong-quan-design.md).

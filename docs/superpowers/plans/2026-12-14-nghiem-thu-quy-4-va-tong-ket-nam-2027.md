# Biên bản Nghiệm thu Quý 4/2027 & Tổng kết Kế hoạch Năm 2027 (`oz-wiki-plhq` · Lược đồ `1.10.0`)

- **Ngày chốt nghiệm thu:** `2026-12-14`
- **Phạm vi:** Hoàn tất trọn bộ tồn đọng vận hành 2027 (Wave 1 · `PR #1141`) và toàn bộ 5 tiêu chí Quý 4/2027 `"Sẵn sàng 2028 & Kiểm tra sau thông quan"` (`Q4-Đ1 .. Q4-Đ5`, Wave 2 · `1.10.0`) theo [đặc tả thiết kế Q4/2027](../specs/2026-12-13-quy-4-2027-san-sang-hs-2028-va-kiem-tra-sau-thong-quan-design.md) và [Tầm nhìn 2027](../../TAM-NHIN-2027.md).

## 1. Kết quả Wave 1 (`PR #1141`, hợp nhất thành `14cac575` / `5438449f`)

1. Thu hoạch toàn bộ bản tải toàn văn nguồn bậc A hợp lệ từ bot `PR #1138` (đã đóng `PR #1138` kèm lý giải) và đặt cờ chặn `xac_minh.chan.ma = SO_HIEU_LECH` đối với tệp PDF quét nhầm `1309/QĐ-BCT` gắn vào `2105/QĐ-BCT`.
2. Khép sạch **`8/8`** cảnh báo `DAN_CHIEU_VB_HET_HIEU_LUC` và **`7/7`** văn bản nền tảng thiếu trang `wiki/sources/*.md` (`149-2025-qh15`, `19-2023-qh15`, `20-2023-qh15`, `18-2024-tt-bct`, `20-2022-tt-bct`, `27-2022-tt-bct`, `09-2013-tt-btttt`).
3. Toàn sổ `3551` văn bản đạt `0 lỗi · 0 cảnh báo`, đối chiếu `26.869/26.869` điều khoản khớp SHA-256 nguồn gốc; giảm điểm mù mức Vừa từ `34` xuống `19` (`0` `DAN_CHIEU_VB_HET_HIEU_LUC`, `0` `WIKI_CHUA_CO_VB_NEN_TANG`, `0` phát sinh `WIKI_NHAC_CHUA_DANG_KY`).

## 2. Kết quả Wave 2 (`1.10.0` · `Q4-Đ1 .. Q4-Đ5`)

| Tiêu chí | Hạng mục triển khai | Chứng cứ kiểm định |
|---|---|---|
| **`Q4-Đ1`** (`hs-2028-migration@1`) | Khối `chuyen_tiep_hs_2028` trong `registry/phien-ban-bieu-thue-mapping.yaml`, kiểm chuẩn `kiemAnhXaAhtn` hỗ trợ ánh xạ `1-1`/`1-n`, trường `canh_bao_chuyen_tiep_hs_2028` trên `traChinhSachTheoMaHs` & MCP `plhq_chinh_sach_theo_hs` | `0` lỗi `kiem-tra.mjs`; `0` `DANH_MUC_THIEU_PHIEN_BAN_AHTN`; kiểm thử Q4-20..22 & Q4-24 giữ biên `0%` thuế suất WCO với `hs-code-api` |
| **`Q4-Đ2`** (`ktstq-aeo@1`, `1.10.0`) | `registry/ktstq-aeo.yaml` + `tools/lib/ktstq-aeo.mjs`, nâng `LUOC_DO_PHIEN_BAN = '1.10.0'`, xuất tệp thứ **17** `dist/ktstq-aeo.json` (`dist/manifest.json` `tong_tep: 17`, `2123/QĐ-CHQ` tách làn `BO_TRO`), tài nguyên MCP #6 `plhq://danh-muc/ktstq-aeo`, nối `khung_ktstq_aeo` vào `hoiPhapLuat`, bài wiki `wiki/concepts/kiem-tra-sau-thong-quan-va-aeo.md` | `test-mcp-dist.mjs`, `test-van-tay-manifest.mjs`, `test-mcp-server.mjs`, `Lumina lint` (`0` lỗi, `0` cảnh báo) |
| **`Q4-Đ3`** (`che_do_hau_kiem`) | Thêm `che_do_hau_kiem`, `la_doanh_nghiep_aeo`, `ngay_kiem_tra` trên `lapHoSoTuanThu` (`ho-so-tuan-thu@1`), MCP `plhq_lap_ho_so_tuan_thu`, và CLI `ho-so --hau-kiem [--aeo]` | `30/30` kịch bản vàng Q3 (`test-ho-so-tuan-thu.mjs`) giữ nguyên 100%; Q4-15..19 & Q4-23 chặn 0-PII |
| **`Q4-Đ4`** (Chất lượng & `eval-hard-200`) | Bồi đắp thực chất `wiki/sources/23-2019-qd-ttg.md` (từ PDF gốc `23-2019-qd-ttg.pdf`) & `QCVN 1:2023/BKHCN` Bảng 1–3 trị số octan RON | `eval-hard-200 --strict-safety` tăng từ `196/200` lên **`198/200 (99%)`**, **`0/0/0` lỗi an toàn**; `eval:qa` `60/60`, `eval:retrieval` `60/60`, `eval:holdout` `76/76` |
| **`Q4-Đ5`** (Kịch bản Q4, Tài liệu, Release) | Bộ `24` kịch bản `eval/kich-ban-ktstq-hs2028-q4.yaml` + `tools/test/test-ktstq-aeo.mjs` gắn vào `npm test`, đồng bộ 7 tài liệu lên `1.10.0` và quy trình phát hành Release `1.10.0` | `npm test` xanh cục bộ (`28/28` ca Q4 + `30/30` ca Q3); điều kiện mở cổng gộp là kiểm toán độc lập `oz-pr-auditor` (`ĐẠT`) và CI xanh trên bản commit cuối |

## 3. Tổng kết Bức tranh cả Năm 2027 (Quý 1 → Quý 4)

- **Vạch xuất phát (11/12/2026):** Kho thư viện tĩnh đọc hiệu lực, Cổng Hải quan bị chặn im lặng (`#1113`), hàng chờ tải bị nghẽn (`#1114`), chưa có tin tức thay đổi chủ động, `eval-hard-200` đạt `183/200`.
- **Đích đạt được (14/12/2026 · `1.10.0`):** Hệ thống sự thật liên thông **17 tệp** chuẩn phân lớp `lop-kho@1`, có giác quan Radar 5 trạm + tự tải + quét dây chuyền hằng ngày, báo biến động `bang-thay-doi@1` & CloudEvents HMAC, lập trọn bộ hồ sơ tuân thủ 7 phần + hậu kiểm 5 năm & AEO cho `erp-xnk`/`ozplugin`, sẵn sàng chuyển tiếp HS 2028, đạt **`198/200 (99%)`** bộ câu hỏi khó với **`0/0/0` lỗi an toàn**.

# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `23/12/2026` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.663` văn bản (`852` `.dieu.jsonl`, `943` trang wiki, `113` `.dream.json`, `246` `sua-doi-dieu`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Hoàn tất 23/23 `#1243` + gộp `#1246`, `#1248..#1252`, `#1289`, `#1290`, `#1292..#1294`:** gộp `9` PR đã kiểm toán (`13` VB tra lại `#1241`, chặn Kirin `#1242`, `22` VB `#1243`, đối chiếu 5 danh mục KTCN `36/2026`, `33/2026`, `49/2026`, `31/2026`, `27/2026`); nạp trọn `57/2024/QH15` (`80` điều khoản nguồn A, đồ thị `sua-doi-dieu` `35` tác động sạch, wiki, nhúng gia tăng `bit768` -> `12.918` mục `+43`), vá `tools/trich-anh-xa-sua-doi.mjs` (chặn bắt nhầm Luật PPP -> `61/2020`, cắt tiêu đề `Điều N.`, chuẩn hóa `khoan_dich` chèn sau khoản), sửa typo `57/2024/QH14` tại `211-2025-nd-cp.md` và nối đồng bộ `quan_he` chéo (`20/2026`, `09/2026`, `09/2025`, `22/2026/TT-BNNMT`).

- **Xử lý lô `15` thẻ `[miss]` (`#1274..#1288`, đã gộp `#1291`):** đối chiếu nguồn A nạp `9` văn bản quy phạm & hợp nhất (`107/2018/NĐ-CP`, `01/2025/NĐ-CP` `#1274`, `02/2026/NĐ-CP` `#1276`, `118/2025/NĐ-CP` `#1278` + `367/2025/NĐ-CP` + `309/2026/NĐ-CP`, `141/2026/NĐ-CP` + `441/2026/NĐ-CP` + `74/2026/VBHN-NĐ-BTC` `#1287`), trích đủ `424` mục `.dieu.jsonl`, `5` tệp `sua-doi-dieu`, `9` trang wiki nguồn, nhúng gia tăng `bit768` lên `12.875` mục (`+95` mới, `+11` cập nhật), vá xếp hạng `HET_HIEU_LUC_MOT_PHAN` (`33/2014`); đưa `11` mục ngoài phạm vi / sai ký hiệu (`01/2026`, `26/2022`, `129/2025`, `219/2025`, `72/2026/VBHN-TT-BTC`, `87/102/123..126/2025/UBTVQH15`) vào `data/radar-bo-qua.json`.

- **Nạp trọn bộ `3` văn bản Issue `#1320` (radar `22/12`):** `76/2026/VBHN-NĐ-BTC` (OCR `42` tr., `118` điều, hợp nhất `46/2020` & `437/2026/NĐ-CP` ACTS), `89/2026/TT-BNNMT` (`92` điều, hiệu lực `15/02/2027` thay `13/2016`, `18/2018`, `12/2020` và bãi Điều 1 `18/2024`, Điều 27 `09/2025`, Điều 14 `22/2026` kèm `sua-doi-dieu`), `141/2026/VBHN-TT-BXD` (`403` tr. QCVN đường sắt hợp nhất `87/2026/TT-BXD`), kèm `3` trang wiki liên kết hai chiều.
- **Thu hoạch `#438` (`soat-sua-doi-va-tac-dong-16g-1222`, `2.725/2.730 = 99,8%`, `6/6` bẫy, `0` PII/OCR):** rà `5` ứng viên cạnh `quan_he` thiếu còn lại -> bổ sung `thay_the` `154/2005/NĐ-CP`, `06/2003/NĐ-CP`, `40/2007/NĐ-CP` vào `08-2015-nd-cp.yaml` theo Điều 110 khoản 2 (`83/2026`, `13/2020`, `41/2026` là dẫn chiếu); đăng ký mở giờ `#463`, `#464` (`kiem-wiki-nguon-a` `381 + 381` trang) trên `.131`.
- **Thu hoạch `#436` (`soat-tb-tchq-noi-dung-16g-1222-v3`, `988/988 = 100%`, `6/6` bẫy, `0` PII):** giữ chứng cứ `936/988` OCR cũ đối chứng `#232`.
- **Khép `8/8` `soat-con-lai` (`#416..#423`, `10.087/10.128 = 99,6%`, `48/48` bẫy) & `#435` (`bit768` `+38` -> `12.780`, sau nâng `12.918`):** bác `33/33` cảnh báo giả `norm-graph`; thu hoạch xong `#398..#402`, `#289`, `#368..#373`.
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo`, `--bo-thi-mat`, vượt `6/6` bẫy tự chấm).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `13+` văn bản sắp hết hiệu lực (`<= 60` ngày sau `#1246`), nạp các văn bản Hải quan mới sạch (`3558/QĐ-BTC`, `25657/TB-CHQ`...) sau khi `#1244` (`hitachi-agy`) hạ cánh và xử lý xung đột `#1267` (`#232`).
2. **Việc nền GPU `.131`:** đã thu hoạch trọn `#416..#423`, `#289`, `#368..#373`, `#398..#402`, `#435`, `#436`, `#438` (`2.725/2.730`); đã đăng ký `#463`, `#464` (`kiem-wiki-nguon-a` `381 + 381` trang, `CHO_CHAY` trên `16g`/`may-5060`).
3. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

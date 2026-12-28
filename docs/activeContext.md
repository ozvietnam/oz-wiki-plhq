# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `28/12/2026` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.750` văn bản (`15.077` mục `bit(768)`: `7.085` điều khoản + `7.992` wiki chunk, `0` `THIEU_VAN_BAN`, `0` `WIKI_NHAC_CHUA_DANG_KY`, `0` `HANG_THAT_CHUA_DOI_CHIEU_KTCN`, `0` `DANH_MUC_CHUA_TRICH`, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Đóng dứt điểm `WIKI_NHAC_CHUA_DANG_KY (4/4)` & `HANG_THAT_CHUA_DOI_CHIEU_KTCN (1/1)`:** Nạp nguồn bậc A `26/2016/TT-BNNPTNT` (`71` trang Công báo, `54` điều), `36/2018/TT-BNNPTNT` (`18` điều), `06/2022/TT-BNNPTNT` (`14` điều), đăng ký `48/2006/QĐ-BNN` (`HET_HIEU_LUC` đối chiếu Điều 21.2 `11/2016/TT-BNNPTNT`), nối `thay_the` ở `03/2026/TT-BNNMT` và `11/2016/TT-BNNPTNT`, trích `data/sua-doi-dieu/` (`17` + `12` tác động), bổ sung mã `83113091` (`KHONG_THUOC_DIEN`) vào `doi-chieu/hang-that.csv` và nhúng tăng dần `bit768`.
- **BVMT/Phế liệu/Thú y & Radar `[miss]` (`PR #1429`, `#1430` đã gộp):** Hoàn tất `08/2022`, `05/2025`, `43–44/2024`, `48/2026`, `110/2026`, `46/2026`, `21/2026`, `49/VBHN`, `153/VBHN`, `181/VBHN`, QĐ `13/2023`, cổng OOS nhà ở riêng lẻ và lọc chuỗi ngày giả `01/07/2026` (`#1424`).
- **Đọc lại TB-TCHQ quét bằng Google Cloud Vision (`tools/tb-ocr-google.mjs`, `PR #1267`):** 939 TB từng qua Tesseract → chép 842 tệp `tb-noi-dung` đã chứng minh được (803 cùng mã, 30 trước hỏng nay đọc được, 9 bản cũ sai vì PDF là văn bản khác); giữ bản cũ chờ soát 58 TB khác mã + 12 TB nghi gắn nhầm PDF ([bao-cao](../bao-cao/tb-ocr-google-vision-2026-12-22.md)).
- **Nạp `[miss]` Đợt 2 (`15` văn bản nguồn bậc A + `5` mục `data/radar-bo-qua.json`) & đồng bộ `#1410`–`#1412`:** AI `134/2025/QH15` + `142/2026/NĐ-CP`; phân quyền `133/2025/NĐ-CP` (`76/76` Điều) & `138/2025/NĐ-CP` (`24/24` Điều); ICT `14/2022/NĐ-CP` → `174/2026/NĐ-CP` (`117/117` Điều); IPv6 `147/2024/NĐ-CP` (`84/84` Điều, `242` mục); đăng kiểm xe `03/2018` (`#1411`) → `54/2024/TT-BGTVT` + `69/2025/TT-BXD`; tần số `08/2021` + `01/2025`; `156/2011` → `103/2015`; EVFTA REX `5575` + `1604`; kèm `209/2025` + `342/2025` (`#1410`) và sửa `92` dòng `-18°C`/vế `Trừ` `01/2024/TT-BNNPTNT` (`#1412`). Lập `15` trang `wiki/sources/*.md` + nối `9` trang, `+6` đồ thị `sua-doi-dieu`, đồng bộ `embed-bit768`.
- **Ba khoảng trống QT `#1407` & Soát `don_le` (PR `#1408` & `#1409` đã gộp):** Xong PVTM thép `1917/QĐ-BCT` (`AC03.AD20`), Luật Năng lượng nguyên tử `94/2025` + `332/2025`, HFC/ô-dôn `01/2022` + `08/2025` + `119/2025`, và soát `20` ánh xạ `don_le`.
- **Nạp `[miss]` Đợt 1 (`PR #1406` đã gộp) & Radar/Ma túy (`#1388`, `#1393`, `#1399`):** Xong `65/2026/TT-BCT`, `14` `[miss]` đợt 1, `120/2025/QH15` + `163/2026/NĐ-CP` + `28/2026/NĐ-CP`, quét `#1327` (`158` `.dieu.jsonl`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** chạy `tu-tai-toan-van.mjs` xử lý nốt `ung_vien_tai_toan_van` / `ung_vien_trich_dieu_khoan`, theo dõi `23` văn bản sắp hết hiệu lực (`<= 60` ngày), `#1338` (thuế xăng dầu sau `31/12`), `THIEU_VBHN (9)`, `THIEU_PDF_A` (`117/QĐ-CHQ`, `2123/QĐ-CHQ`), `#1244` (đã giao); chuẩn hóa phiếu GPU qua `node tools/tao-phieu-gpu-viec.mjs`.
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

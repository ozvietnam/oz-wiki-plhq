# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `29/12/2026` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.789` văn bản (`15.869` mục `bit(768)`: `7.676` điều khoản + `8.193` wiki chunk, `44.752` điều khoản nguồn A, `0` `THIEU_VBHN`, `3` `KHONG_TOAN_VAN`, `0` `THIEU_VAN_BAN`, `0` `WIKI_NHAC_CHUA_DANG_KY`, `0` `WIKI_DAN_VB_HET_HIEU_LUC`, `0` `DANH_MUC_CHUA_TRICH`, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Đóng `#1458` (`[radar] VB mới 2026-12-28`: `7/7` VB nguồn A `chinhphu.vn`):** Tải PDF + `OCR 300 DPI` (`457/2026/NĐ-CP`, `79/2026/TT-BKHCN`), bóc đủ `.dieu.jsonl` (`185` điều) & dựng `3` đồ thị `data/sua-doi-dieu/{457-2026-nd-cp,66-2026-tt-byt,79-2026-tt-bkhcn}.json`, lập `7` trang `wiki/sources/*.md` + nối chéo (`457/2026/NĐ-CP` VLNCN từ `01/03/2027`, `79/2026/TT-BKHCN` vàng nhập khẩu từ `01/06/2027`, `66/2026/TT-BYT` dược liệu NK từ `01/03/2027`, và `4` VBHN `37..40/2026/VBHN-TT-BKHCN` xăng dầu/đồ chơi/thiết bị điện QCVN `25:2025`) và nhúng gia tăng `bit768`.
- **Đóng Đợt 1 & Đợt 2 lô `[miss]` `#1435..#1455` (`20` VB nguồn A + `3` bỏ qua):** Nạp đủ chuỗi Hải quan/Thuế/FTA/Cảng biển (`3456/QĐ-BTC`, `203/2014`, `50/2018`, `174/2024/QH15`, `20/2014`, `66/2024`, `163/2017`, `12/2024`, `14/2016`), KTCL/BVTV/IUU/ODA (`09/2019/TT-BKHCN`, `21/2015`, `09/2023`→`25/2024`→`75/2025`→`28/2026`, `05/2025`, `94/2019`, `80/2020`→`313/2025`, `242/2025`), `45/2026/NQ-CP`, `34/2026/NQ-CP` (`#1434`) & đóng `THIEU_VBHN` (`#1431–#1433`; chi tiết xem `wiki/log.md`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** `ung_vien_tai_toan_van (0)` và `THIEU_VBHN (0)` (`KHONG_TOAN_VAN` còn `3`); theo dõi `25` văn bản sắp hết hiệu lực (`<= 60` ngày), `#1338` (thuế xăng dầu sau `31/12`), `THIEU_PDF_A` (`117/QĐ-CHQ`, `2123/QĐ-CHQ`), `#1244`; chuẩn hóa phiếu GPU qua `tools/tao-phieu-gpu-viec.mjs`.
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

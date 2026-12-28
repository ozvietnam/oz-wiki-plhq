# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `28/12/2026` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.771` văn bản (`15.632` mục `bit(768)`: `7.544` điều khoản + `8.088` wiki chunk, `43.845` điều khoản nguồn A, `0` `THIEU_VBHN`, `3` `KHONG_TOAN_VAN`, `0` `THIEU_VAN_BAN`, `0` `WIKI_NHAC_CHUA_DANG_KY`, `0` `WIKI_DAN_VB_HET_HIEU_LUC`, `0` `DANH_MUC_CHUA_TRICH`, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Đóng Đợt 1 lô `[miss]` Hải quan / Thuế / FTA / Cảng biển (`#1439..#1444, #1449, #1450, #1453`, `9` VB nguồn A):** Nạp đầy đủ `3456/QĐ-BTC` (cơ cấu Cục Hải quan 3 cấp & 20 HQKV), `203/2014/TT-BTC` + đồ thị `data/sua-doi-dieu/78-2026-tt-btc.json`, `50/2018/TT-BTC` (`HET_HIEU_LUC` `15/10/2026` bởi `127/2026/TT-BTC`), `174/2024/QH15` (Mục 8 GTGT & bỏ miễn `78/2010/QĐ-TTg`), `20/2014/TT-BCT` (`HET_HIEU_LUC` `01/05/2026` bởi `49/2025/TT-BCT`), `66/2024/NĐ-CP` (hàng tân trang EVFTA/UKVFTA), `163/2017/NĐ-CP` (logistics & giới hạn trách nhiệm), `12/2024/TT-BGTVT` (giá cảng biển) và `14/2016/TT-BGTVT` (cân VGM); bóc đủ `.dieu.jsonl`, lập `9` trang `wiki/sources/*.md` + nối hai chiều (`0` lỗi Lumina) và nhúng `bit768`.
- **Nạp `45/2026/NQ-CP` & `34/2026/NQ-CP` (`PR #1434`, trực mốc `#1338`):** Tải và xác thực SHA-256 PDF VPCP (`45/2026/NQ-CP` TTĐB xăng `0%` đến `31/03/2027`, `34/2026/NQ-CP` Q3/2026 `HET_HIEU_LUC`), trích `5` điều khoản `.dieu.jsonl`, dựng `data/sua-doi-dieu/{34,45}-2026-nq-cp.json`, cập nhật `25/2026/NQ-CP`, `19/2026/QH16`, `43/2026/NQ-CP`, `72/2026/NĐ-CP` và lập `2` trang `wiki/sources/*.md`.
- **Đóng dứt điểm `THIEU_VBHN (10/10)`, `ung_vien_tai_toan_van (10)` & `WIKI_NHAC_CHUA_DANG_KY (4/4)` (`PR #1431`–`#1433`):** Đủ `10` VBHN, nâng cấp `16/2022/TT-BNNPTNT` (`KHONG_TOAN_VAN: 4 → 3`) & `46/2026/QH16` Công báo 664, tải `21` tệp `.dieu.jsonl` (`[miss]` Đợt 1 & Đợt 2, `1917/QĐ-BCT`, `94/2025`, `332/2025`, HFC/ô-dôn, `92` dòng `01/2024/TT-BNNPTNT`, mã `83113091` — lịch sử đầy đủ xem `wiki/log.md`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** `ung_vien_tai_toan_van (0)` và `THIEU_VBHN (0)` (`KHONG_TOAN_VAN` còn `3`); theo dõi `25` văn bản sắp hết hiệu lực (`<= 60` ngày), `#1338` (thuế xăng dầu sau `31/12`), `THIEU_PDF_A` (`117/QĐ-CHQ`, `2123/QĐ-CHQ`), `#1244`; chuẩn hóa phiếu GPU qua `tools/tao-phieu-gpu-viec.mjs`.
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `28/12/2026` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.782` văn bản (`15.779` mục `bit(768)`: `7.628` điều khoản + `8.151` wiki chunk, `44.566` điều khoản nguồn A, `0` `THIEU_VBHN`, `3` `KHONG_TOAN_VAN`, `0` `THIEU_VAN_BAN`, `0` `WIKI_NHAC_CHUA_DANG_KY`, `0` `WIKI_DAN_VB_HET_HIEU_LUC`, `0` `DANH_MUC_CHUA_TRICH`, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Đóng Đợt 2 & hoàn tất toàn bộ 21 thẻ `[miss]` `#1435..#1455` (KTCL, Thuốc BVTV, Thủy sản IUU, Giống cây trồng, ODA & Viện trợ):** Nạp đủ `11` văn bản nguồn A (`09/2019/TT-BKHCN` QCVN 3 đồ chơi trẻ em, `21/2015/TT-BNNPTNT` + chuỗi Danh mục thuốc BVTV `09/2023/TT-BNNPTNT` → `25/2024/TT-BNNPTNT` → `75/2025/TT-BNNMT` + sửa đổi `28/2026/TT-BNNMT`, `05/2025/TT-BNNMT` IUU bị bãi bỏ Điều 2 bởi `02/2026/TT-BNNMT`, `94/2019/NĐ-CP` nguồn gen cấm XK, chuỗi viện trợ `80/2020/NĐ-CP` → `313/2025/NĐ-CP` và ODA `242/2025/NĐ-CP`), đưa `3` văn bản ngoài phạm vi vào `data/radar-bo-qua.json`, bóc đầy đủ `.dieu.jsonl` (`313/2025` 35/35 Điều, `242/2025` 99/99 Điều, `21/2015` 84/84 Điều...), lập `2` đồ thị `data/sua-doi-dieu/{12-2025,28-2026}-tt-bnnmt.json`, dựng `11` trang `wiki/sources/*.md` + nối hai chiều (`0` lỗi Lumina) và nhúng `bit768`.
- **Đóng Đợt 1 lô `[miss]` Hải quan / Thuế / FTA / Cảng biển (`#1439..#1444, #1449, #1450, #1453`, `9` VB nguồn A):** Nạp đầy đủ `3456/QĐ-BTC` (cơ cấu Cục Hải quan 3 cấp & 20 HQKV), `203/2014/TT-BTC` + đồ thị `data/sua-doi-dieu/78-2026-tt-btc.json`, `50/2018/TT-BTC` (`HET_HIEU_LUC` `15/10/2026` bởi `127/2026/TT-BTC`), `174/2024/QH15` (Mục 8 GTGT & bỏ miễn `78/2010/QĐ-TTg`), `20/2014/TT-BCT` (`HET_HIEU_LUC` `01/05/2026` bởi `49/2025/TT-BCT`), `66/2024/NĐ-CP`, `163/2017/NĐ-CP`, `12/2024/TT-BGTVT` và `14/2016/TT-BGTVT`.
- **Nạp `45/2026/NQ-CP` & `34/2026/NQ-CP` (`PR #1434`, trực mốc `#1338`) + đóng `THIEU_VBHN (10/10)` & `WIKI_NHAC_CHUA_DANG_KY (4/4)` (`PR #1431`–`#1433`):** Đủ chuỗi TTĐB xăng `0%`, `10` VBHN, `16/2022/TT-BNNPTNT`, `46/2026/QH16` Công báo 664 (lịch sử chi tiết xem `wiki/log.md`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** `ung_vien_tai_toan_van (0)` và `THIEU_VBHN (0)` (`KHONG_TOAN_VAN` còn `3`); theo dõi `25` văn bản sắp hết hiệu lực (`<= 60` ngày), `#1338` (thuế xăng dầu sau `31/12`), `THIEU_PDF_A` (`117/QĐ-CHQ`, `2123/QĐ-CHQ`), `#1244`; chuẩn hóa phiếu GPU qua `tools/tao-phieu-gpu-viec.mjs`.
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

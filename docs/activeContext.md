# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `29/12/2026` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.789` văn bản (`15.945` mục `bit(768)`: `7.689` điều khoản + `8.256` wiki chunk, `44.752` điều khoản nguồn A, `292` tệp `sua-doi-dieu` / `4.119` tác động, `1.079` trang wiki, `0` `THIEU_VBHN`, `3` `KHONG_TOAN_VAN`, `0` `THIEU_VAN_BAN`, `0` `WIKI_NHAC_CHUA_DANG_KY`, `0` `WIKI_DAN_VB_HET_HIEU_LUC`, `0` `DANH_MUC_CHUA_TRICH`, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch GPU `#832/#833`, bổ sung `4` đồ thị sửa đổi cấp Điều & phủ kín `14` trang wiki Nguồn A:** Sửa `wiki/sources/54-2014-qh13.md` (cơ cấu hải quan 3 cấp theo `167/2025/NĐ-CP` & `3456/QĐ-BTC`, bỏ dẫn sai `15/2018/NĐ-CP` & đính chính `59/2018/NĐ-CP` hết hiệu lực) và cảnh báo `CH-26` trên `wiki/sources/211-2025-nd-cp.md`; dựng `4` đồ thị `data/sua-doi-dieu/{45-2026-tt-bxd,41-2026-tt-bxd,13-2019-tt-bct,63-2026-tt-bnnmt}.json`; lập đủ `14` trang `wiki/sources/*.md` cho văn bản Nguồn A còn hiệu lực chưa có tệp trên đĩa & nhúng gia tăng `bit768`.
- **Đóng `#1458` (`[radar] VB mới 2026-12-28`: `7/7` VB nguồn A `chinhphu.vn`):** Tải PDF + `OCR 300 DPI` (`457/2026/NĐ-CP`, `79/2026/TT-BKHCN`), bóc đủ `.dieu.jsonl` (`185` điều), `3` đồ thị `sua-doi-dieu`, `7` trang wiki + nối chéo (chi tiết đợt trước xem `wiki/log.md`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** `ung_vien_tai_toan_van (0)` và `THIEU_VBHN (0)` (`KHONG_TOAN_VAN` còn `3`); theo dõi `25` văn bản sắp hết hiệu lực (`<= 60` ngày), `#1338` (thuế xăng dầu sau `31/12`), `THIEU_PDF_A` (`117/QĐ-CHQ`, `2123/QĐ-CHQ`), `#1244`; chuẩn hóa & duyệt phiếu GPU `.131` qua `tools/tao-phieu-gpu-viec.mjs` (`#859..#861` đang `CHO_DUYET`).
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `01/01/2027` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.790` văn bản (`15.959` mục `bit(768)`: `7.695` điều khoản + `8.264` wiki chunk, `44.755` điều khoản nguồn A, `293` tệp `sua-doi-dieu` / `4.122` tác động, `1.080` trang wiki, `2` `THIEU_VBHN`, `3` `KHONG_TOAN_VAN`, `0` `WIKI_NHAC_CHUA_DANG_KY`, `0` `WIKI_DAN_VB_HET_HIEU_LUC`, `0` `DANH_MUC_CHUA_TRICH`, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Cắt chuyển `01/01/2027`, thu hoạch `#1117–#1125` & bơm đệm `72g` (`#1139–#1145`):** Kích hoạt `chuyen-hieu-luc --ngay 2027-01-01` (`18` văn bản tự chuyển + `12-2018-tt-bct`, `70-2026-vbhn-tt-bct` `HET_HIEU_LUC`, giữ `08-2023-tt-bct` `HET_HIEU_LUC_MOT_PHAN` & cắt 5 dòng `9018–9022` khỏi `danh-muc/08-2023-tt-bct.csv` còn `27` dòng); xác minh phản biện `#1117–#1125` (giữ nguyên `54/2014/QH13` Đ.23.2/Đ.25.1 & `xu-phat-khai-sai-va-khai-bo-sung-hai-quan.md` khớp nguồn A; đính chính dẫn chiếu CSV BYT trên `ktcl-byt-attp-2024.md`); cập nhật `21+` trang wiki & `CH-11`, `CH-36`, `CH-46` (`58/60 DAT_NGUON_A`, `0` `WIKI_DAN_VB_HET_HIEU_LUC`), bổ sung `boSungVbHetHanTieuDiem` cho câu hỏi hạn hết hiệu lực (`tools/lib/tra-cuu-plhq.mjs`), nhúng gia tăng `bit768` (`59/60` top-10, `60/60` top-20) và nạp `#1139–#1145` kéo đệm `72g` lên `19,9h`.
- **Trước đó (`31/12/2026`):** Nạp khẩn `54/2026/NQ-CP` (`#1338`, hiệu lực `01/01/2027`, kéo dài `72/2026/NĐ-CP`, `25/2026/NQ-CP`, Đ.1 `19/2026/QH16` đến `31/03/2027`; GTGT về `48/2024/QH15`).

## Việc đang mở & hướng nối tiếp

1. **Vận hành mốc kế `05/01` – `15/01/2027` & rà kết quả GPU:** Theo dõi các văn bản sắp hết hiệu lực (`51/2019/NĐ-CP` ngày `05/01/2027` và nhóm `15/01/2027`); thu hoạch `#1116` (`nhung-bit768-bge-m3-16g-0101`), rà sâu cờ của `#1126` (`soat-thu-tuc-dn-p2-16g-0101`: `1.364/1.368` xong, `0` PII, `6/6` bẫy, `99,7%`, `121` cờ HS / `689` cờ lệch số) và `#1139–#1145`; đăng ký phiếu GPU `.131` qua `tools/tao-phieu-gpu-viec.mjs` (chi tiết kỳ cũ xem `wiki/log.md`).
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

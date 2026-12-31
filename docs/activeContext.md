# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `31/12/2026` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.790` văn bản (`15.959` mục `bit(768)`: `7.695` điều khoản + `8.264` wiki chunk, `44.755` điều khoản nguồn A, `293` tệp `sua-doi-dieu` / `4.122` tác động, `1.080` trang wiki, `2` `THIEU_VBHN`, `3` `KHONG_TOAN_VAN`, `0` `WIKI_NHAC_CHUA_DANG_KY`, `0` `WIKI_DAN_VB_HET_HIEU_LUC`, `0` `DANH_MUC_CHUA_TRICH`, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Nạp khẩn `54/2026/NQ-CP` (`31/12/2026`, hiệu lực `01/01/2027`) & giải tỏa lỗi `kiem-tra.mjs` ngày `31/12/2026` (`#1338`):** Kéo dài `72/2026/NĐ-CP`, `25/2026/NQ-CP` (MFN) và Điều 1 `19/2026/QH16` (BVMT `0 đ/lít` cho 5 nhiên liệu) đến hết `31/03/2027` (`het_hieu_luc_tu: 2027-04-01`), **không** kéo dài Điều 2 `19/2026/QH16` (GTGT/`VK240` chấm dứt sau `31/12/2026`, về `48/2024/QH15` sửa đổi từ `01/01/2027`) hay dầu nhờn/mỡ nhờn `109/2025/UBTVQH15`, khẳng định `45/2026/NQ-CP` đến `31/03/2027` → `66/2025/QH15` từ `01/04/2027`. Đồng bộ `het_hieu_luc_tu: '2027-01-01'` cho 5 văn bản hết hạn cuối ngày `31/12/2026`, vượt qua `dien-tap-ngay-g --ngay 2027-01-01` (`0` lỗi) và nhúng gia tăng `bit768` (`15.959` mục).
- **Trước đó (`29/12/2026`):** Thu hoạch GPU `#832/#833`, phủ `14` trang wiki Nguồn A (`NO_WIKI_FILE = 0`) và đóng `#1458` (`7/7` VB mới).

## Việc đang mở & hướng nối tiếp

1. **Cắt chuyển đúng hạn `01/01/2027` & vận hành tiếp:** Chạy `chuyen-hieu-luc --ngay 2027-01-01` (gồm kích hoạt `54/2026/NQ-CP` và kiểm soát `12/2018/TT-BCT` / `70/2026/VBHN-TT-BCT`); theo dõi bổ sung VBHN mới cho `72/2026/NĐ-CP` và `19/2026/QH16`; chuẩn hóa & đăng ký phiếu GPU `.131` qua `tools/tao-phieu-gpu-viec.mjs` (chi tiết kỳ cũ xem `wiki/log.md`).
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

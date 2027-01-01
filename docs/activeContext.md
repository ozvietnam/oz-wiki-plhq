# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `01/01/2027` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.790` văn bản (`15.959` mục `bit(768)`: `7.695` điều khoản + `8.264` wiki chunk, `44.755` điều khoản nguồn A, `293` tệp `sua-doi-dieu` / `4.122` tác động, `1.080` trang wiki, `2` `THIEU_VBHN`, `3` `KHONG_TOAN_VAN`, `0` `WIKI_NHAC_CHUA_DANG_KY`, `0` `WIKI_DAN_VB_HET_HIEU_LUC`, `0` `DANH_MUC_CHUA_TRICH`, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch `#1139–#1141`, `#1195–#1218` & bơm đệm xuyên đêm `#1234–#1245` (`01/01/2027` tối):** Rà quyét toàn kho tìm thêm `2` văn bản hết hạn cuối `2026` chưa chuyển trạng thái (`03/2026/TT-BCT` & `56/2026/NĐ-CP` → `HET_HIEU_LUC` từ `2027-01-01`), đối chiếu Nguồn A sửa chuẩn `13` trang `wiki/` bị đảo điều/sai cổng/sai dẫn chiếu (`khai-bao-hoa-chat-nhap-khau` về Một cửa quốc gia, `28-2026-tt-bct` dứt điểm `1182/QĐ-BCT`, `01-qd-ttg-2022`, `02-2018-tt-bct`, `04-2023-tt-bct`, `04-2018-tt-bnnptnt`, `41-2019-tt-bct`, `23-2026-vbhn-tt-bkhcn`, `28-2018-qh14`, `45-2023-tt-bct`, `282-2025-nd-cp` → `56/2023/NĐ-CP`, `kiem-tra-chuyen-nganh`), cập nhật `#1218` (`bge-m3` `59/60` top-10, `60/60` top-50 trên `15.959` mục) vào `docs/RADAR.md`, đồng thời nạp `12` lô JSONL gọn (`#1234–#1245`, `2,14 MB`, `0` PII) kéo `16g` lên `16,6h` và `may-5060` lên `15,6h`.
- **Trước đó (`01/01/2027` sáng — PR `#1494`):** Cắt chuyển `18+` văn bản đúng hạn `2027-01-01`, cắt `5` dòng `9018–9022` ở `08-2023-tt-bct.csv` (`27` dòng), thêm `boSungVbHetHanTieuDiem`, nhúng gia tăng `bit768` (`59/60` top-10, `60/60` top-20).

## Việc đang mở & hướng nối tiếp

1. **Vận hành mốc kế `05/01` – `15/01/2027` & thu hoạch GPU xuyên đêm:** Theo dõi `51/2019/NĐ-CP` (`05/01/2027`) và nhóm `15/01/2027`; thu hoạch `#1142–#1145` (`72g`), `#1234–#1245` (`16g`/`may-5060`, gồm `qwen3-embedding` `#1245` chốt `RADAR.md`) cùng rà sâu cờ `#1126` & `#1195–#1217`; đăng ký phiếu GPU `.131` qua `tools/tao-phieu-gpu-viec.mjs` (chi tiết kỳ cũ xem `wiki/log.md`).
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

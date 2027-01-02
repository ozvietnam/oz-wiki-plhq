# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `02/01/2027` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.813` văn bản (`16.047` mục `bit(768)`: `7.696` điều khoản + `8.351` đoạn wiki, `44.764` điều khoản nguồn A / `987` VB, `293` tệp `sua-doi-dieu` / `4.122` tác động, `1.203` tệp `tb-noi-dung`, `1.102` tệp wiki / `1.097` trang chỉ mục, `0` lỗi Lumina).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Tổng dọn đón Tết (`02/01/2027`):** Đã gộp `PR #1477` (`goi-002`) & `PR #1478` (`goi-003`, sạch PII `Futaba`), hợp nhất tài sản chuẩn từ `#1475`/`#1479`/`#1488` (đưa `64-2025-tt-btc` về `HET_HIEU_LUC` từ `2027-01-01`, thêm `5` mục `data/radar-bo-qua.json`), nạp mới `10` PDF xác thực + `11` YAML (đủ `6/6` văn bản `#1492` và toàn bộ `[miss]` mở, gắn `so_hieu_khac` cho `34-2011-tt-byt` & `39-2026-vbhn-tt-bkhcn`), dựng `17` trang `wiki/sources/*.md`, cập nhật [[concepts/thue-chong-ban-pha-gia-thep]] (`08` quyết định thép), nhúng gia tăng `bit768` (`16.047` mục, recall `59/60` top-10, `60/60` top-20) và đồng bộ `docs/RADAR.md` (`2027-02-06`).
- **Trước đó (`01/01/2027` — PR `#1494`, `#1495`):** Cắt chuyển `20+` văn bản đúng hạn `2027-01-01` (gồm `03/2026/TT-BCT`, `56/2026/NĐ-CP`), sửa `13` trang wiki từ cờ `#1139–#1141`/`#1195–#1217`, ghi nhận `#1218` (`bge-m3` `59/60` top-10), bơm đệm GPU `#1234–#1245` và `#1265–#1273`.

## Việc đang mở & lịch trực xuyên Tết

1. **Lịch chuyển hiệu lực `05/01` – `15/02/2027`:** `05/01` (`415/2026/NĐ-CP`, `51/2019/NĐ-CP`); `08/01` (`71/2026/TT-BCT`); `15/01` (`419/2026/NĐ-CP`, cụm `TT-BYT`/`TT-BNNMT`); `01/02` (`439/444/448/2026/NĐ-CP`, `87/88/2026/TT-BXD`); `07/02` (`192/2026/TT-BTC`); `15/02` (`70/2026/TT-BYT`, `89/2026/TT-BNNMT`).
2. **Thu hoạch GPU `.131` & Đèn Đỏ chờ anh Thắng:** Thu hoạch `#1144–#1145` (`72g`), `#1245` (`qwen3-embedding:0.6b` đối chứng `RADAR.md`), `#1265–#1273` (`16g`/`may-5060`); đăng ký phiếu GPU `.131` qua `tools/tao-phieu-gpu-viec.mjs`; chờ quyết định ở `#1164` (`C1` tách lịch sử git `raw/`) và `#9` (rà cây XNK `can-nguoi-nghe`).

# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `22/12/2026` · **Nhánh gốc:** `main` (`#1270` đã gộp) · **Sổ đăng ký:** `3.628` văn bản (`839` tệp điều khoản đầy đủ, `930` trang wiki = `848` `sources` + `69` `concepts` + `10` `summary` + `3` trang khung/chỉ mục, `12.745` mục `bit768`, `113` `.dream.json`, `239` `sua-doi-dieu`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch `#416..#422` (`#1269`, `#1270`, `soat-con-lai` `p1..p7`, `8.825/8.862` mục thật hợp lệ `98,9%–99,9%`, đều `6/6` bẫy, `0` PII/OCR/sửa đổi sót):** đối chiếu đủ `43` cảnh báo `norm-graph` (`125/2020 Đ.6`, `169/2026 Đ.10 K.6`, `29/2023 Đ.8`, `39/2026 Đ.4` `165đ/tấn`, `427/2026 Đ.1` `400tr`, `54/VBHN` Đ.75, `57/2010 Đ.8` biểu thuế BVMT, `65/2023 Đ.23`, cùng các điều PVTM/FTA/SHTT `TT_04..TT_06` đều dương tính giả); sửa gốc `131/2013/NĐ-CP` bằng OCR `300 DPI`, trích `51` bản ghi cho `43/43` điều (`TT_01` Đ.20, Đ.25, Đ.28) và bổ sung `#435` (`bit768`, `+25p`) + `#436` (`tb-noi-dung`, `+60p`) đã duyệt `CHO_CHAY`.
- **Nạp `90/VBHN-VPQH` (`#1268`, Luật Xử lý VPHC `30/03/2026`) & gỡ kẹt `tu-tai-toan-van`:** nạp toàn văn PDF nguồn A (`94` trang, `223` điều), nối `quan_he.hop_nhat` cho `15/2012/QH13` + `5` luật sửa đổi (`THIEU_VBHN` `6 → 5`), lập `wiki/sources/90-vbhn-vpqh.md`; bỏ qua `phapluat.gov.vn` (WAF `403 bot`) trong `tu-tai-toan-van` (`ung_vien_tai_toan_van = 0`).
- **Thu hoạch `#398..#402` (`100%` XONG, `6/6` bẫy, `0` PII/OCR/HS):** `dieu-kien-xnk` p1/p2 (`1.087` & `1.094/1.095`) + `wiki` (`69` concepts, `375 + 376` sources), bác `16` cảnh báo giả wiki + `7` dòng lệch `norm-graph`; mở `--che-do dieu-khoan-con-lai` (`8` phần `16g`) quét `10.128` điều khoản còn hiệu lực.
- **Thu hoạch `#289`, `#368..#373` & vá nguồn A (`21–22/12`):** thu hoạch `soat-wiki-nguon-a` (`787` trang), `nghia-vu-dn` p1–p3, `thu-tuc-dn`, `sua-doi-mo-rong`, cập nhật `27` trang wiki (`01-2018`, `02/03-2026`, `126-2021`, `167-2025`...), đóng `113/113` `dream` phi `TB` (`125-2026`), vá `4` nhóm dương tính giả `norm-graph` (`#1253`, `#1262`), phục hồi `#1231` `tram-hai-quan` (`#1254` `102/102`), và thông `29` liên kết chéo (`#1247`, `WIKI_NHAC_CHUA_DANG_KY` `38 → 19`).
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo`, `--bo-thi-mat`, vượt `6/6` bẫy tự chấm).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `16` văn bản sắp hết hiệu lực (`<= 60` ngày), nạp các văn bản Hải quan mới sạch (`3558/QĐ-BTC`, `25657/TB-CHQ`...) sau khi `#1241..#1244` (`hitachi-agy`) hạ cánh.
2. **Việc nền GPU `.131`:** đã thu hoạch `#289`, `#370..#373`, `#398..#402`, `#416..#422` (`p1..p7`); còn `#423` (`p8`) đang chạy nốt rổ `10.128` điều khoản còn hiệu lực và `#435`/`#436` (`CHO_CHAY`) bổ sung `bit768` + `tb-noi-dung`.
3. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `22/12/2026` · **Nhánh gốc:** `main` (`#1272` đã gộp) · **Sổ đăng ký:** `3.628` văn bản (`839` tệp điều khoản đầy đủ, `930` trang wiki = `848` `sources` + `69` `concepts` + `10` `summary` + `3` trang khung/chỉ mục, `12.780` mục `bit768`, `113` `.dream.json`, `239` `sua-doi-dieu`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch `#436` (`soat-tb-tchq-noi-dung-16g-1222-v3`, `988/988 = 100%`, `6/6` bẫy, `0` lỗi):** `0` rò rỉ PII doanh nghiệp (`1` cờ `3111/TB-TCHQ` chỉ là tên rượu *The Choya Black*), `936/988` TB-TCHQ còn nhiễu OCR cũ phục vụ đối chứng trực tiếp luồng đọc lại nguồn `#232` (PR `#1267`).

- **Khép đủ `8/8` lô `soat-con-lai` (`#416..#423`, `#1269`–`#1271` + `#423` `p8` `1.262/1.266 = 99,8%`) & thu hoạch `#435` (`nhung-bit768-gia-tang`):** tổng `10.087/10.128` (`99,6%`) mục hợp lệ, `48/48` ca bẫy, `0` PII/OCR/sửa đổi sót; `#423` xác nhận `33/33` cảnh báo `norm-graph` (`31` điều `86/2025/NĐ-CP` + `915/QĐ-BCT` PVTM `TT_05`, `95/2015/QH13` Đ.168 `180/365` ngày) đều dương tính giả; `#435` nhúng xong `+38` mục mới nâng kho `bit768` lên `12.780` mục (`5.261` điều khoản + `7.519` đoạn wiki, `0` lỗi).
- **Nạp `90/VBHN-VPQH` (`#1268`, Luật Xử lý VPHC `30/03/2026`) & gỡ kẹt `tu-tai-toan-van`:** nạp toàn văn PDF nguồn A (`94` trang, `223` điều), nối `quan_he.hop_nhat` cho `15/2012/QH13` + `5` luật sửa đổi (`THIEU_VBHN` `6 → 5`), lập `wiki/sources/90-vbhn-vpqh.md`; bỏ qua `phapluat.gov.vn` (WAF `403 bot`) trong `tu-tai-toan-van` (`ung_vien_tai_toan_van = 0`).
- **Thu hoạch `#398..#402` (`100%` XONG, `6/6` bẫy, `0` PII/OCR/HS):** `dieu-kien-xnk` p1/p2 (`1.087` & `1.094/1.095`) + `wiki` (`69` concepts, `375 + 376` sources), bác `16` cảnh báo giả wiki + `7` dòng lệch `norm-graph`; mở `--che-do dieu-khoan-con-lai` (`8` phần `16g`) quét `10.128` điều khoản còn hiệu lực.
- **Thu hoạch `#289`, `#368..#373` & vá nguồn A (`21–22/12`):** thu hoạch `soat-wiki-nguon-a` (`787` trang), `nghia-vu-dn` p1–p3, `thu-tuc-dn`, `sua-doi-mo-rong`, cập nhật `27` trang wiki (`01-2018`, `02/03-2026`, `126-2021`, `167-2025`...), đóng `113/113` `dream` phi `TB` (`125-2026`), vá `4` nhóm dương tính giả `norm-graph` (`#1253`, `#1262`), phục hồi `#1231` `tram-hai-quan` (`#1254` `102/102`), và thông `29` liên kết chéo (`#1247`, `WIKI_NHAC_CHUA_DANG_KY` `38 → 19`).
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo`, `--bo-thi-mat`, vượt `6/6` bẫy tự chấm).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `16` văn bản sắp hết hiệu lực (`<= 60` ngày), nạp các văn bản Hải quan mới sạch (`3558/QĐ-BTC`, `25657/TB-CHQ`...) sau khi `#1241..#1244` (`hitachi-agy`) hạ cánh.
2. **Việc nền GPU `.131`:** đã thu hoạch trọn `8/8` lô `soat-con-lai` (`#416..#423`), `#289`, `#370..#373`, `#398..#402`, `#435` (`bit768` -> `12.780` mục) và `#436` (`tb-noi-dung` `988/988`); hai làn `16g` (`12,1h`) & `may-5060` (`11,6h`) đều `>= 10h`.
3. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

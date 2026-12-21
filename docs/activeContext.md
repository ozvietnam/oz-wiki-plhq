# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `21/12/2026` · **Nhánh gốc:** `main` (`#1253`, `#1254` đã gộp) · **Sổ đăng ký:** `3.623` văn bản (`820` tệp điều khoản đầy đủ, `928` trang wiki = `842` `sources` + `69` `concepts` + `10` `summary` + `7` trang khung/chỉ mục, `12.396` mục `bit768`, `113` `.dream.json`, `200` `sua-doi-dieu`, `991` tệp `tb-noi-dung`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch `#369` (`soat-nghia-vu-dn-p2`, `1.570/1.577 = 99,6%`, `6/6` bẫy, `0` PII, `0` nhiễu OCR, `0` cạnh sửa đổi sót):** `10` dòng lệch chỉ là con số `%`/ngày/`10` lần dịch vụ không phải tiền phạt VND nên `norm-graph` đã giữ sạch chính xác.
- **Vá trạm Hải quan (`#1254`) & phục hồi `#1231`:** chặn script bên thứ 3 treo (`cdn.polyfill.io`), chuẩn hoá `3558./QĐ-BTC -> 3558/QĐ-BTC`, lọc nhiễu PII/dự toán cá biệt khỏi trạm Hải quan (`32 -> 13` mục sạch) không làm rớt VBQPPL, và kéo `#1231` `tram-hai-quan` về `OK (102/102, 0 cảnh báo)`.
- **Hoàn thiện `wiki/sources/125-2026-vbhn-tt-bnnmt.md` (`QCVN 03-01:2022/BNNPTNT` keo dán gỗ HS `3506`):** khép `113/113` tệp `dream-de-xuat` phi `TB` đều đã có trang `wiki/sources/`.
- **Thu hoạch `#368` (`#1253`, `1.571/1.577 = 99,6%`, `6/6` bẫy, `0` PII):** vá `4` nhóm dương tính giả trong `norm-graph-sqlite-adapter.mjs` (`DD_04` `112 → 49`, điều khai báo chung `107/2016 Đ.1`, phủ định PVTM `16/2023 Đ.8`, tách tiêu đề Mục đuôi `108/2025 Đ.23`).
- **Lô thông điểm mù & `#287` (`#1247`, ngoài `#1241..#1244` của `hitachi-agy`):** bổ sung `29` văn bản chéo (`WIKI_NHAC_CHUA_DANG_KY` `38 → 19`), `3` PDF nguồn A, `9` trang wiki mới & vá CWC (`#1245` `#1239` Pepton `3504`).
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo`, `--bo-thi-mat`, vượt `6/6` bẫy tự chấm).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `16` văn bản sắp hết hiệu lực (`<= 60` ngày), nạp các văn bản Hải quan mới sạch (`3558/QĐ-BTC`, `25657/TB-CHQ`...) sau khi `#1241..#1244` (`hitachi-agy`) hạ cánh.
2. **Việc nền GPU `.131`:** `#370..#376` (`nghia-vu-dn` p3, `thu-tuc-dn`, `sua-doi-mo-rong`, recall `bit768`) chờ cửa GPU mở giờ tiếp theo.
3. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `20/12/2026` · **Nhánh gốc:** `main` (thu hoạch `#254/#255/#256` & `#308/#309`) · **Sổ đăng ký:** `3.594` văn bản (`817` tệp điều khoản đầy đủ, `901` trang wiki = `832` `sources` + `69` `concepts`, `991` tệp `tb-noi-dung`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch `#308/#309` (`20/12`, nền `main@8395c188`):** từ `#308` (`793/793`, `6/6` bẫy, `768` khớp) vá lỗi cắt cụt điều khoản nguồn A qua trang/chú thích cho `211/2025/NĐ-CP` (trọn `Điều 6` `7` khoản), `41/2026/TT-BXD` (trọn `Điều 5/8/12` và cập nhật neo `khoản` tại `thu-tuc-chuyen-nganh.yaml`), `19/2026/VBHN-TT-BYT` (trọn `Điều 14` mốc `01/11/2028`), và chặn nuốt phụ lục `QCVN` (`115/2026/VBHN-TT-BNNMT` giữ đủ `6` `QCVN`); cập nhật `vat-lieu-xay-dung-nhap-khau` và `giay-phep-kinh-doanh-mat-ma`; từ `#309` (`994/994`, `6/6` bẫy, `tyLeDat=100%`) khóa sạch mảnh tên NSX quanh `##DN##` trên `1897`/`2473` trong `tb-tchq.mjs` (`0` PII / `991` tệp) và rõ nhãn `##DN##`/`##MST##` cho lượt soát sau; cập nhật `plhq-bit768` (`12.272` mục, `recall 60/60 = 100%`).
- **Thu hoạch `#254/#255/#256` (`20/12`):** sửa `4` tệp nguồn A/OCR, bóc lại `54/2014` (`174`) & `54/VBHN` (`189`), đính chính `4` trang wiki, ẩn danh `10` tệp `tb-noi-dung`, và vá `norm-graph-sqlite-adapter.mjs` (`34/4.175` dòng).
- **Radar & GPU `.131`:** `72g` giữ rổ đêm `#287/#288` (`A1` ngủ mơ), `#289` (`kiem-wiki 72g`); `16g` đang chạy `#290/#291` (`benchmark` nhúng `bge-m3`/`qwen3-embedding`).
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo` đời thường `0` tên card/mô hình/file, `--bo-thi-mat` nêu hậu quả nghiệp vụ thật, đủ `--vao`, `--ket-qua`, `--tong-hop`, vượt `6/6` bẫy tự chấm trước khi mở lô `16g`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `13` văn bản sắp hết hiệu lực (`<= 60` ngày, nhiều mốc `31/12/2026`), chờ công bố chính thức từ BKHCN cho `05/2019/TT-BKHCN` và nguồn PDF bậc A cho `117/QĐ-CHQ` (`CH-08`) / `2123/QĐ-CHQ` (`CH-21`).
2. **Việc nền GPU `.131` (khi có lô mới sạch `6/6` bẫy):** duy trì soát chéo wiki (`kiem-wiki`) & lọc sạch `tb-noi-dung` (`16g`, `qwen3.5:9b`, `6/6` bẫy), giữ nhúng `bit768` gia tăng, tiếp tục xả `A3` (scan quy phạm) và `A4` (`TB-CHQ`/`TB-TCHQ` `#232`).
3. **Vệ sinh kho:** `0` nhánh/worktree tồn đọng, `0` PR kẹt, `autoResume: false`, `0%` rò rỉ dữ liệu khách hay chồng lấn `hs-code-api`.

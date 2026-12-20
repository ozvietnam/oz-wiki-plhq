# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `20/12/2026` · **Nhánh gốc:** `main` (nối `#1232`, `#1233`, tuần tra `20/12`) · **Sổ đăng ký:** `3.594` văn bản (`817` tệp điều khoản đầy đủ, `901` trang wiki = `832` `sources` + `69` `concepts`, `992` tệp `tb-noi-dung`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Tuần tra `20/12` (`05/2019/TT-BKHCN`, `CH-08/CH-21`, `A4 #232` & `bit768`):** bổ sung đủ `16/16` điều khoản nguyên văn và nạp trang Nguồn A `wiki/sources/05-2019-tt-bkhcn.md` (nối `nhan-hang-hoa-nhap-khau.md`, đối chiếu `37/2026/NĐ-CP` Chương III & Điều 97–98 chuyển tiếp đến `22/01/2028`, giữ trung thực `CON_HIEU_LUC` theo Công báo và khoản 2 Điều 57 Luật 64/2025/QH15); xác nhận `117/QĐ-CHQ` (`CH-08`) và `2123/QĐ-CHQ` (`CH-21`) vẫn chưa công bố PDF bậc A trên `customs.gov.vn`; xả thêm `59` tệp `TB-TCHQ` (`0%` PII, nâng kho lên `992` tệp / `934` `ok`); cập nhật `plhq-bit768` lên `12.272` mục (`recall 60/60 = 100%`).
- **Radar & nhúng ngữ nghĩa:** bổ sung kịch bản trạm IP Việt Nam (`tools/chay-radar-tram-nha.mjs`), khắc phục đọc JSON chữ hoa và DOM tải chậm trên `customs.gov.vn` (`#1231`), đồng thời cập nhật `plhq-bit768` gia tăng bằng `gpu-5060/nomic-embed-text-v2-moe:latest`.
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo` đời thường `0` tên card/mô hình/file, `--bo-thi-mat` nêu hậu quả nghiệp vụ thật, đủ `--vao`, `--ket-qua`, `--tong-hop`, vượt `6/6` bẫy tự chấm trước khi mở lô `16g`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `13` văn bản sắp hết hiệu lực (`<= 60` ngày, nhiều mốc `31/12/2026`), chờ công bố chính thức từ BKHCN cho `05/2019/TT-BKHCN` và nguồn PDF bậc A cho `117/QĐ-CHQ` (`CH-08`) / `2123/QĐ-CHQ` (`CH-21`).
2. **Việc nền GPU `.131` (khi có lô mới sạch `6/6` bẫy):** duy trì soát chéo wiki (`kiem-wiki`) & lọc sạch `tb-noi-dung` (`16g`, `qwen3.5:9b`, `6/6` bẫy), giữ nhúng `bit768` gia tăng, tiếp tục xả `A3` (scan quy phạm) và `A4` (`TB-CHQ`/`TB-TCHQ` `#232`).
3. **Vệ sinh kho:** `0` nhánh/worktree tồn đọng, `0` PR kẹt, `autoResume: false`, `0%` rò rỉ dữ liệu khách hay chồng lấn `hs-code-api`.

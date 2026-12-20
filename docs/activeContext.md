# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `20/12/2026` · **Nhánh gốc:** `main` (thu hoạch `#254/#255/#256`) · **Sổ đăng ký:** `3.594` văn bản (`817` tệp điều khoản đầy đủ, `901` trang wiki = `832` `sources` + `69` `concepts`, `991` tệp `tb-noi-dung`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch `#254/#255/#256` (`20/12`):** đối chiếu hết `23` mục lệch từ `#254` (`793/793` nguồn A) — vá `4` tệp OCR/cụt nguồn A (`11/2026/TT-BXD`, `42/2026/TT-BCT`, `126/2026/TT-BQP`, `3176/QĐ-BCT`) và trích lại đủ khoản cho `54/2014/QH13` (`174` mục), `54/VBHN-VPQH` (`189` mục), đính chính `4` trang wiki (`11/2026/TT-BXD`, `95/2026/VBHN-TT-BCT`, `11/2017/TT-BCT`, `10/2022/TT-BTTTT`); từ `#255` (`988/988`) ẩn danh `10` tệp `tb-noi-dung` sót số C.O / `Nhà SX:` và khóa trong `tb-tchq.mjs`; từ `#256` (`2.569/2.575 = 99,8%`) vá `norm-graph-sqlite-adapter.mjs` bắt `TT_02` chậm nộp phạt `0,05%` (`15/2012 Đ78`), phân loại `QUYEN_MIEN` (`108/2025 Đ36`) và chặn hút nhầm thuế suất `15%/17%` hay giảm bảo lãnh `50%` vào `PHAN_TRAM_THUE`; cập nhật `plhq-bit768` (`12.262` mục, `recall 60/60 = 100%`).
- **Radar & GPU đêm `.131`:** giữ rổ đêm `72g` (`#287/#288` A1 ngủ mơ Pha 2, `#289` kiểm wiki `72g`), `16g` (`#290/#291` benchmark nhúng `bge-m3`/`qwen3-embedding`), sẵn sàng nạp lại lô `16g`/`may-5060` mở giờ sau khi gộp PR.
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo` đời thường `0` tên card/mô hình/file, `--bo-thi-mat` nêu hậu quả nghiệp vụ thật, đủ `--vao`, `--ket-qua`, `--tong-hop`, vượt `6/6` bẫy tự chấm trước khi mở lô `16g`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `13` văn bản sắp hết hiệu lực (`<= 60` ngày, nhiều mốc `31/12/2026`), chờ công bố chính thức từ BKHCN cho `05/2019/TT-BKHCN` và nguồn PDF bậc A cho `117/QĐ-CHQ` (`CH-08`) / `2123/QĐ-CHQ` (`CH-21`).
2. **Việc nền GPU `.131` (khi có lô mới sạch `6/6` bẫy):** duy trì soát chéo wiki (`kiem-wiki`) & lọc sạch `tb-noi-dung` (`16g`, `qwen3.5:9b`, `6/6` bẫy), giữ nhúng `bit768` gia tăng, tiếp tục xả `A3` (scan quy phạm) và `A4` (`TB-CHQ`/`TB-TCHQ` `#232`).
3. **Vệ sinh kho:** `0` nhánh/worktree tồn đọng, `0` PR kẹt, `autoResume: false`, `0%` rò rỉ dữ liệu khách hay chồng lấn `hs-code-api`.

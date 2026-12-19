# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `20/12/2026` · **Nhánh gốc:** `main` (sau `#1228–#1230`; nối PR sửa trạm Hải quan `#1232` và lô wiki chăn nuôi/thú y) · **Sổ đăng ký:** `3.594` văn bản (`817` tệp điều khoản đầy đủ, `831` trang `wiki/sources/`, `69` trang `wiki/concepts/`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Nạp mới & đính chính nguồn A (`#1213`, `#1228–#1230` + đợt `20/12`):** đã nạp `11` văn bản `[miss]`, đính chính cấu trúc `08/2015/NĐ-CP` và loạt trang `wiki/sources/*.md` từ các đợt kiểm GPU (`#141`, `#143`, `#162`, `#163`, `#185`, `#193`, `#198`), hoàn tất `C2` phát hành `dist/` qua GitHub Releases và bổ sung `3` trang nguồn A (`13/2020/NĐ-CP`, `46/2022/NĐ-CP`, `32/2026/NĐ-CP`) để xóa trắng điểm mù văn bản nền tảng chưa có wiki.
- **Radar & nhúng ngữ nghĩa:** bổ sung kịch bản trạm IP Việt Nam (`tools/chay-radar-tram-nha.mjs`), khắc phục đọc JSON chữ hoa và DOM tải chậm trên `customs.gov.vn` (`#1231`), đồng thời cập nhật `plhq-bit768` gia tăng bằng `gpu-5060/nomic-embed-text-v2-moe:latest`.
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo` đời thường `0` tên card/mô hình/file, `--bo-thi-mat` nêu hậu quả nghiệp vụ thật, đủ `--vao`, `--ket-qua`, `--tong-hop`, vượt `6/6` bẫy tự chấm trước khi mở lô `16g`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `13` văn bản sắp hết hiệu lực (`<= 60` ngày, nhiều mốc `31/12/2026`), xử lý `2` câu hỏi nghiệp vụ chưa đạt `DAT_NGUON_A` và đối chiếu `05/2019/TT-BKHCN`.
2. **Việc nền GPU `.131` (khi có lô mới sạch `6/6` bẫy):** duy trì nhúng `bit768` gia tăng (`16g`) sau mỗi đợt cập nhật wiki/điều khoản; tiếp tục xả `A3` (tải toàn văn / OCR scan) và `A4` (`TB-TCHQ` `#232`).
3. **Vệ sinh kho:** `0` nhánh/worktree tồn đọng, `0` PR kẹt, `autoResume: false`, `0%` rò rỉ dữ liệu khách hay chồng lấn `hs-code-api`.

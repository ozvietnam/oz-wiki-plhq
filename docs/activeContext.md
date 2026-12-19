# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `19/12/2026` · **Nhánh gốc:** `main` (đã gộp `#1202`, `#1204`, `#1205`) · **Sổ đăng ký:** `3.583` văn bản (`810` tệp điều khoản, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Trạng thái hàng đợi GPU `.131` (hiện hành)

- **Đã nâng cấp chống lặp 3 lần (`soat-nghi-dinh-va-tac-dong-gpu.mjs`):** xóa chuỗi `|` trong `Mẫu chuẩn`, tách ví dụ tránh bẫy `co_danh_du`, thêm phản hồi sửa trích dẫn OCR/chú thích khi retry, thêm `--chi-kiem-bay` + cổng `fail-fast` dừng ngay nếu trượt bẫy đầu và tự kiểm qua `tools/tao-phieu-gpu-viec.mjs` (`soat-*-16g-v3`).
- **Chuẩn bắt buộc từ phiếu `#68+`:** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo` đời thường `0` tên card/mô hình/file, `--bo-thi-mat` nêu hậu quả nghiệp vụ thật, đủ `--vao` & `--ket-qua`, cổng tự chấm `--tong-hop`, chạy `--chi-kiem-bay` đạt `6/6` trước khi mở lô `16g`).

## Việc đang mở & bước tiếp theo ngay khi có kết quả

1. **Thu hoạch `#19` & `#50`:** gom các `.dream.json` hợp lệ mới (`luatdo` + `PROV-O`), chạy `npm test` rồi mở PR hợp nhất vào `data/dream-de-xuat/` và triển khai trang `wiki/sources/*.md` cho nhánh ưu tiên (`#1124`).
2. **Thu hoạch đối chiếu đồng thuận `#49` ↔ `#51`:** chỉ sửa các trang wiki có sai lệch được xác nhận bằng lát cắt `SHA-256` nguyên văn nguồn A.
3. **Nạp lô `#68+` chuẩn 10 trường:** ưu tiên `nhung-bit768-gia-tang-16g` (`16g`, `nomic-embed-text-v2-moe:latest`) sau mỗi đợt cập nhật wiki/điều khoản; tiếp tục xả `A3` công văn/PDF scan và `A4` `TB-TCHQ` (`#232`).
4. **Hộp thư & vệ sinh kho:** `0` PR kẹt, `autoResume: false`, `0%` rò rỉ dữ liệu khách hay chồng lấn `hs-code-api`.

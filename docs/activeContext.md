# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `17/12/2026` · **Nhánh gốc:** `main` (sạch `0` PR tồn) · **Sổ đăng ký:** `3.574` văn bản (`803` nguồn A / `23.236` điều khoản, `86/96` quy phạm nguồn A đã có `.dream.json`, `726` trang wiki nguồn A, `11.730` vector `bit768`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Trạng thái hàng đợi GPU `.131` (hiện hành)

- **Giữ nguyên tối 17/12 (cấm `huy`):** `#19` (`a1-ngu-mo-pha-2-con-10vb`, `72g` đêm), `#49` (`kiem-wiki-nguon-a-16g`, `16g`), `#50` (`a1-ngu-mo-pha-2-mo-rong-72g`, `72g`), `#51` (`kiem-wiki-nguon-a-72g`, `72g`) — cả 4 đang `CHO_CHAY`, chờ chạy xong để thu hoạch mở PR.
- **Chuẩn bắt buộc từ phiếu `#68+`:** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo` đời thường `0` tên card/mô hình/file, `--bo-thi-mat` nêu hậu quả nghiệp vụ thật, đủ `--vao` & `--ket-qua`, cổng tự chấm `--tong-hop`, thử ngắt `180s`, `429/503 Retry-After`, `repeat_penalty: 1.1` cho `qwen`, `num_predict >= 4096` cho Ollama).

## Việc đang mở & bước tiếp theo ngay khi có kết quả

1. **Thu hoạch `#19` & `#50`:** gom các `.dream.json` hợp lệ mới (`luatdo` + `PROV-O`), chạy `npm test` rồi mở PR hợp nhất vào `data/dream-de-xuat/` và triển khai trang `wiki/sources/*.md` cho nhánh ưu tiên (`#1124`).
2. **Thu hoạch đối chiếu đồng thuận `#49` ↔ `#51`:** chỉ sửa các trang wiki có sai lệch được xác nhận bằng lát cắt `SHA-256` nguyên văn nguồn A.
3. **Nạp lô `#68+` chuẩn 10 trường:** ưu tiên `nhung-bit768-gia-tang-16g` (`16g`, `nomic-embed-text-v2-moe:latest`) sau mỗi đợt cập nhật wiki/điều khoản; tiếp tục xả `A3` công văn/PDF scan và `A4` `TB-TCHQ` (`#232`).
4. **Hộp thư & vệ sinh kho:** `0` PR kẹt, `autoResume: false`, `0%` rò rỉ dữ liệu khách hay chồng lấn `hs-code-api`.

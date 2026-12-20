# Lộ trình phát triển 5 tầng nguồn lực — `oz-wiki-plhq`

> Chi tiết hiện trạng & đặc tả nền tảng: [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · Trạng thái phiên hiện tại: [activeContext.md](activeContext.md) · Mọi phiếu việc GPU `.131` (`#68+`) tạo và kiểm bắt buộc qua `tools/tao-phieu-gpu-viec.mjs` (đủ 10 trường chuẩn, `0` rò rỉ tên phần cứng/mô hình ở `--mo-ta-ceo`).

## Phân bổ công việc theo 5 tầng nguồn lực

| Tầng | Nguồn lực | Nhóm việc `oz-wiki-plhq` gán vào tầng | Cổng kiểm & ranh giới |
|---|---|---|---|
| **1. GPU Nhà `72g`** | `.131:11439` (`gemma4:31b`, `qwen4:35b-a3b`, gắn `--chi-dem` cho lô nặng) | **A1 Ngủ mơ Pha 2 (`#1124`)**: bổ sung đề xuất hồ sơ wiki (`PROV-O` + đối chiếu chữ ký/byte) và tiếp tục mở rộng sang nhóm VB/TB-TCHQ có nguồn A.<br>**Kiểm chéo wiki (`gemma4:31b`):** đối chiếu các trang `wiki/sources/*.md` và `wiki/concepts/*.md` khác họ với tầng `16g` (đã thu hoạch xong `#143`, `#185`, `#193`, `#198`). | `--vao`, `--ket-qua`, `--tong-hop`, ghim byte `SHA-256`, `PROV-O`, thử ngắt `180s` |
| **2. GPU Nhẹ `16g`** | `.131:11437` (`24/7`, `qwen3.5:9b` có `repeat_penalty: 1.1`, `gpu-5060/nomic-embed-text-v2-moe:latest`) | **Kiểm chéo wiki & sửa đổi điều:** rà trang thật + `6` ca bẫy tự chấm (`0` báo giả; đã thu hoạch `#141`, `#162`, `#163`, tiếp tục mở giờ `tb-noi-dung` & `kiem-wiki`).<br>**Mũi B `bit768`**: chạy `tools/nhung-bit768.mjs --gia-tang` trên `12.272` mục sau mỗi đợt nạp VB/wiki.<br>**A3/A4 OCR scan**: xử lý PDF scan quy phạm và `TB-TCHQ` qua Kit OTSL/HTML (`#1211`) hoặc dịch vụ `/v1/ocr-structured`. | `429/503 Retry-After`, `trung_lap = 0`, `bay = 6/6`, giữ nguyên `eval` an toàn (`0` hết HL) |
| **3. Cổng `9Router`** | Khóa riêng của `oz-wiki-plhq` (`oz-lon`, `oz-nhe`, `oz-free-zdr`, `MiniMax`) | Dự phòng mô hình soát chéo (`oz-nhe`) khi làn `16g` bận; giữ `>= 20%` `MiniMax` cho luồng khách hàng, **cấm** đẩy dữ liệu nội bộ ra mây free. | `0%` PII, không trùng họ mô hình viết ↔ soát |
| **4. Thợ `0-Ultra-Token` & CPU** | `OpenCode CLI` (`4` ZDR + `11` Zen Free `--public-open-data` cho PL công khai), `AI Studio Build`, CPU/Playwright nhà | **Viết & chuẩn hoá trang wiki PLHQ công khai**: xóa điểm mù văn bản nền tảng (`13/2020`, `46/2022`, `32/2026`), cập nhật hiệu lực mốc `31/12/2026`–`01/01/2027`, sửa sai lệch sau kiểm chéo.<br>**Tất định 0đ**: bóc cạnh sửa đổi điều (`A2`), lọc TB-TCHQ sẵn đĩa (`A4` `#232`), Radar IP VN (`#1125`), gói Release `dist/` (`C2`). | Chốt chặt bởi `npm test`, `eval:retrieval`, `eval:holdout`, `eval:hard-200`, `0%` trùng `hs-code-api` |
| **5. `Antigravity Ultra`** | Bánh Mì Kẹp `10%` thiết kế / `80%` thợ 0đ & GPU / `10%` kiểm toán | `10%` đầu: thiết kế lược đồ (`1.10.0+`), viết test `TDD` & khuôn phiếu GPU.<br>`80%` giữa: điều phối thợ GPU Nhà & 0-Token.<br>`10%` cuối: thu hoạch PR, kiểm toán độc lập `oz-pr-auditor`, đánh giá `eval` trước gộp `main`. | `Người viết ≠ Người chấm`, CI GitHub xanh trước gộp |

## Chuỗi việc ưu tiên sắp tới

1. **Cập nhật sau thu hoạch (`20/12`):** vận hành trạm Hải quan (`PR #1232`), nạp nguồn A `05/2019/TT-BKHCN`, mở rộng `tb-noi-dung` lên `991` tệp (`#232`) và xếp lô mở giờ `16g` (`6/6` bẫy) kiểm định sau bổ sung.
2. **Rà soát hiệu lực cuối năm (`<= 60` ngày):** kiểm tra thực địa nguồn A để chuyển `tinh_trang` nhóm văn bản hết hiệu lực ngày `31/12/2026` (`08/2023/TT-BCT`, `11/2018/TT-BTTTT`, `12/2018/TT-BCT`...) và theo dõi công bố chính thức cho `05/2019`, `117/QĐ-CHQ`, `2123/QĐ-CHQ`.
3. **Đẩy mạnh A3–A4 & C1 (Tầng 2 + Tầng 4):** tiếp tục xả nguồn A/OCR scan, đóng gói tiền lệ `TB-TCHQ`/`TB-CHQ` (`#232`) từ `data/customs/` và chuẩn bị phương án tách nhị phân `raw/` (chỉ thực hiện khi có phê duyệt riêng trước khi chạm lịch sử Git).

# Lộ trình phát triển 5 tầng nguồn lực — `oz-wiki-plhq`

> Chi tiết hiện trạng & đặc tả nền tảng: [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · Trạng thái phiên hiện tại: [activeContext.md](activeContext.md) · Mọi phiếu việc GPU `.131` (`#68+`) tạo và kiểm bắt buộc qua `tools/tao-phieu-gpu-viec.mjs` (đủ 10 trường chuẩn, `0` rò rỉ tên phần cứng/mô hình ở `--mo-ta-ceo`).

## Phân bổ công việc theo 5 tầng nguồn lực

| Tầng | Nguồn lực | Nhóm việc `oz-wiki-plhq` gán vào tầng | Cổng kiểm & ranh giới |
|---|---|---|---|
| **1. GPU Nhà `72g`** | `.131:11439` (`gemma4:31b`, `qwen4:35b-a3b`, gắn `--chi-dem` cho lô nặng) | **A1 Ngủ mơ Pha 2 (`#1124`)**: vét `10` VB quy phạm còn lại, mở rộng `19` VB `--mo-rong-wiki`, tiến tới nhóm TB-TCHQ có nguồn A.<br>**Kiểm chéo wiki vòng 2**: đối chiếu `726` trang (`663` sources + `63` concepts) khác họ với tầng `16g`. | `--vao`, `--ket-qua`, `--tong-hop`, ghim byte `SHA-256`, `PROV-O`, thử ngắt `180s` |
| **2. GPU Nhẹ `16g`** | `.131:11437` (`24/7`, `qwen3.5:9b` có `repeat_penalty: 1.1`, `nomic-embed-text-v2-moe:latest`) | **Kiểm chéo wiki vòng 1**: rà `726` trang thật + `6` ca bẫy tự chấm (`0/726` báo giả).<br>**Mũi B `bit768`**: chạy `tools/nhung-bit768.mjs --gia-tang` trên `11.730+` mục sau mỗi đợt nạp VB.<br>**A3/A4 OCR scan**: xử lý `59` PDF scan quy phạm (như `6266/QĐ-BCA`) khi dịch vụ `/v1/ocr-structured` mở cổng. | `429/503 Retry-After`, `trung_lap = 0`, `bay = 6/6`, giữ nguyên `eval` an toàn (`0` hết HL) |
| **3. Cổng `9Router`** | Khóa riêng của `oz-wiki-plhq` (`oz-lon`, `oz-nhe`, `oz-free-zdr`, `MiniMax`) | Dự phòng mô hình soát chéo (`oz-nhe`) khi làn `16g` bận; giữ `>= 20%` `MiniMax` cho luồng khách hàng, **cấm** đẩy dữ liệu nội bộ ra mây free. | `0%` PII, không trùng họ mô hình viết ↔ soát |
| **4. Thợ `0-Ultra-Token` & CPU** | `OpenCode CLI` (`4` ZDR + `11` Zen Free `--public-open-data` cho PL công khai), `AI Studio Build`, CPU/Playwright nhà | **Viết & chuẩn hoá trang wiki PLHQ công khai**: tóm tắt nguồn A còn thiếu (`kiem-tra-chuyen-nganh/bct`, `kiem-dich`, `bnnmt`, `byt` ở `#1124`), sửa sai lệch sau kiểm chéo 2 vòng.<br>**Tất định 0đ**: bóc cạnh sửa đổi điều (`A2`), lọc TB-TCHQ sẵn đĩa (`A4` `#232`), Radar IP VN (`#1125`), gói Release `dist/` (`C2`). | Chốt chặt bởi `npm test`, `eval:retrieval`, `eval:holdout`, `eval:hard-200`, `0%` trùng `hs-code-api` |
| **5. `Antigravity Ultra`** | Bánh Mì Kẹp `10%` thiết kế / `80%` thợ 0đ & GPU / `10%` kiểm toán | `10%` đầu: thiết kế lược đồ (`1.10.0+`), viết test `TDD` & khuôn phiếu GPU.<br>`80%` giữa: điều phối thợ GPU Nhà & 0-Token.<br>`10%` cuối: thu hoạch PR, kiểm toán độc lập `oz-pr-auditor`, đánh giá `eval` trước gộp `main`. | `Người viết ≠ Người chấm`, CI GitHub xanh trước gộp |

## Chuỗi việc ưu tiên sắp tới

1. **Đêm 17→18/12 (Tầng 1 & 2 — giữ nguyên hàng đợi `#19, #49–#51`):** chạy xong thu hoạch `.dream.json` (`#19`, `#50`) và đối chiếu kết quả kiểm chéo 2 vòng `726` trang wiki (`#49` ↔ `#51`) để mở PR sửa sai lệch có bằng chứng byte.
2. **Đợt kế tiếp `#68+` (dùng chuẩn `tools/tao-phieu-gpu-viec.mjs`):** nhúng gia tăng `bit768` bản v2 (`16g`) sau khi nạp đề xuất Dream/sửa wiki, kèm vòng 2 chuẩn 10 trường cho các lô còn dở.
3. **Đẩy mạnh A3–A4 & C1 (Tầng 2 + Tầng 4):** mở khóa OCR scan khi `/v1/ocr-structured` hoạt động, tiếp tục đóng gói tiền lệ `TB-TCHQ` (`#232`) từ nguồn bậc A (`data/customs/`), chuẩn bị phương án tách nhị phân `raw/` (`3,1 GB`, chờ duyệt riêng trước khi chạm lịch sử Git).

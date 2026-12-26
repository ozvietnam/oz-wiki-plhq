# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `26/12/2026` · **Nhánh gốc:** `main` · **Sổ đăng ký:** `3.683` văn bản (`869` `.dieu.jsonl`, `959` trang wiki nội dung, `113` `.dream.json`, `252` `sua-doi-dieu`, `13.944` mục `bit(768)`, `0` `THIEU_VAN_BAN`, `0` `DANH_MUC_CHUA_TRICH`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Nạp ma túy/tiền chất & mở khóa `hs-code-api#3412` (PR `#1388`, bản phát hành `dist-2026-12-26.5`):** Nạp đủ bậc A `120/2025/QH15` (`Luật phòng, chống ma túy`), `163/2026/NĐ-CP` và danh mục `28/2026/NĐ-CP` (`120` dòng CSV); bổ sung `105/2021/NĐ-CP`, `116/2021/NĐ-CP` (`HET_HIEU_LUC`) cùng `data/sua-doi-dieu/120-2025-qh15.json` (`21` tác động Điều 54 -> `15/2012/QH13`).
- **Quét sạch parser điều khoản (`#1327` — PR `#1386` & `#1393`):** Sửa `coDongNgoacTrongTamQuet` (`quoteDepth === 0`), ký tự OCR `¡`, `PHỤ LỤC SỐ` và giữ preamble `khoan: 1`; làm giàu `158` `.dieu.jsonl` (`39/2018` mới + `157` nâng cấp), giữ nguyên `5` tệp neo cấp Điều của MCP pack v2 và nới dung sai chia phần cân bằng trong `test-soat-nghi-dinh-va-tac-dong-gpu.mjs`.
- **Chiến dịch `#1375`, `#1331` & `[miss]` (`26/12`):** Nạp nguồn A `14` văn bản (`15/2020/TT-BTTTT` kèm CSV `danh-muc/15-2020-tt-btttt.csv`, `04/2025/NĐ-CP`, `16/2026/TT-BNG`, `194/2026/TT-BCA`, `208/2026/VBHN-LQ-VPQH`, `213/2026/VBHN-LQ-VPQH`, `444/2026/NĐ-CP`, `45/2026/TT-BXD`, `85/2025/TT-BNNMT`, `91/2015/QH13`, `105/2021/NĐ-CP`, `116/2021/NĐ-CP`, `QCVN 101:2020/BTTTT`, `QCVN 16:2023/BXD`), đưa mục ngoài phạm vi/nhắc sai vào `data/radar-bo-qua.json`; vá trụ `túi_tiền` `#1226` trong `norm-graph-sqlite-adapter.mjs`, hỗ trợ `VBHN-LQ` trong `test-quan-he-chieu-di.mjs`, và chặn rò `Điều X` giữa các điểm liệt kê đa văn bản (`163/2026` Điều 150.3) trong `trich-anh-xa-sua-doi.mjs`; nhúng gia tăng `bit(768)` -> `13.944` mục (`6.286` điều khoản + `7.658` wiki chunk).
- **Thu hoạch nền 21–23/12:** Đã gộp `9` PR (`#1246`, `#1248..#1252`, `#1289`, `#1290`, `#1292..#1294`), `15` `[miss]` (`#1274..#1288`, `#1291`), `#1320` (`76/2026`, `89/2026`, `141/2026`), `45/2020/NĐ-CP`, `57/2024/QH15`, thu hoạch xong `#435/#436/#438/#463/#464` & `8/8` `#416..#423`; chuẩn hóa phiếu GPU qua `node tools/tao-phieu-gpu-viec.mjs` (`#68+`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `18` văn bản sắp hết hiệu lực (`<= 60` ngày), xử lý `Wiki nhắc 65/2026/TT-BCT (08-2023-tt-bct.md)`, `THIEU_VBHN (8)`, `THIEU_PDF_A` (`117/QĐ-CHQ`, `2123/QĐ-CHQ`) và theo dõi `#1391` (`449/2026`), `#1267`.
2. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

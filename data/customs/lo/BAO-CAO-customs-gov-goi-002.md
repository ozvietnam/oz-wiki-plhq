# Báo cáo đóng gói lô TB-TCHQ / TB-CHQ đợt 2 từ PDF gốc customs.gov.vn → hs-code-api (#3314)

- Đầu vào: `19` thông báo xác định trước mã số tải thành công từ `files.customs.gov.vn` (trong `48` thiếu PDF + `1` PDF hỏng `15746/TB-CHQ/2026`; `23` không có URL PDF trong sổ, `2` đính chính `149`/`233`, `3` công văn `TCHQ-TXNK` `2714`/`3825`/`4079`, `1` URL trỏ sai `6735-tb-tchq-2020` → `Vanban_6734.PDF`, `1` PDF toàn byte 0x00 `15746/TB-CHQ/2026`)
- Nội dung trích: `data/customs/processed/tb-noi-dung/<slug>.json` (`cach_lay_chu: doc_anh_pdf_bang_mo_hinh`, `canh_bao_ocr: true`)
- Danh mục đối chiếu: biểu thuế `2026.04.05` của hs-code-api
- Ra: `data/customs/lo/customs-gov-2026-12-30-goi-002.json` — **16 bản ghi vào lô**
- Cần xử tay: **3**

## Giữ lại theo lý do

| Số | Lý do |
|---:|---|
| 3 | đã có trong kho tiền lệ (trùng số + năm; hoặc trùng số + mã với bản ghi kho không ghi năm) |

## Vào lô

- 2653/TB-TCHQ/2023 → 85183010 — Thiết bị đeo đầu thông minh hỗ trợ giấc ngủ (mã hiệu Frenz; vỏ silicon và TPE, t… (chuỗi kết luận giống Danh mục 0.995)
- 122/TB-CHQ/2025 → 21069059 — Zymologist® Phyto fermented powder (Rich fiber), chiết xuất của 101 loại trái câ… (chuỗi kết luận giống Danh mục 1)
- 355/TB-CHQ/2025 → 27079990 — Dầu hóa dẻo cao su RPO140 (khối lượng cấu tử thơm lớn hơn không thơm: Aromatic h… (chuỗi kết luận giống Danh mục 1)
- 1175/TB-CHQ/2025 → 21069072 — Thực phẩm bảo vệ sức khỏe Dr. Caci (thành phần cho 2 viên nang cứng: Canxi bisgl… (chuỗi kết luận giống Danh mục 1)
- 2666/TB-CHQ/2025 → 39021040 — Hạt nhựa Polypropylene Homopolymer tái sinh P108XX, dạng nguyên sinh, dạng hạt đ… (chuỗi kết luận giống Danh mục 1)
- 2684/TB-CHQ/2025 → 39023090 — Hạt nhựa tái sinh polypropylene màu tự nhiên P103XX (Polypropylene Copolymer), d… (chuỗi kết luận giống Danh mục 1)
- 3265/TB-CHQ/2025 → 73121099 — Dây bằng thép không gỉ phủ nylon CS1 Lace (NC722), dạng cuộn (mã hiệu B1180-15; … (chuỗi kết luận giống Danh mục 1)
- 4449/TB-CHQ/2025 → 27101989 — Plastic Cracking Oil, trên 70% hydrocacbon có nguồn gốc từ nhựa đã qua sử dụng đ… (chuỗi kết luận giống Danh mục 1)
- 20553/TB-CHQ/2025 → 33021030 — VANILLA FLAVOR RR-389-718-7, hương vani (thành phần theo trọng lượng: Corn Malto… (chuỗi kết luận giống Danh mục 1)
- 20966/TB-CHQ/2025 → 19021100 — Mỳ Ý ăn liền Wow pasta hương vị xốt kem phô mai (Wow Pasta Instant Spaghetti Car… (chuỗi kết luận giống Danh mục 1)
- 24068/TB-CHQ/2025 → 30049099 — Thuốc POSOD (Posod Eye Drops), dung dịch nhỏ mắt điều trị bệnh lý đục thủy tinh … (chuỗi kết luận giống Danh mục 1)
- 24069/TB-CHQ/2025 → 30049099 — Thuốc EYECOOL EYE DROPS, dung dịch nhỏ mắt chống mỏi, xung huyết mắt, lọ 15ml (m… (chuỗi kết luận giống Danh mục 1)
- 26287/TB-CHQ/2025 → 22029950 — Thực phẩm bảo vệ sức khỏe Alvityl Appétit dạng siro, lọ thủy tinh 100ml ± 7.5%, … (chuỗi kết luận giống Danh mục 1)
- 32816/TB-CHQ/2025 → 39014000 — Hạt nhựa nguyên sinh TAFMER DF605 (mã hiệu DF605; thành phần ethylene α-olefin c… (chuỗi kết luận giống Danh mục 1)
- 32817/TB-CHQ/2025 → 39014000 — Hạt nhựa nguyên sinh TAFMER DF810 (mã hiệu DF810; thành phần ethylene α-olefin c… (chuỗi kết luận giống Danh mục 1)
- 1633/TB-CHQ/2026 → 27101299 — Xăng nhiệt phân thô (loại 1), phân đoạn thơm đã tách butan, phân đoạn hydrocarbo… (chuỗi kết luận giống Danh mục 1)

## Cần xử tay


### đã có trong kho tiền lệ (trùng số + năm; hoặc trùng số + mã với bản ghi kho không ghi năm) (3)

- 1413/TB-CHQ/2025 — kho đã có 1413/TB-CHQ → 35051010 (bản ghi kho không ghi năm)
- 2382/TB-CHQ/2025 — kho đã có 2382/TB-CHQ → 21039019 (bản ghi kho không ghi năm)
- 30872/TB-CHQ/2025 — kho đã có 30872/TB-CHQ → 30051010 (bản ghi kho không ghi năm)

## Các mục còn lại trong nhóm 49 PDF (`#3314`) không vào lô đợt 2

- `2` thông báo đính chính (đã lưu PDF gốc + cập nhật sổ, không có mã HS 8 số mới): `149/TB-TCHQ/2023`, `233/TB-TCHQ/2024`.
- `3` công văn hướng dẫn `TCHQ-TXNK` (đã lưu PDF gốc + cập nhật sổ, không phải TB-TCHQ và không có mã HS 8 số): `2714/TCHQ-TXNK` (2023), `3825/TCHQ-TXNK` (2024), `4079/TCHQ-TXNK` (2024).
- `1` URL trỏ sai trong sổ (chưa lưu PDF, đã ghi cảnh báo trong `registry/van-ban/6735-tb-tchq-2020.yaml`): `6735/TB-TCHQ/2020` (`Vanban_6734.PDF` thực tế chỉ chứa `6734/TB-TCHQ` ngày 19/10/2020 — `Silic mono oxit SiO`, `2811.29.90`).
- `1` PDF phía máy chủ vẫn toàn byte `0x00`: `15746/TB-CHQ/2026` (`1.VB_15746.pdf`).
- `23` thông báo chưa có `url_pdf` trong sổ đăng ký (cần tìm nguồn khác): `8195`, `21409`, `21902`, `36635`, `43204`, `44918`, `94719` (2018); `23937` (2019); `1754`, `1953` (2020); `4128`, `4539`, `12014`, `12015`, `22016`, `99899` (2023); `1894`, `15971`, `16011` (2024); `1288`, `2840`, `2841`, `2843` (2026).

## Bước tiếp

1. Chép tệp lô vào `data/community/tb-tchq/` của hs-code-api → `node scripts/validate-community.mjs` (0 lỗi).
2. `node scripts/merge-community.mjs` → `node scripts/sync-doc-counts.mjs` → `node scripts/test-merge-community.mjs`.

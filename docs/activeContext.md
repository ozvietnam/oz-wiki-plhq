# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `21/12/2026` · **Nhánh gốc:** `main` (`#1245` đã gộp; lô liên kết chéo & thu hoạch `#287`) · **Sổ đăng ký:** `3.623` văn bản (`820` tệp điều khoản đầy đủ, `920` trang wiki = `841` `sources` + `69` `concepts` + `10` `summary`, `12.396` mục `bit768`, `113` `.dream.json`, `200` `sua-doi-dieu`, `991` tệp `tb-noi-dung`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch `#368` (`soat-nghia-vu-dn-p1`, `1.571/1.577 = 99,6%`, `6/6` bẫy, `0` PII, `0` cạnh sửa đổi sót):** vá `4` nhóm dương tính giả trong `norm-graph-sqlite-adapter.mjs` — tách `tạm dừng làm thủ tục hải quan` (SHTT `TT_06`) khỏi cưỡng chế thuế `DD_04` (`112 → 49`), loại điều khai báo chung (`107/2016 Đ.1`), lọc câu phủ định PVTM (`16/2023 Đ.8`) & cắt tiêu đề Mục kế dính đuôi (`108/2025 Đ.23`); lệch đối chiếu `14 → 11`.
- **Lô thông điểm mù liên kết chéo & thu hoạch `#287` (ngoài `#1241..#1244` của `hitachi-agy`):**
  - Bổ sung `29` văn bản chéo chưa trùng `#1243` (`WIKI_NHAC_CHUA_DANG_KY` giảm `38 → 19`, `WIKI_DAN_VB_HET_HIEU_LUC: 0`), nạp `3` PDF nguồn A lớp chữ sạch (`16/2025`, `18/2023`, `84/2025`), nối `quan_he` chiều đi trên `17` tệp & thêm `5` ánh xạ `data/sua-doi-dieu/*.json`.
  - Thu hoạch `5` `.dream.json` từ `#287` (`113` tệp cách ly), xuất `8` trang wiki Dream mới + `wiki/sources/63-2026-tt-bnnmt.md` (`9` trang mới, `lint: 0`), vá neo bãi bỏ CWC (`33/2024/NĐ-CP Đ.18 → 26/2026/NĐ-CP Đ.18`) và `3` điểm tinh chỉnh kiểm toán `#1245`.
- **Vá `#1239` (`#1245`):** bổ sung `BNNMT-KIEM-TRA-ATTP-NHAP-KHAU`, `cong_dung` miễn Đ.4.2/Đ.13.7 NĐ `15/2018` và nâng cấp toàn văn Công báo Chính phủ `375+376` (`54` bản ghi sạch).
- **Thu hoạch `#351/#352/#353` & rổ soát `16g` (`#369..#376`):** `#369` đang chạy, `#370..#376` chờ nối tiếp (`nghia-vu-dn` p2/p3, `thu-tuc-dn`, `sua-doi-mo-rong`, recall `bit768`).
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo`, `--bo-thi-mat`, vượt `6/6` bẫy tự chấm).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `16` văn bản sắp hết hiệu lực (`<= 60` ngày), phối hợp `#1241..#1244` (`hitachi-agy`) và theo dõi `#1231` (`tram-hai-quan` cảnh báo `2/3` từ GitHub runner).
2. **Việc nền GPU `.131`:** thu hoạch nối tiếp `#369..#376` khi hoàn tất; phần `3/8` trượt cổng kép ở `#287` chờ đánh giá nguồn trước khi chạy lại.
3. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

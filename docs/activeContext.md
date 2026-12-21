# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `21/12/2026` · **Nhánh gốc:** `main` (vừa vá `#1239`: Pepton `3504.00.00` ATTP Đ.4.2/13.7, `cong_dung`, nguyên văn Công báo NĐ `15/2018`) · **Sổ đăng ký:** `3.594` văn bản (`817` tệp điều khoản đầy đủ, `901` trang wiki = `832` `sources` + `69` `concepts`, `991` tệp `tb-noi-dung`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Vá `#1239` (Pepton `3504.00.00` dùng nội bộ & NĐ `15/2018/NĐ-CP` nguồn Công báo):**
  - Thêm thủ tục `BNNMT-KIEM-TRA-ATTP-NHAP-KHAU`, mở rộng Chương `35` (và đầy đủ chương thực tế) cho `BYT-KIEM-TRA-ATTP-NHAP-KHAU` & `BNNMT-KIEM-DICH-DONG-VAT-TREN-CAN-NK`, gắn đủ `Điều 4` (`d:4`, miễn tự công bố sản xuất nội bộ / gia công XK) & `Điều 13` (`d:13`, miễn kiểm tra ATTP) cho `BYT`, `BNNMT`, `BCT`.
  - Hỗ trợ `cong_dung` trên `traChinhSachTheoMaHs`, `lapHoSoTuanThu` & MCP (`plhq_chinh_sach_theo_hs`, `plhq_lap_ho_so_tuan_thu`), luôn kèm Điều 4 & Điều 13 cho hàng ATTP và đánh dấu nổi trường hợp miễn khi `cong_dung` nêu sản xuất nội bộ / gia công XK / không bán.
  - Nâng cấp `15/2018/NĐ-CP` sang PDF lớp chữ Công báo Chính phủ số `375+376` (`54` bản ghi điều/khoản sạch 100%, xóa text OCR cũ), cập nhật `tomTatNhap` Điều 13 nêu rõ khoản 7, nhúng tăng `bit768` (`12.282` mục, `0` lệch SHA-256).
  - Từ `#351` (`nhung-bit768-gia-tang-16g-1221`, `12.274` mục, `0` lỗi): thu hoạch `data/embed-bit768/plhq-bit768.{bin,meta.json}` đã nhúng bổ sung `3` đoạn mới cho `910/2026/SPS-BNNMT`.
  - Từ `#352` (`soat-tb-tchq-noi-dung-16g-1221`, `994/994`, `6/6` bẫy, `987/988 = 99,9%`): xác nhận `5197-tb-tchq-2024` đạt `0` PII (mục còn lại duy nhất `3111-tb-tchq-2022` là tên hàng hóa thương mại trực tiếp `Rượu The Choya Black`, `coDauHieuCaNhan = null`).
  - Từ `#353` (`kiem-wiki-nguon-a-16g-1221`, `793/793`, `6/6` bẫy, `771` KHOP): xác nhận `910-2026-sps-bnnmt.md` khớp Nguồn A; rà `3` cảnh báo còn lại (`11-2026-tt-bxd`, `21-2017-tt-bct`, `23-2021-tt-bct`) đều đã ghi đủ mốc hiệu lực/báo cáo.
  - **Mở rộng soát `16g` (`>= 10h` việc thật):** bổ sung chế độ `nghia-vu-dn` (`4.683` điều khoản nghĩa vụ DN chưa quét ở `#328`), `thu-tuc-dn` (`1.715` điều khoản giấy phép/C/O/miễn thuế), `sua-doi-mo-rong` (`2.197` điều khoản sửa đổi liên văn bản) kèm `--phan i/n` giữ đủ `6/6` bẫy và `--kem-recall` gọi `kiemTraRecallBit768` đo Hamming top-10/20/50 trực tiếp trên GPU.
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo`, `--bo-thi-mat`, đủ `--vao`, `--ket-qua`, `--tong-hop`, vượt `6/6` bẫy tự chấm trước khi mở lô `16g`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `13` văn bản sắp hết hiệu lực (`<= 60` ngày, nhiều mốc `31/12/2026`), chờ công bố chính thức từ BKHCN cho `05/2019/TT-BKHCN` và nguồn PDF bậc A cho `117/QĐ-CHQ` (`CH-08`) / `2123/QĐ-CHQ` (`CH-21`).
2. **Việc nền GPU `.131`:** chạy nối tiếp rổ mở giờ `16g` mới (`nghia-vu-dn` 3 phần, `thu-tuc-dn`, `sua-doi-mo-rong` 2 phần, đối chứng recall 3 mô hình `bit768`) và rổ đêm `72g` (`#287/#288/#289`); thu hoạch ngay khi đạt ngưỡng tự chấm.
3. **Vệ sinh kho:** `0` nhánh/worktree tồn đọng, `0` PR kẹt, `autoResume: false`, `0%` rò rỉ dữ liệu khách hay chồng lấn `hs-code-api`.

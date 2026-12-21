# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `21/12/2026` · **Nhánh gốc:** `main` (thu hoạch `#316/#327/#328`) · **Sổ đăng ký:** `3.594` văn bản (`817` tệp điều khoản đầy đủ, `901` trang wiki = `832` `sources` + `69` `concepts`, `991` tệp `tb-noi-dung`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Thu hoạch sáng `21/12` (`#316/#327/#328`, nền `main@840cfc29`):**
  - Từ `#327` (`kiem-wiki-nguon-a`, `793/793`, `6/6` bẫy, **`772` KHOP** tăng từ `768`): nâng cấp [`wiki/sources/910-2026-sps-bnnmt.md`](../wiki/sources/910-2026-sps-bnnmt.md) từ trạng thái cũ `NGUON_THU_CAP` sang `NGUON_A` khớp PDF gốc 13 trang & đủ 13 Điều Thông báo `150/2026` GACC; rà 3 ca cờ giả còn lại (`235-qd-bct-2023`, `giay-phep-xuat-nhap-khau-mat-ma`, `hoa-chat-tien-chat-cas-xnk`) đều khớp quy phạm.
  - Từ `#316` (`soat-tb-tchq-noi-dung`, `994/994`, `6/6` bẫy, `tyLeDat=99,9%`): ẩn danh dứt điểm tên công ty/thương hiệu cuối cùng trên `5197-tb-tchq-2024.json` (`0/988` PII còn lại).
  - Từ `#328` (`soat-sua-doi-va-tac-dong`, `2.586/2.586`, `6/6` bẫy, `2.577/2.580 = 99,9%`): kiểm máy `thu-hoach-soat-16g.mjs` (`2.575` dòng hợp lệ: `111` sửa đổi, `2.464` tác động) xác nhận `0` cạnh `quan_he` bị thiếu trên `35` liên kết liên văn bản và `0` lỗi bỏ sót thực chất trên `43` cảnh báo `norm-graph` (`laDieuThamQuyen` / ngưỡng định tội `100/2015/QH13`).
- **Thu hoạch `20/12` (`#308/#309` & `#254/#255/#256`):** vá cắt cụt điều khoản `211/2025/NĐ-CP`, `41/2026/TT-BXD`, `19/2026/VBHN-TT-BYT`, `115/2026/VBHN-TT-BNNMT`, `54/2014/QH13` & `54/VBHN`, ẩn danh `tb-noi-dung`, cập nhật `plhq-bit768` (`12.272` mục).
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo`, `--bo-thi-mat`, đủ `--vao`, `--ket-qua`, `--tong-hop`, vượt `6/6` bẫy tự chấm trước khi mở lô `16g`).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `13` văn bản sắp hết hiệu lực (`<= 60` ngày, nhiều mốc `31/12/2026`), chờ công bố chính thức từ BKHCN cho `05/2019/TT-BKHCN` và nguồn PDF bậc A cho `117/QĐ-CHQ` (`CH-08`) / `2123/QĐ-CHQ` (`CH-21`).
2. **Việc nền GPU `.131`:** nạp tiếp lô mở giờ `16g` sạch `6/6` bẫy (`soat-tb-tchq-noi-dung` & `kiem-wiki-nguon-a` trên nền mới vừa thu hoạch, kèm nhúng `bit768` gia tăng khi `dist` đổi), giữ rổ đêm `72g` (`#287/#288/#289`) & tiếp tục xả `A3`/`A4`.
3. **Vệ sinh kho:** `0` nhánh/worktree tồn đọng, `0` PR kẹt, `autoResume: false`, `0%` rò rỉ dữ liệu khách hay chồng lấn `hs-code-api`.

# Ngữ cảnh hoạt động hiện tại — `oz-wiki-plhq`

- **Cập nhật:** `22/12/2026` · **Nhánh gốc:** `main` (`#1266` đã gộp) · **Sổ đăng ký:** `3.628` văn bản (`839` tệp điều khoản đầy đủ, `930` trang wiki = `848` `sources` + `69` `concepts` + `10` `summary` + `3` trang khung/chỉ mục, `12.545` mục `bit768`, `113` `.dream.json`, `207` `sua-doi-dieu`, `0` `THIEU_VAN_BAN`).
- **Tài liệu chuẩn song hành:** [LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md) · [roadmap.md](roadmap.md) (5 tầng nguồn lực) · [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md).

## Kết quả mới nhất đã thu hoạch

- **Nạp `90/VBHN-VPQH` (Luật Xử lý VPHC, `30/03/2026`) & gỡ kẹt `#1231 tu-tai-toan-van`:** nạp toàn văn PDF nguồn A (`94` trang, `223` điều vào `.dieu.jsonl`), nối `quan_he.hop_nhat` cho `15/2012/QH13` + `5` luật sửa đổi (`THIEU_VBHN` `6 → 5`), lập `wiki/sources/90-vbhn-vpqh.md` liên kết hai chiều `15-2012-qh13`; đồng thời loại `phapluat.gov.vn` (chung tường lửa `403 bot` với `vbpl.vn`) khỏi hàng đợi `tu-tai-toan-van` (`ung_vien_tai_toan_van = 0`).
- **Thu hoạch `#398..#402` (`100%` XONG, `6/6` bẫy, `0` PII/OCR/HS):** `#398/#399` (`dieu-kien-xnk` p1/p2 `1.087` & `1.094/1.095`), `#400..#402` (`concepts` `69/69`, `sources` p1 `375/375` & p2 `376/376`). Đã đối chiếu nguồn A & bác bỏ toàn bộ `16` cảnh báo giả trên wiki cùng `7` dòng lệch/phi-XNK của `norm-graph`; mở thêm `--che-do dieu-khoan-con-lai` (`8` phần = `10,0h` mở giờ `16g`) quét nốt `10.128` điều khoản còn hiệu lực chưa kiểm.
- **Thu hoạch `#289` (`soat-wiki-nguon-a`, `6/6` bẫy, `787` trang thật) & `#370..#373` (`nghia-vu-dn` p3 `1.595/1.609`, `thu-tuc-dn` `1.750/1.763`, `sua-doi-mo-rong` `1.143`/`1.151`, `0` lỗi `norm-graph` ở `#372/#373`):** đối chiếu chéo `289` + `16g-1221` + ảnh PDF nguồn A, bác bỏ các cảnh báo giả (`15-2021`, `115-2026`, `124-2020`, `28-2017`, `106-2026`, `143-2025`, `93-2025`, `21-2017`, `54-2014`, `62-2024`, `31-2026`, `49-2025`...) và vá chuẩn nguồn A trên `27` trang wiki (`26` `sources` + `hoa-chat-tien-chat-cas-xnk`: `01-2018`, `01-2024`, `02/03-2026` đồng bộ OCR/JSONL/dream, `09-2013`, `10-2020`, `15-2018`, `154-2018`, `22-2018`, `25-2016`, `33-2014`, `367-qd`, `89-2018`, `111-2021`, `126-2026-tt-bqp`, `320-2025`, `73/74/82/108/121/142-2026`, `23-2021`, `167-2025`/`85-2026` `k.5 Đ.29`, `126-2021`) + các YAML lệch ngày/ghi chú + PR `#1262` lọc dương tính giả `norm-graph` & mở rộng phiếu `16g`.
- **Thu hoạch `#369` (`soat-nghia-vu-dn-p2`, `1.570/1.577 = 99,6%`, `6/6` bẫy, `0` PII, `0` nhiễu OCR, `0` cạnh sửa đổi sót):** `10` dòng lệch chỉ là con số `%`/ngày/`10` lần dịch vụ không phải tiền phạt VND nên `norm-graph` đã giữ sạch chính xác.
- **Vá trạm Hải quan (`#1254`) & phục hồi `#1231`:** chặn script bên thứ 3 treo (`cdn.polyfill.io`), chuẩn hoá `3558./QĐ-BTC -> 3558/QĐ-BTC`, lọc nhiễu PII/dự toán cá biệt khỏi trạm Hải quan (`32 -> 13` mục sạch) không làm rớt VBQPPL, và kéo `#1231` `tram-hai-quan` về `OK (102/102, 0 cảnh báo)`.
- **Hoàn thiện `wiki/sources/125-2026-vbhn-tt-bnnmt.md` (`QCVN 03-01:2022/BNNPTNT` keo dán gỗ HS `3506`):** khép `113/113` tệp `dream-de-xuat` phi `TB` đều đã có trang `wiki/sources/`.
- **Thu hoạch `#368` (`#1253`, `1.571/1.577 = 99,6%`, `6/6` bẫy, `0` PII):** vá `4` nhóm dương tính giả trong `norm-graph-sqlite-adapter.mjs` (`DD_04` `112 → 49`, điều khai báo chung `107/2016 Đ.1`, phủ định PVTM `16/2023 Đ.8`, tách tiêu đề Mục đuôi `108/2025 Đ.23`).
- **Lô thông điểm mù & `#287` (`#1247`, ngoài `#1241..#1244` của `hitachi-agy`):** bổ sung `29` văn bản chéo (`WIKI_NHAC_CHUA_DANG_KY` `38 → 19`), `3` PDF nguồn A, `9` trang wiki mới & vá CWC (`#1245` `#1239` Pepton `3504`).
- **Chuẩn phiếu GPU (`#68+`):** mọi phiếu mới phải qua `node tools/tao-phieu-gpu-viec.mjs` (`--mo-ta-ceo`, `--bo-thi-mat`, vượt `6/6` bẫy tự chấm).

## Việc đang mở & hướng nối tiếp

1. **Rà soát & vá điểm mù còn lại:** theo dõi `16` văn bản sắp hết hiệu lực (`<= 60` ngày), nạp các văn bản Hải quan mới sạch (`3558/QĐ-BTC`, `25657/TB-CHQ`...) sau khi `#1241..#1244` (`hitachi-agy`) hạ cánh.
2. **Việc nền GPU `.131`:** đã thu hoạch `#289`, `#370..#373`, `#398..#402`; đã nạp & duyệt `0 trượt 0 cảnh` `8` lô `soat-con-lai-nguon-a-p1..p8-16g` (`#416..#423`, `10,0h`) phủ nốt `10.128` điều khoản còn hiệu lực chưa quét.
3. **Đèn Đỏ chờ anh Thắng:** `#1164` (`C1` viết lại lịch sử git) và `#9` (thiết kế lại cây XNK `can-nguoi-nghe`).

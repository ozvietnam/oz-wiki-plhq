# Nghiệm thu Quý 1/2027 — "Vá giác quan" (`V0–V14`) & Nâng cấp nền tuyến Trung Quốc – Việt Nam

> **Ngày nghiệm thu:** `2026-12-13` · **Mốc gốc so sánh:** [`2026-12-11-quy-1-2027-va-giac-quan-design.md`](../specs/2026-12-11-quy-1-2027-va-giac-quan-design.md) & [`2026-12-11-quy-1-2027-va-giac-quan.md`](2026-12-11-quy-1-2027-va-giac-quan.md).
> **Trạng thái tổng:** Hoàn thành chuỗi công việc kỹ thuật `V0–V14` của Quý 1/2027, chuyển giao minh bạch các đầu việc vận hành liên tục theo lịch sang Quý 2/2027 (`Đ2`, `Đ4` theo dõi trung vị thực tế).

---

## 1. Đối chiếu 7 đích cuối quý (`Đ1–Đ7`)

| Mã | Đích thiết kế (31/03/2027) | Trạng thái (`2026-12-13`) | Bằng chứng thực đo trong kho & GitHub |
|---|---|---|---|
| **Đ1** | Không còn xanh giả (`OK / CANH_BAO / LOI` đồng nhất qua `suc-khoe.mjs`) | **ĐẠT** | Hợp đồng sức khỏe vận hành cài đủ tại `.github/workflows/{radar-va-hieu-luc,tu-tai-toan-van,ngu-mo,bao-cao-tuan,tram-hai-quan-tuan}.yml` (`PR #1123` / `b8e4e959`) và bảng 5 dòng sống tại Issue `#1125` (`radar-va-hieu-luc`, `tram-hai-quan`, `tu-tai-toan-van` báo `CANH_BAO` trung thực khi chưa xử lý hết/thiếu Playwright/gặp SPA rỗng; `ngu-mo` và `bao-cao-tuan` báo `OK`). |
| **Đ2** | 5/5 nguồn radar có dữ liệu thật 14 ngày liên tiếp | **VẬN HÀNH THEO LỊCH (`B3 + B4`)** | Đã triển khai `tram-hai-quan-headless.mjs` và khảo sát `B3` (`docs/thu-thap/khao-sat-dau-moi-bac-b-cong-van.md`, `docs/thu-thap/tram-hai-quan-may-viet-nam.md` trong `PR #1128`). Thử nghiệm thực địa ngày `2026-12-13` xác nhận `customs.gov.vn` bật kiểm tra người thật (`BI_CHAN_CAPTCHA` khi dùng trình duyệt) nên giữ nguyên luật dừng bắt buộc (không vượt CAPTCHA) và chuyển hướng `B3 + B4` (nạp từ đầu mối hợp lệ & thiết kế runner IP Việt Nam). Mục tiêu 14 ngày liên tiếp chuyển sang theo dõi vận hành trên nhánh chính. |
| **Đ3** | Hàng chờ tải toàn văn không kẹt (mã chặn ghi vào sổ sau 3 đêm) | **ĐẠT VỀ CƠ CHẾ** | `PR #1126` (`fef600a7`, đóng `#1114`) hoàn thiện tự động ghi `xac_minh.chan` (`THIEU_PDF_A` / `SO_HIEU_LECH` / đẩy `PDF_BAN_SCAN_CAN_OCR` sang hàng chờ OCR), xử lý 5 đầu hàng đợi (`06/2021/TT-BTC`, `09/2018/NĐ-CP`, `13/2020/TT-BNNPTNT`, `140/2016/NĐ-CP`, `326/2018/QĐ-BCT`) + 4 văn bản thực chiến và sửa lỗi parser `quoteDepth` trong `tools/trich-dieu-khoan.mjs` giúp bóc trọn 296 điều/khoản của `37/2026/NĐ-CP`. Trên bản chạy thử `tu-tai-toan-van.mjs --limit 1 --dry-run` tại `2026-12-13` còn `135` ứng viên (chạy hằng đêm `07:00 VN` sẽ tự xử lý hoặc gắn mã chặn có lý do). |
| **Đ4** | Đo được độ trễ từ ngày ban hành đến ngày vào sổ | **ĐẠT CÔNG CỤ (`trung_vi = 18 ngày`)** | `PR #1127` (`4d68c3ad`) tích hợp `tools/do-tre-vao-so.mjs` vào `bao-cao-tuan.yml` (`fetch-depth: 0`). Đo thật cửa sổ 90 ngày (`2026-09-14 → 2026-12-13`, `n = 104` văn bản): **trung vị `18` ngày**, **mức 90% `70` ngày**, **trung bình `26.9` ngày** (`chinhphu_congbao`: `16` ngày; `bct_pvtm`: `18` ngày; `hai_quan_chq`: `21` ngày). Con số trung vị còn phản ánh các văn bản nạp bù từ 90 ngày qua; tiếp tục hạ về `≤ 48 giờ` khi radar chạy đều các văn bản mới phát sinh. |
| **Đ5** | Công văn Cục Hải quan 2026 thuộc phạm vi trong sổ (kể cả stub `THIEU_PDF_A`) | **ĐẠT (12/12 trong danh mục kiểm kê)** | Mở danh sách kiểm kê `#1129`, nạp đủ `10` công văn qua `PR #1130` (`e0dc5a56`, đóng `#1046, #1049, #1051`) + `344/CHQ-GSQL` qua `PR #1132` (cộng `25181/CHQ-GSQL` đã có sẵn từ `#1112`). Đóng `#1129` và `#1113`. |
| **Đ6** | Qua mốc `31/12/2026 → 01/01/2027` sạch (`expiredTop1 = 0`, 0 trang wiki lỗi thời) | **SẴN SÀNG (diễn tập đạt)** | `PR #1127` đã rà soát các trang `wiki/` (`V0`) và chạy diễn tập mô phỏng ngày `2027-01-01` (`eval-hard-200 --strict-safety` đạt `183/200 (91.5%)`, `expiredTop1 = 0`, `hsBoundaryLeak = 0`, `oosFalsePositive = 0`), ghi nhật ký lên `#796`. Ngày thật là `2026-12-13` nên trạng thái văn bản hiệu lực `01/01/2027` giữ nguyên đến thời điểm chuyển giao. |
| **Đ7** | Soát mẫu hằng tháng 20 văn bản ngẫu nhiên nguồn bậc A | **ĐẠT** | `PR #1127` hoàn thiện `tools/lay-mau-soat.mjs` và workflow `soat-mau-thang.yml`; tạo thẻ `#1131` (`2026-12`) với 20 văn bản hạt giống tất định và đã kiểm tra `10/10` liên kết nguồn bậc A đầu tiên trả `HTTP 200`. |

---

## 2. Nhật ký hoàn thành từng bước (`V0–V14`) & Nâng cấp tuyến TQ–VN

- **`V1–V3, V11` (`PR #1123`, `b8e4e959`):** Hợp đồng sức khỏe vận hành `suc-khoe.mjs` (`9/9 PASS`), đầu ra Ngủ mơ Pha 1 (`#1124`: `2535` điều khoản kiểm vân tay SHA-256, `0` lệch, `24` VB chờ bóc cạnh cấp điều), đóng `#1115`, mở `#1125`.
- **`V4–V5` (`PR #1126`, `fef600a7`):** Tự tải toàn văn ghi mã chặn khi lỗi 404/lệch số hiệu, xử lý 5 đầu hàng đợi + 4 VB sống, vá parser `quoteDepth` (`trich-dieu-khoan.mjs`), đóng `#1114`.
- **`V0, V12–V13` (`PR #1127`, `4d68c3ad`):** Chuẩn bị mốc `01/01/2027`, diễn tập trên `#796`, đo độ trễ `do-tre-vao-so.mjs`, soát mẫu tháng `#1131`.
- **`V6–V9` (`PR #1128`, `5c976491`):** Xác thực `BI_CHAN_CAPTCHA` trên `customs.gov.vn`, khảo sát nguồn thay thế bậc B và thiết kế trạm IP Việt Nam, mở danh sách kiểm kê `#1129`.
- **`V10` (`PR #1130`, `e0dc5a56` & `PR #1132`):** Nạp `10` công văn CHQ/QLVH 2026 (đóng `#1046, #1049, #1051`), `344/CHQ-GSQL`, `5` VBQPPL Công báo bậc A (`02/2026/TT-BNNMT`, `51/2025/TT-BYT`, `59/2025/TT-BKHCN`, `98/2026/VBHN-NĐ-BXD`, `121/2026/VBHN-TT-BCT`) và lọc `2` văn bản ngoài phạm vi XNK (`10/2026/TT-BKHCN`, `117/2026/VBHN-TT-BXD`) -> đóng trọn `10/10` thẻ `[miss]` mở trong phạm vi Q1 (`#1008, #1018, #1023, #1025, #1046, #1049, #1051, #1074, #1078, #1103`), `#1129` và `#1113`.
- **Nâng cấp tuyến nhập khẩu Trung Quốc – Việt Nam & `V14` (PR Chặng 5):**
  1. Bóc tách trọn `296` điều/khoản từ `37/2026/NĐ-CP` (bao gồm Điều 37–42 về nhãn hàng hóa & nhãn phụ nhập khẩu).
  2. Bổ sung quy tắc xuất xứ ACFTA (Form E) Chương 71 (`RVC(40) hoặc CTH` theo điểm b khoản 1 Điều 7 `12/2019/TT-BCT`, kèm ngoại lệ `7101.21 = WO` từ Phụ lục I) vào `danh-muc/psr/acfta.csv` và `wiki/sources/12-2019-tt-bct.md`.
  3. Nạp đầy đủ nguồn bậc A cho `22/2013/TT-BKHCN` (quản lý đo lường & chất lượng **vàng trang sức, mỹ nghệ** — tách bạch không áp cho trang sức bạc thuần `7113.11`), `40` điều khoản nguồn A (`22-2013-tt-bkhcn.dieu.jsonl`) và `wiki/sources/22-2013-tt-bkhcn.md`.
  4. Mở rộng công cụ MCP `plhq_chinh_sach_theo_hs` với tham số tuỳ chọn `nuoc_xuat_xu`: lọc PVTM theo xuất xứ, đối chiếu FTA/PSR hiệu lực (`fta-psr@2`), và đính kèm `luu_y_nen_nhap_khau` (nhãn phụ `37/2026/NĐ-CP`, cảnh báo văn bản nền `<= 30` ngày, phân biệt phạm vi `7113.11`), giữ 0% chồng lấn `hs-code-api`.
  5. Viết bản thiết kế Quý 2/2027 [`2026-12-13-quy-2-2027-luat-doi-ai-bi-anh-huong-design.md`](../specs/2026-12-13-quy-2-2027-luat-doi-ai-bi-anh-huong-design.md).

# Đặc tả thiết kế Quý 3/2027 — "Bộ hồ sơ tuân thủ theo lô hàng" (`ho-so-tuan-thu@1`)

- **Ngày lập:** 2026-12-13
- **Giai đoạn thực hiện:** Tháng 07 – 09/2027 (Quý 3/2027 trong lộ trình 1 năm [TAM-NHIN-2027.md](../../TAM-NHIN-2027.md))
- **Mục tiêu lược đồ:** Nâng `LUOC_DO_PHIEN_BAN` từ `1.8.0` lên `1.9.0` (tương thích ngược `1.x`, tổng cộng **16 tệp dữ liệu** `dist/*.json` + `dist/manifest.json`)
- **Tiên quyết đầu vào:** Đã hoàn tất Quý 1/2027 (`1.7.0` — `thu-tuc@1`, `pvtm@1`, `fta-psr@2`, chuẩn hóa nước xuất xứ) và Quý 2/2027 (`1.8.0` — `bang-thay-doi@1`, cảnh báo `plhq-thay-doi@1`, đối soát 0-PII và quét SLA 7 ngày).

---

## 1. Bối cảnh & 4 Trụ cột Quý 3/2027

Ở Quý 1 và Quý 2, `oz-wiki-plhq` đã trả lời được các câu hỏi theo từng trục rời rạc:
- Áp dụng cho **mã HS + nước xuất xứ + ngày** nào? (`plhq_chinh_sach_theo_hs`)
- Chất hóa học **CAS** nào chịu quản lý? (`plhq_tra_cas`)
- **Luật nào vừa đổi** và mã HS / thủ tục nào bị ảnh hưởng? (`plhq_tra_thay_doi`, `bang-thay-doi@1`)

Sang **Quý 3/2027**, toàn bộ hệ sinh thái cần ghép 4 trụ cột thành một khối vận hành đồng bộ:
1. **Trụ cột Q3-1 (`ho-so-tuan-thu@1` cho `erp-xnk` & `ozplugin`):** Từ bộ tham số lô hàng ẩn danh `{ ma_hs, nuoc_xuat_xu, muc_dich_nhap, loai_hinh_to_khai, phuong_thuc_van_tai, tai_ngay, ten_hoa_chat_hoac_cas, chu_the }`, một lệnh duy nhất trả về hồ sơ tuân thủ 7 trục: (1) tóm tắt quyết định, (2) checklist hồ sơ/biểu mẫu + SLA (`thu-tuc-ktcn@1`), (3) điều kiện miễn/giảm từng bước khớp loại hình/mục đích, (4) xuất xứ `FTA/PSR` (`fta-psr@2`) + phòng vệ thương mại (`pvtm@1`), (5) cửa khẩu nhập bắt buộc & vận chuyển hải quan (`bien-gioi-van-chuyen@1`), (6) SHTT biên giới & nhãn phụ tiếng Việt (`shtt-bien-gioi@1`), (7) hồ sơ rủi ro Túi tiền (`TT_01..06`) & Danh dự (`DD_01..05`) + biến động mới (`bang-thay-doi@1` + sắp hết hiệu lực `<= 30` ngày). Mở **công cụ MCP thứ 8** `plhq_lap_ho_so_tuan_thu`, **tài nguyên MCP thứ 5** `plhq://danh-muc/bien-gioi-shtt` và tiểu lệnh CLI `ho-so`.
2. **Trụ cột Q3-2 (`bien-gioi-van-chuyen@1` cho `oz-freight-api`):** Xuất `dist/bien-gioi-van-chuyen.json` (`lop_du_lieu: "LUAT"`) tổng hợp cửa khẩu nhập bắt buộc `31/2026/QĐ-TTg` (12 nhóm, 83 mã HS), thương mại biên giới/cửa khẩu phụ (`14/2018/NĐ-CP`, `122/2024/NĐ-CP`, `33/2025/TT-BCT`), và 3 chế độ vận chuyển hải quan (vận chuyển độc lập `OLA`, quá cảnh, trung chuyển cảng biển theo `05/2017/QH14`, `292/2026/NĐ-CP`, `167/2025/NĐ-CP`, `121/2025/TT-BTC`), kèm bài tổng hợp `wiki/concepts/van-chuyen-trung-chuyen-qua-canh-hai-quan.md`.
3. **Trụ cột Q3-3 (`shtt-bien-gioi@1` cho `oz-shtt`):** Xuất `dist/shtt-bien-gioi.json` (`lop_du_lieu: "LUAT"`) tổng hợp kiểm tra, giám sát và tạm dừng thông quan SHTT (`54/2014/QH13` Điều 73–76, `50/2005/QH11`, `07/2022/QH15`, `13/2015/TT-BTC`, `13/2020/TT-BTC`, `06/2026/TT-BTC` với Điều 10a chủ động tạm dừng & Điều 14a kiểm soát TMĐT), chế tài `99/2013/NĐ-CP` / `46/2024/NĐ-CP` / `98/2020/NĐ-CP`, và ghi nhãn gốc/nhãn phụ tiếng Việt `37/2026/NĐ-CP` Điều 35–42 & 97–98, kèm bài tổng hợp `wiki/concepts/bao-ho-so-huu-tri-tue-tai-bien-gioi.md`.
4. **Trụ cột Q3-4 (Nâng 2 nhóm yếu `eval-hard-200` lên `>= 95%`):** Nâng `mien_tru_da_buoc` (từ `31/40 = 77.5%`) và `giao_thoa_da_bo_nganh` (từ `34/40 = 85.0%`) lên **`>= 38/40 (>= 95.0%)`** mỗi nhóm, tổng `>= 195/200`, giữ `expiredTop1 = 0`, `hsBoundaryLeak = 0`, `oosFalsePositive = 0` với **0% hardcode theo đề thi**.

---

## 2. Ranh giới cứng (Không đàm phán)

| Tiêu chí | Thuộc `oz-wiki-plhq` (Làm) | Thuộc hệ thống khác (Cấm chạm 0%) |
|---|---|---|
| Mã HS & Phân loại | Nhận `ma_hs` đã xác định để tra chính sách | Phân loại mô tả, 6 quy tắc GIR, chú giải HS WCO (`hs-code-api`) |
| Thuế suất & Tính thuế | Quy tắc xuất xứ FTA/PSR, điều kiện C/O, hồ sơ miễn thuế trên luật | Mức thuế suất `%`, số tiền thuế phải nộp (`hs-code-api` / `erp-xnk`) |
| Dữ liệu lô hàng | Tham số ẩn danh hóa (`ma_hs`, `nuoc_xuat_xu`, `muc_dich_nhap`, `loai_hinh_to_khai`, `phuong_thuc_van_tai`, `tai_ngay`) | Tên khách hàng, MST, số tờ khai, hợp đồng, invoice, giá trị hàng (`erp-xnk`) |
| Độ trung thực căn cứ | Mọi quy tắc đều neo `id_dieu` / `so_hieu` nguồn bậc A + `van` SHA-256 | Tự suy diễn điều kiện miễn giảm không có trong kho |

---

## 3. Lộ trình chia 2 PR tuần tự
- **PR 1 (`agy/q3-1-2-bien-gioi-shtt-va-hard200`):** Lược đồ `1.9.0`, gói `bien-gioi-van-chuyen@1` (`dist/bien-gioi-van-chuyen.json`), gói `shtt-bien-gioi@1` (`dist/shtt-bien-gioi.json`), 2 trang wiki chuyên đề, sửa siêu dữ liệu `nhanh`/`quan_he` + 2 bài tổng hợp miễn thuế & giao thoa đa bộ + 3 sửa lỗi tổng quát trong `tra-cuu-plhq.mjs` để `eval-hard-200` đạt `>= 95%` ở cả 2 nhóm yếu.
- **PR 2 (`agy/q3-3-4-ho-so-tuan-thu-mcp-nghiem-thu`):** Làm giàu trường lọc mục đích/loại hình trên `truong_hop_mien_giam[]`, xây `tools/lib/ho-so-tuan-thu.mjs` (`ho-so-tuan-thu@1`), công cụ MCP thứ 8 `plhq_lap_ho_so_tuan_thu`, tài nguyên thứ 5 `plhq://danh-muc/bien-gioi-shtt`, CLI `ho-so`, bộ 30 kịch bản lô hàng `eval/kich-ban-lo-hang-q3.yaml`, đồng bộ tài liệu + nghiệm thu Q3 + đặc tả Q4/2027.

---

## 4. Tiêu chí nghiệm thu Quý 3/2027 (`Q3-Đ1` – `Q3-Đ6`)

| Mã | Tiêu chí | Ngưỡng bắt buộc |
|---|---|---|
| **Q3-Đ1** | Độ phủ miễn giảm theo mục đích/loại hình | `>= 12` thủ tục trọng điểm trong `registry/thu-tuc-chuyen-nganh.yaml` có `muc_dich_ap_dung` / `loai_hinh_goi_y` / `chung_tu_chung_minh` neo nguồn A |
| **Q3-Đ2** | Bộ hồ sơ 1 lệnh gọi (`ho-so-tuan-thu@1`) | Trả đủ 7 ngăn cho đơn/đa cơ quan qua cả `plhq_lap_ho_so_tuan_thu` (MCP #8) & CLI `ho-so` |
| **Q3-Đ3** | Chuyên đề liên thông `oz-freight-api` & `oz-shtt` | `dist/bien-gioi-van-chuyen.json` (`bien-gioi-van-chuyen@1`) + `dist/shtt-bien-gioi.json` (`shtt-bien-gioi@1`) vào `dist/manifest.json` (`16` tệp, SHA-256) + 2 trang wiki 0 lỗi lint |
| **Q3-Đ4** | Bảo mật 0-PII & 0% chồng `hs-code-api` | `kiemTraKhongChuaDuLieuKhach` chặn 100% PII; `0` trường thuế suất / GIR |
| **Q3-Đ5** | Bộ đánh giá vàng 30 lô hàng (`eval/kich-ban-lo-hang-q3.yaml`) | `>= 29/30 (>= 95%)` kịch bản lô hàng đạt chuẩn |
| **Q3-Đ6** | `eval-hard-200` 2 nhóm yếu & an toàn hệ thống | `mien_tru_da_buoc >= 38/40`, `giao_thoa_da_bo_nganh >= 38/40`, tổng `>= 195/200`, `expiredTop1 = 0`, `hsBoundaryLeak = 0`, `oosFalsePositive = 0`, `eval:holdout = 76/76` |

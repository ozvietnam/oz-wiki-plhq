# Đặc tả thiết kế Quý 3/2027 — "Bộ hồ sơ tuân thủ theo lô hàng" (`ho-so-tuan-thu@1`)

- **Ngày lập:** 2026-12-13
- **Giai đoạn thực hiện:** Tháng 07 – 09/2027 (Quý 3/2027 trong lộ trình 1 năm)
- **Mục tiêu lược đồ:** Nâng `LUOC_DO_PHIEN_BAN` từ `1.8.0` lên `1.9.0`
- **Tiên quyết đầu vào:** Đã hoàn tất Quý 1/2027 (`1.7.0` — `thu-tuc@1`, `pvtm@1`, `fta-psr@2`, chuẩn hóa nước xuất xứ) và Quý 2/2027 (`1.8.0` — `bang-thay-doi@1`, cảnh báo `plhq-thay-doi@1`, đối soát 0-PII và quét SLA 7 ngày).

---

## 1. Bối cảnh & Mục tiêu nghiệp vụ

Ở Quý 1 và Quý 2, `oz-wiki-plhq` đã trả lời được các câu hỏi theo từng trục rời rạc:
- Áp dụng cho **mã HS + nước xuất xứ + ngày** nào? (`plhq_chinh_sach_theo_hs`)
- Chất hóa học **CAS** nào chịu quản lý? (`plhq_tra_cas`)
- **Luật nào vừa đổi** và mã HS / thủ tục nào bị ảnh hưởng? (`plhq_tra_thay_doi`, `bang-thay-doi@1`)

Sang **Quý 3/2027**, nhân viên chứng từ tại `erp-xnk`, `ozplugin` và trợ lý `oz-tra-loi-xnk` cần **một lệnh tổng hợp duy nhất** cho cả **1 lô hàng cụ thể** trước khi mở tờ khai: từ tổ hợp thuần nghiệp vụ `(ma_hs, nuoc_xuat_xu, muc_dich_nhap, loai_hinh_to_khai, tai_ngay)` trả ra trọn gói:
1. **Checklist chứng từ & bước thủ tục bắt buộc** (`thu-tuc@1`) kèm thời hạn giải quyết và cơ quan xử lý.
2. **Điều kiện miễn/giảm kiểm tra chuyên ngành & miễn giấy phép** gắn thẳng nguyên văn `NGUYEN_VAN_NGUON_A` và điều khoản nguồn.
3. **Ngăn C/O ưu đãi & PVTM theo xuất xứ** (`fta-psr@2` + `pvtm@1`), nêu rõ điều kiện hưởng C/O (không tính/gợi ý thuế suất).
4. **Rủi ro túi tiền & danh dự doanh nghiệp** (khung xử phạt `169/2026/NĐ-CP`, `98/2020/NĐ-CP`, `158/2013/NĐ-CP`, `100/2015/QH13` đối với hành vi thiếu giấy phép, khai sai kiểm tra chuyên ngành hoặc vi phạm nhãn).
5. **Cảnh báo hiệu lực & biến động gần đây** (`plhq_sap_het_hieu_luc` + `bang-thay-doi@1`) gắn trực tiếp vào từng đầu việc của lô hàng.

---

## 2. Ranh giới cứng (Không đàm phán)

| Tiêu chí | Thuộc `oz-wiki-plhq` (Làm) | Thuộc hệ thống khác (Cấm chạm 0%) |
|---|---|---|
| Mã HS & Phân loại | Nhận `ma_hs` đã xác định để tra chính sách | Phân loại mô tả, 6 quy tắc GIR, chú giải HS WCO (`hs-code-api`) |
| Thuế suất & Tính thuế | Quy tắc xuất xứ FTA/PSR, điều kiện C/O, hồ sơ miễn thuế trên luật | Mức thuế suất `%`, số tiền thuế phải nộp (`hs-code-api` / `erp-xnk`) |
| Dữ liệu lô hàng | Tham số ẩn danh hóa (`ma_hs`, `nuoc_xuat_xu`, `muc_dich_nhap`, `loai_hinh`, `tai_ngay`) | Tên khách hàng, MST, số tờ khai, hợp đồng, invoice, giá trị hàng (`erp-xnk`) |
| Độ trung thực căn cứ | Mọi mục checklist đều gắn `id` điều khoản/thủ tục + `nguon_bac_a` + `van` SHA-256 | Tự suy diễn điều kiện miễn giảm không có trong kho |

---

## 3. Kiến trúc dữ liệu & Công cụ mới (`ho-so-tuan-thu@1`)

### 3.1. Lớp phân rã điều kiện miễn giảm (`data/mien-giam/*.json` hoặc mở rộng `registry/thu-tuc-chuyen-nganh.yaml`)
- Bổ sung trường cấu trúc `dieu_kien_mien_giam[]` (mục đích `PHI_MAU_DICH`, `TAO_TAI_SAN_CO_DINH`, `GIA_CONG_SXXK`, `NGHIEN_CUU_KHOA_HOC`, `HANG_MAU`, `DUOI_NGUONG_DINH_LUONG`...) kèm:
  - `ma_dieu_kien`: mã chuẩn hóa (`MIME_*` / `DK_*`)
  - `id_dieu`: trỏ thẳng `NGUYEN_VAN_NGUON_A` (nếu có)
  - `chung_tu_chung_minh[]`: danh sách giấy tờ chứng minh quyền được miễn/giảm
  - `khong_ap_dung_neu[]`: ngoại lệ bắt buộc quay lại kiểm tra bình thường (ví dụ cảnh báo an toàn thực phẩm, thuộc danh mục cấm).

### 3.2. Bộ lắp ghép `tools/lib/ho-so-tuan-thu.mjs` (`ho-so-tuan-thu@1`)
Hàm cốt lõi `lapHoSoTuanThu(store, thamSo)` đầu vào **chỉ nhận 6 trường vô danh**:
- `ma_hs` (bắt buộc, 4/6/8 chữ số)
- `nuoc_xuat_xu` (tùy chọn, chuẩn hóa qua `chuanHoaNuocXuatXu`)
- `muc_dich_nhap` (tùy chọn: `KINH_DOANH`, `PHI_MAU_DICH`, `SXXK_GIA_CONG`, `TAO_TSCD`, `KHOA_HOC_HANG_MAU`)
- `loai_hinh_to_khai` (tùy chọn: `A11`, `A12`, `E21`, `E31`, `G11`, `H11`...)
- `tai_ngay` (tùy chọn `YYYY-MM-DD`, mặc định hôm nay)
- `ten_hoa_chat_hoac_cas` (tùy chọn, kích hoạt kiểm tra chéo `plhq_tra_cas` khi hàng hóa học/hỗn hợp).

Đầu ra thuần dữ liệu JSON (`ho-so-tuan-thu@1`, có `van` SHA-256) gồm 6 ngăn chuẩn:
1. `tom_tat_quyet_dinh`: trạng thái thông quan sơ bộ (`DUOC_MIEN_CO_DIEU_KIEN`, `CAN_KTCN_GIAY_PHEP`, `CANH_BAO_HAN_CHE_CAM`, `CHUA_DU_DU_LIEU_BO_NGANH`).
2. `checklist_ho_so[]`: danh sách chứng từ gộp khử trùng từ các thủ tục đang hiệu lực tại `tai_ngay`, sắp xếp theo thứ tự bước (`TRUOС_THONG_QUAN` → `THONG_QUAN` → `SAU_THONG_QUAN`), gắn `han_giai_quyet` và `co_quan`.
3. `mien_giam_ap_dung[]`: đối chiếu `muc_dich_nhap` + `loai_hinh_to_khai` để làm rõ trường hợp được miễn KTCN/giấy phép và chứng từ cần xuất trình thay thế.
4. `xuat_xu_va_pvtm`: kết quả `fta-psr@2` & `pvtm@1` theo `nuoc_xuat_xu`.
5. `rui_ro_tu_tien_danh_du[]`: trích rút từ lớp 2 (`norm-graph` Túi tiền/Danh dự) mức phạt tiền/tịch thu/đình chỉ tương ứng với thiếu giấy phép, không KTCN hoặc sai nhãn.
6. `canh_bao_bien_dong`: kiểm chéo `bang-thay-doi@1` + văn bản sắp hết hiệu lực `<= 30` ngày của chính `ma_hs` đó.

### 3.3. Giao diện MCP, CLI & Tích hợp `erp-xnk`
- **MCP Tool thứ 8:** `plhq_lap_ho_so_tuan_thu` (read-only, gắn `ho-so-tuan-thu@1`, `ghi_nguon` CC BY 4.0, `mien_tru`).
- **CLI `tra-cuu.mjs`:** tiểu lệnh `ho-so <ma_hs> [--xuat-xu <CN>] [--muc-dich <...>] [--loai-hinh <A11>] [--tai-ngay YYYY-MM-DD] [--json]`.
- **Tường lửa 0-PII tái sử dụng `kiemTraKhongChuaDuLieuKhach`:** từ chối ngay nếu có bất kỳ trường khách hàng nào truyền vào `plhq_lap_ho_so_tuan_thu`.

---

## 4. Lộ trình chia 3 chặng (07 – 09/2027)

- **Chặng Q3-1 (07/2027):** Chuẩn hóa schema `1.9.0`, nạp `dieu_kien_mien_giam[]` và liên kết rủi ro xử phạt cho tối thiểu 10 nhóm thủ tục trọng điểm (BNNMT, BYT, BKHCN, BCT, BXD, BCA).
- **Chặng Q3-2 (08/2027):** Xây `tools/lib/ho-so-tuan-thu.mjs`, kiểm thử đơn vị (khớp 100% ngữ nghĩa theo `muc_dich_nhap`, `loai_hinh_to_khai`, `tai_ngay`), chặn PII 100% và bổ sung `plhq_lap_ho_so_tuan_thu` + CLI `ho-so`.
- **Chặng Q3-3 (09/2027):** Xây bộ đánh giá vàng 30 kịch bản lô hàng thực tế (ẩn danh), chạy hồi quy `eval:qa`, `eval:retrieval`, `eval:holdout`, `eval:hard-200`, nghiệm thu Q3 & đặc tả Quý 4/2027.

---

## 5. Tiêu chí nghiệm thu Quý 3/2027 (`Q3-Đ1` – `Q3-Đ5`)

| Mã | Tiêu chí | Ngưỡng bắt buộc |
|---|---|---|
| **Q3-Đ1** | Độ phủ miễn giảm theo mục đích/loại hình | ≥ 10 nhóm thủ tục trọng điểm có `dieu_kien_mien_giam[]` neo nguyên văn nguồn A |
| **Q3-Đ2** | Bộ hồ sơ 1 lệnh gọi (`ho-so-tuan-thu@1`) | Trả đủ 6 ngăn + khử trùng chứng từ + thời hạn cho cả trường hợp đơn & đa cơ quan |
| **Q3-Đ3** | Rủi ro Túi tiền/Danh dự theo đúng điều luật | 100% mức phạt/chế tài khớp `NGUYEN_VAN_NGUON_A` hoặc có cờ thiếu nguồn A rõ ràng (0% bịa số) |
| **Q3-Đ4** | Bảo mật 0-PII & 0% chồng `hs-code-api` | `kiemTraKhongChuaDuLieuKhach` chặn 100% PII; `0` trường thuế suất / GIR |
| **Q3-Đ5** | Hiệu quả đánh giá vàng & không hồi quy | ≥ 28/30 kịch bản lô hàng đạt chuẩn; toàn bộ `npm test` & 4 bộ `eval:*` đạt ngưỡng trước hợp nhất |

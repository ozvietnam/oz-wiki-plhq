# GOAL R&D TRỌNG ĐIỂM: Quản Trị Tri Thức 4 Lõi Sống Cho `oz-wiki-plhq`

**Ngày chốt Goal:** `02/12/2026` — Phê duyệt trực tiếp bởi CEO Anh Thắng (`chót goal`).
**Trạng thái:** Đang thực thi liên hoàn **Chặng 1 → Chặng 2 → Chặng 3 → Chặng 4** kèm đồng bộ liên kho (`ozplugin`, `hs-code-api`).

---

## 1. Mục Tiêu Tối Thượng & Bất Biến Kiến Trúc

Biến `oz-wiki-plhq` từ kho tra cứu văn bản rời rạc thành **Hệ Thần Kinh Pháp Lý Xuất Nhập Khẩu (XNK) Sống**: tự rút thực thể ghim từng ký tự, nối mạng quan hệ lưỡng thời gian phục vụ Kiểm tra sau thông quan (`KTSTQ` 5 năm), truy hồi liên tưởng đa bước dưới `10ms`, và tự tiêu hóa văn bản mới mỗi đêm bằng quy trình Ngủ mơ an toàn (`Dream Data`).

### Ba bất biến sắt đá:
1. **`0%` chồng lấn với `hs-code-api`:** `oz-wiki-plhq` chỉ quản trị thực thể và quan hệ **Pháp lý & Tuân thủ XNK** (`thuc-the-plhq@1`, `do-thi-plhq@1`). Việc phân loại mô tả hàng hóa sang mã `HS`, giải thích quy tắc `GIR 1–6`, chú giải `WCO/SEN` và biểu thuế suất thuộc độc quyền `hs-code-api`.
2. **Thuần Node.js 22+, `0` thư viện ngoài mới:** Mọi động cơ tìm kiếm 3 tầng, đồ thị nén `CSR` (mảng thưa nén phẳng trên `RAM`), `Personalized PageRank` (`Float64Array`) và cổng kiểm chứng `Dream Data` đều tự xây gọn nhẹ ngay trong `tools/lib/`.
3. **Bằng chứng khớp từng ký tự (`luatdo` Invariant) & Chống học vẹt:** Mọi thực thể/cạnh tự động phải ghim `[start, end]` khớp `100%` `slice(start, end)` kèm vân tay `SHA-256`; đo lường tiến bộ trên đấu trường độc lập `200` ca khó (`eval/cau-hoi-kho-200.yaml`, điểm nền gốc `origin/main` = `123/200` = `61,5%`).

---

## 2. Bốn Chặng Thực Thi Liên Hoàn

| Chặng | Mã chuẩn & Mô-đun chính | Đầu ra đo kiểm bắt buộc |
| :--- | :--- | :--- |
| **Chặng 1** | `thuc-the-plhq@1` (`tools/lib/thuc-the-plhq.mjs`, `tools/lib/tim-kiem-3-tang.mjs`, `registry/loai-hinh-hai-quan.yaml` → `dist/thuc-the.json`) | `40` mã loại hình `VNACCS` (`1357/QĐ-TCHQ`), `8` họ thực thể pháp lý (`> 3.400` thực thể), `100%` điểm neo khớp ranh giới từ & `SHA-256`, tìm kiếm 3 tầng `< 2ms` không chập dấu tiếng Việt. |
| **Chặng 2** | `do-thi-plhq@1` & `hop-nhat-tai-ngay@1` (`tools/lib/do-thi-plhq.mjs`, `tools/lib/hieu-luc-theo-ngay.mjs` → `dist/do-thi-plhq.json`) | Hợp nhất `8` ốc đảo dữ liệu theo 3 bậc chứng cứ (`BAC_1_CONG_BO`, `BAC_2_TAT_DINH`, `BAC_3_BO_TRO`), tái tạo điều khoản tại ngày `tai_ngay` cho `KTSTQ` 5 năm, chặn văn bản sửa đổi đang `TAM_NGUNG_HIEU_LUC`. |
| **Chặng 3** | `hippo-ppr@1` (`tools/lib/hippo-ppr-plhq.mjs`, tích hợp vào `tools/lib/tra-cuu-plhq.mjs`) | Động cơ `Personalized PageRank` (`alpha = 0.85`, `Float64Array < 10ms`) lọc hiệu lực tại `tai_ngay` + Kiểm chéo 2 hướng song song (`Hướng A` thực thể ↔ `Hướng B` nhánh nghiệp vụ/thủ tục) + Gói bằng chứng nguyên văn `≤ 8 KB`. |
| **Chặng 4** | `ngu-mo-plhq@1` (`tools/lib/ngu-mo-plhq.mjs`, `tools/ngu-mo-plhq.mjs`) | **Pha 1 Tất định (`0 token`):** tự rút dẫn chiếu chéo, quét lệch vân tay `SHA-256` (`Fingerprint Drift`) trên toàn bộ `thu-tuc`, `xuat-xu-fta`, `pvtm`, `wiki`, và gom điểm mù văn bản mồ côi. **Pha 2 Cách ly (`data/dream-de-xuat/`):** chuẩn thẻ `prov` + cổng kiểm khớp từng ký tự `kiemTraGoiDream()` chặn tuyệt đối ảo giác trước khi mở `PR`. |

---

## 3. Cơ Chế Đồng Bộ Liên Kho Tự Động

Mỗi khi bổ sung gói `dist/*.json` hoặc hợp đồng tra cứu mới, Tư lệnh chủ động:
1. Cập nhật `dist/manifest.json` (`lop-kho@1`) và quy trình phát hành `Release` bất biến (`.github/workflows/bao-hs-code-api.yml`).
2. Nâng cấp trực tiếp hoặc mở thẻ yêu cầu (`GitHub Issue`) rõ hợp đồng kỹ thuật trên `ozvietnam/ozplugin` và `ozvietnam/hs-code-api` để toàn hệ sinh thái đồng bộ nhịp nhàng.

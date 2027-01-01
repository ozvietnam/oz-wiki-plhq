---
id: van-ban-sap-het-hieu-luc-2026-2027
title: "Cẩm nang hành động: 8 văn bản sắp hết hiệu lực & 5 văn bản sắp có hiệu lực 2026 – 2027"
type: summary
created: 2026-11-22
updated: 2027-01-01
covers:
  - thue-gtgt-hang-nhap-khau
  - hang-cu-cam-nhap-khau
  - doc-tinh-trang-hieu-luc
  - co-quan-tiep-nhan-sau-sap-nhap
  - hoa-chat-tien-chat-cas-xnk
tags:
  - sap-het-hieu-luc
  - sap-co-hieu-luc
  - 2026
  - 2027
  - thue-gtgt
  - xang-dau
  - hang-da-qua-su-dung
  - quoc-phong
  - mcp
---

## Overview

Tại mốc chuyển giao **`01/01/2027`** (cập nhật từ đợt theo dõi cuối năm `2026`), nhóm văn bản có hạn hết ngày **`31/12/2026`** đã **chính thức hết hiệu lực từ `01/01/2027` (`HET_HIEU_LUC`)** gồm: `204/2025/QH15` (đã hết hiệu lực), `174/2025/NĐ-CP` (đã hết hiệu lực), `43/2026/NQ-CP`, `11/2018/TT-BTTTT`, `12/2018/TT-BCT` (chỉ chuyển tiếp Phụ lục I đến `31/12/2026`, nay hết hiệu lực toàn phần) và `173/2018/TT-BQP` (đã hết hiệu lực), riêng `08/2023/TT-BCT` hết chuyển tiếp Mục III Phụ lục I nhưng giữ `HET_HIEU_LUC_MOT_PHAN` cho Phụ lục III & V; còn nhóm thuế MFN xăng dầu (`72/2026/NĐ-CP`, `25/2026/NQ-CP`) đã được **`54/2026/NQ-CP`** (`31/12/2026`, hiệu lực từ `01/01/2027`) kéo dài tiếp đến hết **`31/03/2027`** (`het_hieu_luc_tu: 2027-04-01`). Toàn bộ các văn bản đều đạt mức xác minh `NGUON_A` (`hieu_luc_da_doi_chieu: true`). Ở chiều ngược lại, từ mốc `01/01/2027` các văn bản **`154/2026/TT-BTC`**, **`372/2026/NĐ-CP`**, **`63/2026/TT-BKHCN`**, **`45/2026/TT-BYT`**, **`52/2026/TT-BNNMT`** và **`54/2026/NQ-CP`** đã chính thức có hiệu lực (`CON_HIEU_LUC`).

Về bức tranh thay thế: **`11/2018/TT-BTTTT` đã có văn bản thay thế rõ ràng** (`63/2026/TT-BKHCN`, hiệu lực từ `01/01/2027`) và **nhóm xăng dầu đã có [[sources/54-2026-nq-cp]]** nối tiếp từ `01/01/2027` đối với thuế NK ưu đãi + thuế BVMT `0 đ/lít` (nhưng **chấm dứt** cơ chế GTGT `VK240` sau `31/12/2026`); các văn bản đã hết hiệu lực còn lại (`204/2025/QH15`, `174/2025/NĐ-CP`, `173/2018/TT-BQP` và phần chuyển tiếp thiết bị y tế cũ — riêng thiết bị y tế cũ chuyển sang Mục II.7 Phụ lục I `292/2026/NĐ-CP`) chưa có văn bản gia hạn/thông tư hướng dẫn thay thế riêng trong sổ.

> **Ranh giới tuyệt đối với `hs-code-api` (0% trùng lặp) & miễn trừ:** Cẩm nang này chỉ tổng hợp tình trạng hiệu lực, mốc chuyển tiếp, điểm mù văn bản và quy tắc hành động cho doanh nghiệp XNK cùng Cổng MCP (`ozplugin`). Wiki **không** áp mã HS và **không** tính thuế suất GTGT/MFN/BVMT/TTĐB theo tờ khai — việc tra cứu biểu thuế và tính thuế theo ngày đăng ký tờ khai thuộc `hs-code-api`. Tài liệu mang tính tham khảo, **không phải tư vấn pháp lý**; luôn đối chiếu văn bản gốc nguồn bậc A khi lập hồ sơ thông quan.

## Key themes

### 1. Bảng đối chiếu nhóm 8 văn bản cắt chuyển từ `31/12/2026` – `01/01/2027`

Số liệu cập nhật tại ngày `01/01/2027` đối chiếu trực tiếp từ `registry/van-ban/`:

| Số hiệu | Cơ quan | Tình trạng từ `01/01/2027` (`tinh_trang`) | Hiệu lực từ | Hết hiệu lực từ | Xác minh | Văn bản kế nhiệm / trạng thái thay thế hiện tại |
|---|---|---|---|---|---|---|
| `204/2025/QH15` | `QH` | `HET_HIEU_LUC` *(đã hết hiệu lực)* | `2025-07-01` | `2027-01-01` | `NGUON_A` (`hieu_luc_da_doi_chieu: true`) | Đã hết hiệu lực từ `01/01/2027`; trong sổ chưa có NQ Quốc hội mới kéo dài giảm thuế GTGT sang 2027 |
| `174/2025/NĐ-CP` | `CP` | `HET_HIEU_LUC` *(đã hết hiệu lực)* | `2025-07-01` | `2027-01-01` | `NGUON_A` (`hieu_luc_da_doi_chieu: true`) | Đã hết hiệu lực từ `01/01/2027` (Đ2 khoản 1); trong sổ chưa có NĐ/NQ kéo dài |
| `43/2026/NQ-CP` | `CP` | `HET_HIEU_LUC` *(đã hết hiệu lực)* | `2026-10-01` | `2027-01-01` | `NGUON_A` (`hieu_luc_da_doi_chieu: true`) | Đã hết hiệu lực từ `01/01/2027`; **ĐÃ CÓ [[sources/54-2026-nq-cp]]** (`01/01/2027`) nối tiếp gia hạn NK + BVMT đến `31/03/2027` (không kéo dài GTGT `VK240`) |
| `72/2026/NĐ-CP` | `CP` | `CON_HIEU_LUC` | `2026-03-09` | **`2027-04-01`** *(gia hạn)* | `NGUON_A` (`hieu_luc_da_doi_chieu: true`) | **ĐÃ GIA HẠN** đến hết **`31/03/2027`** theo Điều 1 `54/2026/NQ-CP` (hết `31/03/2027` quay về `26/2023/NĐ-CP` nếu không gia hạn thêm) |
| `11/2018/TT-BTTTT` | `BTTTT` | `HET_HIEU_LUC` *(đã hết hiệu lực)* | `2018-11-30` | `2027-01-01` | `NGUON_A` (`hieu_luc_da_doi_chieu: true`) | **ĐÃ BỊ THAY THẾ** bởi `63/2026/TT-BKHCN` (có hiệu lực từ `2027-01-01`) |
| `12/2018/TT-BCT` | `BCT` | `HET_HIEU_LUC` *(đã hết hiệu lực)* | `2018-06-15` | `2027-01-01` | `NGUON_A` (`hieu_luc_da_doi_chieu: true`) | Khung chính bị `48/2026/TT-BCT` bãi bỏ từ `05/09/2026`; phần chuyển tiếp Phụ lục I hết hạn sau `31/12/2026` (nay áp dụng Mục II.7 Phụ lục I `292/2026/NĐ-CP`) |
| `08/2023/TT-BCT` | `BCT` | `HET_HIEU_LUC_MOT_PHAN` | `2023-05-16` | *(gỡ hạn cấp VB)* | `NGUON_A` (`hieu_luc_da_doi_chieu: true`) | Mục III PL I (`9018–9022`) đã hết chuyển tiếp từ `01/01/2027` (áp dụng `292/2026/NĐ-CP`); **chỉ còn PL III và PL V còn hiệu lực** |
| `173/2018/TT-BQP` | `BQP` | `HET_HIEU_LUC` *(đã hết hiệu lực)* | `2019-01-01` | `2027-01-01` | `NGUON_A` (`hieu_luc_da_doi_chieu: true`) | Đã hết hiệu lực từ `01/01/2027` (hết chuyển tiếp Đ64 khoản 4 `292/2026/NĐ-CP`); hiện áp dụng Phụ lục I `292/2026/NĐ-CP` (chưa có TT-BQP mới thay thế riêng) |

### 2. Nhóm chính sách giảm thuế GTGT 8% (`204/2025/QH15` + `174/2025/NĐ-CP`, đã hết hiệu lực từ `01/01/2027`)

- **Cấu trúc hiệu lực lịch sử:** `204/2025/QH15` (ban hành `17/06/2025`, áp dụng `01/07/2025 – 31/12/2026`, **đã hết hiệu lực từ `01/01/2027`**) là nghị quyết gốc của Quốc hội; `174/2025/NĐ-CP` (ban hành `30/06/2025`, áp dụng `01/07/2025 – 31/12/2026`, **đã hết hiệu lực từ `01/01/2027`**) hướng dẫn giảm thuế GTGT từ `10%` xuống `8%` (xem [[concepts/thue-gtgt-hang-nhap-khau]] và [[sources/174-2025-nd-cp]]).
- **Phạm vi loại trừ trước đây (khi còn hiệu lực đến `31/12/2026`):** Không áp dụng cho hàng hóa/dịch vụ thuộc **Phụ lục I** (viễn thông, tài chính, ngân hàng, chứng khoán, bảo hiểm, bất động sản, kim loại, sản phẩm khai khoáng trừ than) và **Phụ lục II** (hàng chịu thuế TTĐB, **trừ xăng** được hưởng giảm 8%); hàng không chịu thuế hoặc thuế suất `5%` thực hiện theo Luật Thuế GTGT (`181/2025/NĐ-CP`).
- **Tác động thời điểm đăng ký tờ khai:** Theo Điều 15 khoản 2 `181/2025/NĐ-CP`, thời điểm xác định thuế GTGT đối với hàng hóa nhập khẩu là **thời điểm xác định thuế nhập khẩu** (ngày đăng ký tờ khai hải quan). Tờ khai đăng ký đến hết `31/12/2026` áp dụng chính sách của `204/2025/QH15` và `174/2025/NĐ-CP` (đã hết hiệu lực từ `01/01/2027`); từ `01/01/2027`, do trong sổ chưa có văn bản gia hạn mới nên chính sách giảm 2% đã hết hiệu lực.
- **Điểm mù trung thực (cập nhật `01/01/2027`):** Trên nguồn bậc A trong sổ đến `01/01/2027`, **chưa có** Nghị quyết Quốc hội hoặc Nghị định mới gia hạn `204/2025/QH15` và `174/2025/NĐ-CP` (đã hết hiệu lực từ `01/01/2027`). Không tự khẳng định mức `8%` cho tờ khai từ `01/01/2027` khi chưa nạp văn bản gia hạn mới.

### 3. Nhóm ưu đãi thuế xăng, dầu & nguyên liệu (`54/2026/NQ-CP` từ `01/01/2027` nối tiếp `43/2026/NQ-CP` hết hiệu lực từ `01/01/2027`, kèm `72/2026/NĐ-CP`, `19/2026/QH16`, `45/2026/NQ-CP`)

Chính sách thuế đối với xăng, dầu và nhiên liệu bay chuyển giao sang năm 2027 qua **[[sources/54-2026-nq-cp|Nghị quyết 54/2026/NQ-CP]]** (ký `31/12/2026`, hiệu lực từ `01/01/2027`):

1. **Lớp thuế nhập khẩu ưu đãi (MFN) — `72/2026/NĐ-CP` & `25/2026/NQ-CP` (`het_hieu_luc_tu: 2027-04-01`):**
   - `72/2026/NĐ-CP` (ban hành `09/03/2026`, sửa đổi MFN 68 dòng mã HS 8 số tại Phụ lục II `26/2023/NĐ-CP`) và `25/2026/NQ-CP` (`0%` với `2710.19.20`, `2710.19.89`, `2711.19.00`) được gia hạn liên tiếp qua `25/2026/NQ-CP`, [[sources/34-2026-nq-cp]] (`HET_HIEU_LUC`), [[sources/43-2026-nq-cp]] (hết hiệu lực từ `01/01/2027`) và mới nhất là **Điều 1 [[sources/54-2026-nq-cp]] kéo dài đến hết ngày `31/03/2027`**.
   - **Hệ quả sau `31/03/2027`:** Nếu không có Nghị quyết gia hạn tiếp theo khoản 4 Điều 3 `54/2026/NQ-CP`, từ `01/04/2027` thuế suất MFN quay trở lại `26/2023/NĐ-CP`.
2. **Lớp thuế BVMT & GTGT xăng dầu — [[sources/54-2026-nq-cp]] tách riêng BVMT (kéo dài) và GTGT (không kéo dài):**
   - **Q4/2026 (`01/10–31/12/2026`):** [[sources/43-2026-nq-cp]] (`het_hieu_luc_tu: 2027-01-01`, hết hiệu lực từ `01/01/2027`) kéo dài cả Điều 1 (BVMT `0 đ/lít`) và Điều 2 (không kê khai, tính nộp GTGT / mã `VK240`) của `19/2026/QH16`.
   - **Từ `01/01/2027` (`54/2026/NQ-CP`):**
     - **Thuế BVMT:** Điều 2 `54/2026/NQ-CP` kéo dài riêng **Điều 1 `19/2026/QH16`** (`0 đồng/lít` với xăng trừ etanol, dầu diezel, dầu hỏa, dầu mazut và nhiên liệu bay) **đến hết `31/03/2027`** (`dầu nhờn`, `mỡ nhờn` không được gia hạn, chuyển khoản 2 Điều 1 `109/2025/UBTVQH15` dẫn `579/2018/UBTVQH14`).
     - **Thuế GTGT:** `54/2026/NQ-CP` **không kéo dài Điều 2 `19/2026/QH16`**; khoản 2 Điều 3 quy định từ `01/01/2027` thuế GTGT đối với xăng, dầu diezel, dầu hỏa, dầu mazut và nhiên liệu bay thực hiện theo `48/2024/QH15` (đã sửa đổi theo `90/2025/QH15`, `149/2025/QH15` và luật sửa đổi năm 2026), chấm dứt cơ chế mã `VK240` sau `31/12/2026`.
     - **Thuế TTĐB:** Khoản 3 Điều 3 khẳng định [[sources/45-2026-nq-cp]] (TTĐB xăng `0%`) tiếp tục áp dụng **đến hết `31/03/2027`**; từ `01/04/2027` thực hiện theo `66/2025/QH15`.
   - Lưu ý phụ trợ: `80/2023/NĐ-CP` (`CON_HIEU_LUC`) vẫn ổn định về điều kiện đầu mối/phân phối và nhập khẩu phụ gia nhiên liệu.

### 4. Nhóm hàng đã qua sử dụng & chuyển tiếp theo `292/2026/NĐ-CP` (`11/2018/TT-BTTTT`, `12/2018/TT-BCT`, `08/2023/TT-BCT`)

Theo Điều 64 khoản 4 `292/2026/NĐ-CP` (hiệu lực từ `05/09/2026`, thay thế văn bản lịch sử đã hết hiệu lực `69/2018/NĐ-CP`), các thông tư đang có hiệu lực hướng dẫn `69/2018/NĐ-CP` chỉ được tiếp tục thực hiện **đến hết ngày `31/12/2026`**:

- **Sản phẩm CNTT / công nghệ số đã qua sử dụng (`11/2018/TT-BTTTT` chuyển giao thay thế sang `63/2026/TT-BKHCN`):**
  - `11/2018/TT-BTTTT` (có hiệu lực đến hết `2026-12-31`, [[sources/11-2018-tt-btttt]]) điều chỉnh Danh mục sản phẩm CNTT đã qua sử dụng cấm nhập khẩu (`danh-muc/11-2018-tt-btttt.csv`, 38 dòng lá, `da_doi_chieu: true` / `186` mã HS biểu thuế).
  - Sau hợp nhất `BTTTT` → `BKHCN` ([[concepts/co-quan-tiep-nhan-sau-sap-nhap]]), Bộ KH&CN đã ban hành **`63/2026/TT-BKHCN`** (`NGUON_A`, có hiệu lực từ `2027-01-01`), thay thế toàn bộ `11/2018/TT-BTTTT` (đã hết hiệu lực từ `01/01/2027`, trừ chuyển tiếp giấy phép đã cấp theo Điều 3 khoản 3). `danh-muc/63-2026-tt-bkhcn.csv` gồm **37 dòng lá** (8 mã nhóm `8443`, 11 nhóm 4 số, 18 mã nhóm `8544`), đã bỏ mã `8443.32.49` theo `31/2022/TT-BTC` và bỏ 2 dòng tiêu đề cha `8443`/`8544`.
  - Lưu ý phạm vi: quy định này tách biệt với thông tư cấp phép sản phẩm an toàn thông tin mạng (`10/2022/TT-BTTTT`, `CON_HIEU_LUC`) và sửa đổi danh mục in/xuất bản phẩm/CNTT (`11/2024/TT-BTTTT`, `CON_HIEU_LUC`).
- **Hàng tiêu dùng, phương tiện & thiết bị y tế đã qua sử dụng (`12/2018/TT-BCT` đã hết hiệu lực từ `01/01/2027` & `08/2023/TT-BCT` giữ hiệu lực một phần):**
  - Từ ngày **`01/01/2027`**: **`12/2018/TT-BCT` đã chuyển hẳn sang `HET_HIEU_LUC`** (`het_hieu_luc_tu: 2027-01-01`), còn **`08/2023/TT-BCT` tiếp tục giữ trạng thái `HET_HIEU_LUC_MOT_PHAN`**!
  - Cụ thể: từ `05/09/2026`, [[sources/48-2026-tt-bct]] (`48/2026/TT-BCT`) Điều 20 bãi bỏ toàn bộ `12/2018/TT-BCT` và bãi bỏ **khoản 1 Điều 1 + Phụ lục I** của `08/2023/TT-BCT` (chuyển hàng tiêu dùng và phương tiện đã qua sử dụng cấm nhập khẩu sang Phụ lục I, II của `48/2026/TT-BCT` — xem [[concepts/hang-cu-cam-nhap-khau]]).
  - Phần **Danh mục thiết bị y tế đã qua sử dụng cấm nhập khẩu** (Mục III Phụ lục I `12/2018/TT-BCT` sửa đổi bởi Phụ lục I `08/2023/TT-BCT`, gồm 5 nhóm `9018`–`9022`) trước đây chuyển tiếp đến hết `31/12/2026` theo Điều 21 khoản 3 `48/2026/TT-BCT` và **đã hết hiệu lực từ `01/01/2027`**.
  - **Cảnh báo dễ nhầm đối với `08/2023/TT-BCT` ([[sources/08-2023-tt-bct]]):** Khoản 2 Điều 1 (**Phụ lục II** — tạm ngừng TNTX/chuyển khẩu) đã bị bãi bỏ bởi `41/2026/TT-BCT` từ `05/09/2026` và **Phụ lục IV** (nguyên liệu thuốc lá) đã bị bãi bỏ bởi `43/2023/TT-BCT` từ `12/02/2024`; từ `01/01/2027`, chỉ còn **Điều 2 (Phụ lục III — thóc gạo xuất khẩu và Phụ lục V — máy móc thiết bị chuyên ngành thuốc lá)** của `08/2023/TT-BCT` vẫn đang `CON_HIEU_LUC`.
  - **Điểm mù trung thực phần thiết bị y tế cũ (cập nhật `01/01/2027`):** Theo Phụ lục I Mục II `292/2026/NĐ-CP`, thẩm quyền quản lý `"Thiết bị y tế đã qua sử dụng"` thuộc **Bộ Y tế** (trong khi `07/2023/NĐ-CP` sửa đổi `98/2021/NĐ-CP` tại Điều 46 khoản 6 dẫn chiếu về pháp luật quản lý ngoại thương). Đến `01/01/2027`, trong sổ **chưa có** Thông tư mới của Bộ Y tế ban hành danh mục mã HS thay thế riêng cho Mục III Phụ lục I sau khi hết chuyển tiếp ngày `31/12/2026`. Bảng `danh-muc/08-2023-tt-bct.csv` đã rút gọn sạch còn **`27` dòng dữ liệu** (`13` dòng Phụ lục III, `14` dòng Phụ lục V, `27` dòng có mã HS) sau khi cắt bỏ 5 dòng `9018`–`9022` hết hiệu lực chuyển tiếp.

### 5. Hàng hóa cấm XK/NK chuyên ngành Quốc phòng (`173/2018/TT-BQP`, đã hết hiệu lực từ `01/01/2027`) & mốc chuyển tiếp `31/12/2026`

- **`173/2018/TT-BQP` (`HET_HIEU_LUC` từ `2027-01-01`, trước đây hiệu lực `2019-01-01` → `31/12/2026`):** Từng ban hành 24 mục hàng hóa cấm xuất khẩu, cấm nhập khẩu thuộc diện quản lý chuyên ngành Bộ Quốc phòng (thay thế văn bản lịch sử đã hết hiệu lực `40/2017/TT-BQP`), gồm 12 mục có mã HS trích tại `danh-muc/173-2018-tt-bqp.csv` (phủ `41` mã HS trong biểu thuế, `da_doi_chieu: true`) và 12 mục không gắn mã HS.
  - **Vì sao hết hiệu lực từ `01/01/2027`:** `173/2018/TT-BQP` hướng dẫn văn bản lịch sử đã hết hiệu lực `69/2018/NĐ-CP`, nên chỉ còn hiệu lực chuyển tiếp đến hết `31/12/2026` theo Điều 64 khoản 4 `292/2026/NĐ-CP`. Từ `01/01/2027`, Điều 9 khoản 1 & Phụ lục I `292/2026/NĐ-CP` giao Bộ trưởng Bộ Quốc phòng quyết định danh mục hàng hóa XNK phục vụ quốc phòng, an ninh và cấp phép XNK.
  - **Điểm mù trung thực cần nêu rõ (cập nhật `01/01/2027`):** (1) Đến `01/01/2027`, trong sổ chưa có Thông tư BQP mới trên nguồn bậc A thay thế danh mục chi tiết hàng hóa cấm XK/NK của `173/2018/TT-BQP` (vốn đã hết hiệu lực từ `01/01/2027`; lưu ý `126/2026/TT-BQP` là danh mục sản phẩm, hàng hóa có khả năng gây mất an toàn phục vụ KTCN, không thay thế `173/2018/TT-BQP`); (2) PDF gốc `173-2018-tt-bqp.pdf` đã được OCR, trích nguyên văn Điều 1, Điều 2, Điều 3 vào `xac_minh.dieu_khoan` và bảng `danh-muc/173-2018-tt-bqp.csv` (12 mục có mã HS) đã hoàn tất đối chiếu người thứ hai (`da_doi_chieu: true`).
- **Các mốc chuyển tiếp `31/12/2026` liên quan về hóa chất, tiền chất & hạn ngạch:**
  - Về hóa chất và tiền chất (xem chi tiết tại [[concepts/hoa-chat-tien-chat-cas-xnk]]): **trước ngày `31/12/2026`**, doanh nghiệp kinh doanh/sử dụng hợp pháp **1,4-Butanediol (`BDO`, CAS `110-63-4`)** phải tuân thủ quy định quản lý tiền chất theo Điều 3 khoản 4 `28/2026/NĐ-CP`; các cơ sở có hóa chất mới thuộc diện kiểm soát đặc biệt/có điều kiện và lập Kế hoạch ứng phó sự cố hóa chất cũng có mốc hoàn tất trước `31/12/2026` theo Điều 30 khoản 3, 4, 7 `26/2026/NĐ-CP` và Điều 40 khoản 2 `25/2026/NĐ-CP`.
  - Về hạn ngạch thuế quan theo cam kết song phương trong Phụ lục IV `48/2026/TT-BCT`: các mục **XIII** (Việt Nam – Campuchia), **XIV** (Nghị định thư Việt Nam – Nga) và **XV** (Nghị định thư Việt Nam – Bê-la-rút) đều có mốc hiệu lực ghi đến `31/12/2026`.

### 6. Checklist rà soát trước `31/12/2026` cho doanh nghiệp XNK & Quy tắc vận hành cho Cổng MCP

#### Checklist hành động cho doanh nghiệp XNK (trước `31/12/2026`)

- [ ] **1. Đối chiếu tờ khai qua mốc `01/01/2027` đối với hàng từng hưởng giảm thuế GTGT 8% (`204/2025/QH15`, `174/2025/NĐ-CP` — đã hết hiệu lực từ `01/01/2027`):** Tờ khai đăng ký đến hết `31/12/2026` áp dụng chính sách cũ; từ `01/01/2027` theo dõi công báo nếu chưa có nghị quyết gia hạn mới thì dự phòng mức chung `10%`.
- [ ] **2. Cập nhật khai báo xăng dầu, condensate, hydrocarbon thơm từ `01/01/2027` (`54/2026/NQ-CP`):** Thuế NK ưu đãi (`72/2026/NĐ-CP`, `25/2026/NQ-CP`), thuế BVMT `0` đồng/lít (Điều 1 `19/2026/QH16`) và thuế TTĐB xăng `0%` (`45/2026/NQ-CP`) được gia hạn **đến hết `31/03/2027`**, nhưng cơ chế không kê khai/tính nộp GTGT (Điều 2 `19/2026/QH16`, mã `VK240`) kết thúc sau `31/12/2026` và thực hiện theo `48/2024/QH15` sửa đổi từ `01/01/2027`.
- [ ] **3. Cập nhật bộ lọc máy móc, thiết bị CNTT/công nghệ số đã qua sử dụng (`11/2018/TT-BTTTT` → `63/2026/TT-BKHCN`):** Từ `01/01/2027`, chuyển hoàn toàn sang `63/2026/TT-BKHCN` (cơ quan ban hành kế thừa là `BKHCN`); kiểm tra giấy phép đã cấp trước `01/01/2027` theo điều khoản chuyển tiếp (Điều 3 khoản 3 `63/2026/TT-BKHCN`) và cập nhật mã HS biểu thuế hiện hành `31/2022/TT-BTC` (bỏ `8443.32.49`).
- [ ] **4. Tách biệt phần hết hạn vs phần còn hiệu lực của `12/2018/TT-BCT` & `08/2023/TT-BCT`:** Với thiết bị y tế đã qua sử dụng nhóm `9018`–`9022`, theo dõi thông báo/văn bản mới của Bộ Y tế và Bộ Công Thương cho giai đoạn từ `01/01/2027`; tạm ngừng TNTX/chuyển khẩu thực hiện theo `41/2026/TT-BCT` (từ `05/09/2026`), nguyên liệu/giấy thuốc lá theo `43/2023/TT-BCT` (từ `12/02/2024`), còn riêng **Phụ lục III & Phụ lục V `08/2023/TT-BCT`** (thóc gạo XK và máy móc, thiết bị chuyên ngành thuốc lá — `27` dòng trong `danh-muc/08-2023-tt-bct.csv`) **tiếp tục có hiệu lực** sau `01/01/2027`.
- [ ] **5. Hàng quốc phòng nhạy cảm (phần trước đây dẫn `173/2018/TT-BQP`, đã hết hiệu lực từ `01/01/2027`):** Kiểm tra hồ sơ giấy phép chuyên ngành Bộ Quốc phòng theo Điều 9 và Phụ lục I `292/2026/NĐ-CP`; không tự ý nhập khẩu khi chưa xác minh văn bản mới thay thế `173/2018/TT-BQP`.
- [ ] **6. Hoàn tất thủ tục tiền chất & hóa chất trước `31/12/2026`:** Kiểm kê các lô **1,4-Butanediol (`BDO`, CAS `110-63-4`)** theo Điều 3 khoản 4 `28/2026/NĐ-CP` và giấy phép hóa chất kiểm soát đặc biệt/có điều kiện/kế hoạch sự cố theo Điều 30 `26/2026/NĐ-CP` & Điều 40 khoản 2 `25/2026/NĐ-CP` (xem [[concepts/hoa-chat-tien-chat-cas-xnk]]).

#### Quy tắc xử lý bắt buộc cho Cổng MCP (`ozplugin`) & hệ thống tiêu thụ `dist/`

1. **Không tự động chuyển `tinh_trang` chỉ dựa vào đồng hồ hệ thống:** Luôn đọc nguyên giá trị `tinh_trang`, `het_hieu_luc_tu`, `xac_minh.hieu_luc_da_doi_chieu` và `quan_he_nguoc` từ `dist/registry.json` (theo [[concepts/doc-tinh-trang-hieu-luc]]). Đối với `08/2023/TT-BCT` (`HET_HIEU_LUC_MOT_PHAN`, đã gỡ `het_hieu_luc_tu` cấp văn bản từ `01/01/2027` sau khi bỏ 5 dòng Mục III Phụ lục I hết chuyển tiếp ngày `31/12/2026`), chỉ còn **Phụ lục III và Phụ lục V** (đúng `27` dòng trong `danh-muc/08-2023-tt-bct.csv`) **vẫn đang có hiệu lực** (Phụ lục II đã chuyển sang `41/2026/TT-BCT`, Phụ lục IV chuyển sang `43/2023/TT-BCT`).
2. **Hiển thị cặp chuyển giao khi đã có văn bản kế nhiệm:** Khi tra `11/2018/TT-BTTTT`, Cổng MCP trả đồng thời văn bản chuyển tiếp (có hiệu lực đến `2026-12-31`); đồng thời đọc trường `quan_he_nguoc.bi_thay_the_boi` để hiển thị văn bản thay thế là `63/2026/TT-BKHCN` (có hiệu lực từ `2027-01-01`).
3. **Bắt buộc cảnh báo điểm mù khi văn bản đã hết hiệu lực chưa có văn bản thay thế:** Với `204/2025/QH15` (hết hiệu lực từ `01/01/2027`), `174/2025/NĐ-CP` (hết hiệu lực từ `01/01/2027`), `43/2026/NQ-CP` (hết hiệu lực từ `01/01/2027`), `173/2018/TT-BQP` (hết hiệu lực từ `01/01/2027`) và `12/2018/TT-BCT` / `08/2023/TT-BCT` phần thiết bị y tế cũ, Cổng MCP phải hiển thị trạng thái `HET_HIEU_LUC` và dẫn sang văn bản nối tiếp hiện hành (như `54/2026/NQ-CP` cho xăng dầu, Mục II.7 Phụ lục I `292/2026/NĐ-CP` cho thiết bị y tế cũ) cùng URL nguồn bậc A (`nguon_a`).
4. **Cẩn trọng khi dùng `tom_tat_nhap`:** Trong nhóm văn bản lịch sử trước đây, `174/2025/NĐ-CP` (đã hết hiệu lực từ `01/01/2027`) và `11/2018/TT-BTTTT` (đã hết hiệu lực từ `01/01/2027`) có thêm tệp `data/doc-hieu/*.dieu.jsonl` (`TOM_TAT_NHAP`, `da_soat: false`); Cổng MCP chỉ được trích dẫn nguyên văn từ tầng `NGUYEN_VAN_NGUON_A` (`08/2023/TT-BCT`, `11/2018/TT-BTTTT`, `72/2026/NĐ-CP`, `19/2026/QH16`, `292/2026/NĐ-CP`, `28/2026/NĐ-CP`, `181/2025/NĐ-CP`).

### 7. Nhóm văn bản chính thức CÓ hiệu lực từ `01/01/2027` (`CON_HIEU_LUC`)

Song song với nhóm văn bản vừa hết hiệu lực, sổ đăng ký đã cắt chuyển **các văn bản mới sang trạng thái `CON_HIEU_LUC` từ ngày `01/01/2027`** (`NGUON_A`, `hieu_luc_da_doi_chieu: true`, tiếp sau `1828/QĐ-CHQ`, `49/2026/TT-BNNMT` từ `15/12/2026`):

| Văn bản | Cơ quan / Ban hành | Hiệu lực từ | Tác động nghiệp vụ XNK |
|---|---|---|---|
| [[sources/154-2026-tt-btc]] (`154/2026/TT-BTC`) | `BTC` (`15/10/2026`) | `2027-01-01` | Sửa đổi, bổ sung Điều 4, 5, 6, 7 và thay Phụ lục I–III của `80/2019/TT-BTC` về thủ tục hải quan, thuế thương mại biên giới: điện tử hoá tờ khai cư dân biên giới, bỏ bảng kê mua gom cũ `BK-MGHCDBG 2019/HQVN` (khai số tờ khai cư dân tại ô vận đơn), miễn thủ tục mua gom khi đã hoàn thành đủ nghĩa vụ thuế/KTCL (phải lập hoá đơn điện tử khi lưu thông nội địa), mở rộng thanh toán điện tử và cập nhật tên cơ quan mới (`Cục Hải quan`, `Hải quan khu vực`, `Hải quan cửa khẩu`). |
| [[sources/372-2026-nd-cp]] (`372/2026/NĐ-CP`) | `CP` (`29/09/2026`) | `2027-01-01` | Quy định Nền tảng quốc gia về định danh, xác thực và truy xuất nguồn gốc (`VnUID`) và mã `UID` (GS1 Digital Link / W3C `DID` / TCVN 13274:2020): **bắt buộc** đối với **hàng hóa mức độ rủi ro cao** theo `37/2026/NĐ-CP` (gồm dữ liệu chủ chuẩn hóa mã HS, sự kiện trọng yếu thông quan/hóa đơn, số hóa C/O và chứng nhận chất lượng thành chứng chỉ số), khuyến khích tự nguyện với rủi ro trung bình/thấp & hàng XK, loại trừ TNTX/quá cảnh/chuyển khẩu/kho ngoại quan; chuyển tiếp kết nối tối đa `06` tháng từ khi công bố Nền tảng đủ điều kiện. |
| [[sources/54-2026-nq-cp]] (`54/2026/NQ-CP`) | `CP` (`31/12/2026`) | `2027-01-01` | Nối tiếp sau `43/2026/NQ-CP` (hết hiệu lực từ `01/01/2027`): kéo dài `72/2026/NĐ-CP`, `25/2026/NQ-CP` (MFN) và Điều 1 `19/2026/QH16` (BVMT `0 đ/lít`) đến hết `31/03/2027`; không kéo dài Điều 2 `19/2026/QH16` (GTGT thực hiện theo `48/2024/QH15` sửa đổi từ `01/01/2027`); khẳng định `45/2026/NQ-CP` đến `31/03/2027`. |
| [[sources/63-2026-tt-bkhcn]] (`63/2026/TT-BKHCN`) | `BKHCN` (`27/10/2026`) | `2027-01-01` | Thay thế toàn bộ `11/2018/TT-BTTTT` về Danh mục sản phẩm công nghệ số đã qua sử dụng cấm nhập khẩu kèm mã HS theo `292/2026/NĐ-CP` (chuẩn hóa `37` dòng lá trong `danh-muc/63-2026-tt-bkhcn.csv` theo `31/2022/TT-BTC`, bỏ mã `8443.32.49`), bổ sung **ngoại lệ mới** cho máy móc/dây chuyền phục vụ dự án sản xuất, đóng gói, kiểm thử **vi mạch bán dẫn** hoặc đào tạo, R&D công nghệ số (điểm e khoản 2 Điều 2) và chuyển tiếp giấy phép đã cấp trước `01/01/2027` (khoản 3 Điều 3). |
| [[sources/52-2026-tt-bnnmt]] (`52/2026/TT-BNNMT`) | `BNNMT` (`16/11/2026`) | `2027-01-01` | Hợp nhất toàn diện quy định kiểm dịch động vật, sản phẩm động vật trên cạn, thủy sản và thẻ kiểm dịch viên (thay thế `11/2016/TT-BNNPTNT`, `01/2026/TT-BNNMT`, `03/2026/TT-BNNMT` — đã hết hiệu lực từ `01/01/2027`). |
| [[sources/71-2026-tt-bkhcn]] (`71/2026/TT-BKHCN`) | `BKHCN` (`15/11/2026`) | `2027-01-01` | Thay thế `26/2025/TT-BKHCN` về nhập khẩu đặc dụng và gia công sản phẩm công nghệ số đã qua sử dụng cấm NK. |
| [[sources/45-2026-tt-byt]] (`45/2026/TT-BYT`) | `BYT` (`01/11/2026`) | `2027-01-01` | Sửa đổi, bổ sung `28/2025/TT-BYT` về Thực hành tốt sản xuất thuốc, nguyên liệu làm thuốc (liên quan cấp phép nhập khẩu nguyên liệu làm thuốc). |
| [[sources/21-2026-qh16]] (`21/2026/QH16`) | `QH` (`24/08/2026`) | `2027-01-01` | Luật sửa đổi 10 luật về nông nghiệp & môi trường (bao gồm Luật Trồng trọt, Luật BV&KDTV, Luật Chăn nuôi, Luật Thú y, Luật Thủy sản). |

Bổ sung mốc kế tiếp **`01/03/2027`** (**2 văn bản `CHUA_CO_HIEU_LUC`** đã có trong sổ đăng ký & `wiki/sources/`):

| Văn bản (`wiki/sources/`) | Cơ quan / Ban hành | Hiệu lực từ | Tác động nghiệp vụ XNK từ `01/03/2027` |
|---|---|---|---|
| [[sources/11-2026-qh16]] (`11/2026/QH16`) | `QH` (`23/08/2026`) | `2027-03-01` | Luật sửa đổi, bổ sung một số điều của Luật Hải quan `54/2014/QH13` (`NGUON_A`, `hieu_luc_da_doi_chieu: true`). |
| [[sources/417-2026-nd-cp]] (`417/2026/NĐ-CP`) | `CP` (`20/11/2026`) | `2027-03-01` | Quản lý hải quan đối với hàng hóa XNK qua nền tảng thương mại điện tử và quy định miễn thuế NK đối với đơn hàng TMĐT trị giá từ `1` triệu đồng trở xuống (Điều 12). |

### 8. Kịch bản cắt chuyển trạng thái sổ đăng ký (`registry/van-ban/`) tại mốc `31/12/2026` – `01/01/2027`

Do cổng kiểm tự động `tools/kiem-tra.mjs` chặn việc đặt `tinh_trang: HET_HIEU_LUC` khi `het_hieu_luc_tu > today` (và chặn giữ `CON_HIEU_LUC` khi `het_hieu_luc_tu <= today`), việc cập nhật sổ đăng ký được chia thành **2 pha rõ ràng** và được tự động hóa an toàn bằng công cụ **`npm run chuyen-hieu-luc`** (`tools/chuyen-hieu-luc.mjs`, mặc định dry-run):

1. **Pha chuẩn bị trước `31/12/2026`:** Hoàn tất toàn bộ `wiki/sources/`, đồng bộ `wiki/concepts/`, `wiki/summary/` và canh Công báo mỗi kỳ (nếu có văn bản nối tiếp như `54/2026/NQ-CP` thì nạp toàn văn bậc A và gắn `quan_he`).
2. **Pha cắt chuyển đã hoàn tất đúng hạn (`01/01/2027`):**
   - Bước 1: Chạy `npm run chuyen-hieu-luc -- --ngay 2027-01-01 --ghi` để cắt chuyển `18` văn bản `CON_HIEU_LUC`/`CHUA_CO_HIEU_LUC` đúng hạn.
   - Bước 2: Soát tay 2 tệp `HET_HIEU_LUC_MOT_PHAN` (`12-2018-tt-bct.yaml` → `HET_HIEU_LUC`; `08-2023-tt-bct.yaml` → giữ `HET_HIEU_LUC_MOT_PHAN`, gỡ `het_hieu_luc_tu: '2026-12-31'` và cắt 5 dòng `9018–9022` khỏi `danh-muc/08-2023-tt-bct.csv` còn `27` dòng).
   - Bước 3: Cập nhật `wiki/`, `eval/`, dựng lại `dist/` + `bit768` và kiểm qua `npm run kiem-tra && npm run diem-mu && npm test`.

| Tệp `registry/van-ban/` | Trạng thái từ `01/01/2027` | Kết quả cắt chuyển thực tế ngày `01/01/2027` | Lý do & kiểm chứng `kiem-tra.mjs` |
|---|---|---|---|
| `11-2018-tt-btttt.yaml` | `HET_HIEU_LUC` (`het_hieu_luc_tu: '2027-01-01'`) | Đã đổi `tinh_trang: HET_HIEU_LUC` | Bị `63/2026/TT-BKHCN` thay thế từ `2027-01-01` |
| `12-2018-tt-bct.yaml` | `HET_HIEU_LUC` (`het_hieu_luc_tu: '2027-01-01'`) | Đã đổi `tinh_trang: HET_HIEU_LUC` | Phần chính đã bị `48/2026/TT-BCT` bãi bỏ từ `05/09/2026`; phần chuyển tiếp duy nhất còn lại (Phụ lục I thiết bị y tế cũ theo khoản 3 Điều 21 `48/2026/TT-BCT`) kết thúc hết `31/12/2026` |
| `08-2023-tt-bct.yaml` | `HET_HIEU_LUC_MOT_PHAN` (đã bỏ `het_hieu_luc_tu`) | Đã giữ `tinh_trang: HET_HIEU_LUC_MOT_PHAN`, gỡ `het_hieu_luc_tu: '2026-12-31'`, cắt `9018–9022` trong CSV còn `27` dòng | Phần chuyển tiếp thiết bị y tế cũ tại Phụ lục I kết thúc hết `31/12/2026` (Phụ lục II đã do `41/2026/TT-BCT` bãi bỏ từ `05/09/2026`, Phụ lục IV do `43/2023/TT-BCT` bãi bỏ từ `12/02/2024`); chỉ **Điều 2 (Phụ lục III & Phụ lục V sửa `41/2019/TT-BCT`)** **vẫn đang `CON_HIEU_LUC`** |
| `173-2018-tt-bqp.yaml` | Đã hết hiệu lực (`HET_HIEU_LUC`, `het_hieu_luc_tu: '2027-01-01'`) | Hết thời hạn chuyển tiếp văn bản hướng dẫn `69/2018/NĐ-CP` theo khoản 4 Điều 64 `292/2026/NĐ-CP` |
| `204-2025-qh15.yaml` | Đã hết hiệu lực (`HET_HIEU_LUC`, `het_hieu_luc_tu: '2027-01-01'`) | Hết thời hạn thi hành theo Điều 2 `204/2025/QH15` (hết hiệu lực từ `01/01/2027`) |
| `174-2025-nd-cp.yaml` | Đã hết hiệu lực (`HET_HIEU_LUC`, `het_hieu_luc_tu: '2027-01-01'`) | Hết thời hạn thi hành theo khoản 1 Điều 2 `174/2025/NĐ-CP` (hết hiệu lực từ `01/01/2027`) |
| `43-2026-nq-cp.yaml` | Đã hết hiệu lực (`HET_HIEU_LUC`, `het_hieu_luc_tu: '2027-01-01'`) | Hết thời hạn kéo dài quý IV/2026 theo khoản 1 Điều 3 `43/2026/NQ-CP` (hết hiệu lực từ `01/01/2027`); được `54/2026/NQ-CP` nối tiếp từ `01/01/2027` |
| `72-2026-nd-cp.yaml`, `25-2026-nq-cp.yaml` | Giữ `CON_HIEU_LUC` (`het_hieu_luc_tu: '2027-04-01'`) | Đã được Điều 1 `54/2026/NQ-CP` kéo dài đến hết `31/03/2027`; hết hạn mới quay về `26/2023/NĐ-CP` |
| `54-2026-nq-cp.yaml`, `63-2026-tt-bkhcn.yaml`, `154-2026-tt-btc.yaml`, `372-2026-nd-cp.yaml`, `52-2026-tt-bnnmt.yaml`, `71-2026-tt-bkhcn.yaml`, `45-2026-tt-byt.yaml`, `21-2026-qh16.yaml` | Đã cắt sang `CON_HIEU_LUC` từ `2027-01-01` | Kích hoạt đúng hiệu lực từ `01/01/2027` |
| `03-2026-tt-bct.yaml`, `56-2026-nd-cp.yaml` | Đã hết hiệu lực (`HET_HIEU_LUC`, `het_hieu_luc_tu: '2027-01-01'`) | Kết thúc giai đoạn áp dụng năm `2026` (`31/12/2026`) đối với hạn ngạch muối/trứng gia cầm `03/2026/TT-BCT` và Biểu thuế song phương VN – Campuchia `56/2026/NĐ-CP` |

## Sources covered

- **Nhóm 8 văn bản cắt chuyển từ `31/12/2026` – `01/01/2027` (đã có đủ 8/8 trang `wiki/sources/`):**
  - [[sources/204-2025-qh15]] (`204/2025/QH15`) & [[sources/174-2025-nd-cp]] (`174/2025/NĐ-CP`) — nhóm giảm thuế GTGT `8%` giai đoạn `01/07/2025 – 31/12/2026` (**đã hết hiệu lực từ `01/01/2027`**).
  - [[sources/72-2026-nd-cp]] (`72/2026/NĐ-CP`, gia hạn đến hết `31/03/2027`), [[sources/25-2026-nq-cp]] (`25/2026/NQ-CP`, gia hạn đến hết `31/03/2027`), [[sources/54-2026-nq-cp]] (`54/2026/NQ-CP`, `CON_HIEU_LUC` từ `01/01/2027`) & [[sources/43-2026-nq-cp]] (`43/2026/NQ-CP`, hết hiệu lực từ `01/01/2027`) — nhóm ưu đãi thuế xăng, dầu (kèm [[sources/34-2026-nq-cp]] Q3/2026 đã hết hiệu lực từ `01/10/2026`, [[sources/45-2026-nq-cp]] TTĐB xăng `0%` đến `31/03/2027`, [[sources/19-2026-qh16]] `19/2026/QH16`, [[sources/26-2023-nd-cp]] `26/2023/NĐ-CP`, [[sources/80-2023-nd-cp]] `80/2023/NĐ-CP`).
  - [[sources/11-2018-tt-btttt]] (`11/2018/TT-BTTTT`, đã hết hiệu lực từ `01/01/2027`) — thay thế bởi [[sources/63-2026-tt-bkhcn]] (`63/2026/TT-BKHCN`, `CON_HIEU_LUC` từ `01/01/2027`).
  - [[sources/12-2018-tt-bct]] (`12/2018/TT-BCT`, `HET_HIEU_LUC` từ `01/01/2027`) & [[sources/08-2023-tt-bct]] (`08/2023/TT-BCT`, giữ `HET_HIEU_LUC_MOT_PHAN` cho PL III & V) — kết thúc chuyển tiếp thiết bị y tế cũ ngày `31/12/2026`, kèm [[sources/48-2026-tt-bct]] (`48/2026/TT-BCT`), `registry/van-ban/98-2021-nd-cp.yaml` (`98/2021/NĐ-CP`), [[sources/07-2023-nd-cp]] (`07/2023/NĐ-CP`).
  - [[sources/173-2018-tt-bqp]] (`173/2018/TT-BQP`, **đã hết hiệu lực từ `01/01/2027`**) — gắn hết thời hạn chuyển tiếp của [[sources/292-2026-nd-cp]] (`292/2026/NĐ-CP`, thay thế văn bản lịch sử đã hết hiệu lực `69/2018/NĐ-CP`).
- **Văn bản hiệu lực từ `01/01/2027` & `01/03/2027`:**
  - [[sources/154-2026-tt-btc]] (`154/2026/TT-BTC`, sửa đổi `80/2019/TT-BTC`, kèm [[sources/14-2018-nd-cp]], [[sources/122-2024-nd-cp]], [[sources/34-2025-tt-bct]]).
  - [[sources/372-2026-nd-cp]] (`372/2026/NĐ-CP`, gắn với [[sources/37-2026-nd-cp]]).
  - [[sources/63-2026-tt-bkhcn]] (`63/2026/TT-BKHCN`, thay thế [[sources/11-2018-tt-btttt]] từ `01/01/2027`).
  - [[sources/11-2026-qh16]] (`11/2026/QH16`, hiệu lực `01/03/2027`) & [[sources/417-2026-nd-cp]] (`417/2026/NĐ-CP`, hiệu lực `01/03/2027`).
- **Văn bản khung & hóa chất liên quan mốc `31/12/2026`:** [[sources/181-2025-nd-cp]] (`181/2025/NĐ-CP`), [[sources/28-2026-nd-cp]] (`28/2026/NĐ-CP`), [[sources/26-2026-nd-cp]] (`26/2026/NĐ-CP`), `registry/van-ban/25-2026-nd-cp.yaml` (`25/2026/NĐ-CP`), `registry/van-ban/31-2022-tt-btc.yaml` (`31/2022/TT-BTC`).

## Key concepts

- [[summary/khung-thu-tuc-hai-quan]]
- [[concepts/thue-gtgt-hang-nhap-khau]]
- [[concepts/hang-cu-cam-nhap-khau]]
- [[concepts/doc-tinh-trang-hieu-luc]]
- [[concepts/co-quan-tiep-nhan-sau-sap-nhap]]
- [[concepts/hoa-chat-tien-chat-cas-xnk]]

## Open questions

- Quốc hội và Chính phủ có ban hành nghị quyết mới về giảm thuế GTGT `8%` (sau khi `204/2025/QH15` và `174/2025/NĐ-CP` đã hết hiệu lực từ `01/01/2027`) hay tiếp tục gia hạn ưu đãi thuế xăng dầu (`54/2026/NQ-CP` nối tiếp MFN và BVMT đến `31/03/2027`) hay không?
- Bộ Y tế (theo thẩm quyền Phụ lục I `292/2026/NĐ-CP`) và Bộ Công Thương sẽ ban hành văn bản hướng dẫn chi tiết mã HS nào đối với **thiết bị y tế đã qua sử dụng** sau khi chuyển tiếp tại Điều 21 khoản 3 `48/2026/TT-BCT` kết thúc ngày `31/12/2026`?
- Bộ Quốc phòng có ban hành Thông tư mới thay thế danh mục hàng hóa cấm XK/NK (sau khi `173/2018/TT-BQP` đã hết hiệu lực từ `01/01/2027`) theo Điều 9 khoản 1 `292/2026/NĐ-CP` hay không?

## Notes

- Rà soát cắt chuyển trạng thái `01/01/2027` trên `registry/van-ban/*.yaml`, `danh-muc/08-2023-tt-bct.csv` và `node tools/diem-mu.mjs` (sau giai đoạn theo dõi Công báo tháng 11–12/2026 khi các văn bản như `204/2025/QH15`, `174/2025/NĐ-CP`, `43/2026/NQ-CP`, `72/2026/NĐ-CP` gia hạn, `173/2018/TT-BQP` hết hiệu lực và phần chuyển tiếp thiết bị y tế cũ của `12/2018/TT-BCT` / `08/2023/TT-BCT` kết thúc).
- Trong sổ hiện có các văn bản lịch sử liên quan đã `HET_HIEU_LUC` được nêu rõ ngữ cảnh thay thế/bãi bỏ: `69/2018/NĐ-CP` (đã hết hiệu lực từ `05/09/2026`, bị thay thế bởi `292/2026/NĐ-CP`), `40/2017/TT-BQP` (đã hết hiệu lực từ `01/01/2019`, bị thay thế bởi `173/2018/TT-BQP` nay cũng đã hết hiệu lực từ `01/01/2027`), `04/2014/TT-BCT` / `11/2017/TT-BCT` / `49/2015/TT-BCT` (đã hết hiệu lực từ `15/06/2018`, bị bãi bỏ bởi `12/2018/TT-BCT`). *(Ghi chú đối chiếu kỹ thuật: căn cứ mới thay thế `69/2018/NĐ-CP` là `292/2026/NĐ-CP`.)*

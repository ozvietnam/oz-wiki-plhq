---
id: hang-cu-cam-nhap-khau
title: "Hàng tiêu dùng, phương tiện, thiết bị CNTT và thiết bị y tế đã qua sử dụng cấm nhập khẩu"
type: concept
created: 2026-10-09
updated: 2027-01-01
key_sources:
  - 292-2026-nd-cp
  - 48-2026-tt-bct
  - 12-2018-tt-bct
  - 08-2023-tt-bct
  - 11-2018-tt-btttt
  - 63-2026-tt-bkhcn
related_concepts:
  - han-ngach-thue-quan
  - doc-tinh-trang-hieu-luc
  - co-quan-tiep-nhan-sau-sap-nhap
confidence: high
tags:
  - bct
  - bkhcn
  - hang-cu
  - cam-nhap-khau
  - sap-het-hieu-luc
---

## Definition

Chế độ **cấm nhập khẩu hàng hóa đã qua sử dụng** vào Việt Nam được thiết lập trên nền Luật Quản lý ngoại thương `05/2017/QH14` và Nghị định `292/2026/NĐ-CP` (có hiệu lực từ `05/09/2026`, thay thế văn bản lịch sử đã hết hiệu lực `69/2018/NĐ-CP`). Theo khoản 2 Điều 5 và Phụ lục I `292/2026/NĐ-CP`, các Bộ, cơ quan ngang Bộ công bố chi tiết Danh mục hàng hóa đã qua sử dụng cấm nhập khẩu kèm theo mã số HS thuộc phạm vi quản lý chuyên ngành; đồng thời khoản 4 Điều 64 `292/2026/NĐ-CP` cho phép các văn bản quy phạm pháp luật hướng dẫn `69/2018/NĐ-CP` tiếp tục thực hiện chuyển tiếp **đến hết ngày `31/12/2026`**.

Do lộ trình ban hành thông tư mới của từng Bộ khác nhau, tại mốc chuyển giao từ `31/12/2026` sang **`01/01/2027`**, danh mục hàng đã qua sử dụng cấm nhập khẩu chia làm **3 nhóm văn bản tách biệt**:

1. **Hàng tiêu dùng và phương tiện đã qua sử dụng (thẩm quyền Bộ Công Thương):** Áp dụng chính thức theo **Phụ lục I `48/2026/TT-BCT`** từ ngày **`05/09/2026`** (`CON_HIEU_LUC`, không phải văn bản sắp hết hiệu lực).
2. **Thiết bị y tế đã qua sử dụng (`9018`–`9022`):** Trước đây áp dụng chuyển tiếp đến hết ngày **`31/12/2026`** theo khoản 3 Điều 21 `48/2026/TT-BCT` (Mục III Phụ lục I [[sources/12-2018-tt-bct|12/2018/TT-BCT]] — đã hết hiệu lực từ `01/01/2027` — sửa đổi bởi Phụ lục I `08/2023/TT-BCT`), từ `01/01/2027` quản lý theo pháp luật chuyên ngành y tế.
3. **Sản phẩm CNTT / công nghệ số đã qua sử dụng (thẩm quyền Bộ TT&TT → Bộ KH&CN):** Trước đây áp dụng `11/2018/TT-BTTTT` đến hết ngày **`31/12/2026`** (đã hết hiệu lực từ `01/01/2027`) và đã chuyển hoàn toàn sang **`63/2026/TT-BKHCN`** (`CON_HIEU_LUC`) kể từ ngày **`01/01/2027`**.

## Variants

| Nhóm hàng đã qua sử dụng | Văn bản lịch sử (đến `31/12/2026`) | Văn bản hiện hành từ `01/01/2027` | Quy mô mã HS & lưu ý nghiệp vụ |
|---|---|---|---|
| **1. Hàng tiêu dùng & phương tiện đã qua sử dụng** (thẩm quyền BCT) | `48/2026/TT-BCT` (Điều 4 & Phụ lục I, hiệu lực từ `05/09/2026`, `CON_HIEU_LUC`) | `48/2026/TT-BCT` (`CON_HIEU_LUC`) | `danh-muc/48-2026-tt-bct.csv` (260 dòng thuộc Phụ lục I: Mục I hàng tiêu dùng qua 35 Chương HS, bao gồm cả toàn bộ các Chương 46, 57, 58, 60, 61, 62, 64 trừ 64.06; Mục II phương tiện Chương 87 nhóm `87.11`, `87.12`, `87.14`) |
| **2. Thiết bị y tế đã qua sử dụng** (nhóm `9018`–`9022`) | Mục III Phụ lục I `12/2018/TT-BCT` (`HET_HIEU_LUC` từ `01/01/2027`) sửa đổi bởi Phụ lục I `08/2023/TT-BCT` (phần chuyển tiếp đã hết từ `01/01/2027`) | Quản lý theo pháp luật chuyên ngành y tế (Phụ lục I Mục II.7 `292/2026/NĐ-CP` giao Bộ Y tế; đến `01/01/2027` chưa có TT mới ban hành bảng mã HS thay riêng phần này) | Lưu ý: từ `01/01/2027`, **`12/2018/TT-BCT` đã `HET_HIEU_LUC` toàn phần**; còn `08/2023/TT-BCT` giữ **`HET_HIEU_LUC_MOT_PHAN`** chỉ cho **Phụ lục III** (thóc gạo XK) và **Phụ lục V** (máy móc thuốc lá — `27` dòng trong `danh-muc/08-2023-tt-bct.csv`), vì Phụ lục II đã chuyển sang `41/2026/TT-BCT` (`05/09/2026`) và Phụ lục IV sang `43/2023/TT-BCT` (`12/02/2024`) |
| **3. Sản phẩm CNTT / công nghệ số đã qua sử dụng** (thẩm quyền BTTTT → BKHCN) | `11/2018/TT-BTTTT` (đã hết hiệu lực từ `01/01/2027`, `het_hieu_luc_tu: 2027-01-01`, trước đây `danh-muc/11-2018-tt-btttt.csv` gồm 38 dòng lá / 186 mã HS) | `63/2026/TT-BKHCN` (`CON_HIEU_LUC` từ `2027-01-01`, thay thế `11/2018/TT-BTTTT`, `danh-muc/63-2026-tt-bkhcn.csv` gồm 37 dòng lá) | `63/2026/TT-BKHCN` chuẩn hóa mã HS theo `31/2022/TT-BTC` (bỏ mã `8443.32.49`), giữ cấm cả linh kiện/phụ tùng cũ và hàng tân trang (refurbished), nhưng bổ sung **ngoại lệ mới** cho dự án sản xuất, đóng gói, kiểm thử **vi mạch bán dẫn** hoặc đào tạo, R&D công nghệ số (điểm e khoản 2 Điều 2) và chuyển tiếp giấy phép đã cấp trước `01/01/2027` (khoản 3 Điều 3) |
| **4. Máy móc, thiết bị, dây chuyền công nghệ đã qua sử dụng** (nhập khẩu có điều kiện — tách biệt với danh mục cấm) | `18/2019/QĐ-TTg` (`CON_HIEU_LUC` từ `15/06/2019`, `NGUON_A`) | `18/2019/QĐ-TTg` (`CON_HIEU_LUC`) | Áp dụng cho máy móc, thiết bị đã qua sử dụng thuộc Chương `84` và Chương `85` **không** thuộc các danh mục cấm nhập khẩu: được phép nhập khẩu cho sản xuất khi tuổi thiết bị không quá `10 năm` (hoặc theo Phụ lục I của Quyết định) và đáp ứng quy chuẩn kỹ thuật/tiêu chuẩn G7, Hàn Quốc theo Điều 6 `18/2019/QĐ-TTg` |

## Key sources

- [[sources/292-2026-nd-cp]] — Nghị định `292/2026/NĐ-CP` quy định chi tiết một số điều và biện pháp thi hành Luật Quản lý ngoại thương `05/2017/QH14` (khoản 2 Điều 5, Phụ lục I và khoản 4 Điều 64 về chuyển tiếp đến `31/12/2026`).
- [[sources/48-2026-tt-bct]] — Thông tư `48/2026/TT-BCT` ngày 05/09/2026 của Bộ Công Thương (Điều 4, Phụ lục I danh mục hàng tiêu dùng và phương tiện đã qua sử dụng cấm nhập khẩu; Điều 20 bãi bỏ `12/2018/TT-BCT` và khoản 1 Điều 1 + Phụ lục I `08/2023/TT-BCT`; khoản 3 Điều 21 chuyển tiếp thiết bị y tế cũ đến hết `31/12/2026`).
- [[sources/12-2018-tt-bct]] (`HET_HIEU_LUC` từ `01/01/2027` sau khi kết thúc chuyển tiếp) & [[sources/08-2023-tt-bct]] (`HET_HIEU_LUC_MOT_PHAN`, từ `01/01/2027` chỉ còn Phụ lục III & V vì Phụ lục II chuyển sang `41/2026/TT-BCT`, Phụ lục IV sang `43/2023/TT-BCT`).
- [[sources/11-2018-tt-btttt]] (đã hết hiệu lực từ `01/01/2027`) & [[sources/63-2026-tt-bkhcn]] (`CON_HIEU_LUC` từ `01/01/2027`) — Cặp thông tư chuyển giao Danh mục sản phẩm CNTT / công nghệ số đã qua sử dụng cấm nhập khẩu.
- `registry/van-ban/18-2019-qd-ttg.yaml` (`18/2019/QĐ-TTg`) — Quyết định của Thủ tướng Chính phủ quy định việc nhập khẩu máy móc, thiết bị, dây chuyền công nghệ đã qua sử dụng.
- [[sources/66-2024-nd-cp]] — Hàng hóa tân trang theo cam kết EVFTA & UKVFTA (được phép nhập khẩu có Mã số tân trang và Giấy chứng nhận đủ điều kiện, không gộp với hàng đã qua sử dụng cấm nhập khẩu).

## Related concepts

- [[concepts/han-ngach-thue-quan]] — biện pháp quản lý hạn ngạch thuế quan nhập khẩu được quy định cùng trong `48/2026/TT-BCT` (Chương III và Phụ lục IV).
- [[concepts/doc-tinh-trang-hieu-luc]] — quy tắc phân biệt `12/2018/TT-BCT` (`HET_HIEU_LUC` từ `01/01/2027`) với `08/2023/TT-BCT` (`HET_HIEU_LUC_MOT_PHAN`, chỉ còn Phụ lục III & V sau `01/01/2027`).
- [[concepts/co-quan-tiep-nhan-sau-sap-nhap]] — chuyển giao thẩm quyền từ `BTTTT` sang `BKHCN` đối với danh mục sản phẩm công nghệ số đã qua sử dụng (`11/2018/TT-BTTTT` đã hết hiệu lực từ `01/01/2027`, thay thế bởi `63/2026/TT-BKHCN` từ `01/01/2027`).

## Mentioned in

- [[summary/van-ban-sap-het-hieu-luc-2026-2027]]

## Notes

Không phải tư vấn pháp lý. Khi kiểm tra một mặt hàng Chương `84`, `85` hoặc `90` đã qua sử dụng từ `01/01/2027`, cần kiểm tra lần lượt: (1) có nằm trong danh mục cấm nhập khẩu tại Phụ lục I `48/2026/TT-BCT` hoặc `63/2026/TT-BKHCN` (thay thế `11/2018/TT-BTTTT` đã hết hiệu lực từ `01/01/2027`), hay diện quản lý chuyên ngành Bộ Y tế theo Mục II.7 Phụ lục I `292/2026/NĐ-CP` (sau khi phần chuyển tiếp thiết bị y tế cũ `08/2023/TT-BCT` / `12/2018/TT-BCT` đã hết từ `01/01/2027`) không; (2) nếu không thuộc danh mục cấm, mới đối chiếu điều kiện tuổi thiết bị và giám định theo `18/2019/QĐ-TTg`.

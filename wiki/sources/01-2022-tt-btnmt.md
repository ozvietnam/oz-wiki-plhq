---
id: 01-2022-tt-btnmt
title: "Thông tư 01/2022/TT-BTNMT — Danh mục mã HS chất được kiểm soát (HFC, HCFC, Methyl bromide) thực hiện Nghị định thư Montreal"
type: source
created: "2026-12-27"
updated: "2026-12-27"
authors:
  - BTNMT
year: 2022
source_type: legal
importance: 4
provenance: replayable
confidence: high
tags:
  - thong-tu
  - btnmt
  - bnnmt
  - o-don
  - hfc
  - hcfc
  - han-ngach
  - ma-hs
  - het-hieu-luc-mot-phan
urls:
  - https://vupc.mae.gov.vn/bien-doi-khi-hau/4101/thong-tu-so-01-2022-tt-btnmt-ngay-07-01-2022-cua-bo-truong-bo-tai-nguyen-va-moi-truong-quy-dinh-chi-
  - https://vupc.mae.gov.vn/Data/files/01-2022-tt-btnmt.pdf
  - https://vupc.mae.gov.vn/Data/files/Ph%E1%BB%A5%20l%E1%BB%A5c_Th%C3%B4ng%20t%C6%B0%20h%C6%B0%E1%BB%9Bng%20d%E1%BA%ABn%20Lu%E1%BA%ADt%20BVMT%20v%E1%BB%81%20%C6%AFPBDKH_Signed.pdf
raw_paths:
  - raw/download/vupc.mae.gov.vn/01-2022-tt-btnmt.pdf
  - raw/ocr/01-2022-tt-btnmt.ocr.txt
  - raw/download/vupc.mae.gov.vn/01-2022-tt-btnmt-phu-luc.pdf
---

## Summary

**Thông tư số `01/2022/TT-BTNMT`** (ban hành và có hiệu lực từ ngày **07/01/2022**, Thứ trưởng Bộ TN&MT Lê Công Thành ký) gồm **21 Điều** và hệ thống Phụ lục quy định chi tiết [[sources/72-2020-qh14|Luật Bảo vệ môi trường 72/2020/QH14]] cùng [[sources/06-2022-nd-cp|Nghị định 06/2022/NĐ-CP]] về ứng phó với biến đổi khí hậu và bảo vệ tầng ô-dôn. Hiện văn bản ở trạng thái **hết hiệu lực một phần (`HET_HIEU_LUC_MOT_PHAN`, `NGUON_A`)**: [[sources/08-2025-tt-bnnmt|Thông tư 08/2025/TT-BNNMT]] (hiệu lực từ `01/08/2025`) đã bãi bỏ Điều 14, khoản 1 & 4 Điều 15, Phụ lục II, **Phụ lục III.1** và **Phụ lục III.4**, đồng thời cập nhật các điều về sử dụng chất được kiểm soát. **Phụ lục III.2** và **Phụ lục III.3** vẫn còn hiệu lực, cung cấp **bảng mã HS chi tiết cho HFC, HCFC và Methyl bromide** (`63` dòng / `30` mã HS duy nhất trong `danh-muc/01-2022-tt-btnmt.csv`).

## Điểm mấu chốt khi tra cứu mã HS & khai báo hải quan

1. **Tách rạch ròi phần còn hiệu lực (`01/2022`) và phần đã chuyển lên Nghị định (`119/2025`):**
   - **Chất & thiết bị CẤM sản xuất/nhập khẩu (`CAM_NHAP_KHAU`):** Phụ lục III.1 & III.4 cũ của Thông tư `01/2022/TT-BTNMT` đã bị [[sources/08-2025-tt-bnnmt|TT 08/2025/TT-BNNMT]] bãi bỏ từ `01/08/2025` và thay bằng **Danh mục số 01 Phụ lục VI** của [[sources/06-2022-nd-cp|NĐ 06/2022/NĐ-CP]] (do [[sources/119-2025-nd-cp|NĐ 119/2025/NĐ-CP]] bổ sung: `34` dòng / `18` mã HS trong `danh-muc/119-2025-nd-cp.csv`).
   - **Chất quản lý hạn ngạch/giấy phép còn hiệu lực (Phụ lục III.2 & III.3 TT `01/2022`):** Bao gồm **Methyl bromide** (`2903.61.00`, chỉ nhập để khử trùng & kiểm dịch), các chất **HCFC** (`2903.71–2903.79` như R22 `2903.71.00`, R123, R141, R142b, R225), các chất **HFC nguyên chất** (`2903.41–2903.49`, đặc biệt **`2903.45.00` — R-134/R-134a**, `2903.42.00` R-32, `2903.44.00` R-125/R-143/R-143a) và **hỗn hợp chứa HFC/HCFC** thuộc nhóm **`3827.31–3827.69`** (R-401A/B, R-404A, R-406A, R-407A/C/F/H, R-410A, R-417A, R-422D, R-507A, R-508B...).
2. **Nghĩa vụ ghi rõ tên chất khi thông quan (Điều 16 khoản 2–3):** Tổ chức xuất khẩu, nhập khẩu sản phẩm/thiết bị có chứa hoặc các chất được kiểm soát có **cùng mã HS** (như `2903.45.00` gồm cả HFC-134 và HFC-134a, hoặc hỗn hợp `3827`) bắt buộc phải **ghi rõ tên từng chất được kiểm soát** trên chứng từ khi làm thủ tục hải quan.
3. **Thủ tục hạn ngạch & đăng ký sử dụng hiện hành:** Áp dụng theo Điều 24, 26 [[sources/06-2022-nd-cp|NĐ 06/2022/NĐ-CP]] đã được đơn giản hóa tại [[sources/83-2026-nd-cp|NĐ 83/2026/NĐ-CP]] và lộ trình GWP mới tại [[sources/08-2025-tt-bnnmt|TT 08/2025/TT-BNNMT]].

## Liên kết nội bộ

- [[sources/72-2020-qh14]]
- [[sources/06-2022-nd-cp]]
- [[sources/119-2025-nd-cp]]
- [[sources/08-2025-tt-bnnmt]] — Sửa đổi Điều 16–18 và bãi bỏ Phụ lục III.1, III.4 từ `01/08/2025`
- [[sources/83-2026-nd-cp]] — Đơn giản hóa thủ tục đăng ký và phân bổ hạn ngạch

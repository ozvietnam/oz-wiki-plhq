---
id: thue-gtgt-hang-nhap-khau
title: "Thuế GTGT hàng nhập khẩu (chính sách 8% / 10%)"
type: concept
created: 2026-10-04
updated: 2027-01-01
key_sources:
  - 204-2025-qh15
  - 174-2025-nd-cp
  - 181-2025-nd-cp
related_concepts:
  - thu-tuc-hai-quan-xnk
  - phan-loai-ma-hs
  - doc-tinh-trang-hieu-luc
  - thue-bao-ve-moi-truong-hang-nhap-khau
confidence: high
tags: [thue, gtgt, sap-het-hieu-luc]
---

## Definition

Thuế giá trị gia tăng (GTGT) khâu nhập khẩu là khoản thuế nội địa thu khi hàng hóa nhập khẩu, nằm trên nhánh sổ `thue/thue-noi-dia-khau-nk`. Trong giai đoạn trước đây từ **`01/07/2025` đến hết ngày `31/12/2026`**, chính sách **giảm 2% thuế suất thuế GTGT (từ `10%` xuống `8%`)** được quy định tại Nghị quyết `204/2025/QH15` của Quốc hội và hướng dẫn chi tiết tại Nghị định `174/2025/NĐ-CP` của Chính phủ (cả hai văn bản đều **đã hết hiệu lực từ `01/01/2027`**, `HET_HIEU_LUC`, đã xác minh `NGUON_A` kèm toàn văn PDF ký số và điều khoản gốc).

Chính sách giảm thuế GTGT xuống `8%` nêu trên (áp dụng đến hết `31/12/2026`; đã hết hiệu lực từ `01/01/2027` nếu chưa có văn bản gia hạn mới) được áp dụng thống nhất tại các khâu **nhập khẩu, sản xuất, gia công và kinh doanh thương mại** đối với các nhóm hàng hóa, dịch vụ đang áp dụng mức thuế suất `10%`, **trừ** các nhóm hàng hóa, dịch vụ bị loại trừ tại Phụ lục I và Phụ lục II ban hành kèm theo `174/2025/NĐ-CP` (**đã hết hiệu lực từ `01/01/2027`**).

## Variants

| Điểm nghiệp vụ | Quy định theo sổ đăng ký & toàn văn bậc A |
|---|---|
| Văn bản gốc cấp Quốc hội (`HET_HIEU_LUC`) | `204/2025/QH15` (hiệu lực `2025-07-01` đến hết `31/12/2026`, **đã hết hiệu lực từ `01/01/2027`**, `NGUON_A`) — trước đây giảm 2% thuế suất GTGT cho nhóm hàng chịu thuế `10%` theo khoản 3 Điều 9 Luật Thuế giá trị gia tăng năm 2024 |
| Nghị định hướng dẫn & danh mục loại trừ (`HET_HIEU_LUC`) | `174/2025/NĐ-CP` (hiệu lực `2025-07-01` đến hết `31/12/2026`, **đã hết hiệu lực từ `01/01/2027`**, `NGUON_A`, 3 điều + 3 phụ lục, 56 trang PDF) |
| Nhóm KHÔNG được giảm (trước `01/01/2027`) | **Phụ lục I** (viễn thông, hoạt động tài chính, ngân hàng, chứng khoán, bảo hiểm, kinh doanh bất động sản, sản phẩm kim loại, sản phẩm khai khoáng trừ than) và **Phụ lục II** (hàng hóa, dịch vụ chịu thuế tiêu thụ đặc biệt, trừ xăng) |
| Điểm mở rộng giai đoạn `01/07/2025 – 31/12/2026` | Mặt hàng **than** (khâu khai thác và các khâu tiếp theo) và mặt hàng **xăng** thuộc diện chịu thuế suất `10%` được đưa vào diện giảm thuế GTGT xuống `8%` (áp dụng khi còn hiệu lực trước `01/01/2027`) |
| Thời điểm xác định thuế GTGT khâu NK | Theo khoản 2 Điều 15 `181/2025/NĐ-CP`, thời điểm xác định thuế GTGT đối với hàng hóa nhập khẩu là **thời điểm xác định thuế nhập khẩu** (ngày đăng ký tờ khai hải quan) |
| Chuyển giao từ `01/01/2027` | Cả `204/2025/QH15` và `174/2025/NĐ-CP` **đã hết hiệu lực từ `01/01/2027`** (`het_hieu_luc_tu: 2027-01-01`, `HET_HIEU_LUC`); trong sổ hiện chưa có văn bản gia hạn giảm thuế GTGT 8% cho năm 2027 nên áp dụng theo Luật Thuế GTGT `48/2024/QH15` sửa đổi & `181/2025/NĐ-CP` |
| Khung thuế XNK (tách biệt) | Luật `107/2016/QH13`, Nghị định `134/2016/NĐ-CP` (sửa đổi bởi `18/2021/NĐ-CP`), Biểu thuế XNK `26/2023/NĐ-CP` — nhánh `thue/luat-thue` và `thue/bieu-thue` |

**Không gộp:** Thuế xuất khẩu, thuế nhập khẩu (theo Luật `107/2016/QH13`) khác với thuế GTGT khâu nhập khẩu. Tra biểu thuế nhập khẩu ưu đãi không thay thế việc đối chiếu Phụ lục I, Phụ lục II của `174/2025/NĐ-CP` (lịch sử áp dụng đến hết `31/12/2026`, **đã hết hiệu lực từ `01/01/2027`**; riêng nhóm xăng, dầu trong quý IV/2026 áp dụng không kê khai, tính nộp theo `43/2026/NQ-CP` — đã hết hiệu lực từ `01/01/2027` — và `19/2026/QH16`; từ `01/01/2027` khoản 2 Điều 3 `54/2026/NQ-CP` đưa xăng, dầu diezel, dầu hỏa, dầu mazut và nhiên liệu bay về thực hiện theo Luật `48/2024/QH15` sửa đổi).

## Key sources

- [[sources/54-2026-nq-cp]] — Nghị quyết `54/2026/NQ-CP` ngày `31/12/2026` (`CON_HIEU_LUC` từ `01/01/2027`): không kéo dài Điều 2 `19/2026/QH16`, đưa thuế GTGT xăng, dầu diezel, dầu hỏa, dầu mazut và nhiên liệu bay thực hiện theo Luật `48/2024/QH15` sửa đổi từ `01/01/2027`.
- [[sources/204-2025-qh15]] — Nghị quyết `204/2025/QH15` ngày 17/06/2025 của Quốc hội về giảm thuế giá trị gia tăng (**đã hết hiệu lực từ `01/01/2027`**, chỉ áp dụng `01/07/2025 – 31/12/2026`).
- [[sources/174-2025-nd-cp]] — Nghị định `174/2025/NĐ-CP` ngày 30/06/2025 của Chính phủ quy định chính sách giảm thuế GTGT theo Nghị quyết `204/2025/QH15` (**đã hết hiệu lực từ `01/01/2027`**, kèm Phụ lục I, II mã HS loại trừ áp dụng giai đoạn `01/07/2025 – 31/12/2026`).
- [[sources/181-2025-nd-cp]] — Nghị định `181/2025/NĐ-CP` quy định chi tiết thi hành một số điều của Luật Thuế giá trị gia tăng năm 2024 (khoản 2 Điều 15 về thời điểm xác định thuế GTGT hàng nhập khẩu).
- [[sources/174-2024-qh15]] & [[sources/01-2025-qd-ttg]] — Mục 8 Nghị quyết `174/2024/QH15` (căn cứ giảm 2% GTGT giai đoạn `01/01–30/06/2025` theo [[sources/180-2024-nd-cp]] đã hết hiệu lực cuối ngày `30/06/2025` và chấm dứt miễn thuế GTGT chuyển phát nhanh tại [[sources/78-2010-qd-ttg]] đã bị bãi bỏ từ `18/02/2025`).

## Related concepts

- [[concepts/thu-tuc-hai-quan-xnk]] — thuế GTGT khâu nhập khẩu được kê khai, tính và thu cùng quy trình thông quan tờ khai hải quan.
- [[concepts/thue-bao-ve-moi-truong-hang-nhap-khau]] — thuế BVMT (nếu có) được cộng vào trị giá tính thuế GTGT hàng nhập khẩu theo khoản 2 Điều 5 `181/2025/NĐ-CP`.
- [[concepts/phan-loai-ma-hs]] — mã HS tại Phụ lục I, II của `174/2025/NĐ-CP` (trước đây có hiệu lực đến hết `31/12/2026`, **đã hết hiệu lực từ `01/01/2027`**) dùng để đối chiếu tờ khai giai đoạn trước chuyển giao năm.
- [[concepts/doc-tinh-trang-hieu-luc]] — nguyên tắc đọc trường `het_hieu_luc_tu: 2026-12-31` và cảnh báo chuyển giao năm.

## Mentioned in

- [[summary/khung-thu-tuc-hai-quan]]
- [[summary/van-ban-sap-het-hieu-luc-2026-2027]]

## Notes

Không phải tư vấn pháp lý. Wiki chỉ cung cấp căn cứ hiệu lực văn bản và điều khoản nguyên văn nguồn A; việc tra cứu biểu thuế chi tiết theo mã HS thuộc `hs-code-api`. Đối với các lô hàng nhập khẩu dự kiến cập cảng cuối tháng 12/2026 – đầu tháng 01/2027, xem hướng dẫn rà soát thời điểm mở tờ khai và kịch bản cắt chuyển trạng thái tại [[summary/van-ban-sap-het-hieu-luc-2026-2027]].

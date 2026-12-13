---
id: van-chuyen-trung-chuyen-qua-canh-hai-quan
title: Vận chuyển độc lập, trung chuyển, quá cảnh và cửa khẩu nhập hải quan
type: concept
created: 2026-12-13
updated: 2026-12-13
key_sources:
  - 54-2014-qh13
  - 05-2017-qh14
  - 08-2015-nd-cp
  - 167-2025-nd-cp
  - 292-2026-nd-cp
  - 38-2015-tt-btc
  - 121-2025-tt-btc
  - 31-2026-qd-ttg
  - 14-2018-nd-cp
  - 122-2024-nd-cp
  - 33-2025-tt-bct
  - 11-2015-tt-bct
related_concepts:
  - thu-tuc-tai-cua-khau-nhap
  - cua-khau-phu-loi-mo
  - hang-hoa-bien-gioi
  - thu-tuc-hai-quan-xnk
confidence: high
tags:
  - van-chuyen-hai-quan
  - qua-canh
  - trung-chuyen
  - cua-khau-nhap
  - bien-gioi
---

## Definition

Chế độ **vận chuyển hàng hóa chịu sự giám sát hải quan** (gồm vận chuyển độc lập `OLA` / chuyển cửa khẩu, quá cảnh và trung chuyển cảng biển) và quy tắc **cửa khẩu nhập bắt buộc / thương mại biên giới** xác định rõ hàng hóa được phép đi qua điểm thông quan nào, phải giữ nguyên niêm phong hải quan ra sao và thời hạn lưu giữ tối đa tại lãnh thổ Việt Nam trước khi xuất ra nước ngoài hoặc thông quan nhập khẩu. Đây là lớp tri thức pháp lý cốt lõi phục vụ tuyến vận tải xuyên biên giới (`oz-freight-api`) và bộ hồ sơ tuân thủ lô hàng (`ho-so-tuan-thu@1`).

## Phân biệt 3 chế độ vận chuyển chịu sự giám sát hải quan

| Chế độ | Phạm vi & tuyến đường | Thời hạn tối đa | Căn cứ hiện hành |
|---|---|---|---|
| **Vận chuyển độc lập (`OLA`) / Chuyển cửa khẩu** | Vận chuyển từ cửa khẩu nhập đến địa điểm làm thủ tục ngoài cửa khẩu, khu phi thuế quan, kho ngoại quan, CFS hoặc giữa các cảng/bến; khai Tờ khai vận chuyển độc lập mẫu số 07 + bản kê mẫu số 09 (và mẫu số 09b nếu đổi phương tiện/chặng) | Theo lịch trình vận chuyển đã đăng ký với cơ quan hải quan | [[sources/54-2014-qh13]] Điều 64–65; [[sources/38-2015-tt-btc]] & [[sources/121-2025-tt-btc]] Điều 50–51 |
| **Quá cảnh lãnh thổ Việt Nam** | Chỉ qua **cửa khẩu quốc tế** và đúng tuyến đường quá cảnh; làm thủ tục tại cửa khẩu nhập đầu tiên và cửa khẩu xuất cuối cùng; khai bổ sung các bản kê mẫu số 09, 10, 11 Phụ lục II. Hàng thuộc Danh mục cấm/tạm ngừng XNK phải có Giấy phép Bộ Công Thương; vũ khí/VLN/tiền chất thuốc nổ thực hiện theo Điều 26 NĐ `292/2026/NĐ-CP`; tuyến quá cảnh Trung Quốc tuân thủ [[sources/11-2015-tt-bct]] | Tối đa **30 ngày** kể từ ngày hoàn thành thủ tục tại cửa khẩu nhập (gia hạn tại Điều 47 Luật `05/2017/QH14` & Điều 27 NĐ `292/2026/NĐ-CP`) | [[sources/05-2017-qh14]] Điều 44–47; [[sources/292-2026-nd-cp]] Điều 25–28 (thay thế `69/2018/NĐ-CP`); [[sources/08-2015-nd-cp]] & [[sources/167-2025-nd-cp]] Điều 43; [[sources/38-2015-tt-btc]] & [[sources/121-2025-tt-btc]] Điều 51a |
| **Trung chuyển tại cảng biển** | Hàng vận chuyển đường biển từ nước ngoài vào bến cảng biển Việt Nam, sau đó xuất ra nước ngoài từ chính bến đó hoặc chuyển sang bến/cảng biển khác; **không tiêu thụ nội địa** | Không quá **30 ngày** kể từ ngày hoàn thành thủ tục tại cửa khẩu nhập (gia hạn khi hư hỏng, tổn thất có xác nhận hải quan) | [[sources/08-2015-nd-cp]] & [[sources/167-2025-nd-cp]] Điều 44; [[sources/121-2025-tt-btc]] Điều 51b |

## Ranh giới Cửa khẩu nhập bắt buộc (`31/2026/QĐ-TTg`) & Cửa khẩu phụ (`14/2018/NĐ-CP`)

1. **12 nhóm hàng nhạy cảm tại [[concepts/thu-tuc-tai-cua-khau-nhap|QĐ 31/2026/QĐ-TTg]]:** Bao gồm thuốc lá, rượu, bia, ô tô dưới 16 chỗ, máy bay/du thuyền, xăng động cơ/máy bay, điều hòa `<= 90.000 BTU`, bộ bài, giấy vàng mã, tiền chất thuốc nổ & vật liệu nổ, hàng QP-AN và hàng vùng dịch bệnh. Khi nhập khẩu đường bộ/đường sông, bắt buộc đi qua **cửa khẩu quốc tế hoặc cửa khẩu chính** — không được đi qua cửa khẩu phụ, lối mở biên giới và không được chuyển cửa khẩu về nội địa, trừ 11 ngoại lệ tại khoản 3 Điều 3 (như gia công/SXXK, DNCX, xây dựng nhà máy, bưu chính/chuyển phát nhanh theo [[sources/167-2025-nd-cp]], kho ngoại quan/khu phi thuế quan).
2. **Quy tắc vận đơn hỗn hợp (khoản 2 Điều 3 [[sources/31-2026-qd-ttg]]):** Nếu vận đơn gom cả hàng thuộc Phụ lục `31/2026/QĐ-TTg` và hàng thông thường thì **toàn bộ lô hàng trên vận đơn** phải làm thủ tục tại hải quan cửa khẩu nhập.
3. **Thương mại biên giới qua [[concepts/cua-khau-phu-loi-mo|cửa khẩu phụ, lối mở]]:** Chỉ áp dụng cho các nhóm nông sản, khoáng sản, nguyên liệu thuộc Phụ lục I [[sources/33-2025-tt-bct]] (sửa `01/2018/TT-BCT`) nằm ngoài khu kinh tế cửa khẩu; thương nhân bắt buộc thanh toán qua ngân hàng hoặc bù trừ (tiền mặt chỉ dành cho cư dân biên giới) và hàng phải đáp ứng tiêu chuẩn, truy xuất nguồn gốc theo [[sources/122-2024-nd-cp]]. Mọi lô hàng mua bán qua biên giới vẫn chịu đầy đủ kiểm dịch động thực vật/thủy sản/y tế và ATTP theo [[sources/14-2018-nd-cp]].

## Key sources

- [[sources/54-2014-qh13]] — Luật Hải quan (Điều 22, 61–66).
- [[sources/05-2017-qh14]] — Luật Quản lý ngoại thương (Điều 43–47 về chuyển khẩu, quá cảnh).
- [[sources/08-2015-nd-cp]] & [[sources/167-2025-nd-cp]] — Điều 4 (địa điểm làm thủ tục, CPN), Điều 43 (quá cảnh), Điều 44 (trung chuyển).
- [[sources/292-2026-nd-cp]] — Quy định chi tiết Luật QLNT thay thế NĐ `69/2018/NĐ-CP` (Điều 25–28 quá cảnh).
- [[sources/38-2015-tt-btc]] & [[sources/121-2025-tt-btc]] — Điều 50, 51, 51a, 51b thủ tục vận chuyển độc lập `OLA`, quá cảnh, trung chuyển.
- [[sources/31-2026-qd-ttg]] — Danh mục 12 nhóm hàng làm thủ tục tại cửa khẩu nhập từ `14/08/2026`.
- [[sources/14-2018-nd-cp]], [[sources/122-2024-nd-cp]], [[sources/33-2025-tt-bct]] — Khung thương mại biên giới và danh mục hàng hóa cửa khẩu phụ.
- [[sources/11-2015-tt-bct]] — Quy định quá cảnh hàng hóa của Cộng hòa nhân dân Trung Hoa qua lãnh thổ Việt Nam.

## Related concepts

- [[concepts/thu-tuc-tai-cua-khau-nhap]]
- [[concepts/cua-khau-phu-loi-mo]]
- [[concepts/hang-hoa-bien-gioi]]
- [[concepts/thu-tuc-hai-quan-xnk]]

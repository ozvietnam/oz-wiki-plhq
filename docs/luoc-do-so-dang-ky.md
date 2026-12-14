# Lược đồ sổ đăng ký văn bản

Mỗi văn bản là một tệp `registry/van-ban/<slug>.yaml`. Slug sinh từ số hiệu: chữ thường, bỏ dấu,
`/` → `-` (`08/2015/NĐ-CP` → `08-2015-nd-cp`); số hiệu không có năm (quyết định của bộ) thì thêm năm
ban hành (`1182/QĐ-BCT` → `1182-qd-bct-2021`). Tạo nhanh: `node tools/them-van-ban.mjs "<số hiệu>"`.

```yaml
so_hieu: 28/2026/TT-BCT          # bắt buộc — đúng như in trên văn bản
so_hieu_khac: []                 # tuỳ chọn — cách viết sai/biến thể hay gặp (vd lỗi gõ trong biểu thuế), để máy khác tra được
loai: THONG_TU                   # bắt buộc — xem danh sách dưới
loai_phan_loai: XAC_DINH_TRUOC   # tuỳ chọn — chỉ TB-TCHQ: XAC_DINH_TRUOC | KIEM_TRA_XAC_DINH_LAI | DINH_CHINH | CHUA_XAC_DINH
loai_phan_loai_can_cu: title_xac_dinh_truoc   # tuỳ chọn — căn cứ phân loại (không bịa; xem docs/luong-tb-tchq.md)
loai_phan_loai_ngay: 2026-10-14  # tuỳ chọn — ngày gắn loại
ten: "Danh mục ..."              # bắt buộc — nguyên văn trích yếu
co_quan: BCT                     # ký hiệu trong registry/co-quan.yaml
ngay_ban_hanh: 2026-06-01
hieu_luc_tu: 2026-07-17
het_hieu_luc_tu: 2027-01-01      # khi đã biết ngày hết hiệu lực (kể cả ngày trong tương lai)
tinh_trang: CON_HIEU_LUC         # bắt buộc — xem danh sách dưới
nhanh: [kiem-tra-chuyen-nganh/bct, kiem-tra-chuyen-nganh/an-toan-thuc-pham]   # nút trong cay-xnk.yaml
quan_he:                         # CHỈ ghi chiều đi: văn bản này tác động lên văn bản nào
  thay_the: [11/2022/TT-BCT]
  sua_doi: []
  bai_bo:
    - { so_hieu: 154/2018/NĐ-CP, pham_vi: "Điều 4", tu_ngay: 2026-07-01, can_cu: "Điều 97 khoản 2 điểm c" }
  tam_ngung: []
  huong_dan: [15/2018/NĐ-CP]     # văn bản gốc mà văn bản này quy định chi tiết / hướng dẫn
  hop_nhat: []                   # với văn bản hợp nhất (VBHN)
nguon:
  - { url: "https://congbao.chinhphu.vn/...", truy_cap: 2026-10-04 }
toan_van: raw/download/congbao.chinhphu.vn/28-2026-tt-bct.pdf
trich_dan_trong_bieu_thue: 249   # số mã HS trong biểu thuế dẫn văn bản này (nếu biết)
phu_luc_cua: 49/2026/TT-BXD      # tuỳ chọn — phụ lục tách riêng: số hiệu văn bản mẹ đã có danh_muc_hs (KHÔNG tạo CSV riêng)
danh_muc_thay_boi: 10/2022/TT-BTTTT   # tuỳ chọn — phụ lục danh mục đã bị văn bản khác thay toàn bộ (văn bản thay đã có danh_muc_hs thì không báo DANH_MUC_CHUA_TRICH)
danh_muc_khong_ma_hs: "Phụ lục chỉ quy định theo mô tả / mã CAS, không gắn mã HS..."   # tuỳ chọn — bản gốc bậc A không gắn mã HS (bắt buộc xac_minh.muc: NGUON_A, không khai cùng danh_muc_hs)
xac_minh:
  muc: NGUON_A                   # NGUON_A | NGUON_B | NGUON_THU_CAP | CHUA_XAC_MINH
  pham_vi: "số hiệu, tiêu đề, ngày"   # đã đối chiếu những gì
  hieu_luc_da_doi_chieu: true    # CHỈ true khi đã xem tình trạng hiệu lực trên nguồn bậc A
  ngay: 2026-10-04
  boi: ten-nguoi-hoac-agent
  canh_bao: "..."                # tuỳ chọn — nghi vấn về nguồn
  chan:                          # tuỳ chọn — tạm dừng săn đối chiếu (không săn lặp)
    ma: THIEU_PDF_A              # THIEU_PDF_A | THIEU_DIEU_THI_HANH_A | THIEU_BAI_TUONG_MINH | SO_HIEU_LECH | CHO_CONG_BO_A
    ngay: 2026-10-04             # ngày kết luận chặn
    viec_tiep: "Chờ PVTM đăng PDF; săn lại khi có tin mới"
  dieu_khoan:                    # tuỳ chọn — điều khoản nguyên văn bậc A ({ dieu >= 1, noi_dung, khoan?, diem?, trang_pdf?, sha256_pdf? })
    - dieu: 4
      khoan: 1
      noi_dung: "Một mặt hàng có một mã số duy nhất..."
  nguon_rieng_tu:                # tuỳ chọn — nguồn bản quyền do bên thứ ba (hs-code-api) giữ riêng, không nạp vào kho công khai
    wco_compendium: "hs-code-api (xử lý nội bộ, không nạp công khai)"
ghi_chu: "..."
tu_khoa: [banh-keo, attp]        # tuỳ chọn
```

**`xac_minh.chan`:** khi đã săn hết đường nguồn A khả thi mà vẫn chưa đặt `hieu_luc_da_doi_chieu: true`,
ghi chặn để điểm mù chuyển sang `HS_API_CHO_MO_CHAN` (Thấp) thay vì giữ `HS_API_UU_TIEN_DOI_CHIEU` (Cao).
Chạy `node tools/san-hieu-luc.mjs` để xem hàng đợi còn làm được. Xóa `chan` khi đã đối chiếu xong.

**`xac_minh.dieu_khoan`:** danh sách điều khoản có cấu trúc trích nguyên văn từ nguồn bậc A (ví dụ trong
`registry/van-ban/85-2026-tt-btc.yaml`, `19-2026-qh16.yaml`). Mỗi phần tử là object bắt buộc có `dieu`
(số nguyên `>= 1`) và `noi_dung` (chuỗi không rỗng), có thể kèm `khoan`, `diem`, `trang_pdf`, `sha256_pdf`;
`tools/kiem-tra.mjs` kiểm định dạng. Từ `1.5.0`, các điều khoản này được xuất vào tầng `NGUYEN_VAN_NGUON_A`
của `dist/dieu-khoan.json`.

**`xac_minh.nguon_rieng_tu`:** map `{ key: mô_tả }` (mỗi giá trị là chuỗi mô tả không rỗng; ví dụ
`wco_compendium`, `ahtn_sen` ở `85-2026-tt-btc.yaml`) đánh dấu tài liệu tham chiếu có bản quyền do
`hs-code-api` giữ riêng tư, không nạp vào kho công khai. Khi có khoá tương ứng, `tools/diem-mu.mjs` bỏ qua
điểm mù `THIEU_NGUON_WCO_COMPENDIUM` / `THIEU_NGUON_AHTN` (xem [SO-DO-HE-THONG.md](SO-DO-HE-THONG.md)).

**`loai`:** `HIEN_PHAP`, `LUAT`, `NGHI_QUYET`, `PHAP_LENH`, `NGHI_DINH`, `QUYET_DINH`, `THONG_TU`,
`THONG_TU_LIEN_TICH`, `CHI_THI`, `CONG_VAN`, `THONG_BAO`, `VAN_BAN_HOP_NHAT`, `DIEU_UOC`, `TIEU_CHUAN`, `KHAC`.

**`tinh_trang`:** `CON_HIEU_LUC`, `HET_HIEU_LUC`, `HET_HIEU_LUC_MOT_PHAN`, `TAM_NGUNG_HIEU_LUC`,
`CHUA_CO_HIEU_LUC`, `CHUA_XAC_MINH`.

**Quan hệ ngược** (`bi_thay_the_boi`, `bi_sua_doi_boi`, `bi_bai_bo_boi`, `bi_tam_ngung_boi`,
`duoc_huong_dan_boi`, `duoc_hop_nhat_boi`) **không ghi tay** — `tools/dung.mjs` tính và ghi vào
`dist/registry.json`.

**Kiểm tra tự động** (`node tools/kiem-tra.mjs`, chặn PR khi lỗi): trường bắt buộc, giá trị hợp lệ,
ngày đúng dạng và hợp lý so với tình trạng, nhánh có trong cây, cơ quan có trong danh sách, không trùng
số hiệu, không chu trình thay thế, `NGUON_A` / `hieu_luc_da_doi_chieu: true` phải có nguồn bậc A.

Giấy phép **CC BY 4.0** — chuỗi ghi nguồn chuẩn thống nhất theo W4 ([`docs/tich-hop.md`](tich-hop.md)):

> Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0, bản `phien_ban`). Đã rút gọn và đổi nhãn hiển thị.

## Lịch sử lược đồ (tệp máy)

`dist/*.json` mang `luoc_do_phien_ban` (semver, mọi tệp máy dùng chung một hằng
số `LUOC_DO_PHIEN_BAN` trong `tools/lib/registry.mjs`); `phien_ban` vẫn là ngày dựng. Bên đọc so **major**: lệch major thì từ
chối bản chụp và báo lỗi, thay vì trả sai tình trạng hiệu lực. Quy ước:

- Đổi **phá vỡ** — đổi tên/xoá trường, đổi nghĩa hoặc kiểu giá trị, đổi tên giá trị liệt kê
  (`tinh_trang`, `loai`…) — thì tăng **major**.
- Thêm trường mới hoặc giá trị liệt kê mới, không phá bên đọc — tăng **minor**. Giá trị liệt kê mới luôn
  được ghi dòng dưới đây để bên ánh xạ nhãn kịp cập nhật.

| Phiên bản | Ngày | Đổi gì |
|---|---|---|
| 1.0.0 | 2026-10-13 | Phiên bản đầu: cấu trúc như hiện tại; thêm `luoc_do_phien_ban` vào hai tệp máy (yêu cầu tích hợp [docs/yeu-cau/ozplugin.md](yeu-cau/ozplugin.md) W1) |
| 1.1.0 | 2026-10-13 | Thêm tệp mới `dist/hs-index-theo-ma.json` (nhóm mã HS → văn bản, đảo chiều của `hs-index.json`); cấu trúc hai tệp cũ không đổi — minor theo quy ước W1 |
| 1.2.0 | 2026-10-13 | `hs-index-theo-ma.json`: thêm `bieu_thue_doi_chieu` + `canh_bao_ma` (nhóm mã ngoài biểu thuế), `tien_le_tb_tchq` (mật độ TB-TCHQ theo mã 8 số / nhóm 4 số), `tong_canh`; gộp cạnh trùng toàn trường (13.543 → 9.900) |
| 1.3.0 | 2026-10-14 | Thêm trường tuỳ chọn TB-TCHQ: `loai_phan_loai` / `loai_phan_loai_can_cu` / `loai_phan_loai_ngay` (3 nhóm nghiệp vụ + `CHUA_XAC_DINH`). Không đổi trường bắt buộc — minor |
| 1.4.0 | 2026-11-14 | Thêm trường tuỳ chọn `phu_luc_cua` (số hiệu văn bản mẹ): phụ lục tách riêng không tạo điểm mù `DANH_MUC_CHUA_TRICH` khi mẹ đã có bảng CSV. Không đổi trường bắt buộc — minor |
| 1.5.0 | 2026-11-21 | Mở rộng gói máy cho Cổng MCP hỏi đáp PLHQ: thêm 4 tệp mới `dist/wiki-index.json`, `dist/wiki-chunks.json`, `dist/dieu-khoan.json` (tách tầng `NGUYEN_VAN_NGUON_A` vs `TOM_TAT_NHAP`), `dist/cas-index.json` (từ `danh-muc/*-cas.csv`); giữ nguyên cấu trúc 3 tệp cũ — minor |
| 1.5.0 *(cộng thêm Wave 8)* | 2026-11-22 | Cộng thêm trên nền `1.5.0` (không phá major `1.x`, giữ nguyên `LUOC_DO_PHIEN_BAN = '1.5.0'`, không thêm `chu-giai-hs.json` hay `chu-giai-chuong.json`): thêm trường tuỳ chọn `anh_xa_ahtn_cu` trong `dist/hs-index-theo-ma.json` (ánh xạ từ `registry/phien-ban-bieu-thue-mapping.yaml`), `thong_ke.so_dong_rac_da_loc` trong `dist/dieu-khoan.json`, và lược đồ tệp thứ 8 `dist/chinh-sach-mo-ta.json` (`danh-muc/chinh-sach-mo-ta.yaml`, `tools/lib/chinh-sach-mo-ta.mjs` với `TU_DIEN_VIET_TAT_PLHQ` 25 viết tắt & Tầng 2 `VUA_SUY_RA`) |
| 1.6.0 | 2026-11-25 | Đồ thị sửa đổi / bãi bỏ cấp Điều khoản (`data/sua-doi-dieu/*.json`): biên dịch `trang_thai_dieu` (`NGUYEN_BAN`, `DA_SUA_DOI`, `DA_BAI_BO`, `DA_BO_SUNG`, `TAM_NGUNG`) & `lich_su_tac_dong[]` vào từng điều khoản `nguyen_van_nguon_a` và `thong_ke.so_tep_sua_doi_dieu`, `so_tac_dong_dieu`, `so_dieu_co_lich_su_sua_doi` trong `dist/dieu-khoan.json` (minor, tương thích ngược `1.x`) |
| 1.7.0 | 2026-11-26 | Chuẩn khớp nối hệ sinh thái `lop-kho@1` (`#770`, `#771`, `#772`): gắn `id` chuẩn (`vb:<slug>`, `vb:<slug>:d:<dieu>[:k:<khoan>][:dm:<diem>]`, `cas:<ma_cas>:<slug>:<idx>`), vân tay SHA-256 (`van`) trên văn bản/điều khoản/phụ lục HS/CAS, `nut_bieu` (`bieu:<ma_hs>`), nhãn `lop_du_lieu` & `lop_du_lieu_khoi` theo `lop-kho@1` (tách `tien_le_tb_tchq` thành `TIEN_LE` và `tom_tat_nhap` thành `BO_TRO`), sinh `dist/manifest.json` (`sha256` + `bytes` + `truong_lan` cho cả 8 tệp JSON), và thêm `danh_muc_hs.phien_ban_ahtn` (`AHTN_2017 \| AHTN_2022 \| AHTN_2028`) truyền xuống `dist/hs-index.json` & `dist/hs-index-theo-ma.json` (minor, tương thích ngược `1.x`) — xem mẫu tích hợp tại [docs/mau-tich-hop-he-sinh-thai.md](mau-tich-hop-he-sinh-thai.md) |
| 1.8.0 | 2026-12-13 | Mở rộng Quý 2/2027 `"Luật đổi, ai bị ảnh hưởng"` (`PR #1134`, Release `dist-2026-12-13.8`): xuất tệp thứ 14 `dist/bang-thay-doi.json` (`chuan_thay_doi: "bang-thay-doi@1"`, `lop_du_lieu: "LUAT"`, `dist/manifest.json` cập nhật `tong_tep: 14`), động cơ diff tất định kèm gom nhóm `dk.id` chống giả dương & lan truyền từ VB/Điều khoản sang thủ tục/mã HS (`tools/lib/bang-thay-doi.mjs`), phát sự kiện CloudEvents 1.0 `plhq-thay-doi@1` ký HMAC-SHA256 (`tools/phat-su-kien-thay-doi.mjs`), công cụ MCP thứ 7 `plhq_tra_thay_doi` + tài nguyên thứ 4 `plhq://bao-cao/bang-thay-doi` + tiểu lệnh CLI `thay-doi`, đối soát 0-PII (`tools/doi-soat-anh-huong.mjs`) & quét bài viết lỗi thời SLA 7 ngày (`tools/quet-bai-viet-loi-thoi.mjs`, minor tương thích ngược `1.x`) |
| 1.9.0 | 2026-12-13 | Mở rộng Quý 3/2027 `"Bộ hồ sơ tuân thủ theo lô hàng"` (`PR #1136` + PR 2): bổ sung 2 tệp mới `dist/bien-gioi-van-chuyen.json` (`bien-gioi-van-chuyen@1` — cửa khẩu QĐ `31/2026/QĐ-TTg`, TT `33/2025/TT-BCT`, vận chuyển OLA/quá cảnh) và `dist/shtt-bien-gioi.json` (`shtt-bien-gioi@1` — SHTT biên giới & nhãn phụ `NĐ 37/2026/NĐ-CP`), nâng tổng gói lên **16 tệp dữ liệu JSON** + `dist/manifest.json` (`tong_tep: 16`, giữ nguyên major `1.x`); làm giàu `truong_hop_mien_giam[]` trên `thu-tuc@1`, xây dựng bộ lập hồ sơ 7 phần `tools/lib/ho-so-tuan-thu.mjs` (`ho-so-tuan-thu@1`, 0-PII, 0% `hs-code-api`), mở công cụ MCP thứ 8 `plhq_lap_ho_so_tuan_thu`, tài nguyên thứ 5 `plhq://danh-muc/bien-gioi-shtt`, tiểu lệnh CLI `ho-so` và bộ 30 kịch bản vàng `eval/kich-ban-lo-hang-q3.yaml` |
| 1.10.0 | 2026-12-14 | Hoàn tất Quý 4/2027 `"Sẵn sàng 2028 & Kiểm tra sau thông quan"` (Wave 2): bổ sung khung chuyển tiếp `chuyen_tiep_hs_2028` (`hs-2028-migration@1`, cảnh báo `canh_bao_chuyen_tiep_hs_2028` trong `hs-index-theo-ma.json` & `plhq_chinh_sach_theo_hs`), xuất tệp thứ 17 `dist/ktstq-aeo.json` (`ktstq-aeo@1`, `tong_tep: 17` trong `dist/manifest.json`, tách rõ `LUAT` vs `2123/QĐ-CHQ` `BO_TRO` — 6 nhóm hồ sơ lưu 5 năm, 2 quy trình KTSTQ, cửa sổ khai bổ sung 60 ngày miễn phạt & thang `10%/20%` lưỡng thời `2026-07-01`, chế độ AEO kèm `90/2025/QH15`), mở tài nguyên MCP thứ 6 `plhq://danh-muc/ktstq-aeo`, bổ sung tham số tùy chọn `che_do_hau_kiem` + `la_doanh_nghiep_aeo` trên `ho-so-tuan-thu@1` / CLI `ho-so --hau-kiem [--aeo]` (tương thích ngược 100% với 30 kịch bản Q3), nâng `eval-hard-200 --strict-safety` từ `196/200` lên `198/200 (99%)` (`0/0/0` lỗi an toàn) và thêm bộ 24 kịch bản chuẩn `eval/kich-ban-ktstq-hs2028-q4.yaml` |

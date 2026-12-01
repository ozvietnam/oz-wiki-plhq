# Lược đồ Xuất xứ hàng hoá, Quy tắc thẩm định C/O & PSR FTA (`fta-psr@2`)

Tài liệu chuẩn hoá dữ liệu **sự thật pháp lý** về 20 Hiệp định thương mại tự do (FTA) và thoả thuận thương mại ưu đãi của Việt Nam (gồm cả `VIFTA` Việt Nam – Israel), 8 nhóm quy tắc thẩm định & chống bác C/O neo điều khoản nguyên văn, và bảng Quy tắc xuất xứ cụ thể mặt hàng (`PSR`) theo mã HS cho 4 FTA chủ lực (`ACFTA`, `ATIGA`, `RCEP`, `EVFTA`).

## 1. Ranh giới tuyệt đối với `hs-code-api` (0% trùng lặp)

| Miền tri thức | `oz-wiki-plhq` (`fta-psr@2`) | `hs-code-api` |
|---|---|---|
| **Văn bản pháp lý FTA & hiệu lực (20 hiệp định)** | Giữ mã FTA (`ATIGA`, `ACFTA`, ..., `VIFTA`, `CEPA-UAE`), tên hiệp định, đối tác, mẫu C/O (`mau_co`), cơ chế tự chứng nhận (`tu_chung_nhan`), quy tắc *de minimis* mặc định (`de_minimis_mac_dinh`), ngày hiệu lực và danh sách văn bản gốc (`van_ban_xuat_xu[]` nối `id: vb:<slug>`, `nguon_a`) | Tiêu thụ `dist/xuat-xu-fta.json` qua `dist/manifest.json` (`lop-kho@1`) để gắn căn cứ pháp lý C/O |
| **Quy tắc thẩm định C/O & PSR theo mã HS** | Giữ 8 nhóm quy tắc thẩm định C/O (`quy_tac_tham_dinh_co[]`, neo trực tiếp `id_dieu` + `van_dieu` vào `.dieu.jsonl`) và chỉ mục `psr_theo_ma` biên dịch từ `danh-muc/psr/*.csv` (khớp phân cấp `6 số → 4 số → 2 số`) | Kết hợp kết quả phân loại HS 8 số với `psr_theo_ma` và `quy_tac_tham_dinh_co` khi tư vấn điều kiện hưởng C/O |
| **Biểu thuế suất FTA & tính thuế** | **KHÔNG** lưu, suy diễn hay tính toán thuế suất ưu đãi đặc biệt theo dòng HS | **Nguồn sự thật biểu thuế & tính thuế** (`/api/tax`, `data/tax.json`) |
| **Phân loại mã HS & GIR** | **KHÔNG** phân loại mã HS hay chạy 6 quy tắc GIR | **Nguồn sự thật phân loại HS** (`/api/classify`, `lib/gir.js`) |

> Mọi trường hoặc cột CSV liên quan tới thuế suất (`thue_suat`, `bieu_thue_chi_tiet`, `ma_hs_thue`, `muc_thue`) bị chặn ngay tại cổng kiểm `kiemTraXuatXuFta()`.

---

## 2. Lược đồ nguồn `registry/xuat-xu-fta.yaml` & `danh-muc/psr/*.csv`

### 2.1. `registry/xuat-xu-fta.yaml`

```yaml
chuan_fta: fta-psr@2
van_ban_khung_chung:
  - so_hieu: 31/2018/NĐ-CP
    vai_tro: QUY_TAC_XUAT_XU    # QUY_TAC_XUAT_XU | BIEU_THUE_UU_DAI | HIEP_DINH | DAU_MOI | THU_TUC
hiep_dinh:
  - ma_fta: VIFTA               # duy nhất, viết hoa (A-Z, 0-9, -)
    ten_hiep_dinh: Hiệp định Thương mại tự do giữa Chính phủ nước Cộng hòa xã hội chủ nghĩa Việt Nam và Chính phủ Nhà nước I-xra-en (VIFTA)
    doi_tac: [Nhà nước Israel]
    mau_co: [Form VIFTA, Form VI]
    tu_chung_nhan: true
    de_minimis_mac_dinh: "10% giá xuất xưởng..."
    hieu_luc_tu: '2024-11-17'
    van_ban_xuat_xu:
      - so_hieu: 11/2024/TT-BCT
        vai_tro: QUY_TAC_XUAT_XU
      - so_hieu: 131/2024/NĐ-CP
        vai_tro: BIEU_THUE_UU_DAI
quy_tac_tham_dinh_co:
  - ma_quy_tac: HOA_DON_BEN_THU_BA
    ten_quy_tac: Hóa đơn thương mại do bên thứ ba phát hành (Third-party / Third-country / Non-party invoicing)
    tu_khoa: [hóa đơn bên thứ ba, third party invoice, third-party invoicing]
    ap_dung_fta: [ATIGA, ACFTA, AKFTA, EVFTA, RCEP, VIFTA, CEPA-UAE]
    dieu_kien_chap_nhan: "..."
    loi_bac_co_thuong_gap: "..."
    can_cu_dieu_khoan:
      - id_dieu: vb:12-2019-tt-bct:d:33
        so_hieu: 12/2019/TT-BCT
        trich_dan_nguyen_van: "Điều 33. Hóa đơn do bên thứ ba phát hành..."
```

Bắt buộc đủ **8 nhóm `ma_quy_tac`** (`MA_QUY_TAC_CO_BAT_BUOC`):
1. `HOA_DON_BEN_THU_BA` — Hóa đơn thương mại do bên thứ ba / nước thứ ba phát hành
2. `VAN_CHUYEN_TRUC_TIEP_QUA_CANH` — Vận chuyển trực tiếp, quá cảnh/chuyển tải & chứng từ giữ nguyên xuất xứ
3. `CO_GIAP_LUNG` — C/O giáp lưng & chứng từ xuất xứ giáp lưng (`Back-to-back C/O`)
4. `CAP_SAU_VA_BAN_SAO` — C/O cấp sau (`ISSUED RETROACTIVELY` / `RETROSPECTIVELY`) & bản sao cấp lại (`CERTIFIED TRUE COPY` / `DUPLICATE`)
5. `SAI_KHAC_NHO_VA_LECH_MA_HS` — Lỗi hình thức nhỏ và xử lý chênh lệch mã HS giữa C/O với tờ khai nhập khẩu (`Điều 16 Thông tư 33/2023/TT-BTC`)
6. `DE_MINIMIS_VA_CONG_GOP` — Hạn mức linh hoạt nguyên liệu không đạt CTC (`De Minimis`) & quy tắc cộng gộp (`Cumulation`)
7. `TU_CHUNG_NHAN_XUAT_XU` — Tự chứng nhận xuất xứ (`REX`, `EORI`, mã `CE`, `CPTPP`, ngưỡng miễn/tự chứng nhận trị giá thấp)
8. `NOP_BO_SUNG_HOAN_THUE` — Khai chậm nộp, thời hạn & điều kiện nộp bổ sung chứng từ xuất xứ sau thông quan để hoàn thuế

### 2.2. Bảng PSR theo mã HS (`danh-muc/psr/*.csv`)

Đặt trong thư mục con `danh-muc/psr/` (`acfta.csv`, `atiga.csv`, `rcep.csv`, `evfta.csv`) để tách biệt hoàn toàn với quét phẳng `danh-muc/*.csv` của danh mục kiểm tra chuyên ngành 8 số. Mỗi tệp CSV dùng mã hoá UTF-8, xuống dòng LF (`\n`), cố định **10 cột** (`COT_PSR`):

```csv
ma_hs,cap_ma,tieu_chi,cong_thuc,mo_ta_hang,phien_ban_hs,so_hieu_nguon,hieu_luc_tu,het_hieu_luc_tu,ghi_chu
851713,6,RVC_HOAC_CTSH,RVC(40) hoặc CTSH,Điện thoại thông minh (HS 2022),HS_2022,32/2022/TT-BCT,2023-01-01,,Phụ lục I Thông tư 32/2022/TT-BCT
```

- `ma_hs`: chuỗi chữ số `2`, `4` hoặc `6` số (`^\d{2}(\d{2})?(\d{2})?$`, không dấu chấm).
- `cap_ma`: `'2'`, `'4'` hoặc `'6'` (bắt buộc khớp `ma_hs.length`).
- `tieu_chi` (`TIEU_CHI_PSR`): một trong `WO`, `PE`, `CC`, `CTH`, `CTSH`, `RVC`, `RVC_HOAC_CTH`, `RVC_HOAC_CTSH`, `RVC_HOAC_CC`, `SP`, `KET_HOP`.
- `phien_ban_hs` (`PHIEN_BAN_HS_PSR`): `'HS_2017'` hoặc `'HS_2022'`.
- `so_hieu_nguon`: số hiệu văn bản bậc A có thật trong `napSo().theoKhoa` (nếu văn bản ở trạng thái `HET_HIEU_LUC` thì dòng PSR bắt buộc phải đóng `het_hieu_luc_tu`).
- Không được chồng lấn khoảng hiệu lực `[hieu_luc_tu, het_hieu_luc_tu)` cho cùng một cặp `(ma_fta, ma_hs)`.

---

## 3. Lược đồ sản phẩm máy `dist/xuat-xu-fta.json`

Sinh bởi `dungXuatXuFta(so, root, today)` trong `tools/dung.mjs` và đăng ký trong `dist/manifest.json` (`lop_du_lieu: "LUAT"`, `luoc_do_phien_ban: "1.7.0"`):

```json
{
  "phien_ban": "2026-12-01",
  "luoc_do_phien_ban": "1.7.0",
  "chuan_fta": "fta-psr@2",
  "lop_du_lieu": "LUAT",
  "giay_phep": "CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/",
  "tong": 20,
  "van_ban_khung_chung": [ "..." ],
  "hiep_dinh": [
    {
      "id": "fta:vifta",
      "ma_fta": "VIFTA",
      "ten_hiep_dinh": "...",
      "doi_tac": ["Nhà nước Israel"],
      "mau_co": ["Form VIFTA", "Form VI"],
      "tu_chung_nhan": true,
      "de_minimis_mac_dinh": "...",
      "hieu_luc_tu": "2024-11-17",
      "van_ban": [ "..." ],
      "van": "<64-hex SHA-256>"
    }
  ],
  "tong_quy_tac_co": 8,
  "quy_tac_tham_dinh_co": [
    {
      "id": "co-rule:hoa-don-ben-thu-ba",
      "ma_quy_tac": "HOA_DON_BEN_THU_BA",
      "ten_quy_tac": "...",
      "tu_khoa": ["hóa đơn bên thứ ba", "third party invoice"],
      "ap_dung_fta": ["ATIGA", "ACFTA", "..."],
      "dieu_kien_chap_nhan": "...",
      "loi_bac_co_thuong_gap": "...",
      "can_cu_dieu_khoan": [
        {
          "id_dieu": "vb:12-2019-tt-bct:d:33",
          "so_hieu": "12/2019/TT-BCT",
          "slug": "12-2019-tt-bct",
          "dieu": 33,
          "van_dieu": "<64-hex SHA-256 toàn văn điều trong .dieu.jsonl>",
          "trich_dan_nguyen_van": "Điều 33. Hóa đơn do bên thứ ba phát hành..."
        }
      ],
      "van": "<64-hex SHA-256>"
    }
  ],
  "tong_dong_psr": 411,
  "psr_theo_ma": {
    "851713": [
      {
        "id": "psr:rcep:851713",
        "van": "<64-hex SHA-256>",
        "ma_fta": "RCEP",
        "ma_hs": "851713",
        "cap_ma": 6,
        "nut_bieu": "bieu:851713",
        "tieu_chi": "RVC_HOAC_CTSH",
        "cong_thuc": "RVC(40) hoặc CTSH",
        "mo_ta_hang": "Điện thoại thông minh (HS 2022)",
        "phien_ban_hs": "HS_2022",
        "so_hieu_nguon": "32/2022/TT-BCT",
        "hieu_luc_tu": "2023-01-01",
        "het_hieu_luc_tu": null
      }
    ]
  }
}
```

---

## 4. Hàm tiện ích tra cứu (`tools/lib/xuat-xu-fta.mjs`)

1. **`locXuatXuFtaTaiNgay(ftaDist, taiNgay, store)`**: Lọc danh sách hiệp định, các dòng `psr_theo_ma` đang hiệu lực tại ngày tờ khai `taiNgay` (`YYYY-MM-DD`) và gắn `tinh_trang_tai_ngay` + `do_chinh_xac_ngay` cho từng văn bản liên kết.
2. **`traPsrTheoMaHs(xuatXuFta, maHs, { maFta, taiNgay } = {})`**: Nhận mã HS `4`, `6` hoặc `8` số (chấp nhận cả dạng có dấu chấm như `8517.62.00`), lọc các FTA và dòng PSR đang hiệu lực tại `taiNgay`, rồi chọn mức phân cấp **cụ thể nhất (`6 số → 4 số → 2 số`)** độc lập cho từng FTA, trả kèm `ma_hs_tra` và `cap_khop`.
3. **`traQuyTacThamDinhCo(xuatXuFta, { maQuyTac, maFta, tuKhoa } = {})`**: Lọc 8 nhóm quy tắc thẩm định & chống bác C/O theo mã quy tắc, mã FTA áp dụng hoặc từ khóa tiếng Việt (có/không dấu) & tiếng Anh.

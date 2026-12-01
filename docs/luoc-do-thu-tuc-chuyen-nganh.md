# Lược đồ Đồ thị Thủ tục Chuyên ngành, Cổng NSW, SLA & Miễn giảm (`thu-tuc@1`)

Tài liệu đặc tả hợp đồng dữ liệu **`thu-tuc@1`** (`lop_du_lieu: "LUAT"`, `luoc_do_phien_ban: "1.7.0"`), chuyển hóa các văn bản quản lý chuyên ngành và bảng danh mục HS sẵn có trong `oz-wiki-plhq` thành đồ thị thủ tục máy đọc được `dist/thu-tuc.json` có đối chiếu nguyên văn điều khoản `vb:<slug>:d:<dieu>` và vân tay bất biến `SHA-256`.

---

## 1. Ranh giới `0%` trùng lặp với `hs-code-api`

| Miền tri thức | `oz-wiki-plhq` (`thu-tuc@1`) | `hs-code-api` |
|---|---|---|
| **Sự thật pháp lý thủ tục quản lý chuyên ngành** | Giữ mã thủ tục chuẩn hoá (`BYT-CONG-BO-MY-PHAM`, `BCT-KHAI-BAO-HOA-CHAT-NK`, ...), Bộ quản lý (`BYT`, `BNNMT`, `BKHCN`, `BCT`, `BXD`, `BCA`), cơ quan thực hiện, loại nghĩa vụ, thời điểm kiểm tra, trạng thái Cổng Một cửa quốc gia (`cong_nsw`), thành phần hồ sơ bắt buộc neo `id_dieu` + `van_dieu` (`SHA-256`), thời hạn giải quyết (`SLA`), trường hợp miễn giảm và liên kết `danh-muc/*.csv` | Tiêu thụ `dist/thu-tuc.json` (hoặc gọi MCP `plhq_chinh_sach_theo_hs`) để hiển thị hướng dẫn thủ tục & hồ sơ sau khi đã chốt mã HS |
| **Đối chiếu mã HS đã biết sang thủ tục** | Liên kết tức thì qua `so_hieu_danh_muc[]` và `van_ban_chu_dao[].so_hieu` khớp với các cạnh văn bản đang áp dụng trong `dist/hs-index-theo-ma.json` tại `tai_ngay` | Không tự biên tập hay lưu bản sao văn bản quy phạm pháp luật rời rạc |
| **Phân loại mã HS, 6 quy tắc GIR & tính thuế** | **KHÔNG** phân loại/áp mã HS từ mô tả hàng hóa, **KHÔNG** giải thích 6 quy tắc `GIR` hay chú giải `WCO`/`AHTN`, **KHÔNG** lưu hoặc tính thuế suất `MFN`/`FTA`/`VAT`/`TTĐB` | **Nguồn sự thật duy nhất** cho phân loại mã HS, `GIR` và biểu thuế (`/api/classify`, `/api/tax`) |

> **Cổng chặn cứng tại `kiemTraThuTucChuyenNganh()`**: Mọi trường lấn sang biểu thuế hoặc phân loại (`thue_suat`, `muc_thue`, `bieu_thue_chi_tiet`, `thue_mfn`, `thue_fta`, `phan_loai_gir`, `bang_thue_cong_ty`, `ma_hs_thue`) ở bất kỳ cấp độ lồng nhau nào trong `registry/thu-tuc-chuyen-nganh.yaml` đều bị báo lỗi và chặn `PR` ngay lập tức (`exit 1`).

---

## 2. Cơ chế neo Điều khoản nguyên văn (`id_dieu` + `van_dieu`) & khớp `danh-muc/*.csv`

```mermaid
flowchart LR
  YAML["registry/thu-tuc-chuyen-nganh.yaml"] --> KT["tools/kiem-tra.mjs\nkiemTraThuTucChuyenNganh()"]
  VB["registry/van-ban/*.yaml\n(so.theoKhoa)"] --> KT
  DK["data/dieu-khoan-day-du/<slug>.dieu.jsonl\n(idDieuKhoan + tinhVanTay)"] --> KT
  CSV["danh-muc/*.csv"] --> KT
  KT --> DUNG["tools/dung.mjs\ndungThuTucChuyenNganh()"]
  DUNG --> DIST["dist/thu-tuc.json\n(chuan_thu_tuc: thu-tuc@1, lop_du_lieu: LUAT)"]
  HSIDX["dist/hs-index-theo-ma.json"] --> MCP["tools/mcp-server.mjs\nplhq_chinh_sach_theo_hs"]
  DIST --> MCP
```

1. **Neo nguyên văn cấp Điều/Khoản/Điểm (`data/dieu-khoan-day-du/<slug>.dieu.jsonl`)**:
   - Mỗi mục trong `ho_so_bat_buoc[]` (bắt buộc `>= 1` mục), và các mục có khai `id_dieu` trong `thoi_han_giai_quyet` / `truong_hop_mien_giam[]`, phải dùng định danh chuẩn `idDieuKhoan`:
     - Cấp điều: `vb:<slug>:d:<dieu>` (ví dụ `vb:06-2011-tt-byt:d:4`)
     - Cấp khoản/điểm (với văn bản sửa đổi tách theo khoản): `vb:<slug>:d:<dieu>:k:<khoan>[:dm:<diem>]` (ví dụ `vb:34-2025-tt-byt:d:1:k:1`)
   - Khi kiểm tra (`kiemTraThuTucChuyenNganh`) và khi dựng (`dungThuTucChuyenNganh`), hệ thống đọc trực tiếp `data/dieu-khoan-day-du/<slug>.dieu.jsonl`, đối chiếu:
     - `id_dieu` **bắt buộc tồn tại thật** trong tệp `.dieu.jsonl`.
     - `so_hieu` và `dieu` phải khớp chính xác với văn bản của `<slug>` trong `so.theoKhoa`.
     - Trường `van_dieu` (`64-hex`) được sinh tự động bằng `tinhVanTay(c.noi_dung)` (cùng thuật toán chuẩn hoá CRLF/trim `SHA-256` với `dieu-khoan-dist.mjs`), đảm bảo bất kỳ thay đổi nào trên điều khoản gốc đều cập nhật vân tay minh bạch.
2. **Khớp bảng danh mục mã HS (`danh-muc/*.csv`, `so_hieu_danh_muc` & `ma_chuong_hs_goi_y`)**:
   - `danh_muc_ap_dung[]`: mảng đường dẫn tương đối `danh-muc/<slug>.csv` — **100% đường dẫn khai báo bắt buộc tồn tại thật trên đĩa**.
   - `so_hieu_danh_muc[]`: mảng số hiệu văn bản gắn danh mục HS của thủ tục (mỗi số hiệu phải có trong `so.theoKhoa`). Khi `ozplugin` hoặc `mcp-server` gọi `traChinhSachTheoMaHs(store, maHs, { tai_ngay })`, hàm `locThuTucTheoSoHieuVaNgay(thuTucDist, dangApDung, { taiNgay, maHs })`:
     1. Tự động **bỏ qua các cạnh cấm nhập khẩu** (`loai_tac_dong === "CAM_NHAP_KHAU"`, ví dụ Phụ lục I hàng tiêu dùng cũ của `48/2026/TT-BCT`) và cắt giảm kiểm tra (`CAT_GIAM_KIEM_TRA`).
     2. Khi có `maHs` (`>= 2` chữ số), bắt buộc lọc khớp chương 2 chữ số `ma_chuong_hs_goi_y.includes(maHs.slice(0, 2))` để tách dứt điểm các thông tư đa ngành dùng chung (`09/2024/TT-BYT` mỹ phẩm vs thuốc/dược liệu, `01/2024/TT-BNNPTNT` kiểm dịch động vật vs thực vật).
     3. Đối chiếu `khoa(so_hieu)` với `so_hieu_danh_muc[]` và `van_ban_chu_dao[].so_hieu` trong khoảng hiệu lực `[hieu_luc_tu, het_hieu_luc_tu)` tại `tai_ngay`.

---

## 3. Lược đồ nguồn `registry/thu-tuc-chuyen-nganh.yaml`

```yaml
chuan_thu_tuc: thu-tuc@1
thu_tuc:
  - ma_thu_tuc: BYT-CONG-BO-MY-PHAM          # ^[A-Z0-9-]+$, duy nhất
    ten_thu_tuc: Tiếp nhận Phiếu công bố sản phẩm mỹ phẩm nhập khẩu
    bo_quan_ly: BYT                           # BYT | BNNMT | BKHCN | BCT | BXD | BCA
    co_quan_thuc_hien: Cục Quản lý Dược — Bộ Y tế
    loai_nghia_vu: CONG_BO                    # GIAY_PHEP | KTCL_NHOM_2 | HOP_QUY | KIEM_DICH | ATTP | CONG_BO | KHAI_BAO | HAN_NGACH | HIEU_SUAT_NANG_LUONG
    thoi_diem_kiem_tra: TRUOC_THONG_QUAN      # TRUOC_KHI_NK | TRUOC_THONG_QUAN | SAU_THONG_QUAN | TRUOC_LUU_THONG
    cong_nsw:
      co_tren_nsw: true
      ma_tthc: null
      ghi_chu: "Nộp trực tuyến qua Cổng thông tin một cửa quốc gia..."
    hieu_luc_tu: '2011-04-01'
    het_hieu_luc_tu: null
    van_ban_chu_dao:
      - so_hieu: 06/2011/TT-BYT
        vai_tro: QUY_DINH_CHINH               # QUY_DINH_CHINH | SUA_DOI_BO_SUNG | DANH_MUC_HS | QUY_CHUAN_KY_THUAT
      - so_hieu: 09/2024/TT-BYT
        vai_tro: DANH_MUC_HS
    ho_so_bat_buoc:
      - id_dieu: vb:06-2011-tt-byt:d:4
        so_hieu: 06/2011/TT-BYT
        dieu: '4'
        tom_tat_thanh_phan: "Phiếu công bố sản phẩm mỹ phẩm kèm dữ liệu công bố, Giấy ủy quyền và CFS hợp pháp hóa lãnh sự."
    thoi_han_giai_quyet:
      so_ngay_lam_viec: 3
      don_vi: NGAY_LAM_VIEC                   # NGAY_LAM_VIEC | NGAY | GIO | TUC_THI | THEO_LOAI_HO_SO
      mo_ta: "Cấp số tiếp nhận trong 03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ..."
      id_dieu: vb:06-2011-tt-byt:d:7
      so_hieu: 06/2011/TT-BYT
      dieu: '7'
    truong_hop_mien_giam:
      - loai_mien: NGHIEN_CUU_KIEM_NGHIEM
        dieu_kien: "Mỹ phẩm nhập khẩu để nghiên cứu, kiểm nghiệm không bắt buộc công bố sản phẩm mỹ phẩm..."
        id_dieu: vb:34-2025-tt-byt:d:1:k:4
        so_hieu: 34/2025/TT-BYT
        dieu: '1'
    danh_muc_ap_dung:
      - danh-muc/09-2024-tt-byt.csv
    so_hieu_danh_muc:
      - 09/2024/TT-BYT
    ma_chuong_hs_goi_y: ['33', '34']
```

---

## 4. Hợp đồng đầu ra `dist/thu-tuc.json` & tích hợp MCP

`dungThuTucChuyenNganh(so, root, today)` sinh `dist/thu-tuc.json` và đăng ký vào `dist/manifest.json` với `lop_du_lieu: "LUAT"`:

```json
{
  "phien_ban": "2026-12-01",
  "luoc_do_phien_ban": "1.7.0",
  "chuan_thu_tuc": "thu-tuc@1",
  "lop_du_lieu": "LUAT",
  "giay_phep": "CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/",
  "ghi_nguon_chuan": "Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0, bản 2026-12-01).",
  "mien_tru": "Tham khảo, không phải tư vấn pháp lý. Xem và đối chiếu văn bản gốc nguồn bậc A trước khi áp dụng.",
  "tong_thu_tuc": 27,
  "thu_tuc": [
    {
      "id": "tt:byt-cong-bo-my-pham",
      "van": "<64-hex sha256 via tinhVanTay(core)>",
      "ma_thu_tuc": "BYT-CONG-BO-MY-PHAM",
      "ten_thu_tuc": "Tiếp nhận Phiếu công bố sản phẩm mỹ phẩm nhập khẩu",
      "bo_quan_ly": "BYT",
      "co_quan_thuc_hien": "Cục Quản lý Dược — Bộ Y tế",
      "loai_nghia_vu": "CONG_BO",
      "thoi_diem_kiem_tra": "TRUOC_THONG_QUAN",
      "cong_nsw": {
        "co_tren_nsw": true,
        "ma_tthc": null,
        "ghi_chu": "..."
      },
      "hieu_luc_tu": "2011-04-01",
      "het_hieu_luc_tu": null,
      "van_ban_chu_dao": [
        {
          "id": "vb:06-2011-tt-byt",
          "so_hieu": "06/2011/TT-BYT",
          "slug": "06-2011-tt-byt",
          "vai_tro": "QUY_DINH_CHINH",
          "tinh_trang": "CON_HIEU_LUC",
          "hieu_luc_tu": "2011-04-01",
          "het_hieu_luc_tu": null,
          "nguon_a": "https://vbpl.vn/..."
        }
      ],
      "ho_so_bat_buoc": [
        {
          "id_dieu": "vb:06-2011-tt-byt:d:4",
          "so_hieu": "06/2011/TT-BYT",
          "dieu": "4",
          "van_dieu": "<64-hex sha256 cua noi_dung Dieu 4>",
          "tom_tat_thanh_phan": "..."
        }
      ],
      "thoi_han_giai_quyet": {
        "so_ngay_lam_viec": 3,
        "don_vi": "NGAY_LAM_VIEC",
        "mo_ta": "...",
        "id_dieu": "vb:06-2011-tt-byt:d:7",
        "so_hieu": "06/2011/TT-BYT",
        "dieu": "7"
      },
      "truong_hop_mien_giam": [
        {
          "loai_mien": "NGHIEN_CUU_KIEM_NGHIEM",
          "dieu_kien": "...",
          "id_dieu": "vb:34-2025-tt-byt:d:1:k:4",
          "so_hieu": "34/2025/TT-BYT",
          "dieu": "1"
        }
      ],
      "danh_muc_ap_dung": ["danh-muc/09-2024-tt-byt.csv"],
      "so_hieu_danh_muc": ["09/2024/TT-BYT"],
      "ma_chuong_hs_goi_y": ["33", "34"]
    }
  ]
}
```

### Tích hợp vào công cụ MCP `plhq_chinh_sach_theo_hs`

Khi gọi `plhq_chinh_sach_theo_hs({ ma_hs, tai_ngay, limit })` trong `tools/mcp-server.mjs`:
1. Máy chủ nạp `dist/thu-tuc.json` (hoặc tự động fallback sang `dungThuTucChuyenNganh(napSo(root), root)` khi chạy chế độ `in_memory`).
2. Từ nhóm văn bản chính sách đang có hiệu lực áp dụng (`nhom_theo_trang_thai.dang_ap_dung`, loại trừ các dòng `CAT_GIAM_KIEM_TRA` và văn bản hết hiệu lực / chưa tới hiệu lực tại `tai_ngay`), máy chủ gọi `locThuTucTheoSoHieuVaNgay(thuTucDist, soHieuDangAp, { taiNgay })`.
3. Mảng kết quả được đính trực tiếp vào `structuredContent.thu_tuc_chuyen_nganh` (kèm `so_hieu_khop[]` và `tai_ngay` nếu có) đồng thời hiển thị khối **Thủ tục quản lý chuyên ngành (`thu-tuc@1`)** trong phần văn bản Markdown trả về.

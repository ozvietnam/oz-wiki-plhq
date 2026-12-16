# Dùng sổ đăng ký và gói tri thức trong ứng dụng khác

Kho này xuất bộ dữ liệu máy `dist/` (phiên bản lược đồ `1.10.0`, tương thích ngược `1.x`, dựng bằng `npm run dung`, tự cập nhật sau mỗi lần gộp PR và mỗi thứ Hai). Ứng dụng khác chỉ **đọc** các tệp này; muốn sửa dữ liệu thì mở PR vào `registry/`, `danh-muc/`, `data/sua-doi-dieu/`, `wiki/` hoặc `data/doc-hieu/` — không sửa bản chụp ở phía ứng dụng.

> Ranh giới dữ liệu giữa `oz-wiki-plhq`, `hs-code-api` và Cổng MCP (`ozplugin`): xem **[SO-DO-HE-THONG.md](SO-DO-HE-THONG.md)**, lộ trình hiện hành tại **[LO-TRINH-HIEN-HANH.md](LO-TRINH-HIEN-HANH.md)** (lưu trữ tầm nhìn Wave 30–33 tại **[luu-tru/TAM-NHIN-VA-KE-HOACH-HE-SINH-THAI.md](luu-tru/TAM-NHIN-VA-KE-HOACH-HE-SINH-THAI.md)**) và **mẫu tích hợp copy-paste chuẩn `1.10.0` / `lop-kho@1` / `ktstq-aeo@1` / `hs-2028-migration@1` / `ho-so-tuan-thu@1` / `bang-thay-doi@1` cho `sync-plhq.mjs`, webhook CloudEvents & repo XNK mới** tại **[mau-tich-hop-he-sinh-thai.md](mau-tich-hop-he-sinh-thai.md)**. Kho này **không** xuất `chu-giai-chuong.json` hay `chu-giai-hs.json` ra `dist/` (GIR và chú giải HS thuộc `hs-code-api`).

> Kể từ mốc **C2 (`#1164`)**, bộ `dist/` không còn được `kb-bot` commit lên nhánh `main` để tránh phình lịch sử git (`125 MB`/lượt); ứng dụng ngoài tải bản chụp sạch từ **GitHub Releases** (`releases/latest/download/` hoặc URL gắn thẻ bất biến). Muốn dựng lại tại máy cho MCP hoặc tra cứu cục bộ, chạy `npm run dung`.

## Phát hành ổn định (bản chụp gắn thẻ)

Mỗi lần **bất kỳ** tệp nào trong các tệp nội dung lõi của gói `dist/` **đổi SHA-256** so với bản phát hành gần nhất, workflow `dung-lai-va-bao-hs-code-api` (`.github/workflows/bao-hs-code-api.yml`) dựng mới ở CI (`tools/dung.mjs --prev-dist`), kiểm toàn vẹn đủ `manifest.json` + `registry.json` rồi tạo một GitHub Release gắn thẻ `dist-YYYY-MM-DD` (hậu tố `.N` nếu trùng ngày), đính kèm đủ bộ **17 tệp dữ liệu máy** (`1.10.0`, do `npm run dung` xuất đồng bộ) cùng **`dist/manifest.json`** (tổng cộng `18` tệp JSON) và bản băm `SHA256SUMS`:

- `registry.json`
- `hs-index.json`
- `hs-index-theo-ma.json`
- `wiki-index.json`
- `wiki-chunks.json`
- `dieu-khoan.json`
- `cas-index.json`
- `chinh-sach-mo-ta.json` *(Tầng 2 theo mô tả & 25 viết tắt PLHQ, dựng bởi `dungChinhSachMoTa()` trong [`tools/lib/chinh-sach-mo-ta.mjs`](../tools/lib/chinh-sach-mo-ta.mjs); bổ sung từ `1.5.0` Wave 8)*
- `xuat-xu-fta.json` *(Hiệp định FTA, 8 quy tắc thẩm định C/O & bảng PSR — `fta-psr@2`, `lop_du_lieu: "LUAT"`)*
- `pvtm.json` *(Sổ các vụ việc phòng vệ thương mại CBPG/CTC/TV — `pvtm@1`, `lop_du_lieu: "LUAT"`)*
- `thu-tuc.json` *(Thủ tục chuyên ngành, mã TTHC cổng NSW, SLA & miễn giảm kèm `muc_dich_ap_dung`/`loai_hinh_goi_y`/`chung_tu_chung_minh` — `thu-tuc@1`, `lop_du_lieu: "LUAT"`)*
- `bien-gioi-van-chuyen.json` *(Cửa khẩu nhập bắt buộc QĐ `31/2026/QĐ-TTg`, cửa khẩu phụ TT `33/2025/TT-BCT`, vận chuyển OLA/quá cảnh — `bien-gioi-van-chuyen@1`, `lop_du_lieu: "LUAT"`, mở từ `1.9.0`)*
- `shtt-bien-gioi.json` *(Bảo hộ SHTT biên giới NĐ `90/2025/QH15` / `167/2025/NĐ-CP` & nhãn phụ tiếng Việt NĐ `37/2026/NĐ-CP` — `shtt-bien-gioi@1`, `lop_du_lieu: "LUAT"`, mở từ `1.9.0`)*
- `ktstq-aeo.json` *(Kiểm tra sau thông quan 5 năm, 6 nhóm chứng từ lưu giữ, tự khai bổ sung 60 ngày, thang `10%/20%` `169/2026/NĐ-CP` vs `128/2020/NĐ-CP` & chế độ Doanh nghiệp ưu tiên AEO — `ktstq-aeo@1`, `lop_du_lieu: "LUAT"` với tham chiếu `2123/QĐ-CHQ` tách làn `BO_TRO`, mở từ `1.10.0`)*
- `thuc-the.json` *(Thực thể pháp lý ghim tọa độ byte & 40 mã loại hình VNACCS — `thuc-the-plhq@1`, `lop_du_lieu: "RUT_TU_LUAT"`)*
- `do-thi-plhq.json` *(Đồ thị thuộc tính lưỡng thời gian 3 bậc chứng cứ ADR-0002 — `do-thi-plhq@1`, `lop_du_lieu: "RUT_TU_LUAT"`)*
- `bang-thay-doi.json` *(Bảng biến động pháp luật giữa 2 bản chụp & bán kính ảnh hưởng tới mã HS, thủ tục, điều khoản — `bang-thay-doi@1`, `lop_du_lieu: "LUAT"`, mở từ `1.8.0`)*
- `manifest.json` *(Bản kê `1.10.0`: `chuan_lop_du_lieu: "lop-kho@1"`, `bieu_thue_doi_chieu`, `sha256`, `bytes`, `lop_du_lieu` & `truong_lan` cho đủ 17 tệp dữ liệu — dùng để kiểm toàn vẹn & đồng bộ gia tăng)*
- `SHA256SUMS`

Hai loại URL phát hành qua GitHub Releases:

| URL | Đổi hay không |
|---|---|
| `…/releases/download/dist-YYYY-MM-DD[.N]/<tep>.json` | **Bất biến** — bản cũ không bị xoá, quay lại được khi bản mới lỗi |
| `…/releases/latest/download/<tep>.json` | Đổi trỏ theo **mỗi** lần phát hành — cho `hs-code-api`, `ozplugin` luôn nhận bản mới nhất đã qua kiểm toàn vẹn |

Không tạo release nếu các tệp `dist/*.json` được theo dõi không đổi. Kiểm tải về bằng `SHA256SUMS` đính kèm; kiểm cấu trúc bằng `luoc_do_phien_ban` (so major — xem [Cấu trúc](#cấu-trúc) bên dưới).

Giấy phép **CC BY 4.0** — chuỗi ghi nguồn chuẩn (thống nhất 13/10/2026, dùng đúng chuỗi này ở mọi sản phẩm
dẫn dữ liệu kho, kèm ngày `phien_ban` của bản đang dùng):

> Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0, bản `phien_ban`). Đã rút gọn và đổi nhãn hiển thị.

## Cấu trúc

Tất cả **17 tệp dữ liệu** máy trong `dist/` (`registry.json`, `hs-index.json`, `hs-index-theo-ma.json`, `wiki-index.json`, `wiki-chunks.json`, `dieu-khoan.json`, `cas-index.json`, `chinh-sach-mo-ta.json`, `xuat-xu-fta.json`, `pvtm.json`, `thu-tuc.json`, `bien-gioi-van-chuyen.json`, `shtt-bien-gioi.json`, `ktstq-aeo.json`, `thuc-the.json`, `do-thi-plhq.json`, `bang-thay-doi.json` — đều do `tools/dung.mjs` ghi đồng bộ cùng `dist/manifest.json`) mang `luoc_do_phien_ban` — số semver chung của
**cấu trúc** (hiện tại `1.10.0` trong `tools/lib/registry.mjs`; riêng `phien_ban` là ngày dựng) và nhãn `lop_du_lieu` chuẩn `lop-kho@1` (`LUAT`, `BO_TRO`, `TIEN_LE`, `KY_THUAT`, `RUT_TU_LUAT`). Bên đọc
so **major**: lệch major thì từ chối bản chụp và báo lỗi, thay vì trả sai tình trạng hiệu lực. Lịch sử
lược đồ: [docs/luoc-do-so-dang-ky.md](luoc-do-so-dang-ky.md#lịch-sử-lược-đồ-tệp-máy) · Mẫu tích hợp chi tiết: [docs/mau-tich-hop-he-sinh-thai.md](mau-tich-hop-he-sinh-thai.md).

```json
{
  "phien_ban": "2026-10-13",
  "luoc_do_phien_ban": "1.0.0",
  "giay_phep": "CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/",
  "tong": 2279,
  "van_ban": [{
    "so_hieu": "12/2022/TT-BGTVT",
    "so_hieu_khac": [],
    "loai": "THONG_TU",
    "ten": "Quy định Danh mục sản phẩm, hàng hóa có khả năng gây mất an toàn …",
    "co_quan": "BGTVT",
    "ngay_ban_hanh": "2022-06-30",
    "hieu_luc_tu": "2022-08-15",
    "tinh_trang": "HET_HIEU_LUC",
    "het_hieu_luc_tu": "2026-07-01",
    "quan_he_nguoc": {
      "bi_bai_bo_boi": [{ "tu": "49/2026/TT-BXD", "quan_he": "bai_bo", "so_hieu": "12/2022/TT-BGTVT", "tu_ngay": "2026-07-01", "can_cu": "Điều 6 khoản 3 điểm a TT 49/2026/TT-BXD" }]
    },
    "xac_minh": { "muc": "NGUON_A", "hieu_luc_da_doi_chieu": true },
    "bac_nguon_cao_nhat": "A",
    "nguon": [{ "url": "https://vanban.chinhphu.vn/?docid=206074&pageid=27160", "truy_cap": "2026-07-02" }],
    "slug": "12-2022-tt-bgtvt"
  }]
}
```

Ghi chú: `quan_he` (chiều đi) chỉ xuất hiện khi văn bản có quan hệ; `quan_he_nguoc` luôn có (rỗng nếu
không có cạnh). `luoc_do_phien_ban` mới thêm ở 1.0.0 — bản chụp cũ hơn chưa có trường này.

## Hợp đồng trường (bên đọc tiêu thụ — ozplugin "Cổng OZ", docs/yeu-cau/ozplugin.md W3)

Các trường sau được cam kết ổn định: **đổi tên hoặc đổi nghĩa → tăng major** (`luoc_do_phien_ban`);
thêm trường/giá trị mới không phá bên đọc → tăng minor, ghi vào lịch sử lược đồ.

`dist/registry.json`, mỗi phần tử `van_ban[]`:

| Trường | Cam kết |
|---|---|
| `so_hieu`, `so_hieu_khac` | Khoá tra cứu; so khớp qua `khoa()` (quy tắc 1 dưới đây) |
| `id`, `van` *(từ `1.7.0`)* | `id: "vb:<slug>"`; `van`: vân tay SHA-256 (64 hex) trên metadata hiệu lực & `quan_he` để đồng bộ gia tăng |
| `tinh_trang` | 6 giá trị (`docs/luoc-do-so-dang-ky.md`); bên đọc nguyên giá trị, không suy lại |
| `hieu_luc_tu`, `het_hieu_luc_tu` | Vắng giá trị thì không suy ra gì; `hieu_luc_tu` tương lai = `CHUA_CO_HIEU_LUC` |
| `quan_he` (chiều đi) | `thay_the`, `sua_doi`, `bai_bo`, `tam_ngung`, `huong_dan`, `hop_nhat` — giữ nguyên `pham_vi`, `tu_ngay`, `can_cu` |
| `quan_he_nguoc` | `bi_thay_the_boi`, `bi_sua_doi_boi`, `bi_bai_bo_boi`, `bi_tam_ngung_boi`, `duoc_huong_dan_boi`, `duoc_hop_nhat_boi` — tính sẵn |
| `xac_minh.muc`, `xac_minh.hieu_luc_da_doi_chieu` | `false` → bên đọc hiện cảnh báo "chưa đối chiếu nguồn A" |
| `xac_minh.chan` | Chỉ để hiểu vì sao chưa đối chiếu; không hiện cho người dùng cuối |
| `nguon[].url`, `bac_nguon_cao_nhat` | Chọn nguồn bậc A làm liên kết "văn bản gốc" |

`dist/hs-index.json` (`lop_du_lieu: "LUAT"`): danh sách theo văn bản — `so_hieu`, `tinh_trang`, `hieu_luc_tu`, `het_hieu_luc_tu`,
`hieu_luc_da_doi_chieu`, `bang.phien_ban_ahtn` (`AHTN_2017 | AHTN_2022 | AHTN_2028`), mảng `dong` (`ma_hs`, `nut_bieu`, `van`, `loai_tac_dong`, `dieu_kien`, `muc_rui_ro`, `dan_chieu`,
`trang`). Danh sách giá trị `loai_tac_dong` (12 giá trị, `tools/lib/danh-muc.mjs` `LOAI_TAC_DONG`) được giữ
ổn định — thêm giá trị mới là minor và ghi vào lịch sử lược đồ, vì bên đọc ánh xạ sang nhãn tiếng Việt.

`dist/hs-index-theo-ma.json` (từ 1.1.0; tách lớp `lop_du_lieu_khoi` từ `1.7.0`): bản đảo chiều sẵn — `ma` (`LUAT`) là ánh xạ **nhóm mã HS (4/6/8 số) →
danh sách văn bản áp** kèm `nut_bieu` (`"bieu:<khoa_hs>"`), `van` (SHA-256), `phien_ban_ahtn`, `loai_tac_dong`, `muc_rui_ro`, `dieu_kien`, `tinh_trang`. Tra mã 8 số: ghép mọi
khoá là tiền tố của mã (4, 6 số) và khoá trùng 8 số — ngữ nghĩa khớp tiền tố như khi tra thuận chiều;
hướng dẫn bằng chữ nằm trong trường `cach_tra` của chính tệp.

Từ **1.2.0** tệp này thêm ba khối đồng bộ quan điểm phân loại, từ **1.5.0 (cộng thêm Wave 8)** hỗ trợ trường tuỳ chọn `anh_xa_ahtn_cu`, và từ **1.7.0** tách rõ `lop_du_lieu_khoi` (`ma: "LUAT"`, `canh_bao_ma: "KY_THUAT"`, `anh_xa_ahtn_cu: "BO_TRO"`, `tien_le_tb_tchq: "TIEN_LE"`):

| Trường | Nghĩa | Bên đọc nên làm |
|---|---|---|
| `bieu_thue_doi_chieu` | Bản chụp biểu thuế đã dùng để soi (nguồn, phiên bản, số mã) + đếm nhóm mã không khớp | Ghi phiên bản khi trích dẫn |
| `canh_bao_ma` | Nhóm mã **không có trong biểu thuế** (mã AHTN cũ hoặc trích lệch — vd `28389000` của 09/2024/TT-BYT) | Tra ra khoá này thì **dừng**, không kết luận diện áp; đối chiếu văn bản gốc |
| `tien_le_tb_tchq` | Mật độ thông báo phân loại Tổng cục: `theo_ma_8` (721 mã 8 số, customs.gov.vn) + `theo_nhom_4` (397 nhóm, tracuuhs) | Chỉ tham khảo — văn bản cá biệt bậc C; tra chi tiết `npm run tien-le` |
| `anh_xa_ahtn_cu` *(tuỳ chọn, `1.5.0` cộng thêm)* | Gợi ý ánh xạ mã trong `canh_bao_ma` sang EN2022 từ [`registry/phien-ban-bieu-thue-mapping.yaml`](../registry/phien-ban-bieu-thue-mapping.yaml) (được `kiemAnhXaAhtn` trong `npm run kiem-tra` đối chiếu `nhu-cau/bieu-thue.json` và ghi nhận `HS_AHTN_CU_DA_ANH_XA` trong `npm run diem-mu`): `{ phien_ban_cu, phien_ban_moi, tong_duoc_anh_xa, ghi_chu, mapping: { [maCu]: { hs_moi, loai } } }` | Chỉ dùng để định vị đối chiếu sang biểu thuế EN2022; **không** tự áp mã HS thay cho kiểm tra văn bản gốc & `hs-code-api` |

### Gói dữ liệu `1.7.0` phục vụ Cổng MCP hỏi đáp PLHQ (`ozplugin`) & Hệ sinh thái

Từ phiên bản lược đồ `1.5.0` → `1.6.0` → `1.7.0`, bộ dữ liệu máy `dist/` do `npm run dung` xuất gồm đủ **13 tệp JSON** kèm **`dist/manifest.json`**: 3 tệp nền (`registry.json`, `hs-index.json`, `hs-index-theo-ma.json`), 5 tệp hỏi đáp PLHQ (`wiki-index.json`, `wiki-chunks.json`, `dieu-khoan.json`, `cas-index.json`, `chinh-sach-mo-ta.json`), và 5 tệp cấu trúc – đồ thị chuyên sâu (`xuat-xu-fta.json`, `pvtm.json`, `thu-tuc.json`, `thuc-the.json`, `do-thi-plhq.json`), tuyệt đối không xuất `chu-giai-hs.json` hay `chu-giai-chuong.json`; mọi tệp đều kèm `phien_ban`, `luoc_do_phien_ban`, `lop_du_lieu` (`lop-kho@1`), `giay_phep`, `mien_tru`:

#### 1. `dist/wiki-index.json` & `dist/wiki-chunks.json` (chỉ mục & đoạn wiki có neo hiệu lực)

Sinh từ `wiki/summary/*.md`, `wiki/concepts/*.md`, `wiki/sources/*.md` (bỏ qua `wiki/graph`, `index.md`, `log.md`, `chuan-mau-wiki-source.md`). Mục `## ` dài > 2.000 ký tự trong `wiki-chunks.json` được tách tiếp theo `### ` và giữ tên mục cha dạng `"<Mục ##> > <Mục ###>"`.

- **Đầu tệp chung:** `phien_ban`, `luoc_do_phien_ban`, `giay_phep`, `ghi_nguon_chuan`, `mien_tru`, `tong`.
- **`wiki-index.json` → `trang[]`:** `{ slug, duong_dan, loai_trang, tieu_de, created, updated, tags, confidence, so_chunks, van_ban_lien_quan, canh_bao_hieu_luc }`.
- **`wiki-chunks.json` → `chunks[]`:** `{ chunk_id, slug, duong_dan, loai_trang, tieu_de, muc, noi_dung, tags, confidence, van_ban_lien_quan, canh_bao_hieu_luc }`, với `chunk_id` dạng `<slug>#<idx>` và `loai_trang` thuộc `summary | concepts | sources`.
- **Mỗi phần tử trong `van_ban_lien_quan[]`:** `{ so_hieu, tinh_trang, hieu_luc_tu, het_hieu_luc_tu, hieu_luc_da_doi_chieu, bi_thay_the_boi, bi_bai_bo_boi, nguon_a }`.
- **Quy tắc dùng bắt buộc cho bên đọc:**
  1. Nếu `canh_bao_hieu_luc === true` (chunk thuộc `summary`/`concepts` nhắc văn bản `HET_HIEU_LUC` khác `THONG_BAO` mà trang chưa nhắc văn bản thay/bãi bỏ và thiếu ngữ cảnh lịch sử): **không dùng đoạn đó làm kết luận quy định hiện hành** — kiểm `van_ban_lien_quan[]` để dẫn sang `bi_thay_the_boi` / `bi_bai_bo_boi` hoặc cảnh báo người dùng đối chiếu `nguon_a`.
  2. Luôn đọc `van_ban_lien_quan[]` kèm theo chunk để hiển thị tình trạng hiệu lực và cờ `hieu_luc_da_doi_chieu` của các văn bản được viện dẫn.

#### 2. `dist/dieu-khoan.json` (điều khoản pháp luật tách 2 tầng tin cậy)

Phân tách tuyệt đối hai tầng dữ liệu điều khoản để Cổng MCP **không trộn nháp LLM với nguyên văn đã xác minh**:

- **Đầu tệp:** `phien_ban`, `luoc_do_phien_ban`, `lop_du_lieu: "LUAT"`, `lop_du_lieu_khoi` (`nguyen_van_nguon_a: "LUAT"`, `tom_tat_nhap: "BO_TRO"`), `giay_phep`, `mien_tru`, `canh_bao_tang_nhap`, `thong_ke` (`so_van_ban_nguon_a`, `so_dieu_khoan_nguon_a`, `so_van_ban_tom_tat_nhap`, `so_dieu_khoan_tom_tat_nhap`, `so_tep_doc_hieu`, `so_tep_dieu_khoan_day_du`, `so_tep_sua_doi_dieu`, `so_tac_dong_dieu`, `so_dieu_co_lich_su_sua_doi`, `so_dong_loi`, `so_dong_rac_da_loc`).
- **Tầng 1 — `nguyen_van_nguon_a[]`** (`lop_du_lieu: "LUAT"`, từ `xac_minh.dieu_khoan` trong `registry/van-ban/*.yaml` + `data/dieu-khoan-day-du/*.dieu.jsonl`, được `npm run kiem-tra:dieu-khoan` đối chiếu nguyên văn):
  - Trường: `so_hieu`, `slug`, `ten`, `tinh_trang`, `hieu_luc_tu`, `het_hieu_luc_tu`, `hieu_luc_da_doi_chieu`, `nguon_a`, `tang_tin_cay: "NGUYEN_VAN_NGUON_A"`, `lop_du_lieu: "LUAT"`, `dieu_khoan[]` (`id` chuẩn `vb:<slug>:d:<dieu>[:k:<khoan>][:dm:<diem>]`, `dieu`, `noi_dung` nguyên văn, `van` SHA-256; tuỳ chọn `khoan`, `diem`, `trang_pdf`, `sha256_pdf`; từ `1.6.0` có thêm `trang_thai_dieu` & `lich_su_tac_dong[]` biên dịch từ `data/sua-doi-dieu/*.json`).
  - **Quy tắc dùng:** **được trích dẫn trực tiếp làm căn cứ pháp lý** trong câu trả lời, kèm `id`, `nguon_a` và `van`.
- **Tầng 2 — `tom_tat_nhap[]`** (`lop_du_lieu: "BO_TRO"`, từ `data/doc-hieu/*.dieu.jsonl` đã được `laDieuRac` / `tools/gop-doc-hieu.py` lọc dòng rác và chuẩn hoá hậu tố `-body`, `-ocr`, `-tiep`, `-toanvan` về slug văn bản):
  - Trường: `so_hieu`, `slug`, `tinh_trang`, `hieu_luc_tu`, `het_hieu_luc_tu`, `nguon_a`, `tang_tin_cay: "TOM_TAT_NHAP"`, `lop_du_lieu: "BO_TRO"`, `da_soat: false`, `dieu_khoan[]` (`dieu`, `ten`, `tom_tat`, `nghia_vu_xnk[]`, `nguon_trich`, `da_soat: false`).
  - **Quy tắc dùng:** **CHỈ dùng để định vị điều luật / nghĩa vụ liên quan; TUYỆT ĐỐI KHÔNG trích làm nguyên văn hay khẳng định căn cứ pháp lý.** Khi dùng phải hiện cảnh báo theo `canh_bao_tang_nhap` và dẫn link `nguon_a` để người dùng mở bản gốc.

#### 3. `dist/cas-index.json` (tra cứu hóa chất theo mã CAS)

Dựng từ mọi bảng `danh-muc/*-cas.csv` đã qua kiểm chuẩn 11 cột `kiemDanhMucCas` (hiện gồm `danh-muc/24-2026-nd-cp-cas.csv` của NĐ `24/2026/NĐ-CP`):

- **Đầu tệp:** `phien_ban`, `luoc_do_phien_ban`, `lop_du_lieu: "LUAT"`, `giay_phep`, `mien_tru`, `thong_ke` (`so_tep`, `so_tep_loi`, `tong_dong`, `so_dong_co_cas`, `so_ma_cas_duy_nhat`, `so_dong_khong_co_cas`).
- **Dữ liệu tra cứu:**
  - `theo_cas`: map `<mã CAS>` → mảng các mục `{ id, cas, ten_chat, ma_hoa_chat, cong_thuc, phan_loai, phu_luc, muc, so_thu_tu, nhom, nguong_kg, nguon, nut_bieu?, van, so_hieu, slug, tinh_trang, hieu_luc_tu, het_hieu_luc_tu, hieu_luc_da_doi_chieu, nguon_a, tep }` (`id` dạng `cas:<ma_cas>:<slug>:<idx>`).
  - `khong_co_cas[]`: danh sách các dòng phụ lục không có mã CAS cố định (cấu trúc trường tương tự, `cas: null`, `id` dạng `cas:khong-ma:<slug>:<idx>`).
- **Quy tắc dùng:** Một mã CAS có thể thuộc nhiều phụ lục cùng lúc (I, II, III, IV), nên cần đọc trọn mảng `theo_cas[cas]` và kèm quy tắc ngưỡng/hỗn hợp của văn bản nguồn (vd `danh-muc/24-2026-nd-cp-cas-quy-tac.md`); tìm thêm trong `khong_co_cas[]` theo tên chất khi tra nhóm chất không có mã CAS.

#### 4. `dist/chinh-sach-mo-ta.json` (tệp thứ 8 — Tầng 2 theo mô tả & Từ điển viết tắt PLHQ)

Dựng từ `danh-muc/chinh-sach-mo-ta.yaml` bằng `dungChinhSachMoTa(so, root, today)` trong [`tools/lib/chinh-sach-mo-ta.mjs`](../tools/lib/chinh-sach-mo-ta.mjs) (cộng thêm trên `1.5.0`, không phá major `1.x`, giữ 0% trùng lặp với `hs-code-api` — không phân loại mã HS, không chạy GIR, không xuất `chu-giai-hs.json`/`chu-giai-chuong.json`):

- **Đầu tệp:** `phien_ban`, `luoc_do_phien_ban` (`"1.5.0"`), `giay_phep`, `ghi_nguon_chuan`, `mien_tru`, `canh_bao_tang_2` (`"Tầng 2 suy ra theo mô tả hàng hóa (VUA_SUY_RA) — chỉ tham khảo kiểm tra chuyên ngành, không phân loại mã HS; luôn đối chiếu văn bản gốc nguồn bậc A."`), `tong_quy_tac`, `tu_dien_viet_tat` (25 thuật ngữ viết tắt chuẩn XNK/PLHQ `TU_DIEN_VIET_TAT_PLHQ`), `quy_tac[]`.
- **Mỗi phần tử trong `quy_tac[]`:** `{ id, ten, nhom_hang, tu_khoa_nhan_dien[], loai_tac_dong, do_tin: "VUA_SUY_RA", can_cu_so_hieu[], can_cu_chi_tiet[], nghia_vu_tom_tat, luu_y_loai_tru, ranh_gioi_hs_api }`.
  - `can_cu_chi_tiet[]` nối trực tiếp từ `so`: `{ so_hieu, slug, tinh_trang, hieu_luc_tu, het_hieu_luc_tu, bac_nguon_cao_nhat, url_nguon_a }`.
- **Quy tắc dùng bắt buộc cho bên đọc:**
  1. Mọi quy tắc đều mang `do_tin: "VUA_SUY_RA"` — **chỉ tham khảo định hướng kiểm tra chuyên ngành theo mô tả; không dùng để áp mã HS hoặc tính thuế suất**, luôn kiểm tra trạng thái `tinh_trang` / `het_hieu_luc_tu` trong `can_cu_chi_tiet[]` (ví dụ `43/2017/NĐ-CP` và `111/2021/NĐ-CP` đã `HET_HIEU_LUC` từ `2026-01-23`) và đối chiếu `url_nguon_a`.
  2. Hiển thị đúng chuỗi ghi nguồn CC BY 4.0 theo W4 (`Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0, bản phien_ban). Đã rút gọn và đổi nhãn hiển thị.`) và `mien_tru`.


## Quy tắc khi dùng

1. **So khớp số hiệu** bằng khoá chuẩn: viết hoa, `Đ` → `D`, bỏ khoảng trắng (xem `khoa()` trong
   `tools/lib/registry.mjs`); nạp cả `so_hieu_khac` vào chỉ mục.
2. **Tôn trọng mức xác minh:** `xac_minh.hieu_luc_da_doi_chieu: false` nghĩa là tình trạng hiệu lực chưa
   được đối chiếu nguồn A — hiển thị như cảnh báo cần kiểm lại, không như kết luận.
3. **Không tự suy hiệu lực từ ngày**: dùng `tinh_trang` + `het_hieu_luc_tu`; quan hệ có `pham_vi` là tác
   động một phần.
4. **Tôn trọng cờ hiệu lực wiki, phân tầng điều khoản & `lop-kho@1` (`1.7.0`):** không kết luận từ chunk có `canh_bao_hieu_luc: true`; không trích `TOM_TAT_NHAP` (`BO_TRO`) như nguyên văn căn cứ pháp lý; không trộn `tien_le_tb_tchq` (`TIEN_LE`) vào luồng `LUAT`; kiểm tra `trang_thai_dieu` & `lich_su_tac_dong` khi điều khoản bị sửa/bãi bỏ; lưu `van` để đồng bộ gia tăng và ưu tiên truyền `tai_ngay` cho tờ khai quá khứ/tương lai.
5. Thấy sai → mở issue mẫu "Sai hiệu lực" ở kho này.

## Ứng dụng đang dùng

- **[hs-code-api](https://github.com/ozvietnam/hs-code-api)** — `scripts/sync-plhq.mjs` chụp `dist/registry.json` vào
  `data/plhq-registry.json` (xem mẫu nâng cấp lên `dist/manifest.json` & `1.10.0` tại [docs/mau-tich-hop-he-sinh-thai.md](mau-tich-hop-he-sinh-thai.md)); `/api/tax` trả `legalBasisRegistry` (hiệu lực từng văn bản mà cột chính sách
  của mã HS dẫn) và đưa văn bản hết hiệu lực/tạm ngưng vào `policyBasisReview`. `scripts/bench-plhq.mjs` đo
  độ phủ trên toàn biểu thuế và in danh sách văn bản cần kho này đối chiếu trước (theo số mã HS chịu ảnh hưởng).
- **Cổng MCP `ozplugin` ("Cổng OZ") & MCP/CLI cục bộ** — tiêu thụ trọn gói `dist/` `1.10.0` (**17 tệp dữ liệu JSON** + `dist/manifest.json`) hoặc kết nối trực tiếp MCP server (`8 tools + 6 resources`, gồm `plhq_lap_ho_so_tuan_thu` với `che_do_hau_kiem`, `plhq_tra_thay_doi`, `plhq://danh-muc/ktstq-aeo`, `plhq://danh-muc/bien-gioi-shtt`, `plhq://bao-cao/bang-thay-doi`, `plhq://huong-dan/quy-trinh-agent`, giao thức 3 bước với `ho-so-ma@1`, hỗ trợ `tai_ngay`, `nhom_theo_trang_thai`, `can_kiem_cas`, `dieu_khoan_lien_quan`, `canh_bao_chuyen_tiep_hs_2028`, đồ thị sửa đổi cấp Điều `trang_thai_dieu` & 2 tuyến `sap_co_hieu_luc`), phối hợp với `hs-code-api` cho phân loại HS, biểu thuế và tiền lệ (xem [docs/yeu-cau/ozplugin.md](yeu-cau/ozplugin.md), [docs/mcp-server.md](mcp-server.md) và [docs/SO-DO-HE-THONG.md](SO-DO-HE-THONG.md)). Chất lượng truy hồi sống và độ phủ được kiểm định kỳ bằng `eval:qa`, `eval:retrieval` (**60 câu**), `eval:holdout --strict` (**76 ca holdout mù**) và `eval:hard-200 --strict-safety` (**200 ca khó**).
- **Cổng tra cứu web công khai V2.1 (`site/` trên GitHub Pages)** — dựng tĩnh `0` CDN bằng `npm run dung:web` (`.github/workflows/trang-web.yml`) với **6 tab**, **9 tệp** `site/data/*.json` + mảnh `data/dk/*.json`, hỗ trợ badge sửa đổi cấp Điều, nút nhảy `#dk=`, `#sodo=` và bộ lọc ngày tờ khai `tai_ngay`.
- **Quý 2/2027 — Phát cảnh báo `plhq-thay-doi@1` (CloudEvents 1.0 ký HMAC-SHA256) & Đối soát `0-PII`:** Workflow phát hành gọi `tools/phat-su-kien-thay-doi.mjs`; phía `erp-xnk` / `hs-code-api` gọi `tools/doi-soat-anh-huong.mjs` (0-PII) và `content-factory` gọi `tools/quet-bai-viet-loi-thoi.mjs` (`CHUA_CAP_NHAT_LUAT`, SLA `≤ 7` ngày).
- **Quý 3/2027 — Bộ hồ sơ tuân thủ theo lô hàng (`ho-so-tuan-thu@1` · `1.9.0`):** `tools/lib/ho-so-tuan-thu.mjs`, `plhq_lap_ho_so_tuan_thu`, `plhq://danh-muc/bien-gioi-shtt` & CLI `ho-so` phục vụ trực tiếp `erp-xnk` và `ozplugin` qua chuẩn 7 phần (0-PII, 0% `hs-code-api`).
- **Quý 4/2027 — Sẵn sàng HS 2028 & Kiểm tra sau thông quan (`1.10.0` · `ktstq-aeo@1` · `hs-2028-migration@1`):** Bổ sung khung chuyển tiếp `chuyen_tiep_hs_2028`, tệp `dist/ktstq-aeo.json`, tài nguyên MCP #6 `plhq://danh-muc/ktstq-aeo` và tham số hậu kiểm `che_do_hau_kiem` + `la_doanh_nghiep_aeo` cho `erp-xnk` & `ozplugin`.

### Cầu nối tự động hai chiều

| Chiều | Cơ chế | Khi nào |
|---|---|---|
| Kho này → hs-code-api & hệ sinh thái | Workflow `plhq-sync` bên `hs-code-api` tải `dist/manifest.json` + `dist/*.json` (bao gồm `dist/bang-thay-doi.json`); `tools/phat-su-kien-thay-doi.mjs` gửi `repository_dispatch` (`plhq-updated`) và CloudEvents 1.0 `plhq-thay-doi@1` ký HMAC-SHA256 | Mỗi ngày 08:17 giờ VN; ngay sau mỗi lần gộp vào `main` nếu kho này có secret `HS_CODE_API_DISPATCH_TOKEN` / `PLHQ_WEBHOOK_URLS` (workflow `dung-lai-va-bao-hs-code-api`) |
| hs-code-api → kho này | `node tools/nhu-cau.mjs` kéo `data/plhq-bench-latest.json` (repo công khai) vào `nhu-cau/hs-code-api.json`; `tools/diem-mu.mjs` sinh việc `HS_API_*` xếp theo số mã HS | Mỗi thứ Hai trong workflow `bao-cao-tuan` |
| **Hàng thật** (hs-code-api → kho này) | `node tools/nhu-cau.mjs` kéo `GET https://hs-kb.uythacnhapkhau.com/api/demand` (mục `ktcn2026`) vào `nhu-cau/hang-that.json`: mã HS của món hàng thật đi qua phiếu hồ sơ khai báo mà chưa bảng danh mục KTCN 2026 nào phủ. `tools/diem-mu.mjs` sinh việc `HANG_THAT_CHUA_DOI_CHIEU_KTCN` (mức theo ưu tiên của hs-code-api). Chỉ có mức ưu tiên, không số lượng / tên hàng / khách. Trích xong bảng phủ mã → việc tự biến mất; đối chiếu xong mà **không thuộc diện** → ghi 1 dòng vào `doi-chieu/hang-that.csv` (ma_hs,ket_luan,can_cu,ngay,ghi_chu) để việc tự đóng | Mỗi thứ Hai trong workflow `bao-cao-tuan` |
| **Văn bản biểu thuế** (hs-code-api → kho này) | `node tools/nhu-cau.mjs` kéo `data/bieu-thue/van-ban-bieu-thue.json` (hs-code-api trích từ tệp Excel biểu thuế XNK của Tổng cục bằng skill `bieu-thue-xnk`: sheet "Hệ thống văn bản" + cột chính sách mặt hàng) vào `nhu-cau/bieu-thue-van-ban.json`. `tools/diem-mu.mjs` sinh `BIEU_THUE_CHUA_CO` (biểu nêu, sổ chưa có; Cao nếu là văn bản hiện hành của một biểu/danh mục) và `BIEU_THUE_HIEN_HANH_DA_HET` (biểu còn coi là hiện hành nhưng sổ ghi hết/tạm ngưng — cần ghi văn bản thay để hs-code-api dẫn người khai sang văn bản đúng). Chỉ số hiệu, vai trò, tên biểu/danh mục, số mã HS — **nội dung và hiệu lực văn bản là việc của kho này** (CEO OZ 12/10/2026) | Mỗi thứ Hai trong workflow `bao-cao-tuan`; hs-code-api cập nhật tệp mỗi khi có biểu thuế mới |
| **Tiền lệ TB-TCHQ** (kho này → hs-code-api) | Crawl TB-TCHQ mở chi tiết (`data/customs/`) → `node tools/dong-goi-lo-tb-tchq.mjs` → lô `data/community/tb-tchq/` bên hs-code-api → `merge-community.mjs` → `data/precedents.json` phục vụ `/api/precedents`. Kiểm bằng `validate-community.mjs` (0 lỗi). Luồng: [docs/luong-tb-tchq.md](luong-tb-tchq.md) | Theo lô, mỗi lô một PR |
| Tra cứu trực tiếp | `GET https://hs-kb.uythacnhapkhau.com/api/legal-status?so=28/2026/TT-BCT` (công khai) | Bất kỳ lúc nào |

Bốn loại việc nhóm `HS_API_*` từ hs-code-api trong báo cáo điểm mù:
- `HS_API_UU_TIEN_DOI_CHIEU` — văn bản biểu thuế đang dẫn mà sổ chưa đối chiếu nguồn A, xếp theo số mã HS
  (văn bản dẫn ≥ 50 mã là mức Cao). Đây là hàng đợi nên làm trước của luồng `hieu-luc`.
- `HS_API_CHO_MO_CHAN` — cùng nhu cầu trên nhưng sổ đã ghi `xac_minh.chan` (đã săn hết đường A khả thi).
  Mức Thấp — **không** săn lặp; làm theo `chan.viec_tiep` hoặc chuyển luồng. Xem `node tools/san-hieu-luc.mjs`.
- `HS_API_CHUA_CO` — biểu thuế dẫn văn bản mà sổ chưa có.
- `HS_API_LECH_THU_VIEN` — thư viện `/api/legal-docs` của hs-code-api ghi tình trạng khác sổ; đối chiếu nguồn A
  rồi sửa bên sai (sổ sai thì sửa ở đây, sổ đúng thì ghi `hieu_luc_da_doi_chieu: true` và mở issue bên hs-code-api).

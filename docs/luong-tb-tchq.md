# Luồng 11 — TB-TCHQ: đóng gói lô gửi kho tiền lệ hs-code-api

Tiền lệ phân loại (TB-TCHQ / TB-CHQ) sau khi crawl về **không tự chảy sang đâu cả**. Luồng này biến
dữ liệu crawl trong `data/customs/` thành **"lô" đúng chuẩn** rồi gửi sang
[kho tiền lệ của hs-code-api](https://github.com/ozvietnam/hs-code-api) qua PR — nơi `/api/precedents`
phục vụ người tra cứu.

> **Đọc trước khi làm:** `docs/huong-dan-trich-tb-tchq.md` bên hs-code-api (hướng dẫn gốc về từng trường)
> và `scripts/validate-community.mjs` (luật máy kiểm). Luồng này là bản nối hai đầu, không thay hai tài liệu đó.
>
> **Nguyên tắc vàng: thà thiếu còn hơn sai.** Bản ghi không đủ dữ kiện → để vào báo cáo "cần xử tay",
> KHÔNG nhồi vào lô. Không suy luận, không lấy từ kiến thức riêng.

## Đầu vào → đầu ra

| | Ở đâu |
|---|---|
| Đầu vào | `data/customs/processed/tracuuhs-detail-*.json` (TB đã mở chi tiết: mã 8 số + toàn văn + lý do) hoặc dữ liệu crawl khác cùng dạng |
| Tool đóng gói | `node tools/dong-goi-lo-tb-tchq.mjs` (tuỳ chọn `--vao/--ra/--bao-cao`) |
| Đầu ra | `data/customs/lo/<nguồn>-<ngày>-lot-NN.json` + `BAO-CAO-lot-NN.md` (kể cả danh sách **cần xử tay**) |
| Đích | `data/community/tb-tchq/` bên hs-code-api → `merge-community.mjs` → `data/precedents.json` |

## Các bước

### 0. ĐỐI CHIẾU KHO TRƯỚC KHI NHẬN GÓI — bắt buộc (luật CEO 14/10/2026)

**Không cào trước rồi mới phát hiện trùng.** Trước khi nhận một gói, chạy:

```bash
npm run doi-chieu-kho     # node tools/doi-chieu-kho-tb-tchq.mjs
```

Tool đối chiếu từng TB trong manifest với kho tiền lệ hs-code-api (`precedents.json`, tải trực tiếp —
repo công khai) và ghi **`data/customs/lo/hang-doi-uu-tien.json`**: mỗi gói kèm `chua_co` (TB chưa có
trong kho — giá trị mới thật) · `mong_co` (đã có nhưng lý do < 150 ký tự — **giá trị nâng cấp**) ·
`da_co` (đã có bản đủ — gần như không đáng cào lại).

**Thứ tự giá trị:** TB chưa có ≫ bản mỏng cần nâng cấp > bản đủ (bỏ qua). Nhận gói theo bảng xếp hạng
trong `hang-doi-uu-tien.json` (chưa có nhiều nhất trước), KHÔNG nhận theo thứ tự số gói. Chạy lại
`npm run doi-chieu-kho` sau mỗi đợt gộp để bảng khớp kho mới nhất.

> Số thật 14/10/2026: cả 103 gói chỉ còn **50 TB chưa có + 223 bản mỏng** trên tổng 2.043 — 97,6% đã
> nằm trong kho. Cào tràn lan là lãng phí; đối chiếu trước là điều kiện nhận gói.

### 1. Chuẩn bị dữ liệu gốc

- crawl/parse TB từ `tracuuhs.com` (SPA, 1 load/trang — nhanh) hoặc `customs.gov.vn` (ổn định 100% URL).
- **Che thông tin khách hàng ngay khi crawl**: `##DN##`, `##MST##` — lô là repo công khai, lịch sử git không xoá được.
- Lưu vào `data/customs/processed/` đúng dạng file "detail" hiện có: `records[]` với `so_hieu, nam, ma_hs,
  ten_hang, mo_ta, noi_dung, reasonVi` (envelope `kind/contributor/license/submittedAt/note` cũng giữ).

### 2. Đóng gói lô

```bash
node tools/dong-goi-lo-tb-tchq.mjs --vao data/customs/processed/tracuuhs-detail-<ngày>.json \
  --ra data/customs/lo/tracuuhs-<ngày>-lot-02.json --bao-cao data/customs/lo/BAO-CAO-lot-02.md
```

Tool tự làm theo luật bên nhận: rút `evidence.soHieu` (dòng "Số:" trong văn bản), `evidence.ketLuan`
(chuỗi kết luận nguyên văn có mã), ngày ký → `issuedDate` + `attributes.bieuThue`, dọn description
(bỏ nhãn mục, trị giá, ngoặc cụt, tên nhóm biểu thuế), cân ngoặc reasonVi, rồi **định tuyến từng bản ghi**
vào lô hoặc vào danh sách "cần xử tay" kèm lý do.

### 3. Kiểm bằng validator thật của bên nhận — BẮT BUỘC

```bash
cd <nơi clone hs-code-api>            # repo này cạnh oz-wiki-plhq hoặc clone riêng
git checkout -b tracuuhs/lot-NN-<ngày>
cp <oz-wiki>/data/customs/lo/<tệp lô>.json data/community/tb-tchq/
node scripts/validate-community.mjs    # phải 0 lỗi; cảnh báo "bản mỏng" ghi lại trong PR
```

Lỗi thường gặp và cách sửa: cập nhật lại tool đóng gói bên oz-wiki (đừng sửa tay từng bản ghi), chạy lại,
chép lại file. Nếu validator chặn nhầm (model hàng trùng dạng), **ghi rõ trong PR để người review xác nhận**.

### 4. Gộp kho + mở PR

```bash
node scripts/merge-community.mjs       # gộp vào data/precedents.json (xem số: mới/nâng bản mỏng/trùng)
node scripts/sync-doc-counts.mjs       # nếu số đếm mã có tiền lệ đổi — CI test-doc-counts sẽ đỏ nếu quên
node scripts/test-merge-community.mjs  # 22/22
git add data/community/tb-tchq/<tệp lô>.json data/precedents.json AGENTS.md public/llms.txt
git commit -m "data(tb-tchq): gộp lô <nguồn> NN — X bản ghi (Y mới + Z nâng bản mỏng)"
gh pr create ...                       # mô tả: nguồn, số đạt/số giữ lại, cảnh báo, contributor
```

CI bên nhận (`community-data` workflow) tự chạy `validate-community` trên PR — phải xanh mới được gộp.

### 5. Xử tay danh sách chưa đạt

Mở `BAO-CAO-lot-NN.md` → với mỗi mục: mở `noi_dung` của bản ghi gốc, **đọc toàn văn**, chép đúng theo
hướng dẫn trích (không đoán), rồi bổ sung vào **lô sau** (không sửa lô đã gộp — trùng số hiệu sẽ bị chặn).

## Ba loại TB nghiệp vụ + cặp bài học (CEO 13/10/2026; sổ 14/10/2026)

Trên **lô** gửi hs-code-api giữ mã packer `attributes.loaiTB`. Trên **sổ / detail / index** dùng
`loai_phan_loai` (cùng 3 nhóm; thiếu toàn văn → `CHUA_XAC_DINH`). Mapper: `tools/lib/loai-phan-loai-tb-tchq.mjs`.
Bảng tra: `data/customs/lo/tb-tchq-loai-phan-loai.json`.

| Nghiệp vụ | `loai_phan_loai` (sổ) | `attributes.loaiTB` (lô) | Căn cứ thường gặp |
|---|---|---|---|
| Xin xác nhận / xác định trước mã số | `XAC_DINH_TRUOC` | `XAC_DINH_TRUOC` | Tiêu đề `XÁC ĐỊNH TRƯỚC MÃ SỐ` |
| Kiểm tra và xác định lại mã số | `KIEM_TRA_XAC_DINH_LAI` | `KET_QUA_PHAN_LOAI` | Trong kho hầu hết là tiêu đề `VỀ KẾT QUẢ PHÂN LOẠI…` — ghi `loai_phan_loai_can_cu: proxy_ket_qua_phan_loai_title` (chưa thấy cụm đúng「kiểm tra và xác định lại」trong toàn văn đã nạp) |
| Đính chính kết quả | `DINH_CHINH` | `DINH_CHINH` | Tiêu đề / `loai_vb` đính chính |
| Chưa đủ tín hiệu | `CHUA_XAC_DINH` | — | Chưa có `noi_dung` / bot-wall |

**Luật trích:** loại TB đọc từ tiêu đề văn bản (mapper tự làm). Ca **kết quả khác lần khai**: mã doanh
nghiệp từng khai/cơ quan từng kết luận mà bị bác → ghi vào `confusedWith` (CHỈ mã có nguyên văn; với đính
chính đọc cột "Nội dung đã ban hành"). **Giới hạn nguồn hiện tại:** TB phân loại chỉ ghi "Tên hàng theo
khai báo", KHÔNG ghi mã doanh nghiệp khai — cặp đầy đủ "mã khai → mã kết luận" phải ghép từ nguồn tờ khai
(oz_precedents/`/api/demand` bên hs-code-api) trong đợt sau; đừng tự suy mã khai từ tên hàng.

## Bảng ghi nhớ luật bên nhận (từ 06/10/2026)

| Luật | Ngưỡng |
|---|---|
| `evidence.soHieu` + `evidence.ketLuan` | bắt buộc; ketLuan ≥30 ký tự, chứa mã; reasonVi phải chứa nguyên văn ketLuan |
| `reasonVi` | 80–1000 ký tự; <150 là "bản mỏng" (cảnh báo) |
| `description` | ≥40 ký tự; không nhãn mục, không mã HS, không trị giá, không tên doanh nghiệp, không mã nội bộ `#&` |
| `attributes.bieuThue` | 2012 / 2017 / 2022 theo ngày ký |
| `source.issuedDate` / `source.url` | YYYY-MM-DD / trang chi tiết đã đọc |
| Mỗi tệp | ≤500 bản ghi; một số hiệu + mã chỉ nằm ở một tệp |
| `attributes.loaiTB` | luôn ghi: `XAC_DINH_TRUOC` / `KET_QUA_PHAN_LOAI` / `DINH_CHINH` |
| Riêng tư | repo công khai — không tên doanh nghiệp, MST, số tờ khai, trị giá, liên hệ |

## Mẫu đã chạy (đợt 1, 13/10/2026)

Lô 01: `data/customs/lo/tracuuhs-2026-10-10-lot-01.json` — 261 bản ghi vào, **245 đạt 0 lỗi**, 16 xử tay;
kết quả gộp bên hs-code-api: **+98 tiền lệ mới, +144 nâng bản mỏng** (PR tracuuhs/lot-01).
Lô mẫu này là ví dụ chuẩn — mở ra xem trước khi đóng gói lô của bạn.

## Nhịp & tồn đọng (13/10/2026)

- tracuuhs: mở chi tiết ~2.043 TB còn lại (lô tiếp theo ~280/ngày).
- customs.gov.vn LV313: 1.631 TB chưa nạp — cần kiểm lại PDF sống/chết trước khi tải (2 nguồn báo cáo mâu thuẫn).
- Ưu tiên 3 (2014–2017, CSV Sếp): 2.332 TB — cần TVPL/caselaw (Cloudflare), làm riêng.

## Nạp tầng nội dung TB-TCHQ (tool mới, issue #232)

Ba công cụ Node chạy **độc lập** trên máy chủ Linux — chỉ cần `node` + `pdftotext` +
`pdftoppm` + `tesseract`, không cần gói npm nào, không cần LLM, không gọi mạng ngoài
trừ việc tải PDF từ customs.gov.vn.

| Công cụ | Việc |
|---|---|
| `node tools/tai-pdf-tb.mjs <số hiệu…>` | tra `pdf_url_primary` trong master CSV `data/customs/processed/all-1990-2026.csv`, tải PDF về `--out` (mặc định `/opt/oz-wiki-data/tb-pdf`), ghi log JSONL; link chết → `loi-nap.jsonl` |
| `node tools/trich-noi-dung-tb.mjs <file.pdf>` | `pdftotext -layout` trước; không có lớp chữ thì `pdftoppm -r <dpi>` + `tesseract -l vie --psm 4` từng trang (`--dpi` mặc định 150; đóng gói lô gửi kho tiền lệ thì chạy `--dpi 300`). Rút 5 trường, bỏ tên DN/MST/tờ khai, ghi 1 JSON/TB vào `--out-dir`. Slug có trong sổ đăng ký thì ghi thêm khối `doi_chieu_so` (mã, SHA-256, số hiệu, ngày ký số, tỉ lệ từ của mô tả sổ có trong PDF). `--bo-dem-chu <thư mục NGOÀI kho>` giữ chữ đã OCR theo SHA-256 + tham số để chạy lại không phải OCR lại |
| `node tools/tb-chay-lo.mjs [--limit=N]` | vòng chạy hàng loạt: bỏ TB đã có nội dung, xếp theo nhu cầu thật (`nhu-cau/hang-that.json`) rồi theo số TB trong nhóm, `--limit`/`--offset`, log mỗi 10 TB, Ctrl-C dừng sau khi xong TB đang chạy |

```bash
# đêm: nạp 200 TB kế tiếp, ưu tiên nhóm hay được tra
node tools/tb-chay-lo.mjs --limit=200 \
  --out-dir=data/customs/processed/tb-noi-dung \
  --pdf-dir=/opt/oz-wiki-data/tb-pdf
```

**Luật (không đổi):** thà thiếu còn hơn sai. Trích được thì ghi; không trích được thì
ghi `trang_thai: "khong_trich_duoc"` + lý do cụ thể — KHÔNG bịa. Đã qua OCR thì
`canh_bao_ocr: true`. Mỗi TB 1 tệp JSON: `ten_hang`, `dac_tinh`, `ma_ket_luan_8_so`,
`ly_do` (chuỗi nhóm → phân nhóm → mã), `don_vi_de_nghi`.

**Số hiệu phải khớp số + NĂM.** Số TB-TCHQ đánh số lại theo từng năm, nên `989/TB-TCHQ`
năm 2019 và `989/TB-TCHQ` năm 2022 là hai văn bản khác nhau — khớp số mà lệch năm là
văn bản khác, tool chỉ nhận khớp số + năm.

**Sửa URL trước khi tải.** Master CSV có URL lỗi thật (tiền tố lặp
`https://files.customs.gov.vnhttps://…`, `//` thừa, khoảng trắng trong tên tệp) —
không chuẩn hoá thì nhiều link chết dù file có thật trên server. Một phần tệp của
Tổng cục là ảnh `.tif` chứ không phải PDF → tool ghi `loi-nap.jsonl`, không ghi tệp rỗng.

**Nhịp thật đo được (28/10/2026, 40 TB):** 2 phút 33 giây (~3,8 giây/TB) — 27 TB trích
đủ 5 trường (12 TB phải qua OCR), 13 TB hỏng link (10) hoặc không có PDF trong master
CSV (3). Tốc độ này thay cho ước lượng 2 phút/TB trong issue #232.

### Đọc lại bản scan bằng Google Cloud Vision (22/12/2026)

Tesseract 150 dpi đọc nhoè bản scan: 939/992 tệp `tb-noi-dung` lấy chữ bằng OCR, 58 tệp
`khong_trich_duoc`. `tools/tb-ocr-google.mjs` đọc lại các TB đó bằng Google Cloud Vision
(`files:annotate`, `DOCUMENT_TEXT_DETECTION`, gợi ý tiếng Việt), rồi trích 5 trường bằng
**đúng hàm cũ** (`trichNoiDung` nhận thêm `chuSan` — chữ đã đọc sẵn).

| Công cụ | Việc |
|---|---|
| `tools/lib/ocr-google-vision.mjs` | gửi PDF thẳng cho Vision, tự chia lượt 5 trang; thử lại khi 429/5xx, dừng ngay khi lỗi khoá/quyền |
| `node tools/tb-ocr-google.mjs --out-dir=<thư mục>` | chọn TB (`--chon=ocr` mặc định: TB từng qua Tesseract; `--chon=loi`: TB `khong_trich_duoc`; `--so-hieu=a,b`), tải PDF nếu thiếu, đọc bằng Vision MỘT lần rồi cất `<pdf-dir>/<slug>.vision.txt` (chạy lại không tốn tiền), trích, so với bản cũ → `so-sanh.jsonl`, `ap-dung.jsonl`, `so-sanh-tom-tat.json`. `--toi-da-trang` (mặc định 2500) là trần chi mỗi lượt |

```bash
# khoá Vision nằm NGOÀI repo (repo công khai): biến môi trường hoặc tệp chmod 600
export GOOGLE_VISION_API_KEY_FILE=/duong/dan/khoa-vision
node tools/tb-ocr-google.mjs --chon=ocr --out-dir=/tmp/tb-vision            # đọc + so, không đụng kho
node tools/tb-ocr-google.mjs --chon=ocr --out-dir=/tmp/tb-vision --ap-dung  # chạy lại từ chữ đã cất, chép bản đủ điều kiện
```

**Xếp loại so với bản Tesseract:** `giong` (cùng mã) · `moi_trich_duoc` (cũ lỗi → mới đọc
được) · `doi_ma` (cả hai đọc được, khác mã) · `mat` (cũ đọc được → mới không) · `van_loi`.

**Chỉ chép vào kho khi đã chứng minh được** (`quyetApDung`, ghi từng TB ở `ap-dung.jsonl`):
- `giong` → chép (chữ sạch hơn, mã không đổi);
- `moi_trich_duoc` → chỉ khi số hiệu đọc trong PDF KHỚP số yêu cầu; nếu cùng tệp PDF đang gắn
  cho TB khác (hay gặp: cùng số, khác năm) thì năm trong PDF phải đúng năm yêu cầu;
- `mat` → chỉ khi PDF chứng minh là văn bản KHÁC (bản cũ sai, thay bằng bản "không trích
  được" có lý do);
- `doi_ma`, `van_loi`, còn lại → giữ bản cũ, để người hoặc mô hình mạnh soát theo luật.

**Vision đọc "Số:" thành "Só:"/"Sô:"** → bộ đọc số hiệu (`giaiMaSoHieuTrongVanBan`,
`docSoHieuPDF`) nhận biến thể chữ o khi có dấu hai chấm; trước bản sửa, các TB này lọt bước
đối chiếu số hiệu (ví dụ 6257/2018 thực ra là PDF của TB 6260).

**Giá:** Vision ~1,5 USD/1.000 trang, 1.000 trang đầu mỗi tháng miễn phí.

**Lượt đầu (22/12/2026):** 939 TB từng qua Tesseract, 2.546 trang Vision, 0 lỗi tải PDF, 0 lỗi Vision.
803 TB cùng mã, 43 TB trước không trích được nay đọc được, 58 TB khác mã, 23 TB bản mới không
trích được, 12 TB cả hai không trích được. Đã chép 842 tệp (803 cùng mã + 30 đọc được có số hiệu
khớp + 9 TB bản cũ sai vì PDF là văn bản khác). Giữ bản cũ, chờ soát: 58 khác mã (50 TB có mã
Tesseract không nằm trong biểu thuế, mã Vision thì có), 14 TB mất, 13 TB đọc được nhưng chưa chứng
minh được số hiệu hoặc năm. 12 TB nghi gắn nhầm PDF (ví dụ 7626–7651/2018 trỏ cùng tệp của TB
7656–7659). Danh sách: [bao-cao/tb-ocr-google-vision-2026-12-22.md](../bao-cao/tb-ocr-google-vision-2026-12-22.md).

## Đường thứ hai — đóng gói lô từ PDF gốc customs.gov.vn (hs-code-api#3306)

Đường tracuuhs (mục "Các bước" ở trên) cần HTML chi tiết của tracuuhs.com. Thông báo mới của Cục
Hải quan (TB-CHQ 2025–2026) thường chưa có ở đó nhưng **sổ đăng ký đã ghi** (kèm PDF gốc trong
`raw/download/files.customs.gov.vn/`). Đường thứ hai đóng gói thẳng từ PDF gốc, không cần tracuuhs.

```bash
# 1. Sổ có gì mà kho tiền lệ chưa có (khớp số + NĂM) — chạy TRƯỚC khi gộp lô vào hs-code-api
node tools/doi-chieu-so-voi-kho-tien-le.mjs --kho <hs-code-api>/data/precedents.json \
  --ra data/customs/lo/thieu-so-voi-kho-tien-le-<ngày>.json

# 2. Trích nội dung từng PDF (OCR 300 dpi; bộ đệm chữ để ngoài kho vì chữ thô còn tên doanh nghiệp)
node tools/trich-noi-dung-tb.mjs raw/download/files.customs.gov.vn/<slug>.pdf \
  --so-hieu "<số>/TB-CHQ/<năm>" --dpi 300 --bo-dem-chu /tmp/bo-dem-chu

# 3. Đóng gói — cùng một tool, thêm --vao-noi-dung
node tools/dong-goi-lo-tb-tchq.mjs --vao-noi-dung data/customs/processed/tb-noi-dung \
  --danh-sach data/customs/lo/thieu-so-voi-kho-tien-le-<ngày>.json --hs-code-api <hs-code-api> \
  --ra data/customs/lo/customs-gov-<ngày>-goi-NNN.json --bao-cao data/customs/lo/BAO-CAO-customs-gov-goi-NNN.md
```

Sau đó đi tiếp bước 3–5 như đường tracuuhs (validator bên nhận → gộp → PR). Lô mẫu:
`data/customs/lo/customs-gov-2026-12-23-goi-001.json` (132 bản ghi, validator 0 lỗi).

**Luật của đường này — hai lần đọc độc lập phải khớp, lệch là giữ lại.** OCR đọc sai chữ số là
chuyện thường (`8§.36`, `8S504.40`), nên không trường nào của bản ghi lấy thẳng từ chữ OCR:

| Trường | Lấy từ đâu | Điều kiện để vào lô |
|---|---|---|
| đúng văn bản | SHA-256 của PDF | khớp SHA-256 sổ ghi ở `xac_minh.pham_vi`; sổ không ghi SHA thì số hiệu + năm đọc trong PDF phải khớp |
| `hsCode` | sổ đăng ký | sổ ghi đúng **một** mã, **bằng** mã máy đọc từ PDF, có trong Danh mục và `data/tax.json` của bên nhận |
| `reasonVi` = `evidence.ketLuan` | chữ **Danh mục hàng hoá XNK** (`data/bieu-thue/<bản mới nhất>` của bên nhận) | chuỗi nhóm → phân nhóm → mã đọc từ PDF khớp Danh mục ≥ 0,85 cả chuỗi và từng tầng; thông báo bỏ tầng nào thì bản ghi cũng không thêm tầng đó; dài quá 1.000 ký tự thì giữ lại, không cắt |
| `description` | ghi chú / tiêu đề sổ đăng ký | đã bỏ mệnh đề nhà sản xuất, "của Công ty …", mã số; tên nhà sản xuất sổ nêu còn sót ngoài mệnh đề thì giữ lại cả bản ghi; ≥ 60% số từ phải có trong chữ PDF; gạch có cách hai bên viết liền (xem dưới) |
| `source.issuedDate` | sổ đăng ký | ngày ký số đọc trong PDF (nếu đọc được) không trước ngày sổ ghi và không trễ quá 14 ngày |
| `attributes.loaiTB` | `loai_phan_loai` của sổ, không có thì tiêu đề | không rõ loại thì giữ lại |
| riêng tư | — | qua cả bộ kiểm của kho này **và** `lib/privacy-filter.js` của bên nhận; bên nhận chặn (kể cả chặn nhầm tên hoá chất) thì giữ lại, **không lách** |

**Gạch có cách hai bên (`␠-␠`, `␠–␠`, `␠—␠`) là dấu dành riêng của kho bên nhận.** Trong `data/precedents.json`,
mô tả kiểu cũ có dạng "tên khai - mô tả sau giám định"; bộ thử `thu-sach-hai-phan` của hs-code-api
(`scripts/do-hoi-thoai.mjs#napBoThu`) cắt ca thử đúng theo dấu đó. Mô tả của đường này là **một khối** lấy từ sổ,
gạch trong đó chỉ là khoảng giá trị hay cặp thông số ("175°C - 180°C", "DC 9V - 2.77A"). Để nguyên thì bản ghi bị
cắt nhầm thành ca thử hai phần (đo ở #3306: 3 ca bị cắt giữa thông số điện, bộ thử lệch 1.815 → 1.818). Tool viết
liền gạch (`175°C-180°C`), không đổi chữ nào.

Không tự suy `girRule` / `confusedWith`. Bản ghi kho không ghi năm mà trùng số + mã thì coi là đã có.
Mọi thông báo không vào lô nằm trong báo cáo `BAO-CAO-customs-gov-goi-NNN.md` kèm lý do (mã lý do
ở `LY_DO_GIU`, `tools/lib/lo-noi-dung-tb.mjs`). Sai ở đâu thì sửa tool + thêm ca vào
`tools/test/test-lo-noi-dung-tb.mjs`, không sửa tay tệp lô.

## Điền tên hàng vào `ten` của thông báo mang tên giả (issue #1326)

Bản ghi sinh tự động từ tracuuhs.com mang tên giả `Phân loại mã HS theo tracuuhs.com (NNNN.NN.NN)`,
nên tra theo tên hàng không ra. Tool điền tên theo quy ước của các thông báo đã có tên:
`<tiêu đề thông báo> (<tên hàng đã rút gọn>, mã số NNNN.NN.NN)`.

```bash
node tools/dien-ten-hang-tb.mjs                      # chỉ kiểm, không ghi, in thống kê
node tools/dien-ten-hang-tb.mjs --ghi                # ghi vào registry/van-ban/
node tools/dien-ten-hang-tb.mjs --con-lai            # bảng các bản còn tên giả kèm lý do
node tools/dien-ten-hang-tb.mjs --mau 30 --seed 1326 # mẫu ngẫu nhiên có seed để soát tay
```

**Luật (không đổi):** khớp số + loại + NĂM; mã trong `ten` mới phải trùng mã sổ đã ghi (lệch → không
điền); không tên doanh nghiệp / MST / số tờ khai / trị giá; chỉ đổi `ten` và thêm `ghi_chu` nêu nguồn
(tên hàng là chữ máy ghép, không phải trích yếu nguyên văn). Thứ tự nguồn và lý do ghi ở đầu tệp tool.
Chạy lại được: sau mỗi đợt nạp thêm lô / nội dung trích PDF, chạy lại để điền tiếp các bản còn lại.

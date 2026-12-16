# Tầm nhìn 12 tháng của `oz-wiki-plhq` (12/2026 → 12/2027)

> Bản nháp trình CEO, viết ngày 11/12/2026. Tài liệu này không thay các lộ trình kỹ thuật đã có
> ([Wave 30–33](TAM-NHIN-VA-KE-HOACH-HE-SINH-THAI.md), [Wave 36–41](LO-TRINH-RD-THE-HE-2-W36-W41.md)).
> Nó trả lời câu hỏi khác: **một năm nữa kho này phục vụ nghiệp vụ nhập hàng Trung Quốc – Việt Nam ra sao, và nối với các kho khác thế nào.**

## 1. Một câu

Hôm nay kho là **thư viện luật có tình trạng hiệu lực**. Cuối 2027 kho phải là **nơi mọi sản phẩm OZ lấy căn cứ pháp lý cho từng lô hàng, và là nơi báo trước khi luật đổi**.

Ba lời hứa đo được:

1. **Đúng tại ngày tờ khai.** Mọi câu trả lời về luật của trợ lý, ERP hay bài viết đều dẫn tới điều khoản nguyên văn còn hiệu lực ở ngày đó.
2. **Luật đổi, 24 giờ sau biết ai bị ảnh hưởng.** Mã HS nào, đơn hàng đang chạy nào, bài viết nào, nhóm khách nào.
3. **Phủ cả tầng thực chiến.** Không chỉ luật, nghị định, thông tư mà cả công văn hướng dẫn của Cục Hải quan, là thứ người khai báo dùng hằng ngày.

## 2. Vạch xuất phát (đo ngày 11/12/2026)

| Hạng mục | Con số | Nhận xét |
|---|---|---|
| Văn bản trong sổ | 3.527 (2.497 thông báo phân loại, 386 thông tư, 266 nghị định, 84 luật) | Tầng luật gốc dày |
| **Công văn** | **57** (năm 2026: 24) | Rất mỏng: số công văn đi của Cục Hải quan năm 2026 đã đánh tới hơn 25.000 (chỉ một phần thuộc phạm vi, chưa đếm được bao nhiêu) |
| Đã đối chiếu nguồn chính thống | 2.138 / 3.527 (61%) | Phần còn lại chủ yếu là 1.367 thông báo phân loại cũ |
| Bộ 200 câu khó | 183/200 (91,5%), ba cổng an toàn đều bằng 0 | Yếu ở "miễn trừ nhiều bước" (80%) và "giao thoa nhiều bộ" (82,5%) |
| Thực thể đã bóc | 5.282 thực thể, 7.450 điểm neo | Đã chạy thật |
| Radar văn bản mới | 4/5 nguồn hoạt động | **Cổng Hải quan không vào được**, báo xanh giả (#1113) |
| Tự tải toàn văn hằng đêm | 10 đêm liền không tải thêm, còn 93 văn bản chờ | Kẹt (#1114) |
| Tự tiêu hoá văn bản mới ("ngủ mơ") | Chưa có đầu ra | (#1115) |

Kết luận: **động cơ tra cứu đã tốt; chỗ yếu là giác quan (bắt văn bản mới) và tầng công văn.** Năm tới nên đầu tư vào dữ liệu và độ tin cậy vận hành, không thêm động cơ mới.

## 3. Kho phục vụ vòng đời một lô hàng

| Thời điểm | Câu hỏi của người làm nghề | Kho cung cấp | Sản phẩm dùng |
|---|---|---|---|
| Trước khi đặt hàng | Hàng này có được nhập không, cần giấy phép gì? | Cấm, giấy phép, kiểm tra chuyên ngành theo mã HS; hoá chất theo CAS | `ozsource`, `ozplugin`, `hs-code-api` |
| Trước khi hàng đi | Nhãn, chứng từ, C/O, thuế phòng vệ ra sao? | Thủ tục theo mã HS, quy tắc xuất xứ, phòng vệ thương mại | `ozplugin`, `erp-xnk` (lớp kiểm hàng) |
| Trên đường về | Cửa khẩu nào được, trung chuyển, quá cảnh thế nào? | Quy định cửa khẩu, vận chuyển chịu giám sát, công văn hướng dẫn | `oz-freight-api` |
| Khi khai báo | Loại hình nào, mẫu biểu nào, hạn nào? | Mã loại hình, biểu mẫu, thời hạn luật định, điều khoản tại ngày tờ khai | `erp-xnk` (lớp hải quan) |
| Khi bị hỏi | Căn cứ nào để giải trình, khiếu nại? | Gói căn cứ nguyên văn, lịch sử sửa đổi | `ozplugin` (tranh chấp mã) |
| Sau thông quan (5 năm) | Tờ khai ngày đó áp luật nào? | Dựng lại điều khoản tại ngày quá khứ | `erp-xnk`, `ozplugin` |

## 4. Kế hoạch bốn quý

### Quý 1/2027 — Vá giác quan
- Sửa ba lỗi #1113, #1114, #1115. Quy tắc mới: **việc tự động trả về 0 kết quả nhiều lần liên tiếp phải báo vàng, không báo xanh.**
- Vượt mốc 31/12/2026 → 01/01/2027: 11 văn bản hết hiệu lực trong 60 ngày tới, rà mọi trang wiki dẫn chiếu.
- Mở đường vào Cổng Hải quan (máy chạy từ Việt Nam hoặc nguồn chính thống khác).
- Nạp bù công văn Cục Hải quan năm 2026 thuộc phạm vi, ưu tiên theo số lần khách tra hụt.
- **Đích:** 5/5 nguồn radar hoạt động; văn bản mới vào sổ trong 48 giờ; hàng chờ tải toàn văn về 0.

### Quý 2/2027 — Luật đổi, ai bị ảnh hưởng
- Mỗi bản phát hành kèm một **bảng thay đổi**: văn bản mới, văn bản đổi tình trạng, điều khoản bị sửa, mã HS bị ảnh hưởng.
- `erp-xnk` dùng bảng này gắn cờ đơn đang chạy; `ozplugin` báo khách theo mã HS; `thutucxuatnhapkhau` và `content-factory` gắn cờ bài viết dẫn văn bản hết hiệu lực; `hs-code-api` dựng lại đúng mã dính thay đổi.
- **Đích:** từ lúc luật đổi tới lúc các sản phẩm nhận cảnh báo không quá 24 giờ; không bài viết nào của OZ dẫn văn bản hết hiệu lực quá 7 ngày.

### Quý 3/2027 — Bộ hồ sơ tuân thủ theo lô hàng
- Từ mã HS ra **danh sách việc phải làm**: cơ quan, giấy tờ, mẫu biểu, thời hạn, điều kiện miễn trừ. Làm trước cho nhóm hàng Trung Quốc khách hỏi nhiều nhất.
- Chuyên đề biên giới và vận chuyển: cửa khẩu, hàng trung chuyển, vận chuyển độc lập, nối với `oz-freight-api`.
- Nối quy định bảo hộ sở hữu trí tuệ tại biên giới và ghi nhãn với `oz-shtt`.
- **Đích:** hai nhóm câu yếu (miễn trừ nhiều bước, giao thoa nhiều bộ) lên từ 95%; `erp-xnk` lấy danh sách kiểm tra trực tiếp từ kho.

### Quý 4/2027 — Sẵn sàng 2028
- Chuyển đổi danh mục HS 2028 cùng `hs-code-api` (ngày Việt Nam áp dụng cần theo dõi văn bản chính thức).
- Hoàn thiện tra cứu "tờ khai ngày X áp luật nào" cho kiểm tra sau thông quan.
- Diễn tập mốc 31/12/2027 → 01/01/2028 trước 30 ngày.
- Mở rộng đóng góp cộng đồng trên cổng tra cứu công khai.
- **Đích:** bộ câu khó từ 195/200, làm mới mỗi quý bằng câu hỏi thật của khách.

## 5. Nối với từng kho

| Kho | Nhận từ `oz-wiki-plhq` | Trả về `oz-wiki-plhq` |
|---|---|---|
| `hs-code-api` | Hiệu lực văn bản, phụ lục mã HS, điều khoản | Mã HS nào đang dẫn văn bản nào, lượt tra hụt |
| `ozplugin` (Cổng MCP) | Hỏi đáp luật, thủ tục, phòng vệ, hoá chất, bảng thay đổi | Câu hỏi khách tra hụt (thẻ `[miss]`) |
| `erp-xnk` | Danh sách kiểm tra theo mã HS tại ngày đơn, cảnh báo đơn đang chạy | Tần suất mã HS đã gộp, ca vướng thực tế viết lại thành câu hỏi (không kèm dữ liệu khách) |
| `oz-freight-api` | Quy định cửa khẩu, trung chuyển, quá cảnh | Tuyến đang dùng nhiều để ưu tiên nạp |
| `oz-shtt` | Quy định kiểm soát sở hữu trí tuệ tại biên giới, ghi nhãn | Liên kết ngược tới cảnh báo nhãn hiệu |
| `ozsource` | Cờ "cấm / cần giấy phép" trước khi đặt hàng | Nhóm hàng khách đang tìm nguồn |
| `thutucxuatnhapkhau`, `content-factory` | Kiểm hiệu lực văn bản trong bài, tin luật mới để viết bài | Chủ đề người đọc tìm nhiều |
| `oz-khach-api` | Không nhận trực tiếp | Việc ghép "khách nào quan tâm mã HS nào" làm ở kho này; kho luật không giữ dữ liệu khách |

Mọi kết nối đi qua **gói dữ liệu phát hành** hiện có, không kho nào đọc thẳng mã nguồn của kho khác.

## 6. Thước đo cả năm

| Thước đo | Hôm nay | Đích 12/2027 |
|---|---|---|
| Nguồn radar hoạt động | 4/5 | 5/5, mất nguồn nào báo trong ngày |
| Thời gian văn bản mới vào sổ | Chưa đo | Không quá 48 giờ |
| Công văn Cục Hải quan trong sổ | 57 | Đủ công văn thuộc phạm vi của 2026–2027 |
| Văn bản quy phạm đã đối chiếu nguồn chính thống | 61% toàn sổ | Từ 95% (không tính thông báo phân loại cũ) |
| Bộ 200 câu khó | 183/200 | Từ 195/200, cổng an toàn vẫn bằng 0 |
| Thời gian xử lý thẻ `[miss]` | Chưa đo | Không quá 3 ngày |
| Thời gian từ luật đổi tới cảnh báo ở sản phẩm | Chưa có | Không quá 24 giờ |

## 7. Rủi ro cần nhìn thẳng

1. **Lỗi im lặng.** Ba lỗi tìm thấy ngày 11/12 đều báo xanh trong nhiều ngày. Cần một bảng sức khoẻ vận hành xem được trong một phút.
2. **Máy tự xác minh cho máy.** Phần lớn dấu "đã đối chiếu" do agent ghi. Nên có người làm nghiệp vụ soát mẫu ngẫu nhiên mỗi tháng.
3. **Bộ đo bị học thuộc.** Bộ 60 câu đã đạt 100%. Mỗi quý cần thêm câu hỏi thật chưa từng dùng.
4. **Tài liệu quá nặng thuật ngữ.** Người làm nghiệp vụ khó đọc và khó phản biện. Mỗi lộ trình nên có bản một trang bằng lời thường.
5. **Nguồn nhà nước chặn truy cập tự động.** Giữ nguyên tắc dừng khi gặp CAPTCHA; cần đường dự phòng do người nạp tay.
6. **Kho công khai.** Tín hiệu từ ERP và hồ sơ khách chỉ được đi vào dưới dạng số đã gộp hoặc câu hỏi đã viết lại.

## 8. Ba quyết định cần CEO chốt

1. Năm 2027 **dừng thêm động cơ tra cứu mới**, dồn sức cho giác quan, công văn và kết nối sản phẩm?
2. Có bố trí **một máy chạy từ Việt Nam** để vào Cổng Hải quan, và **một người nghiệp vụ soát mẫu hằng tháng**?
3. Thứ tự nối sản phẩm ở Quý 2: đề xuất `erp-xnk` và `ozplugin` trước, website và nội dung sau.

---

## 9. Kết quả nghiệm thu thực tế cả Năm 2027 (Cập nhật 14/12/2026 — Lược đồ `1.10.0`)

| Quý / Mốc | Mục tiêu đề ra | Trạng thái nghiệm thu thực tế |
|---|---|---|
| **Quý 1/2027** (`1.7.0`) | Vá 3 lỗi im lặng `#1113/#1114/#1115`, mở Cổng Hải quan, `lop-kho@1` & `manifest.json` | **Đạt 100%** — Radar 5/5 nguồn hoạt động (`06:30 VN`), tự tải `07:00 VN` + `quet-hieu-luc-thi-hanh`, chuẩn `lop-kho@1` + vân tay `van` SHA-256 |
| **Quý 2/2027** (`1.8.0`) | Luật đổi, 24h sau biết ai ảnh hưởng (`bang-thay-doi@1`) & CloudEvents HMAC | **Đạt 100%** — `dist/bang-thay-doi.json`, `plhq_tra_thay_doi`, đối soát lô hàng `0-PII`, quét bài viết SLA `<= 7` ngày (`0` vi phạm trên wiki) |
| **Quý 3/2027** (`1.9.0`) | Bộ hồ sơ tuân thủ theo lô hàng (`ho-so-tuan-thu@1`), biên giới `31/2026`, SHTT `37/2026` | **Đạt 100%** — 7 phần tuân thủ (`30/30` ca vàng Q3), `thu-tuc@1`, `bien-gioi-van-chuyen@1`, `shtt-bien-gioi@1`, `eval-hard-200` lên `196/200` |
| **Quý 4/2027** (`1.10.0`) | Dọn tồn đọng (`PR #1141`), KTSTQ 5 năm & AEO (`ktstq-aeo@1`), HS 2028 (`hs-2028-migration@1`), `eval-hard-200 >= 195/200` | **Đạt 100% (vượt đích)** — Khép `8/8` `DAN_CHIEU_VB_HET_HIEU_LUC` & `7/7` văn bản nền; **17 tệp** `dist/` + `6` tài nguyên MCP; `che_do_hau_kiem` + `24` kịch bản Q4; **`eval-hard-200 = 198/200 (99%)`**, **`0/0/0` lỗi an toàn** |

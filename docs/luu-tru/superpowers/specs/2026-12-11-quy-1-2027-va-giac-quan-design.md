# Thiết kế — Quý 1/2027 "Vá giác quan"

> **Trạng thái:** bản nháp, CHỜ CEO DUYỆT. Chưa duyệt thì không viết mã.
> **Ngày:** 11/12/2026 · **Bước 2** trong quy trình chuẩn (tầm nhìn → **thiết kế** → kế hoạch thực thi → thực thi).
> **Phạm vi:** chỉ Quý 1/2027 của [tầm nhìn 12 tháng](../../TAM-NHIN-2027.md). Mỗi quý sau có bản thiết kế riêng, viết khi quý đó bắt đầu.
> **Kế hoạch thực thi đi kèm:** [`../plans/2026-12-11-quy-1-2027-va-giac-quan.md`](../plans/2026-12-11-quy-1-2027-va-giac-quan.md)

## 1. Vấn đề

Động cơ tra cứu đã tốt (bộ 200 câu khó: 183/200, ba cổng an toàn bằng 0). Chỗ yếu là **giác quan**: kho không tự biết khi nào mình bị mù.

Bằng chứng đo ngày 11/12/2026:

| # | Hiện tượng | Bằng chứng |
|---|---|---|
| 1 | Trạm Cổng Hải quan báo xanh khi không vào được trang | 4/4 lần chạy "thành công", 0 văn bản; radar hằng ngày ghi `customs: fetch failed` (#1106, #1110). Xem #1113 |
| 2 | Tự tải toàn văn kẹt 10 đêm | Đêm nào cũng chọn lại 5 văn bản đầu hàng, cả 5 đều lỗi, lỗi không được ghi lại. Chạy lại tại máy ngày 11/12: 1 lệch số hiệu, 2 liên kết chết (HTTP 404), 2 PDF bản quét cần OCR. Còn 93 văn bản chờ. Xem #1114 |
| 3 | "Ngủ mơ" không để lại đầu ra | Chỉ ghi vào bản tóm tắt lần chạy. Xem #1115 |
| 4 | Tầng công văn rất mỏng | 57 công văn trong 3.527 văn bản. Công văn 25181/CHQ-GSQL (08/12/2026) phải nạp tay (#1112) |
| 5 | Không đo được độ trễ | Chưa có số "văn bản ban hành bao lâu thì vào sổ" |
| 6 | 11 văn bản hết hiệu lực trong 60 ngày tới | [`bao-cao/diem-mu.md`](../../../../bao-cao/diem-mu.md), phần lớn rơi vào 31/12/2026 |

## 2. Đích cuối quý (31/03/2027)

| Mã | Đích | Cách đo |
|---|---|---|
| Đ1 | Không còn xanh giả | Mọi việc chạy theo lịch đều ghi trạng thái `OK / CẢNH BÁO / LỖI`; lỗi nguồn hoặc "0 kết quả khi còn việc" không bao giờ ra `OK` |
| Đ2 | 5/5 nguồn radar có dữ liệu thật | Thẻ sức khoẻ vận hành 14 ngày liên tiếp không có nguồn nào `LỖI` |
| Đ3 | Hàng chờ tải toàn văn không kẹt | Không văn bản nào bị thử lại quá 3 đêm mà không có lý do được ghi vào sổ |
| Đ4 | Biết độ trễ | Báo cáo tuần có trung vị và mức 90% của "ngày ban hành → ngày vào sổ"; đích trung vị ≤ 48 giờ với 4 nguồn đang chạy |
| Đ5 | Công văn 2026 thuộc phạm vi có trong sổ | Có danh sách kiểm kê; 100% mục trong danh sách có tệp sổ (kể cả mức "chưa xác minh" có ghi lý do) |
| Đ6 | Qua mốc 01/01/2027 sạch | Không trang wiki nào dẫn văn bản hết hiệu lực như đang hiện hành; `expiredTop1 = 0` giữ nguyên |
| Đ7 | Có người soát mẫu | Mỗi tháng một thẻ soát 20 văn bản ngẫu nhiên, có kết quả ghi lại |

## 3. Không làm trong quý này

- Không thêm động cơ tra cứu, lược đồ dữ liệu lớn hay tệp `dist/` mới.
- Không làm Pha 2 của "ngủ mơ" (sinh đề xuất). Việc đó cần bản thiết kế riêng.
- Không vượt CAPTCHA, không giả danh. Gặp chặn thì dừng và báo, như quy tắc hiện có.
- Không đụng ranh giới với `hs-code-api` (không phân loại HS, không thuế suất).
- Chưa nối sản phẩm khác (ERP, plugin, website). Đó là Quý 2.

## 4. Thiết kế

### 4.1. Hợp đồng sức khoẻ vận hành

Mỗi việc chạy theo lịch (`radar-va-hieu-luc`, `tram-hai-quan-tuan`, `tu-tai-toan-van`, `ngu-mo`, `bao-cao-tuan`) kết thúc bằng một bản ghi cùng khuôn:

```json
{ "viec": "tram-hai-quan", "luc": "2026-12-11T22:30:00Z", "trang_thai": "CANH_BAO",
  "con_viec": 93, "da_xu_ly": 0, "moi": 0, "ly_do": ["LOI_TRAM: fetch failed"] }
```

Quy tắc tính trạng thái dùng chung một hàm (`tools/lib/suc-khoe.mjs`):

- Nguồn lỗi, bị chặn, hoặc không có dữ liệu → tối thiểu `CANH_BAO`.
- `con_viec > 0` mà `da_xu_ly = 0` → `CANH_BAO`.
- `CANH_BAO` 3 lần liên tiếp cùng một việc → `LOI`, lần chạy đó **đỏ** để GitHub tự gửi thông báo.

**Nơi lưu:** một thẻ cuốn chiếu "Sức khoẻ vận hành (tự động)", cập nhật sau mỗi lần chạy, giống cách làm của #796 và #69. Số lần cảnh báo liên tiếp đọc từ nội dung thẻ lần trước.

Phương án đã cân nhắc và loại:
- *Ghi tệp vào `main` mỗi đêm:* gây nhiễu lịch sử và xung đột với bot dựng lại `dist/`.
- *Dịch vụ giám sát bên ngoài:* thêm phụ thuộc, trái nguyên tắc gọn nhẹ của kho.

### 4.2. Đường vào Cổng Hải quan

Làm theo hai bước, bước sau phụ thuộc kết quả bước trước.

**Bước A — chẩn đoán (không cần quyết định gì):** cho trạm lộ trạng thái thật (4.1), rồi đo cùng một địa chỉ từ máy chạy của GitHub và từ một máy ở Việt Nam.

**Bước B — chọn đường:**

| Phương án | Ưu | Nhược | Đề xuất |
|---|---|---|---|
| B1. Máy ở Việt Nam chạy trạm theo lịch, tự mở PR `auto/nap-hai-quan` bằng khoá quyền hẹp | Vào được nếu nguyên nhân là chặn theo vùng; tách khỏi máy chạy công khai | Cần một máy bật thường trực | **Chính** |
| B2. Máy chạy riêng đăng ký thẳng vào kho | Ít mã hơn | Kho công khai: PR lạ có thể chạy mã trên máy công ty. Không an toàn | Loại |
| B3. Đầu mối từ trang tổng hợp bậc B, vào sổ ở mức "chưa xác minh, thiếu bản gốc" | Không phụ thuộc Cổng Hải quan | Phải kiểm điều khoản sử dụng của trang; có trang chặn truy cập tự động | Khảo sát trước, chưa cam kết |
| B4. Người nạp tay qua mẫu thẻ "Văn bản mới" | Luôn chạy được | Phụ thuộc người | **Luôn giữ làm dự phòng** |
| B5. Tor (đã có hướng dẫn trong `docs/thu-thap/`) | Đã có tài liệu | Không ổn định cho việc chạy theo lịch | Chỉ dùng tay khi cần |

### 4.3. Hàng chờ tải toàn văn

Nguyên tắc: **lỗi là dữ liệu, phải vào sổ.** Lược đồ đã có sẵn `xac_minh.chan` và công cụ đã biết bỏ qua ba mã chặn; chỗ thiếu là công cụ không tự ghi mã chặn khi gặp lỗi.

| Lỗi gặp khi tải | Ghi vào sổ (cùng PR tự động) | Việc tiếp |
|---|---|---|
| Liên kết chết (404) | `chan.ma: THIEU_PDF_A`, ghi địa chỉ đã thử | Người hoặc agent tìm địa chỉ đúng |
| PDF không khớp số hiệu, tên | `chan.ma: SO_HIEU_LECH` | Soát lại nguồn |
| PDF bản quét | **Không chặn.** Vẫn lưu tệp gốc, chuyển sang hàng chờ OCR đã có (`tools/ocr-raw.mjs`) | OCR rồi trích điều khoản |

Lỗi mạng tạm thời (hết giờ, 5xx) không ghi mã chặn ngay; chỉ ghi sau 3 đêm liên tiếp.

Phương án loại: *xoay vòng hoặc chọn ngẫu nhiên ứng viên mỗi đêm.* Cách này hết kẹt nhưng che mất lỗi, và đêm nào cũng tải lại những liên kết đã biết là chết.

### 4.4. Công văn Cục Hải quan

- **Thuộc phạm vi:** công văn hướng dẫn chung về thủ tục, giám sát, thuế, kiểm tra chuyên ngành gửi các Chi cục hoặc trả lời doanh nghiệp mà cách xử lý áp dụng được cho trường hợp tương tự. **Ngoài phạm vi:** nhân sự, tài chính nội bộ, vụ việc cá biệt không có giá trị tham chiếu.
- **Hai mức vào sổ:** có PDF gốc → đã xác minh, kèm trang wiki. Chỉ có đầu mối → "chưa xác minh" + `chan: THIEU_PDF_A`, **không** viết trang wiki, **không** ghi quan hệ. Cách này đã áp dụng cho 24259 và 25181.
- **Thứ tự nạp:** theo số lần khách tra hụt (thẻ `[miss]`), rồi tới các chủ đề vận chuyển, giám sát, nhãn hàng hoá.
- **Con số đích** chỉ đặt sau khi có danh sách kiểm kê; hôm nay chưa đếm được bao nhiêu công văn thuộc phạm vi.

### 4.5. Mốc 31/12/2026 → 01/01/2027

Công cụ đã đủ (`dien-tap-ngay-g.mjs`, `chuyen-hieu-luc.mjs`, thẻ canh hiệu lực #796). Việc cần làm là chạy theo trình tự: diễn tập trước 20/12, rà trang wiki dẫn 11 văn bản sắp hết, cắt chuyển ngày 01/01, chạy lại bộ đo.

### 4.6. "Ngủ mơ" Pha 1

Kết quả mỗi đêm (dẫn chiếu chéo, lệch vân tay, văn bản mồ côi) ghi vào một thẻ cuốn chiếu riêng và báo trạng thái theo 4.1. Không thêm tính năng.

### 4.7. Đo độ trễ

Với văn bản ban hành trong 90 ngày gần nhất: độ trễ = ngày tệp sổ xuất hiện lần đầu trong lịch sử kho trừ `ngay_ban_hanh`. Báo cáo tuần in trung vị, mức 90% và tách theo nguồn. Không đổi lược đồ sổ.

### 4.8. Soát mẫu hằng tháng

Công cụ rút 20 văn bản ngẫu nhiên (hạt giống là tháng, để ai chạy cũng ra cùng mẫu) trong số văn bản do agent đánh dấu đã đối chiếu, mở một thẻ dạng danh sách kiểm. Người làm nghiệp vụ mở nguồn gốc và tích từng dòng. Sai thì mở thẻ "Sai hiệu lực" theo luồng hiện có.

## 5. Kiểm thử

- Mỗi việc viết test trước, dùng dữ liệu mẫu ngoại tuyến (radar đã có chế độ ngoại tuyến). Không test nào gọi mạng thật.
- Ca bắt buộc: trạm lỗi → không `OK`; 3 cảnh báo liên tiếp → `LOI`; 404 → ghi `THIEU_PDF_A`; lệch số hiệu → ghi `SO_HIEU_LECH`; PDF quét → vào hàng OCR, không bị chặn.
- `npm test`, `eval:retrieval`, `eval:holdout --strict`, `eval:hard-200` không được tụt so với ngày 11/12/2026.

## 6. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Cổng Hải quan chặn cả máy ở Việt Nam | Giữ B4 (nạp tay); khảo sát B3 song song |
| Thẻ cảnh báo quá nhiều, bị bỏ qua | Một thẻ cuốn chiếu duy nhất; chỉ `LOI` mới làm đỏ |
| Ghi mã chặn sai làm văn bản bị bỏ quên | Mã chặn tự động luôn kèm ngày và việc tiếp; báo cáo tuần liệt kê mã chặn quá 30 ngày |
| Khoá quyền trên máy công ty bị lộ | Khoá chỉ có quyền mở PR vào một nhánh; không có quyền gộp |

## 7. Việc cần CEO quyết trước khi thực thi

1. Duyệt bản thiết kế này (đặc biệt mục 3 "không làm").
2. Có bố trí **một máy ở Việt Nam** cho phương án B1 không? Không có thì quý này dừng ở B4 và khảo sát B3.
3. Ai là **người nghiệp vụ soát mẫu** hằng tháng (mục 4.8)?
4. Có chấp nhận đưa công văn vào sổ ở mức "chưa xác minh" khi mới chỉ có đầu mối (mục 4.4)?

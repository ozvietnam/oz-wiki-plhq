# Khảo sát đầu mối công văn Cục Hải quan & cổng pháp luật (V8)

> Thực hiện ngày `2026-12-13` từ trạm Việt Nam (`Mac M4`) nhằm chọn kênh phát hiện công văn `CHQ-GSQL` / `CHQ-TXNK` / `CHQ-CNTT` sau khi thử nghiệm `V6` xác nhận `customs.gov.vn` chặn trình duyệt headless bằng CAPTCHA.

## 1. Bảng đo thực địa ngày `2026-12-13`

| Cổng / Nguồn | Bậc | Kết quả đo `robots.txt` / HTTP (VN) | Kết luận sử dụng |
|---|---|---|---|
| `https://www.customs.gov.vn` | **A** | `curl` trả shell SPA `13.973` byte (HTTP 200); Playwright headless từ VN (`1` tab, `delay 1500ms`) kích hoạt **`BI_CHAN_CAPTCHA`** | Không tự cào headless (`V6`); giữ trạm giám sát trạng thái trung thực (`LOI_TRAM` / `BI_CHAN_CAPTCHA`), tuyệt đối **không** giải hoặc vượt CAPTCHA |
| `https://vanban.chinhphu.vn` | **A** | `robots.txt` HTTP `200` (`Allow: /`) | **Dùng chính**: nguồn bậc A tải HTML/PDF QPPL & quyết định hợp lệ |
| `https://congbao.chinhphu.vn` | **A** | `robots.txt` HTTP `200` (`Allow: /`), có RSS `cac-van-ban-moi-ban-hanh.rss` | **Dùng chính**: quét radar Công báo và tải văn bản bậc A |
| `https://www.mof.gov.vn` | **A** | HTTP `200` (Cổng TTĐT Bộ Tài chính — cơ quan chủ quản Cục Hải quan) | **Dùng chính**: tra cứu công văn, thông báo điều hành hải quan/thuế ở nguồn bậc A |
| `https://luatvietnam.vn` | **B** | `robots.txt` HTTP `200` (`Disallow` chọn lọc theo từng đường dẫn) | **Chỉ làm radar gợi ý số hiệu**: chỉ đọc metadata công khai ngoài vùng `Disallow`, **không** lưu toàn văn Bậc B vào kho |
| `https://dulieuphapluat.vn` | **B** | `robots.txt` HTTP `200` | **Radar gợi ý số hiệu dự phòng**: trích số hiệu/ngày ban hành để tìm ngược nguồn Bậc A; không lưu toàn văn Bậc B |
| `https://thuvienphapluat.vn` | **B** | HTTP `403` (Cloudflare Managed Challenge) | **Loại khỏi pipeline tự động**: tuyệt đối không vượt challenge tự động |
| `https://haiquanonline.com.vn` | **B** | Lỗi phân giải DNS từ trạm đo | **Không khả dụng**: không cấu hình vào lịch tự động |

## 2. Phương án kiến trúc được chọn (`B3 + B4`)

Do `V6` xác nhận phương án `B1` (`headless` trên máy Việt Nam) bị `customs.gov.vn` chặn CAPTCHA ngay lượt đầu, dự án **chốt phương án `B3 + B4`** theo [đặc tả Q1/2027](../luu-tru/superpowers/specs/2026-12-11-quy-1-2027-va-giac-quan-design.md):

1. **`B3` (Đa nguồn Bậc A + Radar gợi ý Bậc B sạch phép)**:
   - Radar tự động quét `vanban.chinhphu.vn`, `congbao.chinhphu.vn`, `mof.gov.vn` (Bậc A) và chỉ dùng tìm kiếm chỉ mục công khai (hoặc Bậc B tôn trọng `robots.txt`) để phát hiện **số hiệu công văn CHQ mới** trong phạm vi thủ tục hải quan, mã loại hình, trị giá, xuất xứ, kiểm tra chuyên ngành (`CHQ-GSQL`, `CHQ-TXNK`, `CHQ-CNTT`).
2. **`B4` (Nạp có kiểm soát & trung thực `THIEU_PDF_A`)**:
   - Nếu tìm được tệp gốc hoặc bản công bố Bậc A (`mof.gov.vn`, `datafiles.chinhphu.vn`, `vanban.chinhphu.vn`, `congbao.chinhphu.vn`): tải tệp gốc vào `raw/download/`, chạy OCR/kiểm định và đăng ký `xac_minh.muc: NGUON_A`.
   - Nếu công văn Cục Hải quan mới phát hiện từ thông tin bên thứ ba nhưng `customs.gov.vn` chặn CAPTCHA nên chưa tải được PDF Bậc A: chỉ tạo hồ sơ theo dõi trung thực ở trạng thái `tinh_trang: CHUA_XAC_MINH`, `xac_minh.muc: CHUA_XAC_MINH`, `xac_minh.chan.ma: THIEU_PDF_A` kèm lý do và nguồn đối chiếu, **tuyệt đối không gắn `NGUON_A` giả**.

## 3. Ranh giới tuân thủ

- Tuân thủ 100% `robots.txt` và điều khoản truy cập từng tên miền.
- Không lưu trữ toàn văn sao chép từ cổng Bậc B làm tài nguyên trích dẫn pháp lý (`NGUON_A` bắt buộc từ tên miền nhà nước trong `registry/nguon-uy-tin.yaml`).
- Xem quy trình chạy trạm kiểm tra `customs.gov.vn` và cờ báo sức khoẻ tại [tram-hai-quan-may-viet-nam.md](./tram-hai-quan-may-viet-nam.md).

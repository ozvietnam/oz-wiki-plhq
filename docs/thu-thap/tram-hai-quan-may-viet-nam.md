# Quy trình Trạm Cổng Hải quan từ máy Việt Nam & quy tắc chống vượt CAPTCHA (V7)

> Tài liệu vận hành `tools/tram-hai-quan-headless.mjs` và tích hợp bảng `"Sức khoẻ vận hành (tự động)"` (`V1`, `V2`, `V3`, `V6`, `V7`).

## 1. Kết luận thực nghiệm `V6` (`2026-12-13`)

Khi chạy `chayTramHaiQuanHeadless` từ hạ tầng mạng tại Việt Nam (`1` trình duyệt Chromium `1255`, `1` tab tuần tự, `--delay-ms 1500`) tới `https://www.customs.gov.vn/index.jsp?pageId=8&cid=1294`:

- Từ GitHub Actions (IP Mỹ): `customs.gov.vn` lỗi mạng ngay tầng HTTP (`fetch failed` -> `LOI_TRAM`).
- Từ Việt Nam qua `curl`: trả HTTP `200` (`13.973` byte) nhưng chỉ là vỏ SPA rỗng (`<div id="main"></div>`).
- Từ Việt Nam qua Chromium headless: Cổng Hải quan trả trang kiểm tra **CAPTCHA** -> `tram-hai-quan-headless.mjs` tự động dừng ngay lập tức và trả `trang_thai: BI_CHAN_CAPTCHA` (mẫu thô = `0`).

Theo [đặc tả Q1/2027](../luu-tru/superpowers/specs/2026-12-11-quy-1-2027-va-giac-quan-design.md):
- Mục **V7** quy định trạm tự động cào `B1` trên máy Việt Nam chỉ kích hoạt khi `V6` kết luận `B1` khả thi và **không bị CAPTCHA**.
- Vì hiến pháp hệ thống và quy tắc kho nghiêm cấm mọi hình thức giải, đợi hoặc vượt CAPTCHA, phương án `B1` **không kích hoạt cào tự động**, chuyển hẳn sang **`B3 + B4`** ([khao-sat-dau-moi-bac-b-cong-van.md](./khao-sat-dau-moi-bac-b-cong-van.md)).

## 2. Trạng thái hợp lệ & phản ánh trung thực lên Sức khoẻ vận hành

`tools/tram-hai-quan-headless.mjs` vẫn giữ vai trò **cảm biến trạng thái thật** của Cổng Hải quan (tự động phát hiện nếu tương lai `customs.gov.vn` mở lại truy cập hoặc API không CAPTCHA):

| `kq.trang_thai` | Ý nghĩa thật | Đánh giá trong `tools/suc-khoe.mjs --loai tram-hai-quan` | Hành động tiếp theo |
|---|---|---|---|
| `OK` (chỉ khi `tong_muc_tho > 0`) | Trạm lấy được danh sách thật, không dính CAPTCHA | `OK` | Xử lý các mục `moi[]` qua pipeline nạp Bậc A |
| `BI_CHAN_CAPTCHA` | Cổng bật tường xác minh người thật | `CANH_BAO` -> `LOI` ở lần thứ 3 | **Dừng ngay**, không retry/lách CAPTCHA; chuyển sang kiểm kê thủ công/radar `B3 + B4` |
| `LOI_TRAM` | Lỗi kết nối / timeout từ môi trường chạy (vd runner GitHub) | `CANH_BAO` -> `LOI` ở lần thứ 3 | Đọc lỗi thực tế trong log; xác nhận bằng trạm Việt Nam khi cần |
| `THIEU_PLAYWRIGHT` | Thiếu thư viện `playwright` | `CANH_BAO` | Cài trình duyệt đúng môi trường nếu chạy kiểm thử cục bộ |
| `KHONG_CO_DU_LIEU` | Không đọc được JSON đầu ra hợp lệ | `CANH_BAO` | Kiểm tra log workflow `tram-hai-quan-tuan.yml` |

## 3. Lệnh kiểm tra chuẩn từ trạm Việt Nam (chế độ cảm biến chỉ-đọc)

```bash
# Chạy 1 lần kiểm tra khả năng tiếp cận (dừng ngay nếu gặp CAPTCHA)
node tools/tram-hai-quan-headless.mjs --json --khong-chan-mang > /tmp/tram-hq.json

# Đối chiếu sức khoẻ (giữ trung thực trạng thái, cập nhật thẻ Sức khoẻ nếu chạy từ CI/trạm có GH_TOKEN)
node tools/suc-khoe.mjs --loai tram-hai-quan --tu-json /tmp/tram-hq.json
```

**Quy tắc bắt buộc:**
- Luôn chạy tối đa `1` trình duyệt / `1` context / `1` tab tuần tự, `--delay-ms >= 1500`.
- Không bao giờ thêm cờ `--disable-blink-features`, tiện ích giải CAPTCHA, hay thao tác chuột vượt cổng xác minh.
- Khi `customs.gov.vn` duy trì `BI_CHAN_CAPTCHA`, công văn Cục Hải quan 2026 thuộc phạm vi phải được theo dõi qua **kiểm kê `V9` + nạp lô `V10`** (`B3 + B4`).

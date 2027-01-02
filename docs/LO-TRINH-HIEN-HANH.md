# Lộ trình hiện hành — `oz-wiki-plhq`

> **Ngày chốt hiện trạng:** `02/01/2027` · **Theo dõi tổng lực:** Issue `#1164` · **Kế hoạch 5 tầng nguồn lực:** [`docs/roadmap.md`](roadmap.md) · **Ngữ cảnh đang mở:** [`docs/activeContext.md`](activeContext.md) · **Lịch sử kế hoạch & nghiệm thu trước đây:** [`docs/luu-tru/README.md`](luu-tru/README.md)

## 1. Hiện trạng nền tảng (`02/01/2027`)

| Hạng mục | Thực đo hiện tại | Tài liệu chuẩn liên quan |
|---|---|---|
| **Sổ đăng ký văn bản** | **3.813** tệp YAML (`registry/van-ban/`), `978` tệp `.dieu.jsonl` (`987` VB nguồn A / `44.764` điều khoản), `1.102` tệp wiki (`1.018` `sources` + `69` `concepts`), `1.203` tệp `tb-noi-dung` (`#232`) | [`docs/luoc-do-so-dang-ky.md`](luoc-do-so-dang-ky.md) |
| **Lược đồ gói dữ liệu máy (`dist/`)** | **`1.10.0`** (`17` tệp JSON + `manifest.json` chuẩn `lop-kho@1` + `SHA256SUMS` phát hành qua Releases) | [`docs/tich-hop.md`](tich-hop.md), [`docs/mau-tich-hop-he-sinh-thai.md`](mau-tich-hop-he-sinh-thai.md) |
| **Kiến trúc & ranh giới `0%` trùng `hs-code-api`** | Phân vai tuyệt đối giữa `oz-wiki-plhq` ↔ `hs-code-api` ↔ Cổng MCP `ozplugin` | [`docs/SO-DO-HE-THONG.md`](SO-DO-HE-THONG.md) |
| **Cổng MCP & CLI tra cứu PLHQ** | `8` tools + `6` resources JSON-RPC 2.0 thuần Node (`0` thư viện ngoài mới) | [`docs/mcp-server.md`](mcp-server.md) |
| **Radar công nghệ & đầu nối GPU/Embed** | `3` mũi công nghệ có hạn xét lại `30/60/90` ngày | [`docs/RADAR.md`](RADAR.md), [`docs/tech-radar.json`](tech-radar.json) |

---

## 2. Bốn mũi tổng lực & tiến độ cập nhật (`#1164`)

### Mũi 1 — Việc nền chuyển lên GPU nội bộ (`A1–A4`)
- **A1 (Ngủ mơ Pha 2 & Kiểm wiki — `#1124`):** Đã thu hoạch các đợt kiểm GPU `#141`, `#143`, `#162`, `#163`, `#185`, `#193`, `#198` (đính chính loạt trang theo nguồn A qua `#1207`, `#1213`, `#1228`, `#1230`), nạp `11` văn bản `[miss]` (`#1229`) và xóa điểm mù văn bản nền tảng (`13/2020`, `46/2022`, `32/2026`); tiếp tục mở rộng đề xuất hồ sơ wiki (`PROV-O` + khớp `SHA-256`).
- **A2 (Đồ thị sửa đổi cấp Điều):** Tiếp tục bóc cạnh cấp Điều và xử lý cảnh báo biến động điều từ nguồn A.
- **A3 (Tự tải toàn văn — `#1125`):** Đã tích hợp `Kit PR #115` giải mã bảng OTSL/HTML xuyên trang & kiểm ô CAS (`#1211`); tiếp tục xả lô PDF scan quy phạm và văn bản bổ sung.
- **A4 (Tiền lệ TB-TCHQ — `#232`):** Đã gộp `PR #1477` (`goi-002`) và `PR #1478` (`goi-003`, sạch PII `Futaba`), nâng tổng lên `1.203` tệp `tb-noi-dung`; tiếp tục xả phần `.tif` và `TB-CHQ` 2025–2026 để đóng gói sang `hs-code-api`.

### Mũi 2 — Nhúng ngữ nghĩa ngoại tuyến `bit768` (`B`)
- Dùng đầu nối [`tools/lib/adapters/embed-bit768-adapter.mjs`](../tools/lib/adapters/embed-bit768-adapter.mjs) nhúng điểm neo điều khoản và trang wiki (`16.047` mục: `7.696` điều khoản + `8.351` đoạn wiki, recall `59/60 = 98,3%` top-10, `60/60 = 100%` top-20) bằng `nomic-embed-text-v2-moe:latest`, cập nhật gia tăng sau mỗi đợt wiki/điều khoản mới.
- Bắt buộc giữ nguyên cổng an toàn cứng: `expiredTop1 = 0`, `hsBoundaryLeak = 0`, `oosFalsePositive = 0` trên `eval/cau-hoi-kho-200.yaml` và `eval/cau-hoi-nghiep-vu.yaml`.

### Mũi 3 — Dọn kho `raw/` & `dist/` (`C1–C2`)
- **C1 (Tách nhị phân `raw/`):** Đề xuất phương án đưa tệp PDF/OCR `raw/` ra kho tệp ngoài Git, trong sổ giữ `SHA-256` và đường dẫn truy xuất (chỉ thực hiện viết lại lịch sử khi có phê duyệt riêng).
- **C2 (Giảm phình lịch sử từ `dist/` — ĐÃ XONG):** Đã chuyển `17+1` tệp `dist/` sang `.gitignore` + dựng sạch tại CI và phát hành qua GitHub Release (`bao-hs-code-api.yml`, `releases/latest/download/`), cả `hs-code-api #3164` và `ozplugin` đã xác nhận đọc Releases.

### Mũi 4 — Tự động hoá vận hành, Trạm IP Việt Nam & Sạch tài liệu (`C3–C5`)
- **C3 (Radar `#1125`, Trạm IP Việt Nam & `customs.gov.vn` `#1231`):** Đã phản ánh trung thực `da_xu_ly` từ `nap-stub-radar.mjs`, bổ sung `tools/chay-radar-tram-nha.mjs` (an toàn, không vượt CAPTCHA), chặn lặp `[miss]` trong [`data/radar-bo-qua.json`](../data/radar-bo-qua.json), và đã gộp bản vá bóc tách JSON chữ hoa cùng DOM tải chậm của trạm `customs.gov.vn` (`PR #1232`).
- **C4–C5 (Dọn issue & gom tài liệu):** Đã đóng/gộp các issue hoàn tất và gom kế hoạch/tầm nhìn lịch sử về [`docs/luu-tru/`](luu-tru/README.md) kèm kiểm thử tự động `0` liên kết Markdown nội bộ bị gãy.

---

## 3. Đặc tả cốt lõi & tài liệu vận hành đang hiệu lực

- **Kiến trúc & ranh giới:** [`docs/SO-DO-HE-THONG.md`](SO-DO-HE-THONG.md)
- **Tích hợp gói dữ liệu `1.10.0` & mẫu copy-paste:** [`docs/tich-hop.md`](tich-hop.md) · [`docs/mau-tich-hop-he-sinh-thai.md`](mau-tich-hop-he-sinh-thai.md)
- **Cổng MCP Stdio & CLI:** [`docs/mcp-server.md`](mcp-server.md)
- **Hướng dẫn đóng góp & 12 luồng công việc:** [`docs/huong-dan-agent.md`](huong-dan-agent.md) · [`docs/luong-cong-viec.md`](luong-cong-viec.md) · [`docs/luong-tb-tchq.md`](luong-tb-tchq.md) · [`docs/luong-quoc-te-va-mic.md`](luong-quoc-te-va-mic.md)
- **Lược đồ dữ liệu chuẩn:** [`docs/luoc-do-so-dang-ky.md`](luoc-do-so-dang-ky.md) · [`docs/luoc-do-danh-muc-hs.md`](luoc-do-danh-muc-hs.md) · [`docs/luoc-do-phong-ve-thuong-mai.md`](luoc-do-phong-ve-thuong-mai.md) · [`docs/luoc-do-thu-tuc-chuyen-nganh.md`](luoc-do-thu-tuc-chuyen-nganh.md) · [`docs/luoc-do-xuat-xu-fta.md`](luoc-do-xuat-xu-fta.md)
- **Tài liệu kỹ thuật bổ trợ:** [`docs/RADAR.md`](RADAR.md) · [`docs/cau-hoi-mau.md`](cau-hoi-mau.md) · [`docs/tien-le-tb-tchq.md`](tien-le-tb-tchq.md) · [`docs/yeu-cau/ozplugin.md`](yeu-cau/ozplugin.md)

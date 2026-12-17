# Lộ trình hiện hành — `oz-wiki-plhq`

> **Ngày chốt hiện trạng:** `17/12/2026` · **Theo dõi tổng lực:** Issue `#1164` · **Kế hoạch 5 tầng nguồn lực:** [`docs/roadmap.md`](roadmap.md) · **Ngữ cảnh đang mở:** [`docs/activeContext.md`](activeContext.md) · **Lịch sử kế hoạch & nghiệm thu trước đây:** [`docs/luu-tru/README.md`](luu-tru/README.md)

## 1. Hiện trạng nền tảng (`16/12/2026`)

| Hạng mục | Thực đo hiện tại | Tài liệu chuẩn liên quan |
|---|---|---|
| **Sổ đăng ký văn bản** | **3.572** tệp YAML trong `registry/van-ban/` | [`docs/luoc-do-so-dang-ky.md`](luoc-do-so-dang-ky.md) |
| **Lược đồ gói dữ liệu máy (`dist/`)** | **`1.10.0`** (`17` tệp JSON + `manifest.json` chuẩn `lop-kho@1` + `SHA256SUMS`) | [`docs/tich-hop.md`](tich-hop.md), [`docs/mau-tich-hop-he-sinh-thai.md`](mau-tich-hop-he-sinh-thai.md) |
| **Kiến trúc & ranh giới `0%` trùng `hs-code-api`** | Phân vai tuyệt đối giữa `oz-wiki-plhq` ↔ `hs-code-api` ↔ Cổng MCP `ozplugin` | [`docs/SO-DO-HE-THONG.md`](SO-DO-HE-THONG.md) |
| **Cổng MCP & CLI tra cứu PLHQ** | `8` tools + `6` resources JSON-RPC 2.0 thuần Node (`0` thư viện ngoài mới) | [`docs/mcp-server.md`](mcp-server.md) |
| **Radar công nghệ & đầu nối GPU/Embed** | `3` mũi công nghệ có hạn xét lại `30/60/90` ngày | [`docs/RADAR.md`](RADAR.md), [`docs/tech-radar.json`](tech-radar.json) |

---

## 2. Bốn mũi tổng lực đang chạy (`#1164`)

### Mũi 1 — Việc nền chuyển lên GPU nội bộ (`A1–A4`)
- **A1 (Ngủ mơ Pha 2 — `#1124`):** Sinh đề xuất hồ sơ wiki vào vùng cách ly cho **1.262** văn bản hiệu lực chưa có hồ sơ (ưu tiên **23** văn bản nhánh trọng điểm trước), qua cổng kiểm byte/PROV-O và khớp `SHA-256` nguồn A.
- **A2 (Đồ thị sửa đổi cấp Điều):** Bóc cạnh cấp Điều cho **25** văn bản nguồn A có sửa đổi/bãi bỏ và xử lý **28** cảnh báo biến động điều.
- **A3 (Tự tải toàn văn — `#1125`):** Xả lô tồn đọng **131** mục chờ tự tải & trích điều khoản nguyên văn bậc A.
- **A4 (Tiền lệ TB-TCHQ — `#232`):** Bổ sung nguồn A & OCR cho **1.367** stub `NGUON_B` giai đoạn 2018–2026 để đóng gói sang `hs-code-api`.

### Mũi 2 — Nhúng ngữ nghĩa ngoại tuyến `bit768` (`B`)
- Dùng đầu nối [`tools/lib/adapters/embed-bit768-adapter.mjs`](../tools/lib/adapters/embed-bit768-adapter.mjs) nhúng toàn bộ **2.549** điểm neo điều khoản và trang wiki bằng mô hình đa ngữ chạy trên GPU nội bộ, xuất `bit768` vào bản dựng tĩnh.
- Bắt buộc giữ nguyên cổng an toàn cứng: `expiredTop1 = 0`, `hsBoundaryLeak = 0`, `oosFalsePositive = 0` trên `eval/cau-hoi-kho-200.yaml` và `eval/cau-hoi-nghiep-vu.yaml`.

### Mũi 3 — Dọn kho `raw/` & `dist/` (`C1–C2`)
- **C1 (Tách nhị phân `raw/`):** Đề xuất phương án đưa **3.836** tệp PDF/OCR (`~3,1 GB`) ra kho tệp ngoài Git, trong sổ giữ `SHA-256` và đường dẫn truy xuất (chỉ thực hiện viết lại lịch sử khi có phê duyệt riêng).
- **C2 (Giảm phình lịch sử từ `dist/` — ĐÃ XONG):** Chuyển **17+1** tệp `dist/` (`~125 MB`) sang `.gitignore` + dựng sạch tại CI và phát hành qua GitHub Release (`bao-hs-code-api.yml`, `releases/latest/download/`), ngừng commit `dist/` lên `main` sau khi `hs-code-api #3164` & `ozplugin` xác nhận sẵn sàng.

### Mũi 4 — Tự động hoá vận hành, Trạm IP Việt Nam & Sạch tài liệu (`C3–C5`)
- **C3 (Sửa lỗi đỏ giả Radar `#1125` & Trạm IP Việt Nam):** Phản ánh trung thực `da_xu_ly` từ `nap-stub-radar.mjs` (`--nap-json` / `da_xu_ly_thuc_te`), phân tách cảnh báo trạm nhạy IP nước ngoài (`pvtm`, `customs`) khi các trạm chính (`>= 3` trạm) hoạt động bình thường và đã xử lý hết mục mới; bổ sung công cụ chạy trạm IP Việt Nam [`tools/chay-radar-tram-nha.mjs`](../tools/chay-radar-tram-nha.mjs) (chế độ an toàn, không vượt CAPTCHA) và chặn lặp 3 thẻ `[miss]` thiếu nguồn A công khai trong [`data/radar-bo-qua.json`](../data/radar-bo-qua.json).
- **C4–C5 (Dọn issue & gom tài liệu):** Đóng/gộp các issue đã hoàn tất, gom toàn bộ kế hoạch/tầm nhìn/thiết kế lịch sử về [`docs/luu-tru/`](luu-tru/README.md) kèm kiểm thử tự động `0` liên kết Markdown nội bộ bị gãy.

---

## 3. Đặc tả cốt lõi & tài liệu vận hành đang hiệu lực

- **Kiến trúc & ranh giới:** [`docs/SO-DO-HE-THONG.md`](SO-DO-HE-THONG.md)
- **Tích hợp gói dữ liệu `1.10.0` & mẫu copy-paste:** [`docs/tich-hop.md`](tich-hop.md) · [`docs/mau-tich-hop-he-sinh-thai.md`](mau-tich-hop-he-sinh-thai.md)
- **Cổng MCP Stdio & CLI:** [`docs/mcp-server.md`](mcp-server.md)
- **Hướng dẫn đóng góp & 12 luồng công việc:** [`docs/huong-dan-agent.md`](huong-dan-agent.md) · [`docs/luong-cong-viec.md`](luong-cong-viec.md) · [`docs/luong-tb-tchq.md`](luong-tb-tchq.md) · [`docs/luong-quoc-te-va-mic.md`](luong-quoc-te-va-mic.md)
- **Lược đồ dữ liệu chuẩn:** [`docs/luoc-do-so-dang-ky.md`](luoc-do-so-dang-ky.md) · [`docs/luoc-do-danh-muc-hs.md`](luoc-do-danh-muc-hs.md) · [`docs/luoc-do-phong-ve-thuong-mai.md`](luoc-do-phong-ve-thuong-mai.md) · [`docs/luoc-do-thu-tuc-chuyen-nganh.md`](luoc-do-thu-tuc-chuyen-nganh.md) · [`docs/luoc-do-xuat-xu-fta.md`](luoc-do-xuat-xu-fta.md)
- **Tài liệu kỹ thuật bổ trợ:** [`docs/RADAR.md`](RADAR.md) · [`docs/cau-hoi-mau.md`](cau-hoi-mau.md) · [`docs/tien-le-tb-tchq.md`](tien-le-tb-tchq.md) · [`docs/yeu-cau/ozplugin.md`](yeu-cau/ozplugin.md)

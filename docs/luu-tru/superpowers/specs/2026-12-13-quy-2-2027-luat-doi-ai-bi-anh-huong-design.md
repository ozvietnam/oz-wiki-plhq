# Thiết kế — Quý 2/2027 "Luật đổi, ai bị ảnh hưởng"

> **Trạng thái:** Bản thiết kế đầu quý (bước tiếp nối sau nghiệm thu Quý 1/2027).
> **Ngày:** `2026-12-13` · **Tài liệu nguồn:** Mục 4 & Mục 5 [`docs/TAM-NHIN-2027.md`](../../TAM-NHIN-2027.md), ranh giới kiến trúc [`docs/SO-DO-HE-THONG.md`](../../../SO-DO-HE-THONG.md).
> **Phạm vi:** Chỉ Quý 2/2027 — thiết lập đường ống phát hành sự kiện thay đổi pháp luật (`bang-thay-doi@1`) và hợp đồng tiêu thụ một chiều tới các sản phẩm OZ trong `≤ 24 giờ`.

---

## 1. Mục tiêu Quý 2/2027

Khi bước sang Quý 2/2027, trọng tâm chuyển từ **"tự phát hiện thiếu/mù nội bộ"** (Quý 1) sang **"luật đổi → 24 giờ sau các sản phẩm OZ biết mã HS, thủ tục, đơn hàng hoặc bài viết nào bị ảnh hưởng"** mà vẫn giữ tuyệt đối **0% dữ liệu khách hàng trên kho công khai** và **0% chồng lấn với `hs-code-api`**.

### Các đích đo cuối Quý 2

| Mã | Đích | Cách đo |
|---|---|---|
| **Q2-Đ1** | Mọi lần phát hành `dist-YYYY-MM-DD` đều sinh bảng thay đổi | Tệp `dist/bang-thay-doi.json` (`chuan_thay_doi: bang-thay-doi@1`) có mặt trong 100% Release và được kiểm SHA-256 trong `dist/manifest.json` (`lop-kho@1`). |
| **Q2-Đ2** | Truy ngược từ VB đổi → điều khoản sửa → mã HS & thủ tục bị ảnh hưởng | 100% cạnh `thay_the` / `sua_doi` / `bai_bo` / `tam_ngung` mới đều ánh xạ được danh sách `ma_hs_anh_huong[]` (nếu văn bản gắn phụ lục HS) và `thu_tuc_anh_huong[]` (`thu-tuc@1`). |
| **Q2-Đ3** | Độ trễ lan truyền tới sản phẩm ≤ 24 giờ | Webhook / workflow `bao-hs-code-api.yml` và job đồng bộ tại `ozplugin`, `erp-xnk`, `thutucxuatnhapkhau` đọc `bang-thay-doi.json` và gắn cờ đối tượng ảnh hưởng trong `≤ 24h` sau khi tag Release. |
| **Q2-Đ4** | Kiểm soát bài viết lỗi thời trên website OZ | 0 bài viết công khai trên `thutucxuatnhapkhau.com` / `content-factory` dẫn văn bản hết hiệu lực quá `7` ngày sau khi `bang-thay-doi@1` phát hành. |
| **Q2-Đ5** | An toàn ranh giới & bảo mật tuyệt đối | `0` byte dữ liệu đơn hàng/khách hàng đi vào `oz-wiki-plhq`; `0` hàm tính thuế hay phân loại mã HS trong `oz-wiki-plhq`. |

---

## 2. Thiết kế gói phát hành `bang-thay-doi@1` (`dist/bang-thay-doi.json`)

Sinh tất định từ bước so sánh hai bản chụp liền kề (`manifest.json` / `registry.json` / `dieu-khoan.json` / `hs-index-theo-ma.json` / `thu-tuc.json` tại `HEAD` và Release trước đó — không phụ thuộc LLM):

```json
{
  "luoc_do_phien_ban": "1.8.0",
  "chuan_thay_doi": "bang-thay-doi@1",
  "lop_du_lieu": "LUAT",
  "tu_phien_ban": "2026-12-13",
  "den_phien_ban": "2027-04-01",
  "van_ban_moi": [
    { "so_hieu": "...", "loai": "...", "hieu_luc_tu": "YYYY-MM-DD", "tinh_trang": "...", "nhanh": ["..."], "ma_hs_lien_quan": ["..."] }
  ],
  "doi_tinh_trang": [
    { "so_hieu": "...", "trang_thai_cu": "CON_HIEU_LUC", "trang_thai_moi": "HET_HIEU_LUC", "ngay_moc": "YYYY-MM-DD", "thay_the_boi": ["..."], "ma_hs_anh_huong": ["..."], "thu_tuc_anh_huong": ["..."] }
  ],
  "dieu_khoan_bi_sua": [
    { "id": "vb:...:d:...", "so_hieu": "...", "trang_thai_dieu": "DA_SUA_DOI", "van_ban_tac_dong": "...", "van_cu": "...", "van_moi": "..." }
  ],
  "ma_hs_anh_huong": [
    { "ma_hs": "71131190", "ly_do": ["DOI_TINH_TRANG", "SUA_DOI_DIEU"], "van_ban": ["..."], "thu_tuc_ids": ["tt:..."] }
  ]
}
```

### Quy tắc bất biến khi sinh `bang-thay-doi@1`
1. **Không làm phình giao thức hiện tại:** `dist/bang-thay-doi.json` được đăng ký là tệp tùy chọn chuẩn mới trong `dist/manifest.json` (`lop_du_lieu: "LUAT"`), không phá vỡ các client đang đọc `1.7.0` (`lop-kho@1`).
2. **Bảo toàn quyền giữ dữ liệu khách ở kho đích:** Kho `oz-wiki-plhq` chỉ xuất `ma_hs_anh_huong` và `so_hieu` văn bản — việc đối chiếu **"lô hàng / khách hàng / bài viết nào đang dùng mã HS hay số hiệu đó"** luôn thực hiện một chiều tại kho tiêu thụ.

---

## 3. Hợp đồng tiêu thụ theo 4 nhóm sản phẩm OZ

| Thứ tự | Hệ thống tiêu thụ | Đầu vào từ `oz-wiki-plhq` | Hành động tại hệ thống đích (≤ 24 giờ) | Dữ liệu trả ngược (nếu có) |
|---|---|---|---|---|
| **1 (Ưu tiên)** | `erp-xnk` (bộ kiểm tra lô hàng) | `bang-thay-doi.json` + `plhq_chinh_sach_theo_hs` (`ma_hs`, `tai_ngay`, `nuoc_xuat_xu`) | Quét đơn hàng đang mở có `hscode` nằm trong `ma_hs_anh_huong[]` → gắn cờ `CAN_RA_SOAT_PHAP_LY` trên phiếu nhập. | Tần suất mã HS gộp (không ID khách) để ưu tiên soát điều khoản. |
| **2 (Ưu tiên)** | `ozplugin` (Cổng MCP) | `bang-thay-doi.json` + hot-reload Release trong cache | Nạp lại cache nguyên tử; phát cảnh báo chủ động theo phiên bản HS đang theo dõi. | Log truy hụt ẩn danh sinh thẻ `[miss]`. |
| **3** | `hs-code-api` | `plhq-updated` (`bao-hs-code-api.yml`) + `bang-thay-doi.json` | Chạy `sync-plhq` chỉ cho tập mã HS giao nhau với `ma_hs_anh_huong[]`, tái tạo `policyBasisReview`. | Danh sách mã HS vừa sửa quy chiếu văn bản. |
| **4** | `thutucxuatnhapkhau` / `content-factory` | `doi_tinh_trang[]` + `van_ban_moi[]` | Đối chiếu slug/thẻ số hiệu trong bài SEO đang xuất bản; gắn nhãn `CHUA_CAP_NHAT_LUAT` với bài dẫn VB hết hiệu lực hoặc mở nháp cập nhật. | Chủ đề lượt đọc cao để ưu tiên biên soạn wiki. |

---

## 4. Lộ trình triển khai đề xuất (Tháng 4–6/2027)

1. **Tháng 4/2027 (`Q2-1`):** Dựng bộ sinh `tools/lib/bang-thay-doi.mjs` + kiểm thử tất định so sánh 2 snapshot `dist/`, tích hợp vào `tools/dung.mjs` và workflow phát hành Release.
2. **Tháng 5/2027 (`Q2-2`):** Mở rộng `bao-hs-code-api.yml` truyền `bang_thay_doi_url`; đấu nối 2 sản phẩm ưu tiên đầu tiên (`ozplugin` và `erp-xnk`) đọc một chiều không lộ dữ liệu khách.
3. **Tháng 6/2027 (`Q2-3`):** Đấu nối `thutucxuatnhapkhau` / `content-factory` quét văn bản hết hiệu lực trong bài viết ≤ 7 ngày; kiểm toán end-to-end 24h và tổng kết nghiệm thu Quý 2/2027.

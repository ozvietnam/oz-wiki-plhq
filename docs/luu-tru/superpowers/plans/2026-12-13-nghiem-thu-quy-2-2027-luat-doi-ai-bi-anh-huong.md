# Báo cáo nghiệm thu Quý 2/2027 — "Luật đổi, ai bị ảnh hưởng"

- **Ngày nghiệm thu:** `2026-12-13`
- **Tài liệu thiết kế gốc:** [2026-12-13-quy-2-2027-luat-doi-ai-bi-anh-huong-design.md](../specs/2026-12-13-quy-2-2027-luat-doi-ai-bi-anh-huong-design.md)
- **Phiên bản lược đồ đạt chuẩn:** `1.8.0` (`bang-thay-doi@1`, `plhq-thay-doi@1`, `quet-bai-viet-loi-thoi@1`)
- **Bản phát hành GitHub thực tế:** **`dist-2026-12-13.8`** (`16` tài sản phát hành gồm `14` tệp dữ liệu JSON, `manifest.json` và `SHA256SUMS`)

---

## 1. Bảng đối chiếu 5 tiêu chí nghiệm thu (`Q2-Đ1` – `Q2-Đ5`)

| Mã tiêu chí | Yêu cầu theo thiết kế | Triển khai thực tế trong kho | Kết quả đo kiểm thực tế | Kết luận |
|---|---|---|---|---|
| **Q2-Đ1** | Mọi lần phát hành `dist-YYYY-MM-DD` đều sinh `dist/bang-thay-doi.json` (`bang-thay-doi@1`) và kiểm SHA-256 trong `dist/manifest.json` | `tools/lib/bang-thay-doi.mjs`, `tools/bang-thay-doi.mjs`, `tools/dung.mjs` (đọc bản chụp cũ trước khi ghi đè, xuất `bang-thay-doi.json` là tệp thứ 14 trong `manifest.json`), `.github/workflows/bao-hs-code-api.yml` | Release **`dist-2026-12-13.8`** chứa đủ **16 asset** (`hasBangThayDoi: true`, `hasManifest: true`, `tong_tep: 14`, `luoc_do: "1.8.0"`). `test-van-tay-manifest.mjs`: **16 passed, 0 failed**; `test-mcp-dist.mjs`: **26 passed, 0 failed** | **ĐẠT** |
| **Q2-Đ2** | Truy ngược từ VB đổi / cạnh hiệu lực mới / điều khoản sửa đổi → danh sách `ma_hs_anh_huong[]` & `thu_tuc_anh_huong[]` | `dungBangThayDoi` đối chiếu đủ `registry`, `dieu-khoan` (gom nhóm theo `dk.id` qua `gomDieuKhoanTheoId` tránh ghi đè 48 đoạn trùng ID), `hs-index-theo-ma`, `thu-tuc`, `pvtm`, `xuat-xu-fta`; hỗ trợ thủ tục neo `id_dieu` | `test-bang-thay-doi.mjs`: **9 passed, 0 failed**. Chạy self-diff trên `dist/` thật của `dist-2026-12-13.8` đạt **`co_thay_doi: false`**, **`0`** điều khoản / thủ tục / mã HS giả dương | **ĐẠT** |
| **Q2-Đ3** | Cảnh báo lan truyền ≤ 24 giờ tới 4 sản phẩm OZ (`ozplugin`, `erp-xnk`, `hs-code-api`, website) | `tools/phat-su-kien-thay-doi.mjs` (`CloudEvents 1.0`, ký `X-OZ-Signature-256` HMAC-SHA256 + `plhq-updated` dispatch tích hợp thẳng vào `bao-hs-code-api.yml`); MCP server **7 công cụ + 4 tài nguyên** (`plhq_tra_thay_doi`, `plhq://bao-cao/bang-thay-doi`) + CLI `tra-cuu.mjs thay-doi`; `tools/doi-soat-anh-huong.mjs` tạo nhãn `CAN_RA_SOAT_PHAP_LY` cho `erp-xnk` & tập mã cần `sync-plhq` cho `hs-code-api` | `test-mcp-server.mjs`: **59 passed, 0 failed**; `test-doi-soat-anh-huong.mjs`: **6 passed, 0 failed** (khớp tiền tố mã HS + văn bản tham chiếu trên lô hàng, tương thích `PLHQ_WEBHOOK_URLS`/`PLHQ_WEBHOOK_SECRET`) | **ĐẠT** |
| **Q2-Đ4** | Kiểm soát bài viết SEO/HTML/wiki lỗi thời (`CHUA_CAP_NHAT_LUAT`, `0` bài dẫn văn bản hết hiệu lực quá `7` ngày) | `tools/lib/quet-bai-viet-loi-thoi.mjs` + `tools/quet-bai-viet-loi-thoi.mjs` (`quet-bai-viet-loi-thoi@1`, hỗ trợ đa `--thu-muc`, `--tu-json` WordPress/content-factory, `--strict-sla` ≤ 7 ngày, tự suy quan hệ thay thế/bãi bỏ ngược và nhận diện ngữ cảnh lịch sử/tạm ngưng) | `test-quet-bai-viet-loi-thoi.mjs`: **3 passed, 0 failed**. Quét thực tế toàn bộ **72** bài viết trong `wiki/summary` + `wiki/concepts` tại ngày `2026-12-13` đạt **`tong_bai_vi_pham_sla: 0`** (`dat_sla_7_ngay: true`) | **ĐẠT** |
| **Q2-Đ5** | An toàn ranh giới `0%` chồng `hs-code-api` & `0` byte dữ liệu cá nhân (0-PII) | Tường lửa `kiemTraBangThayDoi` chặn khóa thuế suất / GIR / PII trong `bang-thay-doi.json`; `kiemTraKhongChuaDuLieuKhach` quét đệ quy 12+ trường nhạy cảm (`mst`, `ten_khach_hang`, `partnerEntityId`, `so_to_khai`, `email`, `sdt`, `dia_chi`…) và ném `VI_PHAM_BAO_MAT_DU_LIEU_KHACH` ngay tại cổng vào | Ca kiểm thử âm tính trong `test-bang-thay-doi.mjs` & `test-doi-soat-anh-huong.mjs` chặn **100%**. `eval:hard-200 --strict-safety`: **184/200 (92%)**, cổng an toàn **`expiredTop1=0, hsBoundaryLeak=0, oosFalsePositive=0`** | **ĐẠT** |

---

## 2. Kết quả kiểm định không hồi quy toàn kho

- `eval:qa` (60 câu nghiệp vụ): phủ tối thiểu **60/60 (100%)**, trong đó `DAT_NGUON_A` **58/60 (96.7%)**, `MOT_PHAN` **2/60 (3.3%)**, `CHUA_PHU` **0/60 (0%)**.
- `eval:retrieval` (60 câu truy hồi sống + pin + viết tắt + OOS): `hitAny` **60/60 (100.0%)**, `hitTop3` **60/60 (100.0%)**, `hitAll` **59/60 (98.3%)**, `hitTop1` **59/60 (98.3%)**, `expiredTop1` **0/60**, `soHieuPinRate` **5/5**, `abbrQueriesRate` **5/5**, `outOfScopeFallbackRate` **2/2** — **PASS**.
- `eval:holdout --strict` (**76 ca mù thực chiến**): **76/76 (100%)**.
- `eval:hard-200 --strict-safety` (**200 ca thực chiến khó**): **184/200 (92%)**, cổng an toàn **ĐẠT (0/0/0)**.

---

## 3. Tài liệu đồng bộ & bước tiếp theo sang Quý 3/2027

- Đã cập nhật đồng bộ kiến trúc `1.8.0` trên [README.md](../../../../README.md), [docs/SO-DO-HE-THONG.md](../../../SO-DO-HE-THONG.md), [docs/mcp-server.md](../../../mcp-server.md), [docs/tich-hop.md](../../../tich-hop.md), [docs/mau-tich-hop-he-sinh-thai.md](../../../mau-tich-hop-he-sinh-thai.md) và [docs/luoc-do-so-dang-ky.md](../../../luoc-do-so-dang-ky.md).
- Đã hoàn tất đặc tả thiết kế Quý 3/2027 ("Bộ hồ sơ tuân thủ theo lô hàng" — `ho-so-tuan-thu@1`): [2026-12-13-quy-3-2027-bo-ho-so-tuan-thu-theo-lo-hang-design.md](../specs/2026-12-13-quy-3-2027-bo-ho-so-tuan-thu-theo-lo-hang-design.md).

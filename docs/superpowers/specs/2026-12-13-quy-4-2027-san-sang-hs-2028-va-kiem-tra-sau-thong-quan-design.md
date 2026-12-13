# Đặc tả thiết kế Quý 4/2027: Sẵn sàng chuyển giao HS 2028 & Chuyên đề Kiểm tra sau thông quan (`oz-wiki-plhq`)

- **Ngày lập:** 2026-12-13
- **Nền tảng kế thừa:** `1.9.0` (`16` tệp `dist/*.json` + `dist/manifest.json`, `ho-so-tuan-thu@1`, `bang-thay-doi@1`, `bien-gioi-van-chuyen@1`, `shtt-bien-gioi@1`, `8` công cụ MCP + `5` tài nguyên)
- **Phiên bản mục tiêu dự kiến:** `1.10.0` (giữ tương thích ngược `major = 1`, tuân thủ `lop-kho@1` và ranh giới **0% trùng lặp với `hs-code-api`**)

---

## 1. Bối cảnh & Mục tiêu Quý 4/2027

Kết thúc Quý 3/2027, `oz-wiki-plhq` đã cung cấp trọn bộ hồ sơ tuân thủ 7 phần theo lô hàng (`ho-so-tuan-thu@1`) kèm lịch sử hiệu lực `tai_ngay`. Bước sang Quý 4/2027 (thời điểm cận kề kỳ chuyển đổi **AHTN / WCO HS 2028** ngày 01/01/2028 và chuẩn bị kiểm toán/quyết toán cuối năm), kho tập trung 4 trụ cột:

1. **Sẵn sàng HS 2028 & Ánh xạ chính sách hai chiều (`hs-2028-migration@1`):** bảo đảm toàn bộ `60+` danh mục HS/KTCN/PVTM và bảng PSR FTA giữ nguyên tính liên tục hiệu lực khi biểu thuế chuyển từ `AHTN_2022` sang `AHTN_2028` mà không mất dấu tiền lệ hay tạo đứt gãy với `hs-code-api`.
2. **Chuyên đề Kiểm tra sau thông quan (KTSTQ) & Doanh nghiệp ưu tiên AEO (`ktstq-aeo@1`):** cung cấp tri thức cấu trúc về thời hạn lưu hồ sơ 5 năm (`24-2025-tt-btc` / `38-2015-tt-btc` / `39-2018-tt-btc` / `121-2025-tt-btc`), phạm vi ấn định thuế / ấn định lại xuất xứ, quyền tự khai bổ sung trước thanh tra (`Luật Hải quan 54/2014` & `90/2025/QH15`) và chế độ ưu tiên AEO (`167/2025/NĐ-CP`) cho `erp-xnk` & `ozplugin`.
3. **Kiểm toán phủ toàn văn bậc A & SLA vận hành 2028:** rà soát 100% văn bản có hiệu lực thi hành từ Q4/2027–Q1/2028, cắt giảm tồn đọng `SAP_HET_HIEU_LUC` / `WIKI_DAN_VB_HET_HIEU_LUC` tại lớp khái niệm (`wiki/concepts/*`).
4. **Hoàn thiện đóng gói hệ sinh thái liên kho:** chuẩn hóa hợp đồng `ho-so-tuan-thu@1` cho luồng hậu kiểm hồ sơ tờ khai lịch sử (`tai_ngay` giai đoạn 2022–2027 trong thời hiệu KTSTQ 5 năm).

---

## 2. Ranh giới bất biến với `hs-code-api`

- `oz-wiki-plhq` **CHỈ** giữ ánh xạ tương đương văn bản chính sách (`AHTN_2022 <-> AHTN_2028` theo Phụ lục từng VBQPPL), thời hiệu KTSTQ, danh mục chứng từ cần lưu giữ 5 năm, tiêu chuẩn AEO và chế tài vi phạm.
- `oz-wiki-plhq` **TUYỆT ĐỐI KHÔNG** xây dựng bảng tương quan WCO HS 2028 cho mục đích áp mã hay tính thuế suất (thuộc toàn quyền `hs-code-api`), và giữ nguyên **0-PII** trên mọi API/MCP/CLI.

---

## 3. Các đầu việc kỹ thuật (`Q4-Đ1 .. Q4-Đ5`)

| Mã tiêu chí | Hạng mục | Thành phần dự kiến | Tiêu chí nghiệm thu đo lường được |
|---|---|---|---|
| **Q4-Đ1** | Ma trận chuyển tiếp `AHTN_2022 → AHTN_2028` cho văn bản chính sách | `registry/phien-ban-bieu-thue-mapping.yaml`, `tools/lib/danh-muc.mjs`, `tools/diem-mu.mjs` | 100% văn bản ban hành có mã HS theo `AHTN_2028` gắn đúng `phien_ban_ahtn: AHTN_2028`; `0` cảnh báo `DANH_MUC_THIEU_PHIEN_BAN_AHTN`; mở rộng cờ `canh_bao_chuyen_tiep_hs_2028` trên `plhq_chinh_sach_theo_hs` |
| **Q4-Đ2** | Chuyên đề Kiểm tra sau thông quan (KTSTQ) & Doanh nghiệp ưu tiên AEO (`ktstq-aeo@1`) | `registry/ktstq-aeo.yaml`, `tools/lib/ktstq-aeo.mjs`, `wiki/concepts/kiem-tra-sau-thong-quan-va-aeo.md` | Xuất tệp `dist/ktstq-aeo.json` (`17` tệp dữ liệu trong `1.10.0`), phủ đủ quy trình KTSTQ tại trụ sở hải quan/trụ sở DN, thời hạn lưu hồ sơ 5 năm, mốc khai bổ sung tránh phạt nặng và điều kiện công nhận/gia hạn/tạm đình chỉ AEO |
| **Q4-Đ3** | Nâng cấp `ho-so-tuan-thu@1` hỗ trợ hậu kiểm theo `tai_ngay` 5 năm (`2022–2027`) | `tools/lib/ho-so-tuan-thu.mjs`, `tools/mcp-server.mjs` | Khi truyền `che_do_hau_kiem: true` + `tai_ngay`, đính kèm checklist chứng từ bắt buộc phải lưu 5 năm (C/O, hóa đơn, vận đơn, hợp đồng, chứng từ KTCN/ATTP, sổ định mức gia công SXXK) theo quy định tại đúng `tai_ngay` |
| **Q4-Đ4** | Kiểm toán độ phủ toàn văn & làm sạch điểm mù bước sang 2028 | `tools/kiem-tra-nap.mjs`, `tools/canh-hieu-luc.mjs`, `data/sua-doi-dieu/*.json` | `eval:qa` đạt `60/60`, `eval:retrieval` đạt `60/60`, `eval:holdout` đạt `76/76`, `eval-hard-200 --strict-safety` đạt `>= 197/200` (`0/0/0` safety), `wiki/concepts/*` đạt `0` vi phạm SLA 7 ngày |
| **Q4-Đ5** | Bộ kịch bản kiểm thử KTSTQ & Chuyển tiếp HS 2028 + Đồng bộ tài liệu `1.10.0` | `eval/kich-ban-ktstq-hs2028-q4.yaml`, `tools/test/test-ktstq-aeo.mjs`, `docs/*` | Bộ kiểm thử đạt `>= 95%`, CI `kiem-tra` & `bao-hs-code-api` xanh, phát hành Release `1.10.0` và viết báo cáo tổng kết năm 2027 |

---

## 4. Phụ thuộc & Rủi ro cần kiểm soát

- **Đồng bộ chéo với `hs-code-api` khi biểu thuế 2028 ban hành:** Cần nhận bản chụp `nhu-cau/bieu-thue.json` cập nhật trước mốc 01/01/2028 qua `tools/nhu-cau.mjs`.
- **Dữ liệu quá khứ khi chạy KTSTQ 5 năm (`2022–2026`):** Một số văn bản cũ đã hết hiệu lực vẫn phải giữ nguyên chuỗi điều khoản nguồn A (`NGUYEN_VAN_NGUON_A`) và mốc `hieu_luc_tu` / `het_hieu_luc_tu` chính xác để `tai_ngay` truy xuất đúng luật áp dụng tại thời điểm mở tờ khai.

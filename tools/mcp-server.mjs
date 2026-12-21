#!/usr/bin/env node
// Cổng MCP (Model Context Protocol) qua stdio — thuần Node.js (0 dependency mới).
// Hỗ trợ JSON-RPC 2.0 chuẩn MCP 2024-11-05 / 2025-03-26 và cả 2 framing stdio:
//   1. Newline-delimited JSON ({...}\n)
//   2. Content-Length: N\r\n\r\n<body>
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LUOC_DO_PHIEN_BAN, khoa, napSo } from './lib/registry.mjs';
import { chuanHoaTaiNgay } from './lib/hieu-luc-theo-ngay.mjs';
import { dungPhongVeThuongMai, locPvtmTheoHsVaNgay } from './lib/phong-ve-thuong-mai.mjs';
import { dungThuTucChuyenNganh, locThuTucTheoSoHieuVaNgay } from './lib/thu-tuc-chuyen-nganh.mjs';
import { dungXuatXuFta, chuanHoaNuocXuatXu, taoXuatXuFtaTheoNuoc } from './lib/xuat-xu-fta.mjs';
import { dungBienGioiVanChuyen } from './lib/bien-gioi-van-chuyen.mjs';
import { dungShttBienGioi } from './lib/shtt-bien-gioi.mjs';
import { dungKtstqAeo } from './lib/ktstq-aeo.mjs';
import { CHUAN_HO_SO_TUAN_THU, lapHoSoTuanThu, dinhDangHoSoTuanThuMarkdown } from './lib/ho-so-tuan-thu.mjs';
import { docBanChupDist, dungBangThayDoi, locBangThayDoi, dinhDangMarkdownBangThayDoi } from './lib/bang-thay-doi.mjs';
import {
  GHI_NGUON_CC_BY,
  MIEN_TRU_PHAP_LY,
  taoKhoTraCuu,
  traHieuLuc,
  traDieuKhoan,
  hoiPhapLuat,
  traHoaChatCas,
  traChinhSachTheoMaHs,
  lietKeSapHetHieuLuc,
} from './lib/tra-cuu-plhq.mjs';

export const CAC_PHIEN_BAN_GIAO_THUC = ['2025-03-26', '2024-11-05'];
export const PHIEN_BAN_MAC_DINH = '2025-03-26';

export const LOI_PARSE = -32700;
export const LOI_YEU_CAU = -32600;
export const LOI_PHUONG_THUC = -32601;
export const LOI_THAM_SO = -32602;
export const LOI_NOI_BO = -32603;

const CHI_DAN_RANH_GIOI_HS =
  'Ranh giới 0% trùng lặp với hs-code-api: oz-wiki-plhq chỉ cung cấp hiệu lực & quan hệ VBQPPL, điều khoản pháp lý 2 tầng, wiki nghiệp vụ PLHQ, phụ lục HS đã biết và danh mục hóa chất CAS; không phân loại/áp mã HS, không giải thích 6 quy tắc GIR hay chú giải HS WCO/AHTN, không tính thuế suất và không tra tiền lệ phân loại.';

const CHAN_TRANG_CHUAN = `---\n${GHI_NGUON_CC_BY}\n${MIEN_TRU_PHAP_LY}`;

export { chuanHoaNuocXuatXu };

const RE_NHANH_NEN_NK = /^(?:hai-quan|quan-ly-ngoai-thuong|kiem-tra-chuyen-nganh|thue|xu-phat|xuat-xu)/;

function taoLuuYNenNhapKhau(store, res, taiNgay) {
  const sapHet = lietKeSapHetHieuLuc(store, {
    trong_so_ngay: 30,
    ...(taiNgay ? { hom_nay: taiNgay } : {}),
  });
  const resultSoHieuSet = new Set((res.ket_qua || []).map((x) => x.so_hieu).filter(Boolean));
  const canhBaoSapHet = (sapHet?.ket_qua || [])
    .filter((vb) => {
      if (vb.loai === 'CONG_VAN') return false;
      if (resultSoHieuSet.has(vb.so_hieu)) return true;
      const docList = store?.byKhoa instanceof Map ? store.byKhoa.get(khoa(vb.so_hieu)) : null;
      const doc = Array.isArray(docList) ? docList[0] : docList;
      return Array.isArray(doc?.nhanh) && doc.nhanh.some((n) => RE_NHANH_NEN_NK.test(n));
    })
    .slice(0, 10)
    .map((vb) => ({
      so_hieu: vb.so_hieu,
      ten: vb.ten,
      het_hieu_luc_tu: vb.het_hieu_luc_tu,
      so_ngay_con_lai: vb.so_ngay_con_lai,
      tinh_trang: vb.tinh_trang,
      bi_thay_the_boi: vb.bi_thay_the_boi || [],
    }));

  const phanBietNhomHs = String(res.ma_hs || '').startsWith('711311')
    ? 'Lưu ý ranh giới nhóm 71.13: Thông tư 22/2013/TT-BKHCN (đã sửa đổi khoản 1 và khoản 3 Điều 4 bởi Thông tư 04/2026/TT-BKHCN) chỉ điều chỉnh quản lý đo lường trong kinh doanh vàng và quản lý chất lượng vàng trang sức, mỹ nghệ (cùng sản phẩm kim loại nền khác có bọc, phủ, mạ vàng đạt ngưỡng tại điểm c khoản 2 Điều 7) — KHÔNG áp dụng cho đồ trang sức bằng bạc thuần (HS 7113.11).'
    : null;

  return {
    ghi_nhan_hang_hoa: {
      van_ban: ['43/2017/NĐ-CP', '111/2021/NĐ-CP', '37/2026/NĐ-CP'],
      tom_tat:
        'Hàng hóa nhập khẩu lưu thông tại Việt Nam phải có nhãn gốc và bổ sung nhãn phụ tiếng Việt thể hiện đầy đủ nội dung bắt buộc trước khi đưa ra lưu thông theo Nghị định 43/2017/NĐ-CP (sửa đổi bởi 111/2021/NĐ-CP) và Điều 37–42 Nghị định 37/2026/NĐ-CP (trừ trường hợp miễn nhãn phụ theo khoản 4 Điều 40 Nghị định 37/2026/NĐ-CP đối với linh kiện bảo hành, nguyên liệu nhập khẩu để sản xuất nội bộ, hàng mẫu không tiêu thụ trên thị trường).',
    },
    canh_bao_nen_sap_het_hieu_luc: canhBaoSapHet,
    phan_biet_pham_vi_nhom_hs: phanBietNhomHs,
  };
}

function laObjectThuong(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function laChuoiKhongRong(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function chuanSoNguyenDuong(val, tenTruong, { choPhepKhong = false } = {}) {
  if (val === undefined || val === null || val === '') return { hopLe: true, giaTri: undefined };
  const n = typeof val === 'number' ? val : Number(val);
  const min = choPhepKhong ? 0 : 1;
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min) {
    return {
      hopLe: false,
      loi: `Tham số "${tenTruong}" phải là số nguyên ${choPhepKhong ? '>= 0' : '>= 1'}.`,
    };
  }
  return { hopLe: true, giaTri: n };
}

function taoKetQuaJsonRpc(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function taoLoiJsonRpc(id, code, message, data) {
  return {
    jsonrpc: '2.0',
    id: id === undefined ? null : id,
    error: {
      code,
      message,
      ...(data !== undefined ? { data } : {}),
    },
  };
}

function taoPhanHoiCongCu(text, structuredContent, isError = false) {
  const payload = laObjectThuong(structuredContent)
    ? {
        ...structuredContent,
        ghi_nguon: structuredContent.ghi_nguon || GHI_NGUON_CC_BY,
        mien_tru: structuredContent.mien_tru || MIEN_TRU_PHAP_LY,
      }
    : {
        ket_qua: structuredContent,
        ghi_nguon: GHI_NGUON_CC_BY,
        mien_tru: MIEN_TRU_PHAP_LY,
      };
  const body = String(text || '').trim();
  const fullText = body.includes(GHI_NGUON_CC_BY) ? body : `${body}\n\n${CHAN_TRANG_CHUAN}`;
  return {
    content: [{ type: 'text', text: fullText }],
    structuredContent: payload,
    ...(isError ? { isError: true } : {}),
  };
}

function taoLoiCongCu(toolName, reason) {
  return taoPhanHoiCongCu(
    `Lỗi tham số công cụ \`${toolName}\`: ${reason}`,
    { ok: false, cong_cu: toolName, loi: reason },
    true,
  );
}

/** Danh sách 6 công cụ MCP chỉ đọc phục vụ tra cứu PLHQ. */
export function TAO_DANH_SACH_CONG_CU() {
  const ro = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  };
  return [
    {
      name: 'plhq_tra_hieu_luc',
      description:
        'Tra cứu tình trạng hiệu lực hiện tại, ngày ban hành/hiệu lực/hết hiệu lực, chuỗi quan hệ thay thế/sửa đổi/bãi bỏ/hướng dẫn, mức xác minh và nguồn bậc A của văn bản pháp luật XNK theo số hiệu.',
      inputSchema: {
        type: 'object',
        properties: {
          so_hieu: {
            type: 'string',
            description: 'Số hiệu văn bản cần tra (ví dụ: "38/2015/TT-BTC", "85/2026/TT-BTC", "24/2026/NĐ-CP").',
          },
          tai_ngay: {
            type: 'string',
            pattern: '^\\d{4}-\\d{2}-\\d{2}$',
            description: 'Ngày đối chiếu hiệu lực YYYY-MM-DD (ví dụ ngày đăng ký tờ khai). Bỏ trống để tra theo hiện hành.',
          },
        },
        required: ['so_hieu'],
      },
      annotations: { ...ro },
    },
    {
      name: 'plhq_tra_dieu_khoan',
      description:
        'Tra cứu điều khoản pháp luật tách tuyệt đối 2 tầng: NGUYEN_VAN_NGUON_A (đã đối chiếu PDF & SHA-256, dùng làm căn cứ trích dẫn) và TOM_TAT_NHAP (chỉ dùng định vị điều luật, da_soat: false).',
      inputSchema: {
        type: 'object',
        properties: {
          so_hieu: {
            type: 'string',
            description: 'Số hiệu văn bản (ví dụ: "85/2026/TT-BTC").',
          },
          dieu: {
            type: ['string', 'number'],
            description: 'Số điều cần lọc (ví dụ: 6 hoặc "6").',
          },
          khoan: {
            type: ['string', 'number'],
            description: 'Số khoản cần lọc (ví dụ: 1 hoặc "1").',
          },
          diem: {
            type: 'string',
            description: 'Điểm cần lọc (ví dụ: "a", "b").',
          },
          tu_khoa: {
            type: 'string',
            description: 'Từ khóa tìm trong điều khoản (hỗ trợ tìm không dấu).',
          },
          chi_nguyen_van: {
            type: 'boolean',
            description: 'Nếu true, chỉ trả kết quả thuộc tầng NGUYEN_VAN_NGUON_A.',
          },
          tai_ngay: {
            type: 'string',
            pattern: '^\\d{4}-\\d{2}-\\d{2}$',
            description: 'Ngày đối chiếu hiệu lực YYYY-MM-DD để lọc lịch sử sửa đổi/bãi bỏ cấp điều tại ngày đó.',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            description: 'Số kết quả tối đa (mặc định 15).',
          },
        },
        required: [],
      },
      annotations: { ...ro },
    },
    {
      name: 'plhq_hoi_phap_luat',
      description:
        'Hỏi đáp nghiệp vụ pháp luật hải quan & XNK trên wiki và điều khoản NGUYEN_VAN_NGUON_A kèm cảnh báo hiệu lực văn bản liên quan. Tự động chuyển hướng sang hs-code-api nếu câu hỏi về phân loại/áp mã HS, 6 quy tắc GIR, chú giải HS hoặc thuế suất.',
      inputSchema: {
        type: 'object',
        properties: {
          cau_hoi: {
            type: 'string',
            description: 'Câu hỏi pháp luật hải quan / XNK cần tra cứu.',
          },
          nhanh: {
            type: 'string',
            description: 'Lọc theo nhánh cây XNK (ví dụ: "hai-quan/thu-tuc").',
          },
          tai_ngay: {
            type: 'string',
            pattern: '^\\d{4}-\\d{2}-\\d{2}$',
            description: 'Ngày đối chiếu hiệu lực YYYY-MM-DD (ví dụ ngày đăng ký tờ khai) để phân hạng văn bản theo hiệu lực tại ngày đó.',
          },
          chu_the: {
            type: 'string',
            enum: [
              'DOANH_NGHIEP',
              'DN_XNK_THUONG_MAI',
              'DN_GIA_CONG_SXXK_DNCX',
              'DN_UU_TIEN_AEO',
              'DAI_LY_HAI_QUAN',
              'DN_KHO_BAI_CANG_VAN_TAI',
              'HO_KINH_DOANH',
              'CA_NHAN',
              'PHAP_NHAN_THUONG_MAI_HS',
            ],
            description: 'Chủ thể tuân thủ cần kiểm tác động (mặc định DOANH_NGHIEP để lọc bỏ điều khoản cá nhân và quy đổi hệ số phạt + 2 trụ Túi tiền / Danh dự).',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 50,
            description: 'Số kết quả tối đa (mặc định 8).',
          },
          che_do: {
            type: 'string',
            enum: ['gon', 'day_du'],
            description: 'Chế độ đóng gói phản hồi: "gon" (mặc định, < 20.000 ký tự cho client LLM) hoặc "day_du" (xuất toàn bộ đồ thị mở rộng pha_he_lich_su, thuc_the_phap_ly, kiem_cheo_hai_huong, goi_bang_chung_gon, trang_wiki_lien_quan, sap_co_hieu_luc).',
          },
        },
        required: ['cau_hoi'],
      },
      annotations: { ...ro },
    },
    {
      name: 'plhq_tra_cas',
      description:
        'Tra cứu danh mục hóa chất theo mã CAS, tên hóa chất hoặc công thức hóa học (ví dụ Nghị định 24/2026/NĐ-CP), gồm cả danh mục không có mã CAS cố định.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Mã CAS (ví dụ: "106-99-0"), tên chất hoặc công thức hóa học.',
          },
          phu_luc: {
            type: 'string',
            description: 'Lọc theo phụ lục ("I", "II", "III", "IV").',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            description: 'Số kết quả tối đa (mặc định 20).',
          },
        },
        required: ['query'],
      },
      annotations: { ...ro },
    },
    {
      name: 'plhq_chinh_sach_theo_hs',
      description:
        'Tra cứu văn bản quản lý chuyên ngành, kiểm tra chất lượng, giấy phép, cấm XNK, đồ thị thủ tục chuyên ngành (thu-tuc@1), cảnh báo Phòng vệ thương mại (pvtm@1) và (khi truyền nuoc_xuat_xu) đối chiếu FTA/PSR (fta-psr@2) cùng lưu ý nền nhập khẩu cho mã HS 4/6/8 số ĐÃ BIẾT. Không thực hiện phân loại mã HS hay tính thuế suất (thuộc hs-code-api).',
      inputSchema: {
        type: 'object',
        properties: {
          ma_hs: {
            type: 'string',
            description: 'Mã HS đã biết (4, 6 hoặc 8 chữ số, ví dụ: "3808", "84148099").',
          },
          tai_ngay: {
            type: 'string',
            pattern: '^\\d{4}-\\d{2}-\\d{2}$',
            description: 'Ngày đối chiếu hiệu lực YYYY-MM-DD (ví dụ ngày đăng ký tờ khai) cho các văn bản quản lý chuyên ngành.',
          },
          cong_dung: {
            type: 'string',
            description: 'Mô tả công dụng thực tế / mục đích sử dụng hàng hóa (tùy chọn, không chứa PII khách hàng), ví dụ "dùng trong nhà máy sản xuất thực phẩm, không bán lại" để đánh dấu nổi miễn tự công bố (Điều 4 khoản 2) và miễn kiểm tra ATTP (Điều 13 khoản 7 NĐ 15/2018/NĐ-CP).',
          },
          nuoc_xuat_xu: {
            type: 'string',
            description:
              'Mã ISO-2 hoặc tên nước xuất xứ (tuỳ chọn, ví dụ: "CN", "Trung Quốc", "KR", "JP") để lọc PVTM theo xuất xứ, đối chiếu FTA/PSR (fta-psr@2) và đính kèm lưu ý nền nhập khẩu (nhãn hàng hóa, văn bản nền sắp hết hiệu lực <= 30 ngày).',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            description: 'Số kết quả tối đa (mặc định 25).',
          },
        },
        required: ['ma_hs'],
      },
      annotations: { ...ro },
    },
    {
      name: 'plhq_sap_het_hieu_luc',
      description:
        'Liệt kê các văn bản pháp luật XNK có ngày hết hiệu lực (het_hieu_luc_tu) trong N ngày tới, sắp xếp tăng dần theo ngày hết hiệu lực.',
      inputSchema: {
        type: 'object',
        properties: {
          trong_so_ngay: {
            type: 'integer',
            minimum: 0,
            maximum: 3650,
            description: 'Số ngày tới cần kiểm tra (mặc định 60).',
          },
          hom_nay: {
            type: 'string',
            description: 'Ngày mốc YYYY-MM-DD (mặc định theo ngày phiên bản kho hoặc hôm nay).',
          },
        },
        required: [],
      },
      annotations: { ...ro },
    },
    {
      name: 'plhq_tra_thay_doi',
      description:
        'Tra cứu bảng thay đổi pháp luật kỳ phát hành gần nhất (bang-thay-doi@1) và bán kính ảnh hưởng tới mã HS (4/6/8 số), số hiệu văn bản (kể cả văn bản thay thế/bãi bỏ/sửa đổi), điều khoản bị sửa và thủ tục chuyên ngành.',
      inputSchema: {
        type: 'object',
        properties: {
          ma_hs: {
            type: 'string',
            description: 'Mã HS cần lọc theo tiền tố 4/6/8 chữ số (ví dụ: "8517", "71131190").',
          },
          so_hieu: {
            type: 'string',
            description: 'Số hiệu văn bản liên quan (ví dụ: "37/2026/NĐ-CP", "63/2026/TT-BKHCN").',
          },
          loai_bien_dong: {
            type: 'string',
            description: 'Lọc loại biến động: VAN_BAN_MOI, VAN_BAN_GO_BO, DOI_TINH_TRANG, CANH_QUAN_HE_MOI, SUA_DOI_DIEU, DIEU_GO_BO, PVTM_DOI, FTA_DOI.',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            description: 'Số mục tối đa mỗi nhóm (mặc định 25, tối đa 100).',
          },
        },
        required: [],
      },
      annotations: { ...ro },
    },
    {
      name: 'plhq_lap_ho_so_tuan_thu',
      description:
        'Lập trọn bộ hồ sơ tuân thủ 7 phần theo lô hàng (ho-so-tuan-thu@1): KTCN, hóa chất CAS, miễn giảm theo mục đích/loại hình, xuất xứ FTA/PSR, phòng vệ thương mại, cửa khẩu bắt buộc QĐ 31/2026 & TT 33/2025, SHTT & nhãn tiếng Việt, chế tài và biến động <= 30 ngày. Tuyệt đối 0% PII khách hàng & 0% phân loại HS/thuế suất (chuyển hướng hs-code-api nếu thiếu mã HS).',
      inputSchema: {
        type: 'object',
        properties: {
          ma_hs: {
            type: 'string',
            description: 'Mã HS đã biết (4, 6 hoặc 8 chữ số; hoặc 10 chữ số kết thúc 00). Nếu thiếu sẽ chuyển hướng rõ sang hs-code-api.',
          },
          nuoc_xuat_xu: {
            type: 'string',
            description: 'Nước/vùng xuất xứ theo mã ISO-2 (CN, KR, JP, TH, SG, AU, GB, EU, US, TW...) hoặc tên tiếng Việt.',
          },
          muc_dich_nhap: {
            type: 'string',
            description: 'Mục đích nhập khẩu: KINH_DOANH_TIEU_THU, SAN_XUAT_NOI_BO, GIA_CONG_SXXK, NGHIEN_CUU_THU_NGHIEM_MAU, BAO_HANH_SUA_CHUA_THAY_THE, HOI_CHO_TRIEN_LAM_TNTX, QUA_BIEU_QUA_TANG_TAI_SAN_DI_CHUYEN, VIEN_TRO_NHAN_DAO_Y_TE_CA_NHAN, HANH_LY_CA_NHAN, BUU_CHINH_TMDT, QUA_CANH, TRUNG_CHUYEN...',
          },
          loai_hinh_to_khai: {
            type: 'string',
            description: 'Mã loại hình tờ khai VNACCS 3 ký tự (ví dụ: A11, A12, E21, E31, G11, G12, G13, C21, H11).',
          },
          phuong_thuc_van_tai: {
            type: 'string',
            description: 'Phương thức vận tải: DUONG_BIEN, DUONG_HANG_KHONG, DUONG_BO, DUONG_SAT, DUONG_THUY_NOI_DIA, BUU_CHINH_CHUYEN_PHAT_NHANH, TAI_CHO.',
          },
          tai_ngay: {
            type: 'string',
            description: 'Ngày đối chiếu hiệu lực YYYY-MM-DD (ví dụ ngày đăng ký tờ khai).',
          },
          ma_cas_hoac_thanh_phan: {
            type: ['string', 'array'],
            description: 'Mã CAS hoặc tên thành phần hóa chất cần đối chiếu Phụ lục NĐ 24/2026 & NĐ 26/2026.',
          },
          ten_hang_chuan_da_phan_loai: {
            type: 'string',
            description: 'Tên mô tả hàng chuẩn đã phân loại từ hs-code-api (tùy chọn, không chứa PII khách hàng).',
          },
          cong_dung: {
            type: 'string',
            description: 'Công dụng thực tế / mục đích sử dụng lô hàng (tùy chọn, không chứa PII khách hàng), tự nhận diện sản xuất nội bộ / gia công xuất khẩu / không bán để đánh dấu nổi miễn tự công bố Đ.4.2 & miễn kiểm tra ATTP Đ.13.7 NĐ 15/2018.',
          },
          can_nhac_tmdt: {
            type: 'boolean',
            description: 'Bật lưu ý kiểm tra SHTT cho kênh thương mại điện tử qua biên giới (Điều 14a).',
          },
          che_do_hau_kiem: {
            type: 'boolean',
            description: 'Bật chế độ hậu kiểm 5 năm (KTSTQ): checklist lưu hồ sơ, cửa sổ khai bổ sung 60 ngày, thang phạt NĐ 169/2026 & NĐ 128/2020, rà văn bản đổi trạng thái sau tờ khai.',
          },
          la_doanh_nghiep_aeo: {
            type: 'boolean',
            description: 'Đánh dấu doanh nghiệp ưu tiên AEO khi bật che_do_hau_kiem.',
          },
          ngay_kiem_tra: {
            type: 'string',
            description: 'Ngày thực hiện kiểm tra hậu kiểm YYYY-MM-DD (tùy chọn, mặc định hôm nay).',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 200,
            description: 'Giới hạn số văn bản chính sách tra cứu (mặc định 50).',
          },
        },
        required: [],
      },
      annotations: { ...ro },
    },
  ];
}

/** Danh sách 6 tài nguyên MCP chỉ đọc. */
export function TAO_DANH_SACH_TAI_NGUYEN() {
  return [
    {
      uri: 'plhq://meta/luoc-do',
      name: 'Metadata lược đồ & thống kê kho oz-wiki-plhq',
      description:
        'Phiên bản lược đồ dữ liệu, số lượng văn bản, thống kê 2 tầng điều khoản (NGUYEN_VAN_NGUON_A vs TOM_TAT_NHAP), giấy phép CC BY 4.0 và ranh giới với hs-code-api.',
      mimeType: 'application/json',
    },
    {
      uri: 'plhq://bao-cao/sap-het-hieu-luc',
      name: 'Văn bản sắp hết hiệu lực trong 60 ngày tới',
      description:
        'Danh sách văn bản có ngày hết hiệu lực trong vòng <= 60 ngày, phục vụ rà soát kịp thời văn bản thay thế.',
      mimeType: 'application/json',
    },
    {
      uri: 'plhq://bao-cao/bang-thay-doi',
      name: 'Bảng thay đổi pháp luật & bán kính ảnh hưởng (bang-thay-doi@1)',
      description:
        'Toàn văn bảng biến động giữa hai kỳ phát hành (văn bản mới, đổi tình trạng, sửa điều khoản, mã HS & thủ tục chịu ảnh hưởng).',
      mimeType: 'application/json',
    },
    {
      uri: 'plhq://danh-muc/bien-gioi-shtt',
      name: 'Chuyên đề cửa khẩu bắt buộc, vận chuyển & SHTT/nhãn tại biên giới',
      description:
        'Gói chuẩn bien-gioi-van-chuyen@1 (QĐ 31/2026/QĐ-TTg, TT 33/2025/TT-BCT, OLA/quá cảnh) và shtt-bien-gioi@1 (SHTT biên giới & nhãn phụ tiếng Việt NĐ 37/2026/NĐ-CP).',
      mimeType: 'application/json',
    },
    {
      uri: 'plhq://danh-muc/ktstq-aeo',
      name: 'Chuyên đề Kiểm tra sau thông quan 5 năm & Doanh nghiệp ưu tiên AEO (ktstq-aeo@1)',
      description:
        'Gói chuẩn ktstq-aeo@1: 6 nhóm chứng từ lưu 5 năm, 2 quy trình KTSTQ, cửa sổ khai bổ sung 60 ngày, thang chế tài NĐ 169/2026 & NĐ 128/2020, chế độ ưu tiên AEO (Luật 54/2014 & Luật 90/2025).',
      mimeType: 'application/json',
    },
    {
      uri: 'plhq://huong-dan/quy-trinh-agent',
      name: 'Quy trình chuẩn cho Agent & ozplugin (2 bước xác minh hiệu lực + trích dẫn nguồn A)',
      description:
        'Hướng dẫn thao tác chuẩn cho ozplugin và AI Agent: tham số tai_ngay, quy trình 2 bước nguồn bậc A, đồ thị sửa đổi cấp Điều, 2 tuyến hiệu lực, cổng OOS và ranh giới 0% hs-code-api.',
      mimeType: 'text/markdown',
    },
  ];
}

function dinhDangQuanHe(label, ds) {
  if (!Array.isArray(ds) || !ds.length) return null;
  const items = ds.map((x) => {
    if (typeof x === 'string') return x;
    const so = x.tu || x.so_hieu || '?';
    const extra = [x.pham_vi ? `phạm vi: ${x.pham_vi}` : '', x.tu_ngay ? `từ ${x.tu_ngay}` : '', x.can_cu || '']
      .filter(Boolean)
      .join('; ');
    return extra ? `${so} (${extra})` : so;
  });
  return `- ${label}: ${items.join(', ')}`;
}

function dinhDangTraHieuLuc(res) {
  if (!res || res.tim_thay === false || (!res.van_ban && !res.so_hieu)) {
    const goiY = Array.isArray(res?.goi_y) && res.goi_y.length
      ? `\nGợi ý gần khớp: ${res.goi_y.map((g) => (typeof g === 'string' ? g : `${g.so_hieu}${g.tinh_trang ? ` (${g.tinh_trang})` : ''}`)).join(', ')}`
      : '';
    return `Không tìm thấy văn bản khớp chính xác trong sổ đăng ký.${goiY}`;
  }
  const vb = res.van_ban || res;
  const lines = [
    `## Hiệu lực văn bản: ${vb.so_hieu || res.so_hieu || '?'}`,
    res.khop_qua_so_hieu_khac ? `- Khớp qua \`so_hieu_khac\`: ${res.truy_van} → ${vb.so_hieu}` : '',
    vb.ten ? `- Tên: ${vb.ten}` : '',
    vb.co_quan ? `- Cơ quan ban hành: ${vb.co_quan}${vb.co_quan_ten ? ` (${vb.co_quan_ten})` : ''}` : '',
    `- Tình trạng: **${vb.tinh_trang || 'CHUA_XAC_MINH'}**`,
    res.tai_ngay
      ? `- Hiệu lực tại ngày **${res.tai_ngay}**: **${res.tinh_trang_tai_ngay}**${res.do_chinh_xac_ngay ? ` (${res.do_chinh_xac_ngay})` : ''}`
      : '',
    vb.ngay_ban_hanh ? `- Ngày ban hành: ${vb.ngay_ban_hanh}` : '',
    vb.hieu_luc_tu ? `- Hiệu lực từ: ${vb.hieu_luc_tu}` : '',
    vb.het_hieu_luc_tu ? `- Hết hiệu lực từ: ${vb.het_hieu_luc_tu}` : '',
  ].filter(Boolean);

  const daDoiChieu = res.xac_minh?.hieu_luc_da_doi_chieu ?? vb.xac_minh?.hieu_luc_da_doi_chieu;
  const muc = res.xac_minh?.muc ?? vb.xac_minh?.muc;
  lines.push(`- Mức xác minh: ${muc || 'CHUA_XAC_MINH'} (đã đối chiếu nguồn A: ${daDoiChieu === true ? 'có' : 'chưa'})`);
  const canhBaoXacMinh = res.xac_minh?.canh_bao || res.canh_bao;
  if (canhBaoXacMinh) {
    lines.push(`- Cảnh báo: ${canhBaoXacMinh}`);
  } else if (daDoiChieu !== true) {
    lines.push('- Cảnh báo xác minh: Tình trạng hiệu lực chưa được đối chiếu nguồn bậc A — cần kiểm tra lại văn bản gốc.');
  }

  const nguonA = Array.isArray(res.nguon_bac_a) ? res.nguon_bac_a : (res.nguon_a ? [res.nguon_a] : []);
  if (nguonA.length) {
    lines.push(`- Nguồn bậc A: ${nguonA.map((n) => (typeof n === 'string' ? n : n.url)).filter(Boolean).join(' | ')}`);
  }

  const qh = res.quan_he || vb.quan_he || {};
  const qhn = res.quan_he_nguoc || vb.quan_he_nguoc || {};
  for (const [k, label] of [
    ['thay_the', 'Thay thế'],
    ['sua_doi', 'Sửa đổi'],
    ['bai_bo', 'Bãi bỏ'],
    ['tam_ngung', 'Tạm ngưng'],
    ['huong_dan', 'Hướng dẫn'],
    ['hop_nhat', 'Hợp nhất'],
  ]) {
    const line = dinhDangQuanHe(label, qh[k]);
    if (line) lines.push(line);
  }
  for (const [k, label] of [
    ['bi_thay_the_boi', 'Bị thay thế bởi'],
    ['bi_sua_doi_boi', 'Bị sửa đổi bởi'],
    ['bi_bai_bo_boi', 'Bị bãi bỏ bởi'],
    ['bi_tam_ngung_boi', 'Bị tạm ngưng bởi'],
    ['duoc_huong_dan_boi', 'Được hướng dẫn bởi'],
    ['duoc_hop_nhat_boi', 'Được hợp nhất bởi'],
  ]) {
    const line = dinhDangQuanHe(label, qhn[k]);
    if (line) lines.push(line);
  }
  const chuoiTien = res.chuoi_quan_he?.thay_the_boi_chuoi || [];
  if (chuoiTien.length) {
    lines.push(
      `- Chuỗi thay thế/bãi bỏ tiến: ${chuoiTien.map((c) => `${c.tu} -> ${c.van_ban_moi} (${c.tinh_trang || '?'})`).join(' ; ')}`,
    );
  }
  return lines.join('\n');
}

function dinhDangTraDieuKhoan(res) {
  const dsA = Array.isArray(res?.nguyen_van_nguon_a) ? res.nguyen_van_nguon_a : [];
  const dsNhap = Array.isArray(res?.tom_tat_nhap) ? res.tom_tat_nhap : [];
  const lines = ['## Kết quả tra cứu điều khoản (tách 2 tầng tin cậy)'];
  if (res?.tai_ngay) lines.push(`- Ngày đối chiếu hiệu lực: **${res.tai_ngay}**`);

  if (dsA.length) {
    lines.push('', `### Tầng 1 — NGUYEN_VAN_NGUON_A (${dsA.length} mục, dùng làm căn cứ trích dẫn)`);
    for (const item of dsA) {
      const viTri = [
        item.dieu !== undefined && item.dieu !== null ? `Điều ${item.dieu}` : '',
        item.khoan !== undefined && item.khoan !== null ? `Khoản ${item.khoan}` : '',
        item.diem ? `Điểm ${item.diem}` : '',
      ].filter(Boolean).join(', ');
      const refPdf = [
        item.trang_pdf ? `trang PDF ${item.trang_pdf}` : '',
        item.sha256_pdf ? `sha256: ${String(item.sha256_pdf).slice(0, 12)}…` : '',
      ].filter(Boolean).join(', ');
      const trangThaiTag = item.trang_thai_dieu && item.trang_thai_dieu !== 'NGUYEN_BAN'
        ? ` [${item.trang_thai_dieu}]`
        : '';
      lines.push(
        `- **[${item.so_hieu || '?'}]** ${viTri || 'Mục'}${item.tinh_trang ? ` (${item.tinh_trang})` : ''}${trangThaiTag}${refPdf ? ` [${refPdf}]` : ''}: ${item.noi_dung || ''}`,
      );
      if (item.canh_bao_sua_doi) lines.push(`  Cảnh báo sửa đổi: ${item.canh_bao_sua_doi}`);
      if (item.nguon_a) lines.push(`  Nguồn A: ${item.nguon_a}`);
    }
  } else {
    lines.push('', '### Tầng 1 — NGUYEN_VAN_NGUON_A: Không có mục khớp');
  }

  if (dsNhap.length) {
    lines.push(
      '',
      `### Tầng 2 — TOM_TAT_NHAP (${dsNhap.length} mục, da_soat: false — CHỈ dùng định vị điều luật, KHÔNG trích làm căn cứ pháp lý)`,
    );
    if (res.canh_bao_tang_nhap) lines.push(`> Cảnh báo: ${res.canh_bao_tang_nhap}`);
    for (const item of dsNhap) {
      const tenMuc = [item.dieu, item.ten].filter(Boolean).join(' — ');
      lines.push(
        `- **[${item.so_hieu || item.slug || '?'}]** ${tenMuc || 'Điều khoản'}${item.tinh_trang ? ` (${item.tinh_trang})` : ''} [da_soat: false]: ${item.tom_tat || ''}`,
      );
      if (Array.isArray(item.nghia_vu_xnk) && item.nghia_vu_xnk.length) {
        lines.push(`  Nghĩa vụ XNK (nháp): ${item.nghia_vu_xnk.join('; ')}`);
      }
      if (item.luu_y) lines.push(`  Lưu ý: ${item.luu_y}`);
      if (item.nguon_a) lines.push(`  Đối chiếu nguồn A: ${item.nguon_a}`);
    }
  }

  if (!dsA.length && !dsNhap.length) {
    lines.push('', 'Không tìm thấy điều khoản phù hợp với tiêu chí tra cứu.');
  }
  return lines.join('\n');
}

function catChuoiGon(val, maxLen) {
  const s = String(val ?? '').replace(/\s+/g, ' ').trim();
  if (!maxLen || s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function rutGonGoiBangChungQuyetDinh(pack, maxChars = 4500) {
  if (!pack || typeof pack !== 'object') return pack;
  const clone = JSON.parse(JSON.stringify(pack));
  const doDai = () => JSON.stringify(clone).length;
  if (doDai() <= maxChars) return clone;

  const n1 = clone.ngan_1_ket_luan_hanh_dong;
  if (n1?.tac_dong_doanh_nghiep) {
    if (Array.isArray(n1.tac_dong_doanh_nghiep.tru_tui_tien)) {
      n1.tac_dong_doanh_nghiep.tru_tui_tien = n1.tac_dong_doanh_nghiep.tru_tui_tien.slice(0, 3);
    }
    if (Array.isArray(n1.tac_dong_doanh_nghiep.tru_danh_du_sinh_mang)) {
      n1.tac_dong_doanh_nghiep.tru_danh_du_sinh_mang = n1.tac_dong_doanh_nghiep.tru_danh_du_sinh_mang.slice(0, 2);
    }
  }
  if (Array.isArray(clone.ngan_2_bang_chung_nguyen_van_nguon_a)) {
    clone.ngan_2_bang_chung_nguyen_van_nguon_a = clone.ngan_2_bang_chung_nguyen_van_nguon_a.slice(0, 3).map((x) => ({
      ...x,
      noi_dung: catChuoiGon(x?.noi_dung, 260),
    }));
  }
  if (Array.isArray(clone.ngan_3_ngoai_le_va_cua_khac_phuc)) {
    clone.ngan_3_ngoai_le_va_cua_khac_phuc = clone.ngan_3_ngoai_le_va_cua_khac_phuc.slice(0, 3).map((x) => ({
      ...x,
      trich_yeu: catChuoiGon(x?.trich_yeu, 180),
    }));
  }
  if (clone.ngan_4_pha_he_va_canh_bao && Array.isArray(clone.ngan_4_pha_he_va_canh_bao.pha_he_thay_the)) {
    clone.ngan_4_pha_he_va_canh_bao.pha_he_thay_the = clone.ngan_4_pha_he_va_canh_bao.pha_he_thay_the.slice(0, 3);
  }
  if (doDai() <= maxChars) return clone;

  if (Array.isArray(clone.ngan_2_bang_chung_nguyen_van_nguon_a)) {
    clone.ngan_2_bang_chung_nguyen_van_nguon_a = clone.ngan_2_bang_chung_nguyen_van_nguon_a.slice(0, 2).map((x) => ({
      ...x,
      noi_dung: catChuoiGon(x?.noi_dung, 120),
    }));
  }
  if (Array.isArray(clone.ngan_3_ngoai_le_va_cua_khac_phuc)) {
    clone.ngan_3_ngoai_le_va_cua_khac_phuc = clone.ngan_3_ngoai_le_va_cua_khac_phuc.slice(0, 2).map((x) => ({
      ...x,
      trich_yeu: catChuoiGon(x?.trich_yeu, 100),
    }));
  }
  if (doDai() <= maxChars) return clone;

  if (n1?.tac_dong_doanh_nghiep) {
    n1.tac_dong_doanh_nghiep.tru_tui_tien = (n1.tac_dong_doanh_nghiep.tru_tui_tien || []).slice(0, 2);
    n1.tac_dong_doanh_nghiep.tru_danh_du_sinh_mang = (n1.tac_dong_doanh_nghiep.tru_danh_du_sinh_mang || []).slice(0, 1);
  }
  if (Array.isArray(clone.ngan_2_bang_chung_nguyen_van_nguon_a)) {
    clone.ngan_2_bang_chung_nguyen_van_nguon_a = clone.ngan_2_bang_chung_nguyen_van_nguon_a.slice(0, 1).map((x) => ({
      so_hieu: x?.so_hieu,
      dieu: x?.dieu,
      noi_dung: catChuoiGon(x?.noi_dung, 100),
    }));
  }
  return clone;
}

function dongGoiHoiPhapLuatGon(res) {
  if (!res || typeof res !== 'object') return res;
  const out = {
    cau_hoi: res.cau_hoi,
    nhanh: res.nhanh ?? null,
    ...(res.chu_the !== undefined ? { chu_the: res.chu_the } : {}),
    ...(res.tai_ngay ? { tai_ngay: res.tai_ngay } : {}),
    ...(res.loi ? { loi: res.loi } : {}),
    chuyen_huong: res.chuyen_huong ?? null,
    ...(res.ngoai_pham_vi !== undefined ? { ngoai_pham_vi: res.ngoai_pham_vi } : {}),
    ...(res.tong !== undefined ? { tong: res.tong } : {}),
    ket_qua: (Array.isArray(res.ket_qua) ? res.ket_qua : []).slice(0, 4).map((k) => ({
      slug: k.slug,
      ...(k.duong_dan ? { duong_dan: k.duong_dan } : {}),
      ...(k.loai_trang ? { loai_trang: k.loai_trang } : {}),
      ...(k.tieu_de ? { tieu_de: catChuoiGon(k.tieu_de, 140) } : {}),
      ...(k.muc ? { muc: catChuoiGon(k.muc, 120) } : {}),
      ...(k.noi_dung ? { noi_dung: catChuoiGon(k.noi_dung, 360) } : {}),
      ...(Array.isArray(k.van_ban_lien_quan)
        ? {
            van_ban_lien_quan: k.van_ban_lien_quan.slice(0, 4).map((v) =>
              typeof v === 'string'
                ? v
                : {
                    so_hieu: v.so_hieu,
                    tinh_trang: v.tinh_trang,
                    ...(v.hieu_luc_da_doi_chieu !== undefined ? { hieu_luc_da_doi_chieu: v.hieu_luc_da_doi_chieu } : {}),
                  },
            ),
          }
        : {}),
      ...(k.canh_bao_hieu_luc ? { canh_bao_hieu_luc: true } : {}),
      ...(k.diem_phu_hop !== undefined ? { diem_phu_hop: k.diem_phu_hop } : {}),
    })),
    dieu_khoan_nguon_a: (Array.isArray(res.dieu_khoan_nguon_a) ? res.dieu_khoan_nguon_a : []).slice(0, 4).map((d) => ({
      ...(d.id ? { id: d.id } : {}),
      so_hieu: d.so_hieu,
      ...(d.tinh_trang ? { tinh_trang: d.tinh_trang } : {}),
      ...(d.dieu !== undefined ? { dieu: d.dieu } : {}),
      ...(d.khoan !== undefined ? { khoan: d.khoan } : {}),
      ...(d.diem !== undefined ? { diem: d.diem } : {}),
      noi_dung: catChuoiGon(d.noi_dung, 450),
      ...(d.trang_thai_dieu ? { trang_thai_dieu: d.trang_thai_dieu } : {}),
      ...(d.canh_bao_sua_doi ? { canh_bao_sua_doi: catChuoiGon(d.canh_bao_sua_doi, 160) } : {}),
      ...(d.diem_phu_hop !== undefined ? { diem_phu_hop: d.diem_phu_hop } : {}),
    })),
    dieu_khoan_tom_tat_nhap: (Array.isArray(res.dieu_khoan_tom_tat_nhap) ? res.dieu_khoan_tom_tat_nhap : []).slice(0, 2).map((d) => ({
      ...(d.so_hieu ? { so_hieu: d.so_hieu } : {}),
      ...(d.slug ? { slug: d.slug } : {}),
      ...(d.dieu !== undefined ? { dieu: d.dieu } : {}),
      ...(d.ten ? { ten: catChuoiGon(d.ten, 120) } : {}),
      ...(d.tom_tat ? { tom_tat: catChuoiGon(d.tom_tat, 300) } : {}),
    })),
    van_ban_lien_quan: (Array.isArray(res.van_ban_lien_quan) ? res.van_ban_lien_quan : []).slice(0, 6).map((v) => ({
      so_hieu: v.so_hieu,
      tinh_trang: v.tinh_trang,
      ...(v.tinh_trang_tai_ngay ? { tinh_trang_tai_ngay: v.tinh_trang_tai_ngay } : {}),
      ...(v.ten ? { ten: catChuoiGon(v.ten, 140) } : {}),
      ...(v.khop_so_hieu_truc_tiep !== undefined ? { khop_so_hieu_truc_tiep: v.khop_so_hieu_truc_tiep } : {}),
      ...(v.chua_co_toan_van_trong_kho !== undefined ? { chua_co_toan_van_trong_kho: v.chua_co_toan_van_trong_kho } : {}),
      ...(Array.isArray(v.nguon_bac_a) && v.nguon_bac_a.length ? { nguon_bac_a: v.nguon_bac_a.slice(0, 2) } : {}),
    })),
    ...(res.khung_shtt_bien_gioi ? { khung_shtt_bien_gioi: res.khung_shtt_bien_gioi } : {}),
    ...(res.khung_ktstq_aeo ? { khung_ktstq_aeo: res.khung_ktstq_aeo } : {}),
    ...(res.goi_bang_chung_quyet_dinh
      ? { goi_bang_chung_quyet_dinh: rutGonGoiBangChungQuyetDinh(res.goi_bang_chung_quyet_dinh, 4500) }
      : {}),
    canh_bao: Array.isArray(res.canh_bao) ? res.canh_bao.slice(0, 6) : [],
    do_tin_cay_tra_loi: res.do_tin_cay_tra_loi,
    goi_y_du_phong: res.goi_y_du_phong ?? null,
    che_do: 'gon',
    co_du_lieu_day_du: true,
    ghi_nguon: res.ghi_nguon || GHI_NGUON_CC_BY,
    mien_tru: res.mien_tru || MIEN_TRU_PHAP_LY,
  };
  if (JSON.stringify(out).length > 13000) {
    if (out.goi_bang_chung_quyet_dinh) {
      out.goi_bang_chung_quyet_dinh = rutGonGoiBangChungQuyetDinh(res.goi_bang_chung_quyet_dinh, 2400);
    }
    if (JSON.stringify(out).length > 13000) {
      out.ket_qua = out.ket_qua.slice(0, 2).map((k) => ({ ...k, ...(k.noi_dung ? { noi_dung: catChuoiGon(k.noi_dung, 200) } : {}) }));
      out.dieu_khoan_nguon_a = out.dieu_khoan_nguon_a.slice(0, 2).map((d) => ({ ...d, noi_dung: catChuoiGon(d.noi_dung, 260) }));
      out.van_ban_lien_quan = out.van_ban_lien_quan.slice(0, 4);
    }
  }
  return out;
}

function dinhDangHoiPhapLuat(res, { cheDo = 'gon' } = {}) {
  if (res?.chuyen_huong) {
    return [
      '## Chuyển hướng sang hệ thống chuyên trách (`hs-code-api`)',
      `- Lý do: ${res.chuyen_huong.ly_do || 'Câu hỏi thuộc phạm vi phân loại mã HS / GIR / biểu thuế.'}`,
      `- Hệ thống tiếp nhận: **${res.chuyen_huong.he_thong || 'hs-code-api'}**`,
      '- Ranh giới: `oz-wiki-plhq` không phân loại mã HS, không giải thích quy tắc GIR và không tính thuế suất.',
    ].join('\n');
  }

  const ketQua = Array.isArray(res?.ket_qua) ? res.ket_qua : [];
  const dieuKhoanA = Array.isArray(res?.dieu_khoan_nguon_a) ? res.dieu_khoan_nguon_a : [];
  const dieuKhoanNhap = Array.isArray(res?.dieu_khoan_tom_tat_nhap) ? res.dieu_khoan_tom_tat_nhap : [];
  const lines = [`## Kết quả hỏi đáp pháp luật PLHQ (${ketQua.length} đoạn wiki, ${dieuKhoanA.length} điều khoản nguồn A)`];
  if (res?.tai_ngay) {
    lines.push(`- Ngày đối chiếu hiệu lực: **${res.tai_ngay}**`);
  }
  if (res?.do_tin_cay_tra_loi) {
    lines.push(`- Độ tin cậy trả lời: **${res.do_tin_cay_tra_loi}**`);
  }
  if (res?.ngoai_pham_vi) {
    lines.push('- ⚠️ Ngoài phạm vi PLHQ (`ngoai_pham_vi: true`) — không suy diễn ngoài kho.');
  }

  if (res?.goi_y_du_phong) {
    const dp = res.goi_y_du_phong;
    lines.push('', '### Gợi ý dự phòng (khi thiếu toàn văn / không tìm thấy)');
    if (dp.ly_do) lines.push(`- ${dp.ly_do}`);
    if (dp.chu_de_thieu) lines.push(`- Chủ đề thiếu: \`${dp.chu_de_thieu}\``);
    if (dp.cong_cu_de_xuat) lines.push(`- Công cụ đề xuất: \`${dp.cong_cu_de_xuat}\``);
    if (dp.can_mo_the_bo_sung_so) lines.push('- Nên ghi nhận yêu cầu `[BỔ SUNG SỔ]` để nạp toàn văn nguồn A.');
    if (Array.isArray(dp.url_nguon_bac_a_goi_y) && dp.url_nguon_bac_a_goi_y.length) {
      lines.push(`- Nguồn bậc A gợi ý: ${dp.url_nguon_bac_a_goi_y.join(' | ')}`);
    }
  }

  if (Array.isArray(res?.canh_bao) && res.canh_bao.length) {
    lines.push('', '### Cảnh báo hiệu lực');
    for (const cb of res.canh_bao) lines.push(`- ⚠️ ${cb}`);
  }

  const khungShtt = res?.khung_shtt_bien_gioi;
  if (khungShtt) {
    lines.push('', `### Khung giám sát, tạm dừng thông quan & chế tài SHTT biên giới (${khungShtt.chuan_shtt_bien_gioi || 'shtt-bien-gioi@1'})`);
    for (const p of khungShtt.quy_trinh_nghiep_vu || []) {
      const stats = [];
      if (p.thoi_han_xu_ly_don_ngay_lam_viec != null) stats.push(`xử lý đơn ${p.thoi_han_xu_ly_don_ngay_lam_viec} ngày làm việc`);
      if (p.thoi_han_tiep_nhan_gio_lam_viec != null) stats.push(`tiếp nhận ${p.thoi_han_tiep_nhan_gio_lam_viec} giờ làm việc`);
      if (p.thoi_han_tam_dung_ban_dau_ngay_lam_viec != null) stats.push(`tạm dừng ${p.thoi_han_tam_dung_ban_dau_ngay_lam_viec}–${p.thoi_han_tam_dung_toi_da_sau_gia_han_ngay_lam_viec || p.thoi_han_tam_dung_ban_dau_ngay_lam_viec} ngày làm việc`);
      if (p.khoan_bao_dam) stats.push(`bảo đảm ${p.khoan_bao_dam.ty_le_phan_tram_gia_tri_lo_hang}% giá trị lô hàng (tối thiểu ${Number(p.khoan_bao_dam.toi_thieu_vnd_neu_khong_xac_dinh_gia_tri || 0).toLocaleString('en-US')} VNĐ)`);
      if (p.thoi_han_thong_bao_cho_chu_the_quyen_gio_lam_viec != null) stats.push(`thông báo chủ thể quyền trong ${p.thoi_han_thong_bao_cho_chu_the_quyen_gio_lam_viec} giờ làm việc`);
      const detail = stats.length ? ` — ${stats.join('; ')}` : '';
      lines.push(`- **${p.ten}** (\`${p.id_dieu}\`)${detail}`);
      if (cheDo !== 'gon' && p.mo_ta) lines.push(`  ${p.mo_ta}`);
      if (cheDo !== 'gon' && Array.isArray(p.ho_so_chinh) && p.ho_so_chinh.length) {
        lines.push(`  Hồ sơ chính: ${p.ho_so_chinh.join('; ')}`);
      }
    }
    for (const ct of khungShtt.che_tai_vi_pham_shtt || []) {
      lines.push(`- **Chế tài [${ct.so_hieu}]** (\`${ct.id_dieu}\`): ${cheDo === 'gon' ? catChuoiGon(ct.noi_dung, 220) : ct.noi_dung}`);
    }
    const pb = khungShtt.phan_biet_nhap_khau_song_song_va_hang_gia_mao;
    if (pb?.nhap_khau_song_song_va_thieu_uy_quyen) {
      lines.push(`- **Nhập khẩu song song / thiếu ủy quyền** (\`${pb.nhap_khau_song_song_va_thieu_uy_quyen.id_dieu}\`): ${cheDo === 'gon' ? catChuoiGon(pb.nhap_khau_song_song_va_thieu_uy_quyen.noi_dung, 200) : pb.nhap_khau_song_song_va_thieu_uy_quyen.noi_dung}`);
    }
    if (pb?.hang_nhai_gia_mao_nhan_hieu) {
      lines.push(`- **Hàng nhái / giả mạo nhãn hiệu** (\`${pb.hang_nhai_gia_mao_nhan_hieu.id_dieu}\`, \`${pb.hang_nhai_gia_mao_nhan_hieu.can_cu_xu_phat}\`): ${cheDo === 'gon' ? catChuoiGon(pb.hang_nhai_gia_mao_nhan_hieu.noi_dung, 200) : pb.hang_nhai_gia_mao_nhan_hieu.noi_dung}`);
    }
    const dsDauXk = khungShtt.tham_chieu_doi_ung_dau_xuat_khau?.danh_sach || [];
    for (const tc of dsDauXk) {
      lines.push(`- **[BO_TRO — tham chiếu đầu xuất khẩu ${tc.quoc_gia_iso2 || ''}, không phải VBQPPL Việt Nam] ${tc.so_van_ban_tham_chieu}** (${tc.ngay_cong_bo || ''}): ${cheDo === 'gon' ? catChuoiGon(tc.tom_tat_van_hanh, 160) : tc.tom_tat_van_hanh}`);
    }
  }

  const khungKtstq = res?.khung_ktstq_aeo;
  if (khungKtstq) {
    lines.push('', `### Khung Kiểm tra sau thông quan 5 năm & AEO (${khungKtstq.chuan_ktstq_aeo || 'ktstq-aeo@1'})`);
    lines.push(`- Thời hiệu: **${khungKtstq.trang_thai_thoi_hieu}**`);
    lines.push(`- Nhóm chứng từ lưu 5 năm (${(khungKtstq.checklist_chung_tu_luu_5_nam || []).length} nhóm): ${(khungKtstq.checklist_chung_tu_luu_5_nam || []).map((n) => n.ma_nhom).join(', ')}`);
    const tkb = khungKtstq.tu_khai_bo_sung_va_an_dinh_thue;
    if (tkb) {
      lines.push(`- Tự khai bổ sung miễn phạt trong **${tkb.cua_so_khai_bo_sung_khong_phat_ngay} ngày** (\`${tkb.can_cu_khai_bo_sung}\`), ấn định thuế theo \`${tkb.can_cu_an_dinh_thue}\`, xử phạt theo **${tkb.thang_che_tai_tai_ngay?.van_ban || '?'}**.`);
    }
    const aeoInfo = khungKtstq.che_do_doanh_nghiep_uu_tien_aeo;
    if (aeoInfo?.la_doanh_nghiep_aeo && Array.isArray(aeoInfo.dac_quyen)) {
      lines.push(`- Chế độ ưu tiên AEO (hạn ${aeoInfo.thoi_han_cong_nhan_nam} năm): ${aeoInfo.dac_quyen[0] || ''}`);
    }
  }

  if (ketQua.length) {
    lines.push('', '### Tài liệu Wiki nghiệp vụ');
    for (const kq of ketQua) {
      lines.push(`- **${kq.tieu_de || kq.slug}** (${kq.muc || kq.duong_dan || ''})`);
      if (kq.canh_bao_hieu_luc) {
        lines.push('  ⚠️ Cảnh báo hiệu lực: Đoạn này nhắc văn bản đã hết hiệu lực mà chưa có ngữ cảnh thay thế/lịch sử — cần kiểm tra văn bản thay thế.');
      }
      if (kq.noi_dung) {
        const limSnip = cheDo === 'gon' ? 220 : 320;
        const snippet = String(kq.noi_dung).replace(/\s+/g, ' ').slice(0, limSnip);
        lines.push(`  ${snippet}${kq.noi_dung.length > limSnip ? '…' : ''}`);
      }
      if (Array.isArray(kq.van_ban_lien_quan) && kq.van_ban_lien_quan.length) {
        const vbStr = kq.van_ban_lien_quan
          .map((v) => `${v.so_hieu} [${v.tinh_trang || '?'}${v.hieu_luc_da_doi_chieu === false ? ', chưa đối chiếu A' : ''}]`)
          .join('; ');
        lines.push(`  Văn bản liên quan: ${vbStr}`);
      }
    }
  }

  if (dieuKhoanA.length) {
    lines.push('', '### Điều khoản nguyên văn nguồn A (`NGUYEN_VAN_NGUON_A`)');
    for (const dk of dieuKhoanA) {
      const ttBadge = dk.trang_thai_dieu && dk.trang_thai_dieu !== 'NGUYEN_BAN' ? ` [${dk.trang_thai_dieu}]` : '';
      const ndTxt = cheDo === 'gon' ? catChuoiGon(dk.noi_dung || '', 300) : (dk.noi_dung || '');
      lines.push(`- **[${dk.so_hieu}]** Điều ${dk.dieu ?? '?'}${dk.khoan ? ` Khoản ${dk.khoan}` : ''}${ttBadge}: ${ndTxt}`);
      if (dk.canh_bao_sua_doi) lines.push(`  ⚠️ ${dk.canh_bao_sua_doi}`);
    }
  }

  if (dieuKhoanNhap.length) {
    lines.push('', '### Tóm tắt nháp định vị điều khoản (`TOM_TAT_NHAP`, da_soat: false — chỉ tham khảo định vị, không trích nguyên văn)');
    for (const dk of dieuKhoanNhap) {
      lines.push(`- **[${dk.so_hieu || dk.slug || '?'}]** ${dk.dieu || ''} ${dk.ten || ''}: ${cheDo === 'gon' ? catChuoiGon(dk.tom_tat || '', 200) : (dk.tom_tat || '')}`);
    }
  }

  const sapCoHieuLuc = Array.isArray(res?.sap_co_hieu_luc) ? res.sap_co_hieu_luc : [];
  if (sapCoHieuLuc.length) {
    lines.push('', '### Tuyến 2 — Văn bản sắp có hiệu lực (`CHUA_CO_HIEU_LUC` — chỉ tham khảo chuẩn bị)');
    for (const sc of sapCoHieuLuc) {
      const nhan = sc.so_hieu || sc.tieu_de || sc.slug || '?';
      lines.push(
        `- **[${nhan}]**${sc.hieu_luc_tu ? ` (hiệu lực từ ${sc.hieu_luc_tu})` : ''}: ${sc.canh_bao || sc.noi_dung?.slice(0, 200) || ''}`,
      );
    }
  }

  const n1Td = res?.goi_bang_chung_quyet_dinh?.ngan_1_ket_luan_hanh_dong;
  const chuTheAp = n1Td?.chu_the_ap_dung;
  const tacDongDn = n1Td?.tac_dong_doanh_nghiep;
  if (tacDongDn && ((tacDongDn.tru_tui_tien?.length || 0) > 0 || (tacDongDn.tru_danh_du_sinh_mang?.length || 0) > 0)) {
    lines.push('', `### Tác động Tuân thủ (Áp dụng cho: ${chuTheAp?.chu_the || 'DOANH_NGHIEP'}) — Túi tiền & Danh dự`);
    for (const item of (tacDongDn.tru_tui_tien || []).slice(0, cheDo === 'gon' ? 3 : 20)) {
      const phatTxt = item.phat_vnd
        ? `phạt ${item.phat_vnd[0].toLocaleString('vi-VN')}–${item.phat_vnd[1].toLocaleString('vi-VN')}đ (x${item.he_so})`
        : (item.phat_phan_tram?.length ? `phạt ${item.phat_phan_tram.join('/')}%` : '');
      lines.push(`- [Túi tiền] ${item.so_hieu || '?'} Đ${item.dieu ?? '?'}: ${item.nhan?.join('; ') || ''}${phatTxt ? ` — ${phatTxt}` : ''} (${item.unit_eid || ''})`);
    }
    for (const item of (tacDongDn.tru_danh_du_sinh_mang || []).slice(0, cheDo === 'gon' ? 2 : 20)) {
      lines.push(`- [Danh dự · mức ${item.muc_nghiem_trong || 2}] ${item.so_hieu || '?'} Đ${item.dieu ?? '?'}: ${item.nhan?.join('; ') || ''} (${item.unit_eid || ''})`);
    }
  }

  const ngan3 = Array.isArray(res?.goi_bang_chung_quyet_dinh?.ngan_3_ngoai_le_va_cua_khac_phuc)
    ? res.goi_bang_chung_quyet_dinh.ngan_3_ngoai_le_va_cua_khac_phuc
    : [];
  if (ngan3.length) {
    lines.push('', '### Ngoại lệ, ngưỡng miễn & cửa khắc phục (`Ngăn 3`)');
    for (const m of ngan3.slice(0, cheDo === 'gon' ? 3 : 20)) {
      lines.push(`- [${m.quan_he || m.loai_menh_de}] ${m.unit_eid || m.norm_id}: ${cheDo === 'gon' ? catChuoiGon(m.trich_yeu || '', 160) : (m.trich_yeu || '')}`);
    }
  }

  const phaHe = Array.isArray(res?.goi_bang_chung_quyet_dinh?.ngan_4_pha_he_va_canh_bao?.pha_he_thay_the)
    ? res.goi_bang_chung_quyet_dinh.ngan_4_pha_he_va_canh_bao.pha_he_thay_the
    : [];
  if (phaHe.length) {
    lines.push('', '### Phả hệ thay thế lịch sử (`Ngăn 4`)');
    for (const ph of phaHe.slice(0, cheDo === 'gon' ? 3 : 20)) {
      lines.push(
        `- ${ph.so_hieu} [${ph.tinh_trang || 'HET_HIEU_LUC'}${ph.het_hieu_luc_tu ? `, hết từ ${ph.het_hieu_luc_tu}` : ''}]${ph.bi_thay_the_boi?.length ? ` -> thay bằng: ${ph.bi_thay_the_boi.join(', ')}` : ''}`,
      );
    }
  }

  if (!ketQua.length && !dieuKhoanA.length && !dieuKhoanNhap.length && !sapCoHieuLuc.length) {
    lines.push('', 'Không tìm thấy nội dung phù hợp trong kho wiki và điều khoản nguồn A.');
  }
  let md = lines.join('\n');
  if (cheDo === 'gon' && md.length > 4500) {
    md = `${md.slice(0, 4490).trimEnd()}\n…`;
  }
  return md;
}

function dinhDangTraCas(res) {
  const ds = Array.isArray(res?.ket_qua) ? res.ket_qua : [];
  const tongTruoc = res?.tong_truoc_gioi_han;
  const header =
    typeof tongTruoc === 'number' && tongTruoc > ds.length
      ? `## Kết quả tra cứu hóa chất CAS (${ds.length}/${tongTruoc} mục)`
      : `## Kết quả tra cứu hóa chất CAS (${ds.length} mục)`;
  const lines = [header];
  if (!ds.length) {
    lines.push(res?.luu_y || 'Không tìm thấy hóa chất phù hợp trong danh mục CAS.');
    return lines.join('\n');
  }
  for (const item of ds) {
    lines.push(
      `- **${item.ten_chat || '?'}** | CAS: \`${item.cas || 'không có CAS'}\` | Công thức: ${item.cong_thuc || '—'} | Phụ lục ${item.phu_luc || '?'} (${item.phan_loai || ''})`,
    );
    lines.push(
      `  Văn bản: ${item.so_hieu || '?'} (${item.tinh_trang || '?'})${item.nguong_kg ? ` | Ngưỡng: ${item.nguong_kg} kg` : ''}`,
    );
  }
  if (res?.luu_y) lines.push(`- Lưu ý: ${res.luu_y}`);
  return lines.join('\n');
}

function dinhDangChinhSachHs(res) {
  if (res?.loi) {
    return `Lỗi tra cứu chính sách theo mã HS: ${res.loi}\n- Ranh giới: ${res.ranh_gioi || CHI_DAN_RANH_GIOI_HS}`;
  }
  const ds = Array.isArray(res?.ket_qua) ? res.ket_qua : [];
  const tongTruoc = res?.tong_truoc_gioi_han;
  const demStr = typeof tongTruoc === 'number' && tongTruoc > ds.length ? `${ds.length}/${tongTruoc}` : `${ds.length}`;
  const lines = [`## Văn bản chính sách / KTCN theo mã HS đã biết \`${res?.ma_hs || ''}\` (${demStr} mục)`];
  if (res?.nut_bieu) {
    lines.push(`- Nút biểu: \`${res.nut_bieu}\``);
  }
  if (res?.nhom_theo_trang_thai) {
    const g = res.nhom_theo_trang_thai;
    const nDang = Array.isArray(g.dang_ap_dung) ? g.dang_ap_dung.length : 0;
    const nCat = Array.isArray(g.cat_giam) ? g.cat_giam.length : 0;
    const nHet = Array.isArray(g.het_hieu_luc_hoac_sap_co_hieu_luc) ? g.het_hieu_luc_hoac_sap_co_hieu_luc.length : 0;
    lines.push(`- Nhóm trạng thái (thuần dữ liệu): Đang áp dụng: ${nDang} | Cắt giảm: ${nCat} | Hết hiệu lực / Sắp có hiệu lực: ${nHet}`);
  }
  if (res?.tai_ngay) {
    lines.push(`- Ngày đối chiếu hiệu lực: **${res.tai_ngay}**`);
  }
  if (res?.nuoc_xuat_xu) {
    lines.push(`- Nước xuất xứ đối chiếu: **${res.nuoc_xuat_xu.ten_nuoc}** (\`${res.nuoc_xuat_xu.ma_iso2}\`)`);
  }
  if (res?.can_kiem_cas) {
    lines.push(`- 🧪 Cần kiểm tra mã CAS (\`plhq_tra_cas\`): ${res.ly_do_kiem_cas || 'Hàng hóa thuộc chương hóa chất / văn bản kiểm soát CAS.'}`);
  }
  if (res?.canh_bao_ma?.length) {
    lines.push(`- ⚠️ Cảnh báo mã ngoài biểu thuế đối chiếu: ${res.canh_bao_ma.join(', ')} — cần đối chiếu lại văn bản gốc, không tự kết luận diện áp.`);
  }
  if (res?.mien_tru_theo_cong_dung?.co_dau_hieu_mien && res.mien_tru_theo_cong_dung.thong_diep_noi_bat) {
    lines.push(`- ${res.mien_tru_theo_cong_dung.thong_diep_noi_bat}`);
    for (const cc of res.mien_tru_theo_cong_dung.can_cu_phap_ly || []) {
      lines.push(`  - ${cc}`);
    }
  }
  if (Array.isArray(res?.canh_bao)) {
    const daInCongDung = res?.mien_tru_theo_cong_dung?.co_dau_hieu_mien ? res.mien_tru_theo_cong_dung.thong_diep_noi_bat : null;
    for (const cb of res.canh_bao) {
      if (daInCongDung && cb === daInCongDung) continue;
      lines.push(`- ⚠️ ${cb}`);
    }
  }
  if (!ds.length) {
    lines.push('Không có văn bản chính sách/KTCN khớp tiền tố mã HS này trong danh mục.');
  } else {
    for (const item of ds) {
      lines.push(
        `- **[${item.so_hieu || '?'}]** (${item.tinh_trang || '?'}) | Mã áp: \`${item.ma_nhom || item.khoa_hs || '?'}\` | Tác động: ${item.loai_tac_dong || '?'}${item.muc_rui_ro ? ` | Rủi ro: ${item.muc_rui_ro}` : ''}`,
      );
      if (item.dieu_kien) lines.push(`  Điều kiện: ${item.dieu_kien}`);
      if (Array.isArray(item.dieu_khoan_ids) && item.dieu_khoan_ids.length > 0) {
        lines.push(`  Điều khoản gắn kết: ${item.dieu_khoan_ids.map((id) => `\`${id}\``).join(', ')}`);
      }
    }
  }
  if (Array.isArray(res?.phong_ve_thuong_mai) && res.phong_ve_thuong_mai.length > 0) {
    lines.push('', `### ⚠️ Cảnh báo Phòng vệ thương mại (\`pvtm@1\` — ${res.phong_ve_thuong_mai.length} vụ việc)`);
    for (const pv of res.phong_ve_thuong_mai) {
      const xx = Array.isArray(pv.xuat_xu_bi_ap) && pv.xuat_xu_bi_ap.length
        ? pv.xuat_xu_bi_ap.join(', ')
        : 'Toàn cầu (trừ nước/vùng lãnh thổ đang phát triển được loại trừ)';
      const dai = pv.dai_thue_suat_phan_tram;
      const mucThue = dai && typeof dai.toi_thieu === 'number' && typeof dai.toi_da === 'number'
        ? (dai.toi_thieu === dai.toi_da ? `${dai.toi_thieu}%` : `${dai.toi_thieu}% – ${dai.toi_da}%`)
        : (dai?.ghi_chu || 'Xem quyết định gốc');
      const qdStr = (pv.chuoi_quyet_dinh || []).map((q) => q.so_hieu).filter(Boolean).join(', ');
      lines.push(
        `- **[${pv.ma_vu_viec}]** (\`${pv.id}\` | ${pv.loai_bien_phap} | **${pv.trang_thai}**) — ${pv.ten_mat_hang}`,
      );
      lines.push(
        `  Xuất xứ bị áp: **${xx}** | Dải thuế suất: **${mucThue}** | Miễn trừ cơ bản: ${pv.mien_tru_co_ban ? 'Có' : 'Không'} | Hiệu lực: ${pv.hieu_luc_tu || '?'} → ${pv.het_hieu_luc_tu || 'đang mở'}`,
      );
      if (qdStr) lines.push(`  Quyết định: ${qdStr}`);
    }
  }
  if (Array.isArray(res?.thu_tuc_chuyen_nganh) && res.thu_tuc_chuyen_nganh.length > 0) {
    lines.push('', `### Thủ tục quản lý chuyên ngành (\`thu-tuc@1\` — ${res.thu_tuc_chuyen_nganh.length} thủ tục)`);
    for (const tt of res.thu_tuc_chuyen_nganh) {
      const nswStr = tt.cong_nsw?.co_tren_nsw
        ? `Có trên NSW${tt.cong_nsw.ma_tthc ? ` (Mã TTHC: ${tt.cong_nsw.ma_tthc})` : ''}`
        : 'Nộp tại cổng DVC Bộ / trực tiếp';
      const sla = tt.thoi_han_giai_quyet;
      const slaStr = sla?.mo_ta || (sla?.so_ngay_lam_viec != null ? `${sla.so_ngay_lam_viec} (${sla.don_vi || ''})` : 'Xem văn bản gốc');
      const shKhop = Array.isArray(tt.so_hieu_khop) && tt.so_hieu_khop.length ? tt.so_hieu_khop.join(', ') : '';
      lines.push(
        `- **[${tt.ma_thu_tuc}]** (\`${tt.id}\` | Bộ: **${tt.bo_quan_ly}** | Nghĩa vụ: ${tt.loai_nghia_vu} | Thời điểm: ${tt.thoi_diem_kiem_tra}) — ${tt.ten_thu_tuc}`,
      );
      lines.push(
        `  Cơ quan: ${tt.co_quan_thuc_hien} | Cổng NSW: ${nswStr} | SLA: ${slaStr}${shKhop ? ` | Khớp VB: ${shKhop}` : ''}`,
      );
    }
  }
  if (res?.xuat_xu_fta) {
    const fta = res.xuat_xu_fta;
    const hiepDinh = Array.isArray(fta.hiep_dinh) ? fta.hiep_dinh : [];
    lines.push('', `### Xuất xứ ưu đãi & Quy tắc mặt hàng (\`${fta.chuan_fta || 'fta-psr@2'}\` — ${hiepDinh.length} hiệp định khớp ${fta.nuoc_xuat_xu})`);
    if (!hiepDinh.length) {
      lines.push('Không có FTA hiệu lực giữa Việt Nam và nước xuất xứ này.');
    } else {
      for (const hd of hiepDinh) {
        const mauCo = Array.isArray(hd.mau_co) && hd.mau_co.length ? hd.mau_co.join(', ') : '—';
        const vbStr = (hd.van_ban || []).map((v) => `${v.so_hieu} [${v.tinh_trang_tai_ngay || v.tinh_trang || '?'}]`).join(', ');
        lines.push(`- **${hd.ma_fta}** — ${hd.ten_hiep_dinh} | C/O: **${mauCo}**${vbStr ? ` | VB: ${vbStr}` : ''}`);
        if (Array.isArray(hd.psr_ap_dung) && hd.psr_ap_dung.length > 0) {
          for (const p of hd.psr_ap_dung) {
            lines.push(`  PSR (\`${p.ma_hs}\`, cấp ${p.cap_khop}): **${p.cong_thuc}** [${p.tieu_chi}] (${p.so_hieu_nguon || '?'})`);
          }
        }
      }
    }
  }
  if (res?.luu_y_nen_nhap_khau) {
    const ln = res.luu_y_nen_nhap_khau;
    lines.push('', '### Lưu ý nền nhập khẩu');
    if (ln.ghi_nhan_hang_hoa?.tom_tat) {
      lines.push(`- **Ghi nhãn & nhãn phụ** (${(ln.ghi_nhan_hang_hoa.van_ban || []).join(', ')}): ${ln.ghi_nhan_hang_hoa.tom_tat}`);
    }
    if (ln.phan_biet_pham_vi_nhom_hs) {
      lines.push(`- **Phân biệt phạm vi mặt hàng:** ${ln.phan_biet_pham_vi_nhom_hs}`);
    }
    if (Array.isArray(ln.canh_bao_nen_sap_het_hieu_luc) && ln.canh_bao_nen_sap_het_hieu_luc.length > 0) {
      lines.push(`- **Văn bản nền sắp hết hiệu lực <= 30 ngày (${ln.canh_bao_nen_sap_het_hieu_luc.length} văn bản):**`);
      for (const vb of ln.canh_bao_nen_sap_het_hieu_luc) {
        const thay = Array.isArray(vb.bi_thay_the_boi) && vb.bi_thay_the_boi.length ? ` -> ${vb.bi_thay_the_boi.join(', ')}` : '';
        lines.push(`  + **${vb.het_hieu_luc_tu}** (còn ${vb.so_ngay_con_lai} ngày): **${vb.so_hieu}**${thay}`);
      }
    }
  }
  if (res?.canh_bao_chuyen_tiep_hs_2028 && (res.canh_bao_chuyen_tiep_hs_2028.da_den_moc_2028 || (res.canh_bao_chuyen_tiep_hs_2028.anh_xa_2028_khop?.length || 0) > 0)) {
    lines.push(`- 🔄 Chuyển tiếp HS 2028 (\`${res.canh_bao_chuyen_tiep_hs_2028.chuan_anh_xa}\`): ${res.canh_bao_chuyen_tiep_hs_2028.thong_diep}`);
  }
  if (Array.isArray(res?.dieu_khoan_lien_quan) && res.dieu_khoan_lien_quan.length > 0) {
    lines.push('### Điều khoản liên quan (NGUYEN_VAN_NGUON_A)');
    for (const dk of res.dieu_khoan_lien_quan) {
      const vanShort = dk.van ? String(dk.van).slice(0, 12) : '—';
      lines.push(`- \`${dk.id}\` (${dk.so_hieu || '?'} Điều ${dk.dieu}) | Trạng thái: ${dk.trang_thai_dieu || '?'} | van: \`${vanShort}\``);
    }
  }
  if (res?.ranh_gioi) lines.push(`- Lưu ý ranh giới: ${res.ranh_gioi}`);
  return lines.join('\n');
}

function dinhDangSapHetHieuLuc(res) {
  if (res?.loi) return `Lỗi tra cứu văn bản sắp hết hiệu lực: ${res.loi}`;
  const ds = Array.isArray(res?.ket_qua) ? res.ket_qua : (Array.isArray(res?.van_ban) ? res.van_ban : []);
  const ngay = res?.trong_so_ngay ?? 60;
  const moc = res?.hom_nay || '';
  const lines = [`## Văn bản sắp hết hiệu lực trong <= ${ngay} ngày${moc ? ` (tính từ ${moc})` : ''}: ${ds.length} văn bản`];
  if (!ds.length) {
    lines.push('Không có văn bản nào sắp hết hiệu lực trong khoảng thời gian này.');
    return lines.join('\n');
  }
  for (const vb of ds) {
    const thay = Array.isArray(vb.bi_thay_the_boi) && vb.bi_thay_the_boi.length
      ? ` | Thay thế bởi: ${vb.bi_thay_the_boi.join(', ')}`
      : '';
    const conNgay = vb.so_ngay_con_lai ?? vb.con_lai_ngay ?? '?';
    lines.push(`- **${vb.het_hieu_luc_tu || '?'}** (còn ${conNgay} ngày): **${vb.so_hieu}** — ${vb.ten || ''} [${vb.tinh_trang || '?'}]${thay}`);
  }
  return lines.join('\n');
}

function taoThongTinLuocDo(store) {
  const regCount = store?.registry?.van_ban?.length ?? store?.vanBan?.length ?? store?.tong_van_ban ?? 0;
  const dkStats = store?.dieuKhoan?.thong_ke || {};
  const wikiStats = {
    so_trang: store?.wikiIndex?.trang?.length ?? store?.wikiIndex?.tong ?? 0,
    so_chunks: store?.wikiChunks?.chunks?.length ?? store?.wikiChunks?.tong ?? 0,
  };
  const casStats = store?.casIndex?.thong_ke || {};
  const hsStats = {
    tong_nhom_ma: store?.hsIndexTheoMa?.tong_nhom_ma ?? Object.keys(store?.hsIndexTheoMa?.ma || {}).length,
    tong_canh: store?.hsIndexTheoMa?.tong_canh ?? 0,
  };
  return {
    ten_he_thong: 'oz-wiki-plhq',
    luoc_do_phien_ban: store?.luoc_do_phien_ban || LUOC_DO_PHIEN_BAN,
    phien_ban: store?.phien_ban || null,
    nguon_du_lieu: store?.nguon_du_lieu || null,
    giay_phep: 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/',
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
    thong_ke: {
      so_van_ban: regCount,
      dieu_khoan_2_tang: {
        nguyen_van_nguon_a: {
          so_van_ban: dkStats.so_van_ban_nguon_a ?? store?.dieuKhoan?.nguyen_van_nguon_a?.length ?? 0,
          so_dieu_khoan: dkStats.so_dieu_khoan_nguon_a ?? 0,
          quy_tac: 'Đã đối chiếu nguyên văn PDF bậc A & SHA-256 — dùng làm căn cứ trích dẫn pháp lý.',
        },
        tom_tat_nhap: {
          so_van_ban: dkStats.so_van_ban_tom_tat_nhap ?? store?.dieuKhoan?.tom_tat_nhap?.length ?? 0,
          so_dieu_khoan: dkStats.so_dieu_khoan_tom_tat_nhap ?? 0,
          da_soat: false,
          quy_tac: 'Tóm tắt nháp trích tự động (da_soat: false) — CHỈ dùng định vị điều luật, KHÔNG trích làm nguyên văn.',
        },
      },
      sua_doi_cap_dieu: {
        so_tep: dkStats.so_tep_sua_doi_dieu ?? 0,
        so_tac_dong: dkStats.so_tac_dong_dieu ?? 0,
        so_dieu_co_lich_su: dkStats.so_dieu_co_lich_su_sua_doi ?? 0,
      },
      wiki: wikiStats,
      cas: {
        so_ma_cas_duy_nhat: casStats.so_ma_cas_duy_nhat ?? Object.keys(store?.casIndex?.theo_cas || {}).length,
        so_dong_khong_co_cas: casStats.so_dong_khong_co_cas ?? store?.casIndex?.khong_co_cas?.length ?? 0,
      },
      hs_theo_ma: hsStats,
    },
    tinh_nang_ozplugin: {
      ho_tro_tai_ngay: true,
      hai_tuyen_sap_co_hieu_luc: true,
      do_thi_sua_doi_cap_dieu: true,
      cong_ngoai_pham_vi: true,
      van_tay_sha256: true,
      chuan_lop_du_lieu: 'lop-kho@1',
      manifest: 'dist/manifest.json',
      nhom_chinh_sach_thuan_du_lieu: true,
      can_kiem_cas: true,
      thu_tuc_chuyen_nganh: 'thu-tuc@1',
      bien_gioi_van_chuyen: 'bien-gioi-van-chuyen@1',
      shtt_bien_gioi: 'shtt-bien-gioi@1',
      ktstq_aeo: 'ktstq-aeo@1',
      chuyen_tiep_hs_2028: 'hs-2028-migration@1',
      ho_so_tuan_thu: CHUAN_HO_SO_TUAN_THU,
      bang_thay_doi: 'bang-thay-doi@1',
      giao_thuc_he_sinh_thai: 'hs-code-api (ho-so-ma@1) <-> oz-wiki-plhq (1.10.0) <-> ozplugin',
      tai_nguyen_quy_trinh: 'plhq://huong-dan/quy-trinh-agent',
    },
    ranh_gioi_hs_code_api: CHI_DAN_RANH_GIOI_HS,
  };
}

/** Khởi tạo máy chủ MCP in-process (gồm hàm async xuLyYeuCau(msg) để gọi trực tiếp hoặc qua stdio). */
export function taoMayChuMcp({ store: initialStore, distDir, root } = {}) {
  let storePromise = initialStore ? Promise.resolve(initialStore) : null;
  let pvtmCache = undefined;
  let thuTucCache = undefined;
  let xuatXuFtaCache = undefined;
  let bienGioiCache = undefined;
  let shttCache = undefined;
  let ktstqAeoCache = undefined;
  let bangThayDoiCache = undefined;
  const layKho = () => {
    if (!storePromise) {
      const opts = {};
      if (distDir !== undefined) opts.distDir = distDir;
      if (root !== undefined) opts.root = root;
      storePromise = Promise.resolve(taoKhoTraCuu(opts));
    }
    return storePromise;
  };
  const layPvtm = (store) => {
    if (pvtmCache !== undefined) return pvtmCache;
    if (store?.pvtm && typeof store.pvtm === 'object') {
      pvtmCache = store.pvtm;
      return pvtmCache;
    }
    const dDir = store?.dist_dir || distDir || null;
    if (dDir && existsSync(join(dDir, 'pvtm.json'))) {
      try {
        pvtmCache = JSON.parse(readFileSync(join(dDir, 'pvtm.json'), 'utf8'));
        return pvtmCache;
      } catch { /* fallback sang in-memory nếu có */ }
    }
    const rDir = store?.root || root || null;
    if (rDir && existsSync(join(rDir, 'registry', 'phong-ve-thuong-mai.yaml'))) {
      try {
        pvtmCache = dungPhongVeThuongMai(napSo(rDir), rDir);
        return pvtmCache;
      } catch { /* bỏ qua nếu kho giả lập thiếu phụ thuộc */ }
    }
    pvtmCache = { vu_viec: [] };
    return pvtmCache;
  };
  const layThuTuc = (store) => {
    if (thuTucCache !== undefined) return thuTucCache;
    if (store?.thuTuc && typeof store.thuTuc === 'object') {
      thuTucCache = store.thuTuc;
      return thuTucCache;
    }
    const dDir = store?.dist_dir || distDir || null;
    if (dDir && existsSync(join(dDir, 'thu-tuc.json'))) {
      try {
        thuTucCache = JSON.parse(readFileSync(join(dDir, 'thu-tuc.json'), 'utf8'));
        return thuTucCache;
      } catch { /* fallback sang in-memory nếu có */ }
    }
    const rDir = store?.root || root || null;
    if (rDir && existsSync(join(rDir, 'registry', 'thu-tuc-chuyen-nganh.yaml'))) {
      try {
        thuTucCache = dungThuTucChuyenNganh(napSo(rDir), rDir);
        return thuTucCache;
      } catch { /* bỏ qua nếu kho giả lập thiếu phụ thuộc */ }
    }
    thuTucCache = { thu_tuc: [] };
    return thuTucCache;
  };
  const layXuatXuFta = (store) => {
    if (xuatXuFtaCache !== undefined) return xuatXuFtaCache;
    if (store?.xuatXuFta && typeof store.xuatXuFta === 'object') {
      xuatXuFtaCache = store.xuatXuFta;
      return xuatXuFtaCache;
    }
    const dDir = store?.dist_dir || distDir || null;
    if (dDir && existsSync(join(dDir, 'xuat-xu-fta.json'))) {
      try {
        xuatXuFtaCache = JSON.parse(readFileSync(join(dDir, 'xuat-xu-fta.json'), 'utf8'));
        return xuatXuFtaCache;
      } catch { /* fallback sang in-memory nếu có */ }
    }
    const rDir = store?.root || root || null;
    if (rDir && existsSync(join(rDir, 'registry', 'xuat-xu-fta.yaml'))) {
      try {
        xuatXuFtaCache = dungXuatXuFta(napSo(rDir), rDir);
        return xuatXuFtaCache;
      } catch { /* bỏ qua nếu kho giả lập thiếu phụ thuộc */ }
    }
    xuatXuFtaCache = { hiep_dinh: [], psr_theo_ma: {} };
    return xuatXuFtaCache;
  };
  const layBangThayDoi = (store) => {
    if (bangThayDoiCache !== undefined) return bangThayDoiCache;
    if (store?.bangThayDoi && typeof store.bangThayDoi === 'object') {
      bangThayDoiCache = store.bangThayDoi;
      return bangThayDoiCache;
    }
    const dDir = store?.dist_dir || distDir || null;
    if (store?.nguon_du_lieu !== 'in_memory' && dDir && existsSync(join(dDir, 'bang-thay-doi.json'))) {
      try {
        bangThayDoiCache = JSON.parse(readFileSync(join(dDir, 'bang-thay-doi.json'), 'utf8'));
        return bangThayDoiCache;
      } catch { /* fallback dựng trực tiếp từ bản chụp hiện có */ }
    }
    const rDir = store?.root || root || null;
    if (store?.nguon_du_lieu !== 'in_memory' && rDir && existsSync(join(rDir, 'dist', 'bang-thay-doi.json'))) {
      try {
        bangThayDoiCache = JSON.parse(readFileSync(join(rDir, 'dist', 'bang-thay-doi.json'), 'utf8'));
        return bangThayDoiCache;
      } catch { /* fallback dựng từ in_memory */ }
    }
    const snapDir = store?.nguon_du_lieu === 'in_memory' ? null : (dDir || (rDir ? join(rDir, 'dist') : null));
    const curSnap = (snapDir ? docBanChupDist(snapDir) : null) || {
      registry: store?.registry || { van_ban: store?.vanBan || [] },
      dieuKhoan: store?.dieuKhoan || null,
      hsIndexTheoMa: store?.hsIndexTheoMa || null,
      thuTuc: layThuTuc(store),
      pvtm: layPvtm(store),
      xuatXuFta: layXuatXuFta(store),
    };
    bangThayDoiCache = dungBangThayDoi({ prevSnapshot: null, curSnapshot: curSnap });
    return bangThayDoiCache;
  };
  const layBienGioi = (store) => {
    if (bienGioiCache !== undefined) return bienGioiCache;
    if (store?.bienGioi && typeof store.bienGioi === 'object') {
      bienGioiCache = store.bienGioi;
      return bienGioiCache;
    }
    const dDir = store?.dist_dir || distDir || null;
    if (store?.nguon_du_lieu !== 'in_memory' && dDir && existsSync(join(dDir, 'bien-gioi-van-chuyen.json'))) {
      try {
        bienGioiCache = JSON.parse(readFileSync(join(dDir, 'bien-gioi-van-chuyen.json'), 'utf8'));
        return bienGioiCache;
      } catch { /* fallback sang in-memory */ }
    }
    const rDir = store?.root || root || null;
    if (rDir) {
      try {
        bienGioiCache = dungBienGioiVanChuyen(napSo(rDir), rDir);
        return bienGioiCache;
      } catch { /* bỏ qua nếu kho giả lập thiếu phụ thuộc */ }
    }
    bienGioiCache = { danh_muc_ma_hs_cua_khau: [], che_do_van_chuyen_hai_quan: [], cua_khau_nhap_bat_buoc: {}, thuong_mai_bien_gioi_va_cua_khau_phu: {} };
    return bienGioiCache;
  };
  const layShtt = (store) => {
    if (shttCache !== undefined) return shttCache;
    if (store?.shtt && typeof store.shtt === 'object') {
      shttCache = store.shtt;
      return shttCache;
    }
    const dDir = store?.dist_dir || distDir || null;
    if (store?.nguon_du_lieu !== 'in_memory' && dDir && existsSync(join(dDir, 'shtt-bien-gioi.json'))) {
      try {
        shttCache = JSON.parse(readFileSync(join(dDir, 'shtt-bien-gioi.json'), 'utf8'));
        return shttCache;
      } catch { /* fallback sang in-memory */ }
    }
    const rDir = store?.root || root || null;
    if (rDir) {
      try {
        shttCache = dungShttBienGioi(napSo(rDir), rDir);
        return shttCache;
      } catch { /* bỏ qua nếu kho giả lập thiếu phụ thuộc */ }
    }
    shttCache = { giam_sat_va_tam_dung_thong_quan_shtt: {}, ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu: {} };
    return shttCache;
  };
  const layKtstqAeo = (store) => {
    if (ktstqAeoCache !== undefined) return ktstqAeoCache;
    if (store?.ktstqAeo && typeof store.ktstqAeo === 'object') {
      ktstqAeoCache = store.ktstqAeo;
      return ktstqAeoCache;
    }
    const dDir = store?.dist_dir || distDir || null;
    if (store?.nguon_du_lieu !== 'in_memory' && dDir && existsSync(join(dDir, 'ktstq-aeo.json'))) {
      try {
        ktstqAeoCache = JSON.parse(readFileSync(join(dDir, 'ktstq-aeo.json'), 'utf8'));
        return ktstqAeoCache;
      } catch { /* fallback sang in-memory */ }
    }
    const rDir = store?.root || root || null;
    if (rDir && existsSync(join(rDir, 'registry', 'ktstq-aeo.yaml'))) {
      try {
        ktstqAeoCache = dungKtstqAeo(napSo(rDir), rDir);
        return ktstqAeoCache;
      } catch { /* bỏ qua nếu kho giả lập thiếu phụ thuộc */ }
    }
    ktstqAeoCache = { kiem_tra_sau_thong_quan_va_luu_ho_so: {}, doanh_nghiep_uu_tien_aeo: {} };
    return ktstqAeoCache;
  };

  async function goiCongCu(name, args) {
    const store = await layKho();
    const kiemTraTaiNgay = () => {
      if (args.tai_ngay === undefined || args.tai_ngay === null || args.tai_ngay === '') {
        return { hopLe: true, giaTri: null };
      }
      if (typeof args.tai_ngay !== 'string') {
        return { hopLe: false, loi: 'Tham số "tai_ngay" phải là chuỗi YYYY-MM-DD.' };
      }
      return chuanHoaTaiNgay(args.tai_ngay);
    };
    switch (name) {
      case 'plhq_tra_hieu_luc': {
        if (!laChuoiKhongRong(args.so_hieu)) {
          return taoLoiCongCu(name, 'Thiếu tham số bắt buộc "so_hieu" (chuỗi số hiệu văn bản).');
        }
        const tn = kiemTraTaiNgay();
        if (!tn.hopLe) return taoLoiCongCu(name, tn.loi);
        const res = traHieuLuc(store, args.so_hieu.trim(), {
          ...(tn.giaTri ? { tai_ngay: tn.giaTri } : {}),
        });
        return taoPhanHoiCongCu(dinhDangTraHieuLuc(res), res);
      }

      case 'plhq_tra_dieu_khoan': {
        if (args.so_hieu !== undefined && typeof args.so_hieu !== 'string') {
          return taoLoiCongCu(name, 'Tham số "so_hieu" phải là chuỗi.');
        }
        const tn = kiemTraTaiNgay();
        if (!tn.hopLe) return taoLoiCongCu(name, tn.loi);
        const lim = chuanSoNguyenDuong(args.limit, 'limit');
        if (!lim.hopLe) return taoLoiCongCu(name, lim.loi);
        if (args.chi_nguyen_van !== undefined && typeof args.chi_nguyen_van !== 'boolean') {
          return taoLoiCongCu(name, 'Tham số "chi_nguyen_van" phải là boolean.');
        }
        const opts = {
          ...(laChuoiKhongRong(args.so_hieu) ? { so_hieu: args.so_hieu.trim() } : {}),
          ...(args.dieu !== undefined && args.dieu !== null && String(args.dieu).trim() !== ''
            ? { dieu: args.dieu }
            : {}),
          ...(args.khoan !== undefined && args.khoan !== null && String(args.khoan).trim() !== ''
            ? { khoan: args.khoan }
            : {}),
          ...(laChuoiKhongRong(args.diem) ? { diem: args.diem.trim() } : {}),
          ...(laChuoiKhongRong(args.tu_khoa) ? { tu_khoa: args.tu_khoa.trim() } : {}),
          ...(args.chi_nguyen_van !== undefined ? { chi_nguyen_van: args.chi_nguyen_van } : {}),
          ...(tn.giaTri ? { tai_ngay: tn.giaTri } : {}),
          ...(lim.giaTri !== undefined ? { limit: lim.giaTri } : {}),
        };
        const res = traDieuKhoan(store, opts);
        return taoPhanHoiCongCu(dinhDangTraDieuKhoan(res), res);
      }

      case 'plhq_hoi_phap_luat': {
        if (!laChuoiKhongRong(args.cau_hoi)) {
          return taoLoiCongCu(name, 'Thiếu tham số bắt buộc "cau_hoi".');
        }
        const tn = kiemTraTaiNgay();
        if (!tn.hopLe) return taoLoiCongCu(name, tn.loi);
        const lim = chuanSoNguyenDuong(args.limit, 'limit');
        if (!lim.hopLe) return taoLoiCongCu(name, lim.loi);
        if (args.chu_the !== undefined && typeof args.chu_the !== 'string') {
          return taoLoiCongCu(name, 'Tham số "chu_the" phải là chuỗi.');
        }
        if (args.che_do !== undefined && args.che_do !== 'gon' && args.che_do !== 'day_du') {
          return taoLoiCongCu(name, 'Tham số "che_do" phải là "gon" hoặc "day_du".');
        }
        const cheDo = args.che_do || 'gon';
        const opts = {
          ...(laChuoiKhongRong(args.nhanh) ? { nhanh: args.nhanh.trim() } : {}),
          ...(laChuoiKhongRong(args.chu_the) ? { chu_the: args.chu_the.trim() } : {}),
          ...(tn.giaTri ? { tai_ngay: tn.giaTri } : {}),
          ...(lim.giaTri !== undefined ? { limit: lim.giaTri } : {}),
        };
        const res = hoiPhapLuat(store, args.cau_hoi.trim(), opts);
        if (cheDo === 'day_du') {
          return taoPhanHoiCongCu(
            dinhDangHoiPhapLuat(res, { cheDo: 'day_du' }),
            { ...res, che_do: 'day_du' },
            Boolean(res?.loi),
          );
        }
        const gonPayload = dongGoiHoiPhapLuatGon(res);
        let gonText = dinhDangHoiPhapLuat(gonPayload, { cheDo: 'gon' });
        let phanHoi = taoPhanHoiCongCu(gonText, gonPayload, Boolean(res?.loi));
        if (JSON.stringify(phanHoi).length >= 19000) {
          if (gonPayload.khung_ktstq_aeo?.checklist_chung_tu_luu_5_nam) {
            gonPayload.khung_ktstq_aeo = {
              ...gonPayload.khung_ktstq_aeo,
              checklist_chung_tu_luu_5_nam: gonPayload.khung_ktstq_aeo.checklist_chung_tu_luu_5_nam.map((c) => ({
                ma_nhom: c.ma_nhom,
                ten: c.ten,
              })),
              quy_trinh_tham_khao_bo_tro: undefined,
            };
          }
          if (gonPayload.goi_bang_chung_quyet_dinh) {
            gonPayload.goi_bang_chung_quyet_dinh = rutGonGoiBangChungQuyetDinh(gonPayload.goi_bang_chung_quyet_dinh, 2800);
          }
          gonPayload.dieu_khoan_nguon_a = (gonPayload.dieu_khoan_nguon_a || []).slice(0, 3).map((d) => ({
            ...d,
            noi_dung: catChuoiGon(d.noi_dung, 240),
          }));
          gonPayload.ket_qua = (gonPayload.ket_qua || []).slice(0, 3).map((k) => ({
            ...k,
            noi_dung: catChuoiGon(k.noi_dung, 200),
          }));
          if (gonText.length > 3500) gonText = `${gonText.slice(0, 3490).trimEnd()}\n…`;
          phanHoi = taoPhanHoiCongCu(gonText, gonPayload, Boolean(res?.loi));
        }
        return phanHoi;
      }

      case 'plhq_tra_cas': {
        if (!laChuoiKhongRong(args.query)) {
          return taoLoiCongCu(name, 'Thiếu tham số bắt buộc "query" (mã CAS, tên chất hoặc công thức).');
        }
        const lim = chuanSoNguyenDuong(args.limit, 'limit');
        if (!lim.hopLe) return taoLoiCongCu(name, lim.loi);
        const opts = {
          ...(laChuoiKhongRong(args.phu_luc) ? { phu_luc: args.phu_luc.trim() } : {}),
          ...(lim.giaTri !== undefined ? { limit: lim.giaTri } : {}),
        };
        const res = traHoaChatCas(store, args.query.trim(), opts);
        return taoPhanHoiCongCu(dinhDangTraCas(res), res);
      }

      case 'plhq_chinh_sach_theo_hs': {
        if (!laChuoiKhongRong(args.ma_hs)) {
          return taoLoiCongCu(name, 'Thiếu tham số bắt buộc "ma_hs" (mã HS 4, 6 hoặc 8 số đã biết).');
        }
        const tn = kiemTraTaiNgay();
        if (!tn.hopLe) return taoLoiCongCu(name, tn.loi);
        const nx = chuanHoaNuocXuatXu(args.nuoc_xuat_xu);
        if (!nx.hopLe) return taoLoiCongCu(name, nx.loi);
        const lim = chuanSoNguyenDuong(args.limit, 'limit');
        if (!lim.hopLe) return taoLoiCongCu(name, lim.loi);
        const opts = {
          ...(tn.giaTri ? { tai_ngay: tn.giaTri } : {}),
          ...(laChuoiKhongRong(args.cong_dung) ? { cong_dung: args.cong_dung.trim() } : {}),
          ...(lim.giaTri !== undefined ? { limit: lim.giaTri } : {}),
        };
        const res = traChinhSachTheoMaHs(store, args.ma_hs.trim(), opts);
        if (res && !res.loi) {
          let pvtmMatches = locPvtmTheoHsVaNgay(layPvtm(store), res.ma_hs, tn.giaTri);
          if (nx.giaTri) {
            pvtmMatches = pvtmMatches.filter(
              (v) => !Array.isArray(v.xuat_xu_bi_ap) || v.xuat_xu_bi_ap.length === 0 || v.xuat_xu_bi_ap.includes(nx.giaTri.ma_iso2),
            );
          }
          res.phong_ve_thuong_mai = pvtmMatches;
          const canDuyetDayDu = typeof res.tong_truoc_gioi_han === 'number' && res.tong_truoc_gioi_han > (res.ket_qua?.length || 0);
          const dangApDung = canDuyetDayDu
            ? (traChinhSachTheoMaHs(store, args.ma_hs.trim(), {
                ...(tn.giaTri ? { tai_ngay: tn.giaTri } : {}),
                limit: 1000,
              })?.nhom_theo_trang_thai?.dang_ap_dung || [])
            : (Array.isArray(res.nhom_theo_trang_thai?.dang_ap_dung)
                ? res.nhom_theo_trang_thai.dang_ap_dung
                : (Array.isArray(res.ket_qua)
                    ? res.ket_qua.filter(
                        (x) => x.loai_tac_dong !== 'CAT_GIAM_KIEM_TRA'
                          && (x.tinh_trang === 'CON_HIEU_LUC' || x.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN'),
                      )
                    : []));
          res.thu_tuc_chuyen_nganh = locThuTucTheoSoHieuVaNgay(layThuTuc(store), dangApDung, {
            taiNgay: tn.giaTri,
            maHs: res.ma_hs,
          });
          if (nx.giaTri) {
            res.nuoc_xuat_xu = { ma_iso2: nx.giaTri.ma_iso2, ten_nuoc: nx.giaTri.ten_nuoc };
            res.xuat_xu_fta = taoXuatXuFtaTheoNuoc(layXuatXuFta(store), nx.giaTri, res.ma_hs, tn.giaTri, store);
            res.luu_y_nen_nhap_khau = taoLuuYNenNhapKhau(store, res, tn.giaTri);
          }
        }
        return taoPhanHoiCongCu(dinhDangChinhSachHs(res), res, Boolean(res?.loi));
      }

      case 'plhq_sap_het_hieu_luc': {
        const ngay = chuanSoNguyenDuong(args.trong_so_ngay, 'trong_so_ngay', { choPhepKhong: true });
        if (!ngay.hopLe) return taoLoiCongCu(name, ngay.loi);
        if (args.hom_nay !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(args.hom_nay))) {
          return taoLoiCongCu(name, 'Tham số "hom_nay" phải có định dạng YYYY-MM-DD.');
        }
        const opts = {
          ...(ngay.giaTri !== undefined ? { trong_so_ngay: ngay.giaTri } : {}),
          ...(args.hom_nay ? { hom_nay: String(args.hom_nay) } : {}),
        };
        const res = lietKeSapHetHieuLuc(store, opts);
        return taoPhanHoiCongCu(dinhDangSapHetHieuLuc(res), res, Boolean(res?.loi));
      }

      case 'plhq_tra_thay_doi': {
        const lim = chuanSoNguyenDuong(args.limit, 'limit');
        if (!lim.hopLe) return taoLoiCongCu(name, lim.loi);
        const btd = layBangThayDoi(store);
        const res = locBangThayDoi(btd, {
          ...(args.ma_hs !== undefined ? { ma_hs: String(args.ma_hs) } : {}),
          ...(args.so_hieu !== undefined ? { so_hieu: String(args.so_hieu) } : {}),
          ...(args.loai_bien_dong !== undefined ? { loai_bien_dong: String(args.loai_bien_dong) } : {}),
          ...(lim.giaTri !== undefined ? { limit: lim.giaTri } : {}),
        });
        if (res?.loi) return taoLoiCongCu(name, res.loi);
        return taoPhanHoiCongCu(dinhDangMarkdownBangThayDoi(res), res, false);
      }

      case 'plhq_lap_ho_so_tuan_thu': {
        try {
          const res = lapHoSoTuanThu(args || {}, {
            store,
            distDir: store?.dist_dir || distDir,
            thuTuc: layThuTuc(store),
            pvtm: layPvtm(store),
            xuatXuFta: layXuatXuFta(store),
            bienGioi: layBienGioi(store),
            shtt: layShtt(store),
            ktstqAeo: args?.che_do_hau_kiem ? layKtstqAeo(store) : undefined,
            bangThayDoi: layBangThayDoi(store),
          });
          return taoPhanHoiCongCu(
            dinhDangHoSoTuanThuMarkdown(res),
            res,
            res?.trang_thai === 'LOI_THAM_SO',
          );
        } catch (err) {
          return taoLoiCongCu(name, err?.message || 'Lỗi bảo mật/ranh giới đầu vào.');
        }
      }

      default:
        return null;
    }
  }

  async function docTaiNguyen(uri) {
    const store = await layKho();
    if (uri === 'plhq://meta/luoc-do') {
      const meta = taoThongTinLuocDo(store);
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(meta, null, 2),
          },
        ],
      };
    }
    if (uri === 'plhq://bao-cao/sap-het-hieu-luc') {
      const ds = lietKeSapHetHieuLuc(store, { trong_so_ngay: 60 });
      const payload = {
        ...ds,
        ghi_nguon: ds?.ghi_nguon || GHI_NGUON_CC_BY,
        mien_tru: ds?.mien_tru || MIEN_TRU_PHAP_LY,
      };
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
    if (uri === 'plhq://bao-cao/bang-thay-doi') {
      const btd = layBangThayDoi(store);
      const payload = {
        ...btd,
        ghi_nguon: btd?.ghi_nguon_chuan || GHI_NGUON_CC_BY,
        mien_tru: btd?.mien_tru || MIEN_TRU_PHAP_LY,
      };
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
    if (uri === 'plhq://danh-muc/bien-gioi-shtt') {
      const payload = {
        bien_gioi_van_chuyen: layBienGioi(store),
        shtt_bien_gioi: layShtt(store),
        ghi_nguon: GHI_NGUON_CC_BY,
        mien_tru: MIEN_TRU_PHAP_LY,
      };
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
    if (uri === 'plhq://danh-muc/ktstq-aeo') {
      const payload = {
        ...layKtstqAeo(store),
        ghi_nguon: GHI_NGUON_CC_BY,
        mien_tru: MIEN_TRU_PHAP_LY,
      };
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
    if (uri === 'plhq://huong-dan/quy-trinh-agent') {
      const md = [
        '# Quy trình chuẩn cho AI Agent & ozplugin (`oz-wiki-plhq`)',
        '',
        '1. **Đối chiếu hiệu lực theo ngày tờ khai (`tai_ngay`):**',
        '   - Khi kiểm tra hồ sơ/tờ khai quá khứ hoặc tương lai, luôn truyền `tai_ngay` (`YYYY-MM-DD`, vd ngày đăng ký tờ khai) vào `plhq_hoi_phap_luat`, `plhq_tra_hieu_luc`, `plhq_tra_dieu_khoan` và `plhq_chinh_sach_theo_hs`.',
        '   - Nếu kết quả trả `do_chinh_xac_ngay: "THIEU_NGAY_HIEU_LUC"`, không tự suy đoán trạng thái ngày quá khứ mà báo rõ cần đối chiếu nguồn bậc A.',
        '',
        '2. **Quy trình 2 bước xác minh & trích dẫn nguồn A:**',
        '   - **Bước 1:** Gọi `plhq_hoi_phap_luat` để định vị văn bản hiện hành, wiki nghiệp vụ và danh sách điều khoản liên quan.',
        '   - **Bước 2:** Xác nhận hiệu lực bằng `plhq_tra_hieu_luc` và lấy nguyên văn bằng `plhq_tra_dieu_khoan` (`chi_nguyen_van: true`).',
        '   - Tuyệt đối chỉ trích dẫn `NGUYEN_VAN_NGUON_A` làm căn cứ pháp lý; `TOM_TAT_NHAP` (`da_soat: false`) chỉ dùng định vị điều luật.',
        '',
        '3. **Xử lý đồ thị sửa đổi cấp Điều (`trang_thai_dieu`):**',
        '   - Nếu điều khoản có `trang_thai_dieu` là `DA_SUA_DOI`, `DA_BAI_BO`, `DA_BO_SUNG` hoặc `TAM_NGUNG`, bắt buộc đọc `lich_su_tac_dong[]` và `canh_bao_sua_doi` để lần sang `dieu_khoan_sua_doi_lien_quan` (văn bản sửa đổi mới hơn) trước khi kết luận.',
        '',
        '4. **Quy tắc 2 tuyến (`ket_qua` vs `sap_co_hieu_luc`):**',
        '   - `ket_qua` chứa văn bản đang có hiệu lực theo mốc ngày; `sap_co_hieu_luc` chứa văn bản `CHUA_CO_HIEU_LUC` để tham khảo chuẩn bị trước thời điểm hiệu lực.',
        '',
        '5. **Cổng ngoài phạm vi (OOS) & dự phòng 3 tầng:**',
        '   - Khi `ngoai_pham_vi: true` hoặc `do_tin_cay_tra_loi: "KHONG_TIM_THAY"`, tuyệt đối không suy diễn điều luật ngoài kho; thực hiện đúng `goi_y_du_phong` (`tim_van_ban_lop_2` + mở thẻ `[BỔ SUNG SỔ]` nếu thiếu).',
        '',
        '6. **Ranh giới 0% trùng lặp với `hs-code-api`:**',
        '   - Phân loại/áp mã HS từ mô tả hàng hóa, 6 quy tắc GIR, chú giải HS WCO/AHTN, thuế suất và tiền lệ phân loại thuộc **`hs-code-api`** (`chuyen_huong.he_thong === "hs-code-api"`).',
        '',
        '7. **Giao thức liên thông 3 bước `hs-code-api` ↔ `oz-wiki-plhq` ↔ `ozplugin`:**',
        '   - **Bước 1 (`hs-code-api`):** Xác định mã HS 8 số, mô tả biểu thuế, thuế suất ưu đãi/FTA và hồ sơ mã chuẩn (`ho-so-ma@1`).',
        '   - **Bước 2 (`oz-wiki-plhq`):** Truyền `ma_hs` đã chốt và `tai_ngay` vào `plhq_chinh_sach_theo_hs(ma_hs, tai_ngay)` → đọc nhóm thuần dữ liệu `nhom_theo_trang_thai` (`dang_ap_dung`, `cat_giam`, `het_hieu_luc_hoac_sap_co_hieu_luc`), kiểm tra `canh_bao_ma` và `can_kiem_cas` → nếu `can_kiem_cas: true` thì gọi `plhq_tra_cas`; gọi `plhq_tra_dieu_khoan` (`chi_nguyen_van: true`) hoặc lần theo `dieu_khoan_lien_quan` để lấy nguyên văn `NGUYEN_VAN_NGUON_A`.',
        '   - **Bước 3 (LLM / `ozplugin`):** Tổng hợp câu trả lời thuần dữ liệu từ 2 nguồn (0% suy diễn điều luật ngoài kho), trích dẫn bắt buộc kèm `id` điều khoản/nút biểu, `nguon_bac_a` và vân tay `van` (SHA-256).',
        '',
        '8. **Theo dõi biến động pháp luật & bán kính ảnh hưởng (`bang-thay-doi@1`):**',
        '   - Đọc `plhq://bao-cao/bang-thay-doi` hoặc gọi `plhq_tra_thay_doi` (`ma_hs`, `so_hieu`, `loai_bien_dong`) để kiểm tra các văn bản/điều khoản vừa đổi và danh sách thủ tục/mã HS chịu tác động trong kỳ phát hành mới nhất (tuyệt đối 0% dữ liệu khách hàng PII).',
        '',
        '9. **Lập trọn bộ hồ sơ tuân thủ theo lô hàng (`ho-so-tuan-thu@1`):**',
        '   - Gọi `plhq_lap_ho_so_tuan_thu` với `ma_hs` đã chốt, `nuoc_xuat_xu`, `muc_dich_nhap`, `loai_hinh_to_khai`, `phuong_thuc_van_tai`, `ma_cas_hoac_thanh_phan` và `tai_ngay` để nhận 7 phần hồ sơ (KTCN + CAS + miễn giảm + FTA/PSR + PVTM + cửa khẩu QĐ 31/TT 33 + SHTT/nhãn phụ + chế tài/biến động). Đọc thêm `plhq://danh-muc/bien-gioi-shtt` khi cần toàn bảng cửa khẩu & SHTT biên giới.',
        '',
        '10. **Hậu kiểm KTSTQ 5 năm, AEO (`ktstq-aeo@1`) & Sẵn sàng HS 2028 (`hs-2028-migration@1`):**',
        '   - Bật `che_do_hau_kiem: true` (và `la_doanh_nghiep_aeo: true` nếu là Doanh nghiệp ưu tiên) trên `plhq_lap_ho_so_tuan_thu`, hoặc đọc `plhq://danh-muc/ktstq-aeo`, để nhận checklist 6 nhóm chứng từ lưu 5 năm, cửa sổ tự khai bổ sung 60 ngày miễn phạt (`169/2026/NĐ-CP` / `128/2020/NĐ-CP`) và danh sách văn bản đã đổi trạng thái sau ngày mở tờ khai.',
        '   - Kiểm tra `canh_bao_chuyen_tiep_hs_2028` trong `plhq_chinh_sach_theo_hs` khi đối chiếu danh mục áp dụng từ mốc 2028.',
        '',
        `> ${GHI_NGUON_CC_BY}`,
        `> ${MIEN_TRU_PHAP_LY}`,
      ].join('\n');
      return {
        contents: [
          {
            uri,
            mimeType: 'text/markdown',
            text: md,
          },
        ],
      };
    }
    return null;
  }

  const tenCongCuHopLe = new Set(TAO_DANH_SACH_CONG_CU().map((c) => c.name));

  async function xuLyMotYeuCau(msg) {
    if (!laObjectThuong(msg)) {
      return taoLoiJsonRpc(null, LOI_YEU_CAU, 'Yêu cầu JSON-RPC 2.0 phải là object.');
    }
    const coId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
    if (msg.jsonrpc !== '2.0' || !laChuoiKhongRong(msg.method)) {
      return taoLoiJsonRpc(coId ? msg.id : null, LOI_YEU_CAU, 'Thiếu jsonrpc="2.0" hoặc method hợp lệ.');
    }

    // Notification không có id: theo JSON-RPC 2.0 tuyệt đối không trả phản hồi.
    if (!coId) {
      return null;
    }

    const { id, method, params } = msg;

    try {
      switch (method) {
        case 'initialize': {
          if (params !== undefined && !laObjectThuong(params)) {
            return taoLoiJsonRpc(id, LOI_THAM_SO, 'Tham số initialize phải là object.');
          }
          const reqVer = params?.protocolVersion;
          const protocolVersion =
            typeof reqVer === 'string' && CAC_PHIEN_BAN_GIAO_THUC.includes(reqVer)
              ? reqVer
              : PHIEN_BAN_MAC_DINH;
          return taoKetQuaJsonRpc(id, {
            protocolVersion,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
            },
            serverInfo: {
              name: 'oz-wiki-plhq',
              version: LUOC_DO_PHIEN_BAN,
            },
            instructions: [
              'Cổng MCP tra cứu pháp luật hải quan Việt Nam (oz-wiki-plhq, chỉ đọc).',
              CHI_DAN_RANH_GIOI_HS,
              GHI_NGUON_CC_BY,
              MIEN_TRU_PHAP_LY,
            ].join('\n'),
          });
        }

        case 'notifications/initialized':
          return taoKetQuaJsonRpc(id, {});

        case 'ping':
          return taoKetQuaJsonRpc(id, {});

        case 'tools/list':
          if (params !== undefined && !laObjectThuong(params)) {
            return taoLoiJsonRpc(id, LOI_THAM_SO, 'Tham số tools/list phải là object.');
          }
          return taoKetQuaJsonRpc(id, { tools: TAO_DANH_SACH_CONG_CU() });

        case 'tools/call': {
          if (!laObjectThuong(params) || !laChuoiKhongRong(params.name)) {
            return taoLoiJsonRpc(id, LOI_THAM_SO, 'Thiếu params.name hợp lệ cho tools/call.');
          }
          const toolName = params.name.trim();
          if (!tenCongCuHopLe.has(toolName)) {
            return taoLoiJsonRpc(id, LOI_THAM_SO, `Công cụ không tồn tại: ${toolName}`);
          }
          if (params.arguments !== undefined && !laObjectThuong(params.arguments)) {
            return taoLoiJsonRpc(id, LOI_THAM_SO, 'params.arguments phải là object.');
          }
          const args = params.arguments || {};
          const res = await goiCongCu(toolName, args);
          return taoKetQuaJsonRpc(id, res);
        }

        case 'resources/list':
          if (params !== undefined && !laObjectThuong(params)) {
            return taoLoiJsonRpc(id, LOI_THAM_SO, 'Tham số resources/list phải là object.');
          }
          return taoKetQuaJsonRpc(id, { resources: TAO_DANH_SACH_TAI_NGUYEN() });

        case 'resources/read': {
          if (!laObjectThuong(params) || !laChuoiKhongRong(params.uri)) {
            return taoLoiJsonRpc(id, LOI_THAM_SO, 'Thiếu params.uri hợp lệ cho resources/read.');
          }
          const uri = params.uri.trim();
          const res = await docTaiNguyen(uri);
          if (!res) {
            return taoLoiJsonRpc(id, LOI_THAM_SO, `Tài nguyên không tồn tại: ${uri}`);
          }
          return taoKetQuaJsonRpc(id, res);
        }

        default:
          return taoLoiJsonRpc(id, LOI_PHUONG_THUC, `Phương thức không được hỗ trợ: ${method}`);
      }
    } catch (err) {
      return taoLoiJsonRpc(id, LOI_NOI_BO, err?.message ? String(err.message) : 'Lỗi nội bộ máy chủ MCP.');
    }
  }

  async function xuLyYeuCau(msg) {
    if (Array.isArray(msg)) {
      if (msg.length === 0) {
        return taoLoiJsonRpc(null, LOI_YEU_CAU, 'Mảng batch JSON-RPC rỗng không hợp lệ.');
      }
      const out = [];
      for (const item of msg) {
        const res = await xuLyMotYeuCau(item);
        if (res !== null) out.push(res);
      }
      return out.length > 0 ? out : null;
    }
    return xuLyMotYeuCau(msg);
  }

  return { xuLyYeuCau, layKho };
}

/** Đóng gói 1 phản hồi JSON-RPC 2.0 theo đúng framing ('newline' hoặc 'content-length'). */
export function dongGoiThongDiep(payload, framing = 'newline') {
  const json = JSON.stringify(payload);
  if (framing === 'content-length') {
    const body = Buffer.from(json, 'utf8');
    const header = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii');
    return Buffer.concat([header, body]);
  }
  return Buffer.from(`${json}\n`, 'utf8');
}

const MAX_HEADER_BYTES = 64 * 1024;

function timViTriKhongPhaiKhoangTrang(buf) {
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (b !== 0x20 && b !== 0x09 && b !== 0x0d && b !== 0x0a) return i;
  }
  return buf.length;
}

function timKetThucHeader(buf) {
  const idxCrlf = buf.indexOf('\r\n\r\n');
  const idxLf = buf.indexOf('\n\n');
  if (idxCrlf === -1 && idxLf === -1) return { end: -1, sepLen: 0 };
  if (idxCrlf === -1) return { end: idxLf, sepLen: 2 };
  if (idxLf === -1) return { end: idxCrlf, sepLen: 4 };
  return idxCrlf < idxLf ? { end: idxCrlf, sepLen: 4 } : { end: idxLf, sepLen: 2 };
}

/** Bộ phân tích stream hỗn hợp hỗ trợ cả Content-Length và Newline-delimited JSON. */
export function taoBoPhanTichKhung({ onPayload, onParseError }) {
  let buffer = Buffer.alloc(0);
  let framingGanNhat = 'newline';

  function xuLyChuoiJson(rawText, framing) {
    framingGanNhat = framing;
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      onParseError(err, framing);
      return;
    }
    onPayload(parsed, framing);
  }

  function rut(isEof) {
    while (buffer.length > 0) {
      const ws = timViTriKhongPhaiKhoangTrang(buffer);
      if (ws > 0) buffer = buffer.subarray(ws);
      if (buffer.length === 0) break;

      const firstByte = buffer[0];
      // 1. Newline-delimited JSON bắt đầu bằng '{' hoặc '['
      if (firstByte === 0x7b || firstByte === 0x5b) {
        const nl = buffer.indexOf(0x0a);
        if (nl === -1) {
          if (!isEof) break;
          const line = buffer.toString('utf8').trim();
          buffer = Buffer.alloc(0);
          if (line) xuLyChuoiJson(line, 'newline');
          break;
        }
        const line = buffer.subarray(0, nl).toString('utf8').trim();
        buffer = buffer.subarray(nl + 1);
        if (line) xuLyChuoiJson(line, 'newline');
        continue;
      }

      // 2. Header Content-Length / Content-Type
      const probeLen = Math.min(buffer.length, 64);
      const probeLower = buffer.subarray(0, probeLen).toString('ascii').toLowerCase();
      const nlIdx = buffer.indexOf(0x0a);
      const coTheLaHeader =
        /^content-(?:length|type)\s*:/.test(probeLower)
        || (nlIdx === -1 && ('content-length:'.startsWith(probeLower) || 'content-type:'.startsWith(probeLower)));

      if (coTheLaHeader) {
        const { end: headerEnd, sepLen } = timKetThucHeader(buffer);
        if (headerEnd === -1) {
          if (buffer.length > MAX_HEADER_BYTES) {
            buffer = Buffer.alloc(0);
            onParseError(new Error('Header Content-Length quá dài.'), 'content-length');
            break;
          }
          if (!isEof) break;
          buffer = Buffer.alloc(0);
          onParseError(new Error('Header Content-Length chưa hoàn chỉnh trước EOF.'), 'content-length');
          break;
        }

        const headerText = buffer.subarray(0, headerEnd).toString('ascii');
        let contentLength = null;
        for (const line of headerText.split(/\r?\n/)) {
          const m = line.match(/^content-length\s*:\s*(\d+)\s*$/i);
          if (m) {
            contentLength = Number(m[1]);
            break;
          }
        }
        if (contentLength === null || !Number.isFinite(contentLength) || contentLength < 0) {
          buffer = buffer.subarray(headerEnd + sepLen);
          onParseError(new Error('Thiếu hoặc sai giá trị header Content-Length.'), 'content-length');
          continue;
        }

        const totalNeeded = headerEnd + sepLen + contentLength;
        if (buffer.length < totalNeeded) {
          if (!isEof) break;
          buffer = Buffer.alloc(0);
          onParseError(new Error('Thiếu dữ liệu body theo Content-Length trước EOF.'), 'content-length');
          break;
        }

        const bodyText = buffer.subarray(headerEnd + sepLen, totalNeeded).toString('utf8');
        buffer = buffer.subarray(totalNeeded);
        xuLyChuoiJson(bodyText, 'content-length');
        continue;
      }

      // 3. Dòng văn bản lỗi không phải JSON cũng không phải header Content-Length
      if (nlIdx === -1) {
        if (!isEof) break;
        const raw = buffer.toString('utf8').trim();
        buffer = Buffer.alloc(0);
        if (raw) onParseError(new Error('Dữ liệu đầu vào không phải JSON hợp lệ.'), framingGanNhat);
        break;
      }
      const rawLine = buffer.subarray(0, nlIdx).toString('utf8').trim();
      buffer = buffer.subarray(nlIdx + 1);
      if (rawLine) onParseError(new Error('Dữ liệu đầu vào không phải JSON hợp lệ.'), framingGanNhat);
    }
  }

  return {
    push(chunk) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      buffer = buffer.length ? Buffer.concat([buffer, buf]) : buf;
      rut(false);
    },
    end() {
      rut(true);
    },
  };
}

/** Chạy vòng lặp stdio (mặc định process.stdin / process.stdout) cho đến khi stdin đóng gọn. */
export function chayStdio({
  store,
  distDir,
  root,
  input = process.stdin,
  output = process.stdout,
} = {}) {
  const server = taoMayChuMcp({ store, distDir, root });
  let chain = Promise.resolve();
  let pipeBroken = false;

  const ghiPhanHoi = (payload, framing) => {
    if (pipeBroken || output.destroyed || output.writableEnded) return;
    try {
      output.write(dongGoiThongDiep(payload, framing));
    } catch (err) {
      if (err?.code === 'EPIPE') pipeBroken = true;
    }
  };

  const onOutputError = (err) => {
    if (err?.code === 'EPIPE') pipeBroken = true;
  };
  output.on('error', onOutputError);

  const parser = taoBoPhanTichKhung({
    onPayload(msg, framing) {
      chain = chain.then(async () => {
        const res = await server.xuLyYeuCau(msg);
        if (res !== null) ghiPhanHoi(res, framing);
      });
    },
    onParseError(err, framing) {
      chain = chain.then(() => {
        ghiPhanHoi(
          taoLoiJsonRpc(null, LOI_PARSE, `JSON không hợp lệ: ${err?.message || 'Parse error'}`),
          framing,
        );
      });
    },
  });

  return new Promise((resolveDone) => {
    let ended = false;
    const ketThuc = () => {
      if (ended) return;
      ended = true;
      parser.end();
      chain.finally(() => {
        output.removeListener('error', onOutputError);
        resolveDone();
      });
    };

    input.on('data', (chunk) => parser.push(chunk));
    input.on('end', ketThuc);
    input.on('close', ketThuc);
  });
}

function phanTichThamSoCli(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      opts.help = true;
    } else if (a === '--dist' && argv[i + 1]) {
      opts.distDir = resolve(argv[++i]);
    } else if (a.startsWith('--dist=')) {
      opts.distDir = resolve(a.slice('--dist='.length));
    } else if (a === '--root' && argv[i + 1]) {
      opts.root = resolve(argv[++i]);
    } else if (a.startsWith('--root=')) {
      opts.root = resolve(a.slice('--root='.length));
    }
  }
  return opts;
}

function laChayTrucTiep() {
  if (!process.argv[1]) return false;
  try {
    if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) return true;
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (laChayTrucTiep()) {
  const opts = phanTichThamSoCli(process.argv.slice(2));
  if (opts.help) {
    process.stderr.write(
      'Cách dùng: node tools/mcp-server.mjs [--dist <thư mục dist>] [--root <thư mục kho>]\n'
        + 'Chạy MCP JSON-RPC 2.0 server qua stdin/stdout (hỗ trợ cả newline JSON và Content-Length).\n',
    );
    process.exit(0);
  }
  chayStdio(opts).catch((err) => {
    process.stderr.write(`[oz-wiki-plhq-mcp] Lỗi khởi chạy: ${err?.stack || err}\n`);
    process.exit(1);
  });
}

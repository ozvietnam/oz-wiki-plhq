// Đầu nối Rút-Cắm Lược Đồ Mệnh Đề Quy Phạm Thống Nhất (`do-thi-plhq@2` — Issue #49)
// @radar-review-after: 2027-02-06
// Hợp nhất OASIS Akoma Ntoso v1.0 (`unit_eid`), OASIS LegalRuleML Core v1.0 (`norm_unit_anchors`),
// Catala (`NGOAI_LE_CUA` / `KHAC_PHUC_CHO`), OpenSPG/KAG, Graphiti (`[valid_from, valid_to)`), HippoRAG 2 (`pham_vi_ap_dung`),
// và biên dịch mảng CSR (Int32Array / Float64Array / Uint8Array, 0 BigInt) thuần Node.js 22+ `node:sqlite`.
import { createRequire } from 'node:module';
import { chuanHoaTaiNgay } from '../hieu-luc-theo-ngay.mjs';
import { khoa } from '../registry.mjs';
import { CHU_THE_TUAN_THU_PLHQ } from '../thuc-the-plhq.mjs';
import { idDieuKhoan, tinhVanTay } from '../van-tay.mjs';

const requireNode = createRequire(import.meta.url);

export const NORM_GRAPH_SCHEMA = 'do-thi-plhq@2';
export const NORM_GRAPH_VERSION = '2.1';

export const ACTOR_MASK = Object.freeze({
  DN_XNK_THUONG_MAI: 0x01,
  DN_GIA_CONG_SXXK_DNCX: 0x02,
  DN_UU_TIEN_AEO: 0x04,
  DAI_LY_HAI_QUAN: 0x08,
  DN_KHO_BAI_CANG_VAN_TAI: 0x10,
  ALL_DOANH_NGHIEP: 0x1f,
  HO_KINH_DOANH: 0x20,
  CA_NHAN: 0x40,
  PHAP_NHAN_THUONG_MAI_HS: 0x80,
});

export const IMPACT_FLAGS = Object.freeze({
  TT_01_PHAT_TIEN_TO_CHUC: 1 << 0,
  TT_02_TRUY_THU_CHAM_NOP_AN_DINH: 1 << 1,
  TT_03_TANG_VAT_TICH_THU_TIEU_HUY_TAI_XUAT: 1 << 2,
  TT_04_BAC_CO_MAT_UU_DAI_FTA: 1 << 3,
  TT_05_AP_THUE_PVTM: 1 << 4,
  TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY: 1 << 5,
  DD_01_HA_BAC_TUAN_THU_LUONG_DO: 1 << 6,
  DD_02_DINH_CHI_THU_HOI_AEO_GIAY_PHEP: 1 << 7,
  DD_03_CONG_KHAI_VI_PHAM_NO_THUE: 1 << 8,
  DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH: 1 << 9,
  DD_05_KHOI_TO_HINH_SU_PHAP_NHAN: 1 << 10,
});

export const NHAN_TAC_DONG_DOANH_NGHIEP = Object.freeze({
  TT_01_PHAT_TIEN_TO_CHUC: 'Phạt tiền theo mức Tổ chức / Doanh nghiệp',
  TT_02_TRUY_THU_CHAM_NOP_AN_DINH: 'Truy thu thuế, tiền chậm nộp 0,03%/ngày hoặc ấn định thuế',
  TT_03_TANG_VAT_TICH_THU_TIEU_HUY_TAI_XUAT: 'Tịch thu, buộc tái xuất, tiêu hủy hoặc nộp lại trị giá tang vật',
  TT_04_BAC_CO_MAT_UU_DAI_FTA: 'Bác C/O, mất ưu đãi thuế FTA',
  TT_05_AP_THUE_PVTM: 'Áp thuế phòng vệ thương mại (CBPG / CTC / TV)',
  TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY: 'Tạm dừng giải phóng hàng / lưu kho bãi / buộc ký quỹ',
  DD_01_HA_BAC_TUAN_THU_LUONG_DO: 'Hạ bậc tuân thủ hải quan, tăng tỷ lệ kiểm hóa Luồng Đỏ',
  DD_02_DINH_CHI_THU_HOI_AEO_GIAY_PHEP: 'Tước giấy phép, đình chỉ hoạt động, thu hồi AEO / đại lý HQ',
  DD_03_CONG_KHAI_VI_PHAM_NO_THUE: 'Công khai thông tin vi phạm / nợ thuế trên phương tiện đại chúng',
  DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH: 'Cưỡng chế dừng thủ tục hải quan / hóa đơn / tạm hoãn xuất cảnh',
  DD_05_KHOI_TO_HINH_SU_PHAP_NHAN: 'Rủi ro truy cứu hình sự Pháp nhân thương mại (BLHS)',
});

const CHU_THE_TO_MASK = Object.freeze({
  DOANH_NGHIEP: ACTOR_MASK.ALL_DOANH_NGHIEP,
  DN_XNK_THUONG_MAI: ACTOR_MASK.DN_XNK_THUONG_MAI,
  DN_GIA_CONG_SXXK_DNCX: ACTOR_MASK.DN_GIA_CONG_SXXK_DNCX,
  DN_UU_TIEN_AEO: ACTOR_MASK.DN_UU_TIEN_AEO,
  DAI_LY_HAI_QUAN: ACTOR_MASK.DAI_LY_HAI_QUAN,
  DN_KHO_BAI_CANG_VAN_TAI: ACTOR_MASK.DN_KHO_BAI_CANG_VAN_TAI,
  HO_KINH_DOANH: ACTOR_MASK.HO_KINH_DOANH,
  CA_NHAN: ACTOR_MASK.CA_NHAN,
  PHAP_NHAN_THUONG_MAI_HS: ACTOR_MASK.PHAP_NHAN_THUONG_MAI_HS,
});

export const DANH_SACH_CHU_THE_HOP_LE = Object.freeze(Object.keys(CHU_THE_TO_MASK));

export function chuanHoaChuTheTuanThu(rawChuThe) {
  if (rawChuThe === undefined || rawChuThe === null || String(rawChuThe).trim() === '') {
    return { hopLe: true, giaTri: 'DOANH_NGHIEP' };
  }
  const val = String(rawChuThe).trim().toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(CHU_THE_TO_MASK, val)) {
    return {
      hopLe: false,
      loi: `Tham số "chu_the" không hợp lệ: "${rawChuThe}". Giá trị hỗ trợ: ${DANH_SACH_CHU_THE_HOP_LE.join(', ')}.`,
    };
  }
  return { hopLe: true, giaTri: val };
}

export function layNhanTacDongTheoChuThe(ma, chuThe = 'DOANH_NGHIEP') {
  if (ma === 'TT_01_PHAT_TIEN_TO_CHUC') {
    if (chuThe === 'CA_NHAN') return 'Phạt tiền áp dụng cho Cá nhân';
    if (chuThe === 'HO_KINH_DOANH') return 'Phạt tiền áp dụng cho Hộ kinh doanh';
  }
  if (ma === 'DD_05_KHOI_TO_HINH_SU_PHAP_NHAN' && chuThe === 'CA_NHAN') {
    return 'Rủi ro chuyển hồ sơ truy cứu trách nhiệm hình sự cá nhân (BLHS)';
  }
  return NHAN_TAC_DONG_DOANH_NGHIEP[ma] || ma;
}

export const PHAM_VI_AP_DUNG = Object.freeze({
  HAI_QUAN_XNK: 'HAI_QUAN_XNK',
  THUE_NOI_DIA_HOA_DON: 'THUE_NOI_DIA_HOA_DON',
  CHUNG_TOAN_QUOC: 'CHUNG_TOAN_QUOC',
});

export const LOAI_MENH_DE = Object.freeze({
  CHE_TAI: 'CHE_TAI',
  NGHIA_VU: 'NGHIA_VU',
  QUYEN_MIEN: 'QUYEN_MIEN',
  KHAC_PHUC: 'KHAC_PHUC',
  THU_TUC: 'THU_TUC',
  PVTM_THUE: 'PVTM_THUE',
  XUAT_XU_FTA: 'XUAT_XU_FTA',
});

export const LOAI_CANH_MENH_DE = Object.freeze({
  NGOAI_LE_CUA: 1,
  KHAC_PHUC_CHO: 2,
  THAY_THE_QUY_PHAM: 3,
  SUA_DOI_DIEU: 4,
  DAN_CHIEU: 5,
});

const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/;

function kiemNgayOrMax(val, fallback = '9999-12-31') {
  if (!val) return fallback;
  const parsed = chuanHoaTaiNgay(val);
  if (parsed?.hopLe && parsed.giaTri) return parsed.giaTri;
  const s = String(val).trim();
  return RE_NGAY.test(s) ? s : fallback;
}

/**
 * Phân định tất định phạm vi áp dụng văn bản (`HAI_QUAN_XNK` vs `THUE_NOI_DIA_HOA_DON`)
 * dùng làm bộ lọc tiền nhận diện kiểu HippoRAG 2, tuyệt đối không nhầm nghị định thuế nội địa & hóa đơn
 * (như 125/2020/NĐ-CP) vào câu hỏi thủ tục/xử phạt hải quan cửa khẩu.
 */
export function xacDinhPhamViApDungVanBan(doc) {
  if (!doc) return PHAM_VI_AP_DUNG.HAI_QUAN_XNK;
  const nhanhSet = new Set((doc.nhanh || []).map((x) => String(x || '').trim()));
  const coNhanhHaiQuan = [...nhanhSet].some((n) =>
    n.startsWith('hai-quan')
    || n.startsWith('quan-ly-ngoai-thuong')
    || n.startsWith('kiem-tra-chuyen-nganh')
    || n.startsWith('xuat-xu')
    || n.startsWith('phong-ve')
    || n.startsWith('tri-gia')
    || n.startsWith('luat-chung')
  );
  const ten = String(doc.ten || '').normalize('NFC').toLowerCase();
  const ghiChu = String(doc.ghi_chu || '').normalize('NFC').toLowerCase();
  const text = `${ten} ${ghiChu}`;
  const coTuHaiQuan = /(hải quan|xuất nhập khẩu|nhập khẩu|xuất khẩu|cửa khẩu|khu phi thuế quan|ngoại thương|chống bán phá giá|xuất xứ hàng hóa|quản lý thuế)/u.test(ten)
    || /(hải quan|xuất nhập khẩu|nhập khẩu|xuất khẩu|cửa khẩu|khu phi thuế quan|ngoại thương|chống bán phá giá|xuất xứ hàng hóa)/u.test(ghiChu);
  const laThueNoiDiaHoaDon = /(về thuế,\s*hóa đơn|về hóa đơn,\s*chứng từ|hóa đơn điện tử|thuế nội địa|thuế thu nhập cá nhân|thuế sử dụng đất|thuế tài nguyên|phí bảo vệ môi trường nội địa|lệ phí môn bài)/u.test(ten)
    || /(về thuế,\s*hóa đơn|về hóa đơn,\s*chứng từ|thuế nội địa)/u.test(ghiChu);

  if (laThueNoiDiaHoaDon && !coNhanhHaiQuan && !coTuHaiQuan && doc.loai !== 'LUAT') {
    return PHAM_VI_AP_DUNG.THUE_NOI_DIA_HOA_DON;
  }
  if (coTuHaiQuan || coNhanhHaiQuan || nhanhSet.has('xu-phat')) {
    return PHAM_VI_AP_DUNG.HAI_QUAN_XNK;
  }
  return PHAM_VI_AP_DUNG.CHUNG_TOAN_QUOC;
}

function rutDanhSachSoDieu(cum) {
  return [...String(cum || '').matchAll(/\b(\d+[a-z]?)\b/giu)].map((m) => Number(m[1])).filter(Number.isInteger);
}

function phanTichNgoaiLeDieuKhoan(chunkText, sharedDieuSet, sharedClauseSet) {
  const s = String(chunkText || '');
  const reDieu = /(?<![\p{L}\p{N}])điều\s+(\d+[a-z]?)(?![\p{L}\p{N}])/giu;
  const matches = [...s.matchAll(reDieu)];
  let prevEnd = 0;

  for (let i = 0; i < matches.length; i += 1) {
    const m = matches[i];
    const dieuNum = Number(m[1]);
    const gap = s.slice(prevEnd, m.index);
    const tailEnd = i + 1 < matches.length ? matches[i + 1].index : s.length;
    const afterMatch = s.slice(m.index + m[0].length, tailEnd);
    prevEnd = m.index + m[0].length;

    if (!Number.isInteger(dieuNum)) continue;
    if (/khoản/u.test(gap)) {
      const khoanNums = new Set();
      for (const mk of gap.matchAll(/khoản\s+([0-9,\s và]+)/gu)) {
        for (const kn of rutDanhSachSoDieu(mk[1])) {
          if (kn > 0 && kn < 200) khoanNums.add(kn);
        }
      }
      if (khoanNums.size > 0) {
        for (const k of khoanNums) sharedClauseSet.add(`${dieuNum}:${k}`);
      } else {
        sharedDieuSet.add(dieuNum);
      }
    } else if (!/điểm/u.test(gap)) {
      sharedDieuSet.add(dieuNum);
      // Bắt chuỗi liệt kê rút gọn không lặp chữ "Điều": "các Điều 11, 12 và 13"
      const mBare = afterMatch.match(/^((?:\s*(?:,|và)\s*\d+)+)/u);
      if (mBare && !/khoản|điểm/u.test(afterMatch.slice(0, mBare[0].length))) {
        for (const extraDieu of rutDanhSachSoDieu(mBare[1])) sharedDieuSet.add(extraDieu);
      }
    }
  }
}

/**
 * Rút tất định quy tắc nhân hệ số phạt theo chủ thể (`TO_CHUC` vs `CA_NHAN` vs `HO_KINH_DOANH`)
 * trực tiếp từ phần Quy định chung (`Điều 1..8`) của văn bản xử phạt, kèm chốt chống cụt 1.800 ký tự.
 */
export function quetQuyTacHeSoChuTheVanBan(slug, dieuKhoanList = []) {
  const chung = (dieuKhoanList || []).filter((x) => Number(x?.dieu) >= 1 && Number(x?.dieu) <= 8);
  let truncatedCandidate = null;

  for (const dk of chung) {
    const txt = String(dk.noi_dung || '').normalize('NFC');
    const lower = txt.toLowerCase();
    const isRuleArticle = /(mức phạt tiền|hình thức xử phạt|nguyên tắc xử phạt|đối tượng bị xử phạt)/u.test(lower);
    if (!isRuleArticle) continue;

    const unitEid = dk.id || idDieuKhoan(slug, dk.dieu, dk.khoan, dk.diem, dk.phan);
    const vanSha = dk.van || tinhVanTay(txt);

    const laGocToChuc = /(?:mức phạt tiền[^.;]{0,140}(?:là mức phạt tiền|áp dụng)\s*(?:đối với|cho)\s*(?:tổ|tô)\s*chức|(?:tổ|tô)\s*chức có cùng hành vi[^.;]{0,60}(?:gấp|bằng)|cá nhân[^.;]{0,90}(?:bằng\s*1\/2|giảm\s*đi\s*một\s*nửa))/u.test(lower)
      && !/là mức phạt tiền[^.;]{0,90}áp dụng đối với[^.;]{0,60}cá nhân thực hiện/u.test(lower);
    const laGocCaNhan = /(?:là mức phạt tiền[^.;]{0,90}(?:áp dụng đối với|của)[^.;]{0,70}cá nhân thực hiện|do\s*(?:tổ|tô)\s*chức\s*thực\s*hiện\s*thì\s*phạt\s*tiền\s*gấp\s*(?:02|2|hai)\s*lần)/u.test(lower);

    if (laGocToChuc || laGocCaNhan) {
      const indivOnlySet = new Set();
      const sharedSet = new Set();
      const sharedClauseSet = new Set();

      const mIndivOnly = lower.match(/mức phạt tiền đối với hành vi vi phạm quy định tại\s+(?:các\s+)?điều\s+([0-9,\s và]+)\s+nghị định này\s+là\s+mức phạt tiền đối với cá nhân/u);
      if (mIndivOnly) {
        for (const n of rutDanhSachSoDieu(mIndivOnly[1])) indivOnlySet.add(n);
      }

      // Quét toàn bộ cụm ngoại lệ (chấp nhận dấu `;` nối tiếp nhiều Điều và không cắt trần 90 ký tự)
      const reSharedBlock = /(?:áp dụng đối với cả cá nhân và tổ chức|trừ(?:\s+trường\s+hợp|\s+các\s+hành\s+vi\s+vi\s+phạm(?:\s+hành\s+chính)?)?\s+quy\s+định\s+tại)\s+([^\n.]*(?:\.\s*(?=\d|\s*mức)[^\n.]*)*)/gu;
      for (const ms of lower.matchAll(reSharedBlock)) {
        const segment = ms[1].split(/(?:nghị định này|đối với tổ chức|trường hợp hành vi)/u)[0] || ms[1];
        phanTichNgoaiLeDieuKhoan(segment, sharedSet, sharedClauseSet);
      }
      for (const ms2 of lower.matchAll(/(?:quy định tại|tại)\s+([^.\n]{1,160}?)\s+(?:nghị định này\s+)?(?:là\s+)?(?:mức phạt tiền\s+)?(?:được\s+)?áp dụng đối với\s+(?:tổ chức|cả cá nhân và tổ chức)/gu)) {
        if (/điều/u.test(ms2[1])) {
          phanTichNgoaiLeDieuKhoan(ms2[1], sharedSet, sharedClauseSet);
        }
      }
      if (/điều\s*10,\s*điều\s*15/u.test(lower)) {
        sharedSet.add(10);
        sharedSet.add(15);
      }

      const orgMult = laGocToChuc ? 1.0 : 2.0;
      const indivMult = laGocToChuc ? 0.5 : 1.0;
      return {
        doc_slug: slug,
        base_subject: laGocToChuc ? 'TO_CHUC' : 'CA_NHAN',
        org_multiplier: orgMult,
        ho_kd_multiplier: indivMult,
        indiv_multiplier: indivMult,
        exceptions: {
          indiv_only_dieu: [...indivOnlySet].sort((a, b) => a - b),
          shared_dieu: [...sharedSet].sort((a, b) => a - b),
          shared_clauses: [...sharedClauseSet].sort(),
        },
        anchor_unit_eid: unitEid,
        anchor_van_sha256: vanSha,
        status: 'VERIFIED_SOURCE',
      };
    }

    if (txt.length >= 1500 && /[:;]\s*$/u.test(txt)) {
      truncatedCandidate = {
        doc_slug: slug,
        base_subject: 'CHUA_XAC_DINH',
        org_multiplier: null,
        ho_kd_multiplier: null,
        indiv_multiplier: null,
        exceptions: { indiv_only_dieu: [], shared_dieu: [], shared_clauses: [] },
        anchor_unit_eid: unitEid,
        anchor_van_sha256: vanSha,
        status: 'UNVERIFIED_TRUNCATED_1800',
      };
    }
  }
  return truncatedCandidate;
}

const RE_THAM_QUYEN_XU_PHAT = /(?<!c[oó]\s+)(?:th[aẩ]m|tham|thim)\s*quy[eề]n(?:\s*(?:x[uửứ]|c[uủ]a\b|l[aậ]p\s+bi[eê]n|t[iị]ch\s+thu|[áa]p\s+d[uụ]ng|ph[aạ]t|c[aả]nh\s+c[aá]o|ch[uủ]\s+t[iị]ch|ch[áa]nh|c[uụ]c|chi\s+c[uụ]c|h[aả]i\s+quan|c[oô]ng\s+an|thanh\s+tra|t[oò]a\s+[áa]n|vi[eệ]n\s+ki[eể]m|b[oộ]\s+đ[oộ]i|c[aả]nh\s+s[aá]t|ki[eể]m\s+l[aâ]m|thu[eế]|qu[aả]n\s+l[yý]\s+th[iị]\s+tr[uươ]ờng|th[uủ]\s+tr[uươ]ởng|tr[uươ]ởng|v[eề]\s+x[uử]\s*ph[aạ]t)|(?=[.;,\s]*(?:\n|$)))|(?:c[oó]\s+)(?:th[aẩ]m|tham|thim)\s*quy[eề]n\s*(?:x[uửứ]\s*ph[aạ]t|l[aậ]p\s+bi[eê]n|t[iị]ch\s+thu)|c[oó]\s+quy[eềê]n\s*(?::|\bph[aạ]t\b)|m[uứ]c\s+ph[aạ]t\s+ti[eề]n\s+t[oố]i\s+đa|kh[oô]ng\s+l[aậ]p\s+bi[eê]n\s+b[aả]n/u;
const RE_DAI_PHAT_TU_DEN_TRUC_TIEP = /ph[aạ]t\s+ti[eề]n[^.;\n]{0,40}?t[uừ]\s+(\d{1,3}(?:\s*\.\s*\d{3})+)\s*đồng\s+đến\s+(\d{1,3}(?:\s*\.\s*\d{3})+)\s*đồng/giu;
const RE_LIET_KE_MUC_PHAT = /(?:cụ\s+thể\s+như\s+sau|mức\s+sau\s+đây|như\s+sau)\s*:/iu;
const RE_PAIR_VND_TU_DEN = /(?<![\p{L}\p{N}])t[uừ]\s+(\d{1,3}(?:\s*\.\s*\d{3})+)\s*đồng\s+đến\s+(\d{1,3}(?:\s*\.\s*\d{3})+)\s*đồng/giu;

function laKhoanThamQuyenXuPhat(lower, dieuLaThamQuyen = null, dieu = null) {
  if (dieuLaThamQuyen && dieu != null && dieuLaThamQuyen.has(String(dieu))) return true;
  return RE_THAM_QUYEN_XU_PHAT.test(lower);
}

function timDaiPhatTuDenTrongDoan(txt, { laThamQuyen = false } = {}) {
  const s = String(txt || '');
  const direct = [...s.matchAll(RE_DAI_PHAT_TU_DEN_TRUC_TIEP)];
  if (direct.length > 0) return direct;
  if (!laThamQuyen && /ph[aạ]t\s+ti[eề]n/iu.test(s) && RE_LIET_KE_MUC_PHAT.test(s)) {
    return [...s.matchAll(RE_PAIR_VND_TU_DEN)];
  }
  return [];
}

function rutKhungTienRawTuDoan(txt, { laThamQuyen = false } = {}) {
  const s = String(txt || '');
  const parseVnd = (tok) => Number(String(tok || '').replace(/[\s.]/g, ''));
  const ranges = timDaiPhatTuDenTrongDoan(s, { laThamQuyen });
  if (ranges.length > 0) {
    const mins = ranges.map((m) => parseVnd(m[1]));
    const maxs = ranges.map((m) => parseVnd(m[2]));
    return {
      min_raw: Math.min(...mins),
      max_raw: Math.max(...maxs),
    };
  }
  const vndMatches = [...s.matchAll(/(?<![\d.])(\d{1,3}(?:\s*\.\s*\d{3})+)\s*đồng/giu)].map((m) => parseVnd(m[1]));
  // Chỉ gán min_raw=0 cho "phạt tiền đến X đồng" khi trong cùng câu gắn với hành vi vi phạm, tuyệt đối không áp cho điều thẩm quyền hay câu rẽ Điều khác.
  if (!laThamQuyen) {
    const capped = [...s.matchAll(/ph[aạ]t\s+ti[eề]n[^.;\n]{0,30}(?:đến|tới|tối\s+đa)\s+(\d{1,3}(?:\s*\.\s*\d{3})+)\s*đồng([^.;\n]{0,80})/giu)]
      .filter((m) => /đ[oố]i\s+v[oớ]i\s+(?:m[oộ]t\s+trong\s+c[aá]c\s+|c[aá]c\s+)?h[aà]nh\s+vi/iu.test(`${m[2]}`))
      .map((m) => parseVnd(m[1]))
      .filter(Number.isFinite);
    if (capped.length > 0 && vndMatches.length === capped.length) {
      return { min_raw: 0, max_raw: Math.max(...capped) };
    }
  }
  if (vndMatches.length >= 2) {
    return { min_raw: Math.min(...vndMatches), max_raw: Math.max(...vndMatches) };
  }
  if (vndMatches.length === 1) {
    return { min_raw: vndMatches[0], max_raw: vndMatches[0] };
  }
  return { min_raw: null, max_raw: null };
}

/**
 * Tính dải phạt tiền theo chủ thể (`DOANH_NGHIEP`, `HO_KINH_DOANH`, `CA_NHAN`),
 * tự khóa nếu điều khoản chỉ áp cho cá nhân (như Điều 11 NĐ 169/2026) hoặc văn bản gốc đang cụt 1.800 ký tự.
 */
export function tinhMucPhatTheoChuThe(normRow, rule, chuThe = 'DOANH_NGHIEP') {
  const maskReq = CHU_THE_TO_MASK[chuThe] ?? ACTOR_MASK.ALL_DOANH_NGHIEP;
  const actorMask = Number(normRow?.actor_mask ?? ACTOR_MASK.ALL_DOANH_NGHIEP);
  if ((actorMask & maskReq) === 0) {
    return {
      apDung: false,
      chu_the: chuThe,
      lyDo: 'Ngoài phạm vi chủ thể của điều khoản (ví dụ chỉ áp dụng cho cá nhân xuất nhập cảnh)',
    };
  }
  let tt = {};
  try {
    tt = typeof normRow?.tui_tien_json === 'string'
      ? JSON.parse(normRow.tui_tien_json || '{}')
      : (normRow?.tui_tien || {});
  } catch {
    tt = {};
  }
  if (tt.shared_percent && (tt.ty_le_phan_tram?.length || 0) > 0) {
    return {
      apDung: true,
      chu_the: chuThe,
      kieu_phat: 'PHAN_TRAM_THUE',
      ty_le_phan_tram: tt.ty_le_phan_tram,
      he_so_ap_dung: 1.0,
      trang_thai: rule?.status || 'VERIFIED_SOURCE',
    };
  }
  if (!rule || rule.status !== 'VERIFIED_SOURCE') {
    return {
      apDung: true,
      chu_the: chuThe,
      he_so_ap_dung: null,
      trang_thai: rule?.status || 'UNVERIFIED_MULTIPLIER',
    };
  }
  const hdk = typeof normRow?.hanh_vi_dieu_kien_json === 'string'
    ? JSON.parse(normRow.hanh_vi_dieu_kien_json || '{}')
    : (normRow?.hanh_vi_dieu_kien || {});
  const dieuNum = Number(hdk.dieu);
  const clauseKey = hdk.khoan != null ? `${dieuNum}:${Number(hdk.khoan)}` : null;
  const isSharedDieu = Array.isArray(rule.exceptions?.shared_dieu) && rule.exceptions.shared_dieu.includes(dieuNum);
  const isSharedKhoan = Boolean(clauseKey && Array.isArray(rule.exceptions?.shared_clauses) && rule.exceptions.shared_clauses.includes(clauseKey));
  const partialClauseExempts = Array.isArray(rule.exceptions?.shared_clauses)
    ? rule.exceptions.shared_clauses
      .filter((k) => k.startsWith(`${dieuNum}:`))
      .map((k) => Number(k.split(':')[1]))
      .filter(Number.isInteger)
    : [];
  const isSharedClause = isSharedDieu || isSharedKhoan;
  let mult = chuThe === 'CA_NHAN'
    ? rule.indiv_multiplier
    : chuThe === 'HO_KINH_DOANH'
      ? rule.ho_kd_multiplier
      : rule.org_multiplier;
  if (isSharedClause) mult = 1.0;

  if (tt.min_raw == null || tt.max_raw == null || mult == null) {
    return {
      apDung: true,
      chu_the: chuThe,
      he_so_ap_dung: mult,
      trang_thai: 'VERIFIED_SOURCE',
      ty_le_phan_tram: tt.ty_le_phan_tram || [],
      so_lan_thue: tt.so_lan_thue || [],
      ...(partialClauseExempts.length > 0 && !isSharedClause ? { ngoai_le_khoan_1x: partialClauseExempts } : {}),
    };
  }
  const minVnd = Math.round(tt.min_raw * mult);
  const maxVnd = Math.round(tt.max_raw * mult);
  return {
    apDung: true,
    chu_the: chuThe,
    he_so_ap_dung: mult,
    min_vnd: minVnd,
    max_vnd: maxVnd,
    mac_dinh_khong_tinh_tiet_vnd: Math.round((minVnd + maxVnd) / 2),
    trang_thai: 'VERIFIED_SOURCE',
    anchor_van_sha256: rule.anchor_van_sha256 || null,
    ...(partialClauseExempts.length > 0 && !isSharedClause ? { ngoai_le_khoan_1x: partialClauseExempts } : {}),
  };
}

function thuThapSoTrongVanBan(text) {
  const nums = new Set();
  for (const m of String(text || '').matchAll(/(?<![\d.])\d{1,3}(?:\s*\.\s*\d{3})+(?![\d.])|\d+(?:[.,]\d+)*/gu)) {
    const raw = m[0];
    if (/^\d{1,3}(?:\s*\.\s*\d{3})+$/.test(raw)) {
      nums.add(Number(raw.replace(/[\s.]/g, '')));
    } else {
      const normalized = Number(raw.replace(',', '.'));
      if (Number.isFinite(normalized)) nums.add(normalized);
    }
  }
  return nums;
}

/**
 * Cổng chống ảo giác `LangExtract + Numeric Consistency Gate`:
 * 1. `exact_quote` phải khớp 100% chuỗi con chuẩn NFC trong `unitRow.verbatim_nfc`.
 * 2. Mọi con số trong `claimed_numbers` phải có thật trong điều luật gốc hoặc khớp phép nhân đúng `org_multiplier`.
 */
export function kiemChungTrichXuatTacDong(candidate, unitRow, rule = null) {
  const verbatim = String(unitRow?.verbatim_nfc || unitRow?.noi_dung || '').normalize('NFC');
  const quote = String(candidate?.exact_quote || '').normalize('NFC').trim();
  if (!quote || !verbatim.includes(quote)) {
    return {
      ok: false,
      maLoi: 'QUOTE_MISMATCH_WITH_VERBATIM_NFC',
      lyDo: 'Đoạn trích exact_quote không khớp nguyên văn chuỗi con NFC của điều khoản bậc A',
    };
  }

  const rawNums = thuThapSoTrongVanBan(quote);
  const allowedMults = new Set([1]);
  if (rule?.status === 'VERIFIED_SOURCE') {
    for (const m of [rule.org_multiplier, rule.ho_kd_multiplier, rule.indiv_multiplier]) {
      if (Number.isFinite(m) && m > 0) allowedMults.add(m);
    }
  }
  const claimed = Array.isArray(candidate?.claimed_numbers) ? candidate.claimed_numbers : [];
  for (const val of claimed) {
    const num = Number(val);
    if (!Number.isFinite(num)) continue;
    let grounded = rawNums.has(num);
    if (!grounded) {
      for (const mult of allowedMults) {
        if (rawNums.has(Math.round(num / mult))) {
          grounded = true;
          break;
        }
      }
    }
    if (!grounded) {
      return {
        ok: false,
        maLoi: `HALLUCINATED_NUMBER_${num}`,
        lyDo: `Số liệu ${num} không tồn tại trong điều luật gốc hoặc không khớp quy tắc nhân đã neo SHA-256`,
      };
    }
  }
  return {
    ok: true,
    van_sha256: unitRow?.van_sha256 || tinhVanTay(verbatim),
    unit_eid: unitRow?.unit_eid || null,
  };
}

function rutTyLePhanTramTacDong(txt) {
  const lower = String(txt || '').toLowerCase();
  const out = [];
  for (const m of lower.matchAll(/(?<![\d.,])(\d{1,3}(?:,\d+)?)\s*%/gu)) {
    const prefix = lower.slice(Math.max(0, m.index - 55), m.index);
    if (/(?:thuế\s+suất(?:\s+(?:tndn|\d+(?:,\d+)?%\s*(?:và|hoặc)))*|giảm\s+còn\s+|tổn\s+thương\s+cơ\s+thể\s+(?:từ|đến|dưới)(?:\s+\d+(?:,\d+)?%\s*(?:đến(?:\s+dưới)?|tới))?)\s*$/u.test(prefix)) {
      continue;
    }
    out.push(Number(m[1].replace(',', '.')));
  }
  return out;
}

const RE_TANG_VAT_MATCH = /(tịch thu tang vật|buộc tái xuất|buộc tiêu hủy|buộc đưa ra khỏi lãnh thổ|nộp lại số tiền bằng trị giá tang vật|nộp lại số lợi bất hợp pháp)/gu;
const RE_BAC_CO_MATCH = /(?<![\p{L}\p{N}])(từ chối|bác bỏ|không công nhận|không chấp nhận|hủy|thu hồi)[^.;\n]{0,60}(c\/o|chứng nhận xuất xứ|tự chứng nhận xuất xứ|ưu đãi thuế|thuế suất ưu đãi)/gu;
const RE_TIEN_TO_PHU_DINH_BAC_CO = /(?:(?:sẽ\s+)?không(?:\s+(?:được|đưọc|thể|thê|có\s+quyền|cần|phải))?|chưa(?:\s+đủ)?\s+căn\s+cứ(?:\s+[đd][ểeéê])?|không(?:\s+đủ)?\s+căn\s+cứ(?:\s+[đd][ểeéê])?|không\s+(?:phải\s+(?:là\s+)?|coi\s+là\s+|là\s+)lý\s+do(?:\s+[đd][ểeéê])?)\s*$/u;
const RE_KET_THONG_QUAN_TRUC_TIEP = /(tạm dừng làm thủ tục|tạm dừng thông quan|chưa giải phóng hàng|bảo lãnh tiền thuế)/u;
const RE_KET_THONG_QUAN_KY_QUY_KHO = /(lưu kho bãi|ký quỹ)/u;
const RE_BOI_CANH_HAI_QUAN_KET_THONG_QUAN = /(tạm dừng làm thủ tục|tạm dừng thông quan|chưa giải phóng hàng|bảo lãnh tiền thuế|tạm nhập|phế liệu|cưỡng chế)/u;

function kiemTraTangVatTrongDoan(lower) {
  for (const m of lower.matchAll(RE_TANG_VAT_MATCH)) {
    const sentStart = Math.max(
      lower.lastIndexOf('.', m.index),
      lower.lastIndexOf(';', m.index),
      lower.lastIndexOf('\n', m.index),
    ) + 1;
    const tail = lower.slice(m.index).search(/[.;\n]/);
    const sentEnd = tail === -1 ? lower.length : m.index + tail;
    const sent = lower.slice(sentStart, sentEnd);
    // Loại bỏ câu thống kê số liệu / báo cáo Thủ tướng định kỳ nhắc tới "buộc tái xuất, xử phạt"
    if (!(/thống\s*kê\s*số\s*liệu/u.test(sent) && /báo\s*cáo/u.test(sent))) {
      return true;
    }
  }
  return false;
}

function kiemTraBacCoTrongDoan(lower) {
  for (const m of lower.matchAll(RE_BAC_CO_MATCH)) {
    const prefix = lower.slice(Math.max(0, m.index - 60), m.index);
    if (!RE_TIEN_TO_PHU_DINH_BAC_CO.test(prefix)) return true;
  }
  return false;
}

function kiemTraKetThongQuanTrongDoan(lower) {
  if (RE_KET_THONG_QUAN_TRUC_TIEP.test(lower)) return true;
  return RE_KET_THONG_QUAN_KY_QUY_KHO.test(lower) && RE_BOI_CANH_HAI_QUAN_KET_THONG_QUAN.test(lower);
}

function rutHeQuaVaDieuKienTuKhoan(dk, doc, soHieu, docRule = null, dieuLaThamQuyen = null) {
  const txt = String(dk?.noi_dung || '').normalize('NFC');
  // Bỏ tiêu đề chương/mục kế tiếp bị dính ở đuôi khi cắt PDF (vd. 108/2025 Điều 23 dính "Mục 7 ẤN ĐỊNH THUẾ")
  const txtForMatch = txt
    .replace(/\s+(?:Mục|Chương)\s+[IVXLCDM\d]+\s+[A-ZĐÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴÝỶỸ\s]{4,}$/u, '');
  const lower = txtForMatch.toLowerCase();
  const slug = doc?._slug || doc?.slug || '';

  let impactFlags = 0;
  const tuiTienMa = [];
  const danhDuMa = [];

  const laDieuKhaiBaoChung = /^điều\s+[1234]\.\s*(?:phạm vi điều chỉnh|đối tượng áp dụng|giải thích từ ngữ)/u.test(lower);
  if (laDieuKhaiBaoChung) return null;
  const laDieuThamQuyen = laKhoanThamQuyenXuPhat(lower, dieuLaThamQuyen, dk?.dieu);
  const hasDenCeiling = !laDieuThamQuyen
    && /ph[aạ]t\s+ti[eề]n[^.;\n]{0,30}(?:đến|tới)\s+\d{1,3}(?:\s*\.\s*\d{3})+\s*đồng[^.;\n]{0,80}đ[oố]i\s+v[oớ]i\s+(?:m[oộ]t\s+trong\s+c[aá]c\s+|c[aá]c\s+)?h[aà]nh\s+vi/u.test(lower);
  const hasListRanges = timDaiPhatTuDenTrongDoan(txtForMatch, { laThamQuyen: laDieuThamQuyen }).length > 0;
  const hasQuantitativeFine = hasDenCeiling || hasListRanges || /(ph[aạ]t\s+ti[eề]n\s+t[uừ]|ph[aạ]t(?:\s+ti[eề]n)?\s+bằng\s+(?:0?[1-9])\s+lần|ph[aạ]t\s+\d+(?:,\d+)?\s*%|ph[aạ]t\s+(?:0?[1-9])\s*lần|bằng\s+0?[1-9]\s+lần\s+số\s+tiền\s+thuế)/u.test(lower);
  const isPhatTien = hasQuantitativeFine || (/mức phạt tiền/u.test(lower) && /(\d{1,3}(?:\.\d{3})+\s*đồng|\d+\s*%|\d+\s*lần)/u.test(lower));
  const isTruyThu = /(truy thu|(?<!không\s+tính\s+|không\s+thu\s+|miễn\s+)tiền\s+chậm\s+nộp|chậm\s+nộp\s+phạt|0,03%|0,05%(?:\/ngày)?\s*(?:tính\s+trên|trên)\s+tổng\s+số\s+tiền\s+phạt|ấn định thuế|nộp đủ số tiền thuế thiếu|nộp đủ số tiền thuế trốn)/u.test(lower);
  const isTangVat = kiemTraTangVatTrongDoan(lower);
  const isBacCo = kiemTraBacCoTrongDoan(lower);
  const isPvtm = /(chống bán phá giá|chống trợ cấp|tự vệ thương mại|phòng vệ thương mại|lẩn tránh biện pháp phòng vệ)/u.test(lower)
    && !/không\s+bị\s+coi\s+là\s+vi\s+phạm[^.;\n]{0,80}(?:chống bán phá giá|phòng vệ thương mại)/u.test(lower);
  const isKetThongQuan = kiemTraKetThongQuanTrongDoan(lower);

  const isHaBac = /(mức độ tuân thủ|phân loại mức độ rủi ro|luồng đỏ|kiểm tra thực tế hàng hóa|đánh giá tuân thủ|mức 4|mức 5)/u.test(lower);
  const isThuHoiGiayPhep = /(tước quyền sử dụng giấy phép|đình chỉ hoạt động|thu hồi giấy phép|doanh nghiệp ưu tiên|đại lý làm thủ tục hải quan|kinh doanh tạm nhập,\s*tái xuất)/u.test(lower);
  const isCongKhai = /(công khai thông tin|phương tiện thông tin đại chúng|công khai[^.;\n]{0,50}(?:vi phạm|nợ thuế|người nộp thuế))/u.test(lower);
  // Tạm dừng làm thủ tục hải quan (quyền SHTT) thuộc TT_06, không đánh đồng với biện pháp cưỡng chế thuế DD_04
  const isCuongChe = /((?<!tạm\s+)dừng làm thủ tục hải quan|ngừng sử dụng hóa đơn|phong tỏa tài khoản|tạm hoãn xuất cảnh|trích tiền từ tài khoản)/u.test(lower);
  const isHinhSu = /(pháp nhân thương mại|truy cứu trách nhiệm hình sự|tội buôn lậu|tội vận chuyển trái phép hàng hóa|tội trốn thuế|chuyển hồ sơ[^.;\n]{0,50}cơ quan điều tra)/u.test(lower);

  if (isPhatTien) { impactFlags |= IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC; tuiTienMa.push('TT_01_PHAT_TIEN_TO_CHUC'); }
  if (isTruyThu) { impactFlags |= IMPACT_FLAGS.TT_02_TRUY_THU_CHAM_NOP_AN_DINH; tuiTienMa.push('TT_02_TRUY_THU_CHAM_NOP_AN_DINH'); }
  if (isTangVat) { impactFlags |= IMPACT_FLAGS.TT_03_TANG_VAT_TICH_THU_TIEU_HUY_TAI_XUAT; tuiTienMa.push('TT_03_TANG_VAT_TICH_THU_TIEU_HUY_TAI_XUAT'); }
  if (isBacCo) { impactFlags |= IMPACT_FLAGS.TT_04_BAC_CO_MAT_UU_DAI_FTA; tuiTienMa.push('TT_04_BAC_CO_MAT_UU_DAI_FTA'); }
  if (isPvtm) { impactFlags |= IMPACT_FLAGS.TT_05_AP_THUE_PVTM; tuiTienMa.push('TT_05_AP_THUE_PVTM'); }
  if (isKetThongQuan) { impactFlags |= IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY; tuiTienMa.push('TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY'); }

  if (isHaBac) { impactFlags |= IMPACT_FLAGS.DD_01_HA_BAC_TUAN_THU_LUONG_DO; danhDuMa.push('DD_01_HA_BAC_TUAN_THU_LUONG_DO'); }
  if (isThuHoiGiayPhep) { impactFlags |= IMPACT_FLAGS.DD_02_DINH_CHI_THU_HOI_AEO_GIAY_PHEP; danhDuMa.push('DD_02_DINH_CHI_THU_HOI_AEO_GIAY_PHEP'); }
  if (isCongKhai) { impactFlags |= IMPACT_FLAGS.DD_03_CONG_KHAI_VI_PHAM_NO_THUE; danhDuMa.push('DD_03_CONG_KHAI_VI_PHAM_NO_THUE'); }
  if (isCuongChe) { impactFlags |= IMPACT_FLAGS.DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH; danhDuMa.push('DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH'); }
  if (isHinhSu) { impactFlags |= IMPACT_FLAGS.DD_05_KHOI_TO_HINH_SU_PHAP_NHAN; danhDuMa.push('DD_05_KHOI_TO_HINH_SU_PHAP_NHAN'); }

  const isCheTai = isPhatTien || /xử phạt|trốn thuế|khai sai/u.test(lower);
  const isNguongMien = /không xử phạt|không\s+bị\s+xử\s+phạt[^.;\n]{0,80}không\s+tính\s+tiền\s+chậm\s+nộp|chỉ áp dụng trong trường hợp|số tiền thuế chênh lệch từ|bằng 1\/2 mức phạt tiền/u.test(lower);
  const isKhacPhuc = /khai bổ sung|trước thời điểm|trong thời hạn 60 ngày|tự phát hiện|nộp đủ số tiền thuế/u.test(lower);
  const isKtstq = /thời hiệu xử phạt|kiểm tra sau thông quan|05 năm/u.test(lower);

  if (!isCheTai && !isNguongMien && !isKhacPhuc && !isKtstq && impactFlags === 0) return null;

  let loaiMenhDe = LOAI_MENH_DE.NGHIA_VU;
  if (isNguongMien) loaiMenhDe = LOAI_MENH_DE.QUYEN_MIEN;
  else if (isKhacPhuc && !isPhatTien && !/phạt 20%|phạt 01 lần|trốn thuế/u.test(lower)) loaiMenhDe = LOAI_MENH_DE.KHAC_PHUC;
  else if (isCheTai || isKtstq || impactFlags !== 0) loaiMenhDe = LOAI_MENH_DE.CHE_TAI;

  // Xác định actor_mask chính xác cho điều khoản
  const laDieuCaNhanRieng = Boolean(docRule?.exceptions?.indiv_only_dieu?.includes(Number(dk.dieu)))
    || (/người xuất cảnh, nhập cảnh/u.test(lower) && !/(tổ chức|doanh nghiệp|pháp nhân)/u.test(lower));
  let actorMask = 0;
  if (laDieuCaNhanRieng) {
    actorMask = ACTOR_MASK.CA_NHAN;
  } else {
    actorMask = ACTOR_MASK.DN_XNK_THUONG_MAI;
    if (/(gia công|sản xuất xuất khẩu|chế xuất|dncx|báo cáo quyết toán|định mức)/u.test(lower)) {
      actorMask |= ACTOR_MASK.DN_GIA_CONG_SXXK_DNCX;
    }
    if (/(doanh nghiệp ưu tiên|tuân thủ|aeo|mức 1)/u.test(lower)) {
      actorMask |= ACTOR_MASK.DN_UU_TIEN_AEO;
    }
    if (/(đại lý làm thủ tục hải quan|đại lý hải quan)/u.test(lower)) {
      actorMask |= ACTOR_MASK.DAI_LY_HAI_QUAN;
    }
    if (/(kho ngoại quan|kho bãi|cảng|địa điểm thu gom|tập kết|quá cảnh|vận tải)/u.test(lower)) {
      actorMask |= ACTOR_MASK.DN_KHO_BAI_CANG_VAN_TAI;
    }
    if (actorMask === ACTOR_MASK.DN_XNK_THUONG_MAI) {
      actorMask = ACTOR_MASK.ALL_DOANH_NGHIEP;
    }
    if (/(hộ kinh doanh|hộ gia đình)/u.test(lower) || docRule?.ho_kd_multiplier != null) {
      actorMask |= ACTOR_MASK.HO_KINH_DOANH;
    }
    if (/(cá nhân|người nộp thuế|tổ chức, cá nhân)/u.test(lower) || docRule?.indiv_multiplier != null) {
      actorMask |= ACTOR_MASK.CA_NHAN;
    }
    if (slug === '100-2015-qh13' || isHinhSu) {
      actorMask |= ACTOR_MASK.PHAP_NHAN_THUONG_MAI_HS;
    }
  }

  const pctMatches = rutTyLePhanTramTacDong(txt);
  const vndMatches = [...txt.matchAll(/(?<![\d.])(\d{1,3}(?:\s*\.\s*\d{3})+)\s*đồng/giu)].map((m) => Number(m[1].replace(/[\s.]/g, '')));
  const lanMatches = [...txt.matchAll(/(?<![\d.,])(\d{1,2})\s*lần/giu)].map((m) => Number(m[1]));
  const rawRange = rutKhungTienRawTuDoan(txt, { laThamQuyen: laDieuThamQuyen });

  const tuiTienObj = {
    ma: tuiTienMa,
    ty_le_phan_tram: pctMatches,
    khung_tien_vnd: vndMatches,
    so_lan_thue: lanMatches,
    min_raw: rawRange.min_raw,
    max_raw: rawRange.max_raw,
    shared_percent: pctMatches.length > 0 && rawRange.min_raw == null,
  };
  const danhDuObj = {
    ma: danhDuMa,
    muc_nghiem_trong_toi_da: danhDuMa.includes('DD_05_KHOI_TO_HINH_SU_PHAP_NHAN')
      ? 5
      : danhDuMa.includes('DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH')
        ? 4
        : danhDuMa.some((m) => m === 'DD_02_DINH_CHI_THU_HOI_AEO_GIAY_PHEP' || m === 'DD_03_CONG_KHAI_VI_PHAM_NO_THUE')
          ? 3
          : danhDuMa.length > 0 ? 2 : 0,
  };

  return {
    loai_menh_de: loaiMenhDe,
    actor_mask: actorMask,
    impact_flags: impactFlags,
    tui_tien: tuiTienObj,
    danh_du: danhDuObj,
    hanh_vi_dieu_kien: {
      so_hieu: soHieu,
      dieu: dk.dieu,
      khoan: dk.khoan ?? null,
      tinh_huong: isNguongMien
        ? 'NGOAI_LE_NGUONG_HOAC_CA_NHAN'
        : isKhacPhuc
          ? 'TU_KHAI_BO_SUNG_KHAC_PHUC'
          : isKtstq
            ? 'THOI_HIEU_KTSTQ'
            : isHinhSu
              ? 'NGUONG_HINH_SU_PHAP_NHAN'
              : 'XU_PHAT_HAI_QUAN',
    },
    he_qua: {
      ty_le_phan_tram: pctMatches,
      khung_tien_vnd: vndMatches,
      so_lan_thue: lanMatches,
    },
    nguong_so: vndMatches.length > 0 ? { moc_vnd: vndMatches } : null,
  };
}

/**
 * Khởi tạo Kho Đồ Thị Mệnh Đề Thống Nhất trên `node:sqlite` + biên dịch mảng CSR RAM (0 BigInt).
 */
function taoInstanceTuDatabaseSync(DatabaseSync, { dbPath = ':memory:' } = {}) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS legal_units (
      unit_eid TEXT PRIMARY KEY,
      doc_slug TEXT NOT NULL,
      unit_type TEXT NOT NULL,
      parent_eid TEXT,
      code TEXT,
      heading TEXT,
      trang_dau INTEGER,
      trang_cuoi INTEGER,
      char_start INTEGER,
      char_end INTEGER,
      verbatim_nfc TEXT NOT NULL,
      van_sha256 TEXT NOT NULL,
      sha256_pdf TEXT
    );
    CREATE TABLE IF NOT EXISTS compliance_actors (
      actor_id TEXT PRIMARY KEY,
      actor_bit INTEGER NOT NULL,
      actor_group TEXT NOT NULL,
      title_vi TEXT NOT NULL,
      legal_basis_eid TEXT
    );
    CREATE TABLE IF NOT EXISTS doc_actor_multiplier_rules (
      doc_slug TEXT PRIMARY KEY,
      base_subject TEXT NOT NULL,
      org_multiplier REAL,
      ho_kd_multiplier REAL,
      indiv_multiplier REAL,
      exceptions_json TEXT,
      anchor_unit_eid TEXT,
      anchor_van_sha256 TEXT,
      status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS legal_norms (
      norm_id TEXT PRIMARY KEY,
      doc_slug TEXT NOT NULL,
      pham_vi_ap_dung TEXT NOT NULL,
      loai_menh_de TEXT NOT NULL,
      hanh_vi_dieu_kien_json TEXT NOT NULL,
      he_qua_json TEXT NOT NULL,
      nguong_so_json TEXT,
      hs_prefix_mask TEXT,
      loai_hinh_mask TEXT,
      actor_mask INTEGER NOT NULL DEFAULT 31,
      impact_flags INTEGER NOT NULL DEFAULT 0,
      tui_tien_json TEXT,
      danh_du_json TEXT,
      valid_from TEXT NOT NULL,
      valid_to TEXT NOT NULL DEFAULT '9999-12-31',
      status TEXT NOT NULL DEFAULT 'CON_HIEU_LUC'
    );
    CREATE TABLE IF NOT EXISTS norm_unit_anchors (
      norm_id TEXT NOT NULL,
      unit_eid TEXT NOT NULL,
      vai_tro_neo TEXT NOT NULL,
      PRIMARY KEY (norm_id, unit_eid, vai_tro_neo)
    );
    CREATE TABLE IF NOT EXISTS norm_edges (
      src_id TEXT NOT NULL,
      dst_id TEXT NOT NULL,
      edge_type TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 1.0,
      valid_from TEXT NOT NULL,
      valid_to TEXT NOT NULL DEFAULT '9999-12-31',
      meta_json TEXT,
      PRIMARY KEY (src_id, dst_id, edge_type, valid_from)
    );
    CREATE INDEX IF NOT EXISTS idx_units_slug ON legal_units(doc_slug);
    CREATE INDEX IF NOT EXISTS idx_norms_slug ON legal_norms(doc_slug, pham_vi_ap_dung);
    CREATE INDEX IF NOT EXISTS idx_norms_actor ON legal_norms(actor_mask, impact_flags);
    CREATE INDEX IF NOT EXISTS idx_edges_src ON norm_edges(src_id);
    CREATE INDEX IF NOT EXISTS idx_edges_dst ON norm_edges(dst_id);
  `);

  const insActor = db.prepare(`
    INSERT OR REPLACE INTO compliance_actors (actor_id, actor_bit, actor_group, title_vi, legal_basis_eid)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insMultRule = db.prepare(`
    INSERT OR REPLACE INTO doc_actor_multiplier_rules
      (doc_slug, base_subject, org_multiplier, ho_kd_multiplier, indiv_multiplier, exceptions_json, anchor_unit_eid, anchor_van_sha256, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insUnit = db.prepare(`
    INSERT OR REPLACE INTO legal_units
      (unit_eid, doc_slug, unit_type, parent_eid, code, heading, trang_dau, trang_cuoi, char_start, char_end, verbatim_nfc, van_sha256, sha256_pdf)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insNorm = db.prepare(`
    INSERT OR REPLACE INTO legal_norms
      (norm_id, doc_slug, pham_vi_ap_dung, loai_menh_de, hanh_vi_dieu_kien_json, he_qua_json, nguong_so_json, hs_prefix_mask, loai_hinh_mask, actor_mask, impact_flags, tui_tien_json, danh_du_json, valid_from, valid_to, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insAnchor = db.prepare('INSERT OR REPLACE INTO norm_unit_anchors (norm_id, unit_eid, vai_tro_neo) VALUES (?, ?, ?)');
  const insEdge = db.prepare(`
    INSERT OR REPLACE INTO norm_edges
      (src_id, dst_id, edge_type, weight, valid_from, valid_to, meta_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  function napTuKho(input = {}) {
    const so = input.so || (input.registry ? { vanBan: input.registry.van_ban || [], theoKhoa: input.byKhoa } : {});
    const dieuKhoanDist = input.dieuKhoanDist || input.dieuKhoan || null;
    const thuTucDist = input.thuTucDist ?? null;
    const pvtmDist = input.pvtmDist ?? null;
    const xuatXuFtaDist = input.xuatXuFtaDist ?? null;
    const bySlug = new Map((so?.vanBan || []).map((d) => [d._slug || d.slug, d]));
    const normIdsBySlugAndDieu = new Map();

    db.exec('BEGIN');
    try {
      for (const act of CHU_THE_TUAN_THU_PLHQ) {
        insActor.run(act.id, act.bit, act.nhom_chu_the, act.ten, act.neo_mau ? `vb:${act.neo_mau.slug}` : null);
      }

      // 1. Nạp mọi điều/khoản NGUYEN_VAN_NGUON_A vào `legal_units` + rút quy tắc hệ số chủ thể + 2 trụ Túi tiền & Danh dự
      for (const vb of dieuKhoanDist?.nguyen_van_nguon_a || []) {
        const doc = bySlug.get(vb.slug) || so?.theoKhoa?.get(khoa(vb.so_hieu))?.[0] || null;
        const slug = doc?._slug || doc?.slug || vb.slug;
        const phamVi = xacDinhPhamViApDungVanBan(doc || vb);
        const vFrom = kiemNgayOrMax(vb.hieu_luc_tu ?? doc?.hieu_luc_tu, '1970-01-01');
        const vTo = kiemNgayOrMax(vb.het_hieu_luc_tu ?? doc?.het_hieu_luc_tu, '9999-12-31');
        const status = vb.tinh_trang || doc?.tinh_trang || 'CON_HIEU_LUC';

        const docRule = quetQuyTacHeSoChuTheVanBan(slug, vb.dieu_khoan || []);
        const nhomTheoDieu = new Map();
        for (const itemDk of vb.dieu_khoan || []) {
          const kDieu = String(itemDk?.dieu ?? '');
          if (!nhomTheoDieu.has(kDieu)) nhomTheoDieu.set(kDieu, []);
          nhomTheoDieu.get(kDieu).push(itemDk);
        }
        const dieuLaThamQuyen = new Set();
        for (const [kDieu, items] of nhomTheoDieu.entries()) {
          // Điều sửa đổi nhiều điều khác nhau (vd. 28/2017 Đ2, 102/2021 Đ4) không được lây nhãn thẩm quyền sang khoản khác
          const laDieuSuaDoiNhieuDieu = items.some((x) => /^(?:điều\s+\d+[a-z]?\s*[.:][^\n]*?(?:sửa\s+đổi|bổ\s+sung|bãi\s+bỏ)|(?:\d+[.:]\s*)?(?:sửa\s+đổi|bổ\s+sung|thay\s+thế|bãi\s+bỏ)\s+(?:một\s+số|các|điều|khoản|điểm)\b)/iu.test(String(x?.noi_dung || '').normalize('NFC').trim()));
          if (laDieuSuaDoiNhieuDieu) continue;
          if (items.some((itemDk) => RE_THAM_QUYEN_XU_PHAT.test(String(itemDk?.noi_dung || '').normalize('NFC').toLowerCase()))) {
            dieuLaThamQuyen.add(kDieu);
          }
        }
        if (docRule) {
          insMultRule.run(
            slug,
            docRule.base_subject,
            docRule.org_multiplier,
            docRule.ho_kd_multiplier,
            docRule.indiv_multiplier,
            JSON.stringify(docRule.exceptions || {}),
            docRule.anchor_unit_eid,
            docRule.anchor_van_sha256,
            docRule.status,
          );
        }

        for (const dk of vb.dieu_khoan || []) {
          const eid = dk.id || idDieuKhoan(slug, dk.dieu, dk.khoan, dk.diem, dk.phan);
          const verbatim = String(dk.noi_dung || '').normalize('NFC');
          const van = dk.van || tinhVanTay(verbatim);
          const trangDau = dk.trang_dau ?? dk.trang_pdf ?? null;
          const trangCuoi = dk.trang_cuoi ?? dk.trang_pdf ?? null;

          insUnit.run(
            eid,
            slug,
            dk.diem != null ? 'pnt' : (dk.khoan != null ? 'para' : 'art'),
            dk.parent_eid || `vb:${slug}`,
            String(dk.khoan ?? dk.dieu ?? ''),
            `${dk.phan === 'quy-trinh' ? '[Quy trình] ' : ''}Điều ${dk.dieu}${dk.khoan != null ? ` Khoản ${dk.khoan}` : ''}`,
            trangDau,
            trangCuoi,
            0,
            verbatim.length,
            verbatim,
            van,
            dk.sha256_pdf || null,
          );

          const parsedNorm = rutHeQuaVaDieuKienTuKhoan(dk, { ...(doc || vb), _slug: slug }, vb.so_hieu, docRule, dieuLaThamQuyen);
          if (parsedNorm) {
            const normId = `norm:${slug}:d${dk.dieu}${dk.khoan != null ? `:k${dk.khoan}` : ''}${dk.phan ? `:p${dk.phan}` : ''}`;
            insNorm.run(
              normId,
              slug,
              phamVi,
              parsedNorm.loai_menh_de,
              JSON.stringify(parsedNorm.hanh_vi_dieu_kien),
              JSON.stringify(parsedNorm.he_qua),
              parsedNorm.nguong_so ? JSON.stringify(parsedNorm.nguong_so) : null,
              null,
              null,
              parsedNorm.actor_mask,
              parsedNorm.impact_flags,
              JSON.stringify(parsedNorm.tui_tien),
              JSON.stringify(parsedNorm.danh_du),
              vFrom,
              vTo,
              status,
            );
            const vaiTroNeo = parsedNorm.loai_menh_de === LOAI_MENH_DE.QUYEN_MIEN
              ? 'NGOAI_LE_NGUONG'
              : parsedNorm.loai_menh_de === LOAI_MENH_DE.KHAC_PHUC
                ? 'CUA_KHAC_PHUC'
                : 'MUC_PHAT';
            insAnchor.run(normId, eid, vaiTroNeo);

            const keySlugDieu = `${slug}::${dk.dieu}${dk.phan ? `::${dk.phan}` : ''}`;
            if (!normIdsBySlugAndDieu.has(keySlugDieu)) normIdsBySlugAndDieu.set(keySlugDieu, []);
            normIdsBySlugAndDieu.get(keySlugDieu).push({
              normId,
              loai: parsedNorm.loai_menh_de,
              dieu: dk.dieu,
              khoan: dk.khoan ?? null,
              vFrom,
              vTo,
            });
          }
        }
      }

      // 2. Tự động nối cạnh NGOAI_LE_CUA & KHAC_PHUC_CHO giữa các khoản trong cùng Điều hoặc sang Điều khai bổ sung (Điều 9 <-> Điều 10)
      for (const [key, list] of normIdsBySlugAndDieu.entries()) {
        const cheTaiList = list.filter((x) => x.loai === LOAI_MENH_DE.CHE_TAI);
        const ngoaiLeList = list.filter((x) => x.loai === LOAI_MENH_DE.QUYEN_MIEN);
        const khacPhucList = list.filter((x) => x.loai === LOAI_MENH_DE.KHAC_PHUC);
        for (const ct of cheTaiList) {
          for (const nl of ngoaiLeList) {
            insEdge.run(nl.normId, ct.normId, 'NGOAI_LE_CUA', 1.35, ct.vFrom, ct.vTo, JSON.stringify({ cung_dieu: ct.dieu }));
          }
          for (const kp of khacPhucList) {
            insEdge.run(kp.normId, ct.normId, 'KHAC_PHUC_CHO', 1.25, ct.vFrom, ct.vTo, JSON.stringify({ cung_dieu: ct.dieu }));
          }
        }
        // Liên kết ngưỡng miễn cá nhân/tổ chức (Điều 6 Khoản 3) và cửa khai bổ sung (Điều 9) cho các điều chế tài cùng văn bản xử phạt
        const [slug, , phanPart] = key.split('::');
        if (phanPart) continue;
        const d5List = normIdsBySlugAndDieu.get(`${slug}::5`) || [];
        const d6List = normIdsBySlugAndDieu.get(`${slug}::6`) || [];
        const d9List = normIdsBySlugAndDieu.get(`${slug}::9`) || [];
        const d10List = normIdsBySlugAndDieu.get(`${slug}::10`) || [];
        for (const ct of cheTaiList) {
          if (ct.dieu !== 6) {
            for (const nl of d6List.filter((x) => x.loai === LOAI_MENH_DE.QUYEN_MIEN)) {
              insEdge.run(nl.normId, ct.normId, 'NGOAI_LE_CUA', 1.15, ct.vFrom, ct.vTo, JSON.stringify({ quy_tac_chung_dieu: 6 }));
            }
          }
          if (ct.dieu === 9 || ct.dieu === 10 || ct.dieu === 15) {
            for (const nl of d10List.filter((x) => x.loai === LOAI_MENH_DE.QUYEN_MIEN)) {
              insEdge.run(nl.normId, ct.normId, 'NGOAI_LE_CUA', 1.30, ct.vFrom, ct.vTo, JSON.stringify({ nguong_mien_thue_dieu_10_k6: true }));
            }
            for (const kp of d9List.filter((x) => x.loai === LOAI_MENH_DE.KHAC_PHUC || x.khoan === 6)) {
              insEdge.run(kp.normId, ct.normId, 'KHAC_PHUC_CHO', 1.20, ct.vFrom, ct.vTo, JSON.stringify({ khai_sai_khong_thieu_thue: 9 }));
            }
            for (const th of d5List.slice(0, 2)) {
              insEdge.run(th.normId, ct.normId, 'KHAC_PHUC_CHO', 1.05, ct.vFrom, ct.vTo, JSON.stringify({ thoi_hieu_xu_phat: 5 }));
            }
          }
        }
      }

      // 3. Tự động nối cạnh THAY_THE_QUY_PHAM theo quan hệ văn bản trong sổ đăng ký
      for (const doc of so?.vanBan || []) {
        const docSlug = doc._slug || doc.slug;
        for (const rawEdge of doc.quan_he?.thay_the || []) {
          const targetSh = typeof rawEdge === 'string' ? rawEdge : rawEdge?.so_hieu;
          const targetDoc = targetSh ? so?.theoKhoa?.get(khoa(targetSh))?.[0] : null;
          if (!targetDoc) continue;
          const targetSlug = targetDoc._slug || targetDoc.slug;
          const newNorms = [...normIdsBySlugAndDieu.entries()]
            .filter(([k]) => k.startsWith(`${docSlug}::`))
            .flatMap(([, v]) => v);
          const oldNorms = [...normIdsBySlugAndDieu.entries()]
            .filter(([k]) => k.startsWith(`${targetSlug}::`))
            .flatMap(([, v]) => v);
          if (newNorms.length > 0 && oldNorms.length > 0) {
            insEdge.run(
              oldNorms[0].normId,
              newNorms[0].normId,
              'THAY_THE_QUY_PHAM',
              0.85,
              kiemNgayOrMax(doc.hieu_luc_tu, '1970-01-01'),
              '9999-12-31',
              JSON.stringify({ tu_van_ban: targetDoc.so_hieu, sang_van_ban: doc.so_hieu }),
            );
          }
        }
      }

      // 4. Hợp nhất thủ tục chuyên ngành (`thu-tuc@1`), PVTM (`pvtm@1`), và Xuất xứ FTA (`fta-psr@1`) vào cùng bảng `legal_norms`
      for (const tt of thuTucDist?.thu_tuc || []) {
        const normId = `norm:${tt.id}`;
        const vFrom = kiemNgayOrMax(tt.hieu_luc_tu, '1970-01-01');
        const vTo = kiemNgayOrMax(tt.het_hieu_luc_tu, '9999-12-31');
        insNorm.run(
          normId,
          tt.van_ban_chu_dao?.[0]?.slug || tt.id,
          PHAM_VI_AP_DUNG.HAI_QUAN_XNK,
          LOAI_MENH_DE.THU_TUC,
          JSON.stringify({ bo_quan_ly: tt.bo_quan_ly, thoi_diem_kiem_tra: tt.thoi_diem_kiem_tra }),
          JSON.stringify({ loai_nghia_vu: tt.loai_nghia_vu, ten_thu_tuc: tt.ten_thu_tuc }),
          null,
          (tt.danh_muc_ap_dung || []).join(',') || null,
          null,
          ACTOR_MASK.ALL_DOANH_NGHIEP,
          IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY,
          null,
          null,
          vFrom,
          vTo,
          tt.tinh_trang || 'CON_HIEU_LUC',
        );
        for (const hs of tt.ho_so_bat_buoc || []) {
          if (hs.id_dieu) insAnchor.run(normId, hs.id_dieu, 'CAN_CU_CHINH');
        }
        for (const m of tt.truong_hop_mien_giam || []) {
          if (m.id_dieu) {
            const mienNormId = `norm:mien:${tt.id}:${m.loai_mien || m.id_dieu}`;
            insNorm.run(
              mienNormId,
              tt.van_ban_chu_dao?.[0]?.slug || tt.id,
              PHAM_VI_AP_DUNG.HAI_QUAN_XNK,
              LOAI_MENH_DE.QUYEN_MIEN,
              JSON.stringify({ loai_mien: m.loai_mien || 'MIEN_GIAM' }),
              JSON.stringify({ mo_ta: m.mo_ta || '' }),
              null,
              null,
              null,
              ACTOR_MASK.ALL_DOANH_NGHIEP,
              0,
              null,
              null,
              vFrom,
              vTo,
              tt.tinh_trang || 'CON_HIEU_LUC',
            );
            insAnchor.run(mienNormId, m.id_dieu, 'NGOAI_LE_NGUONG');
            insEdge.run(mienNormId, normId, 'NGOAI_LE_CUA', 1.35, vFrom, vTo, JSON.stringify({ loai_mien: m.loai_mien || null }));
          }
        }
      }

      for (const vv of pvtmDist?.vu_viec || []) {
        const normId = `norm:pvtm:${vv.ma_vu_viec}`;
        insNorm.run(
          normId,
          vv.chuoi_quyet_dinh?.[0]?.slug || vv.ma_vu_viec,
          PHAM_VI_AP_DUNG.HAI_QUAN_XNK,
          LOAI_MENH_DE.PVTM_THUE,
          JSON.stringify({ xuat_xu_bi_ap: vv.xuat_xu_bi_ap || [], loai_bien_phap: vv.loai_bien_phap }),
          JSON.stringify({ dai_thue_suat_phan_tram: vv.dai_thue_suat_phan_tram || null }),
          null,
          (vv.ma_hs || []).slice(0, 64).join(',') || null,
          null,
          ACTOR_MASK.ALL_DOANH_NGHIEP,
          IMPACT_FLAGS.TT_05_AP_THUE_PVTM,
          JSON.stringify({ ma: ['TT_05_AP_THUE_PVTM'] }),
          null,
          kiemNgayOrMax(vv.hieu_luc_tu, '1970-01-01'),
          kiemNgayOrMax(vv.het_hieu_luc_tu, '9999-12-31'),
          vv.trang_thai === 'HET_HIEU_LUC' ? 'HET_HIEU_LUC' : 'CON_HIEU_LUC',
        );
      }

      for (const fta of xuatXuFtaDist?.hiep_dinh || []) {
        const normId = `norm:${fta.id}`;
        insNorm.run(
          normId,
          fta.van_ban?.[0]?.slug || fta.id,
          PHAM_VI_AP_DUNG.HAI_QUAN_XNK,
          LOAI_MENH_DE.XUAT_XU_FTA,
          JSON.stringify({ ma_fta: fta.ma_fta, mau_co: fta.mau_co || [] }),
          JSON.stringify({ ten_hiep_dinh: fta.ten_hiep_dinh }),
          null,
          null,
          null,
          ACTOR_MASK.ALL_DOANH_NGHIEP,
          IMPACT_FLAGS.TT_04_BAC_CO_MAT_UU_DAI_FTA,
          JSON.stringify({ ma: ['TT_04_BAC_CO_MAT_UU_DAI_FTA'] }),
          null,
          kiemNgayOrMax(fta.hieu_luc_tu, '1970-01-01'),
          kiemNgayOrMax(fta.het_hieu_luc_tu, '9999-12-31'),
          fta.tinh_trang || 'CON_HIEU_LUC',
        );
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Biên dịch toàn bộ bảng `legal_norms` + `norm_edges` sang mảng CSR trong RAM (0 BigInt).
   */
  function bienDichCsrQuyPham() {
    const norms = db.prepare('SELECT * FROM legal_norms ORDER BY norm_id ASC').all();
    const edges = db.prepare('SELECT * FROM norm_edges ORDER BY src_id ASC, dst_id ASC').all();
    const N = norms.length;
    const idToIdx = new Map();
    const domainMask = new Uint8Array(N); // 1=HAI_QUAN_XNK, 2=THUE_NOI_DIA_HOA_DON, 3=CHUNG_TOAN_QUOC
    const actorMask = new Uint8Array(N);
    const impactFlags = new Uint16Array(N);
    for (let i = 0; i < N; i += 1) {
      idToIdx.set(norms[i].norm_id, i);
      const pv = norms[i].pham_vi_ap_dung;
      domainMask[i] = pv === PHAM_VI_AP_DUNG.THUE_NOI_DIA_HOA_DON
        ? 2
        : pv === PHAM_VI_AP_DUNG.CHUNG_TOAN_QUOC
          ? 3
          : 1;
      actorMask[i] = Number(norms[i].actor_mask ?? ACTOR_MASK.ALL_DOANH_NGHIEP) & 0xff;
      impactFlags[i] = Number(norms[i].impact_flags ?? 0) & 0xffff;
    }
    const buckets = Array.from({ length: N }, () => []);
    for (const e of edges) {
      const u = idToIdx.get(e.src_id);
      const v = idToIdx.get(e.dst_id);
      if (u === undefined || v === undefined) continue;
      const eCode = LOAI_CANH_MENH_DE[e.edge_type] || 5;
      buckets[u].push({ to: v, w: Number(e.weight || 1.0), type: eCode });
    }
    const rowPtr = new Int32Array(N + 1);
    let totalEdges = 0;
    for (let i = 0; i < N; i += 1) {
      rowPtr[i] = totalEdges;
      totalEdges += buckets[i].length;
    }
    rowPtr[N] = totalEdges;
    const colIdx = new Int32Array(totalEdges);
    const weights = new Float64Array(totalEdges);
    const edgeTypes = new Uint8Array(totalEdges);
    let cursor = 0;
    for (let i = 0; i < N; i += 1) {
      for (const item of buckets[i]) {
        colIdx[cursor] = item.to;
        weights[cursor] = item.w;
        edgeTypes[cursor] = item.type;
        cursor += 1;
      }
    }
    return {
      schema: NORM_GRAPH_SCHEMA,
      phien_ban_luoc_do: NORM_GRAPH_VERSION,
      so_menh_de: N,
      so_canh: totalEdges,
      norms,
      idToIdx,
      domainMask,
      actorMask,
      impactFlags,
      rowPtr,
      colIdx,
      weights,
      edgeTypes,
    };
  }

  const qTaiNgay = db.prepare(`
    SELECT n.*, GROUP_CONCAT(a.unit_eid || '|' || a.vai_tro_neo, ';') AS anchors
    FROM legal_norms n
    LEFT JOIN norm_unit_anchors a ON a.norm_id = n.norm_id
    WHERE n.valid_from <= ? AND ? < n.valid_to
    GROUP BY n.norm_id
    ORDER BY n.valid_from DESC, n.norm_id ASC
  `);

  function truyVanTaiNgay(taiNgay, { loaiMenhDe = null, phamViApDung = null } = {}) {
    const ngay = kiemNgayOrMax(taiNgay);
    const rows = qTaiNgay.all(ngay, ngay);
    return rows.filter((r) => {
      if (loaiMenhDe && r.loai_menh_de !== loaiMenhDe) return false;
      if (phamViApDung && r.pham_vi_ap_dung !== phamViApDung) return false;
      return true;
    });
  }

  function layNgoaiLeVaKhacPhuc(normId, taiNgay = null) {
    const rows = db.prepare(`
      SELECT e.edge_type, e.weight, n.*, u.verbatim_nfc, u.trang_dau, u.trang_cuoi, u.van_sha256, u.sha256_pdf, u.unit_eid
      FROM norm_edges e
      JOIN legal_norms n ON n.norm_id = e.src_id
      LEFT JOIN norm_unit_anchors a ON a.norm_id = n.norm_id
      LEFT JOIN legal_units u ON u.unit_eid = a.unit_eid
      WHERE e.dst_id = ? AND e.edge_type IN ('NGOAI_LE_CUA', 'KHAC_PHUC_CHO')
      ORDER BY e.weight DESC, n.norm_id ASC
    `).all(normId);
    if (!taiNgay) return rows;
    const ngay = kiemNgayOrMax(taiNgay);
    return rows.filter((r) => r.valid_from <= ngay && ngay < r.valid_to);
  }

  function layNgoaiLeVaKhacPhucTheoDieuKhoan(slug, dieu, khoan = null, taiNgay = null, phan = null) {
    const pSuffix = phan ? `:p${phan}` : '';
    const candidates = khoan != null
      ? [`norm:${slug}:d${dieu}:k${khoan}${pSuffix}`, `norm:${slug}:d${dieu}${pSuffix}`]
      : (phan ? [`norm:${slug}:d${dieu}${pSuffix}`] : []);
    const seen = new Map();
    for (const nid of candidates) {
      for (const r of layNgoaiLeVaKhacPhuc(nid, taiNgay)) {
        if (!seen.has(r.norm_id)) seen.set(r.norm_id, r);
      }
    }
    if (seen.size === 0) {
      const prefix = `norm:${slug}:d${dieu}%${pSuffix}`;
      const matchedIds = db.prepare('SELECT norm_id FROM legal_norms WHERE norm_id LIKE ? LIMIT 8').all(prefix);
      for (const row of matchedIds) {
        if (!phan && row.norm_id.includes(':p')) continue;
        for (const r of layNgoaiLeVaKhacPhuc(row.norm_id, taiNgay)) {
          if (!seen.has(r.norm_id)) seen.set(r.norm_id, r);
        }
      }
    }
    return [...seen.values()];
  }

  function layQuyTacHeSoVanBan(docSlug) {
    if (!docSlug) return null;
    const row = db.prepare('SELECT * FROM doc_actor_multiplier_rules WHERE doc_slug = ?').get(docSlug);
    if (!row) return null;
    return {
      ...row,
      exceptions: row.exceptions_json ? JSON.parse(row.exceptions_json) : { indiv_only_dieu: [], shared_dieu: [], shared_clauses: [] },
    };
  }

  function layHoSoTacDongDoanhNghiepTheoVanBan(docSlug, {
    taiNgay = null,
    chuThe = 'DOANH_NGHIEP',
    limit = 16,
    preferUnitEids = [],
    preferDieus = [],
  } = {}) {
    if (!docSlug) return { doc_slug: docSlug, chu_the: chuThe, quy_tac_he_so: null, tru_tui_tien: [], tru_danh_du_sinh_mang: [] };
    const rule = layQuyTacHeSoVanBan(docSlug);
    const ngay = taiNgay ? kiemNgayOrMax(taiNgay) : null;
    const maskReq = CHU_THE_TO_MASK[chuThe] ?? ACTOR_MASK.ALL_DOANH_NGHIEP;
    const rows = db.prepare(`
      SELECT n.*, u.unit_eid, u.verbatim_nfc, u.van_sha256, u.trang_dau, u.trang_cuoi
      FROM legal_norms n
      LEFT JOIN norm_unit_anchors a ON a.norm_id = n.norm_id
      LEFT JOIN legal_units u ON u.unit_eid = a.unit_eid
      WHERE n.doc_slug = ? AND n.impact_flags > 0
      ORDER BY n.norm_id ASC
    `).all(docSlug);

    const preferEidSet = new Set((preferUnitEids || []).filter(Boolean));
    const preferDieuSet = new Set((preferDieus || []).filter((d) => Number.isInteger(Number(d))).map(Number));
    const sortedRows = [...rows].sort((a, b) => {
      const scoreRow = (r) => {
        let s = 0;
        if (r.unit_eid && preferEidSet.has(r.unit_eid)) s += 100;
        let hdkR = {};
        try { hdkR = r.hanh_vi_dieu_kien_json ? JSON.parse(r.hanh_vi_dieu_kien_json) : {}; } catch { /* ignore */ }
        if (hdkR.dieu != null && preferDieuSet.has(Number(hdkR.dieu))) s += 40;
        let ttR = {};
        try { ttR = r.tui_tien_json ? JSON.parse(r.tui_tien_json) : {}; } catch { /* ignore */ }
        if (ttR.min_raw != null || (ttR.ty_le_phan_tram?.length || 0) > 0 || (ttR.so_lan_thue?.length || 0) > 0) s += 10;
        return s;
      };
      return scoreRow(b) - scoreRow(a) || (a.norm_id < b.norm_id ? -1 : a.norm_id > b.norm_id ? 1 : 0);
    });

    const truTuiTien = [];
    const truDanhDu = [];
    const seenNorm = new Set();
    for (const r of sortedRows) {
      if (seenNorm.has(r.norm_id)) continue;
      if (ngay && (r.valid_from > ngay || ngay >= r.valid_to)) continue;
      if ((Number(r.actor_mask) & maskReq) === 0) continue;
      seenNorm.add(r.norm_id);

      const hdk = r.hanh_vi_dieu_kien_json ? JSON.parse(r.hanh_vi_dieu_kien_json) : {};
      const tt = r.tui_tien_json ? JSON.parse(r.tui_tien_json) : { ma: [] };
      const dd = r.danh_du_json ? JSON.parse(r.danh_du_json) : { ma: [] };
      const mucPhat = tinhMucPhatTheoChuThe(r, rule, chuThe);
      const quoteShort = String(r.verbatim_nfc || '').trim().slice(0, 220);

      if ((tt.ma || []).length > 0 && truTuiTien.length < limit) {
        truTuiTien.push({
          norm_id: r.norm_id,
          unit_eid: r.unit_eid || null,
          van_sha256: r.van_sha256 || null,
          dieu: hdk.dieu ?? null,
          khoan: hdk.khoan ?? null,
          ma_tac_dong: tt.ma,
          nhan_tac_dong: tt.ma.map((k) => layNhanTacDongTheoChuThe(k, chuThe)),
          muc_phat_quy_doi: mucPhat,
          trich_nguyen_van_ngan: quoteShort,
        });
      }
      if ((dd.ma || []).length > 0 && truDanhDu.length < limit) {
        truDanhDu.push({
          norm_id: r.norm_id,
          unit_eid: r.unit_eid || null,
          van_sha256: r.van_sha256 || null,
          dieu: hdk.dieu ?? null,
          khoan: hdk.khoan ?? null,
          ma_tac_dong: dd.ma,
          muc_nghiem_trong: dd.muc_nghiem_trong_toi_da || 2,
          nhan_tac_dong: dd.ma.map((k) => layNhanTacDongTheoChuThe(k, chuThe)),
          trich_nguyen_van_ngan: quoteShort,
        });
      }
    }
    return {
      doc_slug: docSlug,
      chu_the: chuThe,
      quy_tac_he_so: rule,
      tru_tui_tien: truTuiTien,
      tru_danh_du_sinh_mang: truDanhDu,
    };
  }

  function thongKeTacDongToanKho({ taiNgay = null } = {}) {
    const ngay = taiNgay ? kiemNgayOrMax(taiNgay) : null;
    const rows = db.prepare(`
      SELECT doc_slug, actor_mask, impact_flags, valid_from, valid_to
      FROM legal_norms
      WHERE impact_flags > 0
    `).all();
    const theoCo = Object.fromEntries(Object.keys(IMPACT_FLAGS).map((k) => [k, 0]));
    const docSet = new Set();
    let tongMenhDeTacDong = 0;
    let tongTacDongDoanhNghiep = 0;
    for (const r of rows) {
      if (ngay && (r.valid_from > ngay || ngay >= r.valid_to)) continue;
      tongMenhDeTacDong += 1;
      if ((Number(r.actor_mask) & ACTOR_MASK.ALL_DOANH_NGHIEP) !== 0) {
        tongTacDongDoanhNghiep += 1;
        docSet.add(r.doc_slug);
      }
      for (const [k, bit] of Object.entries(IMPACT_FLAGS)) {
        if ((Number(r.impact_flags) & bit) !== 0) theoCo[k] += 1;
      }
    }
    return {
      so_van_ban_co_tac_dong_doanh_nghiep: docSet.size,
      tong_menh_de_co_tac_dong: tongMenhDeTacDong,
      tong_menh_de_ap_dung_doanh_nghiep: tongTacDongDoanhNghiep,
      theo_co: theoCo,
    };
  }

  function thongKe() {
    return {
      schema: NORM_GRAPH_SCHEMA,
      phien_ban_luoc_do: NORM_GRAPH_VERSION,
      so_actors: Number(db.prepare('SELECT COUNT(*) AS c FROM compliance_actors').get().c || 0),
      so_multiplier_rules: Number(db.prepare('SELECT COUNT(*) AS c FROM doc_actor_multiplier_rules').get().c || 0),
      so_units: Number(db.prepare('SELECT COUNT(*) AS c FROM legal_units').get().c || 0),
      so_norms: Number(db.prepare('SELECT COUNT(*) AS c FROM legal_norms').get().c || 0),
      so_anchors: Number(db.prepare('SELECT COUNT(*) AS c FROM norm_unit_anchors').get().c || 0),
      so_edges: Number(db.prepare('SELECT COUNT(*) AS c FROM norm_edges').get().c || 0),
    };
  }

  return {
    schema: NORM_GRAPH_SCHEMA,
    phien_ban_luoc_do: NORM_GRAPH_VERSION,
    db,
    napTuKho,
    bienDichCsrQuyPham,
    truyVanTaiNgay,
    layNgoaiLeVaKhacPhuc,
    layNgoaiLeVaKhacPhucTheoDieuKhoan,
    layQuyTacHeSoVanBan,
    layHoSoTacDongDoanhNghiepTheoVanBan,
    thongKeTacDongToanKho,
    thongKe,
    close() { db.close(); },
  };
}

export async function taoKhoDoThiMenhDeSqlite(opts = {}) {
  const { DatabaseSync } = await import('node:sqlite');
  return taoInstanceTuDatabaseSync(DatabaseSync, opts);
}

export function taoBoChiMucDoThiQuyPham(opts = {}) {
  const { DatabaseSync } = requireNode('node:sqlite');
  return taoInstanceTuDatabaseSync(DatabaseSync, opts);
}

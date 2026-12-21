// Sổ đăng ký & dựng gói dist/thu-tuc.json (chuan_thu_tuc: thu-tuc@1, lop_du_lieu: LUAT).
// Ranh giới tuyệt đối với hs-code-api: chỉ giữ sự thật pháp lý các thủ tục quản lý chuyên ngành
// (mã thủ tục, bộ quản lý, cơ quan thực hiện, cổng NSW, hồ sơ bắt buộc neo điều khoản nguyên văn
// có vân tay SHA-256, thời hạn giải quyết SLA, trường hợp miễn giảm và liên kết danh-muc/*.csv) —
// không phân loại mã HS, không giải thích 6 quy tắc GIR, không tính thuế MFN/FTA/VAT.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, khoa, boDau, bacNguon, homNay, LUOC_DO_PHIEN_BAN } from './registry.mjs';
import { LOP_DU_LIEU, tinhVanTay, idDieuKhoan } from './van-tay.mjs';
import { docDieuKhoanDayDu } from './dieu-khoan-dist.mjs';
import { chuanHoaTaiNgay } from './hieu-luc-theo-ngay.mjs';

export const CHUAN_THU_TUC = 'thu-tuc@1';
export const GIAY_PHEP = 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/';
export const MIEN_TRU = 'Tham khảo, không phải tư vấn pháp lý. Xem và đối chiếu văn bản gốc nguồn bậc A trước khi áp dụng.';

export const BO_QUAN_LY = Object.freeze([
  'BYT',
  'BNNMT',
  'BKHCN',
  'BCT',
  'BXD',
  'BCA',
]);

export const LOAI_NGHIA_VU = Object.freeze([
  'GIAY_PHEP',
  'KTCL_NHOM_2',
  'HOP_QUY',
  'KIEM_DICH',
  'ATTP',
  'CONG_BO',
  'KHAI_BAO',
  'HAN_NGACH',
  'HIEU_SUAT_NANG_LUONG',
]);

export const THOI_DIEM_KIEM_TRA = Object.freeze([
  'TRUOC_KHI_NK',
  'TRUOC_THONG_QUAN',
  'SAU_THONG_QUAN',
  'TRUOC_LUU_THONG',
]);

export const VAI_TRO_VAN_BAN_THU_TUC = Object.freeze([
  'QUY_DINH_CHINH',
  'SUA_DOI_BO_SUNG',
  'DANH_MUC_HS',
  'QUY_CHUAN_KY_THUAT',
]);

export const DON_VI_THOI_HAN = Object.freeze([
  'NGAY_LAM_VIEC',
  'NGAY',
  'GIO',
  'TUC_THI',
  'THEO_LOAI_HO_SO',
]);

export const MUC_DICH_NHAP_KHAU = Object.freeze([
  'KINH_DOANH_TIEU_THU',
  'SAN_XUAT_NOI_BO',
  'GIA_CONG_SXXK',
  'NGHIEN_CUU_THU_NGHIEM_MAU',
  'BAO_HANH_SUA_CHUA_THAY_THE',
  'HOI_CHO_TRIEN_LAM_TNTX',
  'QUA_BIEU_QUA_TANG_TAI_SAN_DI_CHUYEN',
  'VIEN_TRO_NHAN_DAO_Y_TE_CA_NHAN',
  'HANH_LY_CA_NHAN',
  'BUU_CHINH_TMDT',
  'GIA_CONG_SXXK_XUAT_KHAU',
  'MAU_THU_NGHIEM_NGHIEN_CUU',
  'BAO_HANH_SUA_CHUA',
  'TAM_NHAP_TAI_XUAT_HOI_CHO',
  'HANH_LY_QUA_BIEU_CA_NHAN',
  'VIEN_TRO_NHAN_DAO',
  'TAO_TAI_SAN_CO_DINH',
  'KHO_NGOAI_QUAN_QUA_CANH',
  'QUA_CANH',
  'TRUNG_CHUYEN',
  'KHO_XANG_DAU_DU_DIEU_KIEN',
  'DONG_CHUNG_CFS',
  'CUA_HANG_MIEN_THUE',
  'AN_NINH_QUOC_PHONG',
]);

const BO_QUAN_LY_SET = new Set(BO_QUAN_LY);
const LOAI_NGHIA_VU_SET = new Set(LOAI_NGHIA_VU);
const THOI_DIEM_SET = new Set(THOI_DIEM_KIEM_TRA);
const VAI_TRO_VB_SET = new Set(VAI_TRO_VAN_BAN_THU_TUC);
const DON_VI_SET = new Set(DON_VI_THOI_HAN);

const RE_NGAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_MA_THU_TUC = /^[A-Z0-9-]+$/;
const RE_ID_DIEU = /^vb:([a-z0-9-]+):d:(\d+)(?::k:([^:\s]+))?(?::dm:([^:\s]+))?$/;
const RE_DANH_MUC_CSV = /^danh-muc\/[a-z0-9-]+\.csv$/;
const RE_CHUONG_HS = /^\d{2}$/;

const TRUONG_CAM_HS_API = new Set([
  'thue_suat',
  'muc_thue',
  'bieu_thue_chi_tiet',
  'thue_mfn',
  'thue_fta',
  'phan_loai_gir',
  'bang_thue_cong_ty',
  'ma_hs_thue',
]);

function laNgayHopLe(v) {
  if (typeof v !== 'string') return false;
  const m = v.trim().match(RE_NGAY);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function chonNguonBacA(d, so) {
  const ds = (d?.nguon || []).filter((n) => n?.url && bacNguon(n.url, so?.nguon || {}) === 'A');
  if (!ds.length) return null;
  const uuTienPdf = ds.find((n) => /\.pdf(?:$|\?)/i.test(n.url) || /\/file\//i.test(n.url));
  return (uuTienPdf || ds[0]).url;
}

function taoBanDoDieuKhoanDayDu(root) {
  const { fullBySlug } = docDieuKhoanDayDu(root);
  const clauseById = new Map();
  for (const [slug, items] of fullBySlug.entries()) {
    for (const c of items) {
      const id = idDieuKhoan(slug, c.dieu, c.khoan, c.diem);
      clauseById.set(id, {
        id,
        slug,
        dieu: String(c.dieu),
        khoan: c.khoan != null ? String(c.khoan) : null,
        diem: c.diem != null ? String(c.diem) : null,
        noi_dung: c.noi_dung,
        van_dieu: tinhVanTay(c.noi_dung || ''),
      });
    }
  }
  return clauseById;
}

function quetTruongCam(obj, prefix, loi) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => quetTruongCam(item, `${prefix}[${i}]`, loi));
    return;
  }
  for (const [k, val] of Object.entries(obj)) {
    if (TRUONG_CAM_HS_API.has(k)) {
      loi.push(`${prefix} vi phạm ranh giới hs-code-api: không được chứa trường thuế suất / phân loại "${k}"`);
    }
    if (val && typeof val === 'object') {
      quetTruongCam(val, `${prefix}.${k}`, loi);
    }
  }
}

/** Đọc tệp registry/thu-tuc-chuyen-nganh.yaml; trả null nếu không tồn tại. */
export function docThuTucChuyenNganh(root = ROOT) {
  const tep = join(root, 'registry', 'thu-tuc-chuyen-nganh.yaml');
  if (!existsSync(tep)) return null;
  const parsed = yaml.load(readFileSync(tep, 'utf8'), { schema: yaml.CORE_SCHEMA });
  return parsed ?? null;
}

/**
 * Kiểm chuẩn dữ liệu thủ tục chuyên ngành đối với sổ đăng ký `so` và kho điều khoản/danh mục tại `root`.
 * Trả mảng chuỗi lỗi (`[]` nếu sạch).
 */
export function kiemTraThuTucChuyenNganh(doc, so, root = ROOT) {
  const loi = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return ['thu-tuc-chuyen-nganh.yaml phải là object hợp lệ'];
  }
  quetTruongCam(doc, 'thu-tuc-chuyen-nganh.yaml', loi);

  if (doc.chuan_thu_tuc !== CHUAN_THU_TUC) {
    loi.push(`chuan_thu_tuc phải là "${CHUAN_THU_TUC}" (nhận "${doc.chuan_thu_tuc}")`);
  }
  if (!Array.isArray(doc.thu_tuc) || !doc.thu_tuc.length) {
    loi.push('thiếu thu_tuc[] (phải là danh sách không rỗng)');
    return loi;
  }

  const clauseById = taoBanDoDieuKhoanDayDu(root);
  const bySlug = new Map((so?.vanBan || []).map((d) => [d._slug, d]));

  const kiemThamChieuDieu = (rawIdDieu, rawSoHieu, rawDieu, pathAt, batBuoc = false) => {
    if (rawIdDieu === null || rawIdDieu === undefined) {
      if (batBuoc) {
        loi.push(`${pathAt} thiếu id_dieu`);
        return;
      }
      if (rawSoHieu !== null && rawSoHieu !== undefined) {
        if (typeof rawSoHieu !== 'string' || !rawSoHieu.trim()) {
          loi.push(`${pathAt}.so_hieu nếu khai phải là chuỗi không rỗng hoặc null`);
        } else if (!so?.theoKhoa?.get(khoa(rawSoHieu))?.length) {
          loi.push(`${pathAt}.so_hieu "${rawSoHieu}" không tồn tại trong so.theoKhoa`);
        }
      }
      if (rawDieu !== null && rawDieu !== undefined && String(rawDieu).trim() === '') {
        loi.push(`${pathAt}.dieu nếu khai phải là chuỗi/số điều không rỗng hoặc null`);
      }
      return;
    }

    if (typeof rawIdDieu !== 'string' || !RE_ID_DIEU.test(rawIdDieu.trim())) {
      loi.push(`${pathAt} id_dieu "${rawIdDieu}" không đúng định dạng vb:<slug>:d:<dieu>[:k:<khoan>][:dm:<diem>]`);
      return;
    }
    const cleanId = rawIdDieu.trim();
    const clause = clauseById.get(cleanId);
    if (!clause) {
      loi.push(`${pathAt} id_dieu "${cleanId}" không tồn tại trong data/dieu-khoan-day-du/<slug>.dieu.jsonl`);
      return;
    }

    const vb = bySlug.get(clause.slug);
    if (!vb) {
      loi.push(`${pathAt} slug "${clause.slug}" của id_dieu "${cleanId}" không tồn tại trong sổ văn bản`);
      return;
    }

    if (rawSoHieu !== null && rawSoHieu !== undefined) {
      if (typeof rawSoHieu !== 'string' || !rawSoHieu.trim()) {
        loi.push(`${pathAt}.so_hieu phải là chuỗi không rỗng`);
      } else if (!so?.theoKhoa?.get(khoa(rawSoHieu))?.length) {
        loi.push(`${pathAt}.so_hieu "${rawSoHieu}" không tồn tại trong so.theoKhoa`);
      } else if (khoa(rawSoHieu) !== khoa(vb.so_hieu)) {
        loi.push(`${pathAt}.so_hieu "${rawSoHieu}" không khớp văn bản "${vb.so_hieu}" của ${cleanId}`);
      }
    }

    if (rawDieu !== null && rawDieu !== undefined) {
      if (String(rawDieu).trim() !== clause.dieu) {
        loi.push(`${pathAt}.dieu "${rawDieu}" không khớp Điều ${clause.dieu} của ${cleanId}`);
      }
    }
  };

  const seenMa = new Set();
  doc.thu_tuc.forEach((tt, idx) => {
    const rawMa = typeof tt?.ma_thu_tuc === 'string' ? tt.ma_thu_tuc.trim() : '';
    const at = rawMa ? `thu_tuc[${idx}] (${rawMa})` : `thu_tuc[${idx}]`;
    if (!tt || typeof tt !== 'object' || Array.isArray(tt)) {
      loi.push(`${at} phải là object`);
      return;
    }

    if (!rawMa) {
      loi.push(`${at} thiếu ma_thu_tuc`);
    } else {
      if (!RE_MA_THU_TUC.test(rawMa)) {
        loi.push(`${at} ma_thu_tuc "${rawMa}" chỉ được dùng chữ hoa A-Z, số 0-9 và gạch ngang`);
      }
      const keyMa = rawMa.toUpperCase();
      if (seenMa.has(keyMa)) loi.push(`${at} trùng ma_thu_tuc "${rawMa}"`);
      seenMa.add(keyMa);
    }

    if (typeof tt.ten_thu_tuc !== 'string' || !tt.ten_thu_tuc.trim()) {
      loi.push(`${at} thiếu ten_thu_tuc`);
    }
    if (!BO_QUAN_LY_SET.has(tt.bo_quan_ly)) {
      loi.push(`${at} bo_quan_ly "${tt.bo_quan_ly}" không hợp lệ (${BO_QUAN_LY.join(', ')})`);
    }
    if (typeof tt.co_quan_thuc_hien !== 'string' || !tt.co_quan_thuc_hien.trim()) {
      loi.push(`${at} thiếu co_quan_thuc_hien`);
    }
    if (!LOAI_NGHIA_VU_SET.has(tt.loai_nghia_vu)) {
      loi.push(`${at} loai_nghia_vu "${tt.loai_nghia_vu}" không hợp lệ (${LOAI_NGHIA_VU.join(', ')})`);
    }
    if (!THOI_DIEM_SET.has(tt.thoi_diem_kiem_tra)) {
      loi.push(`${at} thoi_diem_kiem_tra "${tt.thoi_diem_kiem_tra}" không hợp lệ (${THOI_DIEM_KIEM_TRA.join(', ')})`);
    }

    // Cổng thông tin Một cửa quốc gia (NSW)
    const nsw = tt.cong_nsw;
    if (!nsw || typeof nsw !== 'object' || Array.isArray(nsw)) {
      loi.push(`${at}.cong_nsw phải là object {co_tren_nsw, ma_tthc, ghi_chu}`);
    } else {
      if (typeof nsw.co_tren_nsw !== 'boolean') {
        loi.push(`${at}.cong_nsw.co_tren_nsw phải là boolean`);
      }
      if (nsw.ma_tthc !== null && nsw.ma_tthc !== undefined && (typeof nsw.ma_tthc !== 'string' || !nsw.ma_tthc.trim())) {
        loi.push(`${at}.cong_nsw.ma_tthc phải là chuỗi không rỗng hoặc null`);
      }
      if (nsw.ghi_chu !== null && nsw.ghi_chu !== undefined && (typeof nsw.ghi_chu !== 'string' || !nsw.ghi_chu.trim())) {
        loi.push(`${at}.cong_nsw.ghi_chu phải là chuỗi không rỗng hoặc null`);
      }
    }

    // Hiệu lực theo ngày
    if (!laNgayHopLe(tt.hieu_luc_tu)) {
      loi.push(`${at} hieu_luc_tu "${tt.hieu_luc_tu}" phải đúng định dạng lịch YYYY-MM-DD`);
    }
    if (tt.het_hieu_luc_tu !== null && tt.het_hieu_luc_tu !== undefined && !laNgayHopLe(tt.het_hieu_luc_tu)) {
      loi.push(`${at} het_hieu_luc_tu "${tt.het_hieu_luc_tu}" phải đúng định dạng lịch YYYY-MM-DD hoặc null`);
    }
    if (tt.het_hieu_luc_tu && laNgayHopLe(tt.hieu_luc_tu) && laNgayHopLe(tt.het_hieu_luc_tu) && tt.het_hieu_luc_tu < tt.hieu_luc_tu) {
      loi.push(`${at} het_hieu_luc_tu (${tt.het_hieu_luc_tu}) trước hieu_luc_tu (${tt.hieu_luc_tu})`);
    }

    // Văn bản chủ đạo
    if (!Array.isArray(tt.van_ban_chu_dao) || !tt.van_ban_chu_dao.length) {
      loi.push(`${at}.van_ban_chu_dao phải là danh sách không rỗng`);
    } else {
      const seenVb = new Set();
      let coVanBanConHieuLuc = false;
      tt.van_ban_chu_dao.forEach((vbItem, j) => {
        const vbAt = `${at}.van_ban_chu_dao[${j}]`;
        if (!vbItem || typeof vbItem !== 'object' || Array.isArray(vbItem)) {
          loi.push(`${vbAt} phải là object {so_hieu, vai_tro}`);
          return;
        }
        const sh = typeof vbItem.so_hieu === 'string' ? vbItem.so_hieu.trim() : '';
        if (!sh) {
          loi.push(`${vbAt} thiếu so_hieu`);
          return;
        }
        const k = khoa(sh);
        if (seenVb.has(k)) loi.push(`${vbAt} trùng so_hieu "${sh}"`);
        seenVb.add(k);

        if (!VAI_TRO_VB_SET.has(vbItem.vai_tro)) {
          loi.push(`${vbAt} (${sh}) vai_tro "${vbItem.vai_tro}" không hợp lệ (${VAI_TRO_VAN_BAN_THU_TUC.join(', ')})`);
        }
        if (vbItem.hieu_luc_tu != null && !laNgayHopLe(vbItem.hieu_luc_tu)) {
          loi.push(`${vbAt} (${sh}) hieu_luc_tu "${vbItem.hieu_luc_tu}" phải dạng YYYY-MM-DD`);
        }
        if (vbItem.het_hieu_luc_tu != null && !laNgayHopLe(vbItem.het_hieu_luc_tu)) {
          loi.push(`${vbAt} (${sh}) het_hieu_luc_tu "${vbItem.het_hieu_luc_tu}" phải dạng YYYY-MM-DD hoặc null`);
        }

        const docs = so?.theoKhoa?.get(k);
        if (!docs || !docs.length) {
          loi.push(`${vbAt} so_hieu "${sh}" không tồn tại trong so.theoKhoa`);
          return;
        }
        if (docs[0].tinh_trang === 'CON_HIEU_LUC' || docs[0].tinh_trang === 'HET_HIEU_LUC_MOT_PHAN') {
          coVanBanConHieuLuc = true;
        }
      });
      if (!tt.het_hieu_luc_tu && !coVanBanConHieuLuc) {
        loi.push(`${at} đang mở hiệu lực nhưng không có văn bản nào CON_HIEU_LUC / HET_HIEU_LUC_MOT_PHAN trong van_ban_chu_dao`);
      }
    }

    // Hồ sơ bắt buộc (>= 1 mục, bắt buộc id_dieu tồn tại thật trong .dieu.jsonl)
    if (!Array.isArray(tt.ho_so_bat_buoc) || !tt.ho_so_bat_buoc.length) {
      loi.push(`${at}.ho_so_bat_buoc phải là danh sách không rỗng (>= 1 mục)`);
    } else {
      const seenHsDieu = new Set();
      tt.ho_so_bat_buoc.forEach((hsItem, j) => {
        const hsAt = `${at}.ho_so_bat_buoc[${j}]`;
        if (!hsItem || typeof hsItem !== 'object' || Array.isArray(hsItem)) {
          loi.push(`${hsAt} phải là object {id_dieu, so_hieu, dieu, tom_tat_thanh_phan}`);
          return;
        }
        if (typeof hsItem.tom_tat_thanh_phan !== 'string' || !hsItem.tom_tat_thanh_phan.trim()) {
          loi.push(`${hsAt} thiếu tom_tat_thanh_phan`);
        }
        if (typeof hsItem.id_dieu === 'string' && hsItem.id_dieu.trim()) {
          const cid = hsItem.id_dieu.trim();
          if (seenHsDieu.has(cid)) loi.push(`${hsAt} trùng id_dieu "${cid}"`);
          seenHsDieu.add(cid);
        }
        kiemThamChieuDieu(hsItem.id_dieu, hsItem.so_hieu, hsItem.dieu, hsAt, true);
      });
    }

    // Thời hạn giải quyết (SLA)
    const sla = tt.thoi_han_giai_quyet;
    if (!sla || typeof sla !== 'object' || Array.isArray(sla)) {
      loi.push(`${at}.thoi_han_giai_quyet phải là object {so_ngay_lam_viec, don_vi, mo_ta, id_dieu, so_hieu, dieu}`);
    } else {
      const nOk = sla.so_ngay_lam_viec === null
        || sla.so_ngay_lam_viec === undefined
        || (typeof sla.so_ngay_lam_viec === 'number' && Number.isFinite(sla.so_ngay_lam_viec) && sla.so_ngay_lam_viec >= 0);
      if (!nOk) {
        loi.push(`${at}.thoi_han_giai_quyet.so_ngay_lam_viec phải là số >= 0 hoặc null`);
      }
      if (!DON_VI_SET.has(sla.don_vi)) {
        loi.push(`${at}.thoi_han_giai_quyet.don_vi "${sla.don_vi}" không hợp lệ (${DON_VI_THOI_HAN.join(', ')})`);
      }
      if (typeof sla.mo_ta !== 'string' || !sla.mo_ta.trim()) {
        loi.push(`${at}.thoi_han_giai_quyet.mo_ta phải là chuỗi không rỗng`);
      }
      kiemThamChieuDieu(sla.id_dieu ?? null, sla.so_hieu ?? null, sla.dieu ?? null, `${at}.thoi_han_giai_quyet`, false);
    }

    // Trường hợp miễn giảm
    if (!Array.isArray(tt.truong_hop_mien_giam)) {
      loi.push(`${at}.truong_hop_mien_giam phải là mảng`);
    } else {
      tt.truong_hop_mien_giam.forEach((m, j) => {
        const mAt = `${at}.truong_hop_mien_giam[${j}]`;
        if (!m || typeof m !== 'object' || Array.isArray(m)) {
          loi.push(`${mAt} phải là object {loai_mien, dieu_kien, id_dieu, so_hieu, dieu}`);
          return;
        }
        if (typeof m.loai_mien !== 'string' || !m.loai_mien.trim()) {
          loi.push(`${mAt} thiếu loai_mien`);
        }
        if (typeof m.dieu_kien !== 'string' || !m.dieu_kien.trim()) {
          loi.push(`${mAt} thiếu dieu_kien`);
        }
        kiemThamChieuDieu(m.id_dieu ?? null, m.so_hieu ?? null, m.dieu ?? null, mAt, false);
        if (m.muc_dich_ap_dung !== undefined && m.muc_dich_ap_dung !== null) {
          if (!Array.isArray(m.muc_dich_ap_dung)) {
            loi.push(`${mAt}.muc_dich_ap_dung phải là mảng`);
          } else {
            for (const md of m.muc_dich_ap_dung) {
              if (typeof md !== 'string' || !MUC_DICH_NHAP_KHAU.includes(md)) {
                loi.push(`${mAt}.muc_dich_ap_dung có giá trị không hợp lệ: "${md}"`);
              }
            }
          }
        }
        if (m.loai_hinh_goi_y !== undefined && m.loai_hinh_goi_y !== null) {
          if (!Array.isArray(m.loai_hinh_goi_y)) {
            loi.push(`${mAt}.loai_hinh_goi_y phải là mảng`);
          } else {
            for (const lh of m.loai_hinh_goi_y) {
              if (typeof lh !== 'string' || !/^[A-Z][0-9]{2}$/.test(lh.trim())) {
                loi.push(`${mAt}.loai_hinh_goi_y có mã loại hình không hợp lệ: "${lh}"`);
              }
            }
          }
        }
        if (m.chung_tu_chung_minh !== undefined && m.chung_tu_chung_minh !== null) {
          if (!Array.isArray(m.chung_tu_chung_minh) || m.chung_tu_chung_minh.some((c) => typeof c !== 'string' || !c.trim())) {
            loi.push(`${mAt}.chung_tu_chung_minh phải là mảng chuỗi không rỗng`);
          }
        }
      });
    }

    // Danh mục CSV áp dụng trên đĩa
    if (!Array.isArray(tt.danh_muc_ap_dung)) {
      loi.push(`${at}.danh_muc_ap_dung phải là mảng đường dẫn danh-muc/<file>.csv`);
    } else {
      const seenDm = new Set();
      tt.danh_muc_ap_dung.forEach((rel, j) => {
        const dmAt = `${at}.danh_muc_ap_dung[${j}]`;
        if (typeof rel !== 'string' || !RE_DANH_MUC_CSV.test(rel.trim())) {
          loi.push(`${dmAt} "${rel}" phải có dạng danh-muc/<slug>.csv`);
          return;
        }
        const p = rel.trim();
        if (seenDm.has(p)) loi.push(`${dmAt} trùng đường dẫn "${p}"`);
        seenDm.add(p);
        if (!existsSync(join(root, p))) {
          loi.push(`${dmAt} tệp "${p}" không tồn tại trên đĩa`);
        }
      });
    }

    // Số hiệu văn bản gắn danh mục HS
    if (!Array.isArray(tt.so_hieu_danh_muc)) {
      loi.push(`${at}.so_hieu_danh_muc phải là mảng số hiệu văn bản`);
    } else {
      const seenShDm = new Set();
      tt.so_hieu_danh_muc.forEach((sh, j) => {
        const shAt = `${at}.so_hieu_danh_muc[${j}]`;
        if (typeof sh !== 'string' || !sh.trim()) {
          loi.push(`${shAt} phải là chuỗi số hiệu không rỗng`);
          return;
        }
        const k = khoa(sh);
        if (seenShDm.has(k)) loi.push(`${shAt} trùng số hiệu "${sh}"`);
        seenShDm.add(k);
        if (!so?.theoKhoa?.get(k)?.length) {
          loi.push(`${shAt} số hiệu "${sh}" không tồn tại trong so.theoKhoa`);
        }
      });
    }

    // Mã chương HS gợi ý (2 chữ số)
    if (!Array.isArray(tt.ma_chuong_hs_goi_y) || !tt.ma_chuong_hs_goi_y.length) {
      loi.push(`${at}.ma_chuong_hs_goi_y phải là mảng không rỗng các mã chương HS 2 chữ số`);
    } else {
      const seenCh = new Set();
      tt.ma_chuong_hs_goi_y.forEach((ch, j) => {
        const chStr = typeof ch === 'string' ? ch.trim() : '';
        const chNum = Number(chStr);
        if (!RE_CHUONG_HS.test(chStr) || chNum < 1 || chNum > 99) {
          loi.push(`${at}.ma_chuong_hs_goi_y[${j}] "${ch}" phải là chuỗi mã chương 2 chữ số (ví dụ "33", "84")`);
        } else if (seenCh.has(chStr)) {
          loi.push(`${at}.ma_chuong_hs_goi_y[${j}] trùng chương "${chStr}"`);
        } else {
          seenCh.add(chStr);
        }
      });
    }
  });

  return loi;
}

function giaiQuyetVanBanChuDao(item, so) {
  const k = khoa(item.so_hieu);
  const d = so?.theoKhoa?.get(k)?.[0] || null;
  const nguonA = item.nguon_a || chonNguonBacA(d, so);
  return {
    id: d?._slug ? `vb:${d._slug}` : null,
    so_hieu: d?.so_hieu || item.so_hieu,
    slug: d?._slug || item.slug || null,
    vai_tro: item.vai_tro,
    tinh_trang: d?.tinh_trang || null,
    hieu_luc_tu: item.hieu_luc_tu ?? d?.hieu_luc_tu ?? null,
    het_hieu_luc_tu: item.het_hieu_luc_tu !== undefined ? item.het_hieu_luc_tu : (d?.het_hieu_luc_tu ?? null),
    nguon_a: nguonA,
  };
}

function giaiQuyetThamChieuDieu(rawIdDieu, rawSoHieu, rawDieu, clauseById, bySlug, so) {
  if (!rawIdDieu) {
    const shClean = typeof rawSoHieu === 'string' && rawSoHieu.trim() ? rawSoHieu.trim() : null;
    const dDoc = shClean ? (so?.theoKhoa?.get(khoa(shClean))?.[0] || null) : null;
    return {
      id_dieu: null,
      so_hieu: dDoc?.so_hieu || shClean,
      dieu: rawDieu != null && String(rawDieu).trim() !== '' ? String(rawDieu).trim() : null,
      van_dieu: null,
    };
  }
  const cleanId = String(rawIdDieu).trim();
  const clause = clauseById.get(cleanId) || null;
  const vb = clause ? (bySlug.get(clause.slug) || null) : null;
  const shFallback = typeof rawSoHieu === 'string' && rawSoHieu.trim()
    ? (so?.theoKhoa?.get(khoa(rawSoHieu))?.[0]?.so_hieu || rawSoHieu.trim())
    : null;
  return {
    id_dieu: cleanId,
    so_hieu: vb?.so_hieu || shFallback,
    dieu: clause?.dieu || (rawDieu != null ? String(rawDieu).trim() : null),
    van_dieu: clause?.van_dieu || null,
  };
}

/** Dựng object JSON `dist/thu-tuc.json` (`chuan_thu_tuc: thu-tuc@1`, `lop_du_lieu: LUAT`). */
export function dungThuTucChuyenNganh(so, root = ROOT, today = homNay()) {
  const doc = docThuTucChuyenNganh(root);
  const rawList = Array.isArray(doc?.thu_tuc) ? doc.thu_tuc : [];
  const clauseById = taoBanDoDieuKhoanDayDu(root);
  const bySlug = new Map((so?.vanBan || []).map((d) => [d._slug, d]));

  const thuTuc = rawList.map((tt) => {
    const maThuTuc = String(tt.ma_thu_tuc || '').trim();
    const id = `tt:${maThuTuc.toLowerCase()}`;
    const nsw = tt.cong_nsw || {};
    const vanBanChuDao = (Array.isArray(tt.van_ban_chu_dao) ? tt.van_ban_chu_dao : [])
      .map((v) => giaiQuyetVanBanChuDao(v, so));

    const hoSoBatBuoc = (Array.isArray(tt.ho_so_bat_buoc) ? tt.ho_so_bat_buoc : []).map((hs) => {
      const ref = giaiQuyetThamChieuDieu(hs.id_dieu, hs.so_hieu, hs.dieu, clauseById, bySlug, so);
      return {
        id_dieu: ref.id_dieu,
        so_hieu: ref.so_hieu,
        dieu: ref.dieu,
        van_dieu: ref.van_dieu,
        tom_tat_thanh_phan: String(hs.tom_tat_thanh_phan || '').trim(),
      };
    });

    const rawSla = tt.thoi_han_giai_quyet || {};
    const slaRef = giaiQuyetThamChieuDieu(
      rawSla.id_dieu ?? null,
      rawSla.so_hieu ?? null,
      rawSla.dieu ?? null,
      clauseById,
      bySlug,
      so,
    );
    const thoiHanGiaiQuyet = {
      so_ngay_lam_viec: rawSla.so_ngay_lam_viec ?? null,
      don_vi: rawSla.don_vi || null,
      mo_ta: String(rawSla.mo_ta || '').trim(),
      id_dieu: slaRef.id_dieu,
      so_hieu: slaRef.so_hieu,
      dieu: slaRef.dieu,
    };

    const truongHopMienGiam = (Array.isArray(tt.truong_hop_mien_giam) ? tt.truong_hop_mien_giam : []).map((m) => {
      const mRef = giaiQuyetThamChieuDieu(
        m.id_dieu ?? null,
        m.so_hieu ?? null,
        m.dieu ?? null,
        clauseById,
        bySlug,
        so,
      );
      const item = {
        loai_mien: String(m.loai_mien || '').trim(),
        dieu_kien: String(m.dieu_kien || '').trim(),
        id_dieu: mRef.id_dieu,
        so_hieu: mRef.so_hieu,
        dieu: mRef.dieu,
      };
      if (Array.isArray(m.muc_dich_ap_dung)) {
        item.muc_dich_ap_dung = m.muc_dich_ap_dung.map((x) => String(x).trim()).filter(Boolean);
      }
      if (Array.isArray(m.loai_hinh_goi_y)) {
        item.loai_hinh_goi_y = m.loai_hinh_goi_y.map((x) => String(x).trim()).filter(Boolean);
      }
      if (Array.isArray(m.chung_tu_chung_minh)) {
        item.chung_tu_chung_minh = m.chung_tu_chung_minh.map((x) => String(x).trim()).filter(Boolean);
      }
      return item;
    });

    const danhMucApDung = Array.isArray(tt.danh_muc_ap_dung)
      ? tt.danh_muc_ap_dung.map((p) => String(p).trim())
      : [];

    const soHieuDanhMuc = Array.isArray(tt.so_hieu_danh_muc)
      ? tt.so_hieu_danh_muc.map((sh) => {
        const dDoc = so?.theoKhoa?.get(khoa(sh))?.[0];
        return dDoc?.so_hieu || String(sh).trim();
      })
      : [];

    const maChuongHsGoiY = Array.isArray(tt.ma_chuong_hs_goi_y)
      ? tt.ma_chuong_hs_goi_y.map((c) => String(c).trim())
      : [];

    const core = {
      id,
      ma_thu_tuc: maThuTuc,
      ten_thu_tuc: String(tt.ten_thu_tuc || '').trim(),
      bo_quan_ly: tt.bo_quan_ly,
      co_quan_thuc_hien: String(tt.co_quan_thuc_hien || '').trim(),
      loai_nghia_vu: tt.loai_nghia_vu,
      thoi_diem_kiem_tra: tt.thoi_diem_kiem_tra,
      cong_nsw: {
        co_tren_nsw: Boolean(nsw.co_tren_nsw),
        ma_tthc: nsw.ma_tthc ?? null,
        ghi_chu: nsw.ghi_chu ?? null,
      },
      hieu_luc_tu: tt.hieu_luc_tu || null,
      het_hieu_luc_tu: tt.het_hieu_luc_tu ?? null,
      van_ban_chu_dao: vanBanChuDao,
      ho_so_bat_buoc: hoSoBatBuoc,
      thoi_han_giai_quyet: thoiHanGiaiQuyet,
      truong_hop_mien_giam: truongHopMienGiam,
      danh_muc_ap_dung: danhMucApDung,
      so_hieu_danh_muc: soHieuDanhMuc,
      ma_chuong_hs_goi_y: maChuongHsGoiY,
    };

    const van = tinhVanTay(core);
    return {
      id: core.id,
      van,
      ma_thu_tuc: core.ma_thu_tuc,
      ten_thu_tuc: core.ten_thu_tuc,
      bo_quan_ly: core.bo_quan_ly,
      co_quan_thuc_hien: core.co_quan_thuc_hien,
      loai_nghia_vu: core.loai_nghia_vu,
      thoi_diem_kiem_tra: core.thoi_diem_kiem_tra,
      cong_nsw: core.cong_nsw,
      hieu_luc_tu: core.hieu_luc_tu,
      het_hieu_luc_tu: core.het_hieu_luc_tu,
      van_ban_chu_dao: core.van_ban_chu_dao,
      ho_so_bat_buoc: core.ho_so_bat_buoc,
      thoi_han_giai_quyet: core.thoi_han_giai_quyet,
      truong_hop_mien_giam: core.truong_hop_mien_giam,
      danh_muc_ap_dung: core.danh_muc_ap_dung,
      so_hieu_danh_muc: core.so_hieu_danh_muc,
      ma_chuong_hs_goi_y: core.ma_chuong_hs_goi_y,
    };
  });

  return {
    phien_ban: today,
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    chuan_thu_tuc: CHUAN_THU_TUC,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    giay_phep: GIAY_PHEP,
    ghi_nguon_chuan: `Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0, bản ${today}).`,
    mien_tru: MIEN_TRU,
    tong_thu_tuc: thuTuc.length,
    thu_tuc: thuTuc,
  };
}

/**
 * Lọc danh sách thủ tục chuyên ngành (`thu-tuc@1`) khớp với mảng số hiệu / cạnh chính sách đang áp dụng
 * (từ `traChinhSachTheoMaHs`) qua `so_hieu_danh_muc` hoặc `van_ban_chu_dao[].so_hieu`,
 * bỏ qua các cạnh cấm nhập khẩu (`loai_tac_dong === 'CAM_NHAP_KHAU'`) hoặc cắt giảm (`CAT_GIAM_KIEM_TRA`),
 * đối chiếu mã chương 2 chữ số với `ma_chuong_hs_goi_y` khi truyền `opts.maHs` (`opts.ma_hs`),
 * và đang có hiệu lực tại mốc `taiNgay` (`YYYY-MM-DD`, hoặc hiện hành nếu bỏ trống).
 */
export function locThuTucTheoSoHieuVaNgay(thuTucDist, danhSachSoHieu, opts = {}) {
  const rawTaiNgay = typeof opts === 'string'
    ? opts
    : (opts && typeof opts === 'object' ? (opts.taiNgay ?? opts.tai_ngay ?? null) : null);
  const chuanNgay = chuanHoaTaiNgay(rawTaiNgay);
  if (!chuanNgay.hopLe) throw new Error(chuanNgay.loi);

  const rawMaHs = opts && typeof opts === 'object' ? (opts.maHs ?? opts.ma_hs ?? null) : null;
  const maHsSach = rawMaHs !== null && rawMaHs !== undefined
    ? String(rawMaHs).replace(/[.\s-]/g, '').trim()
    : '';
  const chuongHs = /^\d{2,}$/.test(maHsSach) ? maHsSach.slice(0, 2) : null;

  if (!Array.isArray(danhSachSoHieu) || !danhSachSoHieu.length) return [];
  const inputKhoaSet = new Set();
  for (const item of danhSachSoHieu) {
    if (item && typeof item === 'object') {
      if (item.loai_tac_dong === 'CAM_NHAP_KHAU' || item.loai_tac_dong === 'CAT_GIAM_KIEM_TRA') {
        continue;
      }
    }
    const raw = typeof item === 'string' ? item : item?.so_hieu;
    if (typeof raw === 'string' && raw.trim()) {
      const k = khoa(raw);
      if (k) inputKhoaSet.add(k);
    }
  }
  if (!inputKhoaSet.size) return [];

  const ds = Array.isArray(thuTucDist)
    ? thuTucDist
    : (Array.isArray(thuTucDist?.thu_tuc) ? thuTucDist.thu_tuc : []);
  if (!ds.length) return [];

  const dNgay = chuanNgay.giaTri;
  const mocHienHanh = typeof thuTucDist?.phien_ban === 'string' && RE_NGAY.test(thuTucDist.phien_ban)
    ? thuTucDist.phien_ban
    : homNay();
  const mocDoiChieu = dNgay || mocHienHanh;
  const ketQua = [];

  for (const tt of ds) {
    if (!tt || typeof tt !== 'object') continue;
    if (chuongHs && Array.isArray(tt.ma_chuong_hs_goi_y) && tt.ma_chuong_hs_goi_y.length > 0) {
      if (!tt.ma_chuong_hs_goi_y.includes(chuongHs)) continue;
    }

    const soHieuKhop = [];
    const seenKhop = new Set();
    const ungVienSoHieu = [
      ...(Array.isArray(tt.so_hieu_danh_muc) ? tt.so_hieu_danh_muc : []),
      ...(Array.isArray(tt.van_ban_chu_dao) ? tt.van_ban_chu_dao.map((v) => v?.so_hieu) : []),
    ];
    for (const sh of ungVienSoHieu) {
      if (typeof sh !== 'string' || !sh.trim()) continue;
      const k = khoa(sh);
      if (k && inputKhoaSet.has(k) && !seenKhop.has(k)) {
        seenKhop.add(k);
        soHieuKhop.push(sh);
      }
    }
    if (!soHieuKhop.length) continue;

    const tuOk = !tt.hieu_luc_tu || tt.hieu_luc_tu <= mocDoiChieu;
    const denOk = !tt.het_hieu_luc_tu || mocDoiChieu < tt.het_hieu_luc_tu;
    if (!tuOk || !denOk) continue;

    ketQua.push({
      ...tt,
      so_hieu_khop: soHieuKhop,
      ...(dNgay ? { tai_ngay: dNgay } : {}),
    });
  }

  return ketQua;
}

const RE_CD_GIA_CONG_SXXK = /\b(?:gia cong(?:\s+hang)?\s+xuat khau|san xuat(?:\s+hang)?\s+xuat khau|sxxk|xuat khau\s*100%)\b/;
const RE_CD_SAN_XUAT_NOI_BO = /\b(?:san xuat noi bo|dung noi bo|su dung noi bo|phuc vu(?:\s+cho)?(?:\s+viec)?\s+san xuat noi bo|trong nha may(?:\s+san xuat)?|nha may san xuat|nguyen lieu(?:\s+de)?\s+san xuat)\b/;
const RE_CD_KHONG_BAN = /\b(?:khong ban(?:\s+lai)?|khong kinh doanh|khong tieu thu(?:\s+tai thi truong)?\s*(?:trong nuoc|noi dia)?|khong dua ra thi truong|khong thuong mai)\b/;
const RE_CD_BAN_THUONG_MAI = /\b(?:ban le|ban buon|kinh doanh thuong mai|phan phoi ra thi truong|ban ra thi truong|tieu thu(?:\s+tai)?\s*(?:trong nuoc|noi dia))\b/;
const RE_CD_MAU_THU = /\b(?:mau thu nghiem|nghien cuu khoa hoc|kiem nghiem(?:\s+mau)?)\b/;

/**
 * Nhận diện tất định trường hợp miễn tự công bố (Điều 4 khoản 2) & miễn kiểm tra nhà nước về ATTP (Điều 13 khoản 7/5 NĐ 15/2018/NĐ-CP)
 * từ mô tả công dụng (`cong_dung` / `congDung`), tuyệt đối không suy đoán mã HS hay thuế suất.
 */
export function phanTichCongDungMienAttp(congDung) {
  const congDungGoc = typeof congDung === 'string' ? congDung.trim() : '';
  if (!congDungGoc) {
    return {
      cong_dung_goc: null,
      co_dau_hieu_mien: false,
      co_mien_tu_cong_bo_va_kt_attp: false,
      muc_dich_suy_luan: null,
      tu_khoa_khop: [],
      dieu_khoan_mien_ids: [],
      can_cu_phap_ly: [],
      thong_diep_noi_bat: null,
    };
  }

  const norm = boDau(congDungGoc.normalize('NFC'))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}%]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tuKhoaKhop = [];
  const coGc = RE_CD_GIA_CONG_SXXK.test(norm);
  if (coGc) tuKhoaKhop.push('gia công / sản xuất xuất khẩu');
  const coSxnb = RE_CD_SAN_XUAT_NOI_BO.test(norm);
  if (coSxnb) tuKhoaKhop.push('sản xuất nội bộ / dùng trong nhà máy');
  const coKb = RE_CD_KHONG_BAN.test(norm);
  if (coKb) tuKhoaKhop.push('không bán / không tiêu thụ trong nước');
  const coMau = RE_CD_MAU_THU.test(norm);
  if (coMau) tuKhoaKhop.push('mẫu thử nghiệm / nghiên cứu');

  const banNoiDiaCoChuDich = RE_CD_BAN_THUONG_MAI.test(norm) && !coKb;

  let mucDichSuyLuan = null;
  if (!banNoiDiaCoChuDich) {
    if (coGc && !coSxnb && !coKb) mucDichSuyLuan = 'GIA_CONG_SXXK';
    else if (coSxnb || coKb) mucDichSuyLuan = 'SAN_XUAT_NOI_BO';
    else if (coGc) mucDichSuyLuan = 'GIA_CONG_SXXK';
    else if (coMau) mucDichSuyLuan = 'NGHIEN_CUU_THU_NGHIEM_MAU';
  }

  const coMienD4VaD13 = Boolean(
    !banNoiDiaCoChuDich && (mucDichSuyLuan === 'SAN_XUAT_NOI_BO' || mucDichSuyLuan === 'GIA_CONG_SXXK'),
  );
  const coDauHieuMien = Boolean(mucDichSuyLuan);

  const dieuKhoanMienIds = coMienD4VaD13
    ? ['vb:15-2018-nd-cp:d:4', 'vb:15-2018-nd-cp:d:13']
    : (coDauHieuMien ? ['vb:15-2018-nd-cp:d:13'] : []);

  const canCuPhapLy = coMienD4VaD13
    ? [
        'Điều 4 khoản 2 Nghị định 15/2018/NĐ-CP: miễn thực hiện thủ tục tự công bố sản phẩm đối với sản phẩm, nguyên liệu sản xuất, nhập khẩu chỉ dùng để sản xuất, gia công hàng xuất khẩu hoặc phục vụ cho việc sản xuất nội bộ của tổ chức, cá nhân không tiêu thụ tại thị trường trong nước.',
        'Điều 13 khoản 7 Nghị định 15/2018/NĐ-CP: miễn kiểm tra nhà nước về an toàn thực phẩm nhập khẩu cho cùng trường hợp trên (trừ trường hợp có cảnh báo về ATTP).',
      ]
    : (coDauHieuMien
        ? [
            'Điều 13 khoản 5 Nghị định 15/2018/NĐ-CP: miễn kiểm tra nhà nước về an toàn thực phẩm nhập khẩu đối với mẫu thử nghiệm hoặc nghiên cứu có xác nhận của tổ chức, cá nhân (trừ trường hợp có cảnh báo về ATTP).',
          ]
        : []);

  const thongDiepNoiBat = coMienD4VaD13
    ? '⭐ MIỄN TỰ CÔNG BỐ (Điều 4 khoản 2) & MIỄN KIỂM TRA NHÀ NƯỚC ATTP (Điều 13 khoản 7 NĐ 15/2018/NĐ-CP) — nguyên liệu/sản phẩm chỉ dùng sản xuất nội bộ hoặc sản xuất, gia công hàng xuất khẩu, không tiêu thụ tại thị trường trong nước (trừ trường hợp có cảnh báo về ATTP).'
    : (coDauHieuMien
        ? '⭐ MIỄN KIỂM TRA NHÀ NƯỚC ATTP (Điều 13 khoản 5 NĐ 15/2018/NĐ-CP) — mẫu thử nghiệm hoặc nghiên cứu có số lượng phù hợp và xác nhận của tổ chức, cá nhân.'
        : null);

  return {
    cong_dung_goc: congDungGoc,
    co_dau_hieu_mien: coDauHieuMien,
    co_mien_tu_cong_bo_va_kt_attp: coMienD4VaD13,
    muc_dich_suy_luan: mucDichSuyLuan,
    tu_khoa_khop: tuKhoaKhop,
    dieu_khoan_mien_ids: dieuKhoanMienIds,
    can_cu_phap_ly: canCuPhapLy,
    thong_diep_noi_bat: thongDiepNoiBat,
  };
}

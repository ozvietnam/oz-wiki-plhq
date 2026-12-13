// Sổ đăng ký & dựng gói dist/xuat-xu-fta.json (chuan_fta: fta-psr@2, lop_du_lieu: LUAT).
// Ranh giới tuyệt đối: chỉ giữ sự thật pháp lý (mã FTA, mẫu C/O, tự chứng nhận, quy tắc thẩm định C/O, PSR theo mã HS, văn bản gốc) — không chứa thuế suất FTA.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, khoa, bacNguon, boDau, homNay, LUOC_DO_PHIEN_BAN } from './registry.mjs';
import { LOP_DU_LIEU, tinhVanTay, idDieuKhoan, nutBieuHs } from './van-tay.mjs';
import { chuanHoaTaiNgay, tinhTinhTrangTaiNgay } from './hieu-luc-theo-ngay.mjs';
import { docCsv } from './danh-muc.mjs';

export const CHUAN_FTA = 'fta-psr@2';
export const GIAY_PHEP = 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/';
export const MIEN_TRU = 'Tham khảo, không phải tư vấn pháp lý. Xem và đối chiếu văn bản gốc nguồn bậc A trước khi áp dụng.';

export const VAI_TRO_VAN_BAN_FTA = Object.freeze([
  'QUY_TAC_XUAT_XU',
  'BIEU_THUE_UU_DAI',
  'HIEP_DINH',
  'DAU_MOI',
  'THU_TUC',
]);

export const COT_PSR = Object.freeze([
  'ma_hs',
  'cap_ma',
  'tieu_chi',
  'cong_thuc',
  'mo_ta_hang',
  'phien_ban_hs',
  'so_hieu_nguon',
  'hieu_luc_tu',
  'het_hieu_luc_tu',
  'ghi_chu',
]);

export const TIEU_CHI_PSR = Object.freeze([
  'WO',
  'PE',
  'CC',
  'CTH',
  'CTSH',
  'RVC',
  'RVC_HOAC_CTH',
  'RVC_HOAC_CTSH',
  'RVC_HOAC_CC',
  'SP',
  'KET_HOP',
]);

export const PHIEN_BAN_HS_PSR = Object.freeze([
  'HS_2017',
  'HS_2022',
]);

export const MA_QUY_TAC_CO_BAT_BUOC = Object.freeze([
  'HOA_DON_BEN_THU_BA',
  'VAN_CHUYEN_TRUC_TIEP_QUA_CANH',
  'CO_GIAP_LUNG',
  'CAP_SAU_VA_BAN_SAO',
  'SAI_KHAC_NHO_VA_LECH_MA_HS',
  'DE_MINIMIS_VA_CONG_GOP',
  'TU_CHUNG_NHAN_XUAT_XU',
  'NOP_BO_SUNG_HOAN_THUE',
]);

const VAI_TRO_SET = new Set(VAI_TRO_VAN_BAN_FTA);
const TIEU_CHI_SET = new Set(TIEU_CHI_PSR);
const PHIEN_BAN_HS_SET = new Set(PHIEN_BAN_HS_PSR);

const RE_NGAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_MA_FTA = /^[A-Z0-9-]+$/;
const RE_MA_QUY_TAC_CO = /^[A-Z0-9_]+$/;
const RE_ID_DIEU = /^vb:([a-z0-9-]+):d:(\d+)(?::k:(\d+))?(?::dm:([a-z0-9]+))?$/;
const RE_MA_HS_PSR = /^(\d{2}|\d{4}|\d{6})$/;
const RE_MA_HS_TRA = /^(\d{4}|\d{6}|\d{8})$/;
const TRUONG_CAM_THUE = new Set(['thue_suat', 'bieu_thue_chi_tiet', 'ma_hs_thue', 'muc_thue']);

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

function chuanHoaKhopNguyenVan(text) {
  return String(text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function docBanDoDieuJsonl(root, slug, cache) {
  if (cache.has(slug)) return cache.get(slug);
  const tep = join(root, 'data', 'dieu-khoan-day-du', `${slug}.dieu.jsonl`);
  if (!existsSync(tep)) {
    cache.set(slug, null);
    return null;
  }
  const byId = new Map();
  const raw = readFileSync(tep, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    try {
      const rec = JSON.parse(s);
      if (rec && typeof rec === 'object' && !Array.isArray(rec) && Number.isInteger(rec.dieu) && typeof rec.noi_dung === 'string') {
        const id = idDieuKhoan(slug, rec.dieu, rec.khoan, rec.diem);
        byId.set(id, rec);
      }
    } catch {
      // Lỗi cú pháp JSONL đã được kiem-tra-dieu-khoan.mjs bắt riêng.
    }
  }
  cache.set(slug, byId);
  return byId;
}

function kiemDanhSachVanBan(list, prefix, so, loi) {
  if (!Array.isArray(list) || !list.length) {
    loi.push(`${prefix} phải là danh sách không rỗng`);
    return;
  }
  const seenSo = new Set();
  list.forEach((vb, j) => {
    const at = `${prefix}[${j}]`;
    if (!vb || typeof vb !== 'object' || Array.isArray(vb)) {
      loi.push(`${at} phải là object {so_hieu, vai_tro}`);
      return;
    }
    const sh = typeof vb.so_hieu === 'string' ? vb.so_hieu.trim() : '';
    if (!sh) {
      loi.push(`${at} thiếu so_hieu`);
      return;
    }
    const k = khoa(sh);
    if (seenSo.has(k)) loi.push(`${at} trùng so_hieu "${sh}"`);
    seenSo.add(k);

    if (!VAI_TRO_SET.has(vb.vai_tro)) {
      loi.push(`${at} (${sh}) vai_tro "${vb.vai_tro}" không hợp lệ (${VAI_TRO_VAN_BAN_FTA.join(', ')})`);
    }
    const docs = so?.theoKhoa?.get(k);
    if (!docs || !docs.length) {
      loi.push(`${at} so_hieu "${sh}" không tồn tại trong so.theoKhoa`);
      return;
    }
    const d = docs[0];
    if (d.tinh_trang === 'HET_HIEU_LUC' && vb.lich_su !== true) {
      loi.push(`${at} dẫn văn bản HET_HIEU_LUC "${sh}" mà không đánh dấu lich_su: true (ưu tiên văn bản CON_HIEU_LUC)`);
    }
  });
}

function kiemQuyTacThamDinhCo(list, seenMaFta, so, root, loi) {
  if (!Array.isArray(list) || !list.length) {
    loi.push('thiếu quy_tac_tham_dinh_co[] (phải là danh sách không rỗng theo chuẩn fta-psr@2)');
    return;
  }
  const bySlug = new Map((so?.vanBan || []).filter((d) => d?._slug).map((d) => [d._slug, d]));
  const dieuCache = new Map();
  const seenRule = new Set();

  list.forEach((rule, idx) => {
    const rawMa = typeof rule?.ma_quy_tac === 'string' ? rule.ma_quy_tac.trim() : '';
    const at = rawMa ? `quy_tac_tham_dinh_co[${idx}] (${rawMa})` : `quy_tac_tham_dinh_co[${idx}]`;
    if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
      loi.push(`${at} phải là object`);
      return;
    }
    for (const k of Object.keys(rule)) {
      if (TRUONG_CAM_THUE.has(k)) {
        loi.push(`${at} vi phạm ranh giới hs-code-api: không được chứa trường thuế suất "${k}"`);
      }
    }
    if (!rawMa) {
      loi.push(`${at} thiếu ma_quy_tac`);
    } else {
      if (!RE_MA_QUY_TAC_CO.test(rawMa)) {
        loi.push(`${at} ma_quy_tac "${rawMa}" chỉ được dùng chữ hoa A-Z, số 0-9 và gạch dưới (_)`);
      }
      if (seenRule.has(rawMa)) loi.push(`${at} trùng ma_quy_tac "${rawMa}"`);
      seenRule.add(rawMa);
    }

    if (typeof rule.ten_quy_tac !== 'string' || !rule.ten_quy_tac.trim()) {
      loi.push(`${at} thiếu ten_quy_tac`);
    }
    if (!Array.isArray(rule.tu_khoa) || !rule.tu_khoa.length || rule.tu_khoa.some((x) => typeof x !== 'string' || !x.trim())) {
      loi.push(`${at} tu_khoa phải là mảng chuỗi không rỗng`);
    }
    if (!Array.isArray(rule.ap_dung_fta) || !rule.ap_dung_fta.length) {
      loi.push(`${at} ap_dung_fta phải là mảng mã FTA không rỗng`);
    } else {
      const seenFtaInRule = new Set();
      rule.ap_dung_fta.forEach((f, j) => {
        const mf = typeof f === 'string' ? f.trim() : '';
        if (!mf || !RE_MA_FTA.test(mf)) {
          loi.push(`${at}.ap_dung_fta[${j}] mã FTA "${f}" không hợp lệ`);
          return;
        }
        if (seenFtaInRule.has(mf)) loi.push(`${at}.ap_dung_fta[${j}] trùng mã FTA "${mf}"`);
        seenFtaInRule.add(mf);
        if (seenMaFta.size > 0 && !seenMaFta.has(mf)) {
          loi.push(`${at}.ap_dung_fta[${j}] mã FTA "${mf}" chưa khai báo trong hiep_dinh[]`);
        }
      });
    }

    if (typeof rule.dieu_kien_chap_nhan !== 'string' || !rule.dieu_kien_chap_nhan.trim()) {
      loi.push(`${at} thiếu dieu_kien_chap_nhan`);
    }
    if (typeof rule.loi_bac_co_thuong_gap !== 'string' || !rule.loi_bac_co_thuong_gap.trim()) {
      loi.push(`${at} thiếu loi_bac_co_thuong_gap`);
    }

    if (!Array.isArray(rule.can_cu_dieu_khoan) || !rule.can_cu_dieu_khoan.length) {
      loi.push(`${at} can_cu_dieu_khoan phải có ít nhất 1 điều khoản nguyên văn`);
      return;
    }

    const seenIdDieu = new Set();
    rule.can_cu_dieu_khoan.forEach((cc, j) => {
      const ccAt = `${at}.can_cu_dieu_khoan[${j}]`;
      if (!cc || typeof cc !== 'object' || Array.isArray(cc)) {
        loi.push(`${ccAt} phải là object`);
        return;
      }
      for (const k of Object.keys(cc)) {
        if (TRUONG_CAM_THUE.has(k)) {
          loi.push(`${ccAt} vi phạm ranh giới hs-code-api: không được chứa trường thuế suất "${k}"`);
        }
      }
      const idDieu = typeof cc.id_dieu === 'string' ? cc.id_dieu.trim() : '';
      const m = idDieu.match(RE_ID_DIEU);
      if (!m) {
        loi.push(`${ccAt} id_dieu "${cc.id_dieu ?? ''}" sai định dạng chuẩn vb:<slug>:d:<dieu>`);
        return;
      }
      if (seenIdDieu.has(idDieu)) loi.push(`${ccAt} trùng id_dieu "${idDieu}"`);
      seenIdDieu.add(idDieu);

      const [, slug, dieuStr] = m;
      const doc = bySlug.get(slug);
      if (!doc) {
        loi.push(`${ccAt} id_dieu "${idDieu}" trỏ tới slug "${slug}" không tồn tại trong sổ đăng ký`);
        return;
      }
      if (cc.so_hieu != null) {
        const sh = typeof cc.so_hieu === 'string' ? cc.so_hieu.trim() : '';
        if (!sh || khoa(sh) !== khoa(doc.so_hieu)) {
          loi.push(`${ccAt} so_hieu "${cc.so_hieu}" không khớp với văn bản "${doc.so_hieu}" (${slug})`);
        }
      }
      if (cc.dieu != null && Number(cc.dieu) !== Number(dieuStr)) {
        loi.push(`${ccAt} dieu=${cc.dieu} lệch với id_dieu "${idDieu}"`);
      }
      const trichDan = typeof cc.trich_dan_nguyen_van === 'string' ? cc.trich_dan_nguyen_van.trim() : '';
      const normTrichDan = chuanHoaKhopNguyenVan(trichDan);
      if (!trichDan || !normTrichDan) {
        loi.push(`${ccAt} thiếu trich_dan_nguyen_van`);
        return;
      }

      if (root) {
        const dieuMap = docBanDoDieuJsonl(root, slug, dieuCache);
        if (!dieuMap) {
          loi.push(`${ccAt} không tìm thấy tệp data/dieu-khoan-day-du/${slug}.dieu.jsonl cho "${idDieu}"`);
          return;
        }
        const rec = dieuMap.get(idDieu);
        if (!rec) {
          loi.push(`${ccAt} id_dieu "${idDieu}" không tồn tại trong data/dieu-khoan-day-du/${slug}.dieu.jsonl`);
          return;
        }
        const normFull = chuanHoaKhopNguyenVan(rec.noi_dung);
        if (!normFull.includes(normTrichDan)) {
          loi.push(`${ccAt} trich_dan_nguyen_van không khớp nguyên văn với ${idDieu} trong ${slug}.dieu.jsonl`);
        }
        if (cc.van_dieu != null && cc.van_dieu !== tinhVanTay(rec.noi_dung)) {
          loi.push(`${ccAt} van_dieu lệch với SHA-256 nguyên văn của ${idDieu}`);
        }
      }
    });
  });

  for (const maBatBuoc of MA_QUY_TAC_CO_BAT_BUOC) {
    if (!seenRule.has(maBatBuoc)) {
      loi.push(`quy_tac_tham_dinh_co thiếu nhóm quy tắc bắt buộc "${maBatBuoc}"`);
    }
  }
}

function kiemThuMucPsr(psrDir, seenMaFta, so, loi) {
  let files = [];
  try {
    files = readdirSync(psrDir).filter((f) => f.toLowerCase().endsWith('.csv')).sort();
  } catch (e) {
    loi.push(`danh-muc/psr/: không đọc được thư mục (${e.message})`);
    return;
  }

  for (const name of files) {
    const tep = `danh-muc/psr/${name}`;
    const rawMaFta = name.replace(/\.csv$/i, '').toUpperCase();
    if (!RE_MA_FTA.test(rawMaFta)) {
      loi.push(`${tep}: tên tệp không tạo thành ma_fta hợp lệ ("${rawMaFta}")`);
    } else if (seenMaFta.size > 0 && !seenMaFta.has(rawMaFta)) {
      loi.push(`${tep}: ma_fta "${rawMaFta}" chưa khai báo trong hiep_dinh[]`);
    }

    let text;
    try {
      text = readFileSync(join(psrDir, name), 'utf8');
    } catch (e) {
      loi.push(`${tep}: không đọc được tệp (${e.message})`);
      continue;
    }
    if (text.includes('\r\n')) {
      loi.push(`${tep}: chứa ký tự xuống dòng CRLF (\\r\\n)`);
    }
    const rows = docCsv(text);
    if (rows.length < 2) {
      loi.push(`${tep}: tệp CSV phải có dòng tiêu đề và ít nhất 1 dòng dữ liệu PSR`);
      continue;
    }

    const head = rows[0].map((h) => h.trim());
    for (const h of head) {
      if (TRUONG_CAM_THUE.has(h)) {
        loi.push(`${tep}:1 vi phạm ranh giới hs-code-api: không được chứa cột thuế suất "${h}"`);
      }
    }
    if (head.join(',') !== COT_PSR.join(',')) {
      loi.push(`${tep}:1 dòng tiêu đề phải đúng 10 cột: ${COT_PSR.join(',')}`);
      continue;
    }

    const intervalsByHs = new Map();
    for (let i = 1; i < rows.length; i += 1) {
      const r = rows[i];
      const dong = i + 1;
      const at = `${tep}:${dong}`;
      if (r.length !== COT_PSR.length) {
        loi.push(`${at} số cột ${r.length} khác header (${COT_PSR.length})`);
        continue;
      }
      const o = Object.fromEntries(COT_PSR.map((c, j) => [c, (r[j] ?? '').trim()]));
      if (!RE_MA_HS_PSR.test(o.ma_hs)) {
        loi.push(`${at} ma_hs "${o.ma_hs}" phải là chuỗi chữ số 2, 4 hoặc 6 số (không dấu chấm)`);
      }
      if (!['2', '4', '6'].includes(o.cap_ma) || Number(o.cap_ma) !== o.ma_hs.length) {
        loi.push(`${at} cap_ma "${o.cap_ma}" phải bằng độ dài ma_hs "${o.ma_hs}" (2, 4 hoặc 6)`);
      }
      if (!TIEU_CHI_SET.has(o.tieu_chi)) {
        loi.push(`${at} tieu_chi "${o.tieu_chi}" không hợp lệ (${TIEU_CHI_PSR.join(', ')})`);
      }
      if (!o.cong_thuc) {
        loi.push(`${at} thiếu cong_thuc`);
      }
      if (!o.mo_ta_hang) {
        loi.push(`${at} thiếu mo_ta_hang`);
      }
      if (!PHIEN_BAN_HS_SET.has(o.phien_ban_hs)) {
        loi.push(`${at} phien_ban_hs "${o.phien_ban_hs}" không hợp lệ (${PHIEN_BAN_HS_PSR.join(', ')})`);
      }
      if (!o.so_hieu_nguon) {
        loi.push(`${at} thiếu so_hieu_nguon`);
      } else {
        const docs = so?.theoKhoa?.get(khoa(o.so_hieu_nguon));
        if (!docs || !docs.length) {
          loi.push(`${at} so_hieu_nguon "${o.so_hieu_nguon}" không tồn tại trong so.theoKhoa`);
        } else if (docs[0].tinh_trang === 'HET_HIEU_LUC' && !o.het_hieu_luc_tu) {
          loi.push(`${at} so_hieu_nguon "${o.so_hieu_nguon}" đã HET_HIEU_LUC nhưng dòng PSR không đóng het_hieu_luc_tu`);
        }
      }
      if (!laNgayHopLe(o.hieu_luc_tu)) {
        loi.push(`${at} hieu_luc_tu "${o.hieu_luc_tu}" phải đúng định dạng lịch YYYY-MM-DD`);
      }
      if (o.het_hieu_luc_tu !== '' && !laNgayHopLe(o.het_hieu_luc_tu)) {
        loi.push(`${at} het_hieu_luc_tu "${o.het_hieu_luc_tu}" phải đúng định dạng lịch YYYY-MM-DD`);
      }
      if (o.het_hieu_luc_tu && laNgayHopLe(o.hieu_luc_tu) && laNgayHopLe(o.het_hieu_luc_tu) && o.het_hieu_luc_tu < o.hieu_luc_tu) {
        loi.push(`${at} het_hieu_luc_tu (${o.het_hieu_luc_tu}) trước hieu_luc_tu (${o.hieu_luc_tu})`);
      }

      if (RE_MA_HS_PSR.test(o.ma_hs) && laNgayHopLe(o.hieu_luc_tu)) {
        const start = o.hieu_luc_tu;
        const end = o.het_hieu_luc_tu || '9999-12-31';
        const prevList = intervalsByHs.get(o.ma_hs) || [];
        if (prevList.some((iv) => start < iv.end && iv.start < end)) {
          loi.push(`${at} trùng hoặc chồng lấn hiệu lực PSR cho mã HS "${o.ma_hs}" trong ${rawMaFta}`);
        }
        prevList.push({ start, end });
        intervalsByHs.set(o.ma_hs, prevList);
      }
    }
  }
}

/** Đọc tệp registry/xuat-xu-fta.yaml; trả null nếu không tồn tại. */
export function docXuatXuFta(root = ROOT) {
  const tep = join(root, 'registry', 'xuat-xu-fta.yaml');
  if (!existsSync(tep)) return null;
  const parsed = yaml.load(readFileSync(tep, 'utf8'), { schema: yaml.CORE_SCHEMA });
  return parsed ?? null;
}

/** Đọc toàn bộ các bảng PSR trong `danh-muc/psr/*.csv` thành mảng dòng thô kèm `ma_fta`. */
export function docBangPsr(root = ROOT) {
  const psrDir = join(root, 'danh-muc', 'psr');
  if (!existsSync(psrDir)) return [];
  const out = [];
  const files = readdirSync(psrDir).filter((f) => f.toLowerCase().endsWith('.csv')).sort();
  for (const name of files) {
    const maFta = name.replace(/\.csv$/i, '').toUpperCase();
    const rows = docCsv(readFileSync(join(psrDir, name), 'utf8'));
    if (rows.length < 2) continue;
    const head = rows[0].map((h) => h.trim());
    if (head.join(',') !== COT_PSR.join(',')) continue;
    for (let i = 1; i < rows.length; i += 1) {
      const r = rows[i];
      if (r.length !== COT_PSR.length) continue;
      const o = Object.fromEntries(COT_PSR.map((c, j) => [c, (r[j] ?? '').trim()]));
      out.push({ ma_fta: maFta, ...o });
    }
  }
  return out;
}

/**
 * Kiểm chuẩn dữ liệu xuất xứ FTA (`fta-psr@2`), 8 nhóm quy tắc thẩm định C/O & các bảng `danh-muc/psr/*.csv`.
 * Trả mảng chuỗi lỗi (`[]` nếu sạch).
 */
export function kiemTraXuatXuFta(ftaDoc, so, root = ROOT) {
  const loi = [];
  if (!ftaDoc || typeof ftaDoc !== 'object' || Array.isArray(ftaDoc)) {
    return ['xuat-xu-fta.yaml phải là object hợp lệ'];
  }
  for (const k of Object.keys(ftaDoc)) {
    if (TRUONG_CAM_THUE.has(k)) {
      loi.push(`xuat-xu-fta.yaml vi phạm ranh giới hs-code-api: không được chứa trường thuế suất "${k}"`);
    }
  }
  if (ftaDoc.chuan_fta !== CHUAN_FTA) {
    loi.push(`chuan_fta phải là "${CHUAN_FTA}" (nhận "${ftaDoc.chuan_fta}")`);
  }
  if (ftaDoc.van_ban_khung_chung != null) {
    kiemDanhSachVanBan(ftaDoc.van_ban_khung_chung, 'van_ban_khung_chung', so, loi);
  }
  if (!Array.isArray(ftaDoc.hiep_dinh) || !ftaDoc.hiep_dinh.length) {
    loi.push('thiếu hiep_dinh[] (phải là danh sách không rỗng)');
    return loi;
  }

  const seenMa = new Set();
  ftaDoc.hiep_dinh.forEach((fta, idx) => {
    const rawMa = typeof fta?.ma_fta === 'string' ? fta.ma_fta.trim() : '';
    const at = rawMa ? `hiep_dinh[${idx}] (${rawMa})` : `hiep_dinh[${idx}]`;
    if (!fta || typeof fta !== 'object' || Array.isArray(fta)) {
      loi.push(`${at} phải là object`);
      return;
    }
    for (const k of Object.keys(fta)) {
      if (TRUONG_CAM_THUE.has(k)) {
        loi.push(`${at} vi phạm ranh giới hs-code-api: không được chứa trường thuế suất "${k}"`);
      }
    }
    if (!rawMa) {
      loi.push(`${at} thiếu ma_fta`);
    } else {
      if (!RE_MA_FTA.test(rawMa)) {
        loi.push(`${at} ma_fta "${rawMa}" chỉ được dùng chữ hoa A-Z, số 0-9 và gạch ngang`);
      }
      const keyMa = rawMa.toUpperCase();
      if (seenMa.has(keyMa)) loi.push(`${at} trùng ma_fta "${rawMa}"`);
      seenMa.add(keyMa);
    }

    if (typeof fta.ten_hiep_dinh !== 'string' || !fta.ten_hiep_dinh.trim()) {
      loi.push(`${at} thiếu ten_hiep_dinh`);
    }
    if (!Array.isArray(fta.doi_tac) || !fta.doi_tac.length || fta.doi_tac.some((x) => typeof x !== 'string' || !x.trim())) {
      loi.push(`${at} doi_tac phải là mảng chuỗi không rỗng`);
    }
    if (!Array.isArray(fta.mau_co) || !fta.mau_co.length || fta.mau_co.some((x) => typeof x !== 'string' || !x.trim())) {
      loi.push(`${at} mau_co phải là mảng chuỗi không rỗng`);
    }
    if (typeof fta.tu_chung_nhan !== 'boolean') {
      loi.push(`${at} tu_chung_nhan phải là boolean`);
    }
    if (
      fta.de_minimis_mac_dinh !== null
      && fta.de_minimis_mac_dinh !== undefined
      && (typeof fta.de_minimis_mac_dinh !== 'string' || !fta.de_minimis_mac_dinh.trim())
    ) {
      loi.push(`${at} de_minimis_mac_dinh phải là chuỗi không rỗng hoặc null`);
    }
    if (!laNgayHopLe(fta.hieu_luc_tu)) {
      loi.push(`${at} hieu_luc_tu "${fta.hieu_luc_tu}" phải đúng định dạng lịch YYYY-MM-DD`);
    }
    if (fta.het_hieu_luc_tu != null && !laNgayHopLe(fta.het_hieu_luc_tu)) {
      loi.push(`${at} het_hieu_luc_tu "${fta.het_hieu_luc_tu}" phải đúng định dạng lịch YYYY-MM-DD`);
    }
    if (fta.het_hieu_luc_tu && laNgayHopLe(fta.hieu_luc_tu) && laNgayHopLe(fta.het_hieu_luc_tu) && fta.het_hieu_luc_tu < fta.hieu_luc_tu) {
      loi.push(`${at} het_hieu_luc_tu (${fta.het_hieu_luc_tu}) trước hieu_luc_tu (${fta.hieu_luc_tu})`);
    }
    if (fta.ghi_chu_phap_ly != null && (typeof fta.ghi_chu_phap_ly !== 'string' || !fta.ghi_chu_phap_ly.trim())) {
      loi.push(`${at} ghi_chu_phap_ly nếu khai phải là chuỗi không rỗng`);
    }

    kiemDanhSachVanBan(fta.van_ban_xuat_xu, `${at}.van_ban_xuat_xu`, so, loi);
  });

  kiemQuyTacThamDinhCo(ftaDoc.quy_tac_tham_dinh_co, seenMa, so, root, loi);

  if (root) {
    const psrDir = join(root, 'danh-muc', 'psr');
    if (existsSync(psrDir)) {
      kiemThuMucPsr(psrDir, seenMa, so, loi);
    }
  }

  return loi;
}

function giaiQuyetVanBan(item, so) {
  const k = khoa(item.so_hieu);
  const d = so?.theoKhoa?.get(k)?.[0] || null;
  const nguonA = (d?.nguon || []).find((n) => bacNguon(n.url, so?.nguon || {}) === 'A')?.url || null;
  return {
    id: d?._slug ? `vb:${d._slug}` : null,
    so_hieu: d?.so_hieu || item.so_hieu,
    slug: d?._slug || null,
    tinh_trang: d?.tinh_trang || null,
    hieu_luc_tu: d?.hieu_luc_tu || null,
    het_hieu_luc_tu: d?.het_hieu_luc_tu || null,
    nguon_a: nguonA,
    vai_tro: item.vai_tro,
    ...(item.lich_su === true ? { lich_su: true } : {}),
  };
}

function dungQuyTacThamDinhCo(rawRules, so, root) {
  const bySlug = new Map((so?.vanBan || []).filter((d) => d?._slug).map((d) => [d._slug, d]));
  const dieuCache = new Map();
  return rawRules.map((r) => {
    const maQuyTac = String(r.ma_quy_tac || '').trim().toUpperCase();
    const id = `co-rule:${maQuyTac.toLowerCase().replace(/_/g, '-')}`;
    const canCu = (Array.isArray(r.can_cu_dieu_khoan) ? r.can_cu_dieu_khoan : []).map((cc) => {
      const idDieu = String(cc.id_dieu || '').trim();
      const m = idDieu.match(RE_ID_DIEU);
      const slug = m ? m[1] : (cc.slug || null);
      const dieuNum = m ? Number(m[2]) : (cc.dieu ?? null);
      const khoanNum = m && m[3] ? Number(m[3]) : null;
      const diemStr = m && m[4] ? m[4] : null;
      const doc = slug ? bySlug.get(slug) : null;
      const rec = root && slug ? docBanDoDieuJsonl(root, slug, dieuCache)?.get(idDieu) : null;
      const trichDan = String(cc.trich_dan_nguyen_van || '').trim();
      const vanDieu = rec ? tinhVanTay(rec.noi_dung) : (cc.van_dieu || tinhVanTay(trichDan));
      return {
        id_dieu: idDieu,
        so_hieu: doc?.so_hieu || cc.so_hieu || null,
        slug,
        dieu: dieuNum,
        ...(khoanNum != null ? { khoan: khoanNum } : {}),
        ...(diemStr != null ? { diem: diemStr } : {}),
        van_dieu: vanDieu,
        trich_dan_nguyen_van: trichDan,
      };
    });
    const core = {
      id,
      ma_quy_tac: maQuyTac,
      ten_quy_tac: String(r.ten_quy_tac || '').trim(),
      tu_khoa: Array.isArray(r.tu_khoa) ? r.tu_khoa.map((x) => String(x).trim()).filter(Boolean) : [],
      ap_dung_fta: Array.isArray(r.ap_dung_fta) ? r.ap_dung_fta.map((x) => String(x).trim().toUpperCase()).filter(Boolean) : [],
      dieu_kien_chap_nhan: String(r.dieu_kien_chap_nhan || '').trim(),
      loi_bac_co_thuong_gap: String(r.loi_bac_co_thuong_gap || '').trim(),
      can_cu_dieu_khoan: canCu,
    };
    return {
      ...core,
      van: tinhVanTay(core),
    };
  });
}

function dungPsrTheoMa(so, root) {
  const rawRows = root ? docBangPsr(root) : [];
  const countByFtaHs = new Map();
  for (const r of rawRows) {
    const key = `${r.ma_fta}:${r.ma_hs}`;
    countByFtaHs.set(key, (countByFtaHs.get(key) || 0) + 1);
  }

  const grouped = new Map();
  let tongDongPsr = 0;

  for (const r of rawRows) {
    if (!RE_MA_HS_PSR.test(r.ma_hs)) continue;
    const capMa = Number(r.cap_ma) || r.ma_hs.length;
    const ftaLower = r.ma_fta.toLowerCase();
    const dupCount = countByFtaHs.get(`${r.ma_fta}:${r.ma_hs}`) || 1;
    const id = dupCount > 1 && r.hieu_luc_tu
      ? `psr:${ftaLower}:${r.ma_hs}:${r.hieu_luc_tu}`
      : `psr:${ftaLower}:${r.ma_hs}`;
    const docNguon = so?.theoKhoa?.get(khoa(r.so_hieu_nguon))?.[0] || null;
    const core = {
      id,
      ma_fta: r.ma_fta,
      ma_hs: r.ma_hs,
      cap_ma: capMa,
      nut_bieu: nutBieuHs(r.ma_hs),
      tieu_chi: r.tieu_chi,
      cong_thuc: r.cong_thuc,
      mo_ta_hang: r.mo_ta_hang,
      phien_ban_hs: r.phien_ban_hs,
      so_hieu_nguon: docNguon?.so_hieu || r.so_hieu_nguon,
      hieu_luc_tu: r.hieu_luc_tu || null,
      het_hieu_luc_tu: r.het_hieu_luc_tu || null,
      ...(r.ghi_chu ? { ghi_chu: r.ghi_chu } : {}),
    };
    const item = {
      id: core.id,
      van: tinhVanTay(core),
      ma_fta: core.ma_fta,
      ma_hs: core.ma_hs,
      cap_ma: core.cap_ma,
      nut_bieu: core.nut_bieu,
      tieu_chi: core.tieu_chi,
      cong_thuc: core.cong_thuc,
      mo_ta_hang: core.mo_ta_hang,
      phien_ban_hs: core.phien_ban_hs,
      so_hieu_nguon: core.so_hieu_nguon,
      hieu_luc_tu: core.hieu_luc_tu,
      het_hieu_luc_tu: core.het_hieu_luc_tu,
      ...(core.ghi_chu ? { ghi_chu: core.ghi_chu } : {}),
    };
    if (!grouped.has(r.ma_hs)) grouped.set(r.ma_hs, []);
    grouped.get(r.ma_hs).push(item);
    tongDongPsr += 1;
  }

  const psrTheoMa = {};
  for (const maHs of [...grouped.keys()].sort()) {
    psrTheoMa[maHs] = grouped.get(maHs).sort(
      (a, b) => a.ma_fta.localeCompare(b.ma_fta) || String(a.hieu_luc_tu || '').localeCompare(String(b.hieu_luc_tu || '')),
    );
  }
  return { psrTheoMa, tongDongPsr };
}

/** Dựng object JSON `dist/xuat-xu-fta.json` (`chuan_fta: fta-psr@2`, `lop_du_lieu: LUAT`). */
export function dungXuatXuFta(so, root = ROOT, today = homNay()) {
  const ftaDoc = docXuatXuFta(root);
  const rawKhung = Array.isArray(ftaDoc?.van_ban_khung_chung) ? ftaDoc.van_ban_khung_chung : [];
  const rawFtas = Array.isArray(ftaDoc?.hiep_dinh) ? ftaDoc.hiep_dinh : [];
  const rawRules = Array.isArray(ftaDoc?.quy_tac_tham_dinh_co) ? ftaDoc.quy_tac_tham_dinh_co : [];

  const vanBanKhung = rawKhung.map((item) => giaiQuyetVanBan(item, so));
  const hiepDinh = rawFtas.map((fta) => {
    const id = `fta:${String(fta.ma_fta || '').trim().toLowerCase()}`;
    const vanBan = (Array.isArray(fta.van_ban_xuat_xu) ? fta.van_ban_xuat_xu : []).map((v) => giaiQuyetVanBan(v, so));
    const core = {
      id,
      ma_fta: fta.ma_fta,
      ten_hiep_dinh: fta.ten_hiep_dinh,
      doi_tac: Array.isArray(fta.doi_tac) ? fta.doi_tac : [],
      mau_co: Array.isArray(fta.mau_co) ? fta.mau_co : [],
      tu_chung_nhan: Boolean(fta.tu_chung_nhan),
      de_minimis_mac_dinh: fta.de_minimis_mac_dinh ?? null,
      hieu_luc_tu: fta.hieu_luc_tu || null,
      ...(fta.het_hieu_luc_tu ? { het_hieu_luc_tu: fta.het_hieu_luc_tu } : {}),
      ...(fta.ghi_chu_phap_ly ? { ghi_chu_phap_ly: fta.ghi_chu_phap_ly } : {}),
      van_ban: vanBan,
    };
    return {
      ...core,
      van: tinhVanTay(core),
    };
  });

  const quyTacThamDinhCo = dungQuyTacThamDinhCo(rawRules, so, root);
  const { psrTheoMa, tongDongPsr } = dungPsrTheoMa(so, root);

  return {
    phien_ban: today,
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    chuan_fta: CHUAN_FTA,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    giay_phep: GIAY_PHEP,
    ghi_nguon_chuan: `Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0, bản ${today}).`,
    mien_tru: MIEN_TRU,
    tong: hiepDinh.length,
    ...(vanBanKhung.length ? { van_ban_khung_chung: vanBanKhung } : {}),
    hiep_dinh: hiepDinh,
    tong_quy_tac_co: quyTacThamDinhCo.length,
    quy_tac_tham_dinh_co: quyTacThamDinhCo,
    tong_dong_psr: tongDongPsr,
    psr_theo_ma: psrTheoMa,
  };
}

/**
 * Lọc danh sách FTA, dòng PSR & tính trạng thái văn bản liên kết tại ngày `taiNgay` (`YYYY-MM-DD`).
 * @param {object} ftaDist — kết quả từ `dungXuatXuFta` hoặc `dist/xuat-xu-fta.json`
 * @param {string|null|undefined} taiNgay
 * @param {object|null} [store] — store có `byKhoa` (tuỳ chọn) để kiểm quan hệ thay thế tại ngày
 */
export function locXuatXuFtaTaiNgay(ftaDist, taiNgay, store = null) {
  const chuan = chuanHoaTaiNgay(taiNgay);
  if (!chuan.hopLe) throw new Error(chuan.loi);
  if (!chuan.giaTri) return ftaDist;

  const dNgay = chuan.giaTri;
  const resolveList = (arr) => (arr || []).map((vb) => {
    const k = khoa(vb.so_hieu);
    const list = store?.byKhoa instanceof Map ? store.byKhoa.get(k) : null;
    const doc = (Array.isArray(list) ? list[0] : list) || vb;
    const tt = tinhTinhTrangTaiNgay(doc, dNgay, store);
    return {
      ...vb,
      tinh_trang_tai_ngay: tt.tinh_trang_tai_ngay,
      do_chinh_xac_ngay: tt.do_chinh_xac_ngay,
    };
  });

  const hiepDinh = (ftaDist?.hiep_dinh || [])
    .filter((f) => (!f.hieu_luc_tu || f.hieu_luc_tu <= dNgay) && (!f.het_hieu_luc_tu || dNgay < f.het_hieu_luc_tu))
    .map((f) => ({
      ...f,
      van_ban: resolveList(f.van_ban),
    }));

  const activeFtaSet = new Set(hiepDinh.map((f) => f.ma_fta));
  let psrPatch = {};
  if (ftaDist?.psr_theo_ma && typeof ftaDist.psr_theo_ma === 'object') {
    const filteredPsr = {};
    let cnt = 0;
    for (const maHs of Object.keys(ftaDist.psr_theo_ma).sort()) {
      const rows = (ftaDist.psr_theo_ma[maHs] || []).filter(
        (r) => activeFtaSet.has(r.ma_fta)
          && (!r.hieu_luc_tu || r.hieu_luc_tu <= dNgay)
          && (!r.het_hieu_luc_tu || dNgay < r.het_hieu_luc_tu),
      );
      if (rows.length > 0) {
        filteredPsr[maHs] = rows;
        cnt += rows.length;
      }
    }
    psrPatch = { tong_dong_psr: cnt, psr_theo_ma: filteredPsr };
  }

  return {
    ...ftaDist,
    tai_ngay: dNgay,
    tong: hiepDinh.length,
    ...(ftaDist.van_ban_khung_chung ? { van_ban_khung_chung: resolveList(ftaDist.van_ban_khung_chung) } : {}),
    hiep_dinh: hiepDinh,
    ...psrPatch,
  };
}

/**
 * Tra cứu Quy tắc xuất xứ cụ thể mặt hàng (PSR) theo mã HS 4/6/8 số.
 * Áp dụng khớp phân cấp ưu tiên cụ thể nhất (`6 số → 4 số → 2 số`) riêng cho từng FTA đang hiệu lực tại `taiNgay`.
 */
export function traPsrTheoMaHs(xuatXuFta, maHs, { maFta, taiNgay } = {}) {
  const chuanNgay = chuanHoaTaiNgay(taiNgay);
  if (!chuanNgay.hopLe) throw new Error(chuanNgay.loi);

  const maChuan = String(maHs ?? '').replace(/[\s.]/g, '');
  if (!RE_MA_HS_TRA.test(maChuan)) return [];

  const psrMap = xuatXuFta?.psr_theo_ma;
  if (!psrMap || typeof psrMap !== 'object') return [];

  const dNgay = chuanNgay.giaTri;
  const ftaFilter = typeof maFta === 'string' && maFta.trim() ? maFta.trim().toUpperCase() : null;

  const hiepDinhList = Array.isArray(xuatXuFta?.hiep_dinh) ? xuatXuFta.hiep_dinh : [];
  let activeFtaSet = null;
  if (hiepDinhList.length > 0) {
    activeFtaSet = new Set(
      hiepDinhList
        .filter((f) => {
          if (dNgay) {
            return (!f.hieu_luc_tu || f.hieu_luc_tu <= dNgay) && (!f.het_hieu_luc_tu || dNgay < f.het_hieu_luc_tu);
          }
          const refDay = xuatXuFta?.phien_ban;
          return !f.het_hieu_luc_tu || (refDay ? refDay < f.het_hieu_luc_tu : false);
        })
        .map((f) => f.ma_fta),
    );
  }

  const prefixes = maChuan.length >= 6
    ? [maChuan.slice(0, 6), maChuan.slice(0, 4), maChuan.slice(0, 2)]
    : [maChuan.slice(0, 4), maChuan.slice(0, 2)];

  const bestByFta = new Map();
  for (const pref of prefixes) {
    const rows = Array.isArray(psrMap[pref]) ? psrMap[pref] : [];
    for (const r of rows) {
      if (ftaFilter && r.ma_fta !== ftaFilter) continue;
      if (activeFtaSet && !activeFtaSet.has(r.ma_fta)) continue;
      if (dNgay) {
        if ((r.hieu_luc_tu && r.hieu_luc_tu > dNgay) || (r.het_hieu_luc_tu && dNgay >= r.het_hieu_luc_tu)) {
          continue;
        }
      } else if (r.het_hieu_luc_tu && (!xuatXuFta?.phien_ban || xuatXuFta.phien_ban >= r.het_hieu_luc_tu)) {
        continue;
      }

      const cap = Number(r.cap_ma) || pref.length;
      const cur = bestByFta.get(r.ma_fta);
      if (!cur || cap > cur.cap) {
        bestByFta.set(r.ma_fta, { cap, items: [r] });
      } else if (cap === cur.cap) {
        cur.items.push(r);
      }
    }
  }

  const ketQua = [];
  for (const ftaCode of [...bestByFta.keys()].sort()) {
    const { cap, items } = bestByFta.get(ftaCode);
    for (const it of items) {
      ketQua.push({
        ...it,
        ma_hs_tra: maChuan,
        cap_khop: cap,
        ...(dNgay ? { tai_ngay: dNgay } : {}),
      });
    }
  }
  return ketQua;
}

/**
 * Lọc 8 nhóm quy tắc thẩm định & chống bác C/O theo `maQuyTac`, `maFta` hoặc `tuKhoa`.
 */
export function traQuyTacThamDinhCo(xuatXuFta, { maQuyTac, maFta, tuKhoa } = {}) {
  const ds = Array.isArray(xuatXuFta)
    ? xuatXuFta
    : (Array.isArray(xuatXuFta?.quy_tac_tham_dinh_co) ? xuatXuFta.quy_tac_tham_dinh_co : []);
  if (!ds.length) return [];

  const qMa = typeof maQuyTac === 'string' && maQuyTac.trim() ? maQuyTac.trim().toUpperCase() : null;
  const qFta = typeof maFta === 'string' && maFta.trim() ? maFta.trim().toUpperCase() : null;
  const rawKw = typeof tuKhoa === 'string' ? tuKhoa.trim() : '';
  const kwLower = rawKw ? rawKw.normalize('NFC').toLowerCase() : '';
  const kwFold = rawKw ? boDau(rawKw).toLowerCase() : '';

  return ds.filter((r) => {
    if (qMa && r.ma_quy_tac !== qMa) return false;
    if (qFta && !(Array.isArray(r.ap_dung_fta) && r.ap_dung_fta.includes(qFta))) return false;
    if (kwLower) {
      const haystack = [
        r.ma_quy_tac,
        r.ten_quy_tac,
        ...(Array.isArray(r.tu_khoa) ? r.tu_khoa : []),
        r.dieu_kien_chap_nhan,
        r.loi_bac_co_thuong_gap,
      ]
        .filter(Boolean)
        .join(' \n ')
        .normalize('NFC')
        .toLowerCase();
      if (!haystack.includes(kwLower) && !(kwFold && boDau(haystack).toLowerCase().includes(kwFold))) {
        return false;
      }
    }
    return true;
  });
}

export const DANH_SACH_NUOC_XUAT_XU = Object.freeze([
  { ma_iso2: 'CN', ten_nuoc: 'Trung Quốc', doi_tac: ['Trung Quốc'], aliases: ['CN', 'CHN', 'TRUNG QUOC', 'CHINA', 'TQ', 'PRC'] },
  { ma_iso2: 'HK', ten_nuoc: 'Hồng Kông (Trung Quốc)', doi_tac: ['Hồng Kông (Trung Quốc)'], aliases: ['HK', 'HKG', 'HONG KONG', 'HONG KONG (TRUNG QUOC)'] },
  { ma_iso2: 'KR', ten_nuoc: 'Hàn Quốc', doi_tac: ['Hàn Quốc'], aliases: ['KR', 'KOR', 'HAN QUOC', 'SOUTH KOREA', 'KOREA', 'HQ'] },
  { ma_iso2: 'JP', ten_nuoc: 'Nhật Bản', doi_tac: ['Nhật Bản'], aliases: ['JP', 'JPN', 'NHAT BAN', 'NHAT', 'JAPAN'] },
  { ma_iso2: 'TH', ten_nuoc: 'Thái Lan', doi_tac: ['Thái Lan'], aliases: ['TH', 'THA', 'THAI LAN', 'THAILAND'] },
  { ma_iso2: 'SG', ten_nuoc: 'Singapore', doi_tac: ['Singapore'], aliases: ['SG', 'SGP', 'SINGAPORE', 'SING'] },
  { ma_iso2: 'MY', ten_nuoc: 'Malaysia', doi_tac: ['Malaysia'], aliases: ['MY', 'MYS', 'MALAYSIA', 'MA LAI'] },
  { ma_iso2: 'ID', ten_nuoc: 'Indonesia', doi_tac: ['Indonesia'], aliases: ['ID', 'IDN', 'INDONESIA', 'INDO'] },
  { ma_iso2: 'PH', ten_nuoc: 'Philippines', doi_tac: ['Philippines'], aliases: ['PH', 'PHL', 'PHILIPPINES'] },
  { ma_iso2: 'BN', ten_nuoc: 'Brunei', doi_tac: ['Brunei'], aliases: ['BN', 'BRN', 'BRUNEI'] },
  { ma_iso2: 'KH', ten_nuoc: 'Campuchia', doi_tac: ['Campuchia'], aliases: ['KH', 'KHM', 'CAMPUCHIA', 'CAMBODIA'] },
  { ma_iso2: 'LA', ten_nuoc: 'Lào', doi_tac: ['Lào'], aliases: ['LA', 'LAO', 'LAOS'] },
  { ma_iso2: 'MM', ten_nuoc: 'Myanmar', doi_tac: ['Myanmar'], aliases: ['MM', 'MMR', 'MYANMAR'] },
  { ma_iso2: 'AU', ten_nuoc: 'Australia', doi_tac: ['Australia'], aliases: ['AU', 'AUS', 'AUSTRALIA', 'UC'] },
  { ma_iso2: 'NZ', ten_nuoc: 'New Zealand', doi_tac: ['New Zealand'], aliases: ['NZ', 'NZL', 'NEW ZEALAND'] },
  { ma_iso2: 'IN', ten_nuoc: 'Ấn Độ', doi_tac: ['Ấn Độ'], aliases: ['IN', 'IND', 'AN DO', 'INDIA'] },
  { ma_iso2: 'CL', ten_nuoc: 'Chile', doi_tac: ['Chile'], aliases: ['CL', 'CHL', 'CHILE', 'CHI LE'] },
  { ma_iso2: 'RU', ten_nuoc: 'Liên bang Nga', doi_tac: ['Liên bang Nga'], aliases: ['RU', 'RUS', 'NGA', 'LIEN BANG NGA', 'RUSSIA'] },
  { ma_iso2: 'BY', ten_nuoc: 'Belarus', doi_tac: ['Belarus'], aliases: ['BY', 'BLR', 'BELARUS'] },
  { ma_iso2: 'KZ', ten_nuoc: 'Kazakhstan', doi_tac: ['Kazakhstan'], aliases: ['KZ', 'KAZ', 'KAZAKHSTAN'] },
  { ma_iso2: 'AM', ten_nuoc: 'Armenia', doi_tac: ['Armenia'], aliases: ['AM', 'ARM', 'ARMENIA'] },
  { ma_iso2: 'KG', ten_nuoc: 'Kyrgyzstan', doi_tac: ['Kyrgyzstan'], aliases: ['KG', 'KGZ', 'KYRGYZSTAN'] },
  { ma_iso2: 'CA', ten_nuoc: 'Canada', doi_tac: ['Canada'], aliases: ['CA', 'CAN', 'CANADA'] },
  { ma_iso2: 'MX', ten_nuoc: 'Mexico', doi_tac: ['Mexico'], aliases: ['MX', 'MEX', 'MEXICO'] },
  { ma_iso2: 'PE', ten_nuoc: 'Peru', doi_tac: ['Peru'], aliases: ['PE', 'PER', 'PERU'] },
  { ma_iso2: 'GB', ten_nuoc: 'Vương quốc Anh', doi_tac: ['Vương quốc Anh', 'Liên hiệp Vương quốc Anh và Bắc Ai-len'], aliases: ['GB', 'UK', 'GBR', 'VUONG QUOC ANH', 'ANH', 'UNITED KINGDOM', 'BRITAIN'] },
  { ma_iso2: 'EU', ten_nuoc: 'Liên minh châu Âu (EU)', doi_tac: ['Liên minh châu Âu (27 nước thành viên)', 'Andorra', 'San Marino', 'Ceuta và Melilla'], aliases: ['EU', 'EUR', 'LIEN MINH CHAU AU', 'CHAU AU', 'EUROPEAN UNION', 'DE', 'FR', 'IT', 'NL', 'ES', 'BE', 'AT', 'PL', 'SE', 'DK', 'FI', 'IE', 'PT', 'GR', 'CZ', 'HU', 'RO', 'BG', 'HR', 'SK', 'SI', 'LT', 'LV', 'EE', 'CY', 'MT', 'LU', 'DUC', 'PHAP', 'Y', 'HA LAN', 'TAY BAN NHA'] },
  { ma_iso2: 'CU', ten_nuoc: 'Cuba', doi_tac: ['Cuba'], aliases: ['CU', 'CUB', 'CUBA'] },
  { ma_iso2: 'IL', ten_nuoc: 'Israel', doi_tac: ['Nhà nước Israel'], aliases: ['IL', 'ISR', 'ISRAEL', 'NHA NUOC ISRAEL'] },
  { ma_iso2: 'AE', ten_nuoc: 'UAE', doi_tac: ['Các Tiểu vương quốc Ả-rập Thống nhất (UAE)'], aliases: ['AE', 'ARE', 'UAE', 'CAC TIEU VUONG QUOC A RAP THONG NHAT', 'CAC TIEU VUONG QUOC A-RAP THONG NHAT (UAE)'] },
  { ma_iso2: 'US', ten_nuoc: 'Hoa Kỳ', doi_tac: [], aliases: ['US', 'USA', 'HOA KY', 'NUOC MY', 'UNITED STATES'] },
  { ma_iso2: 'TW', ten_nuoc: 'Đài Loan', doi_tac: [], aliases: ['TW', 'TWN', 'DAI LOAN', 'TAIWAN'] },
]);

const ENTRY_HOA_KY = DANH_SACH_NUOC_XUAT_XU.find((e) => e.ma_iso2 === 'US');
const BAN_DO_NUOC_XUAT_XU = new Map();
for (const entry of DANH_SACH_NUOC_XUAT_XU) {
  for (const al of entry.aliases) {
    const k = boDau(String(al)).toLowerCase().replace(/\s+/g, ' ').trim();
    if (k) BAN_DO_NUOC_XUAT_XU.set(k, entry);
  }
}

/** Chuẩn hóa mã nước ISO-2 / tên nước xuất xứ sang mục cấu trúc. */
export function chuanHoaNuocXuatXu(raw) {
  if (raw === undefined || raw === null || raw === '') return { hopLe: true, giaTri: null };
  if (typeof raw !== 'string') {
    return { hopLe: false, loi: 'Tham số "nuoc_xuat_xu" phải là chuỗi (mã ISO-2 hoặc tên nước, ví dụ "CN", "Trung Quốc").' };
  }
  const exactNfc = raw.trim().normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  if ((exactNfc === 'mỹ' || exactNfc === 'nước mỹ') && ENTRY_HOA_KY) {
    return { hopLe: true, giaTri: ENTRY_HOA_KY };
  }
  const k = boDau(raw).toLowerCase().replace(/\s+/g, ' ').trim();
  const entry = BAN_DO_NUOC_XUAT_XU.get(k);
  if (!entry) {
    return {
      hopLe: false,
      loi: `Không nhận diện được "nuoc_xuat_xu": "${raw}". Hỗ trợ mã ISO-2 (CN, KR, JP, TH, SG, AU, GB, EU, US, TW...) hoặc tên nước tiếng Việt.`,
    };
  }
  return { hopLe: true, giaTri: entry };
}

/** Tổng hợp FTA hiệu lực & PSR áp dụng theo mã HS và nước xuất xứ. */
export function taoXuatXuFtaTheoNuoc(ftaRaw, nx, maHs, taiNgay, store) {
  const ftaHieuLuc = taiNgay ? locXuatXuFtaTaiNgay(ftaRaw, taiNgay, store) : ftaRaw;
  const refDay = taiNgay || ftaHieuLuc?.phien_ban || null;
  const doiTacSet = new Set(nx.doi_tac || []);
  const matchingFtas = (Array.isArray(ftaHieuLuc?.hiep_dinh) ? ftaHieuLuc.hiep_dinh : []).filter((f) => {
    if (!Array.isArray(f.doi_tac) || !f.doi_tac.some((dt) => doiTacSet.has(dt))) return false;
    if (!taiNgay && f.het_hieu_luc_tu) {
      return Boolean(refDay && refDay < f.het_hieu_luc_tu);
    }
    return true;
  });

  const psrList = traPsrTheoMaHs(ftaHieuLuc, maHs, taiNgay ? { taiNgay } : {});
  const psrByFta = new Map();
  for (const r of psrList) {
    if (!psrByFta.has(r.ma_fta)) psrByFta.set(r.ma_fta, []);
    psrByFta.get(r.ma_fta).push({
      ma_hs: r.ma_hs,
      cap_khop: r.cap_khop,
      tieu_chi: r.tieu_chi,
      cong_thuc: r.cong_thuc,
      mo_ta_hang: r.mo_ta_hang || null,
      phien_ban_hs: r.phien_ban_hs || null,
      so_hieu_nguon: r.so_hieu_nguon || null,
      ghi_chu: r.ghi_chu || null,
    });
  }

  return {
    chuan_fta: 'fta-psr@2',
    nuoc_xuat_xu: nx.ten_nuoc,
    ...(taiNgay ? { tai_ngay: taiNgay } : {}),
    tong_hiep_dinh: matchingFtas.length,
    hiep_dinh: matchingFtas.map((f) => ({
      id: f.id,
      ma_fta: f.ma_fta,
      ten_hiep_dinh: f.ten_hiep_dinh,
      mau_co: f.mau_co,
      tu_chung_nhan: f.tu_chung_nhan,
      de_minimis_mac_dinh: f.de_minimis_mac_dinh ?? null,
      van_ban: f.van_ban || [],
      psr_ap_dung: psrByFta.get(f.ma_fta) || [],
      ...(f.ghi_chu_phap_ly ? { ghi_chu_phap_ly: f.ghi_chu_phap_ly } : {}),
    })),
  };
}

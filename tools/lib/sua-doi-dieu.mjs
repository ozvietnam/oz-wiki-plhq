// Đọc, chuẩn hóa, tính trạng thái và kiểm tra đồ thị sửa đổi / bãi bỏ cấp Điều khoản (data/sua-doi-dieu/*.json).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { boDau, chuanCanh, khoa, ROOT } from './registry.mjs';
import { idDieuKhoan, tinhVanTay } from './van-tay.mjs';

export const LOAI_TAC_DONG_DIEU = ['SUA_DOI', 'BO_SUNG', 'BAI_BO', 'THAY_THE_CUM_TU', 'TAM_NGUNG'];
export const TRANG_THAI_DIEU = ['NGUYEN_BAN', 'DA_SUA_DOI', 'DA_BAI_BO', 'DA_BO_SUNG', 'TAM_NGUNG'];

const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/;
const RE_SHA256 = /^[0-9a-f]{64}$/;
const RE_ID_DIEU = /^vb:([a-z0-9-]+):d:([0-9a-z]+)(?::k:([^:\s]+))?(?::dm:([^:\s]+))?(?::p:([^:\s]+))?$/;
const RE_RANH_GIOI_DIEU_GOP_OCR = /\s(?:Điều|Điêu|Dieu)\s+\d+[a-z]?\.\s+(?:Sửa\s+đổi|Sửa\s+đôi|Sửa\s+đối|Bổ\s+sung|Bỗ\s+sung|Bô\s+sung|Bãi\s+bỏ|Bãi\s+bó|Thay\s+thế|Tạm\s+ngưng|Hiệu\s+lực|Điều\s+khoản\s+thi\s+hành|Tổ\s+chức\s+thực\s+hiện)/gu;

/**
 * Quét tuyến tính O(N) đánh dấu vị trí nằm bên trong ngoặc kép:
 * hỗ trợ ngoặc cong `“`/`”`, ngoặc thẳng `"` (kể cả OCR mở bằng `“` nhưng đóng bằng `"` khi thiếu `”`), và `«`/`»`.
 * @param {string} text
 * @returns {Uint8Array}
 */
export function tinhMangTrongNgoacKep(text) {
  const n = text.length;
  const inQuote = new Uint8Array(n);
  let curlyDepth = 0;
  let angleDepth = 0;
  let inStraight = false;

  for (let i = 0; i < n; i += 1) {
    const ch = text[i];
    if (ch === '“') {
      inQuote[i] = 1;
      curlyDepth += 1;
    } else if (ch === '”') {
      inQuote[i] = 1;
      if (curlyDepth > 0) {
        curlyDepth -= 1;
      } else if (inStraight) {
        inStraight = false;
      }
    } else if (ch === '«') {
      inQuote[i] = 1;
      angleDepth += 1;
    } else if (ch === '»') {
      inQuote[i] = 1;
      if (angleDepth > 0) angleDepth -= 1;
    } else if (ch === '"') {
      inQuote[i] = 1;
      if (inStraight) {
        inStraight = false;
      } else if (curlyDepth > 0) {
        // Kiểm tra OCR mở bằng `“` nhưng đóng bằng `"` (không có `”` đóng trước `“` kế tiếp hoặc cuối câu)
        const nextCloseCurly = text.indexOf('”', i + 1);
        const nextOpenCurly = text.indexOf('“', i + 1);
        if (nextCloseCurly === -1 || (nextOpenCurly !== -1 && nextOpenCurly < nextCloseCurly)) {
          curlyDepth -= 1;
        } else {
          inStraight = true;
        }
      } else {
        inStraight = true;
      }
    } else {
      inQuote[i] = (curlyDepth > 0 || angleDepth > 0 || inStraight) ? 1 : 0;
    }
  }
  return inQuote;
}

/**
 * Cắt bỏ phần Điều tiếp theo bị OCR gộp nhầm vào cuối bản ghi hiện tại (ngoài ngoặc kép).
 * @param {string} text
 * @param {Uint8Array} [inQuote]
 * @returns {number}
 */
export function timViTriCatDieuGopOcr(text, inQuote = null) {
  if (!text || text.length < 30) return text ? text.length : 0;
  const mask = inQuote || tinhMangTrongNgoacKep(text);
  RE_RANH_GIOI_DIEU_GOP_OCR.lastIndex = 0;
  let m;
  while ((m = RE_RANH_GIOI_DIEU_GOP_OCR.exec(text)) !== null) {
    if (m.index > 20 && mask[m.index] === 0) {
      return m.index;
    }
  }
  return text.length;
}

/**
 * Chuẩn hóa mã Điều về khóa so khớp gọn (vd: "Điều 16a" | 16 → "16a" | "16").
 * @param {string|number|null|undefined} d
 * @returns {string|null}
 */
export function chuanHoaMaDieu(d) {
  if (d === undefined || d === null || d === '') return null;
  const s = boDau(String(d).normalize('NFC'))
    .trim()
    .toLowerCase()
    .replace(/^(?:dieu|d\.)\s*/i, '')
    .replace(/[.:;,)]+$/, '')
    .replace(/\s+/g, '');
  return s || null;
}

/**
 * Tạo khóa tra cứu duy nhất cho một Điều của một văn bản đích.
 * @param {string} soHieuDich
 * @param {string|number} dieuDich
 */
export function khoaDieuDich(soHieuDich, dieuDich) {
  const kVb = khoa(soHieuDich);
  const kD = chuanHoaMaDieu(dieuDich);
  if (!kVb || !kD) return null;
  return `${kVb}::${kD}`;
}

/**
 * Tìm tiểu mục khoản `khoanNguon` bên trong một bản ghi cấp Điều (`rec.khoan == null`)
 * có tính đến độ sâu ngoặc kép (`“...”`, `"..."`, `«...»`) để tuyệt đối không cắt nhầm các khoản nằm bên trong lời trích dẫn.
 * @param {string} noiDung
 * @param {string|number|null|undefined} khoanNguon
 * @returns {{ timThayKhoan: boolean, noi_dung_khoan: string, vi_tri: [number, number] }}
 */
export function timTieuMucKhoanNguon(noiDung, khoanNguon) {
  const fullText = String(noiDung ?? '');
  if (!fullText) {
    return { timThayKhoan: false, noi_dung_khoan: '', vi_tri: [0, 0] };
  }
  const inQuote = tinhMangTrongNgoacKep(fullText);
  const cutEnd = timViTriCatDieuGopOcr(fullText, inQuote);
  const text = fullText.slice(0, cutEnd);

  if (khoanNguon === undefined || khoanNguon === null || String(khoanNguon).trim() === '') {
    return { timThayKhoan: false, noi_dung_khoan: text, vi_tri: [0, text.length] };
  }
  const targetK = String(khoanNguon).trim().toLowerCase();

  // Quét các mốc bắt đầu khoản cấp ngoài (`1. `, `2. `...) CHỈ KHI nằm ngoài mọi loại ngoặc kép.
  const markers = [];
  const reMarker = /(?:^|[\s.;”"»])(\d+[a-z]?)\.\s+(?=[A-ZĐÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ0-9“"«])/gu;
  let m;
  while ((m = reMarker.exec(text)) !== null) {
    const prefixLen = m[0].indexOf(m[1]);
    const markerStart = m.index + prefixLen;
    if (inQuote[markerStart] === 0) {
      markers.push({ k: m[1].toLowerCase(), idx: markerStart });
    }
  }

  const pos = markers.findIndex((x) => x.k === targetK);
  if (pos === -1) {
    return { timThayKhoan: false, noi_dung_khoan: text, vi_tri: [0, text.length] };
  }

  const start = markers[pos].idx;
  const end = pos + 1 < markers.length ? markers[pos + 1].idx : text.length;
  let trimEnd = end;
  while (trimEnd > start && /\s/.test(text[trimEnd - 1])) trimEnd -= 1;
  return {
    timThayKhoan: true,
    noi_dung_khoan: text.slice(start, trimEnd),
    vi_tri: [start, trimEnd],
  };
}

/**
 * Rút nguyên văn đoạn trích thay thế/bổ sung trong ngoặc kép `“...”`, `"..."` hoặc `«...»` (dài >= 15 ký tự)
 * ngay sau cụm `"như sau:"` / `"bổ sung...:"`, bảo đảm `noiDung.slice(start, end) === trich_dan_thay_the` 100%.
 * Tuyệt đối không đoán mò khi thiếu ngoặc đóng, không tìm thấy khoản nguồn ngoài ngoặc, hoặc có nhiều khối trích dẫn rời rạc.
 * @param {string} noiDung
 * @param {string|number|null} [khoanNguon]
 * @returns {{ trich_dan_thay_the: string, vi_tri_trich_dan: [number, number] } | null}
 */
export function rutTrichDanThayThe(noiDung, khoanNguon = null) {
  if (typeof noiDung !== 'string' || noiDung.length < 20) return null;
  const hasExplicitKhoan = khoanNguon !== undefined && khoanNguon !== null && String(khoanNguon).trim() !== '';
  const tieuMuc = timTieuMucKhoanNguon(noiDung, khoanNguon);
  if (hasExplicitKhoan && !tieuMuc.timThayKhoan) return null;

  const [spanStart, spanEnd] = tieuMuc.vi_tri;
  const sub = noiDung.slice(spanStart, spanEnd);
  if (sub.length < 20) return null;

  const reSuaLai = /(?:nay,?\s+)?s\s*(?:ửa|ua)\s+l\s*(?:ại|ai)\s+l\s*(?:à|a)\s*:\s*/iu;
  const reLead = /(?:như\s+sau|nhu\s+sau|(?:bổ|bo)\s+sung[^:“”"«»\n]{0,80})\s*:\s*/iu;
  const leadMatch = reSuaLai.exec(sub) || reLead.exec(sub);
  if (!leadMatch) return null;

  const afterLead = leadMatch.index + leadMatch[0].length;
  // Cho phép tối đa 25 ký tự nhiễu OCR ngắn (khoảng trắng, gạch dưới, số trang) nhưng không chứa tiểu mục `a) ... như sau:`
  const prefixSlice = sub.slice(afterLead, afterLead + 28);
  const qRel = prefixSlice.search(/[“"«]/);
  if (qRel === -1) return null;
  const preBetween = prefixSlice.slice(0, qRel);
  if (/[a-zđ]\)/i.test(preBetween)) return null;

  const openPos = afterLead + qRel;
  const openCh = sub[openPos];
  let closePos = -1;

  if (openCh === '“') {
    let depth = 1;
    for (let i = openPos + 1; i < sub.length; i += 1) {
      const ch = sub[i];
      if (ch === '“') depth += 1;
      else if (ch === '”') {
        depth -= 1;
        if (depth === 0) {
          closePos = i;
          break;
        }
      }
    }
    // Dự phòng OCR: mở bằng `“` nhưng kết câu bằng `"` thẳng ở sát cuối tiểu mục khi không có `”`
    if (closePos === -1 && !sub.slice(openPos + 1).includes('”')) {
      const lastStraight = sub.lastIndexOf('"');
      if (lastStraight > openPos + 15 && lastStraight >= sub.length - 5) {
        closePos = lastStraight;
      }
    }
  } else if (openCh === '«') {
    let depth = 1;
    for (let i = openPos + 1; i < sub.length; i += 1) {
      const ch = sub[i];
      if (ch === '«') depth += 1;
      else if (ch === '»') {
        depth -= 1;
        if (depth === 0) {
          closePos = i;
          break;
        }
      }
    }
  } else {
    for (let i = openPos + 1; i < sub.length; i += 1) {
      if (sub[i] === '"') {
        closePos = i;
        break;
      }
      if (sub[i] === '”' && !sub.slice(i + 1).includes('"')) {
        closePos = i;
        break;
      }
    }
  }

  if (closePos === -1) return null;

  // Nếu phía sau ngoặc đóng vẫn còn khối trích dẫn sửa đổi/bổ sung khác trong cùng khoản (vd a) ... “...” b) ... “...”) → không đoán gộp
  const tailAfterClose = sub.slice(closePos + 1);
  if (/[“"«][^”"»]{10,}[”"»]/.test(tailAfterClose)) return null;

  let sIdx = spanStart + openPos + 1;
  let eIdx = spanStart + closePos;
  while (sIdx < eIdx && /\s/.test(noiDung[sIdx])) sIdx += 1;
  while (eIdx > sIdx && /\s/.test(noiDung[eIdx - 1])) eIdx -= 1;
  if (eIdx - sIdx < 15) return null;

  const trichDan = noiDung.slice(sIdx, eIdx);
  return {
    trich_dan_thay_the: trichDan,
    vi_tri_trich_dan: [sIdx, eIdx],
  };
}

export function soSanhTacDong(a, b) {
  const da = a.tu_ngay ? String(a.tu_ngay) : '9999-99-99';
  const db = b.tu_ngay ? String(b.tu_ngay) : '9999-99-99';
  return da.localeCompare(db)
    || String(a.van_ban_nguon || '').localeCompare(String(b.van_ban_nguon || ''))
    || (Number(a.dieu_nguon) || 0) - (Number(b.dieu_nguon) || 0)
    || (a.khoan_nguon == null ? -1 : Number(a.khoan_nguon) || 0) - (b.khoan_nguon == null ? -1 : Number(b.khoan_nguon) || 0)
    || String(a.khoan_dich || '').localeCompare(String(b.khoan_dich || ''));
}

/**
 * Nạp toàn bộ tệp JSON trong `data/sua-doi-dieu/*.json` và dựng chỉ mục ngược theo (văn bản đích, điều đích).
 * @param {string} [root]
 */
export function napSuaDoiDieu(root = ROOT) {
  const dir = join(root, 'data', 'sua-doi-dieu');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const loiDoc = [];
  const banGhi = [];
  const theoDich = new Map();
  const theoNguon = new Map();

  for (const file of files) {
    const rel = `data/sua-doi-dieu/${file}`;
    let rec;
    try {
      rec = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch (e) {
      loiDoc.push({ file: rel, msg: `JSON hỏng: ${e.message}` });
      continue;
    }
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
      loiDoc.push({ file: rel, msg: 'tệp không phải JSON object hợp lệ' });
      continue;
    }
    const item = { ...rec, _file: rel, _filename: file };
    banGhi.push(item);
    const kNguon = khoa(rec.van_ban_nguon);
    if (kNguon) theoNguon.set(kNguon, item);

    for (const t of Array.isArray(rec.tac_dong) ? rec.tac_dong : []) {
      if (!t || typeof t !== 'object') continue;
      if (t.dieu_dich == null) continue;
      const kd = khoaDieuDich(t.van_ban_dich, t.dieu_dich);
      if (!kd) continue;
      const entry = {
        loai: t.loai,
        van_ban_nguon: rec.van_ban_nguon,
        slug_nguon: rec.slug_nguon,
        ...(t.slug_dich !== undefined ? { slug_dich: t.slug_dich } : {}),
        ...(t.id_dieu_nguon !== undefined ? { id_dieu_nguon: t.id_dieu_nguon } : {}),
        ...(t.id_dieu_dich !== undefined ? { id_dieu_dich: t.id_dieu_dich } : {}),
        ...(t.van_dieu_nguon !== undefined ? { van_dieu_nguon: t.van_dieu_nguon } : {}),
        dieu_nguon: t.dieu_nguon,
        khoan_nguon: t.khoan_nguon ?? null,
        khoan_dich: t.khoan_dich ?? null,
        phu_luc_dich: t.phu_luc_dich ?? null,
        tu_ngay: t.tu_ngay ?? rec.hieu_luc_tu ?? null,
        trang_pdf: t.trang_pdf ?? null,
        can_cu: t.can_cu || '',
        trich_yeu: t.trich_yeu || '',
        ...(t.trich_dan_thay_the !== undefined ? { trich_dan_thay_the: t.trich_dan_thay_the } : {}),
        ...(t.vi_tri_trich_dan !== undefined ? { vi_tri_trich_dan: t.vi_tri_trich_dan } : {}),
      };
      if (!theoDich.has(kd)) theoDich.set(kd, []);
      theoDich.get(kd).push(entry);
    }
  }

  for (const list of theoDich.values()) {
    list.sort(soSanhTacDong);
  }

  return {
    tep: files.length,
    loiDoc,
    banGhi,
    theoDich,
    theoNguon,
  };
}

/**
 * Suy luận trạng thái cấp Điều (`NGUYEN_BAN` | `DA_SUA_DOI` | `DA_BAI_BO` | `DA_BO_SUNG` | `TAM_NGUNG`).
 * @param {Array<object>} lichSu
 * @param {{ taiNgay?: string }} [opts]
 * @returns {'NGUYEN_BAN'|'DA_SUA_DOI'|'DA_BAI_BO'|'DA_BO_SUNG'|'TAM_NGUNG'}
 */
export function tinhTrangThaiDieu(lichSu, opts = {}) {
  const { taiNgay = null } = opts || {};
  let list = Array.isArray(lichSu) ? lichSu.filter(Boolean) : [];
  if (taiNgay) {
    list = list.filter((e) => !e.tu_ngay || String(e.tu_ngay) <= taiNgay);
  }
  if (list.length === 0) return 'NGUYEN_BAN';

  const sorted = [...list].sort(soSanhTacDong);

  // Bãi bỏ toàn Điều (khoan_dich null/rỗng) → DA_BAI_BO, trừ khi có sửa đổi/bổ sung muộn hơn hẳn.
  const baiBoToanDieu = sorted.filter(
    (e) => e.loai === 'BAI_BO' && (e.khoan_dich === undefined || e.khoan_dich === null || String(e.khoan_dich).trim() === ''),
  );
  if (baiBoToanDieu.length > 0) {
    const lanCuoiBaiBo = baiBoToanDieu[baiBoToanDieu.length - 1];
    const coKhoiPhucMuonHon = sorted.some(
      (e) => (e.loai === 'SUA_DOI' || e.loai === 'BO_SUNG')
        && e.tu_ngay
        && lanCuoiBaiBo.tu_ngay
        && String(e.tu_ngay) > String(lanCuoiBaiBo.tu_ngay),
    );
    if (!coKhoiPhucMuonHon) return 'DA_BAI_BO';
  }

  // Tạm ngưng hiệu lực đang là tác động mới nhất
  const lanCuoi = sorted[sorted.length - 1];
  if (lanCuoi.loai === 'TAM_NGUNG') {
    const cungNgay = sorted.filter((e) => (e.tu_ngay || '') === (lanCuoi.tu_ngay || ''));
    if (cungNgay.every((e) => e.loai === 'TAM_NGUNG')) return 'TAM_NGUNG';
  }

  // Chỉ bổ sung (thêm điều/khoản) mà chưa sửa/bãi bỏ nội dung cũ
  if (sorted.every((e) => e.loai === 'BO_SUNG')) return 'DA_BO_SUNG';

  return 'DA_SUA_DOI';
}

function docBanDoDieuJsonlTheoSlug(root, slug, cache) {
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
        const id = idDieuKhoan(slug, rec.dieu, rec.khoan, rec.diem, rec.phan);
        byId.set(id, rec);
      }
    } catch {
      // Lỗi JSONL riêng đã có bộ kiểm điều khoản bắt.
    }
  }
  cache.set(slug, byId);
  return byId;
}

/**
 * Kiểm tra toàn vẹn toàn bộ `data/sua-doi-dieu/*.json` đối chiếu với `registry` và `.dieu.jsonl`.
 * Tương thích ngược 100% với bản ghi tối thiểu trong mock test; kiểm nghiêm ngặt các trường khóa chuẩn & trích dẫn khi có mặt.
 * @param {ReturnType<import('./registry.mjs').napSo>} so
 * @param {string} [root]
 */
export function kiemTraSuaDoiDieu(so, root = ROOT) {
  const nap = napSuaDoiDieu(root);
  const loi = [...nap.loiDoc];
  const canhBao = [];
  const dieuJsonlCache = new Map();

  const canhHopLeTheoNguon = new Map();
  for (const d of so.vanBan) {
    const s = new Set();
    for (const nhom of ['sua_doi', 'bai_bo', 'tam_ngung']) {
      for (const raw of d.quan_he?.[nhom] || []) {
        const c = chuanCanh(raw);
        if (c) s.add(khoa(c.so_hieu));
      }
    }
    canhHopLeTheoNguon.set(khoa(d.so_hieu), s);
  }

  let soTacDong = 0;

  for (const rec of nap.banGhi) {
    const f = rec._file;
    const expectedSlug = rec._filename.replace(/\.json$/, '');
    if (rec.slug_nguon !== expectedSlug) {
      loi.push({ file: f, msg: `slug_nguon "${rec.slug_nguon}" không khớp tên tệp "${expectedSlug}"` });
    }
    const kNguon = khoa(rec.van_ban_nguon);
    const dsNguon = kNguon ? so.theoKhoa.get(kNguon) : null;
    if (!dsNguon || dsNguon.length === 0) {
      loi.push({ file: f, msg: `van_ban_nguon "${rec.van_ban_nguon}" không tồn tại trong registry/` });
      continue;
    }
    const docNguon = dsNguon[0];
    if (docNguon._slug !== rec.slug_nguon) {
      loi.push({ file: f, msg: `slug_nguon "${rec.slug_nguon}" khác _slug trong registry ("${docNguon._slug}")` });
    }
    if (rec.hieu_luc_tu != null && !RE_NGAY.test(String(rec.hieu_luc_tu))) {
      loi.push({ file: f, msg: `hieu_luc_tu "${rec.hieu_luc_tu}" phải là YYYY-MM-DD hoặc null` });
    }
    if (!Array.isArray(rec.tac_dong)) {
      loi.push({ file: f, msg: 'tac_dong phải là mảng' });
      continue;
    }

    const canhHopLe = canhHopLeTheoNguon.get(khoa(docNguon.so_hieu)) || new Set();
    const seenKeys = new Set();
    const dieuMapNguon = docBanDoDieuJsonlTheoSlug(root, docNguon._slug, dieuJsonlCache);

    rec.tac_dong.forEach((t, idx) => {
      soTacDong += 1;
      const prefix = `tac_dong[${idx}]`;
      if (!t || typeof t !== 'object' || Array.isArray(t)) {
        loi.push({ file: f, msg: `${prefix} không phải object` });
        return;
      }
      const kDich = khoa(t.van_ban_dich);
      const docDich = kDich ? so.theoKhoa.get(kDich)?.[0] : null;
      if (!kDich || !docDich) {
        loi.push({ file: f, msg: `${prefix}: van_ban_dich "${t.van_ban_dich}" không tồn tại trong registry/` });
      } else if (!canhHopLe.has(kDich)) {
        loi.push({ file: f, msg: `${prefix}: ${rec.van_ban_nguon} chưa khai báo quan_he (sua_doi/bai_bo/tam_ngung) tới ${t.van_ban_dich} trong registry/` });
      }
      if (!LOAI_TAC_DONG_DIEU.includes(t.loai)) {
        loi.push({ file: f, msg: `${prefix}: loai "${t.loai}" không hợp lệ` });
      }
      if (t.dieu_dich == null && !String(t.phu_luc_dich || '').trim()) {
        loi.push({ file: f, msg: `${prefix}: thiếu cả dieu_dich lẫn phu_luc_dich` });
      }
      const maDieuDich = t.dieu_dich != null ? chuanHoaMaDieu(t.dieu_dich) : null;
      if (t.dieu_dich != null && !maDieuDich) {
        loi.push({ file: f, msg: `${prefix}: dieu_dich "${t.dieu_dich}" không hợp lệ` });
      }
      if (t.tu_ngay != null && !RE_NGAY.test(String(t.tu_ngay))) {
        loi.push({ file: f, msg: `${prefix}: tu_ngay "${t.tu_ngay}" phải là YYYY-MM-DD hoặc null` });
      }
      if (t.dieu_nguon === undefined || t.dieu_nguon === null || String(t.dieu_nguon).trim() === '') {
        loi.push({ file: f, msg: `${prefix}: thiếu dieu_nguon` });
      }
      if (typeof t.can_cu !== 'string' || !t.can_cu.trim()) {
        loi.push({ file: f, msg: `${prefix}: can_cu phải là chuỗi không rỗng` });
      }

      // Kiểm khóa chuẩn mở rộng khi được khai báo
      if (t.slug_dich !== undefined && t.slug_dich !== null && docDich && t.slug_dich !== docDich._slug) {
        loi.push({ file: f, msg: `${prefix}: slug_dich "${t.slug_dich}" khác _slug văn bản đích "${docDich._slug}"` });
      }
      if (t.id_dieu_nguon !== undefined && t.id_dieu_nguon !== null) {
        const mIdSrc = String(t.id_dieu_nguon).match(RE_ID_DIEU);
        if (!mIdSrc || mIdSrc[1] !== docNguon._slug) {
          loi.push({ file: f, msg: `${prefix}: id_dieu_nguon "${t.id_dieu_nguon}" sai định dạng hoặc lệch slug_nguon` });
        }
      }
      if (t.id_dieu_dich !== undefined) {
        if (t.dieu_dich == null) {
          if (t.id_dieu_dich !== null) {
            loi.push({ file: f, msg: `${prefix}: dieu_dich là null thì id_dieu_dich phải là null` });
          }
        } else if (docDich && maDieuDich) {
          const expectedIdDich = idDieuKhoan(docDich._slug, maDieuDich);
          if (t.id_dieu_dich !== expectedIdDich) {
            loi.push({ file: f, msg: `${prefix}: id_dieu_dich "${t.id_dieu_dich}" khác khóa chuẩn "${expectedIdDich}"` });
          }
        }
      }

      const srcClause = (t.id_dieu_nguon && dieuMapNguon) ? dieuMapNguon.get(t.id_dieu_nguon) : null;
      if (t.van_dieu_nguon !== undefined && t.van_dieu_nguon !== null) {
        if (typeof t.van_dieu_nguon !== 'string' || !RE_SHA256.test(t.van_dieu_nguon)) {
          loi.push({ file: f, msg: `${prefix}: van_dieu_nguon "${t.van_dieu_nguon}" không phải SHA-256 hợp lệ` });
        } else if (srcClause && tinhVanTay(srcClause.noi_dung) !== t.van_dieu_nguon) {
          loi.push({ file: f, msg: `${prefix}: van_dieu_nguon lệch với SHA-256 nội dung ${t.id_dieu_nguon} trong .dieu.jsonl` });
        }
      }

      const hasQuote = t.trich_dan_thay_the !== undefined && t.trich_dan_thay_the !== null;
      const hasSpan = t.vi_tri_trich_dan !== undefined && t.vi_tri_trich_dan !== null;
      if (hasQuote !== hasSpan) {
        loi.push({ file: f, msg: `${prefix}: trich_dan_thay_the và vi_tri_trich_dan phải đồng thời khác null hoặc cùng là null` });
      } else if (hasQuote) {
        if (typeof t.trich_dan_thay_the !== 'string' || t.trich_dan_thay_the.length < 15) {
          loi.push({ file: f, msg: `${prefix}: trich_dan_thay_the phải là chuỗi dài >= 15 ký tự` });
        }
        if (
          !Array.isArray(t.vi_tri_trich_dan)
          || t.vi_tri_trich_dan.length !== 2
          || !Number.isInteger(t.vi_tri_trich_dan[0])
          || !Number.isInteger(t.vi_tri_trich_dan[1])
          || t.vi_tri_trich_dan[0] < 0
          || t.vi_tri_trich_dan[0] >= t.vi_tri_trich_dan[1]
        ) {
          loi.push({ file: f, msg: `${prefix}: vi_tri_trich_dan phải là cặp [start, end] nguyên hợp lệ` });
        } else if (srcClause) {
          const [s, e] = t.vi_tri_trich_dan;
          if (srcClause.noi_dung.slice(s, e) !== t.trich_dan_thay_the) {
            loi.push({ file: f, msg: `${prefix}: rec.noi_dung.slice(${s}, ${e}) không khớp 100% với trich_dan_thay_the` });
          }
        }
      }

      const dupKey = `${kDich || ''}::${maDieuDich || ''}::${t.khoan_dich ?? ''}::${t.phu_luc_dich ?? ''}::${t.loai || ''}::${t.dieu_nguon ?? ''}::${t.khoan_nguon ?? ''}`;
      if (seenKeys.has(dupKey)) {
        loi.push({ file: f, msg: `${prefix}: trùng bản ghi tác động (${dupKey})` });
      }
      seenKeys.add(dupKey);
    });
  }

  return {
    loi,
    canhBao,
    soTep: nap.tep,
    soTacDong,
  };
}

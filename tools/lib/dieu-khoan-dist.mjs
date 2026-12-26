// Dựng chỉ mục điều khoản (nguyên văn nguồn A + tóm tắt nháp doc-hieu) và chỉ mục hóa chất theo mã CAS.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, bacNguon, homNay, khoa, LUOC_DO_PHIEN_BAN } from './registry.mjs';
import { docCsv, kiemDanhMucCas, COT_CAS } from './danh-muc.mjs';
import { khoaDieuDich, napSuaDoiDieu, tinhTrangThaiDieu } from './sua-doi-dieu.mjs';
import { LOP_DU_LIEU, tinhVanTay, idDieuKhoan, nutBieuHs, idCas } from './van-tay.mjs';

export const GIAY_PHEP = 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/';
export const MIEN_TRU = 'Tham khảo, không phải tư vấn pháp lý. Xem và đối chiếu văn bản gốc nguồn bậc A trước khi áp dụng.';
export const CANH_BAO_TANG_NHAP =
  'Tầng TOM_TAT_NHAP được trích tự động bởi LLM (da_soat: false) — CHỈ dùng để định vị điều khoản, KHÔNG trích dẫn nguyên văn hay làm căn cứ pháp lý; chỉ dùng NGUYEN_VAN_NGUON_A để trích dẫn căn cứ.';

const SUFFIXES = ['-body-ocr', '-ocr-body', '-toanvan', '-body', '-ocr', '-tiep'];
const RE_DIEU_SO = /^(?:Điều\s+(\d+)|(\d+)[.)]?)\s*$/i;

function nguonADauTien(d, nguonMap) {
  return (d?.nguon || []).find((n) => bacNguon(n.url, nguonMap) === 'A')?.url || null;
}

/** Bỏ đuôi kỹ thuật (-body, -ocr, -tiep, -toanvan...) tương tự norm_slug trong gop-doc-hieu.py. */
export function chuanHoaSlugDocHieu(slug) {
  let s = String(slug || '');
  let changed = true;
  while (changed) {
    changed = false;
    for (const suf of SUFFIXES) {
      if (s.endsWith(suf) && s.length > suf.length + 1) {
        s = s.slice(0, -suf.length);
        changed = true;
        break;
      }
    }
  }
  return s;
}

function timVanBanTheoSlug(rawSlug, so, bySlug) {
  let ns = chuanHoaSlugDocHieu(rawSlug);
  if (bySlug.has(ns)) return { d: bySlug.get(ns), slug: ns };
  if (ns.endsWith('ocr') && !ns.endsWith('-ocr') && bySlug.has(ns.slice(0, -3))) {
    const trimmed = ns.slice(0, -3);
    return { d: bySlug.get(trimmed), slug: trimmed };
  }
  const yrMatches = so.vanBan.filter(
    (d) => d._slug.startsWith(`${ns}-`) && /^\d{4}$/.test(d._slug.slice(ns.length + 1)),
  );
  if (yrMatches.length === 1) return { d: yrMatches[0], slug: yrMatches[0]._slug };
  return { d: null, slug: ns };
}

export { timVanBanTheoSlug };

/** Nhận diện bản ghi rác phụ lục/placeholder không có số điều thực (rỗng, "-", "—", "–", "n/a", "null"...). */
export function laDieuRac(dieu) {
  if (dieu === null || dieu === undefined) return true;
  const s = String(dieu).trim();
  if (!s) return true;
  if (/^[-—–]+$/.test(s)) return true;
  if (/^(?:n\/a|null|none|undefined)$/i.test(s)) return true;
  if (/^(?:<[^>]*>|\(?không\s*(?:rõ|có|xác\s*định|đánh\s*số|ghi)(?:\s*(?:số\s*|đánh\s*số\s*)?điều(?:\s*rõ\s*ràng)?)?\)?)$/i.test(s)) return true;
  return false;
}

function chuanBanGhiDieuKhoan(rec) {
  return {
    dieu: rec.dieu ?? null,
    ten: rec.ten ?? null,
    tom_tat: rec.tom_tat ?? null,
    nghia_vu_xnk: Array.isArray(rec.nghia_vu_xnk)
      ? rec.nghia_vu_xnk.map(String).filter((x) => x.trim())
      : [],
    nguon_trich: rec.nguon_trich ?? null,
    da_soat: false,
  };
}

function gopDieuKhoanNhieuTep(existing, incoming) {
  // Khi nhiều tệp .dieu.jsonl trỏ về cùng 1 văn bản (vd *-body + bản gộp), ưu tiên bản đầy đủ hơn cho Điều N trùng.
  const out = [...existing];
  const byDieuSo = new Map();
  const exactSeen = new Set();
  out.forEach((item, idx) => {
    const mm = String(item.dieu || '').trim().match(RE_DIEU_SO);
    if (mm) byDieuSo.set(mm[1] || mm[2], idx);
    exactSeen.add(`${item.dieu ?? ''}\0${item.ten ?? ''}`);
  });
  for (const item of incoming) {
    const mm = String(item.dieu || '').trim().match(RE_DIEU_SO);
    const key = `${item.dieu ?? ''}\0${item.ten ?? ''}`;
    if (mm) {
      const n = mm[1] || mm[2];
      if (byDieuSo.has(n)) {
        const prevIdx = byDieuSo.get(n);
        if (JSON.stringify(item).length > JSON.stringify(out[prevIdx]).length) {
          out[prevIdx] = item;
        }
        continue;
      }
      byDieuSo.set(n, out.length);
    } else if (exactSeen.has(key)) {
      continue;
    }
    exactSeen.add(key);
    out.push(item);
  }
  return out;
}

const RE_PARENT_EID_QT = /^vb:[^:]+:qt(?::|$)/;

export function laDieuKhoanQuyTrinh(c) {
  return RE_PARENT_EID_QT.test(c?.parent_eid || '');
}

function sapXepDieuKhoanNguonA(items) {
  return [...items].sort((a, b) => {
    const qa = laDieuKhoanQuyTrinh(a) ? 1 : 0;
    const qb = laDieuKhoanQuyTrinh(b) ? 1 : 0;
    if (qa !== qb) return qa - qb;
    const da = Number(a.dieu ?? 0);
    const db = Number(b.dieu ?? 0);
    if (da !== db) return da - db;
    const ka = a.khoan != null ? Number(a.khoan) : -1;
    const kb = b.khoan != null ? Number(b.khoan) : -1;
    if (ka !== kb) return ka - kb;
    return String(a.diem ?? '').localeCompare(String(b.diem ?? ''));
  });
}

/**
 * Gộp `xac_minh.dieu_khoan` biên tập trong YAML với bản trích đầy đủ từ `data/dieu-khoan-day-du/*.dieu.jsonl`.
 * Bảo toàn 100% mục có phân `khoan`/`diem` trong YAML; nâng cấp mục mức Điều nếu bản đầy đủ dài hơn;
 * bổ sung mọi `Điều N` chưa có trong YAML và tách biệt khóa nhóm giữa văn bản chính và Quy trình đính kèm (`qt`).
 */
export function gopDieuKhoanNguonA(yamlClauses = [], fullClauses = []) {
  const base = Array.isArray(yamlClauses) ? [...yamlClauses] : [];
  if (!Array.isArray(fullClauses) || fullClauses.length === 0) return base;

  const phamViCua = (c) => (laDieuKhoanQuyTrinh(c) ? 'qt' : 'main');
  const dieuCoPhanCapYaml = new Set();
  const idxTheoKhoaDayDu = new Map();
  const idxMucDieuDon = new Map();
  base.forEach((yc, idx) => {
    const dNum = Number(yc?.dieu);
    if (!Number.isInteger(dNum) || dNum < 1) return;
    const scope = phamViCua(yc);
    const scopeDieu = `${scope}:${dNum}`;
    const compKey = `${scopeDieu}:${yc.khoan ?? ''}:${yc.diem ?? ''}`;
    idxTheoKhoaDayDu.set(compKey, idx);
    if (yc.khoan != null || yc.diem != null) {
      dieuCoPhanCapYaml.add(scopeDieu);
    } else if (!idxMucDieuDon.has(scopeDieu)) {
      idxMucDieuDon.set(scopeDieu, idx);
    }
  });

  const dieuCoNhieuKhoanTrongFull = new Set();
  const countKhoanByDieu = new Map();
  const sumLenKhoanByDieu = new Map();
  for (const fc of fullClauses) {
    if (fc?.khoan != null && Number.isInteger(Number(fc.dieu))) {
      const scopeDieu = `${phamViCua(fc)}:${Number(fc.dieu)}`;
      countKhoanByDieu.set(scopeDieu, (countKhoanByDieu.get(scopeDieu) || 0) + 1);
      sumLenKhoanByDieu.set(scopeDieu, (sumLenKhoanByDieu.get(scopeDieu) || 0) + String(fc.noi_dung || '').length);
    }
  }
  for (const [scopeDieu, cnt] of countKhoanByDieu) {
    if (cnt >= 2) dieuCoNhieuKhoanTrongFull.add(scopeDieu);
  }

  // Nếu YAML chỉ có 1 mục cấp Điều đơn (không có phân khoản) bị cắt cụt trong khi .dieu.jsonl đã bóc đủ Khoản 1..K dài hơn, thay thế mục Điều cụt đó để tránh giữ bản cắt 1.800 ký tự song song.
  const out = base.filter((yc) => {
    const dNum = Number(yc?.dieu);
    if (!Number.isInteger(dNum) || dNum < 1) return true;
    if (yc.khoan != null || yc.diem != null) return true;
    const scopeDieu = `${phamViCua(yc)}:${dNum}`;
    if (!dieuCoPhanCapYaml.has(scopeDieu) && dieuCoNhieuKhoanTrongFull.has(scopeDieu)) {
      const fullLen = sumLenKhoanByDieu.get(scopeDieu) || 0;
      if (fullLen > String(yc.noi_dung || '').length) return false;
    }
    return true;
  });
  idxTheoKhoaDayDu.clear();
  idxMucDieuDon.clear();
  out.forEach((yc, idx) => {
    const dNum = Number(yc?.dieu);
    if (!Number.isInteger(dNum) || dNum < 1) return;
    const scopeDieu = `${phamViCua(yc)}:${dNum}`;
    const compKey = `${scopeDieu}:${yc.khoan ?? ''}:${yc.diem ?? ''}`;
    idxTheoKhoaDayDu.set(compKey, idx);
    if (yc.khoan == null && yc.diem == null && !idxMucDieuDon.has(scopeDieu)) {
      idxMucDieuDon.set(scopeDieu, idx);
    }
  });
  for (const fc of fullClauses) {
    const dNum = Number(fc?.dieu);
    if (!Number.isInteger(dNum) || dNum < 1) continue;
    const scopeDieu = `${phamViCua(fc)}:${dNum}`;
    if (fc.khoan != null) {
      const compKey = `${scopeDieu}:${fc.khoan}:${fc.diem ?? ''}`;
      if (idxTheoKhoaDayDu.has(compKey)) {
        const idx = idxTheoKhoaDayDu.get(compKey);
        if (String(fc.noi_dung || '').length > String(out[idx]?.noi_dung || '').length) {
          out[idx] = { ...out[idx], ...fc };
        }
        continue;
      }
      idxTheoKhoaDayDu.set(compKey, out.length);
      out.push(fc);
      continue;
    }

    if (dieuCoPhanCapYaml.has(scopeDieu) || dieuCoNhieuKhoanTrongFull.has(scopeDieu)) continue;
    if (idxMucDieuDon.has(scopeDieu)) {
      const idx = idxTheoKhoaDayDu.get(`${scopeDieu}::`) ?? idxMucDieuDon.get(scopeDieu);
      if (String(fc.noi_dung || '').length > String(out[idx]?.noi_dung || '').length) {
        out[idx] = fc;
      }
      continue;
    }
    idxMucDieuDon.set(scopeDieu, out.length);
    out.push(fc);
  }
  return sapXepDieuKhoanNguonA(out);
}

export function docDieuKhoanDayDu(root = ROOT) {
  const dir = join(root, 'data', 'dieu-khoan-day-du');
  const fullBySlug = new Map();
  let soTep = 0;
  let soDongLoi = 0;
  if (!existsSync(dir)) return { fullBySlug, soTep, soDongLoi };

  const files = readdirSync(dir).filter((f) => f.endsWith('.dieu.jsonl')).sort();
  for (const f of files) {
    soTep += 1;
    const slug = f.replace(/\.dieu\.jsonl$/, '');
    const raw = readFileSync(join(dir, f), 'utf8');
    const items = [];
    for (const line of raw.split(/\r?\n/)) {
      const s = line.trim();
      if (!s) continue;
      try {
        const rec = JSON.parse(s);
        if (
          !rec
          || typeof rec !== 'object'
          || Array.isArray(rec)
          || !Number.isInteger(rec.dieu)
          || rec.dieu < 1
          || typeof rec.noi_dung !== 'string'
          || !rec.noi_dung.trim()
        ) {
          soDongLoi += 1;
          continue;
        }
        const entry = {
          dieu: rec.dieu,
          noi_dung: rec.noi_dung,
        };
        if (rec.khoan != null) entry.khoan = rec.khoan;
        if (rec.diem != null) entry.diem = rec.diem;
        if (rec.trang_pdf != null) entry.trang_pdf = rec.trang_pdf;
        if (rec.trang_dau != null) entry.trang_dau = rec.trang_dau;
        if (rec.trang_cuoi != null) entry.trang_cuoi = rec.trang_cuoi;
        if (rec.parent_eid != null) entry.parent_eid = rec.parent_eid;
        if (rec.sha256_pdf != null) entry.sha256_pdf = rec.sha256_pdf;
        items.push(entry);
      } catch {
        soDongLoi += 1;
      }
    }
    if (items.length > 0) fullBySlug.set(slug, items);
  }
  return { fullBySlug, soTep, soDongLoi };
}

/**
 * Lọc các tác động sửa đổi/bãi bỏ đã thực sự phát sinh hiệu lực tại ngày `today`
 * (loại trừ tác động tương lai `tu_ngay > today` hoặc từ văn bản nguồn đang `CHUA_CO_HIEU_LUC` / `TAM_NGUNG_HIEU_LUC`).
 */
function locTacDongHieuLucTaiNgay(lichSu, so, today) {
  if (!Array.isArray(lichSu) || lichSu.length === 0) return [];
  return lichSu.filter((e) => {
    if (!e || typeof e !== 'object') return false;
    const vbNguon = e.van_ban_nguon && so?.theoKhoa instanceof Map
      ? (so.theoKhoa.get(khoa(e.van_ban_nguon))?.[0] || null)
      : null;
    if (vbNguon?.tinh_trang === 'TAM_NGUNG_HIEU_LUC') {
      const tamNgungBoi = vbNguon.quan_he_nguoc?.bi_tam_ngung_boi;
      const dates = Array.isArray(tamNgungBoi) ? tamNgungBoi.map((x) => x?.tu_ngay).filter(Boolean) : [];
      if (dates.length === 0 || !today || dates.some((ngay) => String(ngay) <= today)) {
        return false;
      }
    }
    const tuNgay = e.tu_ngay || vbNguon?.hieu_luc_tu || null;
    if (today) {
      if (tuNgay && String(tuNgay) > today) return false;
      if (!tuNgay && vbNguon?.ngay_ban_hanh && String(vbNguon.ngay_ban_hanh) > today) return false;
      if (!tuNgay && !vbNguon?.hieu_luc_tu && vbNguon?.tinh_trang === 'CHUA_CO_HIEU_LUC') return false;
    } else if (vbNguon?.tinh_trang === 'CHUA_CO_HIEU_LUC') {
      return false;
    }
    return true;
  });
}

export function dungDieuKhoan(so, root = ROOT, today = homNay()) {
  const {
    fullBySlug,
    soTep: soTepDieuKhoanDayDu,
    soDongLoi: soDongLoiDayDu,
  } = docDieuKhoanDayDu(root);
  const suaDoi = napSuaDoiDieu(root);
  const dieuCoLichSu = new Set();

  const nguyen_van_nguon_a = [];
  for (const d of so.vanBan) {
    const yamlClauses = Array.isArray(d.xac_minh?.dieu_khoan) ? d.xac_minh.dieu_khoan : [];
    const duDieuKienNguonA = d.xac_minh?.muc === 'NGUON_A' || yamlClauses.length > 0;
    const fullClauses = duDieuKienNguonA ? (fullBySlug.get(d._slug) || []) : [];
    const merged = gopDieuKhoanNguonA(yamlClauses, fullClauses);
    if (merged.length === 0) continue;
    const enriched = merged.map((c) => {
      const isQt = laDieuKhoanQuyTrinh(c);
      const kd = isQt ? null : khoaDieuDich(d.so_hieu, c.dieu);
      const lichSu = kd ? (suaDoi.theoDich.get(kd) || []) : [];
      if (lichSu.length > 0 && kd) dieuCoLichSu.add(kd);
      const lichSuHieuLuc = locTacDongHieuLucTaiNgay(lichSu, so, today);
      const baseId = idDieuKhoan(d._slug, c.dieu, c.khoan, c.diem);
      return {
        id: isQt ? `${baseId}:qt` : baseId,
        ...c,
        van: tinhVanTay(c.noi_dung || ''),
        trang_thai_dieu: tinhTrangThaiDieu(lichSuHieuLuc, { taiNgay: today }),
        lich_su_tac_dong: lichSu,
      };
    });
    nguyen_van_nguon_a.push({
      so_hieu: d.so_hieu,
      slug: d._slug,
      ten: d.ten,
      tinh_trang: d.tinh_trang,
      hieu_luc_tu: d.hieu_luc_tu || null,
      het_hieu_luc_tu: d.het_hieu_luc_tu || null,
      hieu_luc_da_doi_chieu: d.xac_minh?.hieu_luc_da_doi_chieu === true,
      nguon_a: nguonADauTien(d, so.nguon),
      tang_tin_cay: 'NGUYEN_VAN_NGUON_A',
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      dieu_khoan: enriched,
    });
  }

  const bySlug = new Map(so.vanBan.map((d) => [d._slug, d]));
  const dhDir = join(root, 'data', 'doc-hieu');
  const nhom = new Map();
  let soTepDocHieu = 0;
  let soDongLoi = 0;
  let soDongRacDaLoc = 0;

  if (existsSync(dhDir)) {
    const files = readdirSync(dhDir).filter((f) => f.endsWith('.dieu.jsonl')).sort();
    // Đọc tệp chuẩn trước tệp có hậu tố kỹ thuật (-body, -ocr...) để thứ tự ổn định.
    files.sort((a, b) => {
      const sa = chuanHoaSlugDocHieu(a.replace(/\.dieu\.jsonl$/, ''));
      const sb = chuanHoaSlugDocHieu(b.replace(/\.dieu\.jsonl$/, ''));
      if (sa !== sb) return sa.localeCompare(sb);
      return a.length - b.length || a.localeCompare(b);
    });

    for (const f of files) {
      soTepDocHieu += 1;
      const rawSlug = f.replace(/\.dieu\.jsonl$/, '');
      const { d, slug } = timVanBanTheoSlug(rawSlug, so, bySlug);
      const raw = readFileSync(join(dhDir, f), 'utf8');
      const items = [];
      for (const line of raw.split(/\r?\n/)) {
        const s = line.trim();
        if (!s) continue;
        try {
          const rec = JSON.parse(s);
          if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
            soDongLoi += 1;
            continue;
          }
          if (laDieuRac(rec.dieu)) {
            soDongRacDaLoc += 1;
            continue;
          }
          items.push(chuanBanGhiDieuKhoan(rec));
        } catch {
          soDongLoi += 1;
        }
      }
      if (!nhom.has(slug)) {
        nhom.set(slug, {
          so_hieu: d?.so_hieu || null,
          slug,
          tinh_trang: d?.tinh_trang || null,
          hieu_luc_tu: d?.hieu_luc_tu || null,
          het_hieu_luc_tu: d?.het_hieu_luc_tu || null,
          nguon_a: nguonADauTien(d, so.nguon),
          tang_tin_cay: 'TOM_TAT_NHAP',
          lop_du_lieu: LOP_DU_LIEU.BO_TRO,
          da_soat: false,
          dieu_khoan: items,
        });
      } else {
        const cur = nhom.get(slug);
        cur.dieu_khoan = gopDieuKhoanNhieuTep(cur.dieu_khoan, items);
      }
    }
  }

  const tom_tat_nhap = [...nhom.values()];
  const soDieuKhoanNguonA = nguyen_van_nguon_a.reduce((n, x) => n + x.dieu_khoan.length, 0);
  const soDieuKhoanTomTat = tom_tat_nhap.reduce((n, x) => n + x.dieu_khoan.length, 0);

  return {
    phien_ban: today,
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    lop_du_lieu_khoi: {
      nguyen_van_nguon_a: LOP_DU_LIEU.LUAT,
      tom_tat_nhap: LOP_DU_LIEU.BO_TRO,
    },
    giay_phep: GIAY_PHEP,
    mien_tru: MIEN_TRU,
    canh_bao_tang_nhap: CANH_BAO_TANG_NHAP,
    thong_ke: {
      so_van_ban_nguon_a: nguyen_van_nguon_a.length,
      so_dieu_khoan_nguon_a: soDieuKhoanNguonA,
      so_van_ban_tom_tat_nhap: tom_tat_nhap.length,
      so_dieu_khoan_tom_tat_nhap: soDieuKhoanTomTat,
      so_tep_doc_hieu: soTepDocHieu,
      so_tep_dieu_khoan_day_du: soTepDieuKhoanDayDu,
      so_tep_sua_doi_dieu: suaDoi.tep,
      so_tac_dong_dieu: suaDoi.banGhi.reduce((n, b) => n + (b.tac_dong?.length || 0), 0),
      so_dieu_co_lich_su_sua_doi: dieuCoLichSu.size,
      so_dong_loi: soDongLoi + soDongLoiDayDu,
      so_dong_rac_da_loc: soDongRacDaLoc,
    },
    nguyen_van_nguon_a,
    tom_tat_nhap,
  };
}

export function dungCasIndex(so, root = ROOT, today = homNay()) {
  const bySlug = new Map(so.vanBan.map((d) => [d._slug, d]));
  const dmDir = join(root, 'danh-muc');
  const theo_cas = {};
  const khong_co_cas = [];
  const idxBySlug = new Map();
  let soTep = 0;
  let soTepLoi = 0;
  let tongDong = 0;
  let soDongCoCas = 0;

  if (existsSync(dmDir)) {
    const files = readdirSync(dmDir).filter((f) => f.endsWith('-cas.csv')).sort();
    for (const f of files) {
      const tep = `danh-muc/${f}`;
      const raw = readFileSync(join(dmDir, f), 'utf8');
      if (kiemDanhMucCas(tep, raw).length) {
        soTepLoi += 1;
        continue;
      }
      soTep += 1;
      const docSlug = f.replace(/-cas\.csv$/, '');
      const d = bySlug.get(docSlug) || null;
      const vbMeta = {
        so_hieu: d?.so_hieu || null,
        slug: d ? d._slug : docSlug,
        tinh_trang: d?.tinh_trang || null,
        hieu_luc_tu: d?.hieu_luc_tu || null,
        het_hieu_luc_tu: d?.het_hieu_luc_tu || null,
        hieu_luc_da_doi_chieu: d?.xac_minh?.hieu_luc_da_doi_chieu === true,
        nguon_a: nguonADauTien(d, so.nguon),
        tep,
      };

      const rows = docCsv(raw);
      rows.shift(); // bỏ header đã kiểm qua kiemDanhMucCas
      for (const r of rows) {
        tongDong += 1;
        const o = Object.fromEntries(COT_CAS.map((c, j) => [c, (r[j] ?? '').trim()]));
        const idx = idxBySlug.get(vbMeta.slug) || 0;
        idxBySlug.set(vbMeta.slug, idx + 1);
        const entry = {
          id: idCas(o.cas, vbMeta.slug, idx),
          cas: o.cas || null,
          ten_chat: o.ten_chat,
          ma_hoa_chat: o.ma_hoa_chat || null,
          cong_thuc: o.cong_thuc || null,
          phan_loai: o.phan_loai,
          phu_luc: o.phu_luc,
          muc: o.muc || null,
          so_thu_tu: o.so_thu_tu || null,
          nhom: o.nhom || null,
          nguong_kg: o.nguong_kg || null,
          nguon: o.nguon,
          ...(o.ma_hs && /^\d{4}(\d{2})?(\d{2})?$/.test(o.ma_hs) ? { nut_bieu: nutBieuHs(o.ma_hs) } : {}),
          van: tinhVanTay({
            cas: o.cas || null,
            ten_hoa_chat: o.ten_hoa_chat ?? o.ten_chat ?? null,
            cong_thuc: o.cong_thuc || null,
            ma_hs: o.ma_hs || null,
            phu_luc: o.phu_luc || null,
            muc: o.muc || null,
            nguong_kg: o.nguong_kg || null,
            so_hieu: vbMeta.so_hieu,
          }),
          ...vbMeta,
        };
        if (o.cas) {
          soDongCoCas += 1;
          (theo_cas[o.cas] ||= []).push(entry);
        } else {
          khong_co_cas.push(entry);
        }
      }
    }
  }

  return {
    phien_ban: today,
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    giay_phep: GIAY_PHEP,
    mien_tru: MIEN_TRU,
    thong_ke: {
      so_tep: soTep,
      so_tep_loi: soTepLoi,
      tong_dong: tongDong,
      so_dong_co_cas: soDongCoCas,
      so_ma_cas_duy_nhat: Object.keys(theo_cas).length,
      so_dong_khong_co_cas: khong_co_cas.length,
    },
    theo_cas,
    khong_co_cas,
  };
}

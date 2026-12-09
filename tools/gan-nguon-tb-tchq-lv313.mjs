#!/usr/bin/env node
// Gắn nguồn bậc A (customs.gov.vn) và xác thực hiệu lực cho các tệp TB-TCHQ / TB-CHQ
// trong registry/van-ban/*-tb-*.yaml từ dữ liệu CSV Cổng Hải quan (all-LV313.csv + all-1990-2026.csv).
//
// Mặc định chạy thử (--dry-run); chỉ ghi đĩa khi truyền --write.
//   node tools/gan-nguon-tb-tchq-lv313.mjs [--dry-run] [--write] [--json] [--root <dir>] [--ngay YYYY-MM-DD]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { ROOT } from './lib/registry.mjs';

export const NGAY_MAC_DINH = '2026-12-09';
export const TAC_GIA_MAC_DINH = 'gan-nguon-lv313@ozvietnam';

const CSV_MAC_DINH = [
  'data/customs/processed/all-LV313.csv',
  'data/customs/processed/all-1990-2026.csv',
];

const RE_NON_CLASSIFICATION_305 = /phát hành ấn chỉ|tài khoản thu nsnn|tiếp công dân|đấu giá|tuyển công chức|phòng thi|tem điện tử|tỷ giá|đại lý làm thủ tục hải quan|chấm dứt hoạt động đại lý/i;

/**
 * Phân tích chuẩn RFC-4180 CSV có hỗ trợ dấu ngoặc kép ("" escape), dấu phẩy và xuống dòng trong ngoặc kép.
 * @param {string} text
 * @returns {Array<Record<string, string>>}
 */
export function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  if (!clean.trim()) return [];
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const c = clean[i];
    if (inQuotes) {
      if (c === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r') {
      if (clean[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const out = [];
  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    if (r.length === 1 && r[0] === '') continue;
    const obj = {};
    for (let k = 0; k < headers.length; k += 1) {
      obj[headers[k]] = r[k] ?? '';
    }
    out.push(obj);
  }
  return out;
}

/**
 * Chuẩn hoá URL từ CSV: sửa lỗi lặp tiền tố scheme+host (vd https://files.customs.gov.vnhttps://files.customs.gov.vn/...),
 * mã hoá khoảng trắng hợp lệ và loại bỏ URL rỗng / null / sai định dạng.
 * @param {string} raw
 * @param {{ requireHostSuffix?: string, requirePathPrefix?: boolean }} [opts]
 * @returns {string | null}
 */
export function chuanHoaUrl(raw, opts = {}) {
  let s = String(raw || '').trim();
  if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') return null;

  // Cắt tiền tố scheme+host bị lặp dính liền trước một https?:// khác
  while (/^https?:\/\/[^/\s]+(?=https?:\/\/)/i.test(s)) {
    s = s.replace(/^https?:\/\/[^/\s]+(?=https?:\/\/)/i, '');
  }
  if (!/^https?:\/\//i.test(s)) return null;

  // Nếu vẫn còn https?:// ở giữa đường dẫn → URL hỏng
  const afterProto = s.replace(/^https?:\/\//i, '');
  if (/https?:\/\//i.test(afterProto)) return null;

  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!host) return null;

  if (opts.requireHostSuffix && !(host === opts.requireHostSuffix || host.endsWith(`.${opts.requireHostSuffix}`))) {
    return null;
  }
  if (opts.requirePathPrefix && (!parsed.pathname || parsed.pathname === '/')) {
    return null;
  }
  return parsed.href;
}

/**
 * Chuẩn hoá base_so_hieu về chữ hoa không khoảng trắng, bỏ dấu câu cuối, bỏ năm đuôi /YYYY, bỏ số 0 đầu phần số.
 * Trả null nếu không phải dạng .../TB-TCHQ hoặc .../TB-CHQ.
 * @param {string} soHieu
 * @returns {string | null}
 */
export function chuanBaseSoHieu(soHieu) {
  let s = String(soHieu || '')
    .normalize('NFC')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[.,;:]+$/, '')
    .replace(/\/\d{4}$/, '');
  const m = s.match(/^0*(\d+)\/(TB-(?:TCHQ|CHQ))$/);
  if (!m) return null;
  return `${m[1]}/${m[2]}`;
}

/**
 * Chuyển DD/MM/YYYY (hoặc YYYY-MM-DD) sang YYYY-MM-DD. Trả null nếu rỗng/null/không hợp lệ.
 * @param {string} raw
 * @returns {string | null}
 */
export function chuanNgayIso(raw) {
  const s = String(raw || '').trim();
  if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  const yyyy = m[3];
  const iso = `${yyyy}-${mm}-${dd}`;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

/**
 * Tách (base_so_hieu, nam) từ bản ghi registry YAML (`<so>/TB-TCHQ/<nam>` hoặc lấy năm từ `ngay_ban_hanh`).
 * @param {string} soHieu
 * @param {string} [ngayBanHanh]
 * @returns {{ baseSoHieu: string, nam: string, key: string } | null}
 */
export function tachKhoaRegistry(soHieu, ngayBanHanh) {
  const raw = String(soHieu || '').normalize('NFC').trim().toUpperCase().replace(/\s+/g, '');
  const yearMatch = raw.match(/\/(\d{4})$/);
  const baseSoHieu = chuanBaseSoHieu(raw);
  if (!baseSoHieu) return null;
  const nam = yearMatch ? yearMatch[1] : String(ngayBanHanh || '').slice(0, 4);
  if (!/^\d{4}$/.test(nam)) return null;
  return { baseSoHieu, nam, key: `${baseSoHieu}|${nam}` };
}

function trichMaHs(text) {
  const matches = String(text || '').match(/\b\d{4}\.\d{2}\.\d{2}\b/g);
  return matches ? [...new Set(matches)].sort().join(',') : '';
}

function chuanTomTat(text) {
  return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function laDongPhanLoaiHopLe(row) {
  const base = chuanBaseSoHieu(row.so_hieu);
  if (!base) return false;
  const detailUrl = chuanHoaUrl(row.url_chi_tiet, { requireHostSuffix: 'customs.gov.vn' });
  if (!detailUrl) return false;

  const lv = String(row.linh_vuc || '').trim();
  if (lv === '313') return true;

  // Dữ liệu trước 2022 trên all-1990-2026.csv thường xếp TB-TCHQ vào linh_vuc=305;
  // chỉ nhận khi là loại 19 (hoặc TB-TCHQ/TB-CHQ) và không phải thông báo hành chính/ấn chỉ/thuế NSNN.
  const lvb = String(row.loai_van_ban || '').trim();
  const tomTat = String(row.noi_dung_tom_tat || '');
  if (RE_NON_CLASSIFICATION_305.test(tomTat)) return false;
  return lvb === '19' || lvb === '' || lv === '305';
}

function nhatQuanGiuaHaiDong(a, b) {
  if (a.url_chi_tiet === b.url_chi_tiet) return true;
  if (a.ngay_ban_hanh_iso !== b.ngay_ban_hanh_iso) return false;
  const hsA = trichMaHs(a.noi_dung_tom_tat);
  const hsB = trichMaHs(b.noi_dung_tom_tat);
  if (hsA && hsB && hsA === hsB && chuanTomTat(a.noi_dung_tom_tat) === chuanTomTat(b.noi_dung_tom_tat)) {
    return true;
  }
  return false;
}

/**
 * Xây chỉ mục (base_so_hieu_uppercase, nam) từ các tệp CSV LV313 & all-1990-2026.
 * Nếu cùng (base_so_hieu, nam) có nhiều dòng khác id mà nội dung/URL mâu thuẫn → đánh dấu xung đột để bỏ qua an toàn.
 * @param {Array<{ sourceFile: string, rows: Array<Record<string, string>> }>} csvSets
 */
export function xayChiMucLv313(csvSets) {
  const nhom = new Map();
  let tongDongDoc = 0;
  let dongHopLe = 0;

  for (const { sourceFile, rows } of csvSets) {
    for (const r of rows) {
      tongDongDoc += 1;
      if (!laDongPhanLoaiHopLe(r)) continue;

      const baseSoHieu = chuanBaseSoHieu(r.so_hieu);
      const ngayIso = chuanNgayIso(r.ngay_ban_hanh);
      const nam = ngayIso ? ngayIso.slice(0, 4) : String(r.nam || '').trim();
      if (!baseSoHieu || !/^\d{4}$/.test(nam) || !ngayIso) continue;

      const detailUrl = chuanHoaUrl(r.url_chi_tiet, { requireHostSuffix: 'customs.gov.vn' });
      const pdfUrl = chuanHoaUrl(r.pdf_url_primary, { requireHostSuffix: 'files.customs.gov.vn', requirePathPrefix: true });
      const hieuLucIso = chuanNgayIso(r.ngay_hieu_luc);
      const id = String(r.ma_noi_bo || '').trim();

      const rec = {
        sourceFile,
        stt: String(r.stt || '').trim(),
        so_hieu_csv: String(r.so_hieu || '').trim(),
        baseSoHieu,
        nam,
        key: `${baseSoHieu}|${nam}`,
        ma_noi_bo: id,
        ngay_ban_hanh_iso: ngayIso,
        ngay_ban_hanh_vn: String(r.ngay_ban_hanh || '').trim(),
        ngay_hieu_luc_iso: hieuLucIso,
        url_chi_tiet: detailUrl,
        pdf_url_primary: pdfUrl,
        noi_dung_tom_tat: String(r.noi_dung_tom_tat || '').trim(),
        linh_vuc: String(r.linh_vuc || '').trim(),
      };

      dongHopLe += 1;
      if (!nhom.has(rec.key)) nhom.set(rec.key, []);
      nhom.get(rec.key).push(rec);
    }
  }

  const index = new Map();
  const xungDot = [];

  for (const [key, list] of nhom) {
    // Gộp các bản ghi trùng id hoặc trùng url_chi_tiet (ưu tiên bản có pdfUrl hợp lệ)
    const dedup = [];
    for (const item of list) {
      const existing = dedup.find((x) => x.url_chi_tiet === item.url_chi_tiet || (x.ma_noi_bo && x.ma_noi_bo === item.ma_noi_bo));
      if (!existing) {
        dedup.push({ ...item });
      } else {
        if (!existing.pdf_url_primary && item.pdf_url_primary) existing.pdf_url_primary = item.pdf_url_primary;
        if (!existing.ngay_hieu_luc_iso && item.ngay_hieu_luc_iso) existing.ngay_hieu_luc_iso = item.ngay_hieu_luc_iso;
      }
    }

    if (dedup.length === 1) {
      index.set(key, dedup[0]);
      continue;
    }

    const first = dedup[0];
    const allConsistent = dedup.slice(1).every((x) => nhatQuanGiuaHaiDong(first, x));
    if (allConsistent) {
      if (!first.pdf_url_primary) {
        const withPdf = dedup.find((x) => x.pdf_url_primary);
        if (withPdf) first.pdf_url_primary = withPdf.pdf_url_primary;
      }
      index.set(key, first);
    } else {
      xungDot.push({
        key,
        so_luong: dedup.length,
        ung_vien: dedup.map((x) => ({
          ma_noi_bo: x.ma_noi_bo,
          so_hieu: x.so_hieu_csv,
          ngay_ban_hanh: x.ngay_ban_hanh_iso,
          url_chi_tiet: x.url_chi_tiet,
        })),
      });
    }
  }

  return {
    index,
    xungDot,
    thongKe: {
      tong_dong_doc: tongDongDoc,
      dong_hop_le: dongHopLe,
      khoa_don_tri: index.size,
      khoa_xung_dot: xungDot.length,
    },
  };
}

function docHeaderComments(rawYaml) {
  const lines = String(rawYaml || '').split(/\r?\n/);
  const comments = [];
  for (const line of lines) {
    if (/^\s*#/.test(line)) comments.push(line);
    else if (line.trim() === '' && comments.length > 0) comments.push(line);
    else break;
  }
  return comments.length ? `${comments.join('\n')}\n` : '# Sổ đăng ký văn bản — sửa qua PR. Lược đồ: docs/luoc-do-so-dang-ky.md\n';
}

function laStubNgay(ngay) {
  return !ngay || /^\d{4}-01-01$/.test(String(ngay).trim());
}

/**
 * Chạy đối chiếu và (tuỳ chọn) cập nhật các tệp `registry/van-ban/*-tb-*.yaml`.
 * @param {{ root?: string, write?: boolean, ngay?: string, boi?: string, csvFiles?: string[] }} [opts]
 */
export function ganNguonTbTchqLv313(opts = {}) {
  const root = opts.root ? resolve(opts.root) : ROOT;
  const write = Boolean(opts.write);
  const ngay = opts.ngay || NGAY_MAC_DINH;
  const boi = opts.boi || TAC_GIA_MAC_DINH;
  const csvFiles = opts.csvFiles || CSV_MAC_DINH;

  const csvSets = [];
  for (const rel of csvFiles) {
    const abs = join(root, rel);
    if (!existsSync(abs)) continue;
    const rows = parseCsv(readFileSync(abs, 'utf8'));
    csvSets.push({ sourceFile: rel, rows });
  }

  const { index, xungDot, thongKe } = xayChiMucLv313(csvSets);
  const xungDotSet = new Set(xungDot.map((x) => x.key));

  const vbDir = join(root, 'registry', 'van-ban');
  const yamlFiles = existsSync(vbDir)
    ? readdirSync(vbDir).filter((f) => /-tb-.*\.yaml$/.test(f)).sort()
    : [];

  const daCapNhat = [];
  const boQuaXungDot = [];
  const khongKhop = [];
  let daCoNguonA = 0;

  for (const f of yamlFiles) {
    const abs = join(vbDir, f);
    const raw = readFileSync(abs, 'utf8');
    const doc = yaml.load(raw, { schema: yaml.CORE_SCHEMA });
    if (!doc || typeof doc !== 'object') continue;
    if (doc.loai !== 'THONG_BAO') continue;

    const khoaTb = tachKhoaRegistry(doc.so_hieu, doc.ngay_ban_hanh);
    if (!khoaTb) continue;

    const nguonCu = Array.isArray(doc.nguon) ? doc.nguon : [];
    const coCustoms = nguonCu.some((n) => /customs\.gov\.vn/i.test(String(n?.url || '')));
    const daDoiChieu = doc.xac_minh?.hieu_luc_da_doi_chieu === true;

    if (coCustoms && daDoiChieu) {
      daCoNguonA += 1;
      continue;
    }

    if (xungDotSet.has(khoaTb.key)) {
      boQuaXungDot.push({ file: `registry/van-ban/${f}`, so_hieu: doc.so_hieu, key: khoaTb.key });
      continue;
    }

    const hit = index.get(khoaTb.key);
    if (!hit) {
      khongKhop.push({ file: `registry/van-ban/${f}`, so_hieu: doc.so_hieu, key: khoaTb.key });
      continue;
    }

    // 1. Cập nhật ngay_ban_hanh và hieu_luc_tu
    const ngayMoi = hit.ngay_ban_hanh_iso;
    const ngayCu = doc.ngay_ban_hanh ? String(doc.ngay_ban_hanh).trim() : null;
    if (!ngayCu || laStubNgay(ngayCu) || ngayCu !== ngayMoi) {
      doc.ngay_ban_hanh = ngayMoi;
    }

    const hieuLucCu = doc.hieu_luc_tu ? String(doc.hieu_luc_tu).trim() : null;
    if (hit.ngay_hieu_luc_iso && hit.ngay_hieu_luc_iso >= ngayMoi) {
      doc.hieu_luc_tu = hit.ngay_hieu_luc_iso;
    } else if (!hieuLucCu || laStubNgay(hieuLucCu) || hieuLucCu < ngayMoi) {
      doc.hieu_luc_tu = ngayMoi;
    }

    // 2. Đưa url_chi_tiet và pdf_url_primary lên đầu mảng nguon, giữ nguồn tracuuhs cũ bên dưới, khử trùng lặp
    const nguonMoi = [];
    const seenUrls = new Set();
    const pushUrl = (url, truyCap) => {
      if (!url) return;
      const norm = chuanHoaUrl(url) || String(url).trim();
      if (!norm || seenUrls.has(norm)) return;
      seenUrls.add(norm);
      nguonMoi.push({ url: norm, truy_cap: truyCap });
    };

    pushUrl(hit.url_chi_tiet, ngay);
    if (hit.pdf_url_primary) pushUrl(hit.pdf_url_primary, ngay);
    for (const item of nguonCu) {
      if (!item?.url) continue;
      pushUrl(item.url, item.truy_cap || ngay);
    }
    doc.nguon = nguonMoi;

    // 3. Cập nhật xac_minh
    const xm = doc.xac_minh && typeof doc.xac_minh === 'object' ? { ...doc.xac_minh } : {};
    xm.muc = 'NGUON_A';
    xm.hieu_luc_da_doi_chieu = true;
    xm.ngay = ngay;
    xm.boi = boi;
    xm.pham_vi = `Đối chiếu bậc A trên Cổng Hải quan (customs.gov.vn, id=${hit.ma_noi_bo || 'khong_ro'}): số hiệu ${hit.so_hieu_csv}, ban hành ${hit.ngay_ban_hanh_iso}${hit.pdf_url_primary ? ', kèm PDF files.customs.gov.vn' : ''}.`;
    if (xm.chan && xm.chan.ma !== 'THIEU_PDF_A') delete xm.chan;
    doc.xac_minh = xm;

    const outYaml = `${docHeaderComments(raw)}${yaml.dump(doc, { lineWidth: -1, noRefs: true, quotingType: "'" })}`;
    if (write) {
      writeFileSync(abs, outYaml, 'utf8');
    }

    daCapNhat.push({
      file: `registry/van-ban/${f}`,
      so_hieu: doc.so_hieu,
      key: khoaTb.key,
      ma_noi_bo: hit.ma_noi_bo,
      ngay_ban_hanh_cu: ngayCu,
      ngay_ban_hanh_moi: doc.ngay_ban_hanh,
      hieu_luc_tu_moi: doc.hieu_luc_tu,
      url_chi_tiet: hit.url_chi_tiet,
      pdf_url_primary: hit.pdf_url_primary,
    });
  }

  return {
    che_do: write ? 'write' : 'dry-run',
    chi_muc: thongKe,
    tong_tep_tb_quet: yamlFiles.length,
    da_co_nguon_a: daCoNguonA,
    da_cap_nhat: daCapNhat.length,
    bo_qua_xung_dot: boQuaXungDot.length,
    khong_khop: khongKhop.length,
    chi_tiet_cap_nhat: daCapNhat,
    chi_tiet_xung_dot: boQuaXungDot,
  };
}

function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const json = args.includes('--json');
  const opt = (k, def) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const root = opt('root', ROOT);
  const ngay = opt('ngay', NGAY_MAC_DINH);

  const kq = ganNguonTbTchqLv313({ root, write, ngay });
  if (json) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    console.log(`Gắn nguồn LV313 (${kq.che_do}): quét ${kq.tong_tep_tb_quet} tệp TB`);
    console.log(`  Chỉ mục CSV: ${kq.chi_muc.khoa_don_tri} khoá đơn trị · ${kq.chi_muc.khoa_xung_dot} khoá xung đột`);
    console.log(`  Đã có nguồn A + đối chiếu: ${kq.da_co_nguon_a}`);
    console.log(`  ${write ? 'Đã cập nhật' : 'Sẽ cập nhật'}: ${kq.da_cap_nhat}`);
    console.log(`  Bỏ qua do xung đột: ${kq.bo_qua_xung_dot} · Không khớp trong CSV: ${kq.khong_khop}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

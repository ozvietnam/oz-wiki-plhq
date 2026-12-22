#!/usr/bin/env node
// Vòng lặp tự động an toàn: tìm ứng viên còn thiếu toàn văn nguồn bậc A (Nhóm 1)
// hoặc đã có toàn văn NGUON_A nhưng chưa trích điều khoản đầy đủ (Nhóm 2),
// thực thi theo từng văn bản với snapshot + rollback nguyên tử, đối chiếu qua
// `kiem-tra-dieu-khoan.mjs` trước khi giữ kết quả.
//
//   node tools/tu-tai-toan-van.mjs [--limit 5] [--slug <slug>] [--max-file-mb 25]
//                                  [--dry-run] [--json] [--markdown <file|->] [--root <dir>] [--help]
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { kiemTra } from './kiem-tra.mjs';
import { kiemTraDieuKhoan } from './kiem-tra-dieu-khoan.mjs';
import { kiemTraPdfCoLopChu } from './lib/kiem-tra-raw.mjs';
import { quetHieuLucThiHanh } from './lib/quet-hieu-luc-thi-hanh.mjs';
import { docKetQuaDaXong, ghiDongKetQua, xuatDanhSachVaoJsonl } from './lib/ket-qua-jsonl.mjs';
import { bacNguon, boDau, homNay, khoa, napSo, ROOT } from './lib/registry.mjs';
import { laTbTchq, layDanhSachToanVan, uuTienNguonDoc } from './trich-dieu-khoan.mjs';
import { chayTrichDieuKhoanDayDu } from './trich-dieu-khoan-day-du.mjs';

export const MAC_DINH_LIMIT = 5;
export const MAC_DINH_MAX_FILE_MB = 25;
export const CHAN_BO_QUA_TU_TAI = new Set(['THIEU_PDF_A', 'CHO_CONG_BO_A', 'SO_HIEU_LECH']);
const DOC_EXTS_HOP_LE = new Set(['.pdf', '.txt', '.docx']);
const STOPWORDS_TIEU_DE = new Set([
  'cua', 've', 'so', 'quy', 'dinh', 'mot', 'dieu', 'luat', 'bo', 'nghi', 'thong', 'tu',
  'quyet', 'van', 'ban', 'chinh', 'phu', 'bo', 'truong', 'thu', 'tuong', 'ngay', 'thang', 'nam',
  'hanh', 'sua', 'doi', 'sung', 'bai', 'chi', 'tiet', 'bien', 'phap', 'thi', 'va', 'cac', 'trong',
  'linh', 'vuc', 'nuoc', 'cong', 'hoa',
]);

/** Bỏ qua các thông báo phân loại hàng hóa / TB-TCHQ / TB-CHQ (đã có pipeline riêng). */
export function laTbTchqHoacThongBaoHq(doc) {
  if (!doc) return false;
  if (laTbTchq(doc)) return true;
  return doc.loai === 'THONG_BAO' && /TB-(?:TCHQ|CHQ)/i.test(String(doc.so_hieu || ''));
}

// Cả vbpl.vn và phapluat.gov.vn dùng chung tường lửa WAF (403 Ws-Action: bot) chặn fetch tự động.
function laUrlChanTuTai(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    return host === 'vbpl.vn'
      || host.endsWith('.vbpl.vn')
      || host === 'phapluat.gov.vn'
      || host.endsWith('.phapluat.gov.vn');
  } catch {
    return false;
  }
}

function xepHangUrlBacA(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return [9, 9];
  }
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const fileName = u.searchParams.get('file_name') || '';
  const isPdf = /\.pdf(?:$|[?#])/i.test(u.pathname) || /\.pdf$/i.test(fileName) ? 0 : 1;
  let hostRank = 2;
  if (
    host === 'datafiles.chinhphu.vn'
    || host === 'congbaocdn.chinhphu.vn'
    || host.endsWith('.cdnchinhphu.vn')
  ) {
    hostRank = 0;
  } else if (
    host === 'congbao.chinhphu.vn'
    || host === 'vanban.chinhphu.vn'
    || host === 'chinhphu.vn'
    || host.endsWith('.chinhphu.vn')
  ) {
    hostRank = 1;
  }
  return [isPdf, hostRank];
}

/** Chọn danh sách URL bậc A hợp lệ (loại `vbpl.vn` / `phapluat.gov.vn`, ưu tiên `.pdf` và tên miền Chính phủ/Công báo). */
export function chonUrlBacA(doc, nguonConfig = {}) {
  const rawList = Array.isArray(doc?.nguon) ? doc.nguon : [];
  const valid = [];
  rawList.forEach((entry, idx) => {
    const url = typeof entry === 'string'
      ? entry.trim()
      : entry && typeof entry === 'object' && typeof entry.url === 'string'
        ? entry.url.trim()
        : '';
    if (!url) return;
    let u;
    try {
      u = new URL(url);
    } catch {
      return;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
    if (laUrlChanTuTai(url)) return;
    if (bacNguon(url, nguonConfig) !== 'A') return;
    const [isPdf, hostRank] = xepHangUrlBacA(url);
    valid.push({ url, isPdf, hostRank, idx });
  });

  valid.sort((a, b) => a.isPdf - b.isPdf || a.hostRank - b.hostRank || a.idx - b.idx);
  if (valid.length === 0) return null;
  return {
    bestUrl: valid[0].url,
    urls: valid.map((v) => v.url),
    uuTienPdf: valid[0].isPdf === 0,
  };
}

function tachBienTheKhoaSoHieu(doc) {
  const ds = [doc?.so_hieu, ...(Array.isArray(doc?.so_hieu_khac) ? doc.so_hieu_khac : [])]
    .filter(Boolean)
    .map((s) => String(s).trim());
  const out = new Set();
  for (const s of ds) {
    out.add(khoa(s));
    const boNam = s.replace(/^(\d+\/)\d{4}\//, '$1');
    if (boNam !== s) out.add(khoa(boNam));
    if (doc?.loai === 'VAN_BAN_HOP_NHAT') {
      const shortVbhn = s.replace(/\/\d{4}(\/VBHN-)/i, '$1');
      if (shortVbhn !== s) out.add(khoa(shortVbhn));
    }
  }
  return out;
}

/**
 * Đối chiếu nhanh phần đầu văn bản PDF/toàn văn mới tải với `so_hieu` và `ten` trong sổ,
 * tránh gắn nhầm PDF văn bản khác liệt kê trong `nguon[]` (vd VBHN thay vì QĐ gốc).
 */
export function kiemTraKhopNoiDungPdf(doc, text) {
  const raw = String(text || '').normalize('NFC').trim();
  if (raw.length < 200) return { khop: true, lyDo: 'CHU_QUA_NGAN' };
  const headText = raw.slice(0, 4000);
  const dsKhoa = tachBienTheKhoaSoHieu(doc);
  if (dsKhoa.size === 0) return { khop: true, lyDo: 'KHONG_CO_SO_HIEU' };

  // 1. Nếu phần đầu trang 1 ghi tường minh `Số: <số hiệu khác>` không thuộc văn bản mục tiêu -> lệch văn bản.
  const firstHeader = raw.slice(0, 1200).match(/(?:^|\n)\s*S[ốo]\s*:\s*([0-9]+\/(?:\d{4}\/)?[A-ZĐÂÊÔƠƯĂ0-9-]+)/im);
  if (firstHeader) {
    const headerKhoa = khoa(firstHeader[1]);
    if (headerKhoa && !dsKhoa.has(headerKhoa)) {
      return { khop: false, lyDo: `SO_HIEU_TRANG_DAU_LECH:${firstHeader[1]}` };
    }
    if (headerKhoa && dsKhoa.has(headerKhoa)) {
      return { khop: true, lyDo: 'KHOP_SO_HIEU_TRANG_DAU' };
    }
  }

  // 2. Fallback: khớp chuỗi số hiệu trong 4000 ký tự đầu hoặc tỷ lệ từ khóa tên văn bản >= 0.45.
  const headKhoa = khoa(headText);
  if ([...dsKhoa].some((k) => k && headKhoa.includes(k))) {
    return { khop: true, lyDo: 'KHOP_SO_HIEU_PHAN_DAU' };
  }

  const tenTokens = boDau(doc?.ten || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS_TIEU_DE.has(w));
  const headTokens = new Set(
    boDau(headText)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/),
  );
  const trung = tenTokens.filter((w) => headTokens.has(w)).length;
  const tiLe = tenTokens.length ? trung / tenTokens.length : 0;
  if (tiLe >= 0.45) {
    return { khop: true, lyDo: 'KHOP_TEN_VAN_BAN' };
  }
  return { khop: false, lyDo: 'LECH_SO_HIEU_VA_TEN' };
}

function trichDauPdfText(absPath, { coPdftotext = null, docPdf = null } = {}) {
  if (typeof docPdf === 'function') {
    return String(docPdf(absPath) ?? '');
  }
  if (coPdftotext === false) return '';
  try {
    return execFileSync('pdftotext', ['-f', '1', '-l', '2', '-layout', absPath, '-'], {
      encoding: 'utf8',
      timeout: 8000,
      maxBuffer: 4 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
}

function docDieuKhoanJsonlTuDia(jsonlPath) {
  if (!existsSync(jsonlPath)) return [];
  const raw = readFileSync(jsonlPath, 'utf8');
  const out = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push(JSON.parse(trimmed));
    } catch {
      // Bỏ qua dòng hỏng (cổng kiem-tra-dieu-khoan đã chặn trước đó).
    }
  }
  return out;
}

function docRawTextDuPhong(doc, root, { needPdfFallback = false, coPdftotext = null, docPdf = null } = {}) {
  const tvList = layDanhSachToanVan(doc, root).filter((f) => f.exists && !f.isWiki);
  const txtFile = tvList.find((f) => f.isOcrTxt || f.ext === '.txt');
  if (txtFile) {
    try {
      return readFileSync(txtFile.abs, 'utf8');
    } catch {
      return '';
    }
  }
  if (!needPdfFallback) return '';
  const pdfFile = tvList.find((f) => f.ext === '.pdf');
  if (!pdfFile) return '';
  if (typeof docPdf === 'function') {
    try {
      return String(docPdf(pdfFile.abs) ?? '');
    } catch {
      return '';
    }
  }
  if (coPdftotext === false) return '';
  try {
    return execFileSync('pdftotext', ['-layout', pdfFile.abs, '-'], {
      encoding: 'utf8',
      timeout: 15000,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
}

function docLaPdfScanSan(fileInfo, { kiemTraPdf = true, coPdftotext = null, docPdf = null } = {}) {
  const metaPath = `${fileInfo.abs}.nguon.json`;
  if (existsSync(metaPath)) {
    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
      if (meta?.loai_tep_raw === 'PDF_BAN_SCAN_CAN_OCR' || meta?.co_lop_chu === false) {
        return { scan: true, lyDo: 'PDF_BAN_SCAN_CAN_OCR' };
      }
    } catch {
      // Bỏ qua nếu .nguon.json lỗi định dạng.
    }
  }
  if (!kiemTraPdf) return { scan: false };
  if (typeof docPdf === 'function') {
    try {
      const text = String(docPdf(fileInfo.abs) ?? '').trim();
      return text.length < 200 ? { scan: true, lyDo: 'PDF_BAN_SCAN_CAN_OCR' } : { scan: false };
    } catch {
      return { scan: true, lyDo: 'LOI_DOC_PDF' };
    }
  }
  if (coPdftotext === false) return { scan: false };
  const pdfCheck = kiemTraPdfCoLopChu(readFileSync(fileInfo.abs));
  if (pdfCheck.trang_thai === 'PDF_BAN_SCAN_CAN_OCR' || pdfCheck.trang_thai === 'LOI_DOC_PDF') {
    return { scan: true, lyDo: pdfCheck.trang_thai };
  }
  return { scan: false };
}

function uuTienTinhTrang(tinhTrang) {
  if (tinhTrang === 'CON_HIEU_LUC') return 0;
  if (tinhTrang === 'HET_HIEU_LUC_MOT_PHAN') return 1;
  return 2;
}

/**
 * Tìm ứng viên cho vòng lặp tự tải toàn văn & trích điều khoản:
 * - Nhóm 1 (`can_tai_toan_van`): có URL bậc A hợp lệ (loại `vbpl.vn`, `phapluat.gov.vn`) và chưa có `toan_van` dùng được trên đĩa.
 * - Nhóm 2 (`can_trich_dieu_khoan`): `NGUON_A`, có `.pdf`/`.txt`/`.ocr.txt`/`.docx` đọc được (không phải PDF scan cần OCR),
 *   và chưa có `data/dieu-khoan-day-du/<slug>.dieu.jsonl`.
 */
export function timUngVienTuTai({
  root = ROOT,
  limit = MAC_DINH_LIMIT,
  slug = null,
  so = null,
  kiemTraPdf = true,
  coPdftotext = null,
  docPdf = null,
  choPhepTaiHetHieuLuc = false,
  doneIds = null,
} = {}) {
  const registry = so || napSo(root);
  const slugFilter = slug ? String(slug).trim() : null;

  const canTai = [];
  const canTrich = [];
  const tamHoanHetHieuLuc = [];

  for (const d of registry.vanBan || []) {
    if (slugFilter && d._slug !== slugFilter) continue;
    if (laTbTchqHoacThongBaoHq(d)) continue;
    if (doneIds instanceof Set && doneIds.has(`vb:${d._slug}`)) continue;

    const allTv = layDanhSachToanVan(d, root).filter((f) => !f.isWiki);
    const hasExistingTv = Boolean(d.toan_van && d.toan_van !== 'chua_co' && allTv.some((f) => f.exists));

    if (!hasExistingTv) {
      if (CHAN_BO_QUA_TU_TAI.has(d.xac_minh?.chan?.ma)) continue;
      const urlInfo = chonUrlBacA(d, registry.nguon);
      if (urlInfo) {
        if (d.tinh_trang === 'HET_HIEU_LUC' && !choPhepTaiHetHieuLuc && !slugFilter) {
          tamHoanHetHieuLuc.push({
            nhom: 'can_tai_toan_van',
            slug: d._slug,
            so_hieu: d.so_hieu || null,
            loai: d.loai || null,
            tinh_trang: d.tinh_trang || null,
            file: d._file,
            muc_xac_minh: d.xac_minh?.muc || null,
            url: urlInfo.bestUrl,
            ly_do: 'TAM_HOAN_PDF_HET_HIEU_LUC_CHO_C1',
          });
          continue;
        }
        canTai.push({
          nhom: 'can_tai_toan_van',
          slug: d._slug,
          so_hieu: d.so_hieu || null,
          loai: d.loai || null,
          tinh_trang: d.tinh_trang || null,
          file: d._file,
          muc_xac_minh: d.xac_minh?.muc || null,
          url: urlInfo.bestUrl,
          urls_bac_a: urlInfo.urls,
          uu_tien_pdf: urlInfo.uuTienPdf,
          _doc: d,
        });
      }
      continue;
    }

    if (d.xac_minh?.muc !== 'NGUON_A') continue;
    const jsonlPath = join(root, 'data', 'dieu-khoan-day-du', `${d._slug}.dieu.jsonl`);
    if (existsSync(jsonlPath)) continue;

    const readable = allTv
      .filter((f) => f.exists && (f.isOcrTxt || DOC_EXTS_HOP_LE.has(f.ext)))
      .sort((a, b) => uuTienNguonDoc(a) - uuTienNguonDoc(b));
    if (readable.length === 0) continue;

    const nonPdf = readable.find((f) => f.ext !== '.pdf');
    if (!nonPdf) {
      const scanRes = docLaPdfScanSan(readable[0], { kiemTraPdf, coPdftotext, docPdf });
      if (scanRes.scan) continue;
    }

    const chosenSource = nonPdf || readable[0];
    canTrich.push({
      nhom: 'can_trich_dieu_khoan',
      slug: d._slug,
      so_hieu: d.so_hieu || null,
      loai: d.loai || null,
      tinh_trang: d.tinh_trang || null,
      file: d._file,
      muc_xac_minh: d.xac_minh?.muc || null,
      toan_van: chosenSource.rel,
      _doc: d,
    });
  }

  canTai.sort(
    (a, b) => (a.uu_tien_pdf === b.uu_tien_pdf ? 0 : a.uu_tien_pdf ? -1 : 1)
      || uuTienTinhTrang(a.tinh_trang) - uuTienTinhTrang(b.tinh_trang)
      || a.slug.localeCompare(b.slug),
  );
  const uuTienLoaiTrich = (loai) => (loai === 'CONG_VAN' || loai === 'DIEU_UOC' ? 1 : 0);
  canTrich.sort(
    (a, b) => uuTienLoaiTrich(a.loai) - uuTienLoaiTrich(b.loai)
      || uuTienTinhTrang(a.tinh_trang) - uuTienTinhTrang(b.tinh_trang)
      || a.slug.localeCompare(b.slug),
  );

  // Khử trùng theo slug: nếu `--slug` hoặc đã có sẵn toàn văn thì ưu tiên Nhóm 2; ngược lại Nhóm 1 rồi Nhóm 2.
  const ordered = slugFilter ? [...canTrich, ...canTai] : [...canTai, ...canTrich];
  const seen = new Set();
  const deduped = [];
  for (const item of ordered) {
    if (seen.has(item.slug)) continue;
    seen.add(item.slug);
    deduped.push(item);
  }

  const maxCount = limit === 0
    ? deduped.length
    : (Number.isInteger(limit) && limit > 0 ? limit : MAC_DINH_LIMIT);
  const duocChon = slugFilter ? deduped : deduped.slice(0, maxCount);

  tamHoanHetHieuLuc.sort((a, b) => a.slug.localeCompare(b.slug));

  return {
    tong_van_ban: (registry.vanBan || []).length,
    can_tai_toan_van: canTai,
    can_trich_dieu_khoan: canTrich,
    tam_hoan_het_hieu_luc: tamHoanHetHieuLuc,
    tat_ca_sap_xep: deduped,
    duoc_chon: duocChon,
    limit: maxCount,
    slug: slugFilter,
  };
}

function lietKeTepDeQuy(dir, out = new Set()) {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) lietKeTepDeQuy(p, out);
    else out.add(p);
  }
  return out;
}

function donThuMucRong(dir, stopDir) {
  let cur = dir;
  while (cur && cur.startsWith(stopDir) && cur !== stopDir) {
    try {
      if (readdirSync(cur).length === 0) {
        rmdirSync(cur);
        cur = dirname(cur);
      } else {
        break;
      }
    } catch {
      break;
    }
  }
}

function taoSnapshotVanBan(root, doc) {
  const yamlPath = join(root, doc._file);
  const jsonlPath = join(root, 'data', 'dieu-khoan-day-du', `${doc._slug}.dieu.jsonl`);
  const rawDownloadDir = join(root, 'raw', 'download');

  const yamlOrig = existsSync(yamlPath) ? readFileSync(yamlPath) : null;
  const jsonlOrig = existsSync(jsonlPath) ? readFileSync(jsonlPath) : null;
  const rawFilesBefore = lietKeTepDeQuy(rawDownloadDir);

  return {
    restore() {
      if (yamlOrig !== null) writeFileSync(yamlPath, yamlOrig);
      else if (existsSync(yamlPath)) unlinkSync(yamlPath);

      if (jsonlOrig !== null) writeFileSync(jsonlPath, jsonlOrig);
      else if (existsSync(jsonlPath)) unlinkSync(jsonlPath);

      const rawFilesAfter = lietKeTepDeQuy(rawDownloadDir);
      for (const fp of rawFilesAfter) {
        if (!rawFilesBefore.has(fp) && existsSync(fp)) {
          unlinkSync(fp);
          donThuMucRong(dirname(fp), rawDownloadDir);
        }
      }
    },
    newRawFiles() {
      const rawFilesAfter = lietKeTepDeQuy(rawDownloadDir);
      return [...rawFilesAfter].filter((fp) => !rawFilesBefore.has(fp));
    },
  };
}

function docYamlVanBan(absPath) {
  const raw = readFileSync(absPath, 'utf8');
  return { raw, obj: yaml.load(raw, { schema: yaml.CORE_SCHEMA }) || {} };
}

function ghiYamlGiuHeader(absPath, origRaw, obj) {
  const head = origRaw.split('\n').filter((l) => l.startsWith('#')).join('\n');
  writeFileSync(absPath, `${head ? `${head}\n` : ''}${yaml.dump(obj, { lineWidth: -1, noRefs: true })}`, 'utf8');
}

function phanLoaiLoiNap(err) {
  const msg = `${err?.message || ''}\n${err?.stderr || ''}\n${err?.stdout || ''}`;
  if (/50 MB|quá.*MB|QUA_DUNG_LUONG/i.test(msg)) return 'QUA_DUNG_LUONG';
  if (/HTTP\s*(?:404|410)\b|404\s+Not\s+Found/i.test(msg)) return 'HTTP_404';
  return 'HTTP_TAM_THOI';
}

async function kiemTraVaGhiChanYaml({
  root,
  doc,
  ma,
  ngay,
  viecTiep,
  _kiemTraRegistry = null,
}) {
  const yamlPath = join(root, doc._file);
  const { raw: origRaw, obj } = docYamlVanBan(yamlPath);
  const origBuf = readFileSync(yamlPath);
  const prevXm = obj.xac_minh && typeof obj.xac_minh === 'object' ? { ...obj.xac_minh } : {
    muc: doc.xac_minh?.muc || 'CHUA_XAC_MINH',
    hieu_luc_da_doi_chieu: Boolean(doc.xac_minh?.hieu_luc_da_doi_chieu),
    ngay,
  };
  obj.xac_minh = {
    ...prevXm,
    chan: {
      ma,
      ngay,
      viec_tiep: String(viecTiep || '').trim() || `Cần xử lý ${ma}`,
    },
  };
  ghiYamlGiuHeader(yamlPath, origRaw, obj);

  const regCheck = typeof _kiemTraRegistry === 'function'
    ? await _kiemTraRegistry({ root, slug: doc._slug, file: doc._file })
    : kiemTra(napSo(root), {
        root,
        kiemChinhSachMoTa: false,
        kiemAnhXaAhtn: false,
        kiemSuaDoiDieu: false,
        kiemFta: false,
      });
  const regDocErrors = (regCheck?.loi || []).filter((e) => e.file === doc._file);
  if (regDocErrors.length > 0) {
    writeFileSync(yamlPath, origBuf);
    return { ok: false, loi: regDocErrors };
  }
  return { ok: true, chan: obj.xac_minh.chan };
}

async function macDinhChayNap({ url, soHieu, root }) {
  if (resolve(root) !== resolve(ROOT)) {
    throw new Error('Không thể chạy mặc định tools/nap.mjs trên thư mục --root khác ROOT nếu thiếu _chayNap');
  }
  const args = [join(ROOT, 'tools', 'nap.mjs'), url, '--ghi', '--theo-pdf'];
  if (soHieu) args.push('--so-hieu', soHieu);
  execFileSync('node', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 60000,
    maxBuffer: 10 * 1024 * 1024,
  });
}

function thuGonUngVien(item) {
  const { _doc, ...rest } = item;
  void _doc;
  return rest;
}

/**
 * Chạy vòng lặp tự tải toàn văn & trích điều khoản đầy đủ an toàn theo từng văn bản.
 */
export async function chayTuTaiToanVan({
  root = ROOT,
  limit = MAC_DINH_LIMIT,
  slug = null,
  maxFileMb = MAC_DINH_MAX_FILE_MB,
  dryRun = false,
  choPhepTaiHetHieuLuc = false,
  ketQuaPath = process.env.OZ_GPU_KET_QUA || null,
  xuatVaoPath = null,
  stopSignal = null,
  ngayHienTai = homNay(),
  loiTamThoiTruoc = {},
  coPdftotext = null,
  docPdf = null,
  coUnzip = null,
  docDocx = null,
  _chayNap = null,
  _trichDieuKhoan = null,
  _kiemTraDieuKhoan = null,
  _kiemTraPdf = null,
  _kiemTraRegistry = null,
} = {}) {
  const soRegistry = napSo(root);
  const pdfToolReady = typeof docPdf === 'function' ? true : coPdftotext;
  const unzipToolReady = typeof docDocx === 'function' ? true : coUnzip;
  const resolvedKetQua = ketQuaPath ? resolve(root, ketQuaPath) : null;
  const resolvedXuatVao = xuatVaoPath ? resolve(root, xuatVaoPath) : null;
  const doneIds = docKetQuaDaXong(resolvedKetQua);

  if (resolvedXuatVao && !existsSync(resolvedXuatVao)) {
    const initDisc = timUngVienTuTai({
      root,
      limit,
      slug,
      so: soRegistry,
      coPdftotext: pdfToolReady,
      docPdf,
      choPhepTaiHetHieuLuc,
    });
    xuatDanhSachVaoJsonl(
      resolvedXuatVao,
      initDisc.duoc_chon.map((u) => ({
        id: `vb:${u.slug}`,
        slug: u.slug,
        so_hieu: u.so_hieu,
        nhom: u.nhom,
      })),
    );
  }

  const discovery = timUngVienTuTai({
    root,
    limit,
    slug,
    so: soRegistry,
    coPdftotext: pdfToolReady,
    docPdf,
    choPhepTaiHetHieuLuc,
    doneIds,
  });
  const maxBytes = maxFileMb * 1024 * 1024;

  const da_xu_ly = [];
  const da_ghi_chan = [];
  const bo_qua_can_thu_cong = [];
  const that_bai = [];
  const loi_tam_thoi_moi = {};

  if (!dryRun) {
    for (const h of discovery.tam_hoan_het_hieu_luc || []) {
      bo_qua_can_thu_cong.push({
        slug: h.slug,
        so_hieu: h.so_hieu || null,
        file: h.file,
        url: h.url,
        tinh_trang: h.tinh_trang,
        ly_do: h.ly_do || 'TAM_HOAN_PDF_HET_HIEU_LUC_CHO_C1',
      });
    }
    const chayNap = _chayNap || macDinhChayNap;
    const pool = discovery.tat_ca_sap_xep || discovery.duoc_chon;
    const maxActionable = discovery.slug || limit === 0 ? pool.length : discovery.limit;
    let actionableAttempted = 0;

    for (const item of pool) {
      if (stopSignal?.aborted || actionableAttempted >= maxActionable) break;
      actionableAttempted += 1;
      const doc = item._doc;
      const snap = taoSnapshotVanBan(root, doc);
      const yamlPath = join(root, doc._file);
      let didDownload = false;
      let giuPdfScanChoOcr = false;
      let currentDoc = doc;

      try {
        // Bước 1 (Nhóm 1): Tải toàn văn từ URL bậc A
        if (item.nhom === 'can_tai_toan_van') {
          if (!doc.so_hieu) {
            snap.restore();
            bo_qua_can_thu_cong.push({
              slug: doc._slug,
              so_hieu: null,
              file: doc._file,
              url: item.url,
              ly_do: 'THIEU_SO_HIEU',
            });
            continue;
          }

          const urlThu = Array.isArray(item.urls_bac_a) && item.urls_bac_a.length > 0 ? item.urls_bac_a : [item.url];
          let usedUrl = urlThu[0];
          let lastErr = null;
          let napOk = false;

          for (const candidateUrl of urlThu) {
            usedUrl = candidateUrl;
            try {
              await chayNap({ url: candidateUrl, soHieu: doc.so_hieu, slug: doc._slug, file: doc._file, root });
              napOk = true;
              lastErr = null;
              break;
            } catch (err) {
              lastErr = err;
              snap.restore();
              if (phanLoaiLoiNap(err) !== 'HTTP_404') break;
            }
          }

          if (!napOk && lastErr) {
            const loaiLoi = phanLoaiLoiNap(lastErr);
            const chiTiet = String(lastErr?.stderr || lastErr?.message || lastErr).trim().slice(0, 300);
            if (loaiLoi === 'HTTP_404') {
              const chanRes = await kiemTraVaGhiChanYaml({
                root,
                doc,
                ma: 'THIEU_PDF_A',
                ngay: ngayHienTai,
                viecTiep: `Liên kết nguồn bậc A trả HTTP 404 khi tự tải (${usedUrl}); tìm lại địa chỉ PDF đúng.`,
                _kiemTraRegistry,
              });
              if (chanRes.ok) {
                da_ghi_chan.push({
                  slug: doc._slug,
                  so_hieu: doc.so_hieu,
                  file: doc._file,
                  url: usedUrl,
                  ma: 'THIEU_PDF_A',
                  ly_do: 'HTTP_404',
                });
                continue;
              }
            } else if (loaiLoi === 'HTTP_TAM_THOI') {
              const lan = Number(loiTamThoiTruoc?.[doc._slug] || 0) + 1;
              loi_tam_thoi_moi[doc._slug] = lan;
              if (lan >= 3) {
                const chanRes = await kiemTraVaGhiChanYaml({
                  root,
                  doc,
                  ma: 'THIEU_PDF_A',
                  ngay: ngayHienTai,
                  viecTiep: `Lỗi mạng tạm thời ${lan} đêm liên tiếp khi tự tải (${usedUrl}: ${chiTiet}); soát lại nguồn bậc A.`,
                  _kiemTraRegistry,
                });
                if (chanRes.ok) {
                  da_ghi_chan.push({
                    slug: doc._slug,
                    so_hieu: doc.so_hieu,
                    file: doc._file,
                    url: usedUrl,
                    ma: 'THIEU_PDF_A',
                    ly_do: 'HTTP_TAM_THOI_3_DEM',
                    lan_thu: lan,
                  });
                  continue;
                }
              }
              bo_qua_can_thu_cong.push({
                slug: doc._slug,
                so_hieu: doc.so_hieu,
                file: doc._file,
                url: usedUrl,
                ly_do: 'HTTP_TAM_THOI',
                lan_thu: lan,
                chi_tiet: chiTiet,
              });
              continue;
            }
            bo_qua_can_thu_cong.push({
              slug: doc._slug,
              so_hieu: doc.so_hieu,
              file: doc._file,
              url: usedUrl,
              ly_do: loaiLoi,
              chi_tiet: chiTiet,
            });
            continue;
          }

          const newFiles = snap.newRawFiles();
          const { raw: updatedRaw, obj: updatedObj } = docYamlVanBan(yamlPath);
          currentDoc = { ...updatedObj, _file: doc._file, _slug: doc._slug };

          // Kiểm dung lượng tệp vừa tải
          const filesToSizeCheck = new Set(newFiles);
          const tvAfterNap = layDanhSachToanVan(currentDoc, root).filter((f) => !f.isWiki);
          for (const f of tvAfterNap) {
            if (f.exists) filesToSizeCheck.add(f.abs);
          }

          let oversized = null;
          for (const fp of filesToSizeCheck) {
            if (existsSync(fp) && statSync(fp).size > maxBytes) {
              oversized = fp;
              break;
            }
          }
          if (oversized) {
            snap.restore();
            bo_qua_can_thu_cong.push({
              slug: doc._slug,
              so_hieu: doc.so_hieu,
              file: doc._file,
              url: item.url,
              ly_do: 'QUA_DUNG_LUONG',
              chi_tiet: `Vượt ${maxFileMb} MB (${oversized.slice(root.length + 1)})`,
            });
            continue;
          }

          const existingTv = tvAfterNap.filter((f) => f.exists);
          if (existingTv.length === 0) {
            snap.restore();
            bo_qua_can_thu_cong.push({
              slug: doc._slug,
              so_hieu: doc.so_hieu,
              file: doc._file,
              url: item.url,
              ly_do: 'HTTP_LOI',
              chi_tiet: 'Không tìm thấy tệp toan_van trên đĩa sau khi chạy nap.mjs',
            });
            continue;
          }

          // Nếu nap.mjs tải HTML có toàn văn và đã sinh tệp .txt kế bên -> bổ sung .txt vào toan_van
          const htmlOnly = existingTv.every((f) => f.ext === '.html' || f.ext === '.htm');
          if (htmlOnly) {
            const txtSiblings = existingTv
              .map((f) => ({ html: f, txtAbs: f.abs.replace(/\.html?$/i, '.txt') }))
              .filter((p) => existsSync(p.txtAbs));

            if (txtSiblings.length === 0) {
              snap.restore();
              bo_qua_can_thu_cong.push({
                slug: doc._slug,
                so_hieu: doc.so_hieu,
                file: doc._file,
                url: item.url,
                ly_do: 'VO_HTML_KHONG_PDF',
                chi_tiet: existingTv.map((f) => f.rel).join(', '),
              });
              continue;
            }

            const prevList = Array.isArray(updatedObj.toan_van) ? updatedObj.toan_van : [updatedObj.toan_van];
            const nextList = [...prevList];
            for (const p of txtSiblings) {
              const txtRel = p.txtAbs.slice(root.length + 1).replace(/\\/g, '/');
              if (!nextList.includes(txtRel)) nextList.push(txtRel);
            }
            updatedObj.toan_van = nextList;
            ghiYamlGiuHeader(yamlPath, updatedRaw, updatedObj);
            currentDoc = { ...updatedObj, _file: doc._file, _slug: doc._slug };
          }

          // Nếu chỉ có PDF, kiểm lớp chữ tránh giữ lại bản scan chưa OCR
          const tvFinal = layDanhSachToanVan(currentDoc, root).filter((f) => f.exists && !f.isWiki);
          const hasNonPdf = tvFinal.some((f) => f.ext !== '.pdf' && f.ext !== '.html' && f.ext !== '.htm');
          if (!hasNonPdf) {
            const pdfFile = tvFinal.find((f) => f.ext === '.pdf');
            if (!pdfFile) {
              snap.restore();
              bo_qua_can_thu_cong.push({
                slug: doc._slug,
                so_hieu: doc.so_hieu,
                file: doc._file,
                url: item.url,
                ly_do: 'VO_HTML_KHONG_PDF',
              });
              continue;
            }
            let pdfCheck;
            if (typeof _kiemTraPdf === 'function') {
              pdfCheck = await _kiemTraPdf(readFileSync(pdfFile.abs), pdfFile);
            } else if (typeof docPdf === 'function') {
              const txt = String(docPdf(pdfFile.abs) ?? '').trim();
              pdfCheck = { trang_thai: txt.length < 200 ? 'PDF_BAN_SCAN_CAN_OCR' : 'PDF_CO_TOAN_VAN' };
            } else if (coPdftotext !== false) {
              pdfCheck = kiemTraPdfCoLopChu(readFileSync(pdfFile.abs));
            } else {
              pdfCheck = { trang_thai: 'KHONG_CO_PDFTOTEXT' };
            }

            if (pdfCheck?.trang_thai === 'LOI_DOC_PDF') {
              snap.restore();
              bo_qua_can_thu_cong.push({
                slug: doc._slug,
                so_hieu: doc.so_hieu,
                file: doc._file,
                url: usedUrl,
                ly_do: pdfCheck.trang_thai,
              });
              continue;
            }

            if (pdfCheck?.trang_thai === 'PDF_BAN_SCAN_CAN_OCR') {
              // V4: giữ tệp PDF gốc trên đĩa & đưa vào hàng chờ OCR (tools/ocr-raw.mjs), không tính là lỗi.
              giuPdfScanChoOcr = true;
            } else {
              // Kiểm khớp số hiệu/tiêu đề PDF để tránh gắn nhầm tài liệu liên quan khác (vd VBHN)
              const headText = trichDauPdfText(pdfFile.abs, { coPdftotext, docPdf });
              const khopCheck = kiemTraKhopNoiDungPdf(doc, headText);
              if (!khopCheck.khop) {
                snap.restore();
                const chanRes = await kiemTraVaGhiChanYaml({
                  root,
                  doc,
                  ma: 'SO_HIEU_LECH',
                  ngay: ngayHienTai,
                  viecTiep: `PDF tải từ ${usedUrl} không khớp số hiệu/tiêu đề (${khopCheck.lyDo}); soát lại nguồn.`,
                  _kiemTraRegistry,
                });
                if (chanRes.ok) {
                  da_ghi_chan.push({
                    slug: doc._slug,
                    so_hieu: doc.so_hieu,
                    file: doc._file,
                    url: usedUrl,
                    ma: 'SO_HIEU_LECH',
                    ly_do: 'PDF_KHONG_KHOP_VAN_BAN',
                    chi_tiet: khopCheck.lyDo,
                  });
                } else {
                  bo_qua_can_thu_cong.push({
                    slug: doc._slug,
                    so_hieu: doc.so_hieu,
                    file: doc._file,
                    url: usedUrl,
                    ly_do: 'PDF_KHONG_KHOP_VAN_BAN',
                    chi_tiet: khopCheck.lyDo,
                  });
                }
                continue;
              }
            }
          }

          didDownload = true;
        }

        // Bước 2: Trích điều khoản đầy đủ (bỏ qua nếu vừa tải PDF scan chờ OCR)
        const shouldExtract = !giuPdfScanChoOcr && (item.nhom === 'can_trich_dieu_khoan' || currentDoc.xac_minh?.muc === 'NGUON_A');
        let soDieuKhoan = 0;

        if (shouldExtract) {
          const trichRes = typeof _trichDieuKhoan === 'function'
            ? await _trichDieuKhoan({ root, slugs: [doc._slug], write: true })
            : chayTrichDieuKhoanDayDu({
                root,
                slugs: [doc._slug],
                write: true,
                coPdftotext: pdfToolReady,
                docPdf,
                coUnzip: unzipToolReady,
                docDocx,
              });
          const trichItem = trichRes?.ket_qua?.[0];
          const st = trichItem?.status;

          if (st === 'PDF_BAN_SCAN_CAN_OCR') {
            snap.restore();
            bo_qua_can_thu_cong.push({
              slug: doc._slug,
              so_hieu: currentDoc.so_hieu || null,
              file: doc._file,
              ...(item.url ? { url: item.url } : {}),
              ly_do: 'PDF_BAN_SCAN_CAN_OCR',
            });
            continue;
          }

          if (st === 'KHONG_CO_CAU_TRUC_DIEU') {
            if (!didDownload) {
              snap.restore();
              actionableAttempted -= 1;
              bo_qua_can_thu_cong.push({
                slug: doc._slug,
                so_hieu: currentDoc.so_hieu || null,
                file: doc._file,
                toan_van: item.toan_van || currentDoc.toan_van || null,
                ly_do: 'KHONG_CO_CAU_TRUC_DIEU',
              });
              continue;
            }
            // Nhóm 1 vừa tải được toàn văn đọc được (VD Công văn không có cấu trúc Điều N) -> kiểm tra YAML rồi giữ toan_van
          } else if (st !== 'DA_GHI') {
            snap.restore();
            that_bai.push({
              slug: doc._slug,
              so_hieu: currentDoc.so_hieu || null,
              file: doc._file,
              hanh_dong: didDownload ? 'tai_va_trich' : 'trich_dieu_khoan',
              ly_do: st || 'LOI_TRICH_XUAT',
              chi_tiet: trichItem?.chi_tiet || trichItem || null,
            });
            continue;
          } else {
            soDieuKhoan = trichItem.so_dieu_khoan || 0;
          }
        }

        // Bước 3: Kiểm chứng bằng kiem-tra-dieu-khoan.mjs
        const ktRes = typeof _kiemTraDieuKhoan === 'function'
          ? await _kiemTraDieuKhoan({ root, slug: doc._slug, file: doc._file, soHieu: currentDoc.so_hieu || null })
          : kiemTraDieuKhoan(napSo(root), { root, coPdftotext: pdfToolReady, docPdf });

        const relJsonl = `data/dieu-khoan-day-du/${doc._slug}.dieu.jsonl`;
        const docErrors = (ktRes?.loi || []).filter((e) =>
          e.file === doc._file
          || e.file === relJsonl
          || (e.so_hieu && currentDoc.so_hieu && e.so_hieu === currentDoc.so_hieu)
        );

        if (docErrors.length > 0 || ktRes?.ok === false) {
          snap.restore();
          that_bai.push({
            slug: doc._slug,
            so_hieu: currentDoc.so_hieu || null,
            file: doc._file,
            hanh_dong: didDownload
              ? (soDieuKhoan > 0 ? 'tai_va_trich' : 'tai_toan_van')
              : 'trich_dieu_khoan',
            ly_do: 'KIEM_TRA_DIEU_KHOAN_LOI',
            loi: docErrors,
          });
          continue;
        }

        // Bước 4: Kiểm tra lược đồ sổ cho chính văn bản vừa sửa (tránh lọt xung đột chan/toan_van)
        const regCheck = typeof _kiemTraRegistry === 'function'
          ? await _kiemTraRegistry({ root, slug: doc._slug, file: doc._file })
          : kiemTra(napSo(root), {
              root,
              kiemChinhSachMoTa: false,
              kiemAnhXaAhtn: false,
              kiemSuaDoiDieu: false,
              kiemFta: false,
            });
        const regDocErrors = (regCheck?.loi || []).filter((e) => e.file === doc._file);
        if (regDocErrors.length > 0) {
          snap.restore();
          that_bai.push({
            slug: doc._slug,
            so_hieu: currentDoc.so_hieu || null,
            file: doc._file,
            hanh_dong: didDownload
              ? (soDieuKhoan > 0 ? 'tai_va_trich' : 'tai_toan_van')
              : 'trich_dieu_khoan',
            ly_do: 'KIEM_TRA_SO_LOI',
            loi: regDocErrors,
          });
          continue;
        }

        const jsonlAbs = join(root, relJsonl);
        const dieuKhoanList = docDieuKhoanJsonlTuDia(jsonlAbs);
        const rawText = docRawTextDuPhong(currentDoc, root, {
          needPdfFallback: dieuKhoanList.length === 0,
          coPdftotext,
          docPdf,
        });
        const tac_dong_day_chuyen = quetHieuLucThiHanh({
          vanBan: currentDoc,
          dieuKhoanList,
          rawText,
          so: soRegistry,
          root,
        });

        const okEntry = {
          slug: doc._slug,
          so_hieu: currentDoc.so_hieu || null,
          file: doc._file,
          hanh_dong: giuPdfScanChoOcr
            ? 'tai_pdf_scan_cho_ocr'
            : didDownload
              ? (soDieuKhoan > 0 ? 'tai_va_trich' : 'tai_toan_van')
              : 'trich_dieu_khoan',
          toan_van: currentDoc.toan_van || null,
          so_dieu_khoan: soDieuKhoan,
          tac_dong_day_chuyen,
        };
        da_xu_ly.push(okEntry);
        ghiDongKetQua(resolvedKetQua, {
          id: `vb:${doc._slug}`,
          slug: doc._slug,
          so_hieu: okEntry.so_hieu,
          hanh_dong: okEntry.hanh_dong,
          so_dieu_khoan: soDieuKhoan,
          luc: new Date().toISOString(),
        }, doneIds);
      } catch (err) {
        snap.restore();
        that_bai.push({
          slug: doc._slug,
          so_hieu: currentDoc.so_hieu || null,
          file: doc._file,
          hanh_dong: item.nhom === 'can_tai_toan_van' ? 'tai_toan_van' : 'trich_dieu_khoan',
          ly_do: 'LOI_KHONG_MONG_DOI',
          chi_tiet: err?.message || String(err),
        });
      }
    }
  }

  return {
    thoi_gian: new Date().toISOString(),
    che_do: dryRun ? 'dry_run' : 'thuc_thi',
    root,
    limit: discovery.limit,
    slug: discovery.slug,
    max_file_mb: maxFileMb,
    thong_ke: {
      tong_van_ban: discovery.tong_van_ban,
      ung_vien_tai_toan_van: discovery.can_tai_toan_van.length,
      ung_vien_trich_dieu_khoan: discovery.can_trich_dieu_khoan.length,
      tam_hoan_het_hieu_luc: (discovery.tam_hoan_het_hieu_luc || []).length,
      khong_cau_truc_dieu: bo_qua_can_thu_cong.filter((b) => b.ly_do === 'KHONG_CO_CAU_TRUC_DIEU').length,
      du_kien_xu_ly: discovery.duoc_chon.length,
      da_xu_ly: da_xu_ly.length,
      da_ghi_chan: da_ghi_chan.length,
      bo_qua_can_thu_cong: bo_qua_can_thu_cong.length,
      that_bai: that_bai.length,
      da_ngat_an_toan: Boolean(stopSignal?.aborted),
    },
    ung_vien: discovery.duoc_chon.map(thuGonUngVien),
    tam_hoan_het_hieu_luc: discovery.tam_hoan_het_hieu_luc || [],
    da_xu_ly,
    da_ghi_chan,
    bo_qua_can_thu_cong,
    that_bai,
    loi_tam_thoi_moi,
  };
}

/** Xuất báo cáo Markdown cho `$GITHUB_STEP_SUMMARY` và PR body `auto/tu-tai-toan-van`. */
export function dinhDangMarkdownTuTai(result) {
  const tk = result?.thong_ke || {};
  const ngay = (result?.thoi_gian || new Date().toISOString()).slice(0, 10);
  const cheDoLabel = result?.che_do === 'dry_run' ? 'dry-run (chỉ liệt kê, không ghi tệp)' : 'thực thi';
  const daXuLy = result?.da_xu_ly || [];
  const daGhiChan = result?.da_ghi_chan || [];
  const boQua = result?.bo_qua_can_thu_cong || [];
  const thatBai = result?.that_bai || [];
  const ungVien = result?.ung_vien || [];

  const lines = [
    `## Tự tải toàn văn & trích điều khoản (${ngay})`,
    '',
    `- **Chế độ**: ${cheDoLabel} (\`--limit ${result?.limit ?? MAC_DINH_LIMIT}\`, \`--max-file-mb ${result?.max_file_mb ?? MAC_DINH_MAX_FILE_MB}\`${result?.slug ? `, \`--slug ${result.slug}\`` : ''})`,
    `- **Ứng viên Nhóm 1 (cần tải toàn văn bậc A)**: ${tk.ung_vien_tai_toan_van ?? 0}`,
    `- **Ứng viên Nhóm 2 (cần trích điều khoản đầy đủ)**: ${tk.ung_vien_trich_dieu_khoan ?? 0}`,
    ...(tk.tam_hoan_het_hieu_luc > 0
      ? [`- **Tạm hoãn tải PDF hết hiệu lực (chờ C1)**: ${tk.tam_hoan_het_hieu_luc}`]
      : []),
    ...(tk.khong_cau_truc_dieu > 0
      ? [`- **Không có cấu trúc Điều N (bỏ qua trích điều khoản)**: ${tk.khong_cau_truc_dieu}`]
      : []),
    `- **Dự kiến xử lý lượt này**: ${tk.du_kien_xu_ly ?? ungVien.length}`,
  ];

  if (result?.che_do !== 'dry_run') {
    lines.push(`- **Đã xử lý thành công**: ${tk.da_xu_ly ?? daXuLy.length}`);
    lines.push(`- **Đã ghi mã chặn vào sổ**: ${tk.da_ghi_chan ?? daGhiChan.length}`);
    lines.push(`- **Bỏ qua (cần xử lý thủ công)**: ${tk.bo_qua_can_thu_cong ?? boQua.length}`);
    lines.push(`- **Thất bại (đã hoàn tác)**: ${tk.that_bai ?? thatBai.length}`);
  }

  if (result?.che_do === 'dry_run') {
    lines.push('');
    lines.push(`### Danh sách ứng viên dự kiến (${ungVien.length})`);
    if (ungVien.length === 0) {
      lines.push('_Không có ứng viên phù hợp._');
    } else {
      for (const u of ungVien) {
        const dich = u.nhom === 'can_tai_toan_van' ? `URL: ${u.url}` : `tệp: \`${u.toan_van}\``;
        lines.push(`- \`${u.slug}\` (**${u.so_hieu || 'không rõ số'}**, \`${u.nhom}\`) — ${dich}`);
      }
    }
    return `${lines.join('\n')}\n`;
  }

  lines.push('');
  lines.push(`### Đã xử lý thành công (${daXuLy.length})`);
  if (daXuLy.length === 0) {
    lines.push('_Không có văn bản nào hoàn tất trong lượt này._');
  } else {
    for (const d of daXuLy) {
      const tv = Array.isArray(d.toan_van) ? d.toan_van.join(', ') : (d.toan_van || '—');
      lines.push(`- \`${d.slug}\` (**${d.so_hieu || 'không rõ số'}**) · \`${d.hanh_dong}\` · ${d.so_dieu_khoan} điều · \`${tv}\``);
    }
  }

  const canhBaoItems = daXuLy.filter((d) => d.tac_dong_day_chuyen?.co_canh_bao === true);
  if (canhBaoItems.length > 0) {
    lines.push('');
    lines.push('### Cảnh báo dây chuyền hiệu lực & phụ lục (cần rà khi duyệt PR)');
    for (const d of canhBaoItems) {
      const td = d.tac_dong_day_chuyen;
      lines.push(`- **\`${d.slug}\`** (**${d.so_hieu || 'không rõ số'}** · \`${d.file}\`):`);
      if (td.can_cap_nhat_hieu_luc_tu && td.hieu_luc_tu_goi_y) {
        lines.push(
          `  - [ ] **Gợi ý \`hieu_luc_tu\`**: điền/đối chiếu \`hieu_luc_tu: "${td.hieu_luc_tu_goi_y}"\` trong \`${d.file}\`.`,
        );
      }
      if (Array.isArray(td.thay_the_bai_bo) && td.thay_the_bai_bo.length > 0) {
        for (const v of td.thay_the_bai_bo) {
          if (v.can_cat_hieu_luc) {
            lines.push(
              `  - [ ] **CẦN CẮT HIỆU LỰC (\`CON_HIEU_LUC\` chưa có \`het_hieu_luc_tu\`)**: **${v.so_hieu}** (\`registry/van-ban/${v.slug_dich}.yaml\`, \`${v.loai_tac_dong}\`, phạm vi \`${v.pham_vi}\`) — bổ sung \`quan_he\` chiều đi và điền \`het_hieu_luc_tu\` để \`canh-hieu-luc\` tự cắt ngày G!`,
            );
          } else if (v.co_trong_so) {
            lines.push(
              `  - [ ] Thay thế / bãi bỏ (\`${v.loai_tac_dong}\`): \`${v.so_hieu}\` (\`registry/van-ban/${v.slug_dich}.yaml\`, hiện \`${v.tinh_trang_hien_tai}\`${v.het_hieu_luc_tu_hien_tai ? `, \`het_hieu_luc_tu: ${v.het_hieu_luc_tu_hien_tai}\`` : ''}) — kiểm \`quan_he\` chiều đi.`,
            );
          } else {
            lines.push(
              `  - [ ] Thay thế / bãi bỏ (\`${v.loai_tac_dong}\`): \`${v.so_hieu}\` _(chưa có trong sổ)_ — kiểm \`quan_he\` hoặc đăng ký nếu thuộc phạm vi XNK.`,
            );
          }
        }
      }
      const canDoThiSuaDoi = (td.sua_doi_bo_sung || []).filter((x) => x.chua_co_do_thi_sua_doi);
      if (canDoThiSuaDoi.length > 0) {
        const dsSuaDoi = canDoThiSuaDoi
          .map((x) => (x.co_trong_so ? `**${x.so_hieu}** (\`${x.slug_dich}\`)` : `\`${x.so_hieu}\``))
          .join(', ');
        lines.push(
          `  - [ ] **Sửa đổi, bổ sung cấp Điều**: tác động tới ${dsSuaDoi} — khai báo \`quan_he.sua_doi\` và tạo \`data/sua-doi-dieu/${d.slug}.json\` (\`node tools/trich-anh-xa-sua-doi.mjs\`).`,
        );
      }
      if (Array.isArray(td.tin_hieu_phu_luc) && td.tin_hieu_phu_luc.length > 0) {
        const moTaPhuLuc = td.tin_hieu_phu_luc
          .map((p) => `\`${p.loai}\` → \`${p.tep_goi_y}\`${p.bang_chung?.length ? ` (${p.bang_chung.join('; ')})` : ''}`)
          .join(', ');
        lines.push(
          `  - [ ] **Tín hiệu phụ lục cần trích tiếp**: ${moTaPhuLuc}; đồng thời biên soạn \`wiki/sources/${d.slug}.md\`.`,
        );
      } else if (td.chua_co_wiki_source !== false) {
        lines.push(`  - [ ] **Hồ sơ nguồn wiki**: biên soạn trang \`wiki/sources/${d.slug}.md\` cho văn bản mới.`);
      }
    }
  }

  if (daGhiChan.length > 0) {
    lines.push('');
    lines.push(`### Đã ghi mã chặn vào sổ (${daGhiChan.length})`);
    for (const c of daGhiChan) {
      lines.push(`- \`${c.slug}\` (**${c.so_hieu || 'không rõ số'}**) → \`${c.ma}\` (${c.ly_do}${c.url ? ` · ${c.url}` : ''})`);
    }
  }

  if (boQua.length > 0) {
    lines.push('');
    lines.push(`### Bỏ qua — cần xử lý thủ công (${boQua.length})`);
    for (const b of boQua) {
      const detail = b.chi_tiet || b.url || b.toan_van || '';
      lines.push(`- \`${b.slug}\` (**${b.so_hieu || 'không rõ số'}**) · \`${b.ly_do}\`${detail ? ` — ${detail}` : ''}`);
    }
  }

  if (thatBai.length > 0) {
    lines.push('');
    lines.push(`### Thất bại đã hoàn tác (${thatBai.length})`);
    for (const f of thatBai) {
      const msg = f.loi?.[0]?.msg || (typeof f.chi_tiet === 'string' ? f.chi_tiet : '');
      lines.push(`- \`${f.slug}\` (**${f.so_hieu || 'không rõ số'}**) · \`${f.ly_do}\`${msg ? ` — ${msg}` : ''}`);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function docThamSoCli(argv) {
  const opts = {
    limit: MAC_DINH_LIMIT,
    slug: null,
    maxFileMb: MAC_DINH_MAX_FILE_MB,
    dryRun: false,
    choPhepTaiHetHieuLuc: false,
    ketQuaPath: process.env.OZ_GPU_KET_QUA || null,
    xuatVaoPath: null,
    json: false,
    markdown: null,
    root: ROOT,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--limit' && argv[i + 1]) opts.limit = Number(argv[++i]);
    else if (a.startsWith('--limit=')) opts.limit = Number(a.slice('--limit='.length));
    else if (a === '--slug' && argv[i + 1]) opts.slug = argv[++i].trim() || null;
    else if (a.startsWith('--slug=')) opts.slug = a.slice('--slug='.length).trim() || null;
    else if (a === '--max-file-mb' && argv[i + 1]) opts.maxFileMb = Number(argv[++i]);
    else if (a.startsWith('--max-file-mb=')) opts.maxFileMb = Number(a.slice('--max-file-mb='.length));
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--cho-phep-tai-het-hieu-luc') opts.choPhepTaiHetHieuLuc = true;
    else if (a === '--ket-qua' && argv[i + 1]) opts.ketQuaPath = argv[++i].trim();
    else if (a.startsWith('--ket-qua=')) opts.ketQuaPath = a.slice('--ket-qua='.length).trim();
    else if (a === '--xuat-vao' && argv[i + 1]) opts.xuatVaoPath = argv[++i].trim();
    else if (a.startsWith('--xuat-vao=')) opts.xuatVaoPath = a.slice('--xuat-vao='.length).trim();
    else if (a === '--json') opts.json = true;
    else if (a === '--markdown' && argv[i + 1]) opts.markdown = argv[++i];
    else if (a.startsWith('--markdown=')) opts.markdown = a.slice('--markdown='.length);
    else if (a === '--root' && argv[i + 1]) opts.root = resolve(argv[++i]);
    else if (a.startsWith('--root=')) opts.root = resolve(a.slice('--root='.length));
    else if (a === '-h' || a === '--help') opts.help = true;
  }
  return opts;
}

function inBaoCaoText(res) {
  const tk = res.thong_ke;
  console.log(
    `Tự tải toàn văn (${res.che_do}): ứng viên tải ${tk.ung_vien_tai_toan_van} · ứng viên trích ${tk.ung_vien_trich_dieu_khoan} · chọn ${tk.du_kien_xu_ly}`,
  );
  if (res.che_do === 'dry_run') {
    for (const u of res.ung_vien) {
      console.log(`  [dry-run] ${u.slug} (${u.nhom}) -> ${u.url || u.toan_van}`);
    }
    return;
  }
  for (const d of res.da_xu_ly) {
    console.log(`  [OK] ${d.slug}: ${d.hanh_dong} (${d.so_dieu_khoan} điều)`);
  }
  for (const b of res.bo_qua_can_thu_cong) {
    console.log(`  [BO_QUA] ${b.slug}: ${b.ly_do}`);
  }
  for (const f of res.that_bai) {
    console.error(`  [THAT_BAI] ${f.slug}: ${f.ly_do}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help) {
    console.log(
      'Cách dùng: node tools/tu-tai-toan-van.mjs [--limit 5|0] [--slug <slug>] [--max-file-mb 25] [--cho-phep-tai-het-hieu-luc] [--ket-qua <file.jsonl>] [--xuat-vao <file.jsonl>] [--dry-run] [--json] [--markdown <file>] [--root <dir>] [--help]',
    );
    process.exit(0);
  }
  if (!Number.isInteger(opts.limit) || opts.limit < 0) {
    console.error(`--limit không hợp lệ: ${opts.limit}`);
    process.exit(2);
  }
  if (!Number.isFinite(opts.maxFileMb) || opts.maxFileMb <= 0) {
    console.error(`--max-file-mb không hợp lệ: ${opts.maxFileMb}`);
    process.exit(2);
  }

  const stopController = new AbortController();
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => {
      if (!stopController.signal.aborted) stopController.abort();
    });
  }

  try {
    const res = await chayTuTaiToanVan({
      root: opts.root,
      limit: opts.limit,
      slug: opts.slug,
      maxFileMb: opts.maxFileMb,
      dryRun: opts.dryRun,
      choPhepTaiHetHieuLuc: opts.choPhepTaiHetHieuLuc,
      ketQuaPath: opts.ketQuaPath,
      xuatVaoPath: opts.xuatVaoPath,
      stopSignal: stopController.signal,
    });

    if (opts.markdown) {
      const md = dinhDangMarkdownTuTai(res);
      if (opts.markdown === '-') {
        if (!opts.json) process.stdout.write(md);
      } else {
        mkdirSync(dirname(opts.markdown), { recursive: true });
        writeFileSync(opts.markdown, md, 'utf8');
      }
    }

    if (opts.json) {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    } else if (opts.markdown !== '-') {
      inBaoCaoText(res);
    }

    process.exit(res.that_bai.length > 0 && !stopController.signal.aborted ? 1 : 0);
  } catch (err) {
    console.error(`LỖI: ${err?.message || err}`);
    process.exit(1);
  }
}

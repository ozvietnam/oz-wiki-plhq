#!/usr/bin/env node
// Trích xuất 100% các Điều N nguyên văn (không giới hạn 10 điều/văn bản) vào
// `data/dieu-khoan-day-du/<slug>.dieu.jsonl` cho mọi văn bản thuộc tầng NGUON_A
// (trừ TB_TCHQ) có tệp toàn văn đọc được trên đĩa (.pdf lớp chữ / .ocr.txt / .txt / .docx).
//
//   node tools/trich-dieu-khoan-day-du.mjs [--write | --dry-run] [--slug <slug>] [--max-len 1800] [--json]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chuanHoaKhopNguyenVan } from './kiem-tra-dieu-khoan.mjs';
import { napSo, ROOT } from './lib/registry.mjs';
import {
  catDoanNguyenVan,
  docMotTep,
  ganShaPdfNeuKhop,
  kiemKhopCuaSoTrang,
  laTbTchq,
  layDanhSachToanVan,
  phanTichCacKhoiDieu,
  phatHienCongCu,
  trichDoanTuKhoi,
  uuTienNguonDoc,
} from './trich-dieu-khoan.mjs';

export const MAC_DINH_MAX_LEN = 1800;
const LOSSLESS_MAX_LEN = 65536;
const MIN_DOAN_DAY_DU_KY_TU = 80;

const RE_KHOAN_SUA_DOI = /^\s*(\d{1,3})\s*[.)]\s+(?=.*?(?:s[uửư][aảe]|b[oổỗd]\s*sung|b[aã]i\s*b[oỏ]|thay\s*th[eế]|[đd]i[eềê]u\s+\d+|kho[aả]n\s+\d+|ph[uụ]\s*l[uụ]c|b[oỏ]\s+c[uụ]m))/iu;
const RE_KHOAN_DAU_MUC_SUA_DOI = /^\s*(\d{1,3})\s*[.)]\s+(?:(?:kho[aả]n|đi[eể]m|[đd]i[eềê]u|m[uụ]c|ch[uươ]{1,2}ng|ph[uụ]\s*l[uụ]c)(?=$|[\s,.;:])[^\n]{0,140}?(?:đ[uư][oợ]c\s+)?(?:s[uửư][aảe]|b[oổỗd]\s*sung|b[aã]i\s*b[oỏ]|thay\s*th[eế])|(?:s[uửư][aảe]|b[oổỗd]\s*sung|b[aã]i\s*b[oỏ]|thay\s*th[eế]|[đd]ổi\s*tên|b[oỏ]\s+c[uụ]m)(?=$|[\s,.;:]))/iu;
const RE_KHOAN_SO_CHUNG = /^\s*(\d{1,3})\.\s+\S/u;

export function laVanBanSuaDoiGop(doc) {
  return Boolean((doc?.quan_he?.sua_doi?.length || 0) > 0 || (doc?.quan_he?.bai_bo?.length || 0) > 0);
}

function capNhatQuoteDepth(depth, line) {
  let d = depth;
  for (const ch of line) {
    if (ch === '“') d += 1;
    else if (ch === '”' && d > 0) d -= 1;
  }
  return d;
}

/**
 * Tách các khoản đánh số `1. ... 2. ...` bên trong một Điều dài hơn `maxLen` hoặc trải > 2 trang:
 * - Chế độ sửa đổi gộp: ưu tiên tách theo `RE_KHOAN_DAU_MUC_SUA_DOI`.
 * - Chế độ văn bản quy phạm chung (`splitGeneralLongArticle: true`):
 *   tách mọi `Khoản 1..K` ở ngoài ngoặc kép (`quoteDepth === 0`) và giữ nguyên văn 100% không cắt cụt.
 */
export function trichKhoanSuaDoiTuKhoi(
  block,
  docData,
  maxLen = MAC_DINH_MAX_LEN,
  { allowWithoutRelation = false, splitGeneralLongArticle = false } = {},
) {
  const { pages, kind } = docData;
  const segs = block.segments || [];
  const totalTextLen = segs.reduce((s, seg) => s + String(seg.text || '').length, 0);
  if (totalTextLen <= maxLen && segs.length <= 2) return [];

  const subBlocks = [];
  let cur = null;
  const preamble = [];
  let prevKhoan = 0;
  let quoteDepth = 0;

  for (const seg of segs) {
    const lines = String(seg.text || '').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        if (cur) {
          const last = cur.segments[cur.segments.length - 1];
          if (last && last.pageNum === seg.pageNum && last.lines[last.lines.length - 1] !== '') {
            last.lines.push('');
          }
        }
        continue;
      }

      const mMod = trimmed.match(RE_KHOAN_DAU_MUC_SUA_DOI)
        || (allowWithoutRelation ? trimmed.match(RE_KHOAN_SUA_DOI) : null);
      const mGen = !mMod && splitGeneralLongArticle && quoteDepth === 0
        ? trimmed.match(RE_KHOAN_SO_CHUNG)
        : null;
      const m = mMod || mGen;
      if (m) {
        const kNum = Number(m[1]);
        const maxJump = mGen ? 4 : 8;
        const okSeq = mGen
          ? (prevKhoan === 0 ? kNum === 1 : (kNum > prevKhoan && kNum <= prevKhoan + maxJump))
          : (kNum > prevKhoan && kNum <= prevKhoan + maxJump);
        if (Number.isInteger(kNum) && okSeq) {
          if (cur) subBlocks.push(cur);
          const initSegments = [];
          if (kNum === 1 && preamble.length > 0 && splitGeneralLongArticle) {
            for (const pre of preamble) {
              const lastPre = initSegments[initSegments.length - 1];
              if (!lastPre || lastPre.pageNum !== pre.pageNum) {
                initSegments.push({ pageNum: pre.pageNum, lines: [pre.line] });
              } else {
                lastPre.lines.push(pre.line);
              }
            }
          }
          const lastCurSeg = initSegments[initSegments.length - 1];
          if (!lastCurSeg || lastCurSeg.pageNum !== seg.pageNum) {
            initSegments.push({ pageNum: seg.pageNum, lines: [trimmed] });
          } else {
            lastCurSeg.lines.push(trimmed);
          }
          cur = {
            dieu: block.dieu,
            khoan: kNum,
            parent_ref: block.parent_ref || null,
            segments: initSegments,
          };
          prevKhoan = kNum;
          quoteDepth = capNhatQuoteDepth(quoteDepth, trimmed);
          continue;
        }
      }

      if (cur) {
        let targetSeg = cur.segments[cur.segments.length - 1];
        if (!targetSeg || targetSeg.pageNum !== seg.pageNum) {
          targetSeg = { pageNum: seg.pageNum, lines: [] };
          cur.segments.push(targetSeg);
        }
        targetSeg.lines.push(trimmed);
      } else {
        preamble.push({ pageNum: seg.pageNum, line: trimmed });
      }
      quoteDepth = capNhatQuoteDepth(quoteDepth, trimmed);
    }
  }
  if (cur) subBlocks.push(cur);
  if (subBlocks.length < 2) return [];

  const verified = [];
  for (const sb of subBlocks) {
    const firstSeg = sb.segments[0];
    const lastSeg = sb.segments[sb.segments.length - 1];
    if (!firstSeg || !lastSeg) continue;
    const p0 = firstSeg.pageNum;
    const pEnd = lastSeg.pageNum;
    const checkPage = kind === 'docx' ? null : p0;
    const checkEndPage = kind === 'docx' ? null : pEnd;
    const fullSpanText = sb.segments.map((s) => s.lines.join('\n').trim()).filter(Boolean).join('\n\n');
    const twoPageWin = kind === 'docx'
      ? sb.segments
      : sb.segments.filter((s) => s.pageNum >= p0 && s.pageNum <= p0 + 1);
    const candTexts = [fullSpanText];
    if (twoPageWin.length > 0 && twoPageWin.length < sb.segments.length) {
      candTexts.push(twoPageWin.map((s) => s.lines.join('\n').trim()).filter(Boolean).join('\n\n'));
    }

    let matched = null;
    for (const rawSeg of candTexts) {
      const excerpt = catDoanNguyenVan(rawSeg, 30, LOSSLESS_MAX_LEN);
      if (!excerpt) continue;
      const norm = chuanHoaKhopNguyenVan(excerpt);
      if (!norm) continue;
      if (kiemKhopCuaSoTrang(pages, checkPage, norm, checkEndPage)) {
        matched = {
          dieu: sb.dieu,
          khoan: sb.khoan,
          noi_dung: excerpt,
          ...(kind === 'docx' ? {} : { trang_pdf: p0, trang_dau: p0, trang_cuoi: pEnd }),
          ...(sb.parent_ref ? { parent_ref: sb.parent_ref } : {}),
        };
        break;
      }
    }
    if (matched) verified.push(matched);
  }

  return verified.length >= 2 ? verified : [];
}

function tinhSha256Tep(absPath) {
  return createHash('sha256').update(readFileSync(absPath)).digest('hex');
}

export function duDieuKienTrichDayDu(doc) {
  if (!doc || laTbTchq(doc)) return false;
  if (doc.xac_minh?.muc === 'NGUON_A') return true;
  return Array.isArray(doc.xac_minh?.dieu_khoan) && doc.xac_minh.dieu_khoan.length > 0;
}

/**
 * Trích toàn vẹn nguyên văn 1 khối Điều N xuyên tất cả các trang `[p0..pEnd]` (lossless, không cắt cụt 1.800 ký tự),
 * bảo đảm khớp nguyên văn qua `kiemKhopCuaSoTrang(pages, p0, ..., pEnd)`.
 */
export function trichKhoiDayDu(block, docData, maxLen = MAC_DINH_MAX_LEN) {
  const { pages, kind } = docData;
  const firstSeg = block.segments[0];
  const lastSeg = block.segments[block.segments.length - 1];
  if (!firstSeg || !lastSeg) return null;

  const p0 = firstSeg.pageNum;
  const pEnd = lastSeg.pageNum;
  const checkPage = kind === 'docx' ? null : p0;
  const checkEndPage = kind === 'docx' ? null : pEnd;
  const allSpanText = block.segments.map((s) => s.text).join('\n\n');
  const inWindow = kind === 'docx'
    ? block.segments
    : block.segments.filter((s) => s.pageNum >= p0 && s.pageNum <= p0 + 1);

  const candidatesText = [allSpanText];
  if (inWindow.length > 0 && inWindow.length < block.segments.length) {
    candidatesText.push(inWindow.map((s) => s.text).join('\n\n'));
  }
  candidatesText.push(firstSeg.text);

  const effMax = Math.max(maxLen || MAC_DINH_MAX_LEN, LOSSLESS_MAX_LEN);
  for (const rawSeg of candidatesText) {
    const excerpt = catDoanNguyenVan(rawSeg, MIN_DOAN_DAY_DU_KY_TU, effMax);
    if (!excerpt) continue;
    const norm = chuanHoaKhopNguyenVan(excerpt);
    if (!norm) continue;
    if (kiemKhopCuaSoTrang(pages, checkPage, norm, checkEndPage)) {
      return {
        dieu: block.dieu,
        noi_dung: excerpt,
        ...(kind === 'docx' ? {} : { trang_pdf: p0, trang_dau: p0, trang_cuoi: pEnd }),
        ...(block.parent_ref ? { parent_ref: block.parent_ref } : {}),
      };
    }
  }

  return trichDoanTuKhoi(block, docData);
}

function dinhDangMucJsonl(item, readRes, slug) {
  const isPdfSource = readRes.kind === 'pdf';
  const hasMatchedPdfSha = Boolean(item.sha256_pdf);
  const sha = hasMatchedPdfSha ? item.sha256_pdf : tinhSha256Tep(readRes.fileInfo.abs);
  const out = {
    dieu: item.dieu,
    ...(item.khoan != null ? { khoan: item.khoan } : {}),
    noi_dung: item.noi_dung,
  };
  if (isPdfSource || hasMatchedPdfSha) {
    if (item.trang_pdf != null) out.trang_pdf = item.trang_pdf;
    if (item.trang_dau != null) out.trang_dau = item.trang_dau;
    if (item.trang_cuoi != null) out.trang_cuoi = item.trang_cuoi;
  }
  if (item.parent_ref && slug) {
    out.parent_eid = `vb:${slug}:${item.parent_ref}`;
  }
  out.sha256_pdf = sha;
  return out;
}

export function trichDieuKhoanDayDuChoVanBan(
  doc,
  {
    root = ROOT,
    maxLen = MAC_DINH_MAX_LEN,
    write = false,
    coPdftotext = null,
    docPdf = null,
    coUnzip = null,
    docDocx = null,
  } = {},
) {
  const base = { slug: doc._slug, so_hieu: doc.so_hieu || null, file: doc._file };
  if (!duDieuKienTrichDayDu(doc)) {
    return { ...base, status: 'KHONG_DU_DIEU_KIEN' };
  }

  const allTv = layDanhSachToanVan(doc, root);
  const candidates = allTv
    .filter((f) => f.exists && !f.isWiki && uuTienNguonDoc(f) < 9)
    .sort((a, b) => uuTienNguonDoc(a) - uuTienNguonDoc(b));

  const outDir = join(root, 'data', 'dieu-khoan-day-du');
  const outPath = join(outDir, `${doc._slug}.dieu.jsonl`);

  if (candidates.length === 0) {
    return { ...base, status: 'THIEU_TOAN_VAN' };
  }

  const pdfToolReady = typeof docPdf === 'function'
    ? true
    : typeof coPdftotext === 'boolean'
      ? coPdftotext
      : phatHienCongCu('pdftotext', ['-v']);
  const unzipReady = typeof docDocx === 'function'
    ? true
    : typeof coUnzip === 'boolean'
      ? coUnzip
      : phatHienCongCu('unzip', ['-v']);
  const readOpts = { coPdftotext: pdfToolReady, docPdf, coUnzip: unzipReady, docDocx };
  const pdfFiles = candidates.filter((f) => f.ext === '.pdf');

  const docFailures = [];
  let chosenResult = null;

  for (const fileInfo of candidates) {
    const readRes = docMotTep(fileInfo, readOpts);
    if (!readRes.ok) {
      docFailures.push(readRes);
      continue;
    }
    const blocks = phanTichCacKhoiDieu(readRes.pages);
    const laSuaDoiGop = laVanBanSuaDoiGop(doc);
    const verified = [];
    for (const b of blocks) {
      const subItems = trichKhoanSuaDoiTuKhoi(b, readRes, maxLen, {
        allowWithoutRelation: false,
        splitGeneralLongArticle: true,
      });
      if (subItems.length >= 2) {
        verified.push(...subItems);
        continue;
      }
      if (laSuaDoiGop || b.dieu <= 3) {
        const subModOnly = trichKhoanSuaDoiTuKhoi(b, readRes, maxLen, {
          allowWithoutRelation: true,
          splitGeneralLongArticle: false,
        });
        if (subModOnly.length >= 2) {
          verified.push(...subModOnly);
          continue;
        }
      }
      const single = trichKhoiDayDu(b, readRes, maxLen);
      if (single) verified.push(single);
    }
    if (verified.length > 0) {
      chosenResult = { readRes, verified };
      break;
    }
    docFailures.push({ ok: false, code: 'KHONG_CO_CAU_TRUC_DIEU', file: fileInfo.rel });
  }

  if (!chosenResult) {
    if (write && existsSync(outPath)) unlinkSync(outPath);
    if (docFailures.some((f) => f.code === 'KHONG_CO_CAU_TRUC_DIEU')) {
      return { ...base, status: 'KHONG_CO_CAU_TRUC_DIEU', chi_tiet: docFailures };
    }
    if (docFailures.some((f) => f.code === 'PDF_BAN_SCAN_CAN_OCR')) {
      return { ...base, status: 'PDF_BAN_SCAN_CAN_OCR', chi_tiet: docFailures };
    }
    if (docFailures.some((f) => f.code === 'THIEU_PDFTOTEXT')) {
      return { ...base, status: 'THIEU_PDFTOTEXT', chi_tiet: docFailures };
    }
    return { ...base, status: 'LOI', chi_tiet: docFailures };
  }

  const withSha = ganShaPdfNeuKhop(chosenResult.verified, chosenResult.readRes, pdfFiles, readOpts)
    .sort((a, b) => a.dieu - b.dieu || (a.khoan ?? -1) - (b.khoan ?? -1))
    .map((it) => dinhDangMucJsonl(it, chosenResult.readRes, doc._slug));

  if (write) {
    mkdirSync(outDir, { recursive: true });
    const content = `${withSha.map((it) => JSON.stringify(it)).join('\n')}\n`;
    writeFileSync(outPath, content, 'utf8');
  }

  return {
    ...base,
    status: write ? 'DA_GHI' : 'DU_KIEN_TRICH',
    nguon_trich: chosenResult.readRes.fileInfo.rel,
    loai_nguon: chosenResult.readRes.kind,
    so_dieu_khoan: withSha.length,
    tep_xuat: `data/dieu-khoan-day-du/${doc._slug}.dieu.jsonl`,
  };
}

export function chayTrichDieuKhoanDayDu({
  root = ROOT,
  slugs = [],
  maxLen = MAC_DINH_MAX_LEN,
  write = false,
  coPdftotext = null,
  docPdf = null,
  coUnzip = null,
  docDocx = null,
} = {}) {
  const so = napSo(root);
  const bySlug = new Map(so.vanBan.map((d) => [d._slug, d]));
  const pdfToolReady = typeof docPdf === 'function'
    ? true
    : typeof coPdftotext === 'boolean'
      ? coPdftotext
      : phatHienCongCu('pdftotext', ['-v']);
  const unzipReady = typeof docDocx === 'function'
    ? true
    : typeof coUnzip === 'boolean'
      ? coUnzip
      : phatHienCongCu('unzip', ['-v']);

  let targets = [];
  const missingSlugs = [];
  if (slugs.length > 0) {
    for (const s of [...new Set(slugs)]) {
      const d = bySlug.get(s);
      if (!d) missingSlugs.push(s);
      else targets.push(d);
    }
  } else {
    targets = so.vanBan.filter(duDieuKienTrichDayDu);
  }

  const ketQua = [];
  for (const ms of missingSlugs) {
    ketQua.push({ slug: ms, so_hieu: null, file: null, status: 'KHONG_TIM_THAY_VAN_BAN' });
  }
  for (const d of targets) {
    ketQua.push(
      trichDieuKhoanDayDuChoVanBan(d, {
        root,
        maxLen,
        write,
        coPdftotext: pdfToolReady,
        docPdf,
        coUnzip: unzipReady,
        docDocx,
      }),
    );
  }

  const tongDieu = ketQua
    .filter((r) => r.status === 'DA_GHI' || r.status === 'DU_KIEN_TRICH')
    .reduce((n, r) => n + (r.so_dieu_khoan || 0), 0);
  const dem = (st) => ketQua.filter((r) => r.status === st).length;

  return {
    tong_xet: ketQua.length,
    da_trich: dem('DA_GHI') + dem('DU_KIEN_TRICH'),
    tong_dieu_khoan: tongDieu,
    khong_co_cau_truc_dieu: dem('KHONG_CO_CAU_TRUC_DIEU'),
    can_ocr: dem('PDF_BAN_SCAN_CAN_OCR'),
    thieu_toan_van: dem('THIEU_TOAN_VAN'),
    khong_du_dieu_kien: dem('KHONG_DU_DIEU_KIEN'),
    loi: dem('LOI') + dem('KHONG_TIM_THAY_VAN_BAN') + dem('THIEU_PDFTOTEXT'),
    write,
    max_len: maxLen,
    ket_qua: ketQua,
  };
}

export function parseArgs(argv) {
  const out = {
    slugs: [],
    write: false,
    dryRun: false,
    maxLen: MAC_DINH_MAX_LEN,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--slug' && argv[i + 1]) out.slugs.push(argv[++i].trim());
    else if (a.startsWith('--slug=')) out.slugs.push(a.slice('--slug='.length).trim());
    else if (a === '--slugs' && argv[i + 1]) {
      out.slugs.push(...argv[++i].split(',').map((x) => x.trim()).filter(Boolean));
    } else if (a.startsWith('--slugs=')) {
      out.slugs.push(...a.slice('--slugs='.length).split(',').map((x) => x.trim()).filter(Boolean));
    } else if (a === '--write') out.write = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--max-len' && argv[i + 1]) out.maxLen = Number(argv[++i]);
    else if (a.startsWith('--max-len=')) out.maxLen = Number(a.slice('--max-len='.length));
    else if (a === '--json') out.json = true;
    else if (a === '-h' || a === '--help') out.help = true;
  }
  if (out.dryRun) out.write = false;
  out.slugs = out.slugs.filter(Boolean);
  return out;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.error(
      'Cách dùng: node tools/trich-dieu-khoan-day-du.mjs [--write | --dry-run] [--slug <slug>] [--max-len 1800] [--json]',
    );
    process.exit(0);
  }
  if (!Number.isInteger(opts.maxLen) || opts.maxLen < 200) {
    console.error(`--max-len không hợp lệ: ${opts.maxLen}`);
    process.exit(2);
  }

  const res = chayTrichDieuKhoanDayDu({
    root: ROOT,
    slugs: opts.slugs,
    maxLen: opts.maxLen,
    write: opts.write,
  });

  if (opts.json) {
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
  } else {
    for (const item of res.ket_qua) {
      if (item.status === 'DA_GHI' || item.status === 'DU_KIEN_TRICH') {
        const tag = item.status === 'DU_KIEN_TRICH' ? '[dry-run]' : 'OK';
        console.log(`${tag} ${item.slug}: ${item.so_dieu_khoan} điều (${item.nguon_trich})`);
      }
    }
    console.log(
      `\nTổng xét: ${res.tong_xet} · Đã trích: ${res.da_trich} (${res.tong_dieu_khoan} điều) · Không có Điều N: ${res.khong_co_cau_truc_dieu} · Cần OCR: ${res.can_ocr} · Thiếu toàn văn: ${res.thieu_toan_van} · Lỗi: ${res.loi}`,
    );
  }

  const coLoiSlug = res.ket_qua.some((r) => r.status === 'KHONG_TIM_THAY_VAN_BAN' || r.status === 'LOI');
  process.exit(coLoiSlug ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

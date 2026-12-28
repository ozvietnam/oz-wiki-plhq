#!/usr/bin/env node
// Tự động trích xuất điều khoản nguyên văn (xac_minh.dieu_khoan) từ tệp toàn văn trên đĩa
// (.ocr.txt / .txt / .md, PDF lớp chữ qua `pdftotext`, hoặc .docx qua `unzip -p`)
// và tự kiểm chứng 100% bằng `chuanHoaKhopNguyenVan` trước khi ghi YAML.
//
//   node tools/trich-dieu-khoan.mjs (--slugs a,b,c | --slug <slug> | --all-ready) [--max-clauses 10] [--force] [--dry-run] [--json]
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { chuanHoaKhopNguyenVan } from './kiem-tra-dieu-khoan.mjs';
import { napSo, ROOT } from './lib/registry.mjs';

export const MAC_DINH_MAX_CLAUSES = 10;
const GIOI_HAN_GIU_DU = 12;
const MIN_DOAN_KY_TU = 100;
const MAX_DOAN_KY_TU = 450;
const MIN_KHOI_KY_TU = 40;
const NGUONG_KY_TU_LOP_CHU = 50;
const MAX_BUFFER = 64 * 1024 * 1024;

const RE_CONG_BAO_HEADER_DAU = /^(?:[ \t]*\r?\n)*(?:[ \t]*\d{1,4}[ \t]*(?:\r?\n)+){0,2}[ \t]*CÔNG BÁO\/Số[^\r\n]*(?:(?:\r?\n)+[ \t]*\d{1,4}[ \t]*(?=\r?\n|$)){0,2}/i;
const RE_CONG_BAO_HEADER_LINE = /^(?:[ \t]*\d{1,4}[ \t]*(?:\r?\n)+){0,2}[ \t]*CÔNG BÁO\/Số[^\r\n]*(?:(?:\r?\n)+[ \t]*\d{1,4}[ \t]*(?=\r?\n|$)){0,2}/gim;
const RE_CHU_KY_SO_LINE = /^(?:Ký bởi|Cơ quan|Ngày ký)\s*:/i;
const RE_PHAN_LINE = /^\s*PHẦN\s+(?:THỨ\s+[A-ZĐÀ-Ỹ]+|[IVXLCDM]+)(?:\s*$|\s+[^.;])/u;
const RE_CHUONG_LINE = /^\s*Chương\s+([IVXLCDM]+|\d+)(?:\s*$|\s+[A-ZĐÀ-Ỹ]|\s*[:.–-])/u;
const RE_MUC_LINE = /^\s*(?:Tiểu\s+mục|Mục)\s+(\d+|[IVXLCDM]+)(?:\s*$|\s*[:.–-]|\s+[A-ZĐÀ-Ỹ])/u;
const RE_DIEU_LINE = /^\s*[ĐÐ]iều\s+(\d+)([a-zđ])?(?:\s*[.:–-](?:(\d{1,3})(?=\s|$|\p{L}|\(|\[)|(?=\s|$|\p{L}))|\s*$)/iu;
const RE_DIEU_OCR_SEQUENTIAL = /^\s*[_“"«'*\-.\s¡]*[ĐÐD][iìíỉĩị]?[eêéèẻẽẹếềểễệ]u\s+(\d+)([a-zđ])?(?:\s*[.:–-](?:(\d{1,3})(?=\s|$|\p{L}|\(|\[)|(?=\s|$|\p{L}))|\s*,\s+(?=\p{Lu}))/iu;
const RE_DIEU_KHONG_CHAM_TUAN_TU = /^\s*[ĐÐdđ]iều\s+(\d+)([a-zđ])?\s+(?!(?:Thông\s+tư|Nghị\s+định|Luật|Quyết\s+định|Pháp\s+lệnh|Hiến\s+pháp|Bộ\s+luật|Nghị\s+quyết|Lệnh|này|trên|dưới|sau\s+đây)\b)\p{Lu}/u;
const RE_MUC_LUC_DOTS = /(?:\.{3,}|…+|(?:\.\s+){3,})\s*\d+\s*$/;
const RE_CUOI_VAN_BAN = /^\s*(?:[`*\-_|.]*\s*N[oơ]i nhận\s*:|(?:(?:[`*\-_|.]*\s*N[oơi]i(?:\s+\S+){1,3})\s+)?TM\.\s*(?:CH[IÍ]NH PH[UỦ]|ỦY BAN|QUỐC HỘI)(?![\p{L}\p{N}_])|KT\.\s*(?:THỦ TƯỚNG|BỘ TRƯỞNG|CHỦ TỊCH)(?![\p{L}\p{N}_])|TL\.\s*BỘ TRƯỞNG(?![\p{L}\p{N}_])|PH[ỤU]\s+L[ỤU]C(?:\s+(?:SỐ\s+)?[IVXLCD\d]+(?:\.\d+)*)?(?:\s*\((?:được|bị)\s+bãi\s+bỏ\))?\s*(?:(?:[:–-]|\.(?=\s|$))\s*.*)?$)/iu;
const RE_DAU_KY_KET_THUC = /^\s*(?:[`*\-_|.]*\s*N[oơ]i nhận\s*:|(?:(?:[`*\-_|.]*\s*N[oơi]i(?:\s+\S+){1,3})\s+)?TM\.\s*(?:CH[IÍ]NH PH[UỦ]|ỦY BAN|QUỐC HỘI)(?![\p{L}\p{N}_])|KT\.\s*(?:THỦ TƯỚNG|BỘ TRƯỞNG|CHỦ TỊCH)(?![\p{L}\p{N}_])|TL\.\s*BỘ TRƯỞNG(?![\p{L}\p{N}_]))/iu;
// Quốc hiệu mở đầu một quy chuẩn/văn bản đính kèm tách biệt sau khi phần Điều của Thông tư gốc đã trích đủ.
const RE_QUOC_HIEU_DINH_KEM = /^\s*CỘNG\s+(?:H[ÒO]A|HO[ÀA])\s+XÃ\s+HỘI\s+CHỦ\s+NGHĨA\s+VIỆT\s+NAM\s*$/u;
// Tiêu đề quy trình / quy chế ban hành kèm theo Quyết định (chữ in hoa đứng riêng).
const RE_QUY_TRINH_DINH_KEM_HEADER = /^\s*(?:QUY\s+TR[ÌI]NH|QUY\s+CH[ẾE])\s*$/u;
const RE_DUNG_QUY_TRINH_DINH_KEM = /^\s*(?:(?:PH[ỤU]\s+|['`\u2018\u2019]\s*)L[ỤU]C(?:\s+(?:SỐ\s+)?[IVXLCD\d]+)?(?:\s*\((?:được|bị)\s+bãi\s+bỏ\))?(?:\s*[:.–-].*)?|DANH\s+MỤC\s+CÁC\s+BIỂU\s+MẪU(?:\s|$)|MẪU\s+SỐ\s+\d+(?:\s*[:.–-].*)?|QCVN\b.*)$/iu;
const RE_THAM_CHIEU_NOI_TIEP = /(?:\b(?:tại|theo|của|trong|với|và|hoặc|các|như)\s*|\b(?:[Đđ]iều|khoản|điểm|mục|chương|phần)\s+\d+[a-zđ]?(?:\s*,\s*(?:(?:[Đđ]iều|khoản)\s+)?\d+[a-zđ]?)*)\s*$/iu;
const RE_DONG_DAN_CHIEU_MUC_CHUONG = /(?:^\s*(?:Tiểu\s+mục|Mục)\s+(?:\d+|[IVXLCDM]+)\s+Chương\b|\b(?:Nghị\s+định|Thông\s+tư|Luật|Bộ\s+luật|Quyết\s+định|Pháp\s+lệnh|Nghị\s+quyết)\s+(?:số\s+\d|này\b|\d{1,4}\/\d{4})|\b(?:khoản|điểm|[đd]iều)\s+\d+|\bngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4})/iu;
const RE_MO_TRICH_DAN = /như sau\s*:\s*$/iu;

export function phatHienCongCu(bin, args = ['-v']) {
  try {
    const r = spawnSync(bin, args, { encoding: 'utf8' });
    return !r.error && (r.status === 0 || r.status === 1 || String(`${r.stdout || ''}${r.stderr || ''}`).length > 0);
  } catch {
    return false;
  }
}

export function tachTrang(rawText) {
  const pages = String(rawText ?? '').split('\f');
  if (pages.length > 1 && pages[pages.length - 1] === '') pages.pop();
  return pages;
}

export function stripCongBaoHeaderFooter(pageText) {
  const lines = String(pageText ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const kept = [];
  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i].trim();
    if ((i <= 4 || i >= lines.length - 4) && /^CÔNG BÁO\/Số\s+\d+/i.test(t)) continue;
    if (RE_CHU_KY_SO_LINE.test(t)) continue;
    if (/^\d{1,4}$/.test(t)) {
      const nearCongBao = lines
        .slice(Math.max(0, i - 3), Math.min(lines.length, i + 4))
        .some((l) => /^CÔNG BÁO\/Số\s+\d+/i.test(l.trim()));
      const atOuterPageMargin = lines.length >= 8 && (i === 0 || i === lines.length - 1);
      if (nearCongBao || atOuterPageMargin) continue;
    }
    kept.push(lines[i]);
  }
  return kept.join('\n').trim();
}

export function compactAlnumNfc(text) {
  return String(text ?? '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();
}

export function boHeaderCongBao(text) {
  return stripCongBaoHeaderFooter(
    String(text ?? '')
      .replace(RE_CONG_BAO_HEADER_DAU, '')
      .replace(RE_CONG_BAO_HEADER_LINE, ''),
  );
}

function giaiMaXmlEntities(s) {
  return String(s ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const code = parseInt(h, 16);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&');
}

export function trichDoanTuDocxXml(xml) {
  const paragraphs = [];
  for (const m of String(xml ?? '').matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const inner = m[1]
      .replace(/<w:tab\b[^>]*\/>/g, ' ')
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
      .replace(/<[^>]+>/g, '');
    const cleaned = giaiMaXmlEntities(inner).replace(/[ \t]+/g, ' ').trim();
    if (cleaned) paragraphs.push(cleaned);
  }
  return paragraphs.join('\n');
}

export function layDanhSachToanVan(d, root = ROOT) {
  const raw = d?.toan_van;
  const list = Array.isArray(raw) ? raw : raw != null ? [raw] : [];
  const out = [];
  for (const entry of list) {
    const rel = typeof entry === 'string'
      ? entry.trim()
      : entry && typeof entry === 'object' && typeof (entry.tep || entry.path) === 'string'
        ? String(entry.tep || entry.path).trim()
        : '';
    if (!rel || rel === 'chua_co') continue;
    const abs = isAbsolute(rel) ? rel : join(root, rel);
    const normRel = rel.replace(/\\/g, '/').replace(/^\.\//, '');
    out.push({
      rel: normRel,
      abs,
      ext: extname(normRel).toLowerCase(),
      isOcrTxt: /\.ocr\.txt$/i.test(normRel),
      isWiki: /^wiki\/(?:sources|concepts|summary)\//i.test(normRel),
      exists: existsSync(abs),
    });
  }
  return out;
}

export function uuTienNguonDoc(fileInfo) {
  if (fileInfo.isOcrTxt) return 0;
  if (fileInfo.ext === '.txt') return 1;
  if (fileInfo.ext === '.md' && !fileInfo.isWiki) return 2;
  if (fileInfo.ext === '.pdf') return 3;
  if (fileInfo.ext === '.docx') return 4;
  if (fileInfo.ext === '.doc') return 5;
  return 9;
}

function tinhSha256(absPath) {
  return createHash('sha256').update(readFileSync(absPath)).digest('hex');
}

function laPdfBanScan(out, pages) {
  const trimmed = String(out ?? '').trim();
  if (trimmed.length < NGUONG_KY_TU_LOP_CHU) return true;
  if (trimmed.length < 500 && /(?:Ký bởi:|Ngày ký:|Thời gian ký:|SAO Y;)/i.test(trimmed)) {
    const nonEmptyPages = pages.filter((p) => p.trim().length > 0).length;
    if (nonEmptyPages <= 1) return true;
  }
  return false;
}

function tachDongAoChoVanBanMotDong(raw) {
  return String(raw ?? '')
    .replace(/([.;!?:"”»)]|\p{Lu}{2,})\s+(Chương\s+[IVXLCDM]+\b)/gu, '$1\n$2')
    .replace(/([.;!?:"”»)]|\.\s*\d{1,3}|\p{Lu}{2,})\s+([ĐÐ]iều\s+\d+[a-zđ]?(?:\s*[.:–-]|\b))/gu, '$1\n$2');
}

function lamSachRacVanBanWeb(raw) {
  return String(raw ?? '')
    .replace(/\r?\n[ \t]*Tên văn bản\s*:[\s\S]*?\bLoại văn bản\s*:[\s\S]*?(?:INCLUDEPICTURE\b[^\n]*|\s*$)/g, '')
    .replace(/[ \t]*INCLUDEPICTURE\s+"[^"]*"(?:\s*\\\*[^\n]*)?/g, '');
}

export function docMotTep(fileInfo, { coPdftotext, docPdf, coUnzip, docDocx, coTextutil = null, coAntiword = null, docDoc = null } = {}) {
  if (fileInfo.ext === '.txt' || fileInfo.ext === '.md') {
    let raw = lamSachRacVanBanWeb(readFileSync(fileInfo.abs, 'utf8'));
    let pages = tachTrang(raw);
    if (!fileInfo.isOcrTxt && pages.length === 1 && raw.length > 2000 && raw.split(/\r?\n/).length < 15) {
      raw = tachDongAoChoVanBanMotDong(raw);
      pages = tachTrang(raw);
    }
    return { ok: true, kind: fileInfo.isOcrTxt ? 'ocr_txt' : 'text', fileInfo, raw, pages };
  }
  if (fileInfo.ext === '.pdf') {
    if (!coPdftotext) {
      return { ok: false, code: 'THIEU_PDFTOTEXT', err: `thiếu pdftotext để đọc ${fileInfo.rel}` };
    }
    let out = '';
    if (typeof docPdf === 'function') {
      out = String(docPdf(fileInfo.abs) ?? '');
    } else {
      const r = spawnSync('pdftotext', [fileInfo.abs, '-'], {
        encoding: 'utf8',
        maxBuffer: MAX_BUFFER,
      });
      if (r.error || r.status !== 0) {
        const detail = r.error?.message || r.stderr?.trim() || `exit ${r.status}`;
        return { ok: false, code: 'LOI_DOC_PDF', err: `pdftotext lỗi với ${fileInfo.rel}: ${detail}` };
      }
      out = r.stdout || '';
    }
    const pages = tachTrang(out);
    if (laPdfBanScan(out, pages)) {
      return { ok: false, code: 'PDF_BAN_SCAN_CAN_OCR', err: `${fileInfo.rel} là PDF bản scan cần OCR` };
    }
    return { ok: true, kind: 'pdf', fileInfo, raw: out, pages, sha256: tinhSha256(fileInfo.abs) };
  }
  if (fileInfo.ext === '.docx') {
    if (typeof docDocx === 'function') {
      const text = String(docDocx(fileInfo.abs) ?? '');
      return { ok: true, kind: 'docx', fileInfo, raw: text, pages: [text] };
    }
    let xmlContent = '';
    let success = false;
    if (coUnzip) {
      const r = spawnSync('unzip', ['-p', fileInfo.abs, 'word/document.xml'], {
        encoding: 'utf8',
        maxBuffer: MAX_BUFFER,
      });
      if (!r.error && r.status === 0) {
        xmlContent = r.stdout || '';
        success = true;
      }
    }
    if (!success) {
      const py = `
import sys, zipfile
try:
    with zipfile.ZipFile(sys.argv[1], 'r') as zf:
        sys.stdout.write(zf.read('word/document.xml').decode('utf-8', errors='ignore'))
except Exception as e:
    sys.exit(1)
`;
      const r = spawnSync('python3', ['-I', '-c', py, fileInfo.abs], {
        encoding: 'utf8',
        maxBuffer: MAX_BUFFER,
      });
      if (!r.error && r.status === 0) {
        xmlContent = r.stdout || '';
        success = true;
      }
    }
    if (!success) {
      return { ok: false, code: 'THIEU_UNZIP', err: `thiếu unzip (và python zipfile lỗi) để đọc ${fileInfo.rel}` };
    }
    const text = trichDoanTuDocxXml(xmlContent);
    return { ok: true, kind: 'docx', fileInfo, raw: text, pages: [text] };
  }
  if (fileInfo.ext === '.doc') {
    let rawDoc = '';
    let success = false;
    if (typeof docDoc === 'function') {
      rawDoc = String(docDoc(fileInfo.abs) ?? '');
      success = true;
    } else {
      const textutilReady = typeof coTextutil === 'boolean' ? coTextutil : phatHienCongCu('textutil', ['-help']);
      if (textutilReady) {
        const r = spawnSync('textutil', ['-convert', 'txt', '-stdout', fileInfo.abs], {
          encoding: 'utf8',
          maxBuffer: MAX_BUFFER,
        });
        if (!r.error && r.status === 0 && (r.stdout || '').trim().length >= MIN_KHOI_KY_TU) {
          rawDoc = r.stdout || '';
          success = true;
        }
      }
      if (!success) {
        const antiwordReady = typeof coAntiword === 'boolean' ? coAntiword : phatHienCongCu('antiword', ['-h']);
        if (antiwordReady) {
          const r = spawnSync('antiword', [fileInfo.abs], {
            encoding: 'utf8',
            maxBuffer: MAX_BUFFER,
          });
          if (!r.error && r.status === 0 && (r.stdout || '').trim().length >= MIN_KHOI_KY_TU) {
            rawDoc = r.stdout || '';
            success = true;
          }
        }
      }
    }
    if (!success) {
      return { ok: false, code: 'THIEU_CONG_CU_DOC', err: `thiếu textutil/antiword để đọc ${fileInfo.rel}` };
    }
    const text = lamSachRacVanBanWeb(rawDoc.replace(/[\u2028\u2029]/g, '\n').replace(/\u00a0/g, ' '));
    return { ok: true, kind: 'doc', fileInfo, raw: text, pages: [text] };
  }
  return { ok: false, code: 'DINH_DANG_CHUA_HO_TRO', err: `định dạng ${fileInfo.ext || fileInfo.rel} chưa hỗ trợ` };
}

function timRanhGioiKetThucCau(text, maxLen) {
  const slice = text.slice(0, maxLen);
  let best = -1;
  for (let i = 0; i < slice.length; i += 1) {
    const ch = slice[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    const next = slice[i + 1];
    if (next !== undefined && !/\s/.test(next)) continue;
    const before = slice.slice(Math.max(0, i - 20), i);
    if (/\b(?:Điều|Khoản|Mục|Chương|Điểm)\s*\d+[a-zđ]?$/iu.test(before)) continue;
    if (/(?:^|[.;:\s])\d{1,2}$/.test(before)) continue;
    if (i + 1 >= MIN_DOAN_KY_TU) best = i + 1;
  }
  if (best >= MIN_DOAN_KY_TU) return best;

  for (let i = slice.length - 1; i >= MIN_DOAN_KY_TU - 1; i -= 1) {
    if (slice[i] === ';' && (slice[i + 1] === undefined || /\s/.test(slice[i + 1]))) {
      return i + 1;
    }
  }

  for (let i = slice.length - 1; i >= MIN_DOAN_KY_TU; i -= 1) {
    if (/\s/.test(slice[i])) return i;
  }
  return maxLen;
}

/**
 * Làm sạch khoảng trắng từ nguyên văn 1 trang và cắt gọn tại cuối câu/đoạn trong [100..450] ký tự.
 * Không xóa/thay thế chữ hay dấu giữa câu để bảo đảm khớp 100% `chuanHoaKhopNguyenVan`.
 */
export function catDoanNguyenVan(rawSegment, minLen = MIN_DOAN_KY_TU, maxLen = MAX_DOAN_KY_TU) {
  const paras = String(rawSegment ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (paras.length === 0) return '';

  const full = paras.join(' ');
  if (full.length <= maxLen) return full;

  // Ưu tiên chọn ranh giới đoạn (\n\n) gần nhất nằm trong [minLen..maxLen].
  let acc = '';
  let bestParaEnd = '';
  for (const p of paras) {
    const cand = acc ? `${acc} ${p}` : p;
    if (cand.length > maxLen) break;
    acc = cand;
    if (cand.length >= minLen) bestParaEnd = cand;
  }
  if (bestParaEnd.length >= minLen) return bestParaEnd;

  const cutIdx = timRanhGioiKetThucCau(full, maxLen);
  let trimmed = full.slice(0, cutIdx).trim();
  const withoutDanglingMarker = trimmed.replace(/\s+(?:\d{1,2}\.|[a-zđ]\))$/iu, '').trim();
  if (withoutDanglingMarker.length >= minLen) trimmed = withoutDanglingMarker;
  return trimmed;
}

/**
 * Bóc các khối `Điều <N>[.:–-]` theo từng trang, loại header Công báo, dòng mục lục, tham chiếu < 40 ký tự
 * và bỏ qua điều có hậu tố chữ cái (vd `Điều 31a`).
 */
export function phanTichCacKhoiDieu(pages) {
  const blocks = [];
  let cur = null;
  let daKetThucPhanQuyPham = false;
  let waitingAttachedQuyTrinh = false;
  let inAttachedQuyTrinh = false;
  let maxDieuSeen = 0;
  let quoteDepth = 0;
  let currentPhan = null;
  let currentChuong = null;
  let currentMuc = null;

  const taoParentEid = () => {
    const prefix = inAttachedQuyTrinh ? 'qt:' : '';
    if (currentMuc) return `${prefix}${currentMuc}`;
    if (currentChuong) return `${prefix}chp:${currentChuong.toLowerCase()}`;
    if (currentPhan) return `${prefix}part:${currentPhan.toLowerCase()}`;
    return inAttachedQuyTrinh ? 'qt' : null;
  };

  const capNhatQuote = (text) => {
    for (const ch of text) {
      if (ch === '“') quoteDepth += 1;
      else if (ch === '”' && quoteDepth > 0) quoteDepth -= 1;
    }
  };

  const dongKhoi = () => {
    if (!cur) return;
    const totalLen = cur.segments
      .map((s) => s.lines.join(' ').replace(/\s+/g, ' ').trim())
      .join(' ')
      .trim().length;
    if (!cur.skip && totalLen >= MIN_KHOI_KY_TU) {
      const cleanSegs = cur.segments
        .map((s) => ({ pageNum: s.pageNum, text: s.lines.join('\n').trim() }))
        .filter((s) => s.text.length > 0);
      if (cleanSegs.length > 0) {
        blocks.push({
          dieu: cur.dieu,
          ...(cur.phan ? { phan: cur.phan } : {}),
          trang_dau: cleanSegs[0].pageNum,
          trang_cuoi: cleanSegs[cleanSegs.length - 1].pageNum,
          ...(cur.parent_ref ? { parent_ref: cur.parent_ref } : {}),
          segments: cleanSegs,
        });
      }
      if (cur.dieu > maxDieuSeen) maxDieuSeen = cur.dieu;
    }
    cur = null;
  };

  const cleanedPageLines = pages.map((page) => boHeaderCongBao(page).replace(/\r\n?/g, '\n').split('\n'));

  // Kiểm tra quoteDepth > 0 có thực sự đóng ngoặc trong đoạn mẫu trích dẫn kế tiếp hay chỉ là lỗi OCR sót dấu mở.
  const coDongNgoacTrongTamQuet = (startPageIdx, startLineIdx, startDepth) => {
    if (startDepth <= 0) return false;
    let d = startDepth;
    let scannedNonEmpty = 0;
    for (let pi = startPageIdx; pi < cleanedPageLines.length && scannedNonEmpty < 60; pi += 1) {
      const pLines = cleanedPageLines[pi];
      const liStart = pi === startPageIdx ? startLineIdx + 1 : 0;
      for (let li = liStart; li < pLines.length && scannedNonEmpty < 60; li += 1) {
        const t = pLines[li].trim();
        if (!t) continue;
        scannedNonEmpty += 1;
        for (const ch of t) {
          if (ch === '“') d += 1;
          else if (ch === '”' && d > 0) {
            d -= 1;
            if (d === 0) return true;
          }
        }
        if (/^\s*PHỤ\s+LỤC(?:\s+(?:SỐ\s+)?[IVXLCD\d]+)?(?:\s*\((?:được|bị)\s+bãi\s+bỏ\))?\s*(?:[:.–-]|$)/iu.test(t)) {
          return false;
        }
      }
    }
    return false;
  };

  for (let pIdx = 0; pIdx < cleanedPageLines.length; pIdx += 1) {
    const pageNum = pIdx + 1;
    const lines = cleanedPageLines[pIdx];
    const recentNonEmptyLines = [];
    const pushRecentLine = (s) => {
      recentNonEmptyLines.push(s);
      if (recentNonEmptyLines.length > 3) recentNonEmptyLines.shift();
    };

    for (let lIdx = 0; lIdx < lines.length; lIdx += 1) {
      const line = lines[lIdx];
      const trimmed = line.trim();
      if (!trimmed) {
        if (cur && !cur.skip) {
          const seg = cur.segments[cur.segments.length - 1];
          if (seg && seg.pageNum === pageNum && seg.lines[seg.lines.length - 1] !== '') {
            seg.lines.push('');
          }
        }
        continue;
      }

      if (waitingAttachedQuyTrinh) {
        if (RE_DUNG_QUY_TRINH_DINH_KEM.test(trimmed)) {
          daKetThucPhanQuyPham = true;
          waitingAttachedQuyTrinh = false;
          break;
        }
        if (RE_QUY_TRINH_DINH_KEM_HEADER.test(trimmed)) {
          waitingAttachedQuyTrinh = false;
          inAttachedQuyTrinh = true;
          maxDieuSeen = 0;
          quoteDepth = 0;
          currentPhan = null;
          currentChuong = null;
          currentMuc = null;
          cur = null;
          recentNonEmptyLines.length = 0;
        }
        continue;
      }

      const isStopLine = (blocks.length >= 1 && RE_CUOI_VAN_BAN.test(trimmed))
        || RE_DAU_KY_KET_THUC.test(trimmed)
        || (inAttachedQuyTrinh && RE_DUNG_QUY_TRINH_DINH_KEM.test(trimmed))
        || (blocks.length >= 2 && RE_QUOC_HIEU_DINH_KEM.test(trimmed));
      if (isStopLine && (quoteDepth === 0 || !cur || cur.skip || !coDongNgoacTrongTamQuet(pIdx, lIdx, quoteDepth))) {
        dongKhoi();
        const isQuyetDinhBanHanhQuyTrinh = !inAttachedQuyTrinh
          && !/^\s*PHỤ\s+LỤC(?:\s+[IVXLCD\d]+)?\b/iu.test(trimmed)
          && !RE_DUNG_QUY_TRINH_DINH_KEM.test(trimmed)
          && blocks.length >= 1
          && blocks.length <= 5
          && blocks.some((b) => /(?:ban\s+hành|kèm\s+theo)[\s\S]{0,120}\b(?:quy\s+tr[ìi]nh|quy\s+ch[ếe])\b/iu.test(b.segments.map((s) => s.text).join(' ')));
        if (isQuyetDinhBanHanhQuyTrinh) {
          waitingAttachedQuyTrinh = true;
          quoteDepth = 0;
          continue;
        }
        daKetThucPhanQuyPham = true;
        break;
      }

      const prevNonEmptyLine = recentNonEmptyLines[recentNonEmptyLines.length - 1] || '';
      const isTocLine = RE_MUC_LUC_DOTS.test(trimmed);
      const isWrappedRef = RE_THAM_CHIEU_NOI_TIEP.test(prevNonEmptyLine);

      // Mở chương/phần đầu tiên ngoài trích dẫn "như sau:" → xả quoteDepth rò rỉ từ lỗi OCR phần mở đầu.
      if (blocks.length === 0 && !cur && quoteDepth > 0 && !RE_MO_TRICH_DAN.test(prevNonEmptyLine)) {
        if (RE_CHUONG_LINE.test(trimmed) || RE_PHAN_LINE.test(trimmed) || /^\s*[ĐÐ]iều\s+1\b/iu.test(trimmed)) {
          quoteDepth = 0;
        }
      }

      // Đóng ngay Điều đang mở khi gặp tiêu đề cấp trên (PHẦN / Chương / Mục) ngoài ngoặc kép để tránh dính đuôi Điều trước.
      if (quoteDepth === 0 && !isTocLine && !isWrappedRef && !RE_DONG_DAN_CHIEU_MUC_CHUONG.test(trimmed)) {
        const mChuong = trimmed.match(RE_CHUONG_LINE);
        if (mChuong) {
          dongKhoi();
          currentChuong = mChuong[1];
          currentMuc = null;
          capNhatQuote(trimmed);
          pushRecentLine(trimmed);
          continue;
        }
        const mMuc = trimmed.match(RE_MUC_LINE);
        if (mMuc) {
          dongKhoi();
          currentMuc = `sec:${mMuc[1].toLowerCase()}`;
          capNhatQuote(trimmed);
          pushRecentLine(trimmed);
          continue;
        }
        if (RE_PHAN_LINE.test(trimmed)) {
          dongKhoi();
          const pm = trimmed.match(/\b([IVXLCDM]+|\p{L}+)$/iu);
          currentPhan = pm ? pm[1] : 'p';
          currentChuong = null;
          currentMuc = null;
          capNhatQuote(trimmed);
          pushRecentLine(trimmed);
          continue;
        }
      }

      const currentActiveDieu = Math.max(maxDieuSeen, cur && !cur.skip ? cur.dieu : 0);
      let mChuan = line.match(RE_DIEU_LINE);
      if (
        mChuan
        && currentActiveDieu >= 1
        && Number(mChuan[1]) > currentActiveDieu + 3
        && !mChuan[2]
        && !mChuan[3]
        && quoteDepth === 0
        && !isWrappedRef
        && !isTocLine
        && !RE_MO_TRICH_DAN.test(prevNonEmptyLine)
        && /^\s*[ĐÐ]iều\s+\d+\s*\./iu.test(line)
      ) {
        const expectedStr = String(currentActiveDieu + 1);
        const rawDigits = String(mChuan[1]);
        if (rawDigits.length > expectedStr.length && rawDigits.startsWith(expectedStr)) {
          const fnStr = rawDigits.slice(expectedStr.length);
          const fnNum = Number(fnStr);
          if (fnStr.length <= 3 && fnNum >= 1 && fnNum <= 300) {
            mChuan = [mChuan[0], expectedStr, '', fnStr];
          }
        }
      }
      const mOcr = !mChuan && !RE_MO_TRICH_DAN.test(prevNonEmptyLine) ? line.match(RE_DIEU_OCR_SEQUENTIAL) : null;
      const mNoDot = !mChuan && !mOcr && quoteDepth === 0 && !isWrappedRef && !RE_MO_TRICH_DAN.test(prevNonEmptyLine)
        ? line.match(RE_DIEU_KHONG_CHAM_TUAN_TU)
        : null;
      const m = mChuan
        || (mOcr && Number(mOcr[1]) === currentActiveDieu + 1 ? mOcr : null)
        || (mNoDot && Number(mNoDot[1]) === currentActiveDieu + 1 ? mNoDot : null);
      if (m) {
        const dieuNum = Number(m[1]);
        const suffix = m[2] || '';
        const footnoteSuffix = m[3] || '';
        const isToc = isTocLine;
        const isWrappedCitation = isWrappedRef;
        const isSequentialNext = dieuNum === currentActiveDieu + 1;
        const isFootnoteAllowed = !footnoteSuffix || isSequentialNext;
        const startsWithOpenQuote = /^[“"«]/u.test(trimmed);
        const isFirstMainDieuAfterPreamble = currentActiveDieu === 0 && dieuNum === 1 && quoteDepth === 0 && !startsWithOpenQuote;
        const isOcrSequential = Boolean(!mChuan && (mOcr || mNoDot) && isSequentialNext && !(startsWithOpenQuote && suffix));
        const isQuotedBlock = !isFirstMainDieuAfterPreamble && !isOcrSequential && (
          (startsWithOpenQuote && Boolean(suffix))
          || (RE_MO_TRICH_DAN.test(prevNonEmptyLine) && !isSequentialNext)
          || (quoteDepth > 0 && !isSequentialNext)
        );
        const isBackwardDieu = currentActiveDieu > 0 && (suffix ? dieuNum < currentActiveDieu : dieuNum <= currentActiveDieu);
        const isLargeForwardJump = currentActiveDieu > 0 && dieuNum > currentActiveDieu + 3;

        if (
          isFootnoteAllowed
          && !isToc
          && !isWrappedCitation
          && !isQuotedBlock
          && !isBackwardDieu
          && !isLargeForwardJump
          && Number.isInteger(dieuNum)
          && dieuNum >= 1
        ) {
          if (quoteDepth > 0 && isSequentialNext) quoteDepth = 0;
          dongKhoi();
          cur = {
            dieu: dieuNum,
            skip: Boolean(suffix),
            ...(inAttachedQuyTrinh ? { phan: 'quy-trinh' } : {}),
            parent_ref: taoParentEid(),
            segments: [{ pageNum, lines: [trimmed] }],
          };
          const headerForQuote = mOcr && !isQuotedBlock ? trimmed.replace(/^\s*[“"«]+/u, '') : trimmed;
          capNhatQuote(headerForQuote);
          recentNonEmptyLines.length = 0;
          pushRecentLine(trimmed);
          continue;
        }
      }

      if (cur && !cur.skip) {
        let seg = cur.segments[cur.segments.length - 1];
        if (!seg || seg.pageNum !== pageNum) {
          seg = { pageNum, lines: [] };
          cur.segments.push(seg);
        }
        seg.lines.push(trimmed);
      }
      capNhatQuote(trimmed);
      pushRecentLine(trimmed);
    }

    if (daKetThucPhanQuyPham) break;
  }
  dongKhoi();

  // Loại trùng lặp (nếu có) và bảo đảm mỗi khối >= 40 ký tự.
  const seen = new Set();
  const out = [];
  for (const b of blocks) {
    const flat = b.segments.map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();
    if (flat.length < MIN_KHOI_KY_TU) continue;
    const dedupKey = `${b.phan ?? ''}:${b.dieu}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    out.push(b);
  }
  return out;
}

export function kiemKhopCuaSoTrang(pages, trangPdf, normNoiDung, trangCuoi = null) {
  const compactNeedle = compactAlnumNfc(normNoiDung);
  const khopText = (slice) => {
    if (chuanHoaKhopNguyenVan(slice).includes(normNoiDung)) return true;
    return Boolean(compactNeedle) && compactAlnumNfc(slice).includes(compactNeedle);
  };
  if (trangPdf == null) {
    const full = pages.join('\n');
    if (khopText(full)) return true;
    const cleanFull = pages.map(boHeaderCongBao).join('\n');
    return khopText(cleanFull);
  }
  const p = trangPdf;
  const pEnd = Number.isInteger(trangCuoi) && trangCuoi >= p ? trangCuoi : p;
  if (p < 1 || p > pages.length) return false;
  const start = Math.max(0, p - 2);
  const end = Math.min(pages.length, pEnd + 1);
  const slice = pages.slice(start, end).join('\n');
  if (khopText(slice)) return true;
  const cleanSlice = pages.slice(start, end).map(boHeaderCongBao).join('\n');
  return khopText(cleanSlice);
}

export function trichDoanTuKhoi(block, docData) {
  const { pages, kind } = docData;
  const noPage = kind === 'docx' || kind === 'doc';
  const candidates = [];
  for (const seg of block.segments) {
    const excerpt = catDoanNguyenVan(seg.text);
    if (!excerpt) continue;
    const norm = chuanHoaKhopNguyenVan(excerpt);
    if (!norm) continue;
    const pageOk = noPage
      ? kiemKhopCuaSoTrang(pages, null, norm)
      : kiemKhopCuaSoTrang(pages, seg.pageNum, norm);
    if (!pageOk) continue;
    candidates.push({
      dieu: block.dieu,
      noi_dung: excerpt,
      ...(noPage ? {} : { trang_pdf: seg.pageNum }),
      _len: excerpt.length,
    });
  }
  if (candidates.length === 0) return null;

  const first = candidates[0];
  const preferred = (first._len >= 70 && /^\s*[ĐÐ]iều\s+\d+/iu.test(first.noi_dung) && /[.;!?]\s*$/.test(first.noi_dung))
    ? first
    : candidates.find((c) => c._len >= MIN_DOAN_KY_TU);
  if (preferred) {
    const { _len: _l, ...clean } = preferred;
    return clean;
  }
  candidates.sort((a, b) => b._len - a._len);
  const best = candidates[0];
  if (best._len < MIN_KHOI_KY_TU) return null;
  const { _len: _l, ...clean } = best;
  return clean;
}

/**
 * Chọn tối đa `maxClauses` (mặc định 10, giữ đủ nếu <= 12 điều):
 * ưu tiên Điều 1–3, các điều giữa phân bổ đều, và điều hiệu lực cuối.
 */
export function chonLocDieuKhoan(items, maxClauses = MAC_DINH_MAX_CLAUSES) {
  const n = items.length;
  if (n === 0) return [];
  const effectiveMax = maxClauses === MAC_DINH_MAX_CLAUSES && n <= GIOI_HAN_GIU_DU ? n : maxClauses;
  if (n <= effectiveMax) return items;
  if (effectiveMax <= 1) return [items[0]];

  // Tìm điều hiệu lực cuối trong 4 điều cuối cùng (ưu tiên tiêu đề/nội dung nhắc hiệu lực thi hành).
  let tailIdx = n - 1;
  const scanStart = Math.max(1, n - 4);
  for (let i = n - 1; i >= scanStart; i -= 1) {
    if (/hiệu lực/i.test(items[i].noi_dung)) {
      tailIdx = i;
      break;
    }
  }

  const chosen = new Set();
  chosen.add(tailIdx);

  // Ưu tiên Điều 1–3 (hoặc tối đa 3 điều đầu trước tailIdx).
  const headLimit = Math.min(3, effectiveMax - 1);
  let headCount = 0;
  for (let i = 0; i < tailIdx && headCount < headLimit; i += 1) {
    if (items[i].dieu <= 3 || headCount < headLimit) {
      if (items[i].dieu > 3 && headCount > 0) break;
      chosen.add(i);
      headCount += 1;
    }
  }

  const lastHeadIdx = Math.max(...[...chosen].filter((idx) => idx < tailIdx), -1);
  const midIndices = [];
  for (let i = lastHeadIdx + 1; i < tailIdx; i += 1) {
    if (!chosen.has(i)) midIndices.push(i);
  }

  const need = effectiveMax - chosen.size;
  if (need > 0 && midIndices.length > 0) {
    if (midIndices.length <= need) {
      for (const idx of midIndices) chosen.add(idx);
    } else if (need === 1) {
      chosen.add(midIndices[Math.floor((midIndices.length - 1) / 2)]);
    } else {
      for (let j = 0; j < need; j += 1) {
        const pos = Math.round(((j + 1) * (midIndices.length - 1)) / (need + 1));
        chosen.add(midIndices[pos]);
      }
      // Bổ sung nếu làm tròn gây trùng chỉ số.
      for (const idx of midIndices) {
        if (chosen.size >= effectiveMax) break;
        chosen.add(idx);
      }
    }
  }

  // Nếu vẫn thiếu slot (vd tailIdx nằm trước điều cuối), lấy tiếp từ phần còn lại.
  for (let i = 0; i < n && chosen.size < effectiveMax; i += 1) {
    chosen.add(i);
  }

  return [...chosen].sort((a, b) => a - b).map((idx) => items[idx]);
}

export function ganShaPdfNeuKhop(items, docData, pdfFiles, pdfReadOpts) {
  if (docData.kind === 'docx' || docData.kind === 'doc') return items;
  if (docData.kind === 'pdf') {
    return items.map((it) => ({ ...it, sha256_pdf: docData.sha256 }));
  }
  if (!pdfFiles.length) return items;

  // Đối chiếu xem .pdf trong toan_van có lớp chữ khớp từng mục tại trang_pdf hay không.
  // Nếu .pdf là bản scan (như cặp .pdf + .ocr.txt), KHÔNG gắn sha256_pdf của PDF scan vì
  // `kiem-tra-dieu-khoan.mjs` lọc matchedFiles theo sha256_pdf sẽ bỏ qua .ocr.txt và báo lỗi.
  const readablePdfs = pdfFiles
    .map((f) => docMotTep(f, pdfReadOpts))
    .filter((r) => r.ok && r.kind === 'pdf');
  if (readablePdfs.length === 0) return items;

  return items.map((it) => {
    const norm = chuanHoaKhopNguyenVan(it.noi_dung);
    const hitPdf = readablePdfs.find((pdfDoc) => kiemKhopCuaSoTrang(pdfDoc.pages, it.trang_pdf, norm));
    return hitPdf ? { ...it, sha256_pdf: hitPdf.sha256 } : it;
  });
}

function ghiDieuKhoanVaoYaml(absYamlPath, dieuKhoan) {
  const rawYaml = readFileSync(absYamlPath, 'utf8');
  const lines = rawYaml.split('\n');
  const headLines = [];
  for (const l of lines) {
    if (l.startsWith('#')) headLines.push(l);
    else break;
  }
  const head = headLines.join('\n');
  const obj = yaml.load(rawYaml, { schema: yaml.CORE_SCHEMA });
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error(`YAML không hợp lệ: ${absYamlPath}`);
  }
  obj.xac_minh = obj.xac_minh && typeof obj.xac_minh === 'object' && !Array.isArray(obj.xac_minh)
    ? { ...obj.xac_minh }
    : {};
  obj.xac_minh.dieu_khoan = dieuKhoan;
  const dumped = yaml.dump(obj, { lineWidth: -1, noRefs: true });
  writeFileSync(absYamlPath, `${head ? `${head}\n` : ''}${dumped}`, 'utf8');
}

/**
 * Trích xuất & tự kiểm chứng điều khoản cho một văn bản trong sổ đăng ký.
 */
export function trichDieuKhoanChoVanBan(
  doc,
  {
    root = ROOT,
    maxClauses = MAC_DINH_MAX_CLAUSES,
    force = false,
    dryRun = false,
    coPdftotext = null,
    docPdf = null,
    coUnzip = null,
    docDocx = null,
    coTextutil = null,
    coAntiword = null,
    docDoc = null,
  } = {},
) {
  const base = { slug: doc._slug, so_hieu: doc.so_hieu || null, file: doc._file };
  if (!force && Array.isArray(doc.xac_minh?.dieu_khoan) && doc.xac_minh.dieu_khoan.length > 0) {
    return {
      ...base,
      status: 'DA_CO_DIEU_KHOAN',
      so_dieu_khoan: doc.xac_minh.dieu_khoan.length,
    };
  }

  const allTv = layDanhSachToanVan(doc, root);
  const candidates = allTv
    .filter((f) => f.exists && !f.isWiki && uuTienNguonDoc(f) < 9)
    .sort((a, b) => uuTienNguonDoc(a) - uuTienNguonDoc(b));

  if (candidates.length === 0) {
    return { ...base, status: 'THIEU_TOAN_VAN' };
  }

  const pdfToolReady = typeof coPdftotext === 'boolean' ? coPdftotext : phatHienCongCu('pdftotext', ['-v']);
  const unzipReady = typeof coUnzip === 'boolean' ? coUnzip : phatHienCongCu('unzip', ['-v']);
  const readOpts = { coPdftotext: pdfToolReady, docPdf, coUnzip: unzipReady, docDocx, coTextutil, coAntiword, docDoc };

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
    const verified = blocks.map((b) => trichDoanTuKhoi(b, readRes)).filter(Boolean);
    if (verified.length > 0) {
      chosenResult = { readRes, verified };
      break;
    }
    docFailures.push({ ok: false, code: 'KHONG_CO_CAU_TRUC_DIEU', file: fileInfo.rel });
  }

  if (!chosenResult) {
    if (docFailures.some((f) => f.code === 'KHONG_CO_CAU_TRUC_DIEU')) {
      return {
        ...base,
        status: 'KHONG_CO_CAU_TRUC_DIEU',
        code: 'KHONG_CO_CAU_TRUC_DIEU',
        chi_tiet: docFailures,
      };
    }
    if (docFailures.some((f) => f.code === 'PDF_BAN_SCAN_CAN_OCR')) {
      return { ...base, status: 'PDF_BAN_SCAN_CAN_OCR', chi_tiet: docFailures };
    }
    if (docFailures.some((f) => f.code === 'THIEU_PDFTOTEXT')) {
      return { ...base, status: 'THIEU_PDFTOTEXT', chi_tiet: docFailures };
    }
    return { ...base, status: 'LOI', chi_tiet: docFailures };
  }

  const selected = chonLocDieuKhoan(chosenResult.verified, maxClauses);
  const finalClauses = ganShaPdfNeuKhop(selected, chosenResult.readRes, pdfFiles, readOpts);

  if (!dryRun) {
    ghiDieuKhoanVaoYaml(join(root, doc._file), finalClauses);
  }

  return {
    ...base,
    status: dryRun ? 'DU_KIEN_TRICH' : 'DA_TRICH',
    nguon_trich: chosenResult.readRes.fileInfo.rel,
    loai_nguon: chosenResult.readRes.kind,
    tong_dieu_phat_hien: chosenResult.verified.length,
    so_dieu_khoan: finalClauses.length,
    dieu_khoan: finalClauses,
  };
}

export function laTbTchq(doc) {
  return doc?.loai === 'TB_TCHQ'
    || /TB-T?CHQ/i.test(String(doc?.so_hieu || ''))
    || String(doc?._slug || '').includes('tb-tchq')
    || String(doc?._slug || '').includes('tb-chq');
}

function coTheReady(doc, root, force) {
  if (laTbTchq(doc)) return false;
  if (doc.tinh_trang === 'HET_HIEU_LUC') return false;
  if (!force && Array.isArray(doc.xac_minh?.dieu_khoan) && doc.xac_minh.dieu_khoan.length > 0) return false;
  const tv = layDanhSachToanVan(doc, root);
  return tv.some((f) => f.exists && !f.isWiki && uuTienNguonDoc(f) < 9);
}

/**
 * Chạy trích xuất hàng loạt theo `--slug`, `--slugs`, hoặc `--all-ready`.
 */
export function chayTrichDieuKhoan({
  root = ROOT,
  slugs = [],
  allReady = false,
  maxClauses = MAC_DINH_MAX_CLAUSES,
  force = false,
  dryRun = false,
  coPdftotext = null,
  docPdf = null,
  coUnzip = null,
  docDocx = null,
  coTextutil = null,
  coAntiword = null,
  docDoc = null,
} = {}) {
  const so = napSo(root);
  const bySlug = new Map(so.vanBan.map((d) => [d._slug, d]));

  const pdfToolReady = typeof coPdftotext === 'boolean' ? coPdftotext : phatHienCongCu('pdftotext', ['-v']);
  const unzipReady = typeof coUnzip === 'boolean' ? coUnzip : phatHienCongCu('unzip', ['-v']);

  let targets = [];
  const missingSlugs = [];

  if (slugs.length > 0) {
    for (const s of [...new Set(slugs)]) {
      const d = bySlug.get(s);
      if (!d) missingSlugs.push(s);
      else targets.push(d);
    }
  } else if (allReady) {
    targets = so.vanBan.filter((d) => coTheReady(d, root, force));
  }

  const ketQua = [];
  for (const ms of missingSlugs) {
    ketQua.push({ slug: ms, so_hieu: null, file: null, status: 'KHONG_TIM_THAY_VAN_BAN' });
  }

  for (const d of targets) {
    ketQua.push(
      trichDieuKhoanChoVanBan(d, {
        root,
        maxClauses,
        force,
        dryRun,
        coPdftotext: pdfToolReady,
        docPdf,
        coUnzip: unzipReady,
        docDocx,
        coTextutil,
        coAntiword,
        docDoc,
      }),
    );
  }

  const dem = (st) => ketQua.filter((r) => r.status === st).length;
  return {
    tong_xet: ketQua.length,
    da_trich: dem('DA_TRICH') + dem('DU_KIEN_TRICH'),
    bo_qua: dem('DA_CO_DIEU_KHOAN'),
    khong_co_cau_truc_dieu: dem('KHONG_CO_CAU_TRUC_DIEU'),
    can_ocr: dem('PDF_BAN_SCAN_CAN_OCR'),
    thieu_toan_van: dem('THIEU_TOAN_VAN'),
    loi: dem('LOI') + dem('KHONG_TIM_THAY_VAN_BAN') + dem('THIEU_PDFTOTEXT'),
    dry_run: dryRun,
    ket_qua: ketQua,
  };
}

export function parseArgs(argv) {
  const out = {
    slugs: [],
    allReady: false,
    maxClauses: MAC_DINH_MAX_CLAUSES,
    force: false,
    dryRun: false,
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
    } else if (a === '--all-ready') out.allReady = true;
    else if (a === '--max-clauses' && argv[i + 1]) out.maxClauses = Number(argv[++i]);
    else if (a.startsWith('--max-clauses=')) out.maxClauses = Number(a.slice('--max-clauses='.length));
    else if (a === '--force') out.force = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--json') out.json = true;
    else if (a === '-h' || a === '--help') out.help = true;
  }
  out.slugs = out.slugs.filter(Boolean);
  return out;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (opts.slugs.length === 0 && !opts.allReady)) {
    console.error(
      'Cách dùng: node tools/trich-dieu-khoan.mjs (--slugs a,b,c | --slug <slug> | --all-ready) [--max-clauses 10] [--force] [--dry-run] [--json]',
    );
    process.exit(opts.help ? 0 : 2);
  }
  if (!Number.isInteger(opts.maxClauses) || opts.maxClauses < 1) {
    console.error(`--max-clauses không hợp lệ: ${opts.maxClauses}`);
    process.exit(2);
  }
  const res = chayTrichDieuKhoan({
    root: ROOT,
    slugs: opts.slugs,
    allReady: opts.allReady,
    maxClauses: opts.maxClauses,
    force: opts.force,
    dryRun: opts.dryRun,
  });

  if (opts.json) {
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
  } else {
    for (const item of res.ket_qua) {
      if (item.status === 'DA_TRICH' || item.status === 'DU_KIEN_TRICH') {
        const tag = item.status === 'DU_KIEN_TRICH' ? '[dry-run]' : 'OK';
        console.log(`${tag} ${item.slug}: ${item.so_dieu_khoan}/${item.tong_dieu_phat_hien} điều (${item.nguon_trich})`);
      } else {
        console.log(`${item.status} ${item.slug}`);
      }
    }
    console.log(
      `\nTổng xét: ${res.tong_xet} · Đã trích: ${res.da_trich} · Bỏ qua: ${res.bo_qua} · Không có Điều N: ${res.khong_co_cau_truc_dieu} · Cần OCR: ${res.can_ocr} · Lỗi: ${res.loi}`,
    );
  }

  const coLoiSlug = res.ket_qua.some((r) => r.status === 'KHONG_TIM_THAY_VAN_BAN' || r.status === 'LOI');
  process.exit(coLoiSlug ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

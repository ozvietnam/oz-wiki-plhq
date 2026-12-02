#!/usr/bin/env node
// Trích xuất & làm giàu ánh xạ sửa đổi / bổ sung / bãi bỏ / tạm ngưng cấp Điều khoản từ toàn văn Nguồn bậc A
// (ưu tiên data/dieu-khoan-day-du/*.dieu.jsonl, dự phòng xac_minh.dieu_khoan) ra data/sua-doi-dieu/<slug-nguon>.json.
//   node tools/trich-anh-xa-sua-doi.mjs [--dry-run]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { boDau, chuanCanh, khoa, napSo, ROOT } from './lib/registry.mjs';
import { docDieuKhoanDayDu } from './lib/dieu-khoan-dist.mjs';
import { chuanHoaMaDieu, napSuaDoiDieu, rutTrichDanThayThe } from './lib/sua-doi-dieu.mjs';
import { idDieuKhoan, tinhVanTay } from './lib/van-tay.mjs';

function chuanLead(text) {
  return boDau(String(text || '').normalize('NFC'))
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chuẩn hóa nhẹ lỗi OCR tiếng Việt phổ biến ở phần mở đầu điều khoản sửa đổi.
 */
function suaOcrPhoBien(asciiLower) {
  return asciiLower
    .replace(/\bsua\s+d[oaei][il]\b/g, 'sua doi')
    .replace(/\bb[doy6]\s+sung\b/g, 'bo sung')
    .replace(/\bbai\s+b[oae]\b/g, 'bai bo')
    .replace(/\bkho[ae]n\b/g, 'khoan')
    .replace(/\bd[il]eu\b/g, 'dieu')
    .replace(/\b(dieu|khoan)\s+_(\d)/g, '$1 $2')
    .replace(/(\b\d{1,4}\/\d{4}\/[a-z]+)-\s+([a-z0-9]+)/g, '$1-$2')
    .replace(/(\b\d{1,4}\/\s*\d{4}\/)\s*(tt|nd|qh|qd)([a-z0-9-]*)/g, (_, p1, p2, p3) => `${p1.replace(/\s+/g, '')}${p2}-${p3.replace(/^-/, '')}`)
    .replace(/--+/g, '-');
}

function layPhanMoDau(noiDung) {
  const nfc = String(noiDung || '').normalize('NFC').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const sample = nfc.slice(0, 600);
  const sampleAscii = boDau(sample).toLowerCase();

  let cut = sample.length;
  const nhuSauMatch = sampleAscii.match(/\bnhu\s+sau\s*:?/);
  if (nhuSauMatch) {
    cut = Math.min(cut, nhuSauMatch.index + nhuSauMatch[0].length);
  }
  const quoteIdx = sample.search(/[“"]\s*(?:[0-9]|dieu\b|điều\b|[a-zđ]\))/i);
  if (quoteIdx > 15) {
    cut = Math.min(cut, quoteIdx);
  }
  if (!nhuSauMatch && cut > 260) {
    const dotMatch = sample.slice(20).match(/\.\s+(?=[A-ZĐ0-9“"])/);
    if (dotMatch) cut = Math.min(cut, 20 + dotMatch.index + 1);
  }
  const rawLead = sample.slice(0, cut).trim();
  const asciiLead = chuanLead(rawLead).toLowerCase();
  return { rawLead, asciiLead, fullNfc: nfc };
}

function timMucTieuTrongVanBan(asciiNorm, targets) {
  if (!targets || targets.length === 0) return null;

  // 1) Khớp số hiệu trực tiếp (kể cả OCR viết dính hoặc có khoảng trắng sau dấu gạch chéo)
  const compactUpper = asciiNorm.toUpperCase().replace(/(\d{1,4}\/\d{4}\/)\s+([A-Z])/g, '$1$2');
  for (const m of compactUpper.matchAll(/\b\d{1,4}\/(?:\d{4}\/)?[A-Z0-9-]{2,}\b/g)) {
    const k = khoa(m[0]);
    const hit = targets.find((t) => t.khoa === k);
    if (hit) return hit;
  }

  // 2) Khớp tên Luật / Nghị định / Thông tư trong tiêu đề (từ >= 8 ký tự cho các luật ngắn như "Luật Dược")
  for (const t of targets) {
    const tenNorm = chuanLead(t.ten).toLowerCase();
    const docTitleMatch = tenNorm.match(/^((?:luat|nghi dinh|thong tu|phap lenh)\s+[a-z0-9 ,-]+?)(?:\s+so\b|\s+nam\b|\s+quy dinh\b|\s+huong dan\b|$)/);
    if (docTitleMatch && docTitleMatch[1].trim().length >= 8 && asciiNorm.includes(docTitleMatch[1].trim())) {
      return t;
    }
    if (tenNorm.length >= 20 && asciiNorm.includes(tenNorm.slice(0, 32))) {
      return t;
    }
  }
  return null;
}

function coSoHieuKhacKhongThuocTargets(asciiNorm, docNguon, targets) {
  const selfK = khoa(docNguon?.so_hieu || '');
  const compactUpper = asciiNorm.toUpperCase().replace(/(\d{1,4}\/\d{4}\/)\s+([A-Z])/g, '$1$2');
  let foundOther = false;
  for (const m of compactUpper.matchAll(/\b\d{1,4}\/(?:\d{4}\/)?(?:TT|ND|QH|QD|NQ|TTLT|CT)[A-Z0-9-]*\b/g)) {
    const k = khoa(m[0]);
    if (!k || k === selfK) continue;
    if (targets.some((t) => t.khoa === k)) return false;
    foundOther = true;
  }
  return foundOther;
}

/**
 * Chỉ dùng cho văn bản sửa nhiều Luật/văn bản cùng lúc: kiểm tra xem tiêu đề Điều
 * có chỉ đích danh một văn bản KHÁC không nằm trong `targets` hay không.
 */
function coTieuDeThuocVanBanKhac(asciiNorm, targets, allowExclusion, docNguon = null) {
  if (coSoHieuKhacKhongThuocTargets(asciiNorm, docNguon, targets)) return true;
  if (!allowExclusion) return false;
  if (timMucTieuTrongVanBan(asciiNorm, targets) !== null) return false;
  if (/mot\s+so\s+dieu\s+cua\s+(?:luat|phap\s+lenh|nghi\s+dinh|thong\s+tu)\b/.test(asciiNorm)) {
    return true;
  }
  return /^dieu\s+\d+[a-z]?\.\s+/.test(asciiNorm);
}

function boMenhDePhu(ascii) {
  return ascii
    .replace(/\bda\s+duoc\s+sua\s+doi[^.]*?(?:\b(?:boi|tai)\b[^]*?)(?=\bnhu\s+sau\b|\.|;|$)/g, ' ')
    .replace(/\bduoc\s+sua\s+doi,\s*bo\s+sung\s+(?:tai|boi)\b[^]*?(?=\bnhu\s+sau\b|\.|;|$)/g, ' ')
    .replace(/\b(?:sau|truoc)\s+dieu\s+\d+[a-z]?\b/g, ' ');
}

function laMucThuTucCuoi(ascii) {
  return /^(?:hieu\s+luc\s+thi\s+hanh|dieu\s+khoan\s+thi\s+hanh|trach\s+nhiem\s+thi\s+hanh|to\s+chuc\s+thuc\s+hien|quy\s+dinh\s+chuyen\s+tiep)\b/.test(ascii);
}

function nhanDienLoaiTacDong(asciiSeg) {
  if (/\btam\s+ngung\b/.test(asciiSeg)) return 'TAM_NGUNG';
  if (/\bthay\s+the\s+(?:cac\s+)?cum\s+tu\b/.test(asciiSeg) || (/\bcum\s+tu\b/.test(asciiSeg) && /\bbang\s+cum\s+tu\b/.test(asciiSeg))) {
    return 'THAY_THE_CUM_TU';
  }
  const coBaiBo = /\bbai\s+bo\b|\bhet\s+hieu\s+luc\b/.test(asciiSeg);
  const coSuaDoi = /\bsua\s+doi\b|\bthay\s+the\b|\bkeo\s+dai\s+thoi\s+han\b/.test(asciiSeg);
  const coBoSung = /\bbo\s+sung\b/.test(asciiSeg);
  if (coBaiBo && !coSuaDoi && !coBoSung) return 'BAI_BO';
  if (coBoSung && !coSuaDoi && !coBaiBo) return 'BO_SUNG';
  if (coSuaDoi) return 'SUA_DOI';
  if (coBaiBo) return 'BAI_BO';
  if (coBoSung) return 'BO_SUNG';
  return null;
}

function tachDieuVaKhoan(asciiSeg, selfDieu, hasKhoan) {
  let body = asciiSeg.replace(/\b(?:thong\s+tu|nghi\s+dinh|quyet\s+dinh|luat|phap\s+lenh|nghi\s+quyet)\s+nay\b.*$/i, (m) => (
    /\b\d{1,4}\/\d{4}\//.test(m) ? m : ''
  ));
  if (!hasKhoan) {
    body = body.replace(new RegExp(`^\\s*dieu\\s+${selfDieu}[a-z]?\\.\\s+`, 'i'), ' ');
  }

  const out = [];
  const dieuMatches = [...body.matchAll(/\bdieu\s+(\d+[a-z]?)\b/g)];
  if (dieuMatches.length === 0) return out;

  let prevEnd = 0;
  for (const dm of dieuMatches) {
    const dieuCode = chuanHoaMaDieu(dm[1]);
    if (!dieuCode) continue;
    const beforeSlice = body.slice(prevEnd, dm.index);
    prevEnd = dm.index + dm[0].length;

    const khoanNums = [];
    const khoanBlock = beforeSlice.match(/(?:cac\s+)?khoan\s+[0-9,\sva]+$/i);
    if (khoanBlock) {
      for (const km of khoanBlock[0].matchAll(/\b(\d+[a-z]?)\b/g)) {
        if (!khoanNums.includes(km[1])) khoanNums.push(km[1]);
      }
    } else {
      for (const km of beforeSlice.matchAll(/\bkhoan\s+(\d+[a-z]?)\b/g)) {
        if (!khoanNums.includes(km[1])) khoanNums.push(km[1]);
      }
    }
    out.push({
      dieu_dich: dieuCode,
      khoan_dich: khoanNums.length > 0 ? khoanNums.join(', ') : null,
      phu_luc_dich: null,
    });
  }
  return out;
}

function tachPhuLucDich(asciiSeg) {
  // Bỏ vế sau "bằng Phụ lục ..." / "thành ... tại Phụ lục ban hành kèm theo ... này" để chỉ lấy Phụ lục đích
  const beforeBang = asciiSeg.split(/\b(?:bang|thanh\s+[^.;]*?\btai)\s+(?:cac\s+)?(?:phu\s+luc|muc)\b/i)[0] || asciiSeg;
  const out = [];
  const seen = new Set();
  for (const m of beforeBang.matchAll(/\bphu\s+luc\s+(?:so\s+)?([ivxlcdm]+|\d+[a-z]?)\b/gi)) {
    const code = m[1].toUpperCase();
    if (!seen.has(code)) {
      seen.add(code);
      out.push(`Phụ lục ${code}`);
    }
  }
  if (out.length === 0 && /\bphu\s+luc\s+ban\s+hanh\s+kem\s+theo\b/i.test(beforeBang)) {
    out.push('Phụ lục');
  }
  return out;
}

/**
 * Tách các tiểu mục con khi 1 Điều gộp nhiều khoản `1. ... 2. ...` hoặc điểm `a) ... b) ...`,
 * hoặc khi OCR gộp `"Điều 2. Bãi bỏ một số điều..."` ở cuối khoản cuối của Điều 1.
 */
function moRongTieuMuc(clauses, targets) {
  const expanded = [];
  for (const rec of clauses) {
    const { asciiLead } = layPhanMoDau(rec.noi_dung);
    const parentTarget = timMucTieuTrongVanBan(boMenhDePhu(suaOcrPhoBien(asciiLead)), targets);
    const nfc = String(rec.noi_dung || '').normalize('NFC').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const ascii = suaOcrPhoBien(chuanLead(nfc).toLowerCase());

    // Case A: Cấp Điều (khoan null) nhưng chứa các khoản `1. ... 2. ...` sửa đổi trực tiếp (vd 35/2018 Điều 24, 28/2018 Điều 3)
    const splitPartsA = (rec.khoan == null && /\bmot\s+so\s+dieu\s+cua\b/.test(ascii.slice(0, 240)) && /\s1\.\s+/.test(nfc))
      ? nfc.split(/(?=\b\d{1,2}\.\s+(?:Sửa|Bổ|Bãi|Thay|Điều|Khoản|Điểm))/).slice(1)
      : [];

    if (splitPartsA.length > 0) {
      for (const p of splitPartsA) {
        const trimmed = p.trim();
        const km = trimmed.match(/^(\d{1,2})\.\s+/);
        expanded.push({
          rec,
          rawSlice: trimmed,
          subMode: true,
          inheritedTarget: parentTarget,
          subKhoan: km ? Number(km[1]) : null,
        });
      }
    } else {
      expanded.push({ rec, rawSlice: rec.noi_dung, subMode: false, inheritedTarget: parentTarget, subKhoan: null });
    }

    // Case A2: OCR gộp tiêu đề `"Điều N. Bãi bỏ một số điều ... 1. Bãi bỏ ..."` vào cuối khoản trước (vd 106/2017/NĐ-CP Điều 1 khoản 20)
    const embeddedDieuIdx = nfc.search(/\sĐiều\s+\d+\.\s+(?:Bãi\s+bỏ|Sửa\s+đổi|Bổ\s+sung)\s+một\s+số\s+điều/i);
    if (embeddedDieuIdx > 20) {
      const embTail = nfc.slice(embeddedDieuIdx).trim();
      const embTarget = timMucTieuTrongVanBan(boMenhDePhu(suaOcrPhoBien(chuanLead(embTail.slice(0, 260)).toLowerCase())), targets) || parentTarget;
      const embParts = embTail.split(/(?=\b\d{1,2}\.\s+(?:Sửa|Bổ|Bãi|Thay|Điều|Khoản|Điểm))/);
      for (const ep of embParts.slice(1)) {
        expanded.push({
          rec,
          rawSlice: ep.trim(),
          subMode: true,
          inheritedTarget: embTarget,
          subKhoan: null,
        });
      }
    }

    // Case B: Chứa liệt kê điểm sửa đổi/bãi bỏ `a) ... b) ...` (vd 07/2022 Điều 2 khoản 1, 86/2026 Điều 43)
    if (/\b(?:mot\s+so\s+dieu\s+cua|bai\s+bo\s+mot\s+phan(?:\s+cac\s+van\s+ban)?\s+sau|(?:cac\s+van\s+ban|thong\s+tu|nghi\s+dinh)\s+sau\s+day\s+het\s+hieu\s+luc)\b/.test(ascii.slice(0, 600))) {
      const idxStart = Math.max(0, ascii.search(/\bnhu\s+sau\s*:|\bbai\s+bo\s+mot\s+phan\b|\bhet\s+hieu\s+luc\b/));
      const tail = nfc.slice(idxStart);
      const subParts = tail.split(/(?=(?:^|[;\s])[a-zđ]\)\s+(?:Điều|Khoản|Điểm|Sửa|Bổ|Bãi|Thay|khoản|điểm|Bãi bỏ))/i);
      for (const sp of subParts) {
        const cleanSp = sp.trim().replace(/^[a-zđ]\)\s+/i, '');
        if (cleanSp.length >= 12) {
          expanded.push({ rec, rawSlice: cleanSp, subMode: true, inheritedTarget: parentTarget, subKhoan: null });
        }
      }
    }
  }
  return expanded;
}

/**
 * Rút bổ sung từ metadata `quan_he.{sua_doi,bai_bo,tam_ngung}` đã đối chiếu bậc A trong `registry/`
 * khi `pham_vi` ghi rõ `Điều X` / `Phụ lục X` và `can_cu` ghi rõ `Điều Y [khoản Z]`.
 */
function trichTuQuanHeRegistry(docNguon, clauses, targets) {
  const out = [];
  if (!clauses || clauses.length === 0) return out;
  for (const t of targets) {
    if (!t.pham_vi || !t.can_cu) continue;
    const pvAscii = suaOcrPhoBien(chuanLead(t.pham_vi).toLowerCase());
    if (/^toan\s+bo\b/.test(pvAscii)) continue;
    const ccAscii = suaOcrPhoBien(chuanLead(t.can_cu).toLowerCase());
    const mDieuNguon = ccAscii.match(/\bdieu\s+(\d+)\b/);
    if (!mDieuNguon) continue;
    const dieuNguon = Number(mDieuNguon[1]);
    const beforeDieu = ccAscii.slice(Math.max(0, mDieuNguon.index - 20), mDieuNguon.index);
    const afterDieu = ccAscii.slice(mDieuNguon.index + mDieuNguon[0].length, mDieuNguon.index + mDieuNguon[0].length + 20);
    const mKhoanNguon = beforeDieu.match(/\bkhoan\s+(\d+)\s*$/)
      || afterDieu.match(/^\s*khoan\s+(\d+)\b/);
    const khoanNguon = mKhoanNguon ? Number(mKhoanNguon[1]) : null;

    const srcRec = clauses.find((c) => Number(c.dieu) === dieuNguon && String(c.khoan ?? '') === String(khoanNguon ?? ''))
      || clauses.find((c) => Number(c.dieu) === dieuNguon);
    if (!srcRec) continue;

    const loai = t.loai_qh === 'bai_bo' ? 'BAI_BO' : (t.loai_qh === 'tam_ngung' ? 'TAM_NGUNG' : 'SUA_DOI');
    const canCu = khoanNguon != null
      ? `Điều ${dieuNguon} khoản ${khoanNguon} ${docNguon.so_hieu}`
      : `Điều ${dieuNguon} ${docNguon.so_hieu}`;
    const trichYeu = String(srcRec.noi_dung || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 180);

    // Loại bỏ mệnh đề phụ trong ngoặc đơn (vd "(sau đó được Điều 1 Nghị quyết 43/2026...)") trước khi đọc Điều đích
    const pvClean = pvAscii.replace(/\([^)]*\)/g, ' ');
    const dieuDichMatches = [...pvClean.matchAll(/\bdieu\s+(\d+[a-z]?)\b/g)];
    if (dieuDichMatches.length > 0) {
      const seenDieu = new Set();
      for (const dm of dieuDichMatches) {
        const dc = chuanHoaMaDieu(dm[1]);
        if (!dc || seenDieu.has(dc)) continue;
        seenDieu.add(dc);
        out.push({
          van_ban_dich: t.so_hieu,
          dieu_dich: /^\d+$/.test(dc) ? Number(dc) : dc,
          khoan_dich: null,
          phu_luc_dich: null,
          loai,
          dieu_nguon: dieuNguon,
          khoan_nguon: khoanNguon,
          tu_ngay: t.tu_ngay || docNguon.hieu_luc_tu || null,
          trang_pdf: srcRec.trang_pdf ?? null,
          can_cu: canCu,
          trich_yeu: trichYeu,
        });
      }
    } else {
      const phuLucs = tachPhuLucDich(pvClean);
      for (const pl of phuLucs) {
        out.push({
          van_ban_dich: t.so_hieu,
          dieu_dich: null,
          khoan_dich: null,
          phu_luc_dich: pl,
          loai,
          dieu_nguon: dieuNguon,
          khoan_nguon: khoanNguon,
          tu_ngay: t.tu_ngay || docNguon.hieu_luc_tu || null,
          trang_pdf: srcRec.trang_pdf ?? null,
          can_cu: canCu,
          trich_yeu: trichYeu,
        });
      }
    }
  }
  return out;
}

/**
 * Trích danh sách tác động từ toàn bộ các bản ghi điều khoản Nguồn bậc A của 1 văn bản sửa đổi.
 */
export function trichTacDongVanBan(docNguon, clauses, targets, yamlClauses = []) {
  const tacDong = [];
  const seen = new Set();
  const dieuContext = new Map(); // dieu_nguon -> target | '__SKIP_OTHER__'
  const suaDoiTargets = targets.filter((t) => t.loai_qh === 'sua_doi');
  const titleTarget = timMucTieuTrongVanBan(boDau(docNguon.ten || '').toLowerCase(), targets);
  const allowExclusion = suaDoiTargets.length > 1
    || /\b(?:\d+\s+luat|cac\s+luat|nhieu\s+luat|mot\s+so\s+thong\s+tu|mot\s+so\s+nghi\s+dinh)\b/i.test(boDau(docNguon.ten || ''));

  // Pass 1: Xác định ngữ cảnh target ở cấp Điều cha (kết hợp cả tiêu đề Điều trong YAML lẫn JSONL)
  for (const rec of [...yamlClauses, ...clauses]) {
    const { asciiLead } = layPhanMoDau(rec.noi_dung);
    const norm = suaOcrPhoBien(asciiLead);
    const t = timMucTieuTrongVanBan(boMenhDePhu(norm), targets);
    if (t && !dieuContext.has(String(rec.dieu))) {
      dieuContext.set(String(rec.dieu), t);
    } else if ((rec.khoan == null || rec.khoan === undefined) && coTieuDeThuocVanBanKhac(norm, targets, allowExclusion, docNguon)) {
      if (!dieuContext.has(String(rec.dieu))) {
        dieuContext.set(String(rec.dieu), '__SKIP_OTHER__');
      }
    }
  }

  const workItems = moRongTieuMuc(clauses, targets);

  for (const { rec, rawSlice, subMode, inheritedTarget, subKhoan } of workItems) {
    const { rawLead, asciiLead } = layPhanMoDau(rawSlice);
    if (!asciiLead) continue;

    const cleanStart = suaOcrPhoBien(asciiLead).replace(/^\s*\d+[a-z]?[.:]\s*/, '');
    if (!subMode && laMucThuTucCuoi(cleanStart) && !/\b(?:bai\s+bo|het\s+hieu\s+luc)\b.*\bdieu\s+\d+/.test(cleanStart)) {
      continue;
    }

    const stripped = boMenhDePhu(cleanStart);
    const parentCtx = dieuContext.get(String(rec.dieu));
    let clauseTarget = timMucTieuTrongVanBan(stripped, targets);
    if (!clauseTarget) {
      if (coTieuDeThuocVanBanKhac(stripped, targets, allowExclusion, docNguon)) continue;
      clauseTarget = inheritedTarget;
    }
    if (!clauseTarget) {
      if (parentCtx === '__SKIP_OTHER__') continue;
      if (allowExclusion && !parentCtx) continue;
      const fallbackSuaDoi = suaDoiTargets.length === 1 ? suaDoiTargets[0] : titleTarget;
      clauseTarget = parentCtx || (targets.length === 1 ? targets[0] : fallbackSuaDoi);
    }
    if (!clauseTarget) continue;

    const implicitBaiBo = subMode && /\b(?:bai\s+bo\s+mot\s+phan|het\s+hieu\s+luc)\b/.test(suaOcrPhoBien(chuanLead(rec.noi_dung).toLowerCase()).slice(0, 600));

    const segments = /\b(?:sua\s+doi|bo\s+sung)\b/.test(stripped) && /\b(?:va|;)\s*bai\s+bo\b/.test(stripped)
      ? stripped.split(/(?=(?:\bva|;)\s*bai\s+bo\b)/)
      : [stripped];

    const effKhoanNguon = rec.khoan ?? subKhoan ?? null;

    for (const seg of segments) {
      const loai = nhanDienLoaiTacDong(seg) || (implicitBaiBo ? 'BAI_BO' : null);
      if (!loai) continue;
      let dichList = tachDieuVaKhoan(seg, rec.dieu, effKhoanNguon != null || subMode);
      if (dichList.length === 0) {
        const phuLucs = tachPhuLucDich(seg);
        dichList = phuLucs.map((pl) => ({ dieu_dich: null, khoan_dich: null, phu_luc_dich: pl }));
      }
      if (dichList.length === 0) continue;

      for (const item of dichList) {
        if (
          item.dieu_dich != null
          && effKhoanNguon == null
          && !subMode
          && item.dieu_dich === chuanHoaMaDieu(rec.dieu)
          && item.khoan_dich == null
          && targets.length > 1
        ) {
          continue;
        }
        const canCu = effKhoanNguon != null
          ? `Điều ${rec.dieu} khoản ${effKhoanNguon} ${docNguon.so_hieu}`
          : `Điều ${rec.dieu} ${docNguon.so_hieu}`;
        const dupKey = `${clauseTarget.khoa}::${item.dieu_dich ?? ''}::${item.khoan_dich ?? ''}::${item.phu_luc_dich ?? ''}::${loai}::${rec.dieu}::${effKhoanNguon ?? ''}`;
        if (seen.has(dupKey)) continue;
        seen.add(dupKey);

        tacDong.push({
          van_ban_dich: clauseTarget.so_hieu,
          dieu_dich: item.dieu_dich != null ? (/^\d+$/.test(item.dieu_dich) ? Number(item.dieu_dich) : item.dieu_dich) : null,
          khoan_dich: item.khoan_dich,
          phu_luc_dich: item.phu_luc_dich ?? null,
          loai,
          dieu_nguon: rec.dieu,
          khoan_nguon: effKhoanNguon,
          tu_ngay: clauseTarget.tu_ngay || docNguon.hieu_luc_tu || null,
          trang_pdf: rec.trang_pdf ?? null,
          can_cu: canCu,
          trich_yeu: rawLead.slice(0, 180),
        });
      }
    }
  }

  // Nếu quét câu mở đầu chưa bắt được nhưng registry đã ghi rõ phạm vi cấp Điều/Phụ lục + căn cứ Điều nguồn
  if (tacDong.length === 0) {
    for (const fb of trichTuQuanHeRegistry(docNguon, clauses, targets)) {
      const dk = chuanHoaMaDieu(fb.dieu_dich) || '';
      const dupKey = `${khoa(fb.van_ban_dich)}::${dk}::${fb.khoan_dich ?? ''}::${fb.phu_luc_dich ?? ''}::${fb.loai}::${fb.dieu_nguon}::${fb.khoan_nguon ?? ''}`;
      if (!seen.has(dupKey)) {
        seen.add(dupKey);
        tacDong.push(fb);
      }
    }
  }

  return tacDong;
}

function khoaTrungTacDong(t) {
  return `${khoa(t.van_ban_dich) || ''}::${chuanHoaMaDieu(t.dieu_dich) || ''}::${t.khoan_dich ?? ''}::${t.phu_luc_dich ?? ''}::${t.loai || ''}::${t.dieu_nguon ?? ''}::${t.khoan_nguon ?? ''}`;
}

function timBanGhiDieuNguonJsonl(fullClauses, dieuNguon, khoanNguon) {
  if (!Array.isArray(fullClauses) || fullClauses.length === 0) return null;
  const exact = fullClauses.find(
    (c) => String(c.dieu) === String(dieuNguon) && String(c.khoan ?? '') === String(khoanNguon ?? ''),
  );
  if (exact) return exact;
  if (khoanNguon !== null && khoanNguon !== undefined) {
    const capDieu = fullClauses.find((c) => String(c.dieu) === String(dieuNguon) && c.khoan == null);
    if (capDieu) return capDieu;
  }
  return null;
}

function lamGiauBanGhiTacDong(t, docNguon, fullClauses, so) {
  const kDich = khoa(t.van_ban_dich);
  const docDich = kDich ? (so.theoKhoa.get(kDich)?.[0] || null) : null;
  const slugDich = docDich?._slug || null;
  const maDieuDich = t.dieu_dich != null ? chuanHoaMaDieu(t.dieu_dich) : null;
  const idDieuDich = (slugDich && maDieuDich) ? idDieuKhoan(slugDich, maDieuDich) : null;

  const recNguon = timBanGhiDieuNguonJsonl(fullClauses, t.dieu_nguon, t.khoan_nguon);
  const idDieuNguon = recNguon
    ? idDieuKhoan(docNguon._slug, recNguon.dieu, recNguon.khoan, recNguon.diem)
    : idDieuKhoan(docNguon._slug, t.dieu_nguon, t.khoan_nguon);
  const vanDieuNguon = recNguon ? tinhVanTay(recNguon.noi_dung) : null;

  const quoteRes = (recNguon && (t.loai === 'SUA_DOI' || t.loai === 'BO_SUNG'))
    ? rutTrichDanThayThe(recNguon.noi_dung, recNguon.khoan == null ? t.khoan_nguon : null)
    : null;

  return {
    van_ban_dich: docDich?.so_hieu || t.van_ban_dich,
    slug_dich: slugDich,
    dieu_dich: t.dieu_dich ?? null,
    id_dieu_dich: idDieuDich,
    khoan_dich: t.khoan_dich ?? null,
    phu_luc_dich: t.phu_luc_dich ?? null,
    loai: t.loai,
    dieu_nguon: t.dieu_nguon,
    khoan_nguon: t.khoan_nguon ?? null,
    id_dieu_nguon: idDieuNguon,
    van_dieu_nguon: vanDieuNguon,
    tu_ngay: t.tu_ngay ?? docNguon.hieu_luc_tu ?? null,
    trang_pdf: t.trang_pdf ?? recNguon?.trang_pdf ?? null,
    can_cu: t.can_cu,
    trich_yeu: t.trich_yeu || '',
    trich_dan_thay_the: quoteRes ? quoteRes.trich_dan_thay_the : null,
    vi_tri_trich_dan: quoteRes ? quoteRes.vi_tri_trich_dan : null,
  };
}

export function chayTrichAnhXaSuaDoi(root = ROOT, { dryRun = false } = {}) {
  const so = napSo(root);
  const { fullBySlug } = docDieuKhoanDayDu(root);
  const hienCo = napSuaDoiDieu(root);
  const outDir = join(root, 'data', 'sua-doi-dieu');
  if (!dryRun) mkdirSync(outDir, { recursive: true });

  let soTepDaGhi = 0;
  let soTacDong = 0;
  let soTrichDanThayThe = 0;
  const chiTiet = [];

  for (const d of so.vanBan) {
    const targets = [];
    const seenTargetKhoa = new Set();
    for (const nhom of ['sua_doi', 'bai_bo', 'tam_ngung']) {
      for (const raw of d.quan_he?.[nhom] || []) {
        const c = chuanCanh(raw);
        if (!c) continue;
        const k = khoa(c.so_hieu);
        const hit = so.theoKhoa.get(k)?.[0];
        if (!hit) continue;
        const hk = khoa(hit.so_hieu);
        if (!seenTargetKhoa.has(hk)) {
          seenTargetKhoa.add(hk);
          targets.push({
            so_hieu: hit.so_hieu,
            khoa: hk,
            ten: hit.ten || '',
            loai_qh: nhom,
            tu_ngay: c.tu_ngay || d.hieu_luc_tu || null,
            pham_vi: c.pham_vi || null,
            can_cu: c.can_cu || null,
          });
        }
      }
    }
    if (targets.length === 0) continue;

    const fullClauses = fullBySlug.get(d._slug) || [];
    const yamlClauses = Array.isArray(d.xac_minh?.dieu_khoan) ? d.xac_minh.dieu_khoan : [];
    const clauses = fullClauses.length > 0 ? fullClauses : yamlClauses;

    const existingRec = hienCo.theoNguon.get(khoa(d.so_hieu));
    const existingList = Array.isArray(existingRec?.tac_dong) ? existingRec.tac_dong : [];
    const extractedList = clauses.length > 0 ? trichTacDongVanBan(d, clauses, targets, yamlClauses) : [];

    // Bảo toàn 100% bản ghi đã biên tập hợp lệ; nếu bản quét mới xác định được khoan_nguon cụ thể hơn cho cùng (đích, điều_đích, khoản_đích, loại, điều_nguồn) thì nâng cấp thay vì nhân đôi bản ghi khoan_nguon=null cũ
    const specificBaseKeys = new Set(
      extractedList
        .filter((x) => x.khoan_nguon !== null && x.khoan_nguon !== undefined)
        .map((x) => `${khoa(x.van_ban_dich) || ''}::${chuanHoaMaDieu(x.dieu_dich) || ''}::${x.khoan_dich ?? ''}::${x.phu_luc_dich ?? ''}::${x.loai || ''}::${x.dieu_nguon ?? ''}`),
    );
    const mergedRaw = [];
    const seen = new Set();
    for (const item of [...existingList, ...extractedList]) {
      const kDich = khoa(item.van_ban_dich);
      if (!seenTargetKhoa.has(kDich)) continue;
      if (item.khoan_nguon == null) {
        const baseKey = `${kDich || ''}::${chuanHoaMaDieu(item.dieu_dich) || ''}::${item.khoan_dich ?? ''}::${item.phu_luc_dich ?? ''}::${item.loai || ''}::${item.dieu_nguon ?? ''}`;
        if (specificBaseKeys.has(baseKey)) continue;
      }
      const dk = khoaTrungTacDong(item);
      if (seen.has(dk)) continue;
      seen.add(dk);
      mergedRaw.push(item);
    }

    if (mergedRaw.length === 0) continue;

    const enriched = mergedRaw.map((t) => lamGiauBanGhiTacDong(t, d, fullClauses, so));
    soTepDaGhi += 1;
    soTacDong += enriched.length;
    soTrichDanThayThe += enriched.filter((x) => x.trich_dan_thay_the !== null).length;
    chiTiet.push({ so_hieu: d.so_hieu, slug: d._slug, so_tac_dong: enriched.length });

    if (!dryRun) {
      const payload = {
        van_ban_nguon: d.so_hieu,
        slug_nguon: d._slug,
        hieu_luc_tu: d.hieu_luc_tu ?? existingRec?.hieu_luc_tu ?? null,
        tac_dong: enriched,
      };
      writeFileSync(join(outDir, `${d._slug}.json`), `${JSON.stringify(payload, null, 2)}\n`);
    }
  }

  return { soTepDaGhi, soTacDong, soTrichDanThayThe, chiTiet };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const dryRun = process.argv.includes('--dry-run');
  const res = chayTrichAnhXaSuaDoi(ROOT, { dryRun });
  console.log(
    `${dryRun ? '[DRY-RUN] ' : ''}Đã trích & làm giàu ${res.soTacDong} tác động cấp Điều khoản (${res.soTrichDanThayThe} trích đoạn thay thế nguyên văn) trên ${res.soTepDaGhi} văn bản sửa đổi.`,
  );
}

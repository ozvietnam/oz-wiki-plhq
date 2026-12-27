#!/usr/bin/env node
// Trích xuất & làm giàu ánh xạ sửa đổi / bổ sung / bãi bỏ / tạm ngưng cấp Điều khoản từ toàn văn Nguồn bậc A
// (ưu tiên data/dieu-khoan-day-du/*.dieu.jsonl, dự phòng xac_minh.dieu_khoan) ra data/sua-doi-dieu/<slug-nguon>.json.
//   node tools/trich-anh-xa-sua-doi.mjs [--dry-run]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { boDau, chuanCanh, khoa, napSo, ROOT } from './lib/registry.mjs';
import { docDieuKhoanDayDu } from './lib/dieu-khoan-dist.mjs';
import {
  chuanHoaMaDieu,
  kiemTraSuaDoiDieu,
  napSuaDoiDieu,
  rutTrichDanThayThe,
  timViTriCatDieuGopOcr,
  tinhMangTrongNgoacKep,
} from './lib/sua-doi-dieu.mjs';
import { idDieuKhoan, tinhVanTay } from './lib/van-tay.mjs';

function chuanLead(text) {
  return boDau(String(text || '').normalize('NFC'))
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Thay thế phần nằm trong ngoặc kép bằng khoảng trắng để không bắt nhầm số hiệu/tên văn bản bên trong cụm từ trích dẫn.
 */
function xoaTrongNgoacKep(text) {
  const s = String(text || '');
  if (!s) return '';
  const mask = tinhMangTrongNgoacKep(s);
  let out = '';
  for (let i = 0; i < s.length; i += 1) {
    out += mask[i] ? ' ' : s[i];
  }
  return out.replace(/\s+/g, ' ').trim();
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
    .replace(/\bqhi\s*(\d)\b/g, 'qh1$1')
    .replace(/\bqh(\d)\s+(\d)\b/g, 'qh$1$2')
    .replace(/(\b\d{1,4}\/\s*\d{4}\/)\s*(ttlt|tt|nd|qh|qd|nq)-?\s*[_ ]*\s*([a-z0-9-]*)/g, (_, p1, p2, p3) => {
      const p1Clean = p1.replace(/\s+/g, '');
      const p3Clean = p3.replace(/^[-_\s]+/, '');
      if (!p3Clean) return `${p1Clean}${p2}`;
      return p2 === 'qh' ? `${p1Clean}${p2}${p3Clean}` : `${p1Clean}${p2}-${p3Clean}`;
    })
    .replace(/(\b\d{1,4}\/\d{4}\/[a-z]+)-\s+([a-z0-9]+)/g, '$1-$2')
    .replace(/\/tt-bic\b/g, '/tt-btc')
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
  const quoteIdx = sample.search(/[“"«]\s*(?:[0-9]|dieu\b|điều\b|[a-zđ]\))/i);
  if (quoteIdx > 15) {
    cut = Math.min(cut, quoteIdx);
  }
  if (!nhuSauMatch && cut > 260) {
    const dotMatch = sample.slice(20).match(/\.\s+(?=[A-ZĐ0-9“"«])/);
    if (dotMatch) cut = Math.min(cut, 20 + dotMatch.index + 1);
  }
  const rawLead = sample.slice(0, cut).trim();
  const asciiLead = chuanLead(rawLead).toLowerCase();
  return { rawLead, asciiLead, fullNfc: nfc };
}

function rutDanhSachSoHieuTrongDoan(asciiNorm, selfK = '') {
  const compactUpper = asciiNorm.toUpperCase().replace(/(\d{1,4}\/\d{4}\/)\s+([A-Z])/g, '$1$2');
  const out = [];
  for (const m of compactUpper.matchAll(/\b\d{1,4}\/(?:\d{4}\/)?(?:TTLT|TT|ND|QH|QD|NQ|CT|VBHN)[A-Z0-9-]*\b/g)) {
    const k = khoa(m[0]);
    if (!k || k === selfK) continue;
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

function timMucTieuTrongVanBan(asciiNorm, targets, docNguon = null, { dieuNguon = null, khoanNguon = null } = {}) {
  if (!targets || targets.length === 0) return null;
  const selfK = khoa(docNguon?.so_hieu || '');

  // 1) Khớp số hiệu trực tiếp — nếu số hiệu đầu tiên xuất hiện thuộc văn bản khác không nằm trong targets thì không nhảy cóc sang mệnh đề phụ phía sau
  const dsKhoa = rutDanhSachSoHieuTrongDoan(asciiNorm, selfK);
  if (dsKhoa.length > 0) {
    const firstHit = targets.find((t) => t.khoa === dsKhoa[0]);
    if (firstHit) return firstHit;
    return null;
  }

  // 2) Khớp tên Luật / Bộ luật / Pháp lệnh / Nghị định / Thông tư trong tiêu đề:
  // ưu tiên tên dài hơn trước, khóa biên phải chống nuốt nhầm tiền tố tên Luật khác, và tôn trọng can_cu (nếu có khai báo).
  const candidateTargets = (dieuNguon != null)
    ? targets.filter((t) => targetChoPhepNguon(t, dieuNguon, khoanNguon))
    : targets;
  const sortedTargets = [...candidateTargets].sort(
    (a, b) => chuanLead(b.ten || '').length - chuanLead(a.ten || '').length,
  );
  for (const t of sortedTargets) {
    const tenNorm = chuanLead(t.ten).toLowerCase();
    const docTitleMatch = tenNorm.match(/^((?:luat|bo luat|nghi dinh|thong tu|phap lenh)\s+[a-z0-9 ,-]+?)(?:\s+so\b|\s+nam\b|\s+quy dinh\b|\s+huong dan\b|$)/);
    if (docTitleMatch && docTitleMatch[1].trim().length >= 8) {
      const titleKey = docTitleMatch[1].trim();
      if (!/^(?:luat|bo\s+luat|nghi\s+dinh|thong\s+tu(?:\s+lien\s+tich)?|quyet\s+dinh|phap\s+lenh|nghi\s+quyet)$/.test(titleKey)) {
        const esc = titleKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const reTitle = new RegExp(
          `\\b${esc}\\b(?=(?:$|[.,;:()\\[\\]]|\\s+(?:so\\b|nam\\b|ngay\\b|da\\s+duoc\\b|duoc\\s+(?:sua|bo|ban)\\b|nhu\\s+sau\\b|het\\s+hieu\\b|co\\s+hieu\\b|ban\\s+hanh\\b|hien\\s+hanh\\b|hien\\s+nay\\b|tai\\s+(?:dieu|khoan|diem|phu\\s+luc)\\b|va\\s+(?:luat|bo\\s+luat|phap\\s+lenh|nghi\\s+quyet|nghi\\s+dinh|thong\\s+tu|quyet\\s+dinh)\\b|\\d+[a-z]?\\.\\s)))`,
          'i',
        );
        if (reTitle.test(asciiNorm)) {
          return t;
        }
      }
    }
    if (tenNorm.length >= 20 && asciiNorm.includes(tenNorm.slice(0, 32))) {
      return t;
    }
  }
  return null;
}

/**
 * Kiểm tra xem câu dẫn (đã bỏ ngoặc kép & lịch sử "đã được sửa đổi...") có chỉ đích danh
 * một Luật / Nghị định / Thông tư / số hiệu KHÁC không nằm trong `targets` hay không.
 */
function coVanBanKhacKhongThuocTargets(asciiNorm, docNguon, targets) {
  const selfK = khoa(docNguon?.so_hieu || '');
  const dsKhoa = rutDanhSachSoHieuTrongDoan(asciiNorm, selfK);
  if (dsKhoa.length > 0) {
    // Nếu số hiệu đầu tiên không nằm trong targets → điều/khoản này đang sửa văn bản khác
    if (!targets.some((t) => t.khoa === dsKhoa[0])) return true;
    // Nếu trong cùng câu còn nêu thêm văn bản khác ngoài targets ở mệnh đề chính → không kế thừa mù
    if (dsKhoa.some((k) => !targets.some((t) => t.khoa === k))) {
      // Cho phép trường hợp câu dẫn đích danh target đầu tiên rồi giải thích căn cứ "quy định chi tiết Nghị định X"
      const idxFirst = asciiNorm.toUpperCase().indexOf(dsKhoa[0].split('/')[0]);
      if (idxFirst === -1) return true;
    }
    return false;
  }

  if (timMucTieuTrongVanBan(asciiNorm, targets, docNguon) !== null) return false;

  // Nêu đích danh "của Luật/Bộ luật/Pháp lệnh/Nghị định/Thông tư <tên khác>" (không phải "Luật này"/"Thông tư này")
  if (
    /(?:\bcua|\btai)\s+(?:luat|bo\s+luat|phap\s+lenh|nghi\s+quyet|nghi\s+dinh|thong\s+tu(?:\s+lien\s+tich)?|quyet\s+dinh)\s+(?!nay\b|so\s*$)[a-z0-9]{2,}/i.test(asciiNorm)
  ) {
    return true;
  }
  return false;
}

function coTieuDeThuocVanBanKhac(asciiNorm, targets, allowExclusion, docNguon = null, srcCtx = {}) {
  if (coVanBanKhacKhongThuocTargets(asciiNorm, docNguon, targets)) return true;
  if (!allowExclusion) return false;
  if (timMucTieuTrongVanBan(asciiNorm, targets, docNguon, srcCtx) !== null) return false;
  if (/mot\s+so\s+dieu\s+cua\s+(?:luat|bo\s+luat|phap\s+lenh|nghi\s+dinh|thong\s+tu)\b/.test(asciiNorm)) {
    return true;
  }
  return /^dieu\s+\d+[a-z]?\.\s+/.test(asciiNorm);
}

function boMenhDePhu(ascii) {
  return ascii
    .replace(/\bda\s+duoc\s+sua\s+doi[^.]*?(?:\b(?:boi|tai|theo)\b[^]*?)(?=\bnhu\s+sau\b|\.|;|$)/g, ' ')
    .replace(/\bduoc\s+sua\s+doi,\s*bo\s+sung\s+(?:tai|boi|theo)\b[^]*?(?=\bnhu\s+sau\b|\.|;|$)/g, ' ')
    .replace(/\b(?:sau|truoc)\s+dieu\s+\d+[a-z]?\b/g, ' ');
}

function laMucThuTucCuoi(ascii) {
  return /^(?:hieu\s+luc\s+thi\s+hanh|dieu\s+khoan\s+thi\s+hanh|trach\s+nhiem\s+thi\s+hanh|to\s+chuc\s+thuc\s+hien|quy\s+dinh\s+chuyen\s+tiep|dieu\s+khoan\s+chuyen\s+tiep)\b/.test(ascii);
}

function nhanDienLoaiTacDong(asciiSeg, fullAscii = '') {
  if (/\btam\s+ngung\b/.test(asciiSeg)) return 'TAM_NGUNG';
  if (/\bthay\s+the\s+(?:cac\s+)?(?:tu,\s*)?cum\s+tu\b/.test(asciiSeg) || (/\bcum\s+tu\b/.test(asciiSeg) && /\b(?:bang|boi|thanh)\s+(?:cum\s+tu\s+)?/.test(asciiSeg))) {
    return 'THAY_THE_CUM_TU';
  }
  if (
    /\bdinh\s+chinh\b/.test(asciiSeg)
    || (/\btai\b[^:]{0,200}\bda\s+in\s+la\b/.test(asciiSeg) && /\bs\s*ua\s+l\s*ai\s+la\b/.test(fullAscii || asciiSeg))
  ) {
    return 'SUA_DOI';
  }
  const coBaiBo = /\bbai\s+bo\b|\bhet\s+hieu\s+luc\b|\bco\s+hieu\s+luc\s+den\s+ngay\b/.test(asciiSeg);
  const coSuaDoi = /\bsua\s+doi\b|\bthay\s+the\b|\bkeo\s+dai\s+thoi\s+han\b/.test(asciiSeg);
  const coBoSung = /\bbo\s+sung\b/.test(asciiSeg);
  if (coBaiBo && /\b(?:thong\s+tu|nghi\s+dinh|quyet\s+dinh|luat)\s+nay\s+bai\s+bo\s*:/.test(asciiSeg)) {
    return 'BAI_BO';
  }
  if (coBaiBo && !coSuaDoi && !coBoSung) return 'BAI_BO';
  if (coBoSung && !coSuaDoi && !coBaiBo) return 'BO_SUNG';
  if (coSuaDoi) return 'SUA_DOI';
  if (coBaiBo) return 'BAI_BO';
  if (coBoSung) return 'BO_SUNG';
  return null;
}

function tachDieuVaKhoan(asciiSeg, selfDieu, _hasKhoan) {
  let body = asciiSeg.replace(/\b(?:thong\s+tu|nghi\s+dinh|quyet\s+dinh|luat|phap\s+lenh|nghi\s+quyet)\s+nay\b.*$/i, (m) => (
    /\b\d{1,4}\/\d{4}\//.test(m) ? m : ''
  ));
  if (selfDieu != null) {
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

    // Khi "bổ sung khoản X vào sau/trước khoản Y Điều Z", khoản đích tồn tại trong văn bản bị sửa là khoản Y.
    const beforeNormalized = beforeSlice.replace(
      /\bbo\s+sung\s+(?:cac\s+)?khoan\s+\d+[a-z]?(?:\s*(?:,|va)\s*(?:khoan\s+)?\d+[a-z]?)*\s+vao\s+(?:sau|truoc)\s+(khoan\s+\d+[a-z]?)\b/gi,
      '$1',
    );
    const khoanNums = [];
    const khoanBlock = beforeNormalized.match(/(?:cac\s+)?khoan\s+\d+[a-z]?(?:\s*(?:,|va)\s*(?:khoan\s+)?\d+[a-z]?)*\s*$/i);
    if (khoanBlock && /\bkhoan\s+\d/.test(khoanBlock[0])) {
      for (const km of khoanBlock[0].matchAll(/\b(\d+[a-z]?)\b/g)) {
        if (!khoanNums.includes(km[1])) khoanNums.push(km[1]);
      }
    } else {
      for (const km of beforeNormalized.matchAll(/\bkhoan\s+(\d+[a-z]?)\b/g)) {
        if (!khoanNums.includes(km[1])) khoanNums.push(km[1]);
      }
    }

    let khoanDich = khoanNums.length > 0 ? khoanNums.join(', ') : null;
    if (!khoanDich) {
      // Nếu không có khoản mà ghi trực tiếp "điểm a, điểm b Điều X" thì giữ điểm để không gán nhầm khoan_dich = null (toàn Điều)
      const diemMatches = [...beforeSlice.matchAll(/\bdiem\s+([a-z0-9]+)\b/g)].map((x) => x[1]);
      if (diemMatches.length > 0) {
        khoanDich = `điểm ${[...new Set(diemMatches)].join(', ')}`;
      }
    }

    out.push({
      dieu_dich: dieuCode,
      khoan_dich: khoanDich,
      phu_luc_dich: null,
    });

    // Hỗ trợ liệt kê nhiều Điều liên tiếp sau một chữ "Điều", vd: "Điều 8, 9, 11, 12, 13 và 15 Mục I..."
    const afterTail = body.slice(prevEnd);
    const listMatch = afterTail.match(/^((?:\s*(?:,|va)\s*\d+[a-z]?)+)(?=\s+(?:muc|chuong|phan|cua|luat|bo|nghi|thong|quyet|phap|ngay|het|co\s+hieu\s+luc)\b|$)/i);
    if (listMatch) {
      for (const em of listMatch[1].matchAll(/\b(\d+[a-z]?)\b/g)) {
        const extraCode = chuanHoaMaDieu(em[1]);
        if (extraCode && extraCode !== dieuCode) {
          out.push({
            dieu_dich: extraCode,
            khoan_dich: khoanDich,
            phu_luc_dich: null,
          });
        }
      }
      prevEnd += listMatch[0].length;
    }
  }
  return out;
}

/**
 * Rút tên Phụ lục đích từ văn bản giữ nguyên chữ hoa/thường:
 * chuẩn hóa lỗi OCR `Phụ lục Ill` → `Phụ lục III`, `Phụ lục Il` → `Phụ lục II` và chỉ khớp số La Mã IN HOA `[IVXLCDM]+`.
 */
export function tachPhuLucDich(rawSeg) {
  const nfc = String(rawSeg || '').normalize('NFC')
    .replace(/\b(Ph[ụu]\s+l[ụu]c\s+(?:s[ốo]\s+)?)Ill\b/g, '$1III')
    .replace(/\b(Ph[ụu]\s+l[ụu]c\s+(?:s[ốo]\s+)?)Il\b/g, '$1II')
    .replace(/\b(Ph[ụu]\s+l[ụu]c\s+(?:s[ốo]\s+)?)I1\b/g, '$1II');

  // Bỏ vế sau "bằng Phụ lục ..." / "tương ứng bằng ..." để chỉ lấy Phụ lục của văn bản đích
  const beforeBang = nfc.split(/\b(?:tương\s+ứng\s+)?(?:bằng|bang|thành\s+[^.;]*?\btại)\s+(?:các\s+|cac\s+)?(?:Ph[ụu]\s+l[ụu]c|Mẫu|Mau|Mục|Muc)\b/i)[0] || nfc;
  const out = [];
  const seen = new Set();
  for (const m of beforeBang.matchAll(/\b(?:Ph[ụu]\s+l[ụu]c|PHỤ\s+LỤC|PHU\s+LUC)\s+(?:s[ốo]\s+)?([IVXLCDM]+|\d+[a-zA-Z]?)\b/g)) {
    const code = m[1].toUpperCase();
    if (!seen.has(code)) {
      seen.add(code);
      out.push(`Phụ lục ${code}`);
    }
  }
  if (out.length === 0 && /\bPh[ụu]\s+l[ụu]c\s+ban\s+(?:hành|hanh)\s+(?:kèm|kem)\s+theo\b/i.test(beforeBang)) {
    out.push('Phụ lục');
  }
  return out;
}

/**
 * Phân tích trường `can_cu` trong `registry/` để biết mỗi `target` được sửa tại `(dieu, khoan)` nguồn nào (nếu có khai báo).
 * @returns {Map<number, Set<number>|null>} Map dieuNguon -> Set(khoanNguon) hoặc null (cho phép mọi khoản của Điều đó).
 */
function phanTichCanCuNguon(canCu) {
  const allowed = new Map();
  if (!canCu) return allowed;
  const cc = suaOcrPhoBien(chuanLead(canCu).toLowerCase())
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[–—]/g, '-');
  const dieuMatches = [...cc.matchAll(/\bdieu\s+(\d+)(?:\s*-\s*(\d+))?\b/g)];
  if (dieuMatches.length === 0) return allowed;

  const bungSoKhoan = (s) => {
    const res = [];
    for (const seg of s.matchAll(/\bkhoan\s+([0-9,\s-]+)/g)) {
      for (const tok of seg[1].split(/[,]/)) {
        const rm = tok.trim().match(/^(\d+)\s*-\s*(\d+)$/);
        if (rm) {
          const a = Number(rm[1]);
          const b = Number(rm[2]);
          if (b >= a && b - a <= 50) {
            for (let x = a; x <= b; x += 1) res.push(x);
          }
        } else if (/^\d+$/.test(tok.trim())) {
          res.push(Number(tok.trim()));
        }
      }
    }
    return res;
  };

  let prevEnd = 0;
  for (const dm of dieuMatches) {
    const dStart = Number(dm[1]);
    const dEnd = dm[2] && Number(dm[2]) >= dStart && Number(dm[2]) - dStart <= 50 ? Number(dm[2]) : dStart;
    const before = cc.slice(prevEnd, dm.index);
    const after = cc.slice(dm.index + dm[0].length, dm.index + dm[0].length + 28);
    prevEnd = dm.index + dm[0].length;

    const khoansBefore = bungSoKhoan(before);
    const khoansAfter = khoansBefore.length === 0 ? bungSoKhoan(after.match(/^\s*khoan\s+[0-9,\s-]+/)?.[0] || '') : [];
    const ks = [...khoansBefore, ...khoansAfter];

    for (let dNum = dStart; dNum <= dEnd; dNum += 1) {
      if (ks.length === 0 || dEnd > dStart) {
        allowed.set(dNum, null);
      } else if (allowed.has(dNum)) {
        const cur = allowed.get(dNum);
        if (cur !== null) ks.forEach((k) => cur.add(k));
      } else {
        allowed.set(dNum, new Set(ks));
      }
    }
  }
  return allowed;
}

function targetChoPhepNguon(target, dieuNguon, khoanNguon) {
  if (!target?.allowedSources || target.allowedSources.size === 0) return true;
  const dNum = Number(dieuNguon);
  if (!target.allowedSources.has(dNum)) return false;
  const kSet = target.allowedSources.get(dNum);
  if (kSet === null || khoanNguon === null || khoanNguon === undefined) return true;
  return kSet.has(Number(khoanNguon));
}

/**
 * Tách các tiểu mục con khi 1 Điều gộp nhiều khoản `1. ... 2. ...` hoặc điểm `a) ... b) ...`,
 * đồng thời cắt bỏ triệt để phần Điều tiếp theo bị OCR gộp nhầm (vd Điều 25 Luật Chứng khoán ở cuối Điều 24 35/2018/QH14).
 */
function moRongTieuMuc(clauses, targets, docNguon = null) {
  const expanded = [];
  const existingDieuNums = new Set(clauses.map((c) => Number(c.dieu)));

  for (const rec of clauses) {
    const rawFullNfc = String(rec.noi_dung || '').normalize('NFC').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const inQuoteFull = tinhMangTrongNgoacKep(rawFullNfc);
    const cutIdx = timViTriCatDieuGopOcr(rawFullNfc, inQuoteFull);
    const nfc = rawFullNfc.slice(0, cutIdx).trim();

    const { rawLead } = layPhanMoDau(nfc);
    const colonBulletMatch = nfc.match(/^[^:]{0,240}:\s*a\)\s/i);
    const headerBeforeBulletList = colonBulletMatch
      ? boMenhDePhu(suaOcrPhoBien(chuanLead(xoaTrongNgoacKep(colonBulletMatch[0])).toLowerCase()))
      : null;
    const isListWithMultiDocHeader = Boolean(
      headerBeforeBulletList
      && /\b(?:cac\s+van\s+ban|cac\s+quy\s+dinh|thong\s+tu|nghi\s+dinh)\s+sau\s+day\s+(?:het\s+hieu\s+luc|bai\s+bo)\b/.test(headerBeforeBulletList)
      && !timMucTieuTrongVanBan(headerBeforeBulletList, targets, docNguon, { dieuNguon: rec.dieu, khoanNguon: rec.khoan ?? null }),
    );
    const parentLeadClean = boMenhDePhu(suaOcrPhoBien(chuanLead(xoaTrongNgoacKep(rawLead)).toLowerCase()));
    const parentTarget = isListWithMultiDocHeader
      ? null
      : timMucTieuTrongVanBan(parentLeadClean, targets, docNguon, { dieuNguon: rec.dieu, khoanNguon: rec.khoan ?? null });
    const parentIsForeign = !parentTarget && !isListWithMultiDocHeader && coVanBanKhacKhongThuocTargets(parentLeadClean, docNguon, targets);

    if (!parentIsForeign) {
      const ascii = suaOcrPhoBien(chuanLead(nfc).toLowerCase());
      // Case A: Cấp Điều (khoan null) nhưng chứa các khoản `1. ... 2. ...` sửa đổi trực tiếp (vd 35/2018 Điều 24, 28/2018 Điều 3)
      const splitPartsA = (rec.khoan == null && /\bmot\s+so\s+dieu\s+cua\b/.test(ascii.slice(0, 240)) && /\s1\.\s+/.test(nfc))
        ? nfc.split(/(?=(?<!(?:Điều|Điêu|Dieu)\s)\b\d{1,2}\.\s+(?:Sửa|Bổ|Bỗ|Bô|Bãi|Thay|Điều|Khoản|Điểm))/).slice(1)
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
        // Nếu bản ghi đã có `rec.khoan != null` nhưng OCR giữ phần tiêu đề `Điều N ... như sau: <khoan>. ...` ở đầu
        let effectiveSlice = nfc;
        if (rec.khoan != null) {
          const reDieuWrap = new RegExp(`^(?:Điều|Điêu|Dieu)\\s+${rec.dieu}[a-z]?\\s*\\..*?\\bnhư\\s+sau\\s*:\\s*(?=${rec.khoan}\\.\\s)`, 'i');
          const mWrap = effectiveSlice.match(reDieuWrap);
          if (mWrap && mWrap[0].length < 650) {
            effectiveSlice = effectiveSlice.slice(mWrap[0].length).trim();
          }
        }
        const caseCItems = [];
        // Case C: Điều hiệu lực thi hành có nhiều khoản 1. ... 2. Các quy định tại Điều ... / Thông tư này bãi bỏ ...
        if (rec.khoan == null && laMucThuTucCuoi(ascii.replace(/^dieu\s+\d+[a-z]?\.\s*/, '')) && /\s2\.\s+/.test(nfc)) {
          const effParts = nfc.split(/(?=(?<!(?:Điều|Điêu|Dieu)\s)\b\d{1,2}\.\s+(?:Các\s+quy\s+định|Thông\s+tư|Nghị\s+định|Quyết\s+định|Bãi\s+bỏ|Bãi|Thay|Sửa|Hết|Quy\s+định))/i);
          for (const ep of effParts.slice(1)) {
            const trimmedEp = ep.trim();
            const km = trimmedEp.match(/^(\d{1,2})\.\s+/);
            if (km && Number(km[1]) >= 2 && !/\b(?:bãi\s+bỏ|hết\s+hiệu\s+lực)\b[^:]{0,120}:\s*a\)/i.test(trimmedEp)) {
              caseCItems.push({
                rec,
                rawSlice: trimmedEp,
                subMode: true,
                inheritedTarget: parentTarget,
                subKhoan: Number(km[1]),
              });
            }
          }
        }

        // Case B preview trước khi đẩy `effectiveSlice`: nếu khoản là danh sách liệt kê `: a) ...; b) ...` nhiều văn bản
        // (không có mục tiêu chung ở phần đầu), không đẩy cả khối gộp tránh rò `Điều X` từ điểm c)/d) sang văn bản ở điểm a).
        const asciiWin = ascii.slice(0, 1600);
        const isMultiBulletList = !parentTarget
          && /\b(?:(?:cac\s+van\s+ban|cac\s+quy\s+dinh|thong\s+tu|nghi\s+dinh)\s+sau\s+day\s+het\s+hieu\s+luc|bai\s+bo)\b[^:]{0,140}:\s*a\)/i.test(asciiWin);
        if (!isMultiBulletList) {
          expanded.push({ rec, rawSlice: effectiveSlice, subMode: false, inheritedTarget: parentTarget, subKhoan: null });
        }
        expanded.push(...caseCItems);
      }

      // Case B: Chứa liệt kê điểm sửa đổi/bãi bỏ `a) ... b) ...` (chỉ mở rộng khi điều/khoản cha không thuộc văn bản ngoại lai)
      const asciiWin = ascii.slice(0, 1600);
      if (/\b(?:mot\s+so\s+dieu\s+cua|bai\s+bo\s+mot\s+(?:phan|so)(?:\s+(?:quy\s+dinh|cac\s+van\s+ban))?|(?:cac\s+van\s+ban|cac\s+quy\s+dinh|thong\s+tu|nghi\s+dinh)\s+sau\s+day\s+het\s+hieu\s+luc)\b/.test(asciiWin) || /\bbai\s+bo\s*:/.test(asciiWin)) {
        const mStart = asciiWin.match(/\bnhu\s+sau\s*:|\bbai\s+bo\s*:|\bbai\s+bo\s+mot\s+(?:phan|so)\b|\bhet\s+hieu\s+luc\b/);
        const idxStart = mStart ? mStart.index : 0;
        const tail = nfc.slice(idxStart);
        const subRe = /(?:^|[;\s])([a-zđ]\)\s+(?:Điều|Khoản|Điểm|Sửa|Bổ|Bỗ|Bãi|Thay|khoản|điểm|Bãi bỏ|Chương|Mục|Phần|Phụ\s+lục|Thông\s+tư|Nghị\s+định|Quyết\s+định|Luật|Pháp\s+lệnh|Nghị\s+quyết))/gi;
        const subStarts = [];
        for (const sm of tail.matchAll(subRe)) {
          const offsetInTail = sm.index + sm[0].length - sm[1].length;
          subStarts.push(offsetInTail);
        }
        for (let si = 0; si < subStarts.length; si += 1) {
          const startPos = subStarts[si];
          const endPos = si + 1 < subStarts.length ? subStarts[si + 1] : tail.length;
          const cleanSp = tail.slice(startPos, endPos).trim().replace(/^[a-zđ]\)\s+/i, '');
          if (cleanSp.length < 12) continue;
          const absPos = idxStart + startPos;
          const khoanBefore = [...nfc.slice(0, absPos).matchAll(/(?:^|[.\s])(\d{1,2})\.\s+/g)];
          const spSubKhoan = (rec.khoan == null && khoanBefore.length > 0)
            ? Number(khoanBefore[khoanBefore.length - 1][1])
            : null;
          const soHieuTrongSp = cleanSp.includes(';')
            ? rutDanhSachSoHieuTrongDoan(suaOcrPhoBien(chuanLead(cleanSp).toLowerCase()), khoa(docNguon?.so_hieu || ''))
            : [];
          if (soHieuTrongSp.length >= 2) {
            for (const subSemi of cleanSp.split(/\s*;\s+/)) {
              const s = subSemi.trim();
              if (s.length >= 12) {
                expanded.push({ rec, rawSlice: s, subMode: true, inheritedTarget: parentTarget, subKhoan: spSubKhoan });
              }
            }
          } else {
            expanded.push({ rec, rawSlice: cleanSp, subMode: true, inheritedTarget: parentTarget, subKhoan: spSubKhoan });
          }
        }
      }
    }

    // Case A2: Chỉ cứu phần `Điều M` bị OCR gộp ở cuối khoản trước nếu `Điều M` chưa có bản ghi riêng VÀ nêu đích danh văn bản trong `targets`
    if (cutIdx < rawFullNfc.length) {
      const embTail = rawFullNfc.slice(cutIdx).trim();
      const mEmbDieu = embTail.match(/^(?:Điều|Điêu|Dieu)\s+(\d+)/i);
      const embDieuNum = mEmbDieu ? Number(mEmbDieu[1]) : null;
      if (embDieuNum && !existingDieuNums.has(embDieuNum)) {
        const { rawLead: embRawLead } = layPhanMoDau(embTail);
        const embLeadClean = boMenhDePhu(suaOcrPhoBien(chuanLead(xoaTrongNgoacKep(embRawLead)).toLowerCase()));
        const embTarget = timMucTieuTrongVanBan(embLeadClean, targets, docNguon, { dieuNguon: embDieuNum, khoanNguon: null });
        if (embTarget && !coVanBanKhacKhongThuocTargets(embLeadClean, docNguon, targets)) {
          const embCut2 = timViTriCatDieuGopOcr(embTail);
          const embSafe = embTail.slice(0, embCut2).trim();
          const embParts = embSafe.split(/(?=\b\d{1,2}\.\s+(?:Sửa|Bổ|Bỗ|Bãi|Thay|Điều|Khoản|Điểm))/);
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
      }
    }
  }
  return expanded;
}

/**
 * Rút bổ sung từ metadata `quan_he.{sua_doi,bai_bo,tam_ngung}` đã đối chiếu bậc A trong `registry/`
 * cho các văn bản mới chưa có tệp biên tập sẵn: tách từng vế theo `;`, nhận diện đúng `BAI_BO` từng vế và đọc đủ `khoản`/`điểm` trước `Điều`.
 */
export function trichTuQuanHeRegistry(docNguon, clauses, targets) {
  const out = [];
  if (!clauses || clauses.length === 0) return out;
  for (const t of targets) {
    if (!t.pham_vi || !t.can_cu) continue;
    const pvOrigNoParen = String(t.pham_vi).normalize('NFC').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    const pvAsciiFull = suaOcrPhoBien(chuanLead(pvOrigNoParen).toLowerCase());
    if (!pvAsciiFull || /^toan\s+bo\b/.test(pvAsciiFull)) continue;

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

    const defaultLoai = t.loai_qh === 'bai_bo' ? 'BAI_BO' : (t.loai_qh === 'tam_ngung' ? 'TAM_NGUNG' : 'SUA_DOI');
    const canCu = khoanNguon != null
      ? `Điều ${dieuNguon} khoản ${khoanNguon} ${docNguon.so_hieu}`
      : `Điều ${dieuNguon} ${docNguon.so_hieu}`;
    const trichYeu = String(srcRec.noi_dung || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 180);

    const veOrigList = pvOrigNoParen.split(/\s*;\s*/).map((s) => s.trim()).filter(Boolean);
    let lastLoai = defaultLoai;
    const seenInTarget = new Set();

    for (const veOrig of veOrigList) {
      const veAscii = suaOcrPhoBien(chuanLead(veOrig).toLowerCase());
      const segLoai = nhanDienLoaiTacDong(veAscii) || lastLoai;
      lastLoai = segLoai;

      const dichList = tachDieuVaKhoan(veAscii, null, true);
      if (dichList.length > 0) {
        for (const item of dichList) {
          const key = `D:${item.dieu_dich}|K:${item.khoan_dich ?? ''}|L:${segLoai}`;
          if (seenInTarget.has(key)) continue;
          seenInTarget.add(key);
          out.push({
            van_ban_dich: t.so_hieu,
            dieu_dich: /^\d+$/.test(item.dieu_dich) ? Number(item.dieu_dich) : item.dieu_dich,
            khoan_dich: item.khoan_dich,
            phu_luc_dich: null,
            loai: segLoai,
            dieu_nguon: dieuNguon,
            khoan_nguon: khoanNguon,
            tu_ngay: t.tu_ngay || docNguon.hieu_luc_tu || null,
            trang_pdf: srcRec.trang_pdf ?? null,
            can_cu: canCu,
            trich_yeu: trichYeu,
          });
        }
      }
      if (
        dichList.length === 0
        || (segLoai === 'BAI_BO' && /(?:,|và|\bva\b)\s*(?:các\s+)?(?:Ph[ụu]\s+l[ụu]c|PHỤ\s+LỤC|PHU\s+LUC)\s+(?:s[ốo]\s+)?(?:[IVXLCDM]+|\d+[a-zA-Z]?)\b/i.test(veOrig))
      ) {
        for (const pl of tachPhuLucDich(veOrig)) {
          const key = `PL:${pl}|L:${segLoai}`;
          if (seenInTarget.has(key)) continue;
          seenInTarget.add(key);
          out.push({
            van_ban_dich: t.so_hieu,
            dieu_dich: null,
            khoan_dich: null,
            phu_luc_dich: pl,
            loai: segLoai,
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
  }
  return out;
}

/**
 * Trích danh sách tác động từ toàn bộ các bản ghi điều khoản Nguồn bậc A của 1 văn bản sửa đổi.
 */
export function trichTacDongVanBan(docNguon, clauses, rawTargets, yamlClauses = []) {
  const targets = rawTargets.map((t) => ({
    ...t,
    allowedSources: phanTichCanCuNguon(t.can_cu),
  }));
  const tacDong = [];
  const seen = new Set();
  const dieuContext = new Map(); // dieu_nguon -> target | '__SKIP_OTHER__'
  const suaDoiTargets = targets.filter((t) => t.loai_qh === 'sua_doi');
  const titleTarget = timMucTieuTrongVanBan(boDau(docNguon.ten || '').toLowerCase(), targets, docNguon);
  const allowExclusion = targets.length > 1
    || /\b(?:\d+\s+luat|cac\s+luat|nhieu\s+luat|mot\s+so\s+thong\s+tu|mot\s+so\s+nghi\s+dinh|luat\s+co\s+lien\s+quan)\b/i.test(boDau(docNguon.ten || ''));

  // Pass 1: Xác định ngữ cảnh target ở cấp Điều cha (sau khi cắt phần Điều tiếp theo bị OCR gộp nhầm)
  for (const rec of [...yamlClauses, ...clauses]) {
    const rawNfc = String(rec.noi_dung || '').normalize('NFC').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const safeNfc = rawNfc.slice(0, timViTriCatDieuGopOcr(rawNfc)).trim();
    const { rawLead } = layPhanMoDau(safeNfc);
    const norm = boMenhDePhu(suaOcrPhoBien(chuanLead(xoaTrongNgoacKep(rawLead)).toLowerCase()));
    const srcCtx = { dieuNguon: rec.dieu, khoanNguon: rec.khoan ?? null };
    const t = timMucTieuTrongVanBan(norm, targets, docNguon, srcCtx);
    if (t && !dieuContext.has(String(rec.dieu))) {
      dieuContext.set(String(rec.dieu), t);
    } else if ((rec.khoan == null || rec.khoan === undefined) && coTieuDeThuocVanBanKhac(norm, targets, allowExclusion, docNguon, srcCtx)) {
      if (!dieuContext.has(String(rec.dieu))) {
        dieuContext.set(String(rec.dieu), '__SKIP_OTHER__');
      }
    }
  }

  const workItems = moRongTieuMuc(clauses, targets, docNguon);

  for (const { rec, rawSlice, subMode, inheritedTarget, subKhoan } of workItems) {
    const { rawLead, asciiLead } = layPhanMoDau(rawSlice);
    if (!asciiLead) continue;

    const cleanStart = suaOcrPhoBien(asciiLead).replace(/^\s*\d+[a-z]?[.:]\s*/, '');
    if (!subMode && laMucThuTucCuoi(cleanStart) && !/\b(?:bai\s+bo|het\s+hieu\s+luc)\b.*\bdieu\s+\d+/.test(cleanStart)) {
      continue;
    }

    const unquotedLead = suaOcrPhoBien(chuanLead(xoaTrongNgoacKep(rawLead)).toLowerCase()).replace(/^\s*\d+[a-z]?[.:]\s*/, '');
    const strippedUnquoted = boMenhDePhu(unquotedLead);
    const stripped = boMenhDePhu(cleanStart);
    const effKhoanNguon = rec.khoan ?? subKhoan ?? null;
    const srcCtx = { dieuNguon: rec.dieu, khoanNguon: effKhoanNguon };

    // Nếu tiểu mục nêu đích danh văn bản khác không nằm trong targets → loại bỏ tuyệt đối, không kế thừa mù inheritedTarget!
    if (coVanBanKhacKhongThuocTargets(strippedUnquoted, docNguon, targets)) {
      continue;
    }

    const parentCtx = dieuContext.get(String(rec.dieu));
    let clauseTarget = timMucTieuTrongVanBan(strippedUnquoted, targets, docNguon, srcCtx);
    if (!clauseTarget) {
      if (coTieuDeThuocVanBanKhac(strippedUnquoted, targets, allowExclusion, docNguon, srcCtx)) continue;
      if (inheritedTarget && targetChoPhepNguon(inheritedTarget, rec.dieu, effKhoanNguon)) {
        clauseTarget = inheritedTarget;
      }
    }
    if (!clauseTarget) {
      if (parentCtx === '__SKIP_OTHER__') continue;
      if (
        subMode
        && /\bdieu\s+\d+[a-z]?\s+(?:cua\s+)?(?:luat|bo\s+luat|phap\s+lenh|nghi\s+quyet|nghi\s+dinh|thong\s+tu(?:\s+lien\s+tich)?|quyet\s+dinh)\s+nay\b/.test(strippedUnquoted)
      ) {
        continue;
      }
      const byCanCu = targets.filter((t) => t.allowedSources.size > 0 && targetChoPhepNguon(t, rec.dieu, effKhoanNguon));
      if (byCanCu.length === 1) {
        clauseTarget = byCanCu[0];
      } else {
        if (allowExclusion && !parentCtx) continue;
        const cand = (parentCtx && parentCtx !== '__SKIP_OTHER__')
          ? parentCtx
          : (targets.length === 1 ? targets[0] : (suaDoiTargets.length === 1 ? suaDoiTargets[0] : titleTarget));
        if (cand && targetChoPhepNguon(cand, rec.dieu, effKhoanNguon)) {
          clauseTarget = cand;
        }
      }
    }
    if (!clauseTarget) continue;

    const safeParentNfc = String(rec.noi_dung || '').slice(0, timViTriCatDieuGopOcr(String(rec.noi_dung || '')));
    const parentAsciiWin = suaOcrPhoBien(chuanLead(safeParentNfc).toLowerCase()).slice(0, 1600);
    const fullSliceAscii = suaOcrPhoBien(chuanLead(rawSlice).toLowerCase());
    const implicitBaiBo = subMode && (
      /\bbai\s+bo\s*:/.test(parentAsciiWin)
      || /\b(?:bai\s+bo\s+mot\s+(?:phan|so)|het\s+hieu\s+luc)\b/.test(parentAsciiWin)
      || (clauseTarget.loai_qh === 'bai_bo' && suaDoiTargets.length === 0)
    );

    const segments = /\b(?:sua\s+doi|bo\s+sung)\b/.test(stripped) && /\b(?:va|;)\s*bai\s+bo\b/.test(stripped)
      ? stripped.split(/(?=(?:\bva|;)\s*bai\s+bo\b)/)
      : [stripped];

    for (const seg of segments) {
      const startsWithVerb = /^(?:sua\s+doi|bo\s+sung|thay\s+the|bai\s+bo|tam\s+ngung)\b/.test(seg.trim());
      const loai = (implicitBaiBo && !startsWithVerb)
        ? 'BAI_BO'
        : (nhanDienLoaiTacDong(seg, fullSliceAscii) || (implicitBaiBo ? 'BAI_BO' : null));
      if (!loai) continue;
      // Tìm Điều đích trên chuỗi đã bỏ ngoặc kép để không bốc nhầm "Điều X" nằm trong cụm từ thay thế
      const segUnquoted = segments.length === 1 ? strippedUnquoted : seg;
      let dichList = tachDieuVaKhoan(segUnquoted, rec.dieu, effKhoanNguon != null || subMode);
      const leadBeforeDocDateTitle = xoaTrongNgoacKep(rawLead).replace(/(?:\b\d{1,4}\/\d{4}\/[A-ZĐ0-9-]+)\s+ngày\s+\d+[\s\S]*$/i, '').trim();
      if (dichList.length === 0) {
        const phuLucs = tachPhuLucDich(leadBeforeDocDateTitle);
        dichList = phuLucs.map((pl) => ({ dieu_dich: null, khoan_dich: null, phu_luc_dich: pl }));
      } else if (loai === 'BAI_BO') {
        if (/(?:,|và|\bva\b)\s*(?:các\s+)?(?:Ph[ụu]\s+l[ụu]c|PHỤ\s+LỤC|PHU\s+LUC)\s+(?:s[ốo]\s+)?(?:[IVXLCDM]+|\d+[a-zA-Z]?)\b/i.test(leadBeforeDocDateTitle)) {
          for (const pl of tachPhuLucDich(leadBeforeDocDateTitle)) {
            if (!dichList.some((x) => x.phu_luc_dich === pl)) {
              dichList.push({ dieu_dich: null, khoan_dich: null, phu_luc_dich: pl });
            }
          }
        }
      }
      if (dichList.length === 0) continue;

      for (const item of dichList) {
        if (
          item.dieu_dich != null
          && effKhoanNguon == null
          && !subMode
          && item.dieu_dich === chuanHoaMaDieu(rec.dieu)
          && item.khoan_dich == null
          && (targets.length > 1 || /^dieu\s+\d+[a-z]?\.\s+(?:sua\s+doi|bo\s+sung|bai\s+bo)[^.]*?\bmot\s+so\s+(?:dieu|quy\s+dinh)/i.test(suaOcrPhoBien(asciiLead)))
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
  let fallbackQuote = null;
  if (
    !quoteRes
    && recNguon
    && typeof t.trich_dan_thay_the === 'string'
    && t.trich_dan_thay_the.length >= 15
    && Array.isArray(t.vi_tri_trich_dan)
    && t.vi_tri_trich_dan.length === 2
  ) {
    const [fs, fe] = t.vi_tri_trich_dan;
    if (Number.isInteger(fs) && Number.isInteger(fe) && recNguon.noi_dung.slice(fs, fe) === t.trich_dan_thay_the) {
      fallbackQuote = { trich_dan_thay_the: t.trich_dan_thay_the, vi_tri_trich_dan: [fs, fe] };
    }
  }
  const finalQuote = quoteRes || fallbackQuote;

  return {
    van_ban_dich: docDich?.so_hieu || t.van_ban_dich,
    slug_dich: slugDich,
    dieu_dich: t.dieu_dich ?? null,
    id_dieu_dich: idDieuDich,
    khoan_dich: t.khoan_dich ?? null,
    ...(t.diem_dich !== undefined ? { diem_dich: t.diem_dich } : {}),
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
    trich_dan_thay_the: finalQuote ? finalQuote.trich_dan_thay_the : null,
    vi_tri_trich_dan: finalQuote ? finalQuote.vi_tri_trich_dan : null,
  };
}

export function chayTrichAnhXaSuaDoi(root = ROOT, { dryRun = false, reextractSlugs = null } = {}) {
  const so = napSo(root);
  const { fullBySlug } = docDieuKhoanDayDu(root);
  const hienCo = napSuaDoiDieu(root);
  const reextractSet = reextractSlugs ? new Set(reextractSlugs) : null;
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
    const forceReextract = Boolean(reextractSet && reextractSet.has(d._slug));

    // Bảo toàn 100% các tệp đã tồn tại / biên tập tay trên kho (chỉ làm giàu khóa chuẩn, SHA-256 & trích đoạn thay thế);
    // chỉ chạy trích xuất tự động cho văn bản nguồn mới chưa có tệp hoặc khi chỉ định reextractSlugs.
    const sourceItems = (existingList.length > 0 && !forceReextract)
      ? existingList
      : (clauses.length > 0 ? trichTacDongVanBan(d, clauses, targets, yamlClauses) : []);

    const dedupedRaw = [];
    const seen = new Set();
    for (const item of sourceItems) {
      const kDich = khoa(item.van_ban_dich);
      if (!seenTargetKhoa.has(kDich)) continue;
      const dk = khoaTrungTacDong(item);
      if (seen.has(dk)) continue;
      seen.add(dk);
      dedupedRaw.push(item);
    }

    if (dedupedRaw.length === 0) continue;

    const enriched = dedupedRaw.map((t) => lamGiauBanGhiTacDong(t, d, fullClauses, so));
    soTepDaGhi += 1;
    soTacDong += enriched.length;
    soTrichDanThayThe += enriched.filter((x) => x.trich_dan_thay_the !== null).length;
    chiTiet.push({ so_hieu: d.so_hieu, slug: d._slug, so_tac_dong: enriched.length });

    if (!dryRun) {
      const payload = {
        van_ban_nguon: d.so_hieu,
        slug_nguon: d._slug,
        hieu_luc_tu: existingRec?.hieu_luc_tu !== undefined ? existingRec.hieu_luc_tu : (d.hieu_luc_tu ?? null),
        tac_dong: enriched,
      };
      writeFileSync(join(outDir, `${d._slug}.json`), `${JSON.stringify(payload, null, 2)}\n`);
    }
  }

  return { soTepDaGhi, soTacDong, soTrichDanThayThe, chiTiet };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.includes('--kiem')) {
    const so = napSo(ROOT);
    const kt = kiemTraSuaDoiDieu(so, ROOT);
    console.log(
      `Kiểm tra đồ thị sửa đổi cấp Điều: ${kt.soTep} tệp · ${kt.soTacDong} tác động · ${kt.loi.length} lỗi`,
    );
    if (kt.loi.length > 0) {
      for (const e of kt.loi.slice(0, 20)) console.error(`  - [${e.file}] ${e.msg}`);
      process.exit(1);
    }
    process.exit(0);
  }
  const dryRun = process.argv.includes('--dry-run');
  const reIdx = process.argv.indexOf('--reextract');
  const reextractSlugs = reIdx >= 0 && process.argv[reIdx + 1]
    ? process.argv[reIdx + 1].split(',').map((s) => s.trim()).filter(Boolean)
    : null;
  const res = chayTrichAnhXaSuaDoi(ROOT, { dryRun, reextractSlugs });
  console.log(
    `${dryRun ? '[DRY-RUN] ' : ''}Đã trích & làm giàu ${res.soTacDong} tác động cấp Điều khoản (${res.soTrichDanThayThe} trích đoạn thay thế nguyên văn) trên ${res.soTepDaGhi} văn bản sửa đổi.`,
  );
}

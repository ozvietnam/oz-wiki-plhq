// Thư viện tra cứu Pháp luật Hải quan (PLHQ) thuần Node (0 dependency mới).
// Đọc gói dist/ 1.5.0 (6 tệp JSON) hoặc fallback in-memory từ registry/ + wiki/ + danh-muc/ + data/doc-hieu/.
// Giữ ranh giới 0% trùng lặp với hs-code-api (không áp mã HS từ mô tả, không GIR/WCO, không tính thuế suất, không tiền lệ).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';
import {
  ROOT,
  LUOC_DO_PHIEN_BAN,
  QUAN_HE,
  napSo,
  khoa,
  boDau,
  chuanCanh,
  bacNguon,
  homNay,
} from './registry.mjs';
import { dungJson } from '../dung.mjs';
import { dungChiMuc, dungChiMucTheoMa, docBieuThue, docAnhXaAhtn } from './danh-muc.mjs';
import { dungWikiDist, RE_SO_HIEU_WIKI } from './wiki-dist.mjs';
import { dungDieuKhoan, dungCasIndex } from './dieu-khoan-dist.mjs';
import { taoChiMucBm25, chuanBiTruyVanBm25, truyVanBm25 } from './bm25-vi.mjs';
import {
  chuanHoaTaiNgay,
  tinhTinhTrangTaiNgay,
  locLichSuDieuTaiNgay,
  taiTaoDieuKhoanTaiNgay,
} from './hieu-luc-theo-ngay.mjs';
import { dungThucThePlhq } from './thuc-the-plhq.mjs';
import { dungDoThiPlhq } from './do-thi-plhq.mjs';
import { dungShttBienGioi } from './shtt-bien-gioi.mjs';
import { dungKtstqAeo, traQuyDinhKtstqVaAeo } from './ktstq-aeo.mjs';
import { taoChiMucThucThe3Tang, timThucThe3Tang } from './tim-kiem-3-tang.mjs';
import { taoBoTruyHoiHippoPpr, chayHippoPprHaiHuong } from './hippo-ppr-plhq.mjs';
import { LOP_DU_LIEU, idDieuKhoan, tinhVanTay } from './van-tay.mjs';
import { phanTichCongDungMienAttp } from './thu-tuc-chuyen-nganh.mjs';
import {
  chuanHoaChuTheTuanThu,
  taoBoChiMucDoThiQuyPham,
  xacDinhPhamViApDungVanBan,
  PHAM_VI_AP_DUNG,
} from './adapters/norm-graph-sqlite-adapter.mjs';

export const GHI_NGUON_CC_BY = 'Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0).';
export const MIEN_TRU_PHAP_LY = 'Tham khảo, không phải tư vấn pháp lý. Xem văn bản gốc nguồn bậc A trước khi áp dụng.';
export const CANH_BAO_TOM_TAT_NHAP = 'Tóm tắt nháp — chưa đối chiếu nguyên văn PDF bậc A';
export const RANH_GIOI_HS_DA_BIET =
  'Chỉ tra cứu văn bản quản lý chuyên ngành/chính sách theo mã HS đã biết; không phân loại HS hay tính thuế suất (thuộc hs-code-api).';

const TEP_DIST_BAT_BUOC = [
  'registry.json',
  'hs-index-theo-ma.json',
  'wiki-index.json',
  'wiki-chunks.json',
  'dieu-khoan.json',
  'cas-index.json',
];

const NGUON_A_MAC_DINH = {
  A: [
    'congbao.chinhphu.vn',
    'vanban.chinhphu.vn',
    'chinhphu.vn',
    'datafiles.chinhphu.vn',
    'vbpl.vn',
    'customs.gov.vn',
    'mof.gov.vn',
    'bocongan.gov.vn',
    'vanban.bocongan.gov.vn',
    'moit.gov.vn',
    'pvtm.gov.vn',
    'trav.gov.vn',
    'moh.gov.vn',
    'mae.gov.vn',
    'most.gov.vn',
    'mst.gov.vn',
    'moc.gov.vn',
    'quochoi.vn',
    'wcoomd.org',
  ].map((ten_mien) => ({ ten_mien })),
  B: [
    { ten_mien: 'thuvienphapluat.vn' },
    { ten_mien: 'luatvietnam.vn' },
    { ten_mien: 'vbpl.ts24.com.vn' },
  ],
};

const STOP_WORDS_ASCII = new Set([
  'la', 'gi', 'nao', 'sao', 'the', 'ra', 'nhu', 'cua', 'cho', 've', 'va', 'voi',
  'co', 'khong', 'duoc', 'bi', 'theo', 'tu', 'den', 'khi', 'trong', 'ngoai',
  'nhung', 'cac', 'mot', 'nay', 'do', 'phai', 'can', 'dang', 'da', 'se', 'thi',
  'ma', 'o', 'tai', 'tren', 'duoi', 'hay', 'hoac', 'neu', 'de', 'doi',
  'van', 'ban', 'quy', 'dinh', 'hien', 'hanh', 'hoi', 'xin', 'biet', 'bao', 'nhieu',
]);

// Từ phổ thông trong gần như mọi văn bản XNK/hải quan — giảm nhiễu khi chấm điểm đoạn dài / NGUYEN_VAN_NGUON_A.
const GENERIC_CUSTOMS_TOKENS = new Set([
  'hang', 'hoa', 'nhap', 'khau', 'xuat', 'hai', 'quan', 'ngay', 'thang', 'nam',
  'dieu', 'khoan', 'diem', 'kiem', 'tra', 'thu', 'tuc', 'truong', 'hop',
  'thuc', 'hien', 'sau', 'moi', 'cap', 'loai',
  'nuoc', 'viet', 'luat', 'nghi', 'thong', 'tu', 'nd', 'tt', 'qd', 'lam', 'viec',
  'muc', 'ap', 'dung', 'lien', 'co', 'the', 'can', 'chu', 'chinh', 'phu',
  'quoc', 'gia', 'bo', 'quan', 'doi', 'tuong', 'pham', 'vi',
  'khac', 'nhau', 'gom', 'cu', 'duoi', 'tren', 'rieng', 'chung',
  'i', 'ii', 'iii', 'iv', 'v', 'vi',
]);

// Từ điển viết tắt và đồng nghĩa nghiệp vụ PLHQ phổ quát dùng để mở rộng truy vấn hỏi đáp (giữ token gốc để ưu tiên khớp chính xác).
export const VIET_TAT_PLHQ = new Map([
  ['c/o', ['chung nhan xuat xu', 'xuat xu']],
  ['form e', ['acfta', 'form-e']],
  ['mau e', ['acfta', 'form-e']],
  ['form d', ['atiga', 'form-d']],
  ['mau d', ['atiga', 'form-d']],
  ['form ak', ['akfta', 'form-ak']],
  ['mau ak', ['akfta', 'form-ak']],
  ['form vk', ['vkfta']],
  ['form vj', ['vjepa']],
  ['eur.1', ['evfta']],
  ['eur 1', ['evfta']],
  ['attp', ['an toan thuc pham']],
  ['ktcn', ['kiem tra chuyen nganh', 'kiem tra chat luong']],
  ['ktcl', ['kiem tra chat luong', 'kiem tra chuyen nganh']],
  ['vphc', ['vi pham hanh chinh', 'xu phat']],
  ['tntx', ['tam nhap tai xuat']],
  ['tam nhap tai xuat', ['tntx']],
  ['gtgt', ['gia tri gia tang', 'vat']],
  ['vat', ['gia tri gia tang', 'gtgt']],
  ['dncx', ['doanh nghiep che xuat']],
  ['doanh nghiep che xuat', ['dncx']],
  ['sxxk', ['san xuat xuat khau', 'san xuat hang hoa xuat khau', 'san xuat hang xuat khau']],
  ['san xuat hang hoa xuat khau', ['sxxk', 'san xuat xuat khau']],
  ['san xuat hang xuat khau', ['sxxk', 'san xuat xuat khau']],
  ['san xuat xuat khau', ['sxxk', 'san xuat hang hoa xuat khau']],
  ['cbpg', ['chong ban pha gia']],
  ['pvtm', ['phong ve thuong mai']],
  ['evfta', ['hiep dinh thuong mai tu do viet nam eu']],
  ['cptpp', ['doi tac toan dien va tien bo xuyen thai binh duong']],
  ['rcep', ['doi tac kinh te toan dien khu vuc']],
  ['ktstq', ['kiem tra sau thong quan']],
  ['kiem tra sau thong quan', ['ktstq']],
  ['shtt', ['so huu tri tue']],
  ['tbyt', ['thiet bi y te', 'trang thiet bi y te']],
  ['kddv', ['kiem dich dong vat']],
  ['kdtv', ['kiem dich thuc vat']],
  ['bvtv', ['bao ve thuc vat', 'thuoc bao ve thuc vat']],
  ['ttdb', ['tieu thu dac biet']],
  ['cites', ['dong vat hoang da', 'thuc vat hoang da']],
  ['qcvn', ['quy chuan ky thuat quoc gia', 'hop quy']],
  ['vnaccs', ['thong quan tu dong', 'hai quan dien tu']],
  ['tscd', ['tai san co dinh']],
  ['gcn', ['giay chung nhan']],
  ['ptpl', ['phan tich phan loai']],
  ['xdt', ['xac dinh truoc']],
  ['xk', ['xuat khau']],
  ['nk', ['nhap khau']],
  ['xnk', ['xuat nhap khau']],
  ['o to', ['xe co gioi', 'phuong tien giao thong']],
  ['cua khau nhap', ['cua khau']],
  ['bo kh&cn', ['bo khoa hoc va cong nghe']],
  ['kh&cn', ['khoa hoc va cong nghe']],
  ['bkhcn', ['bo khoa hoc va cong nghe']],
  ['cntt', ['cong nghe thong tin']],
  ['pccc', ['phong chay chua chay', 'phong chay va chua chay']],
  ['atkt', ['an toan ky thuat']],
  ['bvmt', ['bao ve moi truong']],
  ['co form', ['chung nhan xuat xu', 'xuat xu', 'xac dinh xuat xu']],
  ['co mau', ['chung nhan xuat xu', 'xuat xu', 'xac dinh xuat xu']],
]);

const RE_SO_HIEU_BO_SUNG =
  /(?<![\p{L}\p{N}/-])\d{1,5}\/(?:\d{4}\/)?(?:TT|NĐ|ND|QĐ|QD|NQ|TTLT|CT|QH\d*|UBTVQH\d*|VBHN|CHQ|TCHQ|BCT|BTC|BYT|BKHCN|BNNMT|BNNPTNT|BXD|BCA|BGTVT|BVHTTDL|BLĐTBXH|NHNN|BTTTT|BNV|VPQH|TT-?[A-Z]+)(?:[/-][\p{L}\p{N}]+)*(?![\p{L}\p{N}/-])/giu;

const RE_QCVN_TCVN =
  /\b(?:QCVN|TCVN)\s*:?\s*[A-Z0-9-]+(?:\.[A-Z0-9-]+)*(?:\s*:\s*\d{4})?(?:\s*\/\s*[A-ZĐ0-9-]+)?/giu;

function taoBienTheMaQcvn(raw) {
  const clean = String(raw || '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*:\s*/g, ':')
    .replace(/\s*\/\s*/g, '/')
    .replace(/^(QCVN|TCVN)\s*:\s*/i, '$1 ');
  if (!clean) return [];
  const k1 = khoa(clean);
  const kNoZero = k1.replace(/^(QCVN|TCVN)0+(\d)/, '$1$2');
  return [...new Set([k1, kNoZero].filter(Boolean))];
}

export const PHAM_VI_DU_LIEU_PLHQ =
  'Dữ liệu PLHQ tổng hợp từ sổ đăng ký oz-wiki-plhq (ưu tiên nguồn bậc A và điều khoản đã đối chiếu SHA-256). Nếu độ tin cậy thấp hoặc chưa có toàn văn, chuyển sang tra trực tiếp nguồn bậc A thay vì suy diễn.';

function chuanHoaVanBan(s) {
  return boDau(String(s || '').normalize('NFC'))
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const RE_NAM_4_SO = /^(?:19|20)\d{2}$/;

function taoBienTheNgay(dayNum, monthNum, yearNum) {
  if (!Number.isInteger(dayNum) || !Number.isInteger(monthNum) || !Number.isInteger(yearNum)) return null;
  if (dayNum < 1 || dayNum > 31 || monthNum < 1 || monthNum > 12 || yearNum < 1900 || yearNum > 2099) return null;
  const d = String(dayNum);
  const dd = d.padStart(2, '0');
  const m = String(monthNum);
  const mm = m.padStart(2, '0');
  const yyyy = String(yearNum);
  const key = `${yyyy}-${mm}-${dd}`;
  const variants = [...new Set([
    `${d}/${m}/${yyyy}`,
    `${dd}/${m}/${yyyy}`,
    `${d}/${mm}/${yyyy}`,
    `${dd}/${mm}/${yyyy}`,
    `${yyyy}-${mm}-${dd}`,
    `${dd}-${mm}-${yyyy}`,
    `${d}-${m}-${yyyy}`,
  ])];
  const regex = new RegExp(`(?<!\\d)(?:${variants.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!\\d)`);
  return { key, year: yyyy, variants, regex };
}

function tachNgayChuanHoa(norm) {
  const byKey = new Map();
  let normKhongNgay = norm;
  const reNgay = /\b(\d{1,2})\/(\d{1,2})\/((?:19|20)\d{2})\b|\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/g;
  normKhongNgay = norm.replace(reNgay, (full, d1, m1, y1, y2, m2, d2) => {
    const dayNum = Number(d1 ?? d2);
    const monthNum = Number(m1 ?? m2);
    const yearNum = Number(y1 ?? y2);
    const group = taoBienTheNgay(dayNum, monthNum, yearNum);
    if (!group) return full;
    if (!byKey.has(group.key)) byKey.set(group.key, group);
    return ' ';
  });
  return { exactDateGroups: [...byKey.values()], normKhongNgay };
}

function moRongVietTat(normText) {
  const expandedPhrases = [];
  const expandedGroups = [];
  const seenPhrase = new Set();
  const matchedEntries = [];
  for (const [abbr, targets] of VIET_TAT_PLHQ.entries()) {
    const escaped = abbr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
    if (re.test(normText)) {
      const groupPhrases = [];
      const addGroupPhrase = (p) => {
        if (!groupPhrases.includes(p)) groupPhrases.push(p);
        if (!seenPhrase.has(p)) {
          seenPhrase.add(p);
          expandedPhrases.push(p);
        }
      };
      if (abbr === 'c/o') {
        addGroupPhrase('c/o');
      } else if (abbr.includes(' ')) {
        addGroupPhrase(abbr);
      }
      for (const target of targets) {
        addGroupPhrase(target);
      }
      const makePhraseRe = (ph) => {
        const phVariants = ph === 'c/o' ? ['c/o'] : [ph, ph.replace(/\s+/g, '-')];
        return new RegExp(
          phVariants
            .map((v) => `(?<![a-z0-9])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`)
            .join('|'),
        );
      };
      const hasSingleLetterWord = abbr.includes(' ') && abbr.split(/\s+/).some((w) => w.length === 1 && !/^\d+$/.test(w));
      matchedEntries.push({ abbr, re, hasSingleLetterWord, groupMatchers: groupPhrases.map(makePhraseRe) });
      expandedGroups.push({
        abbr,
        hasSingleLetterWord,
        matchers: groupPhrases.map(makePhraseRe),
      });
    }
  }
  const expandedPhraseMatchers = expandedPhrases.map((ph) => {
    const phVariants = ph === 'c/o' ? ['c/o'] : [ph, ph.replace(/\s+/g, '-')];
    return new RegExp(
      phVariants
        .map((v) => `(?<![a-z0-9])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`)
        .join('|'),
    );
  });
  const expandedTokens = [];
  const seenTok = new Set();
  for (const ph of expandedPhrases) {
    for (const t of ph.split(/[^a-z0-9-]+/).filter((x) => x.length >= 2)) {
      if (!STOP_WORDS_ASCII.has(t) && !GENERIC_CUSTOMS_TOKENS.has(t) && !seenTok.has(t)) {
        seenTok.add(t);
        expandedTokens.push(t);
      }
    }
  }
  return { expandedPhrases, expandedPhraseMatchers, expandedGroups, matchedEntries, expandedTokens };
}

function tachTuKhoa(s) {
  const nfc = String(s || '').normalize('NFC').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const norm = chuanHoaVanBan(nfc);
  if (!norm) {
    return {
      norm: '',
      nfcLower: '',
      hasDiacritics: false,
      allTokens: [],
      coreTokens: [],
      specificTokens: [],
      specSet: new Set(),
      accentedCoreTokens: [],
      accentedSpecificTokens: [],
      accSpecSet: new Set(),
      specBigrams: [],
      genBigrams: [],
      accSpecBigrams: [],
      expandedPhrases: [],
      expandedPhraseMatchers: [],
      expandedGroups: [],
      compoundSpecGroups: [],
      expandedTokens: [],
      exactNumericTags: [],
      exactDateGroups: [],
      standaloneYears: new Set(),
    };
  }
  const nfcLower = nfc.toLowerCase();
  const hasDiacritics = nfcLower !== norm;
  const rawWords = nfcLower.split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 2 || /^\d+$/.test(t));
  const allTokens = [...new Set(norm.split(/[^a-z0-9]+/).filter((t) => t.length >= 2 || /^\d+$/.test(t)))];
  const filtered = allTokens.filter((t) => !STOP_WORDS_ASCII.has(t));
  const coreTokens = filtered.length ? filtered : allTokens;
  const { expandedPhrases, expandedPhraseMatchers, expandedGroups, matchedEntries, expandedTokens } = moRongVietTat(norm);
  // Loại năm 4 chữ số thuần túy khỏi specificTokens/accentedSpecificTokens để năm hiện tại (vd 2026) không lấn át chủ đề.
  let specificTokens = coreTokens.filter(
    (t) => !GENERIC_CUSTOMS_TOKENS.has(t) && !/^\d{1,2}$/.test(t) && !RE_NAM_4_SO.test(t),
  );
  // Ngăn token ngắn 2 ký tự vốn chỉ là phần đuôi của cụm chứa từ 1 chữ cái (vd "to" trong "o to") khớp nhầm "tổ chức"/"tô chức",
  // và ghi nhận cụm mở rộng không có token nào trong specificTokens (vd "cua khau nhap") vào compoundSpecGroups.
  const orphanTokensToDrop = new Set();
  const compoundSpecGroups = [];
  for (const entry of matchedEntries) {
    const parts = entry.abbr.split(/\s+/);
    let droppedAny = false;
    if (entry.hasSingleLetterWord) {
      const strippedNorm = norm.replace(new RegExp(entry.re.source, 'gi'), ' ');
      for (const part of parts) {
        if (part.length === 2 && specificTokens.includes(part)) {
          const stillOutside = new RegExp(`(?<![a-z0-9])${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`, 'i').test(strippedNorm);
          if (!stillOutside) {
            orphanTokensToDrop.add(part);
            droppedAny = true;
          }
        }
      }
    }
    const allFilteredOut = entry.abbr.includes(' ') && parts.every((p) => !specificTokens.includes(p));
    if (droppedAny || allFilteredOut) {
      compoundSpecGroups.push({ abbr: entry.abbr, matchers: entry.groupMatchers });
    }
  }
  if (orphanTokensToDrop.size > 0) {
    specificTokens = specificTokens.filter((t) => !orphanTokensToDrop.has(t));
  }
  const { exactDateGroups, normKhongNgay } = tachNgayChuanHoa(norm);
  const exactNumericTags = [
    ...new Set((normKhongNgay.match(/\b\d+\s*%|\b\d{4}\b/g) || []).map((x) => x.replace(/\s+/g, ''))),
  ];
  const standaloneYears = new Set(norm.match(/(?<![/\d])(?:19|20)\d{2}(?![/\d])/g) || []);
  const coreSet = new Set(coreTokens);
  const specSet = new Set(specificTokens);
  const accentedCoreTokens = [
    ...new Set(rawWords.filter((w) => coreSet.has(chuanHoaVanBan(w)))),
  ];
  const accentedSpecificTokens = [
    ...new Set(rawWords.filter((w) => specSet.has(chuanHoaVanBan(w)))),
  ];
  // Giữ nguyên trình tự chưa bỏ stop-word để tránh ghép nhầm bigram bắc cầu qua stop-word (vd "thuật [sao] hỏa" -> "thuật hỏa").
  const rawSeq = rawWords;
  const normSeq = rawWords.map((w) => chuanHoaVanBan(w));
  const specBigrams = [];
  const genBigrams = [];
  for (let i = 0; i < normSeq.length - 1; i += 1) {
    const t1 = normSeq[i];
    const t2 = normSeq[i + 1];
    if (STOP_WORDS_ASCII.has(t1) || STOP_WORDS_ASCII.has(t2)) continue;
    const bg = `${t1} ${t2}`;
    if (specSet.has(t1) || specSet.has(t2)) specBigrams.push({ bg, t1, t2 });
    else genBigrams.push({ bg, t1, t2 });
  }
  const accSpecSet = new Set(accentedSpecificTokens);
  const accSpecBigrams = [];
  for (let i = 0; i < rawSeq.length - 1; i += 1) {
    const w1 = rawSeq[i];
    const w2 = rawSeq[i + 1];
    if (!accSpecSet.has(w1) && !accSpecSet.has(w2)) continue;
    if (STOP_WORDS_ASCII.has(normSeq[i]) || STOP_WORDS_ASCII.has(normSeq[i + 1])) continue;
    accSpecBigrams.push({ abg: `${w1} ${w2}`, w1, w2 });
  }
  return {
    norm,
    nfcLower,
    hasDiacritics,
    allTokens,
    coreTokens,
    specificTokens,
    specSet,
    accentedCoreTokens,
    accentedSpecificTokens,
    accSpecSet,
    rawSeq,
    normSeq,
    specBigrams,
    genBigrams,
    accSpecBigrams,
    expandedPhrases,
    expandedPhraseMatchers,
    expandedGroups,
    compoundSpecGroups,
    expandedTokens,
    exactNumericTags,
    exactDateGroups,
    standaloneYears,
  };
}

function docJsonAnToan(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function kiemMajorLuocDo(tenTep, data) {
  const ver = data?.luoc_do_phien_ban;
  if (!ver) return;
  const expectedMajor = String(LUOC_DO_PHIEN_BAN).split('.')[0];
  const actualMajor = String(ver).split('.')[0];
  if (actualMajor !== expectedMajor) {
    throw new Error(
      `Lệch phiên bản lược đồ (major) ở ${tenTep}: nhận "${ver}", kỳ vọng major "${expectedMajor}.x.x".`,
    );
  }
}

function napNguonUyTin(baseRoot) {
  const candidates = [
    join(baseRoot, 'registry', 'nguon-uy-tin.yaml'),
    join(ROOT, 'registry', 'nguon-uy-tin.yaml'),
  ];
  for (const p of candidates) {
    if (!existsSync(p)) continue;
    try {
      const parsed = yaml.load(readFileSync(p, 'utf8'), { schema: yaml.CORE_SCHEMA });
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.A)) return parsed;
    } catch { /* fallback mặc định */ }
  }
  return NGUON_A_MAC_DINH;
}

function napTuDienCoQuanVaNhanh(baseRoot) {
  const coQuanTen = {};
  const nhanhTen = {};
  const regDir = existsSync(join(baseRoot, 'registry', 'co-quan.yaml'))
    ? join(baseRoot, 'registry')
    : join(ROOT, 'registry');

  try {
    const cq = yaml.load(readFileSync(join(regDir, 'co-quan.yaml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
    if (Array.isArray(cq)) {
      for (const item of cq) {
        if (item?.ky_hieu && item?.ten) coQuanTen[String(item.ky_hieu)] = String(item.ten);
      }
    }
  } catch { /* bỏ qua nếu vắng */ }

  try {
    const cay = yaml.load(readFileSync(join(regDir, 'cay-xnk.yaml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
    const duyet = (nodes, chaPath = '', chaTen = '') => {
      for (const n of nodes || []) {
        if (!n?.id) continue;
        const path = chaPath ? `${chaPath}/${n.id}` : String(n.id);
        const ten = n.ten ? (chaTen ? `${chaTen} › ${n.ten}` : String(n.ten)) : path;
        nhanhTen[path] = ten;
        duyet(n.con, path, ten);
      }
    };
    if (Array.isArray(cay)) duyet(cay);
  } catch { /* bỏ qua nếu vắng */ }

  return { coQuanTen, nhanhTen };
}

function docDuLieuInMemory(baseRoot, today) {
  const so = napSo(baseRoot);
  const registry = dungJson(so, today);
  const cm = dungChiMuc(so, baseRoot, today);

  const tienLe8 = (() => {
    try {
      const dong = readFileSync(join(baseRoot, 'danh-muc', 'tb-tchq-hs-lookup.csv'), 'utf8').trim().split('\n');
      const m = {};
      for (let i = 1; i < dong.length; i += 1) {
        const [hs, dem, mau, ngay] = dong[i].split(',');
        if (!hs) continue;
        m[hs.replace(/\./g, '')] = { so_luong: Number(dem) || 0, mau: mau || null, ngay: ngay || null };
      }
      return Object.keys(m).length ? m : null;
    } catch { return null; }
  })();

  const tienLe4 = (() => {
    try {
      const dir = join(baseRoot, 'data', 'customs', 'processed');
      const f = readdirSync(dir).filter((x) => /^tracuuhs-ket-qua-phan-loai-.*\.json$/.test(x)).sort().pop();
      if (!f) return null;
      const ds = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      const m = {};
      for (const x of ds) {
        const k = String(x.nhom_hs || '').replace(/\./g, '');
        if (k.length === 4) m[k] = (m[k] || 0) + 1;
      }
      return Object.keys(m).length ? m : null;
    } catch { return null; }
  })();

  const hsIndexTheoMa = dungChiMucTheoMa(cm, { bt: docBieuThue(baseRoot), tienLe8, tienLe4, anhXaAhtn: docAnhXaAhtn(baseRoot) });
  const { index: wikiIndex, chunks: wikiChunks } = dungWikiDist(so, baseRoot, today);
  const dieuKhoan = dungDieuKhoan(so, baseRoot, today);
  const casIndex = dungCasIndex(so, baseRoot, today);
  let thucThe = null;
  let doThi = null;
  let shtt = null;
  let ktstqAeo = null;
  if (existsSync(join(baseRoot, 'registry', 'loai-hinh-hai-quan.yaml'))) {
    try {
      thucThe = dungThucThePlhq(so, baseRoot, today, { dieuKhoanDist: dieuKhoan, casDist: casIndex });
      doThi = dungDoThiPlhq(so, baseRoot, today, { dieuKhoan, wikiIndex, cmMa: hsIndexTheoMa });
    } catch {
      thucThe = null;
      doThi = null;
    }
  }
  if (existsSync(join(baseRoot, 'registry', 'shtt-bien-gioi.yaml'))) {
    try {
      shtt = dungShttBienGioi(so, baseRoot, today);
    } catch {
      shtt = null;
    }
  }
  if (existsSync(join(baseRoot, 'registry', 'ktstq-aeo.yaml'))) {
    try {
      ktstqAeo = dungKtstqAeo(so, baseRoot, today);
    } catch {
      ktstqAeo = null;
    }
  }

  return { registry, hsIndexTheoMa, wikiIndex, wikiChunks, dieuKhoan, casIndex, thucThe, doThi, shtt, ktstqAeo };
}

function chonBanGhi(ds, k) {
  if (!Array.isArray(ds) || ds.length === 0) return null;
  if (ds.length === 1) return ds[0];
  const diem = (d) =>
    (khoa(d.so_hieu) === k ? 8 : 0) +
    (d.tinh_trang !== 'HET_HIEU_LUC' ? 4 : 0) +
    (d.xac_minh?.muc === 'NGUON_A' ? 2 : 0);
  return [...ds].sort((a, b) => {
    const diff = diem(b) - diem(a);
    if (diff !== 0) return diff;
    return String(b.ngay_ban_hanh || '').localeCompare(String(a.ngay_ban_hanh || ''));
  })[0];
}

function locNguonBacA(doc, nguonUyTin) {
  const list = Array.isArray(doc?.nguon) ? doc.nguon : [];
  const tierDomains = (nguonUyTin?.A || []).map((x) => String(x.ten_mien || '').replace(/^www\./, ''));
  const rankDomain = (url) => {
    let host = '';
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return 9999; }
    const idx = tierDomains.findIndex((m) => host === m || host.endsWith(`.${m}`));
    return idx === -1 ? 9999 : idx;
  };
  const aItems = list
    .filter((n) => n?.url && bacNguon(n.url, nguonUyTin) === 'A')
    .map((n, i) => ({ url: String(n.url), rank: rankDomain(n.url), idx: i }))
    .sort((a, b) => a.rank - b.rank || a.idx - b.idx);

  const seen = new Set();
  const urls = [];
  for (const item of aItems) {
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    urls.push(item.url);
  }
  return urls;
}

function chiTietNguon(doc, nguonUyTin) {
  return (Array.isArray(doc?.nguon) ? doc.nguon : [])
    .filter((n) => n?.url)
    .map((n) => ({
      url: String(n.url),
      truy_cap: n.truy_cap ? String(n.truy_cap) : null,
      bac: bacNguon(n.url, nguonUyTin),
    }));
}

function dinhKemChiMucKho(store) {
  const byKhoa = new Map();
  const bySlug = new Map();
  for (const d of store.registry?.van_ban || []) {
    if (d.slug) bySlug.set(d.slug, d);
    for (const s of [d.so_hieu, ...(Array.isArray(d.so_hieu_khac) ? d.so_hieu_khac : [])]) {
      const k = khoa(s);
      if (!k) continue;
      if (!byKhoa.has(k)) byKhoa.set(k, []);
      if (!byKhoa.get(k).includes(d)) byKhoa.get(k).push(d);
    }
  }

  const wikiTrangBySlug = new Map();
  for (const p of store.wikiIndex?.trang || []) {
    if (p.slug) wikiTrangBySlug.set(p.slug, p);
  }

  const dkNguonAByKhoa = new Map();
  const dieuNoiDungById = new Map();
  const dieuByCapId = new Map();
  for (const vb of store.dieuKhoan?.nguyen_van_nguon_a || []) {
    const k = khoa(vb.so_hieu);
    if (k) dkNguonAByKhoa.set(k, vb);
    for (const dk of vb.dieu_khoan || []) {
      const fullId = dk.id || idDieuKhoan(vb.slug, dk.dieu, dk.khoan, dk.diem, dk.phan);
      if (dk.noi_dung) dieuNoiDungById.set(fullId, dk.noi_dung);
      const capId = idDieuKhoan(vb.slug, dk.dieu, null, null, dk.phan);
      if (!dieuNoiDungById.has(capId) && dk.noi_dung) dieuNoiDungById.set(capId, dk.noi_dung);
      let listCap = dieuByCapId.get(capId);
      if (!listCap) {
        listCap = [];
        dieuByCapId.set(capId, listCap);
      }
      listCap.push({ vb, dk });
    }
  }

  const dkTomTatByKhoa = new Map();
  for (const vb of store.dieuKhoan?.tom_tat_nhap || []) {
    const k = khoa(vb.so_hieu);
    if (k) dkTomTatByKhoa.set(k, vb);
  }

  const canhBaoMaSet = new Set(store.hsIndexTheoMa?.canh_bao_ma || []);
  const allCasEntries = [
    ...Object.values(store.casIndex?.theo_cas || {}).flat(),
    ...(store.casIndex?.khong_co_cas || []),
  ];

  store.byKhoa = byKhoa;
  store.bySlug = bySlug;
  store.wikiTrangBySlug = wikiTrangBySlug;
  store.dkNguonAByKhoa = dkNguonAByKhoa;
  store.dieuNoiDungById = dieuNoiDungById;
  store.dieuByCapId = dieuByCapId;
  store.dkTomTatByKhoa = dkTomTatByKhoa;
  store.canhBaoMaSet = canhBaoMaSet;
  store.allCasEntries = allCasEntries;
  store.chiMucThucThe3Tang = store.thucThe ? taoChiMucThucThe3Tang(store.thucThe) : null;
  store.hippoPpr = store.doThi ? taoBoTruyHoiHippoPpr(store.doThi, store.thucThe || null) : null;
  store._prepCache = new WeakMap();
  return store;
}

const _fallbackDoThiThucTheCache = new Map();

function layNormGraphKho(store) {
  if (!store) return null;
  if (store._normGraph) return store._normGraph;
  try {
    const ng = taoBoChiMucDoThiQuyPham();
    ng.napTuKho(store);
    store._normGraph = ng;
    store._normGraphCsr = ng.bienDichCsrQuyPham();
    return ng;
  } catch {
    return null;
  }
}

function catGonTaiRanhGioiCau(text, maxLen) {
  const s = String(text || '').trim();
  if (s.length <= maxLen) return s;
  const sub = s.slice(0, Math.max(24, maxLen - 1));
  const lastDot = Math.max(sub.lastIndexOf('. '), sub.lastIndexOf('; '));
  if (lastDot > Math.floor(maxLen * 0.45)) {
    return `${sub.slice(0, lastDot + 1).trim()}…`;
  }
  return `${sub.trim()}…`;
}

export function dongGoiBangChungQuyetDinhMcp({
  store,
  normGraph,
  taiNgay,
  chuThe = 'DOANH_NGHIEP',
  doTinCay,
  wikiKetQua,
  topDieuKhoan,
  vanBanLienQuan,
  phaHeLichSu,
  mienBiChan,
  canhBaoList,
}) {
  const vanBanChuDao = vanBanLienQuan.find(
    (v) => v.tinh_trang === 'CON_HIEU_LUC' || v.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN',
  ) || vanBanLienQuan[0] || null;

  const laySlugVb = (v) => {
    if (v?.slug || v?._slug) return v.slug || v._slug;
    if (v?.so_hieu) {
      const rec = store?.byKhoa?.get(khoa(v.so_hieu))?.[0];
      return rec?.slug || rec?._slug || null;
    }
    return null;
  };
  const chuDaoSlug = laySlugVb(vanBanChuDao);

  const toNgan2Item = (dk, fallbackVb = null) => {
    const noiDung = String(dk.noi_dung || '').normalize('NFC');
    const slug = dk.slug || laySlugVb(fallbackVb) || null;
    return {
      unit_eid: dk.id || (slug && dk.dieu != null ? idDieuKhoan(slug, dk.dieu, dk.khoan, dk.diem, dk.phan) : null),
      so_hieu: dk.so_hieu || fallbackVb?.so_hieu || null,
      tinh_trang: dk.tinh_trang || fallbackVb?.tinh_trang || null,
      dieu: dk.dieu ?? null,
      khoan: dk.khoan ?? null,
      diem: dk.diem ?? null,
      ...(dk.phan ? { phan: dk.phan } : {}),
      trang_pdf: dk.trang_pdf ?? null,
      sha256_pdf: dk.sha256_pdf || null,
      van_tay_sha256: tinhVanTay(noiDung),
      noi_dung: noiDung,
    };
  };

  let ngan2 = topDieuKhoan.slice(0, 5).map((dk) => toNgan2Item(dk));
  const has169D9NotD10 = (chuDaoSlug === '169-2026-nd-cp' || ngan2.some((x) => x.so_hieu === '169/2026/NĐ-CP' && x.dieu === 9))
    && !ngan2.some((x) => x.so_hieu === '169/2026/NĐ-CP' && x.dieu === 10);
  if (has169D9NotD10 && store?.dkNguonAByKhoa) {
    const vb169 = store.dkNguonAByKhoa.get(khoa('169/2026/NĐ-CP'));
    if (vb169) {
      const extra169 = (vb169.dieu_khoan || [])
        .filter((x) => x.dieu === 10 && (x.khoan === 2 || x.khoan === 3))
        .map((x) => toNgan2Item(x, { slug: vb169.slug, so_hieu: vb169.so_hieu, tinh_trang: vanBanChuDao?.tinh_trang || 'CON_HIEU_LUC' }));
      const seenEids = new Set(extra169.map((x) => x.unit_eid).filter(Boolean));
      ngan2 = [...extra169, ...ngan2.filter((x) => !seenEids.has(x.unit_eid))].slice(0, 5);
    }
  }

  const ngan2UnitEids = new Set(ngan2.map((x) => x.unit_eid).filter(Boolean));
  const ngan3Map = new Map();
  if (normGraph) {
    const queryList = [...topDieuKhoan.slice(0, 5)];
    if (chuDaoSlug === '169-2026-nd-cp' || ngan2.some((x) => x.so_hieu === '169/2026/NĐ-CP')) {
      queryList.unshift({ slug: '169-2026-nd-cp', dieu: 10, khoan: 3 });
    }
    const candidatesN3 = [];
    for (const dk of queryList) {
      if (!dk.slug || dk.dieu == null) continue;
      const related = normGraph.layNgoaiLeVaKhacPhucTheoDieuKhoan(dk.slug, dk.dieu, dk.khoan ?? null, taiNgay, dk.phan ?? null);
      for (const r of related) {
        if (ngan3Map.has(r.norm_id) || (r.unit_eid && ngan2UnitEids.has(r.unit_eid))) continue;
        ngan3Map.set(r.norm_id, true);
        candidatesN3.push(r);
      }
    }
    candidatesN3.sort((a, b) => {
      const rank = (x) => (x.edge_type === 'NGOAI_LE_CUA' ? 2 : 1) + (x.unit_eid?.includes(':d:10:k:6') || x.unit_eid?.includes(':d:9:k:6') ? 3 : 0);
      return rank(b) - rank(a) || Number(b.weight || 0) - Number(a.weight || 0);
    });
    ngan3Map.clear();
    for (const r of candidatesN3.slice(0, 4)) {
      const hq = r.he_qua_json ? JSON.parse(r.he_qua_json) : {};
      ngan3Map.set(r.norm_id, {
        norm_id: r.norm_id,
        unit_eid: r.unit_eid || null,
        quan_he: r.edge_type,
        loai_menh_de: r.loai_menh_de,
        trang_dau: r.trang_dau ?? null,
        trang_cuoi: r.trang_cuoi ?? null,
        he_qua: hq,
        trich_yeu: catGonTaiRanhGioiCau(r.verbatim_nfc || '', 200),
      });
    }
  }
  const ngan3 = [...ngan3Map.values()];

  const menhDeApDung = [];
  if (normGraph && chuDaoSlug) {
    const rows = normGraph.truyVanTaiNgay(taiNgay, { phamViApDung: null });
    for (const r of rows) {
      if (r.doc_slug !== chuDaoSlug) continue;
      if (r.loai_menh_de !== 'CHE_TAI' && r.loai_menh_de !== 'KHAC_PHUC' && r.loai_menh_de !== 'QUYEN_MIEN') continue;
      menhDeApDung.push({
        norm_id: r.norm_id,
        loai_menh_de: r.loai_menh_de,
        he_qua: r.he_qua_json ? JSON.parse(r.he_qua_json) : null,
      });
      if (menhDeApDung.length >= 6) break;
    }
  }

  const chuTheChuan = String(chuThe || 'DOANH_NGHIEP').trim().toUpperCase();
  const quyTacChuDao = (normGraph && chuDaoSlug)
    ? normGraph.layQuyTacHeSoVanBan(chuDaoSlug)
    : null;
  const chuTheApDung = {
    chu_the: chuTheChuan,
    nhom_chu_the: chuTheChuan === 'CA_NHAN'
      ? 'CA_NHAN'
      : (chuTheChuan === 'HO_KINH_DOANH' ? 'HO_KINH_DOANH' : 'DOANH_NGHIEP'),
    quy_tac_he_so_phat: quyTacChuDao ? {
      base_subject: quyTacChuDao.base_subject,
      he_so_doanh_nghiep: quyTacChuDao.org_multiplier,
      he_so_ho_kinh_doanh: quyTacChuDao.ho_kd_multiplier,
      he_so_ca_nhan: quyTacChuDao.indiv_multiplier,
      trang_thai: quyTacChuDao.status,
      anchor_unit_eid: quyTacChuDao.anchor_unit_eid,
    } : null,
  };

  const toCompactImpact = (it, soHieu) => ({
    so_hieu: soHieu || null,
    unit_eid: it.unit_eid || null,
    van_sha256: it.van_sha256 || null,
    dieu: it.dieu ?? null,
    khoan: it.khoan ?? null,
    ma_tac_dong: it.ma_tac_dong || [],
    nhan: (it.nhan_tac_dong || []).slice(0, 2),
    ...(it.muc_phat_quy_doi?.min_vnd != null ? {
      phat_vnd: [it.muc_phat_quy_doi.min_vnd, it.muc_phat_quy_doi.max_vnd],
      mac_dinh_vnd: it.muc_phat_quy_doi.mac_dinh_khong_tinh_tiet_vnd,
      he_so: it.muc_phat_quy_doi.he_so_ap_dung,
    } : (it.muc_phat_quy_doi?.ty_le_phan_tram?.length ? { phat_phan_tram: it.muc_phat_quy_doi.ty_le_phan_tram } : {})),
    ...(it.muc_nghiem_trong ? { muc_nghiem_trong: it.muc_nghiem_trong } : {}),
  });

  const truTuiTien = [];
  const truDanhDu = [];
  const seenTui = new Set();
  const seenDanh = new Set();
  if (normGraph) {
    const candidateSlugs = [];
    for (const v of [vanBanChuDao, ...vanBanLienQuan]) {
      const vSlug = laySlugVb(v);
      if (!vSlug || v?.tinh_trang === 'HET_HIEU_LUC') continue;
      if (!candidateSlugs.some((x) => x.slug === vSlug)) {
        candidateSlugs.push({ slug: vSlug, so_hieu: v.so_hieu });
      }
      if (candidateSlugs.length >= 4) break;
    }
    const isCustomsPenaltyOrTax = chuDaoSlug === '169-2026-nd-cp'
      || candidateSlugs.some((x) => x.slug === '169-2026-nd-cp' || x.slug === '128-2020-nd-cp');
    if (isCustomsPenaltyOrTax) {
      for (const extraSh of ['81/2019/TT-BTC', '108/2025/QH15', '100/2015/QH13']) {
        const extraDoc = store?.byKhoa?.get(khoa(extraSh))?.[0];
        const extraSlug = extraDoc?.slug || extraDoc?._slug;
        if (extraSlug && !candidateSlugs.some((x) => x.slug === extraSlug)) {
          candidateSlugs.push({ slug: extraSlug, so_hieu: extraDoc.so_hieu });
        }
      }
    }
    const preferEids = [
      ...ngan2.map((x) => x.unit_eid).filter(Boolean),
      ...topDieuKhoan.map((x) => x.id).filter(Boolean),
    ];
    const preferDieus = [
      ...ngan2.map((x) => x.dieu).filter((d) => d != null),
      ...topDieuKhoan.map((x) => x.dieu).filter((d) => d != null),
    ];
    for (const cSlug of candidateSlugs) {
      if (truTuiTien.length >= 3 && truDanhDu.length >= 3) break;
      const prof = normGraph.layHoSoTacDongDoanhNghiepTheoVanBan(cSlug.slug, {
        taiNgay,
        chuThe: chuTheChuan,
        limit: 3,
        preferUnitEids: preferEids,
        preferDieus,
      });
      for (const it of prof.tru_tui_tien || []) {
        if (truTuiTien.length >= 3 || seenTui.has(it.norm_id)) continue;
        seenTui.add(it.norm_id);
        truTuiTien.push(toCompactImpact(it, cSlug.so_hieu));
      }
      for (const it of prof.tru_danh_du_sinh_mang || []) {
        if (truDanhDu.length >= 3 || seenDanh.has(it.norm_id)) continue;
        seenDanh.add(it.norm_id);
        truDanhDu.push(toCompactImpact(it, cSlug.so_hieu));
      }
    }
  }

  const tomTatParts = [];
  if (vanBanChuDao) {
    tomTatParts.push(`Văn bản chủ đạo: ${vanBanChuDao.so_hieu} [${vanBanChuDao.tinh_trang}]`);
  }
  if (wikiKetQua[0]?.tieu_de) {
    tomTatParts.push(`Wiki trọng tâm: ${wikiKetQua[0].tieu_de}`);
  }
  if (ngan3.length > 0) {
    tomTatParts.push(`Có ${ngan3.length} quy tắc ngoại lệ / cửa khắc phục liên kết trực tiếp`);
  }

  const chuDaoSoHieu = vanBanChuDao?.so_hieu || null;
  const vbLienQuanSet = new Set((vanBanLienQuan || []).map((v) => v?.so_hieu).filter(Boolean));
  const rankPhaHe = (item) => {
    const thayBoi = Array.isArray(item?.bi_thay_the_boi) ? item.bi_thay_the_boi : [];
    if (chuDaoSoHieu && thayBoi.includes(chuDaoSoHieu)) return 3;
    if (thayBoi.some((sh) => vbLienQuanSet.has(sh))) return 2;
    return 1;
  };
  const phaHeSorted = [...(Array.isArray(phaHeLichSu) ? phaHeLichSu : [])]
    .sort((a, b) => rankPhaHe(b) - rankPhaHe(a));

  const pack = {
    schema: 'mcp-decision-pack-v2',
    phien_ban_goi: '2.1',
    ngan_sach_byte_toi_da: 8192,
    so_byte_utf8: 0,
    ngan_1_ket_luan_hanh_dong: {
      tai_ngay: taiNgay || null,
      do_tin_cay: doTinCay,
      chu_the_ap_dung: chuTheApDung,
      van_ban_chu_dao: vanBanChuDao ? {
        so_hieu: vanBanChuDao.so_hieu,
        tinh_trang: vanBanChuDao.tinh_trang,
        hieu_luc_tu: vanBanChuDao.hieu_luc_tu || null,
      } : null,
      tom_tat_quyet_dinh: tomTatParts.join(' · ') || 'Tra cứu đối chiếu nguồn bậc A.',
      menh_de_ap_dung: menhDeApDung,
      tac_dong_doanh_nghiep: {
        tru_tui_tien: truTuiTien,
        tru_danh_du_sinh_mang: truDanhDu,
      },
    },
    ngan_2_bang_chung_nguyen_van_nguon_a: ngan2,
    ngan_3_ngoai_le_va_cua_khac_phuc: ngan3,
    ngan_4_pha_he_va_canh_bao: {
      pha_he_thay_the: phaHeSorted.slice(0, 6).map((x) => ({ ...x })),
      mien_bi_chan: mienBiChan.slice(0, 6),
      canh_bao: canhBaoList.slice(0, 4).map((c) => catGonTaiRanhGioiCau(c, 220)),
    },
  };

  const measure = () => Buffer.byteLength(JSON.stringify(pack), 'utf8');
  while (pack.ngan_2_bang_chung_nguyen_van_nguon_a.length > 2 && measure() > 8192) {
    pack.ngan_2_bang_chung_nguyen_van_nguon_a.pop();
  }
  while (pack.ngan_1_ket_luan_hanh_dong.menh_de_ap_dung.length > 2 && measure() > 8192) {
    pack.ngan_1_ket_luan_hanh_dong.menh_de_ap_dung.pop();
  }
  while (pack.ngan_4_pha_he_va_canh_bao.canh_bao.length > 1 && measure() > 8192) {
    pack.ngan_4_pha_he_va_canh_bao.canh_bao.pop();
  }
  if (measure() > 8192 && pack.ngan_4_pha_he_va_canh_bao.pha_he_thay_the.length > 0) {
    for (const item of pack.ngan_4_pha_he_va_canh_bao.pha_he_thay_the) {
      if (item.ten) item.ten = catGonTaiRanhGioiCau(item.ten, 120);
    }
  }
  while (pack.ngan_4_pha_he_va_canh_bao.pha_he_thay_the.length > 3 && measure() > 8192) {
    pack.ngan_4_pha_he_va_canh_bao.pha_he_thay_the.pop();
  }
  while (pack.ngan_1_ket_luan_hanh_dong.menh_de_ap_dung.length > 0 && measure() > 8192) {
    pack.ngan_1_ket_luan_hanh_dong.menh_de_ap_dung.pop();
  }
  while (pack.ngan_1_ket_luan_hanh_dong.tac_dong_doanh_nghiep.tru_tui_tien.length > 1 && measure() > 8192) {
    pack.ngan_1_ket_luan_hanh_dong.tac_dong_doanh_nghiep.tru_tui_tien.pop();
  }
  while (pack.ngan_1_ket_luan_hanh_dong.tac_dong_doanh_nghiep.tru_danh_du_sinh_mang.length > 1 && measure() > 8192) {
    pack.ngan_1_ket_luan_hanh_dong.tac_dong_doanh_nghiep.tru_danh_du_sinh_mang.pop();
  }
  while (pack.ngan_4_pha_he_va_canh_bao.canh_bao.length > 0 && measure() > 8192) {
    pack.ngan_4_pha_he_va_canh_bao.canh_bao.pop();
  }
  while (pack.ngan_4_pha_he_va_canh_bao.pha_he_thay_the.length > 1 && measure() > 8192) {
    pack.ngan_4_pha_he_va_canh_bao.pha_he_thay_the.pop();
  }
  while (pack.ngan_2_bang_chung_nguyen_van_nguon_a.length > 1 && measure() > 8192) {
    const curMin2 = pack.ngan_2_bang_chung_nguyen_van_nguon_a.length;
    if (curMin2 === 2) {
      let capLen = 1100;
      while (capLen >= 320 && measure() > 8192) {
        for (const item of pack.ngan_2_bang_chung_nguyen_van_nguon_a) {
          item.noi_dung = catGonTaiRanhGioiCau(item.noi_dung, capLen);
        }
        capLen -= 180;
      }
      if (measure() <= 8192) break;
    }
    pack.ngan_2_bang_chung_nguyen_van_nguon_a.pop();
  }
  if (measure() > 8192 && pack.ngan_2_bang_chung_nguyen_van_nguon_a.length > 0) {
    let capLen = 900;
    while (capLen >= 160 && measure() > 8192) {
      for (const item of pack.ngan_2_bang_chung_nguyen_van_nguon_a) {
        item.noi_dung = catGonTaiRanhGioiCau(item.noi_dung, capLen);
      }
      capLen -= 180;
    }
  }
  pack.so_byte_utf8 = measure();
  pack.so_byte_utf8 = measure();
  if (pack.so_byte_utf8 > 8192 && pack.ngan_2_bang_chung_nguyen_van_nguon_a[0]) {
    const excess = pack.so_byte_utf8 - 8192 + 12;
    const cur = pack.ngan_2_bang_chung_nguyen_van_nguon_a[0].noi_dung || '';
    pack.ngan_2_bang_chung_nguyen_van_nguon_a[0].noi_dung = catGonTaiRanhGioiCau(cur, Math.max(80, cur.length - excess));
    pack.so_byte_utf8 = measure();
  }
  return pack;
}

/**
 * Khởi tạo kho tra cứu từ `distDir` (đủ 6 tệp JSON lược đồ 1.5.0) hoặc fallback in-memory từ `napSo(root)`.
 * @param {{ distDir?: string, root?: string }} [options]
 */
export async function taoKhoTraCuu({ distDir, root = ROOT } = {}) {
  const baseRoot = root ? resolve(root) : ROOT;
  const inDist = distDir ? resolve(distDir) : join(baseRoot, 'dist');
  const du6Tep = TEP_DIST_BAT_BUOC.every((f) => existsSync(join(inDist, f)));
  const nguonUyTin = napNguonUyTin(baseRoot);
  const { coQuanTen, nhanhTen } = napTuDienCoQuanVaNhanh(baseRoot);

  let data;
  let nguonDuLieu;

  if (du6Tep) {
    const loaded = {};
    for (const f of TEP_DIST_BAT_BUOC) {
      const obj = docJsonAnToan(join(inDist, f));
      kiemMajorLuocDo(f, obj);
      loaded[f] = obj;
    }
    let thucThe = null;
    let doThi = null;
    let shtt = null;
    let ktstqAeo = null;
    if (existsSync(join(inDist, 'thuc-the.json'))) {
      try {
        thucThe = docJsonAnToan(join(inDist, 'thuc-the.json'));
      } catch { thucThe = null; }
    }
    if (existsSync(join(inDist, 'do-thi-plhq.json'))) {
      try {
        doThi = docJsonAnToan(join(inDist, 'do-thi-plhq.json'));
      } catch { doThi = null; }
    }
    if (existsSync(join(inDist, 'shtt-bien-gioi.json'))) {
      try {
        shtt = docJsonAnToan(join(inDist, 'shtt-bien-gioi.json'));
      } catch { shtt = null; }
    }
    if (existsSync(join(inDist, 'ktstq-aeo.json'))) {
      try {
        ktstqAeo = docJsonAnToan(join(inDist, 'ktstq-aeo.json'));
      } catch { ktstqAeo = null; }
    }
    if (!distDir && existsSync(join(baseRoot, 'registry', 'shtt-bien-gioi.yaml'))) {
      let cached = _fallbackDoThiThucTheCache.get(baseRoot);
      if (!cached || !cached.shtt) {
        try {
          const so = cached?.so || napSo(baseRoot);
          const today = loaded['registry.json']?.phien_ban || homNay();
          const builtShtt = dungShttBienGioi(so, baseRoot, today);
          if (cached) {
            cached = { ...cached, so, shtt: builtShtt };
            _fallbackDoThiThucTheCache.set(baseRoot, cached);
          } else {
            shtt = builtShtt;
          }
        } catch { /* giữ nguyên shtt từ dist nếu lỗi */ }
      }
      if (cached?.shtt) shtt = cached.shtt;
    }
    if (!distDir && existsSync(join(baseRoot, 'registry', 'ktstq-aeo.yaml'))) {
      let cached = _fallbackDoThiThucTheCache.get(baseRoot);
      if (!cached || !cached.ktstqAeo) {
        try {
          const so = cached?.so || napSo(baseRoot);
          const today = loaded['registry.json']?.phien_ban || homNay();
          const builtKtstq = dungKtstqAeo(so, baseRoot, today);
          if (cached) {
            cached = { ...cached, so, ktstqAeo: builtKtstq };
            _fallbackDoThiThucTheCache.set(baseRoot, cached);
          } else {
            ktstqAeo = builtKtstq;
          }
        } catch { /* giữ nguyên ktstqAeo từ dist nếu lỗi */ }
      }
      if (cached?.ktstqAeo) ktstqAeo = cached.ktstqAeo;
    }
    // Trên nhánh PR/CI (khi `dist/` chưa dựng lại tệp mới và người gọi không ép `--dist` tối giản),
    // tự động dựng bổ sung `dieuKhoan` (nếu có bản sửa đổi điều mới), `thucThe`, `doThi`, `shtt` & `ktstqAeo` trong RAM từ `baseRoot` (có cache theo tiến trình).
    if ((!thucThe || !doThi || !shtt || !ktstqAeo) && !distDir && existsSync(join(baseRoot, 'registry', 'loai-hinh-hai-quan.yaml'))) {
      let cached = _fallbackDoThiThucTheCache.get(baseRoot);
      if (!cached) {
        try {
          const so = napSo(baseRoot);
          const today = loaded['registry.json']?.phien_ban || homNay();
          const freshDk = dungDieuKhoan(so, baseRoot, today);
          const thuTucOpt = existsSync(join(inDist, 'thu-tuc.json')) ? docJsonAnToan(join(inDist, 'thu-tuc.json')) : undefined;
          const pvtmOpt = existsSync(join(inDist, 'pvtm.json')) ? docJsonAnToan(join(inDist, 'pvtm.json')) : undefined;
          const ftaOpt = existsSync(join(inDist, 'xuat-xu-fta.json')) ? docJsonAnToan(join(inDist, 'xuat-xu-fta.json')) : undefined;
          const builtThucThe = dungThucThePlhq(so, baseRoot, today, {
            dieuKhoanDist: freshDk,
            casDist: loaded['cas-index.json'],
            thuTucDist: thuTucOpt,
            pvtmDist: pvtmOpt,
          });
          const builtDoThi = dungDoThiPlhq(so, baseRoot, today, {
            dieuKhoan: freshDk,
            wikiIndex: loaded['wiki-index.json'],
            cmMa: loaded['hs-index-theo-ma.json'],
            thuTuc: thuTucOpt,
            pvtm: pvtmOpt,
            xuatXuFta: ftaOpt,
          });
          const builtShtt = existsSync(join(baseRoot, 'registry', 'shtt-bien-gioi.yaml'))
            ? dungShttBienGioi(so, baseRoot, today)
            : null;
          const builtKtstq = existsSync(join(baseRoot, 'registry', 'ktstq-aeo.yaml'))
            ? dungKtstqAeo(so, baseRoot, today)
            : null;
          cached = { so, dieuKhoan: freshDk, thucThe: builtThucThe, doThi: builtDoThi, shtt: builtShtt, ktstqAeo: builtKtstq };
          _fallbackDoThiThucTheCache.set(baseRoot, cached);
        } catch {
          cached = { dieuKhoan: null, thucThe: null, doThi: null, shtt: null, ktstqAeo: null };
        }
      }
      if (cached.dieuKhoan) loaded['dieu-khoan.json'] = cached.dieuKhoan;
      if (!thucThe) thucThe = cached.thucThe;
      if (!doThi) doThi = cached.doThi;
      if (!shtt) shtt = cached.shtt;
      if (!ktstqAeo) ktstqAeo = cached.ktstqAeo;
    }
    data = {
      registry: loaded['registry.json'],
      hsIndexTheoMa: loaded['hs-index-theo-ma.json'],
      wikiIndex: loaded['wiki-index.json'],
      wikiChunks: loaded['wiki-chunks.json'],
      dieuKhoan: loaded['dieu-khoan.json'],
      casIndex: loaded['cas-index.json'],
      thucThe,
      doThi,
      shtt,
      ktstqAeo,
    };
    nguonDuLieu = 'dist';
  } else {
    data = docDuLieuInMemory(baseRoot, homNay());
    nguonDuLieu = 'in_memory';
  }

  const store = {
    luoc_do_phien_ban: data.registry?.luoc_do_phien_ban || LUOC_DO_PHIEN_BAN,
    phien_ban: data.registry?.phien_ban || homNay(),
    nguon_du_lieu: nguonDuLieu,
    dist_dir: nguonDuLieu === 'dist' ? inDist : null,
    root: baseRoot,
    giay_phep: data.registry?.giay_phep || 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/',
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
    nguonUyTin,
    coQuanTen,
    nhanhTen,
    ...data,
  };

  return dinhKemChiMucKho(store);
}

/**
 * Bộ lọc deterministic nhận diện yêu cầu thuộc phạm vi `hs-code-api`
 * (áp mã HS từ mô tả hàng hóa, 6 quy tắc GIR, chú giải WCO/AHTN SEN, tính thuế suất NK/ƯĐ/FTA, tiền lệ phân loại).
 * KHÔNG chặn thủ tục xác định trước mã số hay khung văn bản pháp lý như 85/2026/TT-BTC.
 * @param {string} cauHoi
 * @returns {{ thuoc_hs_code_api: boolean, ly_do: string | null }}
 */
export function laYeuCauThuocHsCodeApi(cauHoi) {
  const raw = String(cauHoi || '').normalize('NFC').trim();
  if (!raw) return { thuoc_hs_code_api: false, ly_do: null };

  const ascii = chuanHoaVanBan(raw);

  // Loại bỏ cụm "xác định trước mã số / mã HS" để không bắt nhầm câu hỏi thủ tục theo Đ28 Luật HQ & Đ7 TT 38/2015.
  const asciiKhongXdt = ascii.replace(
    /\bxac\s+dinh\s+truoc\s+(?:ma\s+so(?:\s+hang\s+hoa)?|ma\s+hs|ma\s+hang(?:\s+hoa)?|hs)\b/g,
    ' [thu_tuc_xdt] ',
  );

  // 1. 6 quy tắc tổng quát GIR / GRI
  const laHoiKhungLuatGir =
    /\b(?:van\s+ban|thong\s+tu|nghi\s+dinh|dieu|khoan)\s+(?:nao|may|bao\s+nhieu)\b/.test(ascii) &&
    !/\bgir\s*[1-6]|\b(?:ap\s+dung|giai\s+thich|phan\s+tich)\b/.test(ascii);
  if (
    !laHoiKhungLuatGir &&
    (/\b(?:6|sau)\s+quy\s+tac\s+(?:tong\s+quat\s+)?(?:gir|gri)\b/.test(ascii) ||
      /\b(?:quy\s+tac\s+(?:tong\s+quat\s+)?(?:gir|gri)|(?:gir|gri)\s*[1-6](?:\s*[ab])?)\b/.test(ascii) ||
      /\b(?:gir|gri)\b/.test(ascii))
  ) {
    return {
      thuoc_hs_code_api: true,
      ly_do: 'Câu hỏi liên quan đến 6 quy tắc tổng quát GIR phân loại hàng hóa (thuộc động cơ hs-code-api).',
    };
  }

  // 2. Chú giải HS WCO / AHTN SEN / Chú giải chương-nhóm HS
  if (
    /\b(?:wco\s+explanatory\s+notes|explanatory\s+notes|ahtn\s+sen|wco\s+compendium)\b/.test(ascii) ||
    /\bchu\s+giai\s+(?:bo\s+sung\s+)?(?:hs|wco|ahtn|sen|tong\s+quat\s+hs|chuong\s+\d+|nhom\s+\d+|phan\s+nhom\s+\d+)\b/.test(
      ascii,
    ) ||
    (/\b(?:wco|ahtn)\b/.test(ascii) && /\b(?:chu\s+giai|sen)\b/.test(ascii))
  ) {
    return {
      thuoc_hs_code_api: true,
      ly_do: 'Câu hỏi về chú giải HS WCO / AHTN SEN / chú giải chương nhóm HS (thuộc hs-code-api).',
    };
  }

  // 3. Tính thuế suất biểu thuế NK / ƯĐ / FTA (không chặn thuế GTGT 8%/10%, thuế CBPG, miễn/hoàn thuế, phúc tra KTSTQ)
  const laChinhSachThuePhapLy =
    /\b(?:hoan\s+thue|mien\s+thue|chong\s+ban\s+pha\s+gia|tu\s+ve|chong\s+tro\s+cap|khai\s+sai|xu\s+phat|bi\s+phat|nghi\s+dinh\s+nao|van\s+ban\s+nao|phuc\s+tra)\b/.test(
      ascii,
    );
  if (
    !laChinhSachThuePhapLy &&
    (/\b(?:tinh|(?<!phuc\s+)tra(?:\s+cuu)?|ap|xem|hoi)\s+(?:muc\s+)?thue\s+suat\b/.test(ascii) ||
      /\bthue\s+suat\s+(?:nk|xk|xnk|nhap\s+khau|xuat\s*khau|uu\s*dai(?:\s+dac\s+biet)?|thong\s+thuong|mfn|fta|acfta|atiga|evfta|cptpp|rcep|vkfta|akfta|ajcep|vjepa|aifta|aanzfta|ahkfta|vcfta)\b/.test(
        ascii,
      ) ||
      /\b(?:(?<!phuc\s+)tra(?:\s+cuu)?|tinh|xem)\s+bieu\s+thue\b/.test(ascii) ||
      (/\btinh\s+thue\b/.test(ascii) && /\b(?:nhap\s+khau|xuat\s+khau|nk|xk|xnk|fta|uu\s+dai|mfn|ma\s+hs)\b/.test(ascii)))
  ) {
    return {
      thuoc_hs_code_api: true,
      ly_do: 'Câu hỏi tính hoặc tra cứu thuế suất biểu thuế NK/ƯĐ/FTA (thuộc động cơ biểu thuế hs-code-api).',
    };
  }

  // 4. Tra cứu / hợp nhất tiền lệ phân loại (không chặn khiếu nại/giám định thông báo KQPTPL theo TT 85/2026)
  const laThuTucKhieuNaiPtpl =
    /\b(?:khieu\s+nai|trung\s+cau\s+giam\s+dinh|luu\s+mau|thoi\s+han|thu\s+tuc|quy\s+trinh)\b/.test(ascii) &&
    !/\btien\s+le\b/.test(ascii);
  if (
    !laThuTucKhieuNaiPtpl &&
    (/\b(?:tra(?:\s+cuu)?|tim|xem|hop\s+nhat|tong\s*hop)\s+tien\s+le\b/.test(ascii) ||
      /\btien\s+le\s+(?:phan\s+loai|ap\s+ma|tb-?tchq|tb-?chq|hai\s+quan)\b/.test(ascii) ||
      /\b(?:\/api\/precedents|precedents\.json)\b/.test(ascii) ||
      (/\b(?:thong\s+bao|ket\s+qua)\s+phan\s+loai\b/.test(ascii) &&
        /\b(?:ap\s+ma|ma\s+hs\s+nao|hang\s+hoa|mau\s+hang)\b/.test(ascii)))
  ) {
    return {
      thuoc_hs_code_api: true,
      ly_do: 'Câu hỏi tra cứu hoặc hợp nhất tiền lệ phân loại mã HS (thuộc hs-code-api /api/precedents).',
    };
  }

  // 5. Phân loại / áp mã HS từ mô tả hàng hóa
  const coMaHsCuTheVaChinhSach =
    /\b\d{4}(?:\.\d{2})?(?:\.\d{2})?\b/.test(ascii) &&
    /\b(?:kiem\s+tra\s+chuyen\s+nganh|ktcn|chinh\s+sach|giay\s+phep|cam\s+nhap|hop\s+quy|kiem\s+dich|an\s+toan\s+thuc\s+pham|dieu\s+kien|van\s+ban\s+ap)\b/.test(
      ascii,
    );
  const coKhungPhapLyPhanLoai =
    /\b(?:85\/2026\/tt-btc|38\/2015\/tt-btc|121\/2025\/tt-btc|31\/2022\/tt-btc|169\/2026\/nd-cp|danh\s+muc\s+tru\s+lui|khai\s+sai\s+ma\s+hs|bi\s+phat|xu\s+phat|khieu\s+nai|giam\s+dinh|thu\s+tuc|ho\s+so)\b/.test(
      asciiKhongXdt,
    ) && !/\b(?:ap\s+ma\s+hs|ma\s+hs\s+(?:la\s+gi|nao|bao\s+nhieu|8\s+so)|phan\s+loai\s+.*?\s+vao\s+ma\s+hs)\b/.test(asciiKhongXdt);

  if (!coMaHsCuTheVaChinhSach && !coKhungPhapLyPhanLoai) {
    if (
      /\b(?:ap|gan|xin|goi\s+y|tim|hoi)\s+(?:ho\s+|giup\s+)?ma\s+(?:hs|hang\s+hoa)\b/.test(asciiKhongXdt) ||
      /\b(?:tra(?:\s+cuu)?)\s+ma\s+hs\s+(?:cho|cua|hang|mat\s+hang)\b/.test(asciiKhongXdt) ||
      /\bma\s+(?:hs|hang\s+hoa)\s+(?:cua\s+.+?\s+)?(?:la\s+gi|nao|bao\s+nhieu|8\s+(?:chu\s+)?so)\b/.test(
        asciiKhongXdt,
      ) ||
      /\b(?:thuoc|vao|ap)\s+ma\s+hs\s+(?:nao|gi|8\s+so)\b/.test(asciiKhongXdt) ||
      /\bphan\s+loai\s+(?:ma\s+hs|hang\s+hoa\s+.+?\s+vao\s+ma|mat\s+hang)\b/.test(asciiKhongXdt) ||
      /\b(?:xac\s+dinh\s+ma\s+hs|ma\s+hs\s+8\s+(?:chu\s+)?so\s+cua)\b/.test(asciiKhongXdt) ||
      /\b(?:engine|bo\s+may|api)\s+(?:phan\s+loai|ap\s+ma)\s+hs\b/.test(asciiKhongXdt)
    ) {
      return {
        thuoc_hs_code_api: true,
        ly_do: 'Câu hỏi đề nghị phân loại / áp mã HS từ mô tả hàng hóa (thuộc động cơ hs-code-api, ngoài biên oz-wiki-plhq).',
      };
    }
  }

  return { thuoc_hs_code_api: false, ly_do: null };
}

function dinhDangCanhDi(raw, store) {
  const c = chuanCanh(raw);
  if (!c) return null;
  const hit = chonBanGhi(store.byKhoa.get(khoa(c.so_hieu)), khoa(c.so_hieu));
  return {
    ...c,
    ten: hit?.ten || null,
    tinh_trang: hit?.tinh_trang || null,
    hieu_luc_tu: hit?.hieu_luc_tu || null,
    het_hieu_luc_tu: hit?.het_hieu_luc_tu || null,
  };
}

function dinhDangCanhNguoc(raw, store) {
  if (!raw || typeof raw !== 'object') return null;
  const hit = chonBanGhi(store.byKhoa.get(khoa(raw.tu)), khoa(raw.tu));
  return {
    ...raw,
    ten: hit?.ten || null,
    tinh_trang: hit?.tinh_trang || null,
    hieu_luc_tu: hit?.hieu_luc_tu || null,
    het_hieu_luc_tu: hit?.het_hieu_luc_tu || null,
  };
}

function suyQuanHeNguocTuGhiChu(doc, store) {
  const empty = { bi_thay_the_boi: [], bi_bai_bo_boi: [] };
  if (!doc || doc.tinh_trang !== 'HET_HIEU_LUC') return empty;
  const ng = doc.quan_he_nguoc || {};
  if ((ng.bi_thay_the_boi || []).length > 0 || (ng.bi_bai_bo_boi || []).length > 0) return empty;
  const text = String(doc.ghi_chu || '').normalize('NFC').trim();
  if (!text) return empty;

  const selfK = khoa(doc.so_hieu);
  const biThay = [];
  const biBai = [];
  const acceptTarget = (rawSo, bucket) => {
    const rk = khoa(rawSo);
    if (!rk || rk === selfK) return;
    const rDoc = chonBanGhi(store?.byKhoa?.get(rk), rk);
    if (!rDoc) return;
    if (doc.ngay_ban_hanh && rDoc.ngay_ban_hanh && String(rDoc.ngay_ban_hanh) < String(doc.ngay_ban_hanh)) {
      return;
    }
    if (!bucket.includes(rDoc.so_hieu)) bucket.push(rDoc.so_hieu);
  };

  for (const clause of text.split(/[;.]\s+/)) {
    const mBai = clause.match(/(?:bị\s+bãi\s+bỏ\s+bởi|bãi\s+bỏ\s+bởi)\s+(.+)$/iu);
    if (mBai) {
      const re = new RegExp(RE_SO_HIEU_WIKI.source, 'gi');
      for (const m of mBai[1].matchAll(re)) acceptTarget(m[0], biBai);
      continue;
    }
    const mThay = clause.match(/(?:bị\s+thay\s+thế\s+bởi|thay\s+thế\s+bởi|hết\s+hiệu\s+lực[^.;]*?\b(?:khi|theo)\b)\s+(.+)$/iu);
    if (mThay) {
      const re = new RegExp(RE_SO_HIEU_WIKI.source, 'gi');
      for (const m of mThay[1].matchAll(re)) acceptTarget(m[0], biThay);
    }
  }
  return { bi_thay_the_boi: biThay, bi_bai_bo_boi: biBai };
}

function truyVetChuoiThayThe(doc, store, maxDepth = 10) {
  const chuoiTien = []; // hướng tới văn bản mới thay thế/bãi bỏ
  const daThamTien = new Set([khoa(doc.so_hieu)]);
  const hangDoi = [{ node: doc, buoc: 0 }];
  while (hangDoi.length) {
    const { node, buoc } = hangDoi.shift();
    if (buoc >= maxDepth) continue;
    const ng = node.quan_he_nguoc || {};
    const fb = suyQuanHeNguocTuGhiChu(node, store);
    const canhTien = {
      bi_thay_the_boi: (ng.bi_thay_the_boi || []).length ? ng.bi_thay_the_boi : fb.bi_thay_the_boi.map((tu) => ({ tu })),
      bi_bai_bo_boi: (ng.bi_bai_bo_boi || []).length ? ng.bi_bai_bo_boi : fb.bi_bai_bo_boi.map((tu) => ({ tu })),
    };
    for (const qh of ['bi_thay_the_boi', 'bi_bai_bo_boi']) {
      for (const e of canhTien[qh] || []) {
        const k = khoa(e.tu);
        if (!k) continue;
        const nextDoc = chonBanGhi(store.byKhoa.get(k), k);
        chuoiTien.push({
          buoc: buoc + 1,
          tu: node.so_hieu,
          quan_he: qh,
          van_ban_moi: nextDoc?.so_hieu || e.tu,
          tinh_trang: nextDoc?.tinh_trang || null,
          pham_vi: e.pham_vi || null,
          tu_ngay: e.tu_ngay || null,
          can_cu: e.can_cu || null,
        });
        if (nextDoc && !daThamTien.has(k)) {
          daThamTien.add(k);
          hangDoi.push({ node: nextDoc, buoc: buoc + 1 });
        }
      }
    }
  }

  const chuoiLui = []; // hướng về các văn bản cũ mà văn bản này thay thế/bãi bỏ
  const daThamLui = new Set([khoa(doc.so_hieu)]);
  const hangDoiLui = [{ node: doc, buoc: 0 }];
  while (hangDoiLui.length) {
    const { node, buoc } = hangDoiLui.shift();
    if (buoc >= maxDepth) continue;
    const qhDi = node.quan_he || {};
    for (const qh of ['thay_the', 'bai_bo']) {
      for (const raw of qhDi[qh] || []) {
        const c = chuanCanh(raw);
        if (!c) continue;
        const k = khoa(c.so_hieu);
        const prevDoc = chonBanGhi(store.byKhoa.get(k), k);
        chuoiLui.push({
          buoc: buoc + 1,
          tu: node.so_hieu,
          quan_he: qh,
          van_ban_cu: prevDoc?.so_hieu || c.so_hieu,
          tinh_trang: prevDoc?.tinh_trang || null,
          pham_vi: c.pham_vi || null,
          tu_ngay: c.tu_ngay || null,
          can_cu: c.can_cu || null,
        });
        if (prevDoc && !daThamLui.has(k)) {
          daThamLui.add(k);
          hangDoiLui.push({ node: prevDoc, buoc: buoc + 1 });
        }
      }
    }
  }

  return { thay_the_boi_chuoi: chuoiTien, thay_the_cho_chuoi: chuoiLui };
}

function goiYSoHieu(store, soHieu, max = 8) {
  const raw = String(soHieu || '').trim();
  const k = khoa(raw);
  if (!k) return [];
  const kBoTienTo = khoa(raw.replace(/^(?:TT|NĐ|ND|QĐ|QD|NQ|TTLT|CT|LUẬT|LUAT|CV)\s+/i, ''));
  const kBoDauGach = kBoTienTo.replace(/[-/.]/g, '');
  const soPhanTu = kBoTienTo.split(/[^A-Z0-9]+/).filter((x) => /\d/.test(x));

  const scored = [];
  for (const d of store.registry?.van_ban || []) {
    let best = 0;
    const allNames = [d.so_hieu, ...(Array.isArray(d.so_hieu_khac) ? d.so_hieu_khac : [])];
    for (const s of allNames) {
      const ks = khoa(s);
      const ksNoPunct = ks.replace(/[-/.]/g, '');
      if (ks === kBoTienTo) best = Math.max(best, 100);
      else if (kBoDauGach && ksNoPunct === kBoDauGach) best = Math.max(best, 95);
      else if (ks.startsWith(kBoTienTo) || kBoTienTo.startsWith(ks)) best = Math.max(best, 80);
      else if (ks.includes(kBoTienTo)) best = Math.max(best, 70);
      else if (kBoDauGach.length >= 5 && ksNoPunct.includes(kBoDauGach)) best = Math.max(best, 60);
      else if (soPhanTu.length >= 2 && soPhanTu.every((p) => ks.includes(p))) best = Math.max(best, 50);
    }
    if (best === 0 && raw.length >= 4) {
      const normTen = chuanHoaVanBan(d.ten);
      const normRaw = chuanHoaVanBan(raw);
      if (normTen.includes(normRaw)) best = 30;
    }
    if (best > 0) {
      scored.push({
        score: best,
        so_hieu: d.so_hieu,
        ten: d.ten,
        tinh_trang: d.tinh_trang,
        hieu_luc_tu: d.hieu_luc_tu || null,
        het_hieu_luc_tu: d.het_hieu_luc_tu || null,
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.so_hieu.localeCompare(b.so_hieu))
    .slice(0, max)
    .map(({ score: _s, ...rest }) => rest);
}

/**
 * Tra cứu hiệu lực văn bản theo số hiệu (khớp chính xác `khoa()` trên `so_hieu` và `so_hieu_khac`, kèm gợi ý gần đúng).
 * @param {object} store
 * @param {string} soHieu
 */
export function traHieuLuc(store, soHieu, { tai_ngay } = {}) {
  const tnCheck = chuanHoaTaiNgay(tai_ngay);
  if (!tnCheck.hopLe) {
    return {
      tim_thay: false,
      truy_van: soHieu ?? null,
      tai_ngay: String(tai_ngay),
      loi: tnCheck.loi,
      goi_y: [],
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  const taiNgay = tnCheck.giaTri;
  const truyVan = String(soHieu || '').trim();
  const k = khoa(truyVan);
  if (!k) {
    return {
      tim_thay: false,
      truy_van: soHieu ?? null,
      loi: 'Thiếu số hiệu văn bản cần tra cứu.',
      goi_y: [],
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const hits = store.byKhoa.get(k);
  const doc = chonBanGhi(hits, k);
  if (!doc) {
    return {
      tim_thay: false,
      truy_van: truyVan,
      ...(taiNgay ? { tai_ngay: taiNgay } : {}),
      goi_y: goiYSoHieu(store, truyVan),
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const quanHe = {};
  for (const [qh] of Object.entries(QUAN_HE)) {
    const arr = (doc.quan_he?.[qh] || []).map((raw) => dinhDangCanhDi(raw, store)).filter(Boolean);
    if (arr.length) quanHe[qh] = arr;
  }

  const quanHeNguoc = {};
  for (const [, tenNguoc] of Object.entries(QUAN_HE)) {
    const arr = (doc.quan_he_nguoc?.[tenNguoc] || []).map((raw) => dinhDangCanhNguoc(raw, store)).filter(Boolean);
    if (arr.length) quanHeNguoc[tenNguoc] = arr;
  }

  const daDoiChieu = doc.xac_minh?.hieu_luc_da_doi_chieu === true;
  const nguonBacA = locNguonBacA(doc, store.nguonUyTin);
  const chuoiQuanHe = truyVetChuoiThayThe(doc, store);
  const ttTaiNgay = taiNgay ? tinhTinhTrangTaiNgay(doc, taiNgay, store) : null;

  return {
    tim_thay: true,
    truy_van: truyVan,
    khop_qua_so_hieu_khac: khoa(doc.so_hieu) !== k,
    so_hieu: doc.so_hieu,
    so_hieu_khac: Array.isArray(doc.so_hieu_khac) ? doc.so_hieu_khac : [],
    slug: doc.slug || null,
    loai: doc.loai || null,
    ten: doc.ten || null,
    co_quan: doc.co_quan || null,
    co_quan_ten: (doc.co_quan && store.coQuanTen?.[doc.co_quan]) || null,
    ngay_ban_hanh: doc.ngay_ban_hanh || null,
    hieu_luc_tu: doc.hieu_luc_tu || null,
    het_hieu_luc_tu: doc.het_hieu_luc_tu || null,
    tinh_trang: doc.tinh_trang || 'CHUA_XAC_MINH',
    ...(taiNgay ? { tai_ngay: taiNgay, ...ttTaiNgay } : {}),
    nhanh: Array.isArray(doc.nhanh) ? doc.nhanh : [],
    quan_he: quanHe,
    quan_he_nguoc: quanHeNguoc,
    chuoi_quan_he: chuoiQuanHe,
    nguon_bac_a: nguonBacA,
    nguon: chiTietNguon(doc, store.nguonUyTin),
    bac_nguon_cao_nhat: doc.bac_nguon_cao_nhat || null,
    xac_minh: {
      muc: doc.xac_minh?.muc || 'CHUA_XAC_MINH',
      hieu_luc_da_doi_chieu: daDoiChieu,
      ngay: doc.xac_minh?.ngay || null,
      pham_vi: doc.xac_minh?.pham_vi || null,
      so_dieu_khoan_nguon_a: Array.isArray(doc.xac_minh?.dieu_khoan) ? doc.xac_minh.dieu_khoan.length : 0,
      canh_bao: daDoiChieu
        ? null
        : 'Cảnh báo: Hiệu lực chưa được đối chiếu văn bản gốc nguồn bậc A (hieu_luc_da_doi_chieu !== true). Cần mở nguồn bậc A kiểm tra lại trước khi áp dụng.',
    },
    ghi_chu: doc.ghi_chu || null,
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
  };
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function chuanHoaDieu(val) {
  if (val === undefined || val === null || val === '') return null;
  return String(val)
    .normalize('NFC')
    .trim()
    .replace(/^điều\s+/i, '')
    .replace(/[.)]+$/, '')
    .toLowerCase();
}

function chuanHoaKhoan(val) {
  if (val === undefined || val === null || val === '') return null;
  return String(val)
    .normalize('NFC')
    .trim()
    .replace(/^khoản\s+/i, '')
    .replace(/[.)]+$/, '')
    .toLowerCase();
}

function chuanHoaDiem(val) {
  if (val === undefined || val === null || val === '') return null;
  return String(val)
    .normalize('NFC')
    .trim()
    .replace(/^điểm\s+/i, '')
    .replace(/[.)]+$/, '')
    .toLowerCase();
}

function diemKhopTuKhoa(text, kwInfo) {
  if (!kwInfo.norm) return 1;
  const hay = chuanHoaVanBan(text);
  if (!hay) return 0;
  const hayWords = new Set(hay.split(/[^a-z0-9]+/).filter(Boolean));
  let score = 0;
  if (hay.includes(kwInfo.norm)) score += 50;
  if (kwInfo.hasDiacritics) {
    const rawLower = String(text || '').normalize('NFC').toLowerCase();
    if (rawLower.includes(kwInfo.nfcLower)) score += 30;
  }
  const tokens = kwInfo.coreTokens;
  if (!tokens.length) return score;
  let matched = 0;
  for (const t of tokens) {
    if (hayWords.has(t) || (t.length >= 5 && hay.includes(t))) matched += 1;
  }
  if (matched === 0) return 0;
  if (tokens.length >= 2 && matched < Math.ceil(tokens.length * 0.6) && score === 0) return 0;
  score += Math.round((matched / tokens.length) * 30);
  return score;
}

/**
 * Tra cứu điều khoản 2 tầng: ưu tiên tuyệt đối `NGUYEN_VAN_NGUON_A`,
 * chỉ tìm mở rộng sang `TOM_TAT_NHAP` khi `chi_nguyen_van !== true` và cần mở rộng.
 */
export function traDieuKhoan(
  store,
  { so_hieu, dieu, khoan, diem, tu_khoa, chi_nguyen_van = false, limit = 15, tai_ngay } = {},
) {
  const tnCheck = chuanHoaTaiNgay(tai_ngay);
  if (!tnCheck.hopLe) {
    return {
      truy_van: {
        so_hieu: so_hieu ?? null,
        dieu: dieu ?? null,
        khoan: khoan ?? null,
        diem: diem ?? null,
        tu_khoa: tu_khoa ?? null,
        chi_nguyen_van: Boolean(chi_nguyen_van),
        tai_ngay: String(tai_ngay),
      },
      loi: tnCheck.loi,
      tong_nguyen_van: 0,
      tong_tom_tat_nhap: 0,
      nguyen_van_nguon_a: [],
      tom_tat_nhap: [],
      canh_bao_tang_nhap: null,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  const taiNgay = tnCheck.giaTri;
  const maxItems = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Number(limit) : 15;
  const dieuNorm = chuanHoaDieu(dieu);
  const khoanNorm = chuanHoaKhoan(khoan);
  const diemNorm = chuanHoaDiem(diem);
  const kwInfo = tachTuKhoa(tu_khoa);

  let targetKhoa = null;
  let canonicalSoHieu = null;
  if (so_hieu) {
    const k = khoa(so_hieu);
    const doc = chonBanGhi(store.byKhoa.get(k), k);
    targetKhoa = doc ? khoa(doc.so_hieu) : k;
    canonicalSoHieu = doc ? doc.so_hieu : String(so_hieu).trim();
  }

  const hitsA = [];
  const nguonAVbList = targetKhoa && store.dkNguonAByKhoa instanceof Map
    ? (store.dkNguonAByKhoa.has(targetKhoa) ? [store.dkNguonAByKhoa.get(targetKhoa)] : [])
    : (store.dieuKhoan?.nguyen_van_nguon_a || []);
  for (const vb of nguonAVbList) {
    if (targetKhoa && khoa(vb.so_hieu) !== targetKhoa) continue;
    const docMetaA = chonBanGhi(store.byKhoa.get(khoa(vb.so_hieu)), khoa(vb.so_hieu));
    const ttVb = taiNgay ? tinhTinhTrangTaiNgay(docMetaA || vb, taiNgay, store) : null;
    for (const dk of vb.dieu_khoan || []) {
      if (dieuNorm !== null && chuanHoaDieu(dk.dieu) !== dieuNorm) continue;
      if (khoanNorm !== null && chuanHoaKhoan(dk.khoan) !== khoanNorm) continue;
      if (diemNorm !== null && chuanHoaDiem(dk.diem) !== diemNorm) continue;
      const kwScore = diemKhopTuKhoa(
        `${vb.so_hieu} Điều ${dk.dieu} ${dk.noi_dung || ''}`,
        kwInfo,
      );
      if (kwInfo.norm && kwScore === 0) continue;
      const rawLichSu = Array.isArray(dk.lich_su_tac_dong) ? dk.lich_su_tac_dong : [];
      const taiTao = taiTaoDieuKhoanTaiNgay({
        dieuGoc: dk,
        vbDich: docMetaA || vb,
        lichSuTacDong: rawLichSu,
        store,
        taiNgay,
      });
      const lichSuTacDong = taiTao.cac_tac_dong_hieu_luc;
      const trangThaiDieu = taiTao.trang_thai_dieu_tai_ngay;
      const canhBaoSuaDoi = taiTao.canh_bao_ktstq || (lichSuTacDong.length > 0
        ? `Điều này${taiNgay ? ` (tại ngày ${taiNgay})` : ''} ở trạng thái ${trangThaiDieu}: bị tác động bởi ${lichSuTacDong.map((e) => `${e.can_cu || e.van_ban_nguon}${e.tu_ngay ? ` (hiệu lực ${e.tu_ngay})` : ''}`).join('; ')}.`
        : null);
      const dieuKhoanSuaDoiLienQuan = lichSuTacDong.length > 0
        ? lichSuTacDong.slice(-3).map((e) => {
          const vbSrc = store.dkNguonAByKhoa instanceof Map ? store.dkNguonAByKhoa.get(khoa(e.van_ban_nguon)) : null;
          const hitSrc = (vbSrc?.dieu_khoan || []).find(
            (x) => String(x.dieu) === String(e.dieu_nguon)
              && (e.khoan_nguon == null || String(x.khoan) === String(e.khoan_nguon) || x.khoan == null),
          );
          const noiDungNguon = e.noi_dung_dieu_nguon || e.trich_dan_thay_the || hitSrc?.noi_dung || '';
          if (!noiDungNguon && !hitSrc) return null;
          return {
            loai: e.loai,
            so_hieu: vbSrc?.so_hieu || e.van_ban_nguon,
            dieu: hitSrc?.dieu ?? e.dieu_nguon,
            khoan: e.khoan_nguon ?? hitSrc?.khoan ?? null,
            tu_ngay: e.tu_ngay ?? null,
            trang_pdf: hitSrc?.trang_pdf ?? e.trang_pdf ?? null,
            noi_dung: String(noiDungNguon).slice(0, 800),
            ...(e.trich_dan_thay_the ? { trich_dan_thay_the: e.trich_dan_thay_the } : {}),
          };
        }).filter(Boolean)
        : [];
      hitsA.push({
        _score: kwScore,
        tang_tin_cay: 'NGUYEN_VAN_NGUON_A',
        nguyen_van_da_xac_minh: true,
        so_hieu: vb.so_hieu,
        slug: vb.slug,
        ten_van_ban: vb.ten || null,
        tinh_trang: vb.tinh_trang || null,
        ...(taiNgay ? {
          tai_ngay: taiNgay,
          tinh_trang_tai_ngay: ttVb?.tinh_trang_tai_ngay || null,
          do_chinh_xac_ngay: ttVb?.do_chinh_xac_ngay || null,
        } : {}),
        hieu_luc_tu: vb.hieu_luc_tu || null,
        het_hieu_luc_tu: vb.het_hieu_luc_tu || null,
        hieu_luc_da_doi_chieu: vb.hieu_luc_da_doi_chieu === true,
        nguon_a: vb.nguon_a || null,
        dieu: dk.dieu,
        khoan: dk.khoan ?? null,
        diem: dk.diem ?? null,
        ...(dk.phan ? { phan: dk.phan } : {}),
        noi_dung: dk.noi_dung,
        trang_pdf: dk.trang_pdf ?? null,
        sha256_pdf: dk.sha256_pdf ?? null,
        trang_thai_dieu: trangThaiDieu,
        lich_su_tac_dong: lichSuTacDong,
        tac_dong_sau_ngay_tra_cuu: taiTao.tac_dong_sau_ngay_tra_cuu,
        ...(taiTao.tac_dong_bi_tam_ngung_hoac_chua_hl.length > 0
          ? { tac_dong_bi_tam_ngung_hoac_chua_hl: taiTao.tac_dong_bi_tam_ngung_hoac_chua_hl }
          : {}),
        tai_tao_tai_ngay: taiTao,
        ...(canhBaoSuaDoi ? { canh_bao_sua_doi: canhBaoSuaDoi } : {}),
        ...(dieuKhoanSuaDoiLienQuan.length > 0 ? { dieu_khoan_sua_doi_lien_quan: dieuKhoanSuaDoiLienQuan } : {}),
      });
    }
  }

  if (kwInfo.norm) {
    hitsA.sort((a, b) => b._score - a._score);
  }
  const nguyenVan = hitsA.slice(0, maxItems).map(({ _score, ...rest }) => rest);

  // Chỉ mở rộng sang TOM_TAT_NHAP khi:
  // 1) chi_nguyen_van !== true
  // 2) chưa đủ limit từ NGUYEN_VAN_NGUON_A
  // 3) và không phải trường hợp đã khớp đúng cặp (so_hieu + dieu) ở NGUYEN_VAN_NGUON_A
  const daKhopDieuCuTheNguonA = Boolean(targetKhoa && dieuNorm !== null && nguyenVan.length > 0);
  const canTimMoRong = chi_nguyen_van !== true && nguyenVan.length < maxItems && !daKhopDieuCuTheNguonA;

  const hitsT = [];
  if (canTimMoRong) {
    const daCoTrongA = new Set(
      nguyenVan.map((x) => `${khoa(x.so_hieu)}::${chuanHoaDieu(x.dieu)}`),
    );
    const remaining = maxItems - nguyenVan.length;

    for (const vb of store.dieuKhoan?.tom_tat_nhap || []) {
      const kVb = khoa(vb.so_hieu);
      if (targetKhoa && kVb !== targetKhoa) continue;
      const docMeta = chonBanGhi(store.byKhoa.get(kVb), kVb);
      for (const dk of vb.dieu_khoan || []) {
        const dkDieuNorm = chuanHoaDieu(dk.dieu);
        if (dieuNorm !== null && dkDieuNorm !== dieuNorm) continue;
        // Bỏ qua cặp (so_hieu, dieu) đã có bản nguyên văn nguồn A trong kết quả nếu không lọc theo khoản/điểm riêng
        if (daCoTrongA.has(`${kVb}::${dkDieuNorm}`) && khoanNorm === null && diemNorm === null) continue;
        // TOM_TAT_NHAP không có cấu trúc trường khoan/diem tách riêng; kiểm trong nội dung nếu user lọc khoản/điểm
        const fullText = [
          vb.so_hieu,
          dk.dieu,
          dk.ten,
          dk.tom_tat,
          ...(Array.isArray(dk.nghia_vu_xnk) ? dk.nghia_vu_xnk : []),
        ]
          .filter(Boolean)
          .join(' ');
        if (khoanNorm !== null && !new RegExp(`\\bkhoan\\s+${escapeRegExp(boDau(khoanNorm))}\\b`).test(chuanHoaVanBan(fullText))) {
          continue;
        }
        if (diemNorm !== null && !new RegExp(`\\bdiem\\s+${escapeRegExp(boDau(diemNorm))}\\b`).test(chuanHoaVanBan(fullText))) {
          continue;
        }
        const kwScore = diemKhopTuKhoa(fullText, kwInfo);
        if (kwInfo.norm && kwScore === 0) continue;

        hitsT.push({
          _score: kwScore,
          tang_tin_cay: 'TOM_TAT_NHAP',
          da_soat: false,
          luu_y: CANH_BAO_TOM_TAT_NHAP,
          so_hieu: vb.so_hieu || docMeta?.so_hieu || null,
          slug: vb.slug,
          ten_van_ban: docMeta?.ten || null,
          tinh_trang: vb.tinh_trang || docMeta?.tinh_trang || null,
          hieu_luc_tu: vb.hieu_luc_tu || docMeta?.hieu_luc_tu || null,
          het_hieu_luc_tu: vb.het_hieu_luc_tu || docMeta?.het_hieu_luc_tu || null,
          nguon_a: vb.nguon_a || null,
          dieu: dk.dieu ?? null,
          ten: dk.ten ?? null,
          tom_tat: dk.tom_tat ?? null,
          nghia_vu_xnk: Array.isArray(dk.nghia_vu_xnk) ? dk.nghia_vu_xnk : [],
          nguon_trich: dk.nguon_trich ?? null,
        });
      }
    }
    if (kwInfo.norm) {
      hitsT.sort((a, b) => b._score - a._score);
    }
    hitsT.splice(remaining);
  }

  const tomTatNhap = hitsT.map(({ _score, ...rest }) => rest);

  return {
    truy_van: {
      so_hieu: canonicalSoHieu || so_hieu || null,
      dieu: dieu ?? null,
      khoan: khoan ?? null,
      diem: diem ?? null,
      tu_khoa: tu_khoa ?? null,
      chi_nguyen_van: Boolean(chi_nguyen_van),
      ...(taiNgay ? { tai_ngay: taiNgay } : {}),
    },
    ...(taiNgay ? { tai_ngay: taiNgay } : {}),
    tong_nguyen_van: nguyenVan.length,
    tong_tom_tat_nhap: tomTatNhap.length,
    nguyen_van_nguon_a: nguyenVan,
    tom_tat_nhap: tomTatNhap,
    canh_bao_tang_nhap: tomTatNhap.length > 0 ? store.dieuKhoan?.canh_bao_tang_nhap || CANH_BAO_TOM_TAT_NHAP : null,
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
  };
}

function trichSoHieuTrongCauHoi(cauHoi, byKhoa) {
  const nfc = String(cauHoi || '').normalize('NFC');
  const found = [];
  const missing = [];
  const qcvnCodes = [];
  const seen = new Set();
  const seenMissing = new Set();
  const seenQcvn = new Set();

  // Bóc trước mã quy chuẩn/tiêu chuẩn (QCVN/TCVN) để không làm rơi phần đuôi "2023/BCT" vào soHieuThieuTrongSo.
  const reQcvn = new RegExp(RE_QCVN_TCVN.source, RE_QCVN_TCVN.flags);
  const nfcKhongQcvn = nfc.replace(reQcvn, (full) => {
    const cleanQ = String(full || '').trim().replace(/[.,;:!?)]+$/, '');
    const variants = taoBienTheMaQcvn(cleanQ);
    let matchedDirect = false;
    for (const v of variants) {
      if (byKhoa.has(v)) {
        matchedDirect = true;
        if (!seen.has(v)) {
          seen.add(v);
          found.push(v);
        }
      }
    }
    const canonQ = variants[0];
    if (canonQ && !seenQcvn.has(canonQ)) {
      seenQcvn.add(canonQ);
      qcvnCodes.push({ raw: cleanQ, variants, matchedDirect });
    }
    return ' ';
  });

  const add = (raw) => {
    const clean = String(raw || '').trim().replace(/[.,;:!?)]+$/, '');
    const k = khoa(clean);
    if (!k) return;
    if (byKhoa.has(k)) {
      if (!seen.has(k)) {
        seen.add(k);
        found.push(k);
      }
    } else if (/^\d{1,5}\/(?:\d{4}\/)?[A-ZĐ]{2,}/.test(k) && !seenMissing.has(k)) {
      seenMissing.add(k);
      missing.push(clean);
    }
  };
  for (const re of [RE_SO_HIEU_WIKI, RE_SO_HIEU_BO_SUNG]) {
    const r = new RegExp(re.source, re.flags);
    for (const m of nfcKhongQcvn.matchAll(r)) add(m[0]);
  }
  for (const tok of nfcKhongQcvn.split(/[\s,;()[\]{}"'«»“”`]+/)) {
    if (/\d/.test(tok) && /[/-]/.test(tok)) add(tok);
  }
  return { found, missing, qcvnCodes };
}

function kiemVanBanChuaCoToanVan(doc, store) {
  if (!doc) return true;
  const k = khoa(doc.so_hieu);
  const coWiki = Boolean(doc.slug && store.wikiTrangBySlug.has(doc.slug));
  const coDka = Boolean(k && store.dkNguonAByKhoa.has(k));
  const coDh = Boolean(k && store.dkTomTatByKhoa.has(k));
  if (!coWiki && !coDka && !coDh) return true;
  const maChan = doc.xac_minh?.chan?.ma;
  const coToanVan = Array.isArray(doc.toan_van) ? doc.toan_van.length > 0 : Boolean(doc.toan_van);
  return (maChan === 'THIEU_PDF_A' || maChan === 'CHO_CONG_BO_A') && !coToanVan && !coDka && !coDh;
}

function laTbTchq(doc) {
  return doc?.loai === 'TB_TCHQ' || String(doc?.so_hieu || '').includes('TB-TCHQ') || String(doc?.so_hieu || '').includes('TB-CHQ');
}

function layChiMucBm25Kho(store) {
  if (store._bm25Cache) return store._bm25Cache;
  const docs = [];
  const docMetaByIdx = [];
  const chunkIndexMap = new WeakMap();
  const dkaIndexMap = new WeakMap();

  for (const chunk of store.wikiChunks?.chunks || []) {
    chunkIndexMap.set(chunk, docs.length);
    const own = store.bySlug.get(chunk.slug) || store.bySlug.get(String(chunk.slug || '').replace(/^sources\//, '')) || null;
    docMetaByIdx.push({ so_hieu: own?.so_hieu || null, slug: chunk.slug || null });
    docs.push({
      tieuDe: chunk.tieu_de || '',
      muc: `${chunk.muc || ''} ${(chunk.tags || []).join(' ')}`,
      noiDung: chunk.noi_dung || '',
    });
  }
  for (const vb of store.dieuKhoan?.nguyen_van_nguon_a || []) {
    const titleVb = `${vb.so_hieu || ''} ${vb.ten || ''}`;
    for (const dk of vb.dieu_khoan || []) {
      dkaIndexMap.set(dk, docs.length);
      docMetaByIdx.push({ so_hieu: vb.so_hieu || null, slug: vb.slug || null });
      docs.push({
        tieuDe: titleVb,
        muc: `Điều ${dk.dieu}${dk.khoan ? ` khoản ${dk.khoan}` : ''}${dk.diem ? ` điểm ${dk.diem}` : ''}`,
        noiDung: dk.noi_dung || '',
      });
    }
  }

  const bm25 = taoChiMucBm25(docs);
  // Thống kê tần suất tài liệu có dấu NFC (`accDf`) để không chập từ đồng hình không dấu (vd "hôn" ≠ "hơn") ở cổng OOS
  const accDf = new Map();
  for (let di = 0; di < docs.length; di += 1) {
    const d = docs[di];
    const words = new Set(
      `${d.tieuDe} ${d.muc} ${d.noiDung}`
        .normalize('NFC')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 2),
    );
    for (const w of words) accDf.set(w, (accDf.get(w) || 0) + 1);
  }
  store._bm25Cache = { bm25, docMetaByIdx, chunkIndexMap, dkaIndexMap, accDf };
  return store._bm25Cache;
}

function lamSachMoTaChuDeVb(rawText) {
  const parts = String(rawText || '').normalize('NFC').split(/[;.]\s+/);
  const kept = [];
  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if (/(?:bị\s+(?:thay\s+thế|bãi\s+bỏ)\s+bởi|thay\s+thế\s+bởi|bãi\s+bỏ\s+bởi|hết\s+hiệu\s+lực\s+từ|đã\s+đối\s+chiếu|đối\s+chiếu\s+(?:thẻ|toàn\s+văn|PDF)|SHA-256|vanban\.chinhphu|vbpl\.vn|docid=)/i.test(s)) {
      continue;
    }
    kept.push(s);
  }
  return kept.join('. ');
}

function layChiMucQcvnKho(store) {
  if (store._qcvnIndex) return store._qcvnIndex;
  const map = new Map();
  const add = (variantKey, soHieu, weight) => {
    if (!variantKey || !soHieu) return;
    const k = khoa(soHieu);
    if (!k) return;
    let bucket = map.get(variantKey);
    if (!bucket) {
      bucket = new Map();
      map.set(variantKey, bucket);
    }
    const prev = bucket.get(k) || 0;
    if (weight > prev) bucket.set(k, weight);
  };
  for (const doc of store.registry?.van_ban || []) {
    if (!doc?.so_hieu || laTbTchq(doc)) continue;
    const fields = [
      { text: `${doc.so_hieu} ${(doc.so_hieu_khac || []).join(' ')}`, w: 3 },
      { text: doc.ten || '', w: 2 },
      { text: `${doc.ghi_chu || ''} ${doc.xac_minh?.pham_vi || ''}`, w: 2 },
    ];
    for (const { text, w } of fields) {
      if (!text) continue;
      const r = new RegExp(RE_QCVN_TCVN.source, RE_QCVN_TCVN.flags);
      for (const m of String(text).normalize('NFC').matchAll(r)) {
        for (const v of taoBienTheMaQcvn(m[0])) add(v, doc.so_hieu, w);
      }
    }
  }
  for (const ent of store.thucThe?.thuc_the || []) {
    if (ent.nhom !== 'QUY_CHUAN_TIEU_CHUAN') continue;
    for (const v of taoBienTheMaQcvn(ent.ma || ent.ten || '')) {
      for (const sh of ent.van_ban_can_cu || []) add(v, sh, 2);
    }
  }
  store._qcvnIndex = map;
  return map;
}

function layChiMucRegistryBm25(store) {
  if (store._regBm25Cache) return store._regBm25Cache;
  const regDocs = [];
  const docRefs = [];
  for (const doc of store.registry?.van_ban || []) {
    if (!doc?.so_hieu || laTbTchq(doc)) continue;
    const body = lamSachMoTaChuDeVb(`${doc.ghi_chu || ''}. ${doc.xac_minh?.pham_vi || ''}`);
    regDocs.push({
      tieuDe: `${doc.so_hieu} ${(doc.so_hieu_khac || []).join(' ')} ${doc.ten || ''}`,
      muc: `${(doc.nhanh || []).join(' ')} ${doc.co_quan || ''}`,
      noiDung: body,
    });
    docRefs.push(doc);
  }
  const bm25 = taoChiMucBm25(regDocs);
  store._regBm25Cache = { bm25, docRefs };
  return store._regBm25Cache;
}

function daDangHoaTheoDoPhuIdf(candidates, bm25Index, qSpec, getDocIdx, getGroupKey, limit, maxPerGroup = 2) {
  if (!Array.isArray(candidates) || candidates.length <= 1) return (candidates || []).slice(0, limit);
  const poolLimit = Math.min(80, candidates.length);
  const pool = candidates.slice(0, poolLimit);
  const tail = candidates.slice(poolLimit);

  const highIdfTerms = (qSpec?.unigramTerms || []).filter((t) => t.idf >= 1.2);
  const totalHighIdf = highIdfTerms.reduce((s, t) => s + t.idf, 0);
  const inCorpBigrams = (qSpec?.bigramTerms || []).filter((t) => t.inCorpus);
  const totalBiIdf = inCorpBigrams.reduce((s, t) => s + t.idf, 0);
  if (totalHighIdf <= 0) {
    const counts = new Map();
    const first = [];
    const overflow = [];
    for (const c of candidates) {
      const k = getGroupKey(c);
      const cnt = counts.get(k) || 0;
      if (cnt < maxPerGroup) {
        counts.set(k, cnt + 1);
        first.push(c);
      } else {
        overflow.push(c);
      }
    }
    return [...first, ...overflow].slice(0, limit);
  }

  const covered = new Set();
  const coveredTerms = new Set();
  const groupCounts = new Map();
  const selected = [];
  const usedIdx = new Set();

  // Giữ #1 theo điểm gốc (trừ khi tràn) để không làm xáo trộn top-1 đơn ý
  const pickAt = (idx) => {
    const item = pool[idx];
    usedIdx.add(idx);
    const gk = getGroupKey(item);
    groupCounts.set(gk, (groupCounts.get(gk) || 0) + 1);
    const st = getDocIdx(item);
    if (st?.matchedUnigrams) {
      for (const u of st.matchedUnigrams) covered.add(u);
    }
    if (st?.matchedTerms) {
      for (const mt of st.matchedTerms) coveredTerms.add(mt);
    }
    selected.push(item);
  };

  pickAt(0);

  while (selected.length < Math.min(limit, pool.length)) {
    let bestIdx = -1;
    let bestGain = -Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      if (usedIdx.has(i)) continue;
      const item = pool[i];
      const gk = getGroupKey(item);
      if ((groupCounts.get(gk) || 0) >= maxPerGroup) continue;
      const st = getDocIdx(item);
      let newIdf = 0;
      let newBiIdf = 0;
      if (st?.matchedUnigrams) {
        for (const qt of highIdfTerms) {
          if (!covered.has(qt.term) && st.matchedUnigrams.has(qt.term)) {
            newIdf += qt.idf;
          }
        }
      }
      if (totalBiIdf > 0 && st?.matchedTerms) {
        for (const bt of inCorpBigrams) {
          if (!coveredTerms.has(bt.term) && st.matchedTerms.has(bt.term)) {
            newBiIdf += bt.idf;
          }
        }
      }
      const uniFrac = newIdf / totalHighIdf;
      const biFrac = totalBiIdf > 0 ? newBiIdf / totalBiIdf : 0;
      const gain = item.diem_phu_hop * (1 + 0.52 * uniFrac + 0.30 * biFrac);
      if (gain > bestGain) {
        bestGain = gain;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    pickAt(bestIdx);
  }

  if (selected.length < limit) {
    for (let i = 0; i < pool.length && selected.length < limit; i += 1) {
      if (!usedIdx.has(i)) {
        selected.push(pool[i]);
        usedIdx.add(i);
      }
    }
    for (const c of tail) {
      if (selected.length >= limit) break;
      selected.push(c);
    }
  }
  return selected;
}

/**
 * Rút trích mã cơ quan và loại văn bản được nhắc tường minh trong câu hỏi để phục vụ xếp hạng đa khía cạnh.
 */
function trichCoQuanVaLoaiTuCauHoi(normText, store) {
  const mentionedAgencies = new Set();
  const mentionedDocTypes = new Set();
  if (!normText) return { mentionedAgencies, mentionedDocTypes };

  const CQ_PATTERNS = [
    [/(?<![a-z0-9])(?:bo\s+khoa\s+hoc(?:\s+va\s+cong\s+nghe)?|bo\s+kh&cn|kh&cn|bkhcn)(?![a-z0-9])/i, ['BKHCN']],
    [/(?<![a-z0-9])(?:bo\s+cong\s+an|bca)(?![a-z0-9])/i, ['BCA']],
    [/(?<![a-z0-9])(?:bo\s+cong\s+thuong)(?![a-z0-9])/i, ['BCT']],
    [/(?<![a-z0-9])(?:bo\s+y\s+te)(?![a-z0-9])/i, ['BYT']],
    [/(?<![a-z0-9])(?:bo\s+tai\s+chinh)(?![a-z0-9])/i, ['BTC']],
    [/(?<![a-z0-9])(?:bo\s+xay\s+dung)(?![a-z0-9])/i, ['BXD']],
    [/(?<![a-z0-9])(?:bo\s+giao\s+thong\s+van\s+tai|bgtvt)(?![a-z0-9])/i, ['BGTVT', 'BXD']],
    [/(?<![a-z0-9])(?:bo\s+nong\s+nghiep(?:\s+va\s+(?:moi\s+truong|phat\s+trien\s+nong\s+thon))?|bnnmt|bnnptnt)(?![a-z0-9])/i, ['BNNMT', 'BNNPTNT']],
    [/(?<![a-z0-9])(?:bo\s+quoc\s+phong|ban\s+co\s+yeu(?:\s+chinh\s+phu)?)(?![a-z0-9])/i, ['BQP']],
    [/(?<![a-z0-9])(?:bo\s+noi\s+vu)(?![a-z0-9])/i, ['BNV']],
    [/(?<![a-z0-9])(?:bo\s+lao\s+dong|bldtbxh)(?![a-z0-9])/i, ['BLDTBXH']],
    [/(?<![a-z0-9])(?:bo\s+thong\s+tin\s+va\s+truyen\s+thong|btttt)(?![a-z0-9])/i, ['BTTTT']],
    [/(?<![a-z0-9])(?:ngan\s+hang\s+nha\s+nuoc|nhnn)(?![a-z0-9])/i, ['NHNN']],
    [/(?<![a-z0-9])(?:thu\s+tuong(?:\s+chinh\s+phu)?)(?![a-z0-9])/i, ['TTG']],
  ];
  for (const [re, codes] of CQ_PATTERNS) {
    if (re.test(normText)) {
      for (const c of codes) mentionedAgencies.add(c);
    }
  }
  if (store?.coQuanTen) {
    for (const [code, ten] of Object.entries(store.coQuanTen)) {
      if (['QH', 'CP', 'VPQH', 'VPCP', 'WCO', 'LHQ', 'BNG', 'CHQ', 'TCHQ'].includes(code)) continue;
      const nTen = chuanHoaVanBan(ten).replace(/\s*\([^)]*\)/g, '').trim();
      if (nTen && nTen.length >= 8 && normText.includes(nTen)) {
        mentionedAgencies.add(code);
      }
    }
  }

  if (/(?:^|\s)(?:cac|theo|nhung|la|o|cua|va|hay|hoac|voi)?\s*nghi\s+dinh(?:\s+[a-z0-9]+){0,3}\s+nao\b|\btheo\s+cac\s+nghi\s+dinh\b|\bnhung\s+nghi\s+dinh\b/i.test(normText)) {
    mentionedDocTypes.add('NGHI_DINH');
  }
  if (/(?:^|\s)(?:cac|theo|nhung|la|o|cua|va|hay|hoac|voi)?\s*thong\s+tu(?:\s+[a-z0-9]+){0,3}\s+nao\b|\btheo\s+cac\s+thong\s+tu\b|\bnhung\s+thong\s+tu\b/i.test(normText)) {
    mentionedDocTypes.add('THONG_TU');
  }
  if (/(?:^|\s)(?:cac|theo|nhung|la|o|cua|va|hay|hoac|voi)?\s*quyet\s+dinh(?:\s+[a-z0-9]+){0,3}\s+nao\b|\bquyet\s+dinh(?:\s+[a-z0-9]+){0,2}\s+nao\s+cua\s+thu\s+tuong\b/i.test(normText)) {
    mentionedDocTypes.add('QUYET_DINH');
  }
  if (/\b(?:qcvn|hop\s+quy|quy\s+chuan\s+ky\s+thuat|quy\s+chuan\s+quoc\s+gia)\b|quy\s+chuan(?:\s+[a-z0-9]+){0,2}\s+(?:nao|cua)\b/i.test(normText)) {
    mentionedDocTypes.add('TIEU_CHUAN');
  }

  return { mentionedAgencies, mentionedDocTypes };
}

function chuanHoaCumTuThucThe(s) {
  return chuanHoaVanBan(s)
    .replace(/[^\p{L}\p{N}./-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ENTITY_GENERIC_QUALIFIERS = new Set([
  'giay', 'chung', 'nhan', 'to', 'khai', 'ma', 'loai', 'hinh', 'hang', 'hoa',
  'san', 'pham', 'xuat', 'nhap', 'khau', 'cua', 'va', 'theo', 'quy', 'dinh',
  'quoc', 'gia', 'viet', 'nam', 'uu', 'dai', 'tu', 'chung', 'minh',
]);

/**
 * Loại bỏ các thực thể có cụm khóa khớp bị bao hàm hoàn toàn bởi thực thể cụ thể hơn
 * cùng nhóm trong câu hỏi (vd "c/o" nằm trong "c/o mẫu d", "kho ngoại quan" nằm trong "gửi kho ngoại quan",
 * hoặc "kiểm dịch" nằm trong "kiểm dịch thực vật" khi không có từ khóa phân biệt loài khác).
 */
function locThucTheBiBaoHam(thucTheList, cauHoi) {
  if (!Array.isArray(thucTheList) || thucTheList.length <= 1 || !cauHoi) return thucTheList;
  const qNorm = chuanHoaCumTuThucThe(cauHoi);
  if (!qNorm) return thucTheList;
  const qTokens = qNorm.split(' ').filter(Boolean);
  const qPad = ` ${qNorm} `;

  const timViTriKhoa = (phrase) => {
    const pTokens = phrase.split(' ').filter(Boolean);
    if (pTokens.length === 0 || pTokens.length > qTokens.length) return [];
    const spans = [];
    for (let i = 0; i <= qTokens.length - pTokens.length; i += 1) {
      let ok = true;
      for (let j = 0; j < pTokens.length; j += 1) {
        if (qTokens[i + j] !== pTokens[j]) {
          ok = false;
          break;
        }
      }
      if (ok) spans.push([i, i + pTokens.length]);
    }
    return spans;
  };

  const spanMap = new Map();
  for (const e of thucTheList) {
    const k = chuanHoaCumTuThucThe(e.khoa_khop || '');
    spanMap.set(e, {
      k,
      ten: chuanHoaCumTuThucThe(e.ten || ''),
      spans: k ? timViTriKhoa(k) : [],
    });
  }

  return thucTheList.filter((eB) => {
    const infoB = spanMap.get(eB);
    if (!infoB?.k || infoB.spans.length === 0) return true;
    for (const eA of thucTheList) {
      if (eA === eB || eA.id === eB.id || eA.nhom !== eB.nhom) continue;
      const infoA = spanMap.get(eA);
      if (!infoA?.k || infoA.spans.length === 0) continue;

      // Trường hợp 1: Mọi lần xuất hiện khóa của B nằm lọt bên trong lần xuất hiện khóa dài hơn của A.
      if (infoA.k !== infoB.k && infoA.k.includes(infoB.k)) {
        const allInside = infoB.spans.every(([sb, eb]) =>
          infoA.spans.some(([sa, ea]) => sa <= sb && eb <= ea && (sa < sb || eb < ea)),
        );
        if (allInside) return false;
      }

      // Trường hợp 2: Khóa B ngắn (<= 3 từ) mà mọi lần xuất hiện trong câu đều mở rộng thành cụm nằm trong tên chuẩn của A,
      // trong khi từ khóa phân biệt riêng của B (so với A) hoàn toàn vắng mặt trong câu hỏi.
      if (infoB.k.split(' ').length <= 3 && infoA.ten) {
        const tASet = new Set(infoA.ten.split(' ').filter(Boolean));
        const bDistinct = infoB.ten
          .split(' ')
          .filter((w) => w.length >= 2 && !tASet.has(w) && !ENTITY_GENERIC_QUALIFIERS.has(w));
        const hasBQualifierInQ = bDistinct.some((w) => qPad.includes(` ${w} `));
        if (bDistinct.length > 0 && !hasBQualifierInQ) {
          const allExtendedIntoA = infoB.spans.every(([sb, eb]) => {
            for (let left = Math.max(0, sb - 2); left <= sb; left += 1) {
              for (let right = eb; right <= Math.min(qTokens.length, eb + 3); right += 1) {
                if (left === sb && right === eb) continue;
                const ext = qTokens.slice(left, right).join(' ');
                if (` ${infoA.ten} `.includes(` ${ext} `)) return true;
              }
            }
            return false;
          });
          if (allExtendedIntoA) return false;
        }
      }
    }
    return true;
  });
}

function layChiMucFtaKho(store) {
  if (store._ftaMetaCache) return store._ftaMetaCache;
  const knownFtaCodes = new Set([
    'cptpp', 'evfta', 'atiga', 'rcep', 'ukvfta', 'acfta', 'akfta', 'vkfta',
    'vjepa', 'aanzfta', 'aifta', 'ajcep', 'eaeu', 'vneaeu', 'vifta', 'vcfta',
    'cepa', 'ahkfta', 'ahkta', 'asean', 'evipa',
  ]);
  for (const vb of store.registry?.van_ban || []) {
    for (const n of vb.nhanh || []) {
      const m = String(n).match(/^xuat-xu-fta\/hiep-dinh\/([a-z0-9-]+)$/);
      if (m) knownFtaCodes.add(m[1].replace(/-/g, ''));
    }
  }
  const docFtaMap = new Map();
  for (const vb of store.registry?.van_ban || []) {
    const k = khoa(vb.so_hieu);
    if (!k) continue;
    const ftas = new Set();
    for (const n of vb.nhanh || []) {
      const m = String(n).match(/^xuat-xu-fta\/hiep-dinh\/([a-z0-9-]+)$/);
      if (m) {
        const normCode = m[1].replace(/-/g, '');
        if (normCode === 'vcfeta') ftas.add('evfta');
        else ftas.add(normCode);
      }
    }
    const tenNorm = chuanHoaVanBan(vb.ten || '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const tenWords = new Set(tenNorm.split(' ').filter(Boolean));
    for (const code of knownFtaCodes) {
      if (code === 'asean' || code === 'evipa') continue;
      if (tenWords.has(code)) ftas.add(code);
    }
    if (tenNorm.includes('viet nam eu') || tenNorm.includes('lien minh chau au')) ftas.add('evfta');
    if (tenNorm.includes('vuong quoc anh') && tenNorm.includes('bac ai len')) ftas.add('ukvfta');
    if (tenNorm.includes('xuyen thai binh duong')) ftas.add('cptpp');
    if (tenNorm.includes('hang hoa asean') && !tenNorm.includes('trung quoc') && !tenNorm.includes('han quoc') && !tenNorm.includes('nhat ban') && !tenNorm.includes('an do')) ftas.add('atiga');
    if (tenNorm.includes('asean') && tenNorm.includes('trung quoc')) ftas.add('acfta');
    if (tenNorm.includes('asean') && tenNorm.includes('han quoc')) ftas.add('akfta');
    if (tenNorm.includes('viet nam') && tenNorm.includes('han quoc')) ftas.add('vkfta');
    if (tenNorm.includes('viet nam') && tenNorm.includes('nhat ban')) ftas.add('vjepa');
    if (tenNorm.includes('asean') && tenNorm.includes('nhat ban')) ftas.add('ajcep');
    if (tenNorm.includes('asean') && tenNorm.includes('an do')) ftas.add('aifta');
    if (tenNorm.includes('kinh te a au')) ftas.add('eaeu');
    if (tenNorm.includes('toan dien khu vuc') || tenNorm.includes('khu vuc toan dien') || tenNorm.includes('rcep')) ftas.add('rcep');
    if (tenNorm.includes('i xra en') || tenNorm.includes('israel')) ftas.add('vifta');
    if (tenNorm.includes('tieu vuong quoc a rap') || tenNorm.includes('uae')) ftas.add('cepa');
    docFtaMap.set(k, ftas);
  }
  store._ftaMetaCache = { knownFtaCodes, docFtaMap };
  return store._ftaMetaCache;
}

function trichFtaTuCauHoiVaKho(normText, store) {
  const { knownFtaCodes, docFtaMap } = layChiMucFtaKho(store);
  const mentionedFtas = new Set();
  if (!normText) return { mentionedFtas, docFtaMap };
  const clean = normText.replace(/[^\p{L}\p{N}./-]+/gu, ' ').trim();
  const words = new Set(clean.split(/[\s/]+/).filter(Boolean));
  for (const code of knownFtaCodes) {
    if (code === 'asean' || code === 'evipa') continue;
    if (words.has(code)) mentionedFtas.add(code);
  }
  if (/(?:\be-?form\s+d\b|\bform\s+d\b|\bmau\s+d\b|\batiga\b)/i.test(normText)) mentionedFtas.add('atiga');
  if (/(?:\beur\.?\s*1\b|\bevf?ta\b|\bviet\s+nam\s+eu\b)/i.test(normText)) mentionedFtas.add('evfta');
  if (/(?:\bform\s+e\b|\bmau\s+e\b|\bacfta\b)/i.test(normText)) mentionedFtas.add('acfta');
  if (/(?:\bform\s+ak\b|\bmau\s+ak\b|\bakfta\b)/i.test(normText)) mentionedFtas.add('akfta');
  if (/(?:\bform\s+vj\b|\bmau\s+vj\b|\bvjepa\b)/i.test(normText)) mentionedFtas.add('vjepa');
  if (/(?:\bform\s+vk\b|\bmau\s+vk\b|\bvkfta\b)/i.test(normText)) mentionedFtas.add('vkfta');
  if (/(?:\bi\s*xra\s*en\b|\bisrael\b|\bvifta\b)/i.test(normText)) mentionedFtas.add('vifta');
  if (/(?:\buae\b|\ba\s+rap\s+thong\s+nhat\b|\bcepa\b)/i.test(normText)) mentionedFtas.add('cepa');
  return { mentionedFtas, docFtaMap };
}

function layChaHuongDanTuTen(doc, store) {
  if (!doc || !store) return new Set();
  if (!store._tenParentCache) store._tenParentCache = new WeakMap();
  const cached = store._tenParentCache.get(doc);
  if (cached) return cached;
  const parents = new Set();
  if (doc.loai === 'THONG_TU' || doc.loai === 'QUYET_DINH') {
    const text = `${doc.ten || ''} ${doc.ghi_chu || ''}`;
    const re = new RegExp(RE_SO_HIEU_BO_SUNG.source, RE_SO_HIEU_BO_SUNG.flags);
    for (const m of text.matchAll(re)) {
      const pk = khoa(m[0]);
      if (!pk || pk === khoa(doc.so_hieu)) continue;
      const pDoc = chonBanGhi(store.byKhoa.get(pk), pk);
      if (pDoc && (pDoc.loai === 'NGHI_DINH' || pDoc.loai === 'LUAT')) {
        parents.add(pk);
      }
    }
  }
  store._tenParentCache.set(doc, parents);
  return parents;
}

/**
 * Phân loại câu hỏi dân sự / nội địa thuần túy theo đúng NFC có dấu (khi có dấu) hoặc cụm có ngữ cảnh (khi không dấu),
 * tránh đồng âm bỏ dấu ("sơ đồ" vs "sổ đỏ", "chứng cứ" vs "chung cư", "tạm giảm" vs "tạm giam", "vượt đến đó" vs "vượt đèn đỏ").
 */
export function phanLoaiChuDeDanSuNoiDia(qInfo) {
  if (!qInfo || !qInfo.norm) {
    return { laChuDeThuanDanSuNoiDia: false, laChuDeDanSuNoiDia: false };
  }
  const hasD = Boolean(qInfo.hasDiacritics);
  const src = hasD ? qInfo.nfcLower : qInfo.norm;
  const boundary = (pat) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pat})(?![\\p{L}\\p{N}])`, 'u');

  const laNguCanhBienPhongXnk = hasD
    ? boundary(
        'thuyền\\s+viên|tàu\\s+biển|thương\\s+nhân\\s+biên\\s+giới|cư\\s+dân\\s+biên\\s+giới'
        + '|phương\\s+tiện\\s+vận\\s+tải|hàng\\s+hóa|hành\\s+lý|hải\\s+quan|thủ\\s+tục\\s+hải\\s+quan'
        + '|kho\\s+ngoại\\s+quan|tờ\\s+khai|xuất\\s+nhập\\s+khẩu|nhập\\s+khẩu|xuất\\s+khẩu|miễn\\s+thuế|mã\\s+hs|xnk',
      ).test(src)
    : boundary(
        'thuyen\\s+vien|tau\\s+bien|thuong\\s+nhan\\s+bien\\s+gioi|cu\\s+dan\\s+bien\\s+gioi'
        + '|phuong\\s+tien\\s+van\\s+tai|hang\\s+hoa|hanh\\s+ly|hai\\s+quan|thu\\s+tuc\\s+hai\\s+quan'
        + '|kho\\s+ngoai\\s+quan|to\\s+khai|xuat\\s+nhap\\s+khau|nhap\\s+khau|xuat\\s+khau|mien\\s+thue|ma\\s+hs|xnk',
      ).test(src);

  const laChungCuOos = hasD
    ? boundary('chung\\s+cư').test(src) && (
        !laNguCanhBienPhongXnk
        || boundary('căn\\s+hộ|phí\\s+quản\\s+lý|mua\\s+bán|cho\\s+thuê|chuyển\\s+nhượng|sang\\s+tên|đặt\\s+cọc|sổ\\s+hồng|sổ\\s+đỏ|nội\\s+địa').test(src)
      )
    : boundary('chung\\s+cu').test(src) && (
        !laNguCanhBienPhongXnk
        || boundary('can\\s+ho|phi\\s+quan\\s+ly|mua\\s+ban|cho\\s+thue|chuyen\\s+nhuong|sang\\s+ten|dat\\s+coc|so\\s+hong|so\\s+do|noi\\s+dia').test(src)
      );

  const laVuotDenDoOos = hasD
    ? boundary('vượt\\s+đèn\\s+đỏ').test(src)
    : boundary('vuot\\s+den\\s+do').test(src) && (
        boundary('xe(?:\\s+may|\\s+tai)?|o\\s+to|giao\\s+thong|den\\s+tin\\s+hieu|quoc\\s+lo|nga\\s+tu|tru\\s+diem|bang\\s+lai|giay\\s+phep\\s+lai\\s+xe').test(src)
        || !laNguCanhBienPhongXnk
      );

  const laTinHieuKtcnThueXnk = hasD
    ? boundary('hợp\\s+quy|qcvn|tcvn|kiểm\\s+tra\\s+chất\\s+lượng|kiểm\\s+tra\\s+chuyên\\s+ngành|ktcl|ktcn|kiểm\\s+dịch|vật\\s+liệu\\s+xây\\s+dựng|vlxd|c\\/o|thông\\s+quan|thuế\\s+(?:nhập\\s+khẩu|xuất\\s+khẩu|bảo\\s+vệ\\s+môi\\s+trường|bvmt|tiêu\\s+thụ\\s+đặc\\s+biệt|ttđb|gtgt\\s+khâu\\s+nhập\\s+khẩu)|nhãn\\s+phụ|chống\\s+bán\\s+phá\\s+giá|trị\\s+giá\\s+hải\\s+quan|xuất\\s+xứ|tờ\\s+khai|mã\\s+hs').test(src)
    : boundary('hop\\s+quy|qcvn|tcvn|kiem\\s+tra\\s+chat\\s+luong|kiem\\s+tra\\s+chuyen\\s+nganh|ktcl|ktcn|kiem\\s+dich|vat\\s+lieu\\s+xay\\s+dung|vlxd|c\\/o|thong\\s+quan|thue\\s+(?:nhap\\s+khau|xuat\\s+khau|bao\\s+ve\\s+moi\\s+truong|bvmt|tieu\\s+thu\\s+dac\\s+biet|ttdb|gtgt\\s+khau\\s+nhap\\s+khau)|nhan\\s+phu|chong\\s+ban\\s+pha\\s+gia|tri\\s+gia\\s+hai\\s+quan|xuat\\s+xu|to\\s+khai|ma\\s+hs').test(src);

  const laXayDungNhaOOos = !laNguCanhBienPhongXnk && !laTinHieuKtcnThueXnk && (hasD
    ? boundary('(?:giấy\\s+phép\\s+)?xây\\s+dựng\\s+nhà\\s+ở(?:\\s+riêng\\s+lẻ)?|nhà\\s+ở\\s+riêng\\s+lẻ').test(src)
    : boundary('(?:giay\\s+phep\\s+)?xay\\s+dung\\s+nha\\s+o(?:\\s+rieng\\s+le)?|nha\\s+o\\s+rieng\\s+le').test(src));

  const laThuanDanSuCore = (hasD
    ? boundary(
        'ly\\s+hôn|chia\\s+tài\\s+sản|thừa\\s+kế|di\\s+chúc|sổ\\s+đỏ|quyền\\s+sử\\s+dụng\\s+đất'
        + '|sang\\s+tên\\s+(?:sổ\\s+đỏ|nhà\\s+đất|quyền\\s+sử\\s+dụng|căn\\s+hộ|xe(?:\\s+(?:máy|ô\\s+tô|cá\\s+nhân))?)'
        + '|bằng\\s+lái\\s+xe|giấy\\s+phép\\s+lái\\s+xe|nồng\\s+độ\\s+cồn'
        + '|giảm\\s+trừ\\s+gia\\s+cảnh|thu\\s+nhập\\s+cá\\s+nhân|tncn|nghỉ\\s+hưu|bảo\\s+hiểm\\s+xã\\s+hội|bhxh'
        + '|trợ\\s+cấp\\s+thôi\\s+việc|trợ\\s+cấp\\s+thất\\s+nghiệp|học\\s+phí|sinh\\s+viên\\s+đại\\s+học'
        + '|thuê\\s+căn\\s+hộ|tạm\\s+giam|tố\\s+tụng\\s+hình\\s+sự|công\\s+thức\\s+nấu|bóng\\s+đá|việt\\s+vị'
        + '|cho\\s+vay\\s+lãi\\s+nặng|giao\\s+dịch\\s+dân\\s+sự|bộ\\s+luật\\s+dân\\s+sự|khởi\\s+tố\\s+hình\\s+sự|đăng\\s+ký\\s+kết\\s+hôn|tình\\s+trạng\\s+hôn\\s+nhân',
      ).test(src)
    : boundary(
        'ly\\s+hon|chia\\s+tai\\s+san|quyen\\s+su\\s+dung\\s+dat|bang\\s+lai\\s+xe|giay\\s+phep\\s+lai\\s+xe|nong\\s+do\\s+con'
        + '|giam\\s+tru\\s+gia\\s+canh|thu\\s+nhap\\s+ca\\s+nhan|tncn|nghi\\s+huu|bao\\s+hiem\\s+xa\\s+hoi|bhxh'
        + '|tro\\s+cap\\s+thoi\\s+viec|tro\\s+cap\\s+that\\s+nghiep|sinh\\s+vien\\s+dai\\s+hoc|to\\s+tung\\s+hinh\\s+su|cong\\s+thuc\\s+nau|bong\\s+da'
        + '|so\\s+do\\s+(?:dat(?:\\s+o)?|nha\\s+(?:dat|o)|quyen\\s+su\\s+dung)'
        + '|thue\\s+can\\s+ho|thua\\s+ke\\s+(?:tai\\s+san|dat|theo\\s+phap\\s+luat|di\\s+san)|khai\\s+nhan\\s+thua\\s+ke'
        + '|(?:lap|nguoi\\s+mat|de\\s+lai)\\s+di\\s+chuc|di\\s+chuc\\s+(?:hop\\s+phap|thua\\s+ke)'
        + '|(?:lenh|thoi\\s+han|gia\\s+han)\\s+tam\\s+giam|dong\\s+hoc\\s+phi|mien\\s+giam\\s+hoc\\s+phi'
        + '|cho\\s+vay\\s+lai\\s+nang|giao\\s+dich\\s+dan\\s+su|bo\\s+luat\\s+dan\\s+su|khoi\\s+to\\s+hinh\\s+su|dang\\s+ky\\s+ket\\s+hon|tinh\\s+trang\\s+hon\\s+nhan',
      ).test(src))
    || laChungCuOos
    || laVuotDenDoOos;

  const laThiThucDuLichOos = !laNguCanhBienPhongXnk && (hasD
    ? boundary('thị\\s+thực\\s+du\\s+lịch|xin\\s+thị\\s+thực|cấp\\s+thị\\s+thực|visa\\s+du\\s+lịch|e-?visa').test(src)
    : boundary('thi\\s+thuc\\s+du\\s+lich|xin\\s+thi\\s+thuc|cap\\s+thi\\s+thuc|visa\\s+du\\s+lich|e-?visa').test(src));

  const laChuDeThuanDanSuNoiDia = laThuanDanSuCore || laThiThucDuLichOos;
  const laDanSuMoRong = (hasD
    ? boundary('thành\\s+lập\\s+công\\s+ty|hợp\\s+đồng\\s+lao\\s+động|người\\s+lao\\s+động|bộ\\s+luật\\s+lao\\s+động|tranh\\s+chấp\\s+lao\\s+động').test(src)
    : boundary('thanh\\s+lap\\s+cong\\s+ty|hop\\s+dong\\s+lao\\s+dong|nguoi\\s+lao\\s+dong|bo\\s+luat\\s+lao\\s+dong|tranh\\s+chap\\s+lao\\s+dong').test(src))
    || laXayDungNhaOOos;

  return {
    laChuDeThuanDanSuNoiDia,
    laChuDeDanSuNoiDia: laChuDeThuanDanSuNoiDia || laDanSuMoRong,
  };
}

/**
 * Nhận diện câu hỏi yêu cầu chính sách miễn/giảm/hoàn thuế XNK (giữ câu hỗn hợp XNK+GTGT, loại câu thuần GTGT/VAT).
 */
export function laYeuCauMienGiamHoanThueXnk(normText, requireExplicitMien = false) {
  const s = String(normText || '');
  const hasSurplusScrap = !requireExplicitMien
    && /\b(?:phe\s+lieu[\s,]+phe\s+pham|nguyen\s+lieu[\s,]+vat\s+tu\s+du\s+thua|vat\s+tu\s+du\s+thua)\b/.test(s);
  const hasPhrase = requireExplicitMien
    ? /\bmien\s+thue\b/.test(s)
    : (hasSurplusScrap || /\b(?:mien\s+thue|hoan\s+thue|khong\s+thu\s+thue|mien\s+giam\s+thue|giam\s+thue|danh\s+muc\s+mien\s+thue|dinh\s+muc\s+mien\s+thue|khong\s+chiu\s+thue\s+(?:xnk|nk|xk|nhap\s+khau|xuat\s+khau))\b/.test(s));
  if (!hasPhrase) return false;
  const hasExplicitXnkDuty = hasSurplusScrap
    || /\b(?:mien|hoan|giam|khong\s+thu|khong\s+chiu)\s+thue(?:\s+xuat\s+khau[\s,]*)?(?:\s+thue)?\s+(?:xnk|nk|xk|nhap\s+khau|xuat\s+khau)\b/.test(s);
  return hasExplicitXnkDuty || !/\b(?:gtgt|gia\s+tri\s+gia\s+tang|vat)\b/.test(s);
}

/**
 * Gom nhóm gia đình sửa đổi 1-1 cho tập ứng viên rerank (đối xứng 2 chiều, chỉ nối khi đôi bên cùng tồn tại và trỏ đúng 1-1).
 */
export function gomNhomSuaDoiMotMot(entries, store, ufUnion) {
  for (const e of entries) {
    const ek = khoa(e.so_hieu);
    const d = chonBanGhi(store.byKhoa.get(ek), ek);
    if (!d) continue;
    const dKey = khoa(d.so_hieu) || ek;
    if (dKey !== ek) ufUnion(ek, dKey);
    const suaDoiTargets = d.quan_he?.sua_doi || [];
    if (suaDoiTargets.length === 1) {
      const bkRaw = khoa(chuanCanh(suaDoiTargets[0])?.so_hieu);
      if (bkRaw) {
        const bDoc = chonBanGhi(store.byKhoa.get(bkRaw), bkRaw);
        if (bDoc) ufUnion(dKey, khoa(bDoc.so_hieu) || bkRaw);
      }
    }
    for (const sd of d.quan_he_nguoc?.bi_sua_doi_boi || []) {
      const skRaw = khoa(sd?.tu);
      if (!skRaw) continue;
      const sdDoc = chonBanGhi(store.byKhoa.get(skRaw), skRaw);
      const sdTargets = sdDoc?.quan_he?.sua_doi;
      if (!Array.isArray(sdTargets) || sdTargets.length !== 1) continue;
      const sdTargetRaw = khoa(chuanCanh(sdTargets[0])?.so_hieu);
      if (!sdTargetRaw) continue;
      const sdTargetDoc = chonBanGhi(store.byKhoa.get(sdTargetRaw), sdTargetRaw);
      const resolvedTargetK = sdTargetDoc ? (khoa(sdTargetDoc.so_hieu) || sdTargetRaw) : sdTargetRaw;
      if (resolvedTargetK === dKey || sdTargetRaw === ek) {
        ufUnion(dKey, khoa(sdDoc.so_hieu) || skRaw);
      }
    }
  }
}

function lamMoiVanBanLienQuan(refs, store, opts = {}) {
  const {
    pinnedSet = new Set(),
    relevanceMap = null,
    includeReplacements = true,
    taiNgay = null,
    allowFutureYearSet = null,
    aspectContext = null,
  } = opts;
  const out = [];
  const seen = new Map();

  const layTrangThaiVb = (d, fallback = null) => {
    if (!d) return fallback;
    if (taiNgay) return tinhTinhTrangTaiNgay(d, taiNgay, store).tinh_trang_tai_ngay;
    const todayStr = store?.phien_ban || homNay();
    if (d.tinh_trang === 'TAM_NGUNG_HIEU_LUC') return 'TAM_NGUNG_HIEU_LUC';
    if (d.tinh_trang === 'CHUA_CO_HIEU_LUC' || (d.hieu_luc_tu && todayStr < String(d.hieu_luc_tu))) {
      return 'CHUA_CO_HIEU_LUC';
    }
    return d.tinh_trang || fallback;
  };

  const thuThapThayThe = (rootDoc, maxDepth = 3) => {
    const outReps = [];
    const visited = new Set([khoa(rootDoc.so_hieu)]);
    const queue = [{ doc: rootDoc, depth: 0 }];
    while (queue.length > 0) {
      const { doc: cur, depth } = queue.shift();
      if (depth >= maxDepth) continue;
      const ng = cur.quan_he_nguoc || {};
      const fb = suyQuanHeNguocTuGhiChu(cur, store);
      const canhNguoc = {
        bi_thay_the_boi: (ng.bi_thay_the_boi || []).length ? ng.bi_thay_the_boi : fb.bi_thay_the_boi.map((tu) => ({ tu })),
        bi_bai_bo_boi: (ng.bi_bai_bo_boi || []).length ? ng.bi_bai_bo_boi : fb.bi_bai_bo_boi.map((tu) => ({ tu })),
      };
      for (const qh of ['bi_thay_the_boi', 'bi_bai_bo_boi']) {
        for (const e of canhNguoc[qh] || []) {
          const rk = khoa(e?.tu);
          if (!rk || visited.has(rk)) continue;
          visited.add(rk);
          const rDoc = chonBanGhi(store.byKhoa.get(rk), rk);
          if (!rDoc) continue;
          const rTt = layTrangThaiVb(rDoc);
          if (rTt === 'CON_HIEU_LUC' || rTt === 'HET_HIEU_LUC_MOT_PHAN') {
            outReps.push(rDoc);
          } else if (rTt === 'HET_HIEU_LUC') {
            queue.push({ doc: rDoc, depth: depth + 1 });
          }
        }
      }
    }
    return outReps;
  };

  const thuThapTienNhiemDangSong = (futureOrSuspendedDoc) => {
    const actives = [];
    if (!futureOrSuspendedDoc) return actives;
    const seenPred = new Set([khoa(futureOrSuspendedDoc.so_hieu)]);
    for (const qh of ['thay_the', 'bai_bo', 'sua_doi', 'tam_ngung']) {
      for (const raw of futureOrSuspendedDoc.quan_he?.[qh] || []) {
        const c = chuanCanh(raw);
        const pk = c ? khoa(c.so_hieu) : null;
        if (!pk || seenPred.has(pk)) continue;
        seenPred.add(pk);
        const pDoc = chonBanGhi(store.byKhoa.get(pk), pk);
        if (!pDoc) continue;
        const pTt = layTrangThaiVb(pDoc);
        if (pTt === 'CON_HIEU_LUC' || pTt === 'HET_HIEU_LUC_MOT_PHAN') {
          actives.push(pDoc);
        }
      }
    }
    return actives;
  };

  const pushDoc = (k, rawRef = {}, meta = {}) => {
    if (!k) return;
    if (seen.has(k)) {
      const existing = seen.get(k);
      if (meta.priorityOverride != null && meta.priorityOverride > existing._priority) {
        existing._priority = meta.priorityOverride;
      }
      if (meta.bonus && !existing._bonusApplied) {
        existing._rel += meta.bonus;
        existing._bonusApplied = true;
      }
      if (meta.thayTheCho && !existing.thay_the_cho) {
        existing.thay_the_cho = meta.thayTheCho;
      }
      return;
    }
    const doc = chonBanGhi(store.byKhoa.get(k), k);
    const ng = doc?.quan_he_nguoc || {};
    const fb = doc ? suyQuanHeNguocTuGhiChu(doc, store) : { bi_thay_the_boi: [], bi_bai_bo_boi: [] };
    const biThayTheBoi =
      doc
        ? [...new Set([...(ng.bi_thay_the_boi || []).map((e) => e.tu), ...fb.bi_thay_the_boi])]
        : (rawRef.bi_thay_the_boi || []);
    const biBaiBoBoi =
      doc
        ? [...new Set([...(ng.bi_bai_bo_boi || []).map((e) => e.tu), ...fb.bi_bai_bo_boi])]
        : (rawRef.bi_bai_bo_boi || []);
    const nguonBacA = doc ? locNguonBacA(doc, store.nguonUyTin) : rawRef.nguon_a ? [rawRef.nguon_a] : [];
    const ttInfo = taiNgay && doc ? tinhTinhTrangTaiNgay(doc, taiNgay, store) : null;
    const tinhTrangGoc = doc?.tinh_trang || rawRef.tinh_trang || null;
    const tinhTrang = ttInfo ? ttInfo.tinh_trang_tai_ngay : tinhTrangGoc;
    const daDoiChieu = doc ? doc.xac_minh?.hieu_luc_da_doi_chieu === true : Boolean(rawRef.hieu_luc_da_doi_chieu);
    const khopTrucTiep = pinnedSet.has(k) || Boolean(meta.khopTrucTiep);
    const chuaToanVan = doc ? kiemVanBanChuaCoToanVan(doc, store) : false;

    const mocBaiBo = taiNgay || store?.phien_ban || homNay();
    const replacements = (includeReplacements && (tinhTrang === 'HET_HIEU_LUC' || tinhTrang === 'HET_HIEU_LUC_MOT_PHAN') && doc)
      ? (tinhTrang === 'HET_HIEU_LUC'
          ? thuThapThayThe(doc)
          : (ng.bi_bai_bo_boi || [])
              .filter((e) => {
                // Chỉ xem là văn bản thay thế khi bãi bỏ toàn bộ (không ghi pham_vi hẹp theo điều/khoản/phụ lục).
                const pv = boDau(String(e?.pham_vi || '')).trim().toLowerCase();
                if (pv && !/\btoan\s+(?:bo|van)\b/.test(pv)) return false;
                if (e?.tu_ngay && /^\d{4}-\d{2}-\d{2}$/.test(String(e.tu_ngay)) && mocBaiBo < String(e.tu_ngay)) {
                  return false;
                }
                return true;
              })
              .map((e) => chonBanGhi(store.byKhoa.get(khoa(e?.tu)), khoa(e?.tu)))
              .filter((r) => r && layTrangThaiVb(r) === 'CON_HIEU_LUC'))
      : [];
    const hasReplacement = replacements.length > 0;

    const activePredecessors = (includeReplacements && (tinhTrang === 'TAM_NGUNG_HIEU_LUC' || tinhTrang === 'CHUA_CO_HIEU_LUC') && doc)
      ? thuThapTienNhiemDangSong(doc)
      : [];

    // Nếu VB hết hiệu lực (hoặc bị bãi bỏ một phần lớn bởi VB hiện hành) đã có VB thay thế/bãi bỏ → ưu tiên VB mới lên trên;
    // ngược lại nếu VB đang TAM_NGUNG_HIEU_LUC hoặc CHUA_CO_HIEU_LUC thì luôn đứng dưới VB đang CON_HIEU_LUC!
    let prio;
    if (meta.priorityOverride != null) {
      prio = meta.priorityOverride;
    } else if (tinhTrang === 'TAM_NGUNG_HIEU_LUC') {
      prio = 1;
    } else if (tinhTrang === 'CHUA_CO_HIEU_LUC') {
      if (khopTrucTiep && !taiNgay && activePredecessors.length === 0) {
        prio = 3;
      } else if (!taiNgay && allowFutureYearSet?.has(k)) {
        prio = 2;
      } else {
        prio = 1;
      }
    } else if (tinhTrang === 'HET_HIEU_LUC') {
      prio = khopTrucTiep && !hasReplacement ? 3 : (hasReplacement ? 1 : 0);
    } else if (tinhTrang === 'HET_HIEU_LUC_MOT_PHAN' && khopTrucTiep && hasReplacement) {
      prio = 2;
    } else if (khopTrucTiep) {
      prio = 3;
    } else if (tinhTrang === 'CON_HIEU_LUC' || tinhTrang === 'HET_HIEU_LUC_MOT_PHAN') {
      prio = 2;
    } else {
      prio = 1;
    }

    const entry = {
      so_hieu: doc?.so_hieu || rawRef.so_hieu,
      ten: doc?.ten || null,
      loai: doc?.loai || null,
      tinh_trang: tinhTrang,
      ...(ttInfo ? {
        tai_ngay: taiNgay,
        tinh_trang_hien_tai: tinhTrangGoc,
        tinh_trang_tai_ngay: ttInfo.tinh_trang_tai_ngay,
        do_chinh_xac_ngay: ttInfo.do_chinh_xac_ngay,
      } : {}),
      hieu_luc_tu: doc?.hieu_luc_tu ?? rawRef.hieu_luc_tu ?? null,
      het_hieu_luc_tu: doc?.het_hieu_luc_tu ?? rawRef.het_hieu_luc_tu ?? null,
      hieu_luc_da_doi_chieu: daDoiChieu,
      bi_thay_the_boi: biThayTheBoi,
      bi_bai_bo_boi: biBaiBoBoi,
      nguon_a: nguonBacA[0] || rawRef.nguon_a || null,
      nguon_bac_a: nguonBacA,
      ...(khopTrucTiep ? { khop_so_hieu_truc_tiep: true } : {}),
      ...(meta.thayTheCho ? { thay_the_cho: meta.thayTheCho } : {}),
      ...(chuaToanVan ? { chua_co_toan_van_trong_kho: true } : {}),
      _priority: prio,
      _rel: (relevanceMap?.get(k) || 0) + (meta.bonus || 0),
      _bonusApplied: Boolean(meta.bonus),
      _ngay: doc?.ngay_ban_hanh || '',
      canh_bao:
        tinhTrang === 'HET_HIEU_LUC'
          ? `Văn bản ${doc?.so_hieu || rawRef.so_hieu} đã HET_HIEU_LUC${taiNgay ? ` tại ngày ${taiNgay}` : ''}${
              biThayTheBoi.length
                ? ` (bị thay thế bởi ${biThayTheBoi.join(', ')})`
                : biBaiBoBoi.length
                  ? ` (bị bãi bỏ bởi ${biBaiBoBoi.join(', ')})`
                  : ''
            }.`
          : !daDoiChieu
            ? `Văn bản ${doc?.so_hieu || rawRef.so_hieu} chưa đối chiếu hiệu lực nguồn bậc A.`
            : null,
    };
    seen.set(k, entry);
    out.push(entry);

    for (const repDoc of replacements) {
      const repK = khoa(repDoc.so_hieu);
      if (!repK) continue;
      const repTt = layTrangThaiVb(repDoc);
      const isRepActive = repTt === 'CON_HIEU_LUC' || repTt === 'HET_HIEU_LUC_MOT_PHAN';
      const repPrio = khopTrucTiep ? (isRepActive ? 4 : 1) : (isRepActive ? 2 : 1);
      pushDoc(repK, { so_hieu: repDoc.so_hieu }, {
        thayTheCho: doc?.so_hieu || rawRef.so_hieu,
        bonus: khopTrucTiep ? 400 : 8,
        priorityOverride: repPrio,
      });
    }

    for (const predDoc of activePredecessors) {
      const predK = khoa(predDoc.so_hieu);
      if (!predK) continue;
      pushDoc(predK, { so_hieu: predDoc.so_hieu }, {
        bonus: khopTrucTiep ? 350 : 8,
        priorityOverride: khopTrucTiep ? 4 : 2,
      });
    }
  };

  for (const r of refs || []) {
    if (!r?.so_hieu) continue;
    pushDoc(khoa(r.so_hieu), r, r._meta || {});
  }

  out.sort(
    (a, b) =>
      b._priority - a._priority ||
      b._rel - a._rel ||
      b._ngay.localeCompare(a._ngay) ||
      String(a.so_hieu || '').localeCompare(String(b.so_hieu || '')),
  );

  // Đa dạng hóa đa khía cạnh & đồng xếp hạng văn bản sửa đổi trực tiếp cho tầng hiệu lực hiện hành (sau #1 khi không ghim số hiệu).
  if (aspectContext && pinnedSet.size === 0 && out.length >= 2) {
    const {
      qSpec,
      qInfo,
      docTermMap,
      docBm25Best,
      docClauseAggMeta = null,
      maxBm25Query,
      mentionedAgencies = new Set(),
      mentionedDocTypes = new Set(),
      mentionedFtas = new Set(),
      docFtaMap = null,
    } = aspectContext;
    const qNorm = qInfo?.norm || '';
    const hasPenaltyIntent = /\b(?:phat|xu\s+phat|vi\s+pham|che\s+tai|hinh\s+su|toi|truy\s+cuu|buon\s+lau|tich\s+thu|khac\s+phuc\s+hau\s+qua|xam\s+pham|gian\s+lan|gia\s+mao|tuoc\s+quyen|dinh\s+chi|hoan\s+thu|cuong\s+che|truy\s+thu)\b/.test(qNorm);
    const hasTaxExemptionIntent = laYeuCauMienGiamHoanThueXnk(qNorm, false);
    const hasFtaOrOriginIntent = mentionedFtas.size >= 1 || /\b(?:xuat\s+xu|c\/o|uu\s+dai\s+thue\s+quan|hiep\s+dinh|tu\s+chung\s+nhan|quy\s+tac\s+mat\s+hang|psr|rvc|ctc|cth|ctsh|de\s+minimis|cong\s+gop|rex|eur1)\b/.test(qNorm);
    const hasKiemDichIntent = /\bkiem\s+dich\b/.test(qNorm);
    const hasReorgIntent = /\b(?:bo\s+may|chuc\s+nang\s+nhiem\s+vu|co\s+cau\s+to\s+chuc|sap\s+nhap|hop\s+nhat\s+bo|to\s+chuc\s+lai|cuc\s+hai\s+quan|tong\s+cuc)\b/.test(qNorm);
    const hasTreatyIntent = /\b(?:dieu\s+uoc\s+quoc\s+te|thoa\s+thuan\s+quoc\s+te|cong\s+uoc)\b/.test(qNorm);
    const hasBorderTradeIntent = /\b(?:bien\s+gioi|cho\s+bien\s+gioi|cu\s+dan\s+bien\s+gioi|cua\s+khau\s+phu)\b/.test(qNorm);
    const hasLoaiHinhIntent = /\b(?:ma\s+loai\s+hinh|khai\s+ma|loai\s+hinh\s+to\s+khai|bang\s+ma|[aehgc]\d{2})\b/.test(qNorm);
    const highUnis = (qSpec?.unigramTerms || []).filter((t) => t.inCorpus && t.idf >= 1.35);
    const inCorpBis = (qSpec?.bigramTerms || []).filter((t) => t.inCorpus);
    const totUniIdf = highUnis.reduce((s, t) => s + t.idf, 0);
    const totBiIdf = inCorpBis.reduce((s, t) => s + t.idf, 0);

    if (totUniIdf > 0) {
      const aboveTier2 = [];
      const tier2 = [];
      const belowTier2 = [];
      for (const e of out) {
        if (e._priority > 2) aboveTier2.push(e);
        else if (e._priority === 2) tier2.push(e);
        else belowTier2.push(e);
      }

      if (tier2.length >= 2) {
        const coveredTerms = new Set();
        const subBranchCounts = new Map();
        const mainBranchCounts = new Map();
        const agencyCounts = new Map();
        const coveredAgencies = new Set();
        const coveredActiveAgencies = new Set();
        const coveredDocTypes = new Set();
        const coveredSubDocTypes = new Set();
        const coveredFtas = new Set();
        let coveredTaxExemptionDecree = false;
        const selectedKeys = new Set();
        const selectedBaseAmendTargets = new Set();
        const selectedAmendToBaseTargets = new Set();
        const selectedOmnibusKeys = new Set();
        const selectedSuccessionTargets = new Set();
        const selectedVbhnSources = new Set();
        const familyCounts = new Map();
        const amendBoostedFamilies = new Set();

        const SECTORAL_MINISTRIES = new Set([
          'BCT', 'BYT', 'BKHCN', 'BCA', 'BXD', 'BGTVT', 'BNNMT', 'BNNPTNT', 'BQP', 'BNV', 'BLDTBXH', 'BTTTT',
        ]);
        const mentionedSectorals = [...mentionedAgencies].filter((a) => SECTORAL_MINISTRIES.has(a));

        const poolLimit = Math.min(95, tier2.length);
        // Bảo đảm #0 của tier2 luôn là văn bản ĐANG HIỆU LỰC nếu có (chống expiredTop1 từ allowFutureYearSet).
        if (aboveTier2.length === 0 && tier2[0]?.tinh_trang === 'CHUA_CO_HIEU_LUC') {
          const activeTopIdx = tier2.findIndex(
            (x) => x.tinh_trang === 'CON_HIEU_LUC' || x.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN',
          );
          if (activeTopIdx > 0) {
            const [activeTop] = tier2.splice(activeTopIdx, 1);
            tier2.unshift(activeTop);
          }
        }
        const candPool = tier2.slice(0, poolLimit);
        const candTail = tier2.slice(poolLimit);
        const candActiveKeySet = new Set(
          candPool
            .filter((x) => x.tinh_trang === 'CON_HIEU_LUC')
            .map((x) => khoa(x.so_hieu)),
        );

        // Gom chuỗi sửa đổi 1-1 (chỉ ghép văn bản sửa đổi đơn mục tiêu; không gộp qua luật/thông tư sửa đổi tổng hợp nhiều ngành).
        const ufParent = new Map();
        const ufFind = (k) => {
          if (!ufParent.has(k)) ufParent.set(k, k);
          let cur = k;
          while (ufParent.get(cur) !== cur) cur = ufParent.get(cur);
          let walk = k;
          while (walk !== cur) {
            const nxt = ufParent.get(walk);
            ufParent.set(walk, cur);
            walk = nxt;
          }
          return cur;
        };
        const ufUnion = (a, b) => {
          if (!a || !b) return;
          const ra = ufFind(a);
          const rb = ufFind(b);
          if (ra !== rb) ufParent.set(rb, ra);
        };
        gomNhomSuaDoiMotMot([...aboveTier2, ...candPool], store, ufUnion);

        const recordPicked = (entry) => {
          const ek = khoa(entry.so_hieu);
          selectedKeys.add(ek);
          const fam = ufFind(ek);
          familyCounts.set(fam, (familyCounts.get(fam) || 0) + 1);
          const d = chonBanGhi(store.byKhoa.get(ek), ek);
          if (d?.loai) coveredDocTypes.add(d.loai);
          if (d?.loai === 'NGHI_DINH' && (d.nhanh || []).some((n) => String(n).trim() === 'thue/mien-giam-hoan')) {
            coveredTaxExemptionDecree = true;
          }
          if (d?.co_quan) {
            coveredAgencies.add(d.co_quan);
            agencyCounts.set(d.co_quan, (agencyCounts.get(d.co_quan) || 0) + 1);
            if (entry.tinh_trang === 'CON_HIEU_LUC') coveredActiveAgencies.add(d.co_quan);
          }
          const seenMainForDoc = new Set();
          for (const n of d?.nhanh || []) {
            const sb = String(n).trim();
            if (!sb) continue;
            subBranchCounts.set(sb, (subBranchCounts.get(sb) || 0) + 1);
            if (d?.loai) coveredSubDocTypes.add(`${sb}::${d.loai}`);
            const mb = sb.split('/')[0];
            if (mb && !seenMainForDoc.has(mb)) {
              seenMainForDoc.add(mb);
              mainBranchCounts.set(mb, (mainBranchCounts.get(mb) || 0) + 1);
            }
          }
          const dFtas = docFtaMap?.get(ek);
          if (dFtas) {
            for (const f of dFtas) coveredFtas.add(f);
          }
          const tSet = docTermMap?.get(ek);
          if (tSet) {
            for (const t of tSet) coveredTerms.add(t);
          }
          if (d?.quan_he_nguoc?.bi_sua_doi_boi?.length) {
            for (const sd of d.quan_he_nguoc.bi_sua_doi_boi) {
              const sk = khoa(sd?.tu);
              if (sk) selectedBaseAmendTargets.add(`${ek}::${sk}`);
            }
          }
          if (d?.quan_he?.sua_doi?.length) {
            if (d.quan_he.sua_doi.length >= 3) selectedOmnibusKeys.add(ek);
            for (const edge of d.quan_he.sua_doi) {
              const bk = khoa(chuanCanh(edge)?.so_hieu);
              if (bk) selectedAmendToBaseTargets.add(`${ek}::${bk}`);
            }
          }
          if (entry.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN' && d?.quan_he_nguoc) {
            for (const qk of ['bi_bai_bo_boi', 'bi_thay_the_boi']) {
              for (const rep of d.quan_he_nguoc[qk] || []) {
                const rk = khoa(rep?.tu);
                if (rk) selectedSuccessionTargets.add(`${ek}::${rk}`);
              }
            }
          }
          if (d?.loai === 'VAN_BAN_HOP_NHAT') {
            for (const h of d.quan_he?.hop_nhat || []) {
              const hk = khoa(chuanCanh(h)?.so_hieu);
              if (hk) selectedVbhnSources.add(hk);
            }
          }
        };

        for (const e of aboveTier2) recordPicked(e);

        const maxTierRel = Math.max(1, tier2[0]._rel);
        const rerankedTier2 = [];
        const usedIdx = new Set();

        // Giữ #1 theo _rel cao nhất (trừ khi #1 ở prio>2 đã giữ ở aboveTier2) để bảo toàn 100% top-1 đơn ý.
        rerankedTier2.push(candPool[0]);
        usedIdx.add(0);
        recordPicked(candPool[0]);

        const slotCount = Math.min(10, candPool.length);
        while (rerankedTier2.length < slotCount) {
          let bestI = -1;
          let bestScore = -Infinity;
          for (let i = 0; i < candPool.length; i += 1) {
            if (usedIdx.has(i)) continue;
            const entry = candPool[i];
            const ek = khoa(entry.so_hieu);
            const d = chonBanGhi(store.byKhoa.get(ek), ek);
            const fam = ufFind(ek);
            const tSet = docTermMap?.get(ek);
            let newUniIdf = 0;
            let newBiIdf = 0;
            let newUniCount = 0;
            let newBiCount = 0;
            if (tSet) {
              for (const qt of highUnis) {
                if (!coveredTerms.has(qt.term) && tSet.has(qt.term)) {
                  newUniIdf += qt.idf;
                  newUniCount += 1;
                }
              }
              if (totBiIdf > 0) {
                for (const bt of inCorpBis) {
                  if (!coveredTerms.has(bt.term) && tSet.has(bt.term)) {
                    newBiIdf += bt.idf;
                    newBiCount += 1;
                  }
                }
              }
            }
            const newUniFrac = newUniIdf / totUniIdf;
            const newBiFrac = totBiIdf > 0 ? newBiIdf / totBiIdf : 0;

            const relNorm = Math.max(0, entry._rel) / maxTierRel;
            const bmSt = docBm25Best?.get(ek);
            const aggSt = docClauseAggMeta?.get(ek);
            const bmNorm = bmSt && maxBm25Query > 0 ? Math.min(1, bmSt.score / maxBm25Query) : 0;
            const effBmScore = Math.max(bmSt?.score || 0, aggSt?.aggScore || 0);
            const effBmNorm = maxBm25Query > 0 ? Math.min(1, effBmScore / maxBm25Query) : 0;

            let cohGate = Math.min(1, Math.max(relNorm * 2.4, effBmNorm * 1.65));
            if (relNorm < 0.12 && effBmNorm < 0.35) cohGate *= 0.25;

            const subBranches = [...new Set((d?.nhanh || []).map((n) => String(n).trim()).filter(Boolean))];
            const domainSubBranches = subBranches.filter((sb) => {
              if (sb === 'bo-may' || sb.startsWith('bo-may/')) return hasReorgIntent;
              if (sb === 'dieu-uoc-quoc-te' || sb.startsWith('dieu-uoc-quoc-te/')) return hasTreatyIntent;
              if (sb === 'quan-ly-ngoai-thuong/bien-gioi') return hasBorderTradeIntent;
              if (sb === 'hai-quan/so-tay-nghiep-vu') return mentionedDocTypes.has('QUYET_DINH');
              if (sb === 'xuat-xu-fta' || sb.startsWith('xuat-xu-fta/')) return hasFtaOrOriginIntent;
              return true;
            });
            const mainBranches = [...new Set(subBranches.map((b) => b.split('/')[0]).filter(Boolean))];
            const domainMainBranches = [...new Set(domainSubBranches.map((b) => b.split('/')[0]).filter(Boolean))];
            const isPureBoMayDoc = subBranches.length > 0 && subBranches.every((sb) => sb === 'bo-may' || sb.startsWith('bo-may/'));
            const isPureLoaiHinhDecision = d?.loai === 'QUYET_DINH'
              && subBranches.length > 0
              && subBranches.every((sb) => sb === 'hai-quan/loai-hinh' || sb === 'hai-quan/so-tay-nghiep-vu');
            const maxOverlap = subBranches.reduce((m, b) => Math.max(m, subBranchCounts.get(b) || 0), 0);
            const minMainCount = domainMainBranches.length
              ? domainMainBranches.reduce((m, mb) => Math.min(m, mainBranchCounts.get(mb) || 0), Infinity)
              : (mainBranches.length ? mainBranches.reduce((m, mb) => Math.min(m, mainBranchCounts.get(mb) || 0), Infinity) : 0);
            const hasNewSubBranch = domainSubBranches.some(
              (b) => !subBranchCounts.has(b) && (b.includes('/') || !mainBranchCounts.has(b)),
            );
            const hasNewMainBranch = domainMainBranches.some((mb) => !mainBranchCounts.has(mb));
            const sameAgencyCovered = Boolean(d?.co_quan && coveredAgencies.has(d.co_quan));

            const famCount = familyCounts.get(fam) || 0;
            const isVbhnDup = !entry.khop_so_hieu_truc_tiep && (
              (d?.loai === 'VAN_BAN_HOP_NHAT' && (d.quan_he?.hop_nhat || []).some((h) => {
                const hk = khoa(chuanCanh(h)?.so_hieu);
                return hk && selectedKeys.has(hk);
              }))
              || selectedVbhnSources.has(ek)
            );

            let isSuccessionTarget = false;
            let isAmendTarget = false;
            if (!isVbhnDup) {
              for (const selK of selectedKeys) {
                if (selectedSuccessionTargets.has(`${selK}::${ek}`) && entry.tinh_trang === 'CON_HIEU_LUC') {
                  isSuccessionTarget = true;
                  break;
                }
                const fwdHit = selectedBaseAmendTargets.has(`${selK}::${ek}`);
                const revHit = selectedAmendToBaseTargets.has(`${selK}::${ek}`)
                  && (!selectedOmnibusKeys.has(selK) || bmNorm >= 0.45 || relNorm >= 0.30);
                if (fwdHit || revHit) {
                  isAmendTarget = true;
                }
              }
            }
            const isDirectAmendOrSuccession = isSuccessionTarget || (isAmendTarget && famCount < 2);
            const isLawAmend = Boolean(
              d?.loai === 'LUAT'
              && isAmendTarget
              && famCount < 2
              && bmSt
              && bmNorm >= 0.28
              && bmSt.idfCov >= 0.28,
            );

            let isGuidanceParentOfSelected = false;
            if ((d?.loai === 'NGHI_DINH' || d?.loai === 'LUAT') && !isVbhnDup) {
              for (const selK of selectedKeys) {
                const sd = chonBanGhi(store.byKhoa.get(selK), selK);
                if (!sd) continue;
                const citesDirect = (sd.quan_he?.huong_dan || []).some((h) => khoa(chuanCanh(h)?.so_hieu) === ek);
                if (citesDirect || layChaHuongDanTuTen(sd, store).has(ek)) {
                  isGuidanceParentOfSelected = true;
                  break;
                }
              }
            }
            const isUncoveredSubDecreeParent = Boolean(
              d?.loai === 'NGHI_DINH'
              && isGuidanceParentOfSelected
              && (!coveredDocTypes.has('NGHI_DINH') || domainSubBranches.some((sb) => !coveredSubDocTypes.has(`${sb}::NGHI_DINH`))),
            );

            const isPurePenaltyDoc = mainBranches.length > 0 && mainBranches.every((mb) => mb === 'xu-phat');
            const isPenalMismatch = isPurePenaltyDoc && !hasPenaltyIntent;

            const docFtas = docFtaMap?.get(ek);
            const hasMatchingFta = Boolean(
              mentionedFtas.size >= 1
              && docFtas
              && docFtas.size >= 1
              && [...docFtas].some((f) => mentionedFtas.has(f)),
            );
            const hasUncoveredMatchingFta = Boolean(
              hasMatchingFta && [...docFtas].some((f) => mentionedFtas.has(f) && !coveredFtas.has(f)),
            );
            const isOffTreatyRatify = !hasFtaOrOriginIntent
              && subBranches.length > 0
              && subBranches.every((sb) => sb.startsWith('xuat-xu-fta/hiep-dinh/'));
            const isOffFta = Boolean(
              mentionedFtas.size >= 1
              && docFtas
              && docFtas.size >= 1
              && !hasMatchingFta,
            );
            const isSuppressedDomain = isPenalMismatch
              || isOffFta
              || isOffTreatyRatify
              || (isPureBoMayDoc && !hasReorgIntent && !entry.khop_so_hieu_truc_tiep)
              || (isPureLoaiHinhDecision && !hasLoaiHinhIntent && !mentionedDocTypes.has('QUYET_DINH') && !entry.khop_so_hieu_truc_tiep);

            const isExemptFutureYear = Boolean(!taiNgay && d?.tinh_trang === 'CHUA_CO_HIEU_LUC' && allowFutureYearSet?.has(ek));
            const isHighBm25Peak = Boolean(
              bmSt
              && ((bmNorm >= 0.72 && bmSt.idfCov >= 0.56 && bmSt.bigramIdfCov >= 0.30)
                || (bmNorm >= 0.86 && bmSt.bigramIdfCov >= 0.25))
              && d?.loai !== 'CONG_VAN'
              && !isSuppressedDomain
              && !isVbhnDup,
            );
            const isNormativeAct = d?.loai === 'LUAT' || d?.loai === 'NGHI_DINH' || d?.loai === 'THONG_TU' || d?.loai === 'TIEU_CHUAN';
            const isSpecializedClauseDomain = domainSubBranches.some((sb) =>
              (sb.startsWith('kiem-tra-chuyen-nganh/') && (sb !== 'kiem-tra-chuyen-nganh/kiem-dich' || hasKiemDichIntent))
              || sb === 'thue/mien-giam-hoan'
              || sb === 'quan-ly-ngoai-thuong/luat-khung',
            );
            const hasClauseScore = Boolean(
              (bmSt && bmSt.score >= 52 && (bmSt.matchedUnigrams?.size || 0) >= 2 && newUniCount >= 2 && newBiCount >= 1
                && (newBiFrac >= 0.08 || (newBiCount >= 2 && newBiFrac >= 0.045 && bmSt.score >= 65 && (bmSt.matchedUnigrams?.size || 0) >= 4)))
              || (aggSt && aggSt.aggScore >= 68 && aggSt.uniCount >= 4 && aggSt.hasBigram && newUniCount >= 2 && (newBiCount >= 1 || newUniFrac >= 0.12)),
            );
            const hasStrongUncoveredClause = Boolean(
              hasNewSubBranch
              && isNormativeAct
              && isSpecializedClauseDomain
              && !isPenalMismatch
              && !isOffFta
              && !isOffTreatyRatify
              && !isVbhnDup
              && (entry.tinh_trang === 'CON_HIEU_LUC' || entry.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
              && hasClauseScore,
            );
            const isClauseBranchSat = domainMainBranches.some((mb) => mb === 'kiem-tra-chuyen-nganh' || mb === 'thue');
            const isTaxExemptionAlign = Boolean(
              hasTaxExemptionIntent
              && subBranches.includes('thue/mien-giam-hoan')
              && d?.loai === 'NGHI_DINH'
              && (!coveredTaxExemptionDecree || (isDirectAmendOrSuccession && famCount < 2))
              && !isVbhnDup
              && (entry.tinh_trang === 'CON_HIEU_LUC' || entry.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
              && ((bmSt && bmSt.score >= ((!coveredTaxExemptionDecree && hasNewMainBranch) ? 28 : 42) && (bmSt.matchedUnigrams?.size || 0) >= 2)
                || (aggSt && aggSt.aggScore >= 52 && aggSt.uniCount >= 3)),
            );
            const isUncoveredExemptionLaw = Boolean(
              hasTaxExemptionIntent
              && subBranches.includes('thue/mien-giam-hoan')
              && d?.loai === 'LUAT'
              && !coveredDocTypes.has('LUAT')
              && !isPenalMismatch
              && !isOffTreatyRatify
              && !isVbhnDup
              && (entry.tinh_trang === 'CON_HIEU_LUC' || entry.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
              && bmSt
              && bmNorm >= 0.28
              && bmSt.idfCov >= 0.20,
            );
            const isFtaCrossAgency = Boolean(
              mainBranches.includes('xuat-xu-fta')
              && !isOffFta
              && docFtas
              && docFtas.size === 0
              && d?.co_quan === 'BTC'
              && d?.loai === 'THONG_TU'
              && !coveredAgencies.has('BTC')
              && (entry.tinh_trang === 'CON_HIEU_LUC' || entry.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
              && ((bmSt && bmNorm >= 0.14 && bmSt.idfCov >= 0.16) || relNorm >= 0.14),
            );
            const isClauseAmendKeep = Boolean(
              isDirectAmendOrSuccession && isClauseBranchSat && bmSt && bmNorm >= 0.24 && bmSt.idfCov >= 0.20,
            );

            const isSubstantiveGuidanceDispatch = Boolean(
              d?.loai === 'CONG_VAN'
              && !laTbTchq(d)
              && (d.quan_he?.huong_dan?.length || 0) >= 1
              && !coveredAgencies.has(d.co_quan)
              && bmSt
              && bmNorm >= 0.36
              && bmSt.idfCov >= 0.22,
            );
            const isKiemDichPartner = Boolean(
              d?.loai === 'THONG_TU'
              && subBranches.includes('kiem-tra-chuyen-nganh/kiem-dich')
              && (subBranchCounts.get('kiem-tra-chuyen-nganh/kiem-dich') || 0) === 1
              && bmSt
              && bmNorm >= 0.38
              && bmSt.idfCov >= 0.22,
            );
            // Giảm trọng số tài liệu lặp lại cùng phân nhánh / bão hòa nhánh chính / khác FTA / bộ máy / công văn dư.
            let baseFactor = 1.0;
            const isGuidanceAnchor = Boolean(
              isGuidanceParentOfSelected
              && (minMainCount <= 1
                || (minMainCount <= 2 && ((bmSt && bmNorm >= 0.28 && bmSt.idfCov >= 0.20) || relNorm >= 0.30))
                || (((d?.loai === 'LUAT' && !coveredDocTypes.has('LUAT')) || isUncoveredSubDecreeParent)
                  && minMainCount <= 3
                  && ((bmSt && bmNorm >= 0.22 && bmSt.idfCov >= 0.18) || relNorm >= 0.24))),
            );
            const isUncoveredLawPeak = Boolean(
              d?.loai === 'LUAT'
              && !coveredDocTypes.has('LUAT')
              && isHighBm25Peak,
            );
            const exemptSubPenalty = (
              (isDirectAmendOrSuccession && (minMainCount <= 1 || isClauseAmendKeep))
              || isGuidanceAnchor
              || isUncoveredLawPeak
              || isUncoveredExemptionLaw
              || isLawAmend
              || isTaxExemptionAlign
              || isFtaCrossAgency
              || isKiemDichPartner
            ) || hasUncoveredMatchingFta || hasStrongUncoveredClause || isExemptFutureYear;
            if (!exemptSubPenalty) {
              if (!hasNewSubBranch && subBranches.length > 0 && newUniFrac < 0.04 && newBiFrac < 0.04) {
                baseFactor = maxOverlap >= 2
                  ? (sameAgencyCovered ? 0.28 : 0.42)
                  : (sameAgencyCovered ? 0.44 : 0.62);
              } else if (maxOverlap >= 2 && sameAgencyCovered && newUniFrac < 0.08) {
                baseFactor = 0.56;
              }
            }
            if (
              !hasNewMainBranch
              && !isExemptFutureYear
              && !hasStrongUncoveredClause
              && !hasUncoveredMatchingFta
              && !isHighBm25Peak
              && !isLawAmend
              && !isTaxExemptionAlign
              && !isUncoveredExemptionLaw
              && !isFtaCrossAgency
            ) {
              if (minMainCount >= 3) {
                if ((isClauseAmendKeep && famCount < 2) || isKiemDichPartner || (isUncoveredSubDecreeParent && bmSt && bmNorm >= 0.26 && bmSt.idfCov >= 0.20) || (isClauseBranchSat && hasNewSubBranch && d?.loai === 'NGHI_DINH' && bmSt && bmSt.score >= 65 && bmSt.idfCov >= 0.28 && newUniFrac >= 0.04 && !isSuppressedDomain)) {
                  baseFactor *= 0.80;
                } else {
                  baseFactor *= hasNewSubBranch ? 0.42 : 0.25;
                }
              } else if (minMainCount === 2) {
                if (isClauseAmendKeep || isKiemDichPartner || (isUncoveredSubDecreeParent && bmSt && bmNorm >= 0.32 && bmSt.idfCov >= 0.22) || (isClauseBranchSat && (isDirectAmendOrSuccession || hasNewSubBranch))) {
                  baseFactor *= 0.88;
                } else {
                  baseFactor *= hasNewSubBranch ? 0.54 : 0.38;
                }
              }
            }

            if (isPureBoMayDoc && !hasReorgIntent && !entry.khop_so_hieu_truc_tiep) {
              baseFactor *= 0.28;
            }
            if (isPureLoaiHinhDecision && !hasLoaiHinhIntent && !mentionedDocTypes.has('QUYET_DINH') && !entry.khop_so_hieu_truc_tiep) {
              baseFactor *= 0.48;
            }
            if (d?.loai === 'CONG_VAN' && !entry.khop_so_hieu_truc_tiep && !mentionedDocTypes.has('CONG_VAN')) {
              baseFactor *= isSubstantiveGuidanceDispatch ? 0.85 : (minMainCount >= 1 ? 0.32 : 0.50);
            }
            if (
              (d?.loai === 'THONG_TU' || d?.loai === 'QUYET_DINH' || d?.loai === 'CONG_VAN')
              && d?.co_quan
              && (agencyCounts.get(d.co_quan) || 0) >= 2
              && !hasNewMainBranch
              && !hasUncoveredMatchingFta
              && !isHighBm25Peak
              && !isDirectAmendOrSuccession
              && !isFtaCrossAgency
              && !hasStrongUncoveredClause
              && !entry.khop_so_hieu_truc_tiep
            ) {
              baseFactor *= 0.48;
            }
            if (
              d?.loai === 'THONG_TU'
              && d?.co_quan
              && (agencyCounts.get(d.co_quan) || 0) >= 3
              && !hasNewMainBranch
              && !hasUncoveredMatchingFta
              && !entry.khop_so_hieu_truc_tiep
            ) {
              baseFactor *= 0.35;
            }
            const isThirdPureTariffDoc = subBranches.length === 1
              && subBranches[0] === 'thue/bieu-thue'
              && (subBranchCounts.get('thue/bieu-thue') || 0) >= 2
              && !entry.khop_so_hieu_truc_tiep;
            if (isThirdPureTariffDoc) baseFactor *= 0.45;

            if (isPenalMismatch) {
              baseFactor *= 0.22;
            }
            if (isOffFta) {
              baseFactor *= 0.25;
            } else if (isOffTreatyRatify && !entry.khop_so_hieu_truc_tiep) {
              baseFactor *= 0.45;
            } else if (
              mentionedFtas.size >= 1
              && !hasUncoveredMatchingFta
              && !isDirectAmendOrSuccession
              && mainBranches.includes('xuat-xu-fta')
              && docFtas
              && docFtas.size >= 1
              && [...docFtas].every((f) => coveredFtas.has(f))
              && d?.loai === 'THONG_TU'
              && d?.co_quan === 'BCT'
              && coveredAgencies.has('BCT')
            ) {
              baseFactor *= 0.42;
            }

            if (mentionedSectorals.length >= 1 && d?.co_quan && SECTORAL_MINISTRIES.has(d.co_quan) && !mentionedAgencies.has(d.co_quan)) {
              baseFactor *= 0.55;
            }

            const hasActivePartialSuccessor = !taiNgay
              && entry.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN'
              && d?.quan_he_nguoc
              && ['bi_bai_bo_boi', 'bi_thay_the_boi'].some((qk) =>
                (d.quan_he_nguoc[qk] || []).some((rep) => candActiveKeySet.has(khoa(rep?.tu))));
            if (hasActivePartialSuccessor && !isDirectAmendOrSuccession) {
              baseFactor *= d?.loai === 'THONG_TU' ? 0.60 : 0.72;
            }

            if (!entry.khop_so_hieu_truc_tiep) {
              if (famCount >= 2) baseFactor *= 0.22;
              if (isVbhnDup) baseFactor *= 0.25;
              else if (d?.loai === 'VAN_BAN_HOP_NHAT') baseFactor *= (minMainCount >= 1 ? 0.40 : 0.70);
            }

            // Đồng xếp hạng văn bản sửa đổi/gốc/kế thừa trực tiếp có khớp BM25 thực chất.
            let amendBonus = 0;
            const allowSoftAmend = minMainCount <= 1 || (minMainCount <= 2 && isClauseBranchSat) || isLawAmend;
            const bmMinAmend = allowSoftAmend ? 0.24 : 0.40;
            const idfMinAmend = allowSoftAmend ? 0.18 : 0.28;
            if (!isVbhnDup && !isOffFta && bmSt && bmNorm >= bmMinAmend && bmSt.idfCov >= idfMinAmend) {
              const canAmendPair = !amendBoostedFamilies.has(fam) && famCount < 2;
              if (isSuccessionTarget) {
                amendBonus = 0.36 * Math.max(0.4, bmNorm) + 0.08;
              } else if (canAmendPair && isAmendTarget) {
                amendBonus = 0.38 * Math.max(0.42, bmNorm, relNorm * 0.75)
                  + (bmSt.bigramIdfCov >= 0.14 ? 0.12 : 0)
                  + (d?.quan_he?.sua_doi?.length === 1 && minMainCount <= 2 ? 0.06 : 0);
                if (minMainCount >= 3 && !isClauseBranchSat && !isLawAmend && newUniFrac < 0.08) amendBonus *= 0.35;
              }
            }
            if (isThirdPureTariffDoc) amendBonus = 0;
            if (d?.loai === 'THONG_TU' && d?.co_quan && !hasNewMainBranch && !entry.khop_so_hieu_truc_tiep) {
              const agCnt = agencyCounts.get(d.co_quan) || 0;
              if (agCnt >= 3) amendBonus = 0;
              else if (agCnt === 2 && !coveredDocTypes.has('NGHI_DINH')) amendBonus *= 0.65;
            }

            const guidanceParentBonus = (
              isGuidanceParentOfSelected
              && !isDirectAmendOrSuccession
              && !isOffFta
              && !isOffTreatyRatify
              && (entry.tinh_trang === 'CON_HIEU_LUC' || entry.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
              && (minMainCount <= 1
                || (minMainCount <= 2 && ((bmSt && bmNorm >= 0.24 && bmSt.idfCov >= 0.18) || relNorm >= 0.24))
                || (((d?.loai === 'LUAT' && !coveredDocTypes.has('LUAT')) || isUncoveredSubDecreeParent)
                  && minMainCount <= 3
                  && ((bmSt && bmNorm >= 0.22 && bmSt.idfCov >= 0.18) || relNorm >= 0.24)))
            )
              ? (isUncoveredSubDecreeParent ? 0.44 : 0.28) * Math.max(bmNorm, relNorm, 0.45)
              : 0;

            const agencyUncovered = Boolean(
              d?.co_quan
              && mentionedAgencies.has(d.co_quan)
              && (!coveredAgencies.has(d.co_quan) || (entry.tinh_trang === 'CON_HIEU_LUC' && !coveredActiveAgencies.has(d.co_quan))),
            );
            const agencyBonus = (
              agencyUncovered
              && !isOffFta
              && d?.loai !== 'CONG_VAN'
              && !(d?.loai === 'QUYET_DINH' && mainBranches.includes('thue'))
              && (entry.tinh_trang === 'CON_HIEU_LUC' || !candPool.some((x) => x !== entry && x.tinh_trang === 'CON_HIEU_LUC' && chonBanGhi(store.byKhoa.get(khoa(x.so_hieu)), khoa(x.so_hieu))?.co_quan === d.co_quan))
              && bmSt
              && bmNorm >= 0.28
              && bmSt.idfCov >= 0.24
              && (bmSt.bigramIdfCov >= 0.10 || relNorm >= 0.18)
            )
              ? 0.36 * bmNorm + (bmSt.bigramIdfCov >= 0.12 ? 0.10 : 0)
              : 0;

            const ftaMatchBonus = (
              hasUncoveredMatchingFta
              && !isVbhnDup
              && (entry.tinh_trang === 'CON_HIEU_LUC' || entry.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
            )
              ? 0.36 * Math.max(bmNorm, relNorm, 0.50)
              : 0;

            // Bổ trợ đa vai trò trong nhánh xuất xứ FTA (vd Thông tư kiểm tra xuất xứ hải quan của BTC đi cùng TT-BCT theo FTA).
            const ftaCrossAgencyBonus = isFtaCrossAgency
              ? 0.54 * Math.max(0.55, bmNorm, relNorm)
              : 0;

            const docTypeBonus = (
              d?.loai
              && mentionedDocTypes.has(d.loai)
              && (d.loai !== 'TIEU_CHUAN' || !coveredDocTypes.has('TIEU_CHUAN'))
              && ((bmSt && bmNorm >= 0.26 && bmSt.idfCov >= 0.18)
                || (relNorm >= 0.28 && bmNorm >= 0.20)
                || (d.loai === 'TIEU_CHUAN' && relNorm >= 0.12))
            )
              ? (d.loai === 'TIEU_CHUAN'
                ? 0.44 * Math.max(relNorm, bmNorm, 0.40)
                : (d.loai === 'NGHI_DINH' && (!coveredDocTypes.has('NGHI_DINH') || hasNewMainBranch) && bmSt && bmNorm >= 0.35 && bmSt.bigramIdfCov >= 0.12
                  ? (hasNewMainBranch && !mentionedDocTypes.has('LUAT') ? 0.42 : 0.36) * Math.max(relNorm, bmNorm, 0.45)
                  : (!coveredDocTypes.has(d.loai) ? 0.22 : 0.18) * Math.max(relNorm, bmNorm, 0.35)))
              : 0;

            const mainBranchBonus = (
              hasNewMainBranch
              && !isPenalMismatch
              && !isOffFta
              && !isOffTreatyRatify
              && !isVbhnDup
              && d?.loai !== 'CONG_VAN'
              && d?.loai !== 'VAN_BAN_HOP_NHAT'
              && bmSt
              && bmNorm >= 0.34
              && bmSt.idfCov >= 0.26
              && (bmSt.bigramIdfCov >= 0.14 || newBiFrac >= 0.10)
            )
              ? 0.16 * Math.max(bmNorm, relNorm) + Math.min(0.16, 0.45 * newUniFrac + 0.40 * newBiFrac)
              : 0;

            const subBranchBonus = (
              hasNewSubBranch
              && !hasNewMainBranch
              && !isPenalMismatch
              && !isOffFta
              && !isOffTreatyRatify
              && !isVbhnDup
              && d?.loai !== 'CONG_VAN'
              && d?.loai !== 'VAN_BAN_HOP_NHAT'
              && bmSt
              && bmNorm >= 0.38
              && bmSt.idfCov >= 0.28
              && bmSt.bigramIdfCov >= 0.14
            )
              ? 0.14 * bmNorm
              : 0;

            const clauseGate = hasStrongUncoveredClause ? Math.min(1, effBmScore / 110) : cohGate;
            const clauseSubBonus = hasStrongUncoveredClause
              ? 0.26 * clauseGate + Math.min(0.18, 0.42 * newBiFrac)
              : 0;

            const taxExemptionAlignBonus = (isTaxExemptionAlign || isUncoveredExemptionLaw)
              ? ((!coveredTaxExemptionDecree && hasNewMainBranch) ? 0.54 : (isUncoveredExemptionLaw ? 0.42 : 0.46)) * Math.max(effBmNorm, relNorm, 0.50)
              : 0;

            const directBm25PeakBonus = isHighBm25Peak ? 0.52 * bmNorm : 0;

            const futureYearBonus = (isExemptFutureYear && (entry._rel > 0 || (bmSt && bmSt.score > 0)))
              ? 0.98 * Math.max(bmNorm, relNorm, 0.52)
              : 0;

            const termScale = (isPenalMismatch || isOffFta)
              ? 0.20
              : ((d?.loai === 'CONG_VAN' && !entry.khop_so_hieu_truc_tiep && !mentionedDocTypes.has('CONG_VAN'))
                ? (isSubstantiveGuidanceDispatch ? 0.85 : 0.42)
                : 1.0);
            const totalGain =
              baseFactor * (0.64 * relNorm + 0.36 * bmNorm)
              + termScale * clauseGate * (0.95 * newUniFrac + 0.65 * newBiFrac)
              + amendBonus
              + guidanceParentBonus
              + agencyBonus
              + ftaMatchBonus
              + ftaCrossAgencyBonus
              + docTypeBonus
              + mainBranchBonus
              + subBranchBonus
              + clauseSubBonus
              + taxExemptionAlignBonus
              + directBm25PeakBonus
              + futureYearBonus;
            if (totalGain > bestScore) {
              bestScore = totalGain;
              bestI = i;
            }
          }
          if (bestI === -1) break;
          usedIdx.add(bestI);
          const chosen = candPool[bestI];
          const chosenK = khoa(chosen.so_hieu);
          const chosenFam = ufFind(chosenK);
          for (const selK of selectedKeys) {
            if (selectedBaseAmendTargets.has(`${selK}::${chosenK}`) || selectedAmendToBaseTargets.has(`${selK}::${chosenK}`)) {
              amendBoostedFamilies.add(chosenFam);
              break;
            }
          }
          rerankedTier2.push(chosen);
          recordPicked(chosen);
        }

        for (let i = 0; i < candPool.length; i += 1) {
          if (!usedIdx.has(i)) rerankedTier2.push(candPool[i]);
        }
        const reordered = boSungVbHetHanTieuDiem(
          [...aboveTier2, ...rerankedTier2, ...candTail, ...belowTier2],
          { taiNgay, pinnedSet, aspectContext },
        );
        return reordered.map(({ _priority, _rel, _bonusApplied, _ngay, ...rest }) => rest);
      }
    }
  }

  return boSungVbHetHanTieuDiem(out, { taiNgay, pinnedSet, aspectContext })
    .map(({ _priority, _rel, _bonusApplied, _ngay, ...rest }) => rest);
}

/**
 * Khi câu hỏi hỏi rõ về thời hạn hết hiệu lực / tình trạng còn kéo dài của một chính sách
 * không có văn bản thay thế (`HET_HIEU_LUC` và `!bi_thay_the_boi && !bi_bai_bo_boi`),
 * giữ văn bản hiện hành đứng đầu (expiredTop1 = 0) nhưng đưa tối đa 2 văn bản tiêu điểm
 * vào vị trí #3–#4 để trả lời chính xác mốc hết hiệu lực.
 */
export function boSungVbHetHanTieuDiem(list, { taiNgay, pinnedSet, aspectContext }) {
  if (taiNgay || (pinnedSet && pinnedSet.size > 0) || !Array.isArray(list) || list.length < 3) {
    return list;
  }
  const qNorm = aspectContext?.qInfo?.norm || '';
  const laHoiHanHetHieuLuc = /\b(?:bao\s+gio\s+het\s+han|khi\s+nao\s+het\s+(?:han|hieu\s+luc)|het\s+(?:han|hieu\s+luc)\s+(?:chua|khi\s+nao|bao\s+gio|tu\s+ngay|ngay\s+nao)|keo\s+dai\s+den|ap\s+dung\s+den\s+(?:khi\s+nao|bao\s+gio|ngay\s+nao)|con\s+(?:duoc\s+)?(?:giam|ap\s+dung|huong)\b[\s\S]{0,60}\bkhong)\b/.test(qNorm);
  if (!laHoiHanHetHieuLuc) return list;

  let activeHeadCount = 0;
  while (
    activeHeadCount < list.length
    && (list[activeHeadCount]?.tinh_trang === 'CON_HIEU_LUC' || list[activeHeadCount]?.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
  ) {
    activeHeadCount += 1;
  }
  if (activeHeadCount === 0) return list;

  const insertPos = Math.min(2, activeHeadCount);
  if (insertPos >= 4) return list;

  const maxActiveRel = Math.max(
    1,
    ...list
      .slice(0, 6)
      .filter((x) => x.tinh_trang === 'CON_HIEU_LUC' || x.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
      .map((x) => x._rel || 0),
  );
  const docBm25Best = aspectContext?.docBm25Best;
  const maxBm25Query = aspectContext?.maxBm25Query || 0;

  const candIdxs = [];
  for (let i = Math.max(4, insertPos + 1); i < list.length; i += 1) {
    const e = list[i];
    if (!e || e.tinh_trang !== 'HET_HIEU_LUC') continue;
    if ((e.bi_thay_the_boi?.length || 0) > 0 || (e.bi_bai_bo_boi?.length || 0) > 0) continue;
    if (e.loai === 'CONG_VAN' || e.loai === 'THONG_BAO' || e.loai === 'VAN_BAN_HOP_NHAT') continue;
    const ek = khoa(e.so_hieu);
    const bm = docBm25Best?.get(ek);
    const bmNorm = (bm && maxBm25Query > 0) ? bm.score / maxBm25Query : 0;
    const strongRel = (e._rel || 0) >= Math.max(80, Math.round(maxActiveRel * 0.45));
    const strongLex = bmNorm >= 0.35 || (bm?.idfCov || 0) >= 0.25 || (e._rel || 0) >= Math.round(maxActiveRel * 0.65);
    if (strongRel && strongLex) {
      candIdxs.push(i);
      if (candIdxs.length >= 2) break;
    }
  }
  if (candIdxs.length === 0) return list;

  const pickSet = new Set(candIdxs);
  const picked = candIdxs.map((idx) => list[idx]);
  const rest = list.filter((_, idx) => !pickSet.has(idx));
  rest.splice(insertPos, 0, ...picked);
  return rest;
}

function khopNhanh(nhanhFilter, refs, tags, store) {
  if (!nhanhFilter) return true;
  const f = String(nhanhFilter).trim().toLowerCase();
  if (!f) return true;
  for (const r of refs || []) {
    const doc = chonBanGhi(store.byKhoa.get(khoa(r.so_hieu)), khoa(r.so_hieu));
    for (const n of doc?.nhanh || []) {
      const nl = String(n).toLowerCase();
      if (nl === f || nl.startsWith(`${f}/`) || f.startsWith(`${nl}/`)) return true;
    }
  }
  const parts = f.split('/');
  for (const tg of tags || []) {
    const tgl = chuanHoaVanBan(tg);
    if (parts.some((p) => tgl === p || tgl.includes(p))) return true;
  }
  return false;
}

function layPrepKhoi(cacheObj, prepCache, { tieuDe, muc, noiDung, tags, refs }) {
  if (cacheObj && prepCache) {
    const cached = prepCache.get(cacheObj);
    if (cached) return cached;
  }
  const normTitle = chuanHoaVanBan(tieuDe);
  const normMuc = chuanHoaVanBan(muc);
  const normBody = chuanHoaVanBan(noiDung);
  const normTags = (tags || []).map(chuanHoaVanBan).join(' ');
  const titleNorm = `${normTitle} ${normMuc} ${normTags}`;
  const fullNorm = `${titleNorm} ${normBody}`;
  const prep = {
    tieuDe,
    muc,
    noiDung,
    tags,
    normTitle,
    normMuc,
    normBody,
    titleNorm,
    fullNorm,
    fullNormNoSpace: null,
    fullWords: new Set(fullNorm.split(/[^a-z0-9]+/).filter(Boolean)),
    titleWords: new Set(titleNorm.split(/[^a-z0-9]+/).filter(Boolean)),
    refSet: new Set((refs || []).map((r) => khoa(r.so_hieu))),
    raw: null,
  };
  if (cacheObj && prepCache) prepCache.set(cacheObj, prep);
  return prep;
}

function layRawPrep(prep) {
  if (prep.raw) return prep.raw;
  const rawTitleLower = `${prep.tieuDe || ''} ${prep.muc || ''}`.normalize('NFC').replace(/\s+/g, ' ').toLowerCase();
  const rawFullLower = `${prep.tieuDe || ''} ${prep.muc || ''} ${(prep.tags || []).join(' ')} ${prep.noiDung || ''}`
    .normalize('NFC')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  prep.raw = {
    rawTitleLower,
    rawTitleWords: new Set(rawTitleLower.split(/[^\p{L}\p{N}]+/u).filter(Boolean)),
    rawFullLower,
    rawWords: new Set(rawFullLower.split(/[^\p{L}\p{N}]+/u).filter(Boolean)),
  };
  return prep.raw;
}

const soHieuNormCache = new Map();
function layChuanSoHieu(sk) {
  let v = soHieuNormCache.get(sk);
  if (v === undefined) {
    v = chuanHoaVanBan(sk);
    soHieuNormCache.set(sk, v);
  }
  return v;
}

function chamDiemKhoi({ tieuDe, muc, noiDung, tags, refs, soHieuHits, preferredActiveSet, canhBaoHieuLuc, loaiTrang, confidence, laStub }, qInfo, prepArg = null) {
  const prep = prepArg || layPrepKhoi(null, null, { tieuDe, muc, noiDung, tags, refs });
  const { normTitle, normMuc, normBody, titleNorm, fullNorm, fullWords, titleWords, refSet } = prep;

  let score = 0;

  if (qInfo.norm.length >= 3) {
    if (normTitle.includes(qInfo.norm)) score += 60;
    if (normMuc.includes(qInfo.norm)) score += 35;
    if (normBody.includes(qInfo.norm)) score += 45;
  }

  const tokens = qInfo.coreTokens;
  const specTokens = qInfo.specificTokens || [];
  const specSet = qInfo.specSet || new Set(specTokens);
  let matched = 0;
  let titleMatched = 0;
  let specMatched = 0;
  let specTitleMatched = 0;
  for (const t of tokens) {
    const isSpec = specSet.has(t);
    const inBody = fullWords.has(t) || (t.length >= 5 && fullNorm.includes(t));
    if (inBody) {
      matched += 1;
      if (isSpec) specMatched += 1;
    }
    if (titleWords.has(t) || (t.length >= 5 && titleNorm.includes(t))) {
      titleMatched += 1;
      if (isSpec) specTitleMatched += 1;
    }
  }

  // Khớp cụm mở rộng viết tắt (dùng ranh giới từ để tránh khớp nhầm chuỗi con, vd "so to khai" chứa "o to").
  let expandedPhraseHits = 0;
  let expandedTitleHits = 0;
  const matchers = qInfo.expandedPhraseMatchers || [];
  if (matchers.length) {
    for (const re of matchers) {
      const hitTitle = re.test(titleNorm);
      const hitFull = hitTitle || re.test(fullNorm);
      if (hitTitle) expandedTitleHits += 1;
      if (hitFull) expandedPhraseHits += 1;
    }
  } else {
    for (const ph of qInfo.expandedPhrases || []) {
      const phVariants = ph === 'c/o' ? ['c/o'] : [ph, ph.replace(/\s+/g, '-')];
      const hitTitle = phVariants.some((v) => titleNorm.includes(v));
      const hitFull = hitTitle || phVariants.some((v) => fullNorm.includes(v));
      if (hitTitle) expandedTitleHits += 1;
      if (hitFull) expandedPhraseHits += 1;
    }
  }

  // Cụm chủ đề chứa từ 1 chữ cái (vd "ô tô") tính vào độ phủ specificTokens như một khái niệm nguyên vẹn.
  let compoundSpecMatched = 0;
  let compoundSpecTitleMatched = 0;
  const compoundGroups = qInfo.compoundSpecGroups || [];
  for (const cg of compoundGroups) {
    let hitTitle = false;
    let hitFull = false;
    for (const re of cg.matchers) {
      if (re.test(titleNorm)) {
        hitTitle = true;
        hitFull = true;
        break;
      }
      if (re.test(fullNorm)) hitFull = true;
    }
    if (hitTitle) compoundSpecTitleMatched += 1;
    if (hitFull) compoundSpecMatched += 1;
  }

  let exactNumHits = 0;
  if (qInfo.exactNumericTags?.length) {
    if (prep.fullNormNoSpace === null) prep.fullNormNoSpace = fullNorm.replace(/\s+/g, '');
    for (const nt of qInfo.exactNumericTags) {
      if (prep.fullNormNoSpace.includes(nt)) exactNumHits += 1;
    }
  }

  let exactDateHits = 0;
  let exactDateTitleHits = 0;
  for (const dg of qInfo.exactDateGroups || []) {
    if (dg.regex.test(titleNorm)) {
      exactDateHits += 1;
      exactDateTitleHits += 1;
    } else if (dg.regex.test(fullNorm)) {
      exactDateHits += 1;
    }
  }

  let refHits = 0;
  if (soHieuHits.length) {
    for (const sk of soHieuHits) {
      if (refSet.has(sk)) refHits += 1;
      else if (fullNorm.includes(layChuanSoHieu(sk))) refHits += 0.6;
    }
  }

  if (matched === 0 && refHits === 0 && expandedPhraseHits === 0 && exactDateHits === 0) return 0;

  // Bigrams liền kề thực (chỉ xét cặp từ liên tiếp không bắc cầu qua stop-word)
  let specBigramHits = 0;
  let specBigramTitleHits = 0;
  let genBigramHits = 0;
  for (const { bg, t1, t2 } of qInfo.specBigrams || []) {
    if (titleWords.has(t1) && titleWords.has(t2) && titleNorm.includes(bg)) specBigramTitleHits += 1;
    if (fullWords.has(t1) && fullWords.has(t2) && fullNorm.includes(bg)) specBigramHits += 1;
  }
  for (const { bg, t1, t2 } of qInfo.genBigrams || []) {
    if (fullWords.has(t1) && fullWords.has(t2) && fullNorm.includes(bg)) genBigramHits += 1;
  }

  let preferredRefHits = 0;
  if (preferredActiveSet && preferredActiveSet.size > 0) {
    for (const rk of refSet) {
      if (preferredActiveSet.has(rk)) {
        preferredRefHits += 1;
        break;
      }
    }
  }

  const totalSpecCount = specTokens.length + compoundGroups.length;
  const totalSpecMatched = specMatched + compoundSpecMatched;
  const totalSpecTitleMatched = specTitleMatched + compoundSpecTitleMatched;

  // Cổng lọc sơ bộ ASCII trước khi chạm tới bước tách từ có dấu (rawFullLower/rawWords)
  if (loaiTrang === 'NGUYEN_VAN_NGUON_A') {
    if (refHits === 0) {
      const hasStrongDomainMatch =
        totalSpecMatched >= 2 ||
        (totalSpecCount <= 1 && totalSpecMatched === totalSpecCount && (matched >= 2 || expandedPhraseHits >= 1 || exactNumHits >= 1 || exactDateHits >= 1)) ||
        specBigramHits >= 1 ||
        expandedPhraseHits >= 1;
      if (!hasStrongDomainMatch) return 0;
      if (tokens.length >= 3 && matched < Math.ceil(tokens.length * 0.45) && specBigramHits === 0 && expandedPhraseHits === 0) {
        return 0;
      }
    }
  } else {
    if (tokens.length >= 3 && matched < Math.ceil(tokens.length * 0.4) && refHits === 0 && specBigramHits === 0 && expandedPhraseHits === 0) {
      return 0;
    }
    if (totalSpecCount >= 2 && totalSpecMatched === 0 && expandedPhraseHits === 0 && refHits === 0) {
      return 0;
    }
    if (totalSpecCount >= 4 && totalSpecMatched < 2 && expandedPhraseHits === 0 && refHits === 0) {
      return 0;
    }
  }

  let accentedMatched = 0;
  let accentedSpecMatched = 0;
  let accentedSpecTitleMatched = 0;
  let accentedSpecBigramHits = 0;
  let accentedSpecBigramTitleHits = 0;
  if (qInfo.hasDiacritics) {
    const { rawTitleLower, rawTitleWords, rawFullLower, rawWords } = layRawPrep(prep);
    if (qInfo.nfcLower.length >= 3 && rawFullLower.includes(qInfo.nfcLower)) score += 35;
    for (const aw of qInfo.accentedCoreTokens) {
      if (rawWords.has(aw) || (aw.length >= 5 && rawFullLower.includes(aw))) accentedMatched += 1;
    }
    for (const asw of qInfo.accentedSpecificTokens || []) {
      if (rawWords.has(asw) || (asw.length >= 5 && rawFullLower.includes(asw))) accentedSpecMatched += 1;
      if (rawTitleWords.has(asw) || (asw.length >= 5 && rawTitleLower.includes(asw))) accentedSpecTitleMatched += 1;
    }
    for (const { abg, w1, w2 } of qInfo.accSpecBigrams || []) {
      if (rawWords.has(w1) && rawWords.has(w2) && rawFullLower.includes(abg)) accentedSpecBigramHits += 1;
      if (rawTitleWords.has(w1) && rawTitleWords.has(w2) && rawTitleLower.includes(abg)) accentedSpecBigramTitleHits += 1;
    }
  }

  const accSpecLen = qInfo.accentedSpecificTokens?.length || 0;
  const minAccSpecNeeded = accSpecLen > 10 && (accentedSpecBigramHits >= 1 || specBigramHits >= 2)
    ? Math.min(5, Math.ceil(accSpecLen * 0.4))
    : Math.max(2, Math.ceil(accSpecLen * 0.4));

  if (loaiTrang === 'NGUYEN_VAN_NGUON_A') {
    if (refHits === 0) {
      if (qInfo.hasDiacritics && accSpecLen >= 4
        && accentedSpecMatched < minAccSpecNeeded
        && accentedSpecBigramHits === 0
        && expandedPhraseHits === 0) {
        return 0;
      }
      if ((accSpecLen || totalSpecCount) >= 4
        && specBigramHits === 0
        && accentedSpecBigramHits === 0
        && expandedPhraseHits === 0) {
        return 0;
      }
      if (qInfo.hasDiacritics && accentedMatched === 0 && expandedPhraseHits === 0) return 0;
    }
  } else {
    if ((accSpecLen || totalSpecCount) >= 4
      && specBigramHits === 0
      && accentedSpecBigramHits === 0
      && expandedPhraseHits === 0
      && refHits === 0) {
      return 0;
    }
    if (qInfo.hasDiacritics && accSpecLen >= 4
      && accentedSpecMatched < minAccSpecNeeded
      && accentedSpecBigramHits === 0
      && expandedPhraseHits === 0
      && refHits === 0) {
      return 0;
    }
  }

  score += tokens.length ? Math.round((matched / tokens.length) * 24) : 0;
  score += totalSpecCount ? Math.round((totalSpecMatched / totalSpecCount) * 32) : 0;
  score += tokens.length ? Math.round((titleMatched / tokens.length) * 18) : 0;
  score += totalSpecCount ? Math.round((totalSpecTitleMatched / totalSpecCount) * 28) : 0;
  score += qInfo.accentedCoreTokens.length ? Math.round((accentedMatched / qInfo.accentedCoreTokens.length) * 16) : 0;
  score += (qInfo.accentedSpecificTokens?.length || 0)
    ? Math.round((accentedSpecMatched / qInfo.accentedSpecificTokens.length) * 36)
      + Math.round((accentedSpecTitleMatched / qInfo.accentedSpecificTokens.length) * 30)
    : 0;
  score += Math.min(specBigramHits, 6) * 12 + Math.min(specBigramTitleHits, 4) * 10 + Math.min(genBigramHits, 3) * 3;
  score += Math.min(accentedSpecBigramHits, 5) * 18 + Math.min(accentedSpecBigramTitleHits, 3) * 16;

  // Cân bằng độ phủ specificTokens với thưởng ngày & cụm mở rộng để tránh khối khớp lệch chủ đề vượt khối chuyên đề.
  let expandedBonus = Math.min(expandedPhraseHits, 4) * 18 + Math.min(expandedTitleHits, 4) * 16;
  const allowDateTitleBonus = totalSpecCount < 3 || totalSpecMatched === totalSpecCount;
  let exactDateBonus = exactDateHits * 30 + (allowDateTitleBonus ? exactDateTitleHits * 12 : 0);
  if (totalSpecCount >= 3) {
    if (totalSpecMatched < Math.ceil(totalSpecCount * 0.5)) {
      expandedBonus = Math.round(expandedBonus * 0.5);
      exactDateBonus = Math.round(exactDateBonus * 0.5);
    } else if (totalSpecMatched >= Math.ceil(totalSpecCount * 0.75) && (compoundGroups.length === 0 || compoundSpecMatched === compoundGroups.length)) {
      score += totalSpecMatched === totalSpecCount ? 34 : 4;
    }
  }
  score += expandedBonus;
  score += exactNumHits * 10;
  score += exactDateBonus;
  score += refHits * 60;
  score += preferredRefHits * 28;
  if (compoundGroups.length > 0 && compoundSpecMatched === 0 && refHits === 0) {
    score = Math.round(score * 0.6);
  }

  // Ưu tiên đoạn an toàn hiệu lực và tài liệu tổng hợp/khái niệm
  if (canhBaoHieuLuc === true) score -= 28;
  else score += 10;

  if (laStub) score -= 8;

  if (loaiTrang === 'concepts') score += 20;
  else if (loaiTrang === 'summary') score += 16;
  else if (loaiTrang === 'NGUYEN_VAN_NGUON_A') score += 6;

  if (confidence === 'high') score += 3;
  else if (confidence === 'medium') score += 1;

  return Math.max(0, score);
}

function canHaUuTienChuaCoHieuLuc(tinhTrang, hieuLucTu, soHieuKhoa, pinnedSet, qInfo, storeYear, taiNgay = null, doc = null, store = null) {
  const effStatus = taiNgay
    ? (doc ? tinhTinhTrangTaiNgay(doc, taiNgay, store).tinh_trang_tai_ngay : (hieuLucTu && taiNgay < String(hieuLucTu) ? 'CHUA_CO_HIEU_LUC' : tinhTrang))
    : tinhTrang;
  if (effStatus !== 'CHUA_CO_HIEU_LUC') return false;
  if (soHieuKhoa && pinnedSet.has(soHieuKhoa)) return false;
  if (taiNgay) return true;
  const effStr = String(hieuLucTu || '').trim();
  const m = effStr.match(/^(\d{4})(?:-(\d{2})-(\d{2}))?/);
  if (!m) return true;
  const effYear = m[1];
  if (qInfo?.standaloneYears?.has(effYear)) return false;
  if (
    (qInfo?.exactDateGroups || []).some((g) => {
      if (g.year !== effYear) return false;
      if (storeYear && Number(effYear) > Number(storeYear)) return true;
      return m[2] ? g.key >= effStr.slice(0, 10) : true;
    })
  ) {
    return false;
  }
  return true;
}

function haDiemChuaCoHieuLuc(score) {
  return score > 0 ? Math.max(1, Math.round(score * 0.6) - 30) : 0;
}

function canHaUuTienTrangWiki(ownDoc, refs, store, pinnedSet, qInfo, storeYear, taiNgay = null) {
  if (ownDoc) {
    return canHaUuTienChuaCoHieuLuc(
      ownDoc.tinh_trang,
      ownDoc.hieu_luc_tu,
      khoa(ownDoc.so_hieu),
      pinnedSet,
      qInfo,
      storeYear,
      taiNgay,
      ownDoc,
      store,
    );
  }
  const resolved = (refs || [])
    .map((r) => chonBanGhi(store.byKhoa.get(khoa(r.so_hieu)), khoa(r.so_hieu)))
    .filter(Boolean);
  if (!resolved.length) return false;
  return resolved.every((d) =>
    canHaUuTienChuaCoHieuLuc(d.tinh_trang, d.hieu_luc_tu, khoa(d.so_hieu), pinnedSet, qInfo, storeYear, taiNgay, d, store),
  );
}

function timTrongRegistry(store, qInfo, soHieuHits, { nhanh, limit = 5, storeYear = null, taiNgay = null, cauHoi = '' } = {}) {
  const resultsByK = new Map();
  const pinSet = new Set(soHieuHits);
  const prepCache = store._prepCache || (store._prepCache = new WeakMap());
  for (const doc of store.registry?.van_ban || []) {
    if (!doc?.so_hieu || laTbTchq(doc)) continue;
    if (nhanh && !khopNhanh(nhanh, [{ so_hieu: doc.so_hieu }], doc.nhanh || [], store)) continue;
    const k = khoa(doc.so_hieu);
    const isPinned = pinSet.has(k);
    const effTt = taiNgay ? tinhTinhTrangTaiNgay(doc, taiNgay, store).tinh_trang_tai_ngay : doc.tinh_trang;
    let prep = prepCache.get(doc);
    let blockInput;
    if (!prep) {
      const cleanBody = lamSachMoTaChuDeVb(`${doc.ghi_chu || ''}. ${doc.xac_minh?.pham_vi || ''}`);
      blockInput = {
        tieuDe: `${doc.so_hieu} ${(doc.so_hieu_khac || []).join(' ')} ${doc.ten || ''}`,
        muc: (doc.nhanh || []).join(' '),
        noiDung: cleanBody,
        tags: doc.nhanh || [],
        refs: [{ so_hieu: doc.so_hieu }],
        soHieuHits,
        canhBaoHieuLuc: effTt === 'HET_HIEU_LUC',
        loaiTrang: 'registry',
        confidence: doc.xac_minh?.muc === 'NGUON_A' ? 'high' : 'medium',
      };
      prep = layPrepKhoi(doc, prepCache, blockInput);
    } else {
      blockInput = {
        tieuDe: prep.tieuDe,
        muc: prep.muc,
        noiDung: prep.noiDung,
        tags: prep.tags,
        refs: [{ so_hieu: doc.so_hieu }],
        soHieuHits,
        canhBaoHieuLuc: effTt === 'HET_HIEU_LUC',
        loaiTrang: 'registry',
        confidence: doc.xac_minh?.muc === 'NGUON_A' ? 'high' : 'medium',
      };
    }
    let score = chamDiemKhoi(blockInput, qInfo, prep);
    if (canHaUuTienChuaCoHieuLuc(doc.tinh_trang, doc.hieu_luc_tu, k, pinSet, qInfo, storeYear, taiNgay, doc, store)) {
      score = haDiemChuaCoHieuLuc(score);
    }
    if (isPinned) score = Math.max(score, 120);
    if (score === 0) continue;
    if (!isPinned && score < 55) continue;
    resultsByK.set(k, { doc, k, score, isPinned, _bm25Stat: null, _regOnlyActive: false });
  }

  // Bổ sung truy hồi BM25 trên danh mục sổ đăng ký cho văn bản đang hiệu lực tại mốc (nhất là VB lịch sử chưa có wiki/DKA).
  if (cauHoi && qInfo?.norm) {
    const { bm25: regBm25, docRefs } = layChiMucRegistryBm25(store);
    const regQSpec = chuanBiTruyVanBm25(regBm25, cauHoi, qInfo.expandedPhrases);
    const regScores = truyVanBm25(regBm25, regQSpec);
    for (const [idx, st] of regScores.entries()) {
      if (st.idfCov < 0.28 || (st.bigramIdfCov < 0.14 && st.matchedUnigrams.size < 3)) continue;
      const doc = docRefs[idx];
      if (!doc?.so_hieu) continue;
      if (nhanh && !khopNhanh(nhanh, [{ so_hieu: doc.so_hieu }], doc.nhanh || [], store)) continue;
      const effTt = taiNgay ? tinhTinhTrangTaiNgay(doc, taiNgay, store).tinh_trang_tai_ngay : doc.tinh_trang;
      if (effTt !== 'CON_HIEU_LUC' && effTt !== 'HET_HIEU_LUC_MOT_PHAN') continue;
      const k = khoa(doc.so_hieu);
      if (canHaUuTienChuaCoHieuLuc(doc.tinh_trang, doc.hieu_luc_tu, k, pinSet, qInfo, storeYear, taiNgay, doc, store)) continue;
      const hasWiki = Boolean(doc.slug && store.wikiTrangBySlug.has(doc.slug));
      const hasDka = Boolean(store.dkNguonAByKhoa.has(k));
      const isHistActiveOnly = Boolean(taiNgay && doc.tinh_trang === 'HET_HIEU_LUC');
      const isSparseDoc = !hasWiki || !hasDka || isHistActiveOnly;
      if (!isSparseDoc && st.idfCov < 0.42) continue;
      const regBmScore = Math.round(st.idfCov * 95 + st.bigramIdfCov * 115 + Math.min(40, st.score * 0.25));
      const prev = resultsByK.get(k);
      if (prev) {
        prev.score = Math.max(prev.score, regBmScore);
        prev._bm25Stat = st;
        if (isSparseDoc) prev._regOnlyActive = true;
      } else if (regBmScore >= 58) {
        resultsByK.set(k, {
          doc,
          k,
          score: regBmScore,
          isPinned: pinSet.has(k),
          _bm25Stat: st,
          _regOnlyActive: isSparseDoc,
        });
      }
    }
  }

  const results = [...resultsByK.values()];
  results.sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.score - a.score);
  return results.slice(0, limit);
}

/**
 * Hỏi đáp pháp luật hải quan trên `wiki-chunks`, `wiki-index`, `dieu-khoan.json` và `registry`.
 * Luôn kiểm `laYeuCauThuocHsCodeApi(cauHoi)` trước để chặn ranh giới `hs-code-api`.
 */
export function hoiPhapLuat(store, cauHoi, { nhanh, limit = 8, tai_ngay, chu_the = 'DOANH_NGHIEP' } = {}) {
  const ctCheck = chuanHoaChuTheTuanThu(chu_the);
  if (!ctCheck.hopLe) {
    return {
      cau_hoi: String(cauHoi || ''),
      nhanh: nhanh || null,
      chu_the: String(chu_the),
      loi: ctCheck.loi,
      chuyen_huong: null,
      tong: 0,
      ket_qua: [],
      sap_co_hieu_luc: [],
      trang_wiki_lien_quan: [],
      dieu_khoan_nguon_a: [],
      dieu_khoan_tom_tat_nhap: [],
      van_ban_lien_quan: [],
      canh_bao: [ctCheck.loi],
      do_tin_cay_tra_loi: 'KHONG_TIM_THAY',
      pham_vi_du_lieu: PHAM_VI_DU_LIEU_PLHQ,
      goi_y_du_phong: null,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  const tnCheck = chuanHoaTaiNgay(tai_ngay);
  if (!tnCheck.hopLe) {
    return {
      cau_hoi: String(cauHoi || ''),
      nhanh: nhanh || null,
      tai_ngay: String(tai_ngay),
      loi: tnCheck.loi,
      chuyen_huong: null,
      tong: 0,
      ket_qua: [],
      sap_co_hieu_luc: [],
      trang_wiki_lien_quan: [],
      dieu_khoan_nguon_a: [],
      dieu_khoan_tom_tat_nhap: [],
      van_ban_lien_quan: [],
      canh_bao: [tnCheck.loi],
      do_tin_cay_tra_loi: 'KHONG_TIM_THAY',
      pham_vi_du_lieu: PHAM_VI_DU_LIEU_PLHQ,
      goi_y_du_phong: null,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  const taiNgay = tnCheck.giaTri;
  const layTinhTrangMoc = (doc, fallback = null) => (
    taiNgay && doc
      ? tinhTinhTrangTaiNgay(doc, taiNgay, store).tinh_trang_tai_ngay
      : (doc?.tinh_trang ?? fallback)
  );
  const hsCheck = laYeuCauThuocHsCodeApi(cauHoi);
  if (hsCheck.thuoc_hs_code_api) {
    return {
      cau_hoi: String(cauHoi || ''),
      nhanh: nhanh || null,
      chuyen_huong: {
        he_thong: 'hs-code-api',
        ly_do: hsCheck.ly_do,
      },
      ket_qua: [],
      trang_wiki_lien_quan: [],
      dieu_khoan_nguon_a: [],
      dieu_khoan_tom_tat_nhap: [],
      van_ban_lien_quan: [],
      canh_bao: [],
      do_tin_cay_tra_loi: 'CHUYEN_HUONG_HS_CODE_API',
      pham_vi_du_lieu: PHAM_VI_DU_LIEU_PLHQ,
      goi_y_du_phong: null,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const maxItems = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Number(limit) : 8;
  const qInfo = tachTuKhoa(cauHoi);
  const { found: soHieuHits, missing: soHieuThieuTrongSo, qcvnCodes } = trichSoHieuTrongCauHoi(cauHoi, store.byKhoa);
  const hasMatchedQcvn = [];
  if (qcvnCodes.length > 0) {
    const qcvnIndex = layChiMucQcvnKho(store);
    for (const qc of qcvnCodes) {
      const merged = new Map();
      for (const v of qc.variants) {
        const b = qcvnIndex.get(v);
        if (!b) continue;
        for (const [dk, w] of b.entries()) {
          if ((merged.get(dk) || 0) < w) merged.set(dk, w);
        }
      }
      if (merged.size > 0) {
        hasMatchedQcvn.push(qc.raw);
        const candidates = [...merged.entries()]
          .map(([dk, w]) => ({ dk, w, doc: chonBanGhi(store.byKhoa.get(dk), dk) }))
          .filter((x) => x.doc && (!nhanh || khopNhanh(nhanh, [{ so_hieu: x.doc.so_hieu }], x.doc.nhanh || [], store)));
        const activeCands = candidates.filter((x) => {
          const tt = layTinhTrangMoc(x.doc);
          return tt === 'CON_HIEU_LUC' || tt === 'HET_HIEU_LUC_MOT_PHAN';
        });
        const pool = activeCands.length > 0 ? activeCands : candidates;
        const maxW = Math.max(0, ...pool.map((x) => x.w));
        for (const x of pool.filter((p) => p.w >= maxW)) {
          if (!soHieuHits.includes(x.dk)) soHieuHits.push(x.dk);
        }
      }
    }
  }
  const pinnedSet = new Set(soHieuHits);

  if (!qInfo.norm && soHieuHits.length === 0) {
    return {
      cau_hoi: String(cauHoi || ''),
      nhanh: nhanh || null,
      chuyen_huong: null,
      ket_qua: [],
      trang_wiki_lien_quan: [],
      dieu_khoan_nguon_a: [],
      dieu_khoan_tom_tat_nhap: [],
      van_ban_lien_quan: [],
      canh_bao: [],
      do_tin_cay_tra_loi: 'KHONG_TIM_THAY',
      pham_vi_du_lieu: PHAM_VI_DU_LIEU_PLHQ,
      goi_y_du_phong: {
        can_tra_nguon_truc_tiep: true,
        cong_cu_de_xuat: 'tim_van_ban_lop_2',
        can_mo_the_bo_sung_so: false,
        url_nguon_bac_a_goi_y: [],
        ly_do: 'Câu hỏi rỗng hoặc chưa có từ khóa/số hiệu hợp lệ để tra cứu.',
      },
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const storeYear = String(store.phien_ban || homNay()).slice(0, 4);
  const prepCache = store._prepCache || (store._prepCache = new WeakMap());
  const { bm25, docMetaByIdx, chunkIndexMap, dkaIndexMap } = layChiMucBm25Kho(store);
  const qSpec = chuanBiTruyVanBm25(bm25, cauHoi, qInfo.expandedPhrases);
  const bm25Scores = truyVanBm25(bm25, qSpec);
  let maxBm25Query = 1;
  for (const st of bm25Scores.values()) {
    if (st.score > maxBm25Query) maxBm25Query = st.score;
  }
  const sapCoHieuLucPool = [];
  const allowFutureYearSet = new Set();

  // (D3.a) Tường lửa miền HAI_QUAN_XNK vs THUE_NOI_DIA_HOA_DON
  const chanThueNoiDiaHoaDon =
    /\b(?:hai\s+quan|nhap\s+khau|xuat\s+khau|xnk|thong\s+quan|to\s+khai|cua\s+khau|ktstq|sau\s+thong\s+quan|co\s+quan\s+hai\s+quan|hang\s+hoa\s+xuat\s+nhap\s+khau)\b/.test(qInfo.norm)
    && !/\b(?:hoa\s+don|thue\s+thu\s+nhap|quyet\s+toan\s+thue|thue\s+noi\s+dia|tien\s+thue\s+dat)\b/.test(qInfo.norm);
  const mienBiChanSet = new Set();
  const biChanMien = (doc) => {
    if (!chanThueNoiDiaHoaDon || !doc) return false;
    const k = doc.so_hieu ? khoa(doc.so_hieu) : null;
    if (k && pinnedSet.has(k)) return false;
    if (xacDinhPhamViApDungVanBan(doc) === PHAM_VI_AP_DUNG.THUE_NOI_DIA_HOA_DON) {
      if (doc.so_hieu) mienBiChanSet.add(doc.so_hieu);
      return true;
    }
    return false;
  };

  // (D3.c) Nhận diện truy vấn SHTT biên giới + lọc điều khoản/văn bản nhiễu khác lĩnh vực + nối khung shtt-bien-gioi@1
  const K_TT06 = khoa('06/2026/TT-BTC');
  const K_TT13_2015 = khoa('13/2015/TT-BTC');
  const K_TT13_2020 = khoa('13/2020/TT-BTC');
  const K_ND99 = khoa('99/2013/NĐ-CP');
  const K_LHQ = khoa('54/2014/QH13');
  const K_LSHTT = khoa('50/2005/QH11');
  const coTinHieuShtt =
    /\b(?:so\s+huu\s+tri\s+tue|so\s+huu\s+cong\s+nghiep|shtt|shcn|nhan\s+hieu|thuong\s+hieu|gia\s+mao\s+nhan\s+hieu|hang\s+gia\s+mao|hang\s+nhai|sao\s+chep\s+lau|nhap\s+khau\s+song\s+song|chi\s+dan\s+dia\s+ly|xam\s+pham\s+quyen)\b/.test(qInfo.norm)
    || pinnedSet.has(K_TT06)
    || pinnedSet.has(K_TT13_2015)
    || pinnedSet.has(K_TT13_2020);
  const coTinHieuBienGioiShtt =
    /\b(?:hai\s+quan|nhap\s+khau|xuat\s+khau|xnk|thong\s+quan|tam\s+dung|bien\s+gioi|cua\s+khau|qua\s+canh|to\s+khai)\b/.test(qInfo.norm)
    || pinnedSet.has(K_TT06)
    || pinnedSet.has(K_TT13_2015)
    || pinnedSet.has(K_TT13_2020);
  const laShttBienGioi = Boolean(coTinHieuShtt && coTinHieuBienGioiShtt);
  const coGiaoThoaChuyenNganhKhac =
    /\b(?:kiem\s+tra\s+chat\s+luong|kiem\s+tra\s+nha\s+nuoc|kiem\s+tra\s+chuyen\s+nganh|ktcn|ktcl|hop\s+quy|cong\s+bo\s+hop\s+quy|qcvn|tcvn|kiem\s+dich|an\s+toan\s+thuc\s+pham|attp|thuc\s+pham|my\s+pham|duoc\s+pham|thuoc|trang\s+thiet\s+bi\s+y\s+te|thiet\s+bi\s+y\s+te|thuy\s+san|chan\s+nuoi|thuc\s+vat|dong\s+vat|lam\s+san|nong\s+san|phan\s+bon|bao\s+ve\s+thuc\s+vat|phe\s+lieu|moi\s+truong|cites|vat\s+lieu\s+xay\s+dung|vlxd|xe\s+co\s+gioi|o\s+to|xe\s+may|dang\s+kiem|so\s+khung|hoa\s+chat|tien\s+chat|cas|dan\s+nhan\s+nang\s+luong|hieu\s+suat\s+nang\s+luong|mat\s+ma\s+dan\s+su|an\s+toan\s+buc\s+xa|pccc|phong\s+chay|chong\s+ban\s+pha\s+gia|phong\s+ve\s+thuong\s+mai|tu\s+ve|chong\s+tro\s+cap|c\/o|quy\s+tac\s+xuat\s+xu|han\s+ngach|thiet\s+bi\s+in|xuat\s+ban\s+pham|van\s+hoa\s+pham|qua\s+su\s+dung|da\s+qua\s+su\s+dung|tan\s+trang)\b/.test(qInfo.norm);
  const laShttBienGioiThuan = Boolean(laShttBienGioi && !coGiaoThoaChuyenNganhKhac);
  const coHoiCheTaiShtt = /\b(?:xu\s+phat|phat|che\s+tai|hang\s+gia|hang\s+nhai|gia\s+mao|vi\s+pham)\b/.test(qInfo.norm);

  const shttProtectedKhoa = new Set([
    '54/2014/QH13', '50/2005/QH11', '07/2022/QH15', '13/2015/TT-BTC', '13/2020/TT-BTC', '06/2026/TT-BTC',
    '99/2013/NĐ-CP', '46/2024/NĐ-CP', '98/2020/NĐ-CP', '37/2026/NĐ-CP', '65/2023/NĐ-CP', '17/2023/NĐ-CP', '186/2026/NĐ-CP',
    '11/2015/TT-BKHCN', '25/VBHN-BKHCN', '06/2024/TT-BKHCN',
  ].map((s) => khoa(s)));
  for (const v of store.shtt?.giam_sat_va_tam_dung_thong_quan_shtt?.van_ban_khung || []) {
    if (v?.so_hieu) shttProtectedKhoa.add(khoa(v.so_hieu));
  }
  for (const c of store.shtt?.giam_sat_va_tam_dung_thong_quan_shtt?.che_tai_vi_pham_shtt || []) {
    if (c?.so_hieu) shttProtectedKhoa.add(khoa(c.so_hieu));
  }
  const shttBlockedBranches = new Set();
  if (laShttBienGioiThuan) {
    if (!/\b(?:thuy\s+san|tau\s+ca|tau\s+nuoc\s+ngoai|kiem\s+dich|thuc\s+vat|dong\s+vat|chan\s+nuoi|lam\s+san|go|cites|iuu|giong\s+cay\s+trong|phan\s+bon|thuoc\s+bao\s+ve\s+thuc\s+vat|thuc\s+an\s+chan\s+nuoi)\b/.test(qInfo.norm)) {
      shttBlockedBranches.add('kiem-tra-chuyen-nganh/bnnmt');
    }
    if (!/\b(?:vat\s+lieu\s+xay\s+dung|vlxd|xay\s+dung|xe\s+co\s+gioi|xe\s+may\s+chuyen\s+dung|o\s+to|xe\s+gan\s+may|so\s+khung|dang\s+kiem|phu\s+tung)\b/.test(qInfo.norm)) {
      shttBlockedBranches.add('kiem-tra-chuyen-nganh/bxd');
    }
    if (!/\b(?:thuoc|duoc\s+pham|my\s+pham|trang\s+thiet\s+bi\s+y\s+te|thiet\s+bi\s+y\s+te|thuc\s+pham|attp|che\s+pham\s+diet)\b/.test(qInfo.norm)) {
      shttBlockedBranches.add('kiem-tra-chuyen-nganh/byt');
      shttBlockedBranches.add('kiem-tra-chuyen-nganh/an-toan-thuc-pham');
    }
    if (!/\b(?:phong\s+chay|chua\s+chay|pccc|vu\s+khi|vat\s+lieu\s+no|cong\s+cu\s+ho\s+tro|phao|mat\s+ma|an\s+ninh\s+mang)\b/.test(qInfo.norm)) {
      shttBlockedBranches.add('kiem-tra-chuyen-nganh/bca');
    }
  }
  const RE_TU_KHOA_SHTT_TINH = /\b(?:so\s+huu\s+tri\s+tue|so\s+huu\s+cong\s+nghiep|nhan\s+hieu|chi\s+dan\s+dia\s+ly|quyen\s+tac\s+gia|sao\s+chep\s+lau|gia\s+mao\s+nhan\s+hieu)\b/;
  const biNhieuKhacMienShtt = (docMeta, textNorm = '') => {
    if (!laShttBienGioi || shttBlockedBranches.size === 0 || !docMeta) return false;
    const k = docMeta.so_hieu ? khoa(docMeta.so_hieu) : null;
    if (k && (pinnedSet.has(k) || shttProtectedKhoa.has(k))) return false;
    const branches = Array.isArray(docMeta.nhanh) ? docMeta.nhanh.filter(Boolean) : [];
    if (branches.length === 0) return false;
    if (!branches.every((b) => shttBlockedBranches.has(b))) return false;
    if (RE_TU_KHOA_SHTT_TINH.test(chuanHoaVanBan(docMeta.ten || ''))) return false;
    if (textNorm && RE_TU_KHOA_SHTT_TINH.test(textNorm)) return false;
    return true;
  };
  const laDieuKienKhoaShtt = (idDieu) => {
    const m = /^vb:([^:]+):/.exec(String(idDieu || ''));
    if (!m) return true;
    const doc = store.bySlug.get(m[1]);
    if (!doc) return false;
    const tt = layTinhTrangMoc(doc);
    return tt === 'CON_HIEU_LUC' || tt === 'HET_HIEU_LUC_MOT_PHAN';
  };
  let khungShttBienGioi = null;
  if (laShttBienGioi && store.shtt?.giam_sat_va_tam_dung_thong_quan_shtt) {
    const gsRaw = store.shtt.giam_sat_va_tam_dung_thong_quan_shtt;
    const activeDoc = (sh) => {
      const k = sh ? khoa(sh) : null;
      const d = k ? chonBanGhi(store.byKhoa.get(k), k) : null;
      if (!d) return false;
      const tt = layTinhTrangMoc(d);
      return tt === 'CON_HIEU_LUC' || tt === 'HET_HIEU_LUC_MOT_PHAN';
    };
    const vanBanKhung = (gsRaw.van_ban_khung || []).filter((v) => activeDoc(v?.so_hieu));
    const quyTrinh = (gsRaw.quy_trinh_nghiep_vu || []).filter((p) => laDieuKienKhoaShtt(p?.id_dieu));
    const cheTai = (gsRaw.che_tai_vi_pham_shtt || []).filter((c) => activeDoc(c?.so_hieu));
    if (vanBanKhung.length > 0 || quyTrinh.length > 0 || cheTai.length > 0) {
      const pbRaw = gsRaw.phan_biet_nhap_khau_song_song_va_hang_gia_mao;
      let pbSongSong = null;
      if (pbRaw && typeof pbRaw === 'object') {
        const filteredPb = {};
        if (pbRaw.nhap_khau_song_song_va_thieu_uy_quyen && laDieuKienKhoaShtt(pbRaw.nhap_khau_song_song_va_thieu_uy_quyen.id_dieu)) {
          const itemSs = { ...pbRaw.nhap_khau_song_song_va_thieu_uy_quyen };
          if (itemSs.can_cu_tiep_tuc_thong_quan && !laDieuKienKhoaShtt(itemSs.can_cu_tiep_tuc_thong_quan)) {
            delete itemSs.can_cu_tiep_tuc_thong_quan;
          }
          filteredPb.nhap_khau_song_song_va_thieu_uy_quyen = itemSs;
        }
        if (pbRaw.hang_nhai_gia_mao_nhan_hieu && laDieuKienKhoaShtt(pbRaw.hang_nhai_gia_mao_nhan_hieu.id_dieu)) {
          const itemGm = { ...pbRaw.hang_nhai_gia_mao_nhan_hieu };
          if (itemGm.can_cu_xu_phat && !laDieuKienKhoaShtt(itemGm.can_cu_xu_phat)) {
            delete itemGm.can_cu_xu_phat;
          }
          filteredPb.hang_nhai_gia_mao_nhan_hieu = itemGm;
        }
        if (Object.keys(filteredPb).length > 0) pbSongSong = filteredPb;
      }
      const tcDauXk = store.shtt.tham_chieu_doi_ung_dau_xuat_khau;
      const includeTcDauXk = Boolean(tcDauXk && (!taiNgay || taiNgay >= '2026-10-14'));
      khungShttBienGioi = {
        chuan_shtt_bien_gioi: store.shtt.chuan_shtt_bien_gioi || 'shtt-bien-gioi@1',
        nguon: 'registry/shtt-bien-gioi.yaml',
        van_ban_khung: vanBanKhung,
        quy_trinh_nghiep_vu: quyTrinh,
        che_tai_vi_pham_shtt: cheTai,
        ...(pbSongSong ? { phan_biet_nhap_khau_song_song_va_hang_gia_mao: pbSongSong } : {}),
        ...(includeTcDauXk ? { tham_chieu_doi_ung_dau_xuat_khau: tcDauXk } : {}),
      };
    }
  }
  const timKeNhiemDangSong = (expiredDoc, maxDepth = 3) => {
    if (!expiredDoc) return [];
    const out = [];
    const visited = new Set([khoa(expiredDoc.so_hieu)]);
    const queue = [{ doc: expiredDoc, depth: 0 }];
    while (queue.length > 0) {
      const { doc: cur, depth } = queue.shift();
      if (depth >= maxDepth) continue;
      const ng = cur.quan_he_nguoc || {};
      const fb = suyQuanHeNguocTuGhiChu(cur, store);
      const edges = [
        ...(ng.bi_thay_the_boi || []).map((e) => e?.tu),
        ...(ng.bi_bai_bo_boi || []).map((e) => e?.tu),
        ...(fb.bi_thay_the_boi || []),
        ...(fb.bi_bai_bo_boi || []),
      ];
      for (const tuSh of edges) {
        const rk = khoa(tuSh);
        if (!rk || visited.has(rk)) continue;
        visited.add(rk);
        const rDoc = chonBanGhi(store.byKhoa.get(rk), rk);
        if (!rDoc || biChanMien(rDoc)) continue;
        const rTt = layTinhTrangMoc(rDoc);
        if (rTt === 'CON_HIEU_LUC' || rTt === 'HET_HIEU_LUC_MOT_PHAN') {
          out.push(rDoc);
        } else if (rTt === 'HET_HIEU_LUC') {
          queue.push({ doc: rDoc, depth: depth + 1 });
        }
      }
    }
    return out;
  };
  const phaHeLichSuMap = new Map();
  const successorBridgeScores = new Map();
  const ghiNhanPhaHeHetHieuLuc = (doc) => {
    if (!doc?.so_hieu || phaHeLichSuMap.has(doc.so_hieu)) return;
    const keNhiem = timKeNhiemDangSong(doc);
    phaHeLichSuMap.set(doc.so_hieu, {
      so_hieu: doc.so_hieu,
      ten: doc.ten || null,
      tinh_trang: layTinhTrangMoc(doc, doc.tinh_trang),
      hieu_luc_tu: doc.hieu_luc_tu || null,
      het_hieu_luc_tu: doc.het_hieu_luc_tu || null,
      bi_thay_the_boi: keNhiem.map((r) => r.so_hieu),
    });
  };

  // Helper gán ref sở hữu của chính trang wiki (ví dụ sources/107-2016-qh13.md -> 107/2016/QH13)
  const ownDocForSlug = (slug) =>
    store.bySlug.get(slug) || store.bySlug.get(String(slug || '').replace(/^sources\//, '')) || null;
  const ownSoHieuForSlug = (slug) => {
    const doc = ownDocForSlug(slug);
    return doc?.so_hieu ? [{ so_hieu: doc.so_hieu }] : [];
  };

  // 1. Tìm trên wiki-index (trang)
  const pageMatches = [];
  for (const trang of store.wikiIndex?.trang || []) {
    const ownDoc = ownDocForSlug(trang.slug);
    if (biChanMien(ownDoc)) continue;
    const ownRefs = ownDoc?.so_hieu ? [{ so_hieu: ownDoc.so_hieu }] : [];
    const mergedPageRefs = [...(trang.van_ban_lien_quan || []), ...ownRefs].filter((ref) => {
      const rk = khoa(ref?.so_hieu);
      const rDoc = rk ? chonBanGhi(store.byKhoa.get(rk), rk) : null;
      return !biChanMien(rDoc);
    });
    if (!khopNhanh(nhanh, mergedPageRefs, trang.tags, store)) continue;
    const ownHetUnpinned = Boolean(layTinhTrangMoc(ownDoc) === 'HET_HIEU_LUC' && !pinnedSet.has(khoa(ownDoc.so_hieu)));
    const blockInput = {
      tieuDe: trang.tieu_de,
      muc: trang.slug,
      noiDung: mergedPageRefs.map((v) => v.so_hieu).join(' '),
      tags: trang.tags,
      refs: mergedPageRefs,
      soHieuHits,
      canhBaoHieuLuc: (taiNgay ? ownHetUnpinned : (Boolean(trang.canh_bao_hieu_luc) || ownHetUnpinned)),
      loaiTrang: trang.loai_trang,
      confidence: trang.confidence,
      laStub: (trang.tags || []).includes('stub'),
    };
    let score = chamDiemKhoi(
      blockInput,
      qInfo,
      layPrepKhoi(trang, prepCache, blockInput),
    );
    if (score > 0 && canHaUuTienTrangWiki(ownDoc, mergedPageRefs, store, pinnedSet, qInfo, storeYear, taiNgay)) {
      score = haDiemChuaCoHieuLuc(score);
    }
    if (score > 0) {
      pageMatches.push({ trang, score });
    }
  }
  pageMatches.sort((a, b) => b.score - a.score);
  const pageScoreMap = new Map(pageMatches.map((m) => [m.trang.slug, m.score]));

  // 2. Tìm trên wiki-chunks
  const chunkCandidates = [];
  for (const chunk of store.wikiChunks?.chunks || []) {
    const parent = store.wikiTrangBySlug.get(chunk.slug);
    const ownDoc = ownDocForSlug(chunk.slug);
    if (biChanMien(ownDoc)) continue;
    const ownRefs = ownDoc?.so_hieu ? [{ so_hieu: ownDoc.so_hieu }] : [];
    const rawChunkRefs = [
      ...(Array.isArray(chunk.van_ban_lien_quan) && chunk.van_ban_lien_quan.length
        ? chunk.van_ban_lien_quan
        : parent?.van_ban_lien_quan || []),
      ...ownRefs,
    ];
    const effectiveRefs = rawChunkRefs.filter((ref) => {
      const rk = khoa(ref?.so_hieu);
      const rDoc = rk ? chonBanGhi(store.byKhoa.get(rk), rk) : null;
      return !biChanMien(rDoc);
    });
    if (chanThueNoiDiaHoaDon && !ownDoc && rawChunkRefs.length > 0 && effectiveRefs.length === 0) continue;
    if (!khopNhanh(nhanh, effectiveRefs, chunk.tags, store)) continue;

    const ownHetUnpinned = Boolean(ownDoc && layTinhTrangMoc(ownDoc) === 'HET_HIEU_LUC' && !pinnedSet.has(khoa(ownDoc.so_hieu)));
    const blockInput = {
      tieuDe: chunk.tieu_de,
      muc: chunk.muc,
      noiDung: chunk.noi_dung,
      tags: chunk.tags,
      refs: effectiveRefs,
      soHieuHits,
      canhBaoHieuLuc: (taiNgay ? ownHetUnpinned : (Boolean(chunk.canh_bao_hieu_luc) || ownHetUnpinned)),
      loaiTrang: chunk.loai_trang,
      confidence: chunk.confidence,
      laStub: (chunk.tags || []).includes('stub'),
    };
    const bm25Stat = bm25Scores.get(chunkIndexMap.get(chunk));
    const baseCham = chamDiemKhoi(
      blockInput,
      qInfo,
      layPrepKhoi(chunk, prepCache, blockInput),
    );
    const bm25Boost = bm25.N >= 25 && bm25Stat && (baseCham > 0 || bm25Stat.idfCov >= 0.45)
      ? Math.round((bm25Stat.score / maxBm25Query) * 45 * (0.4 + 0.6 * bm25Stat.idfCov))
      : 0;
    let score = baseCham + bm25Boost;
    if (score === 0) continue;
    const pageBonus = pageScoreMap.get(chunk.slug) ? Math.min(28, Math.round(pageScoreMap.get(chunk.slug) * 0.28)) : 0;
    score += pageBonus;

    // (D3.b) Cổng cứng chặn chunk nguồn HET_HIEU_LUC khỏi ket_qua + cầu nối kế nhiệm (gamma = 0.85 khi đạt độ phủ truy vấn đủ đặc hiệu; không thổi điểm từ VBHN hết hiệu lực)
    if (ownHetUnpinned) {
      ghiNhanPhaHeHetHieuLuc(ownDoc);
      const specBridgeOk = ownDoc.loai !== 'VAN_BAN_HOP_NHAT'
        && (bm25Stat?.idfCov || 0) >= 0.48
        && (baseCham >= 90 || (bm25Stat?.bigramIdfCov || 0) >= 0.20);
      if (specBridgeOk) {
        for (const succDoc of timKeNhiemDangSong(ownDoc)) {
          const sk = khoa(succDoc.so_hieu);
          const bridged = Math.round(score * 0.85);
          if (bridged > (successorBridgeScores.get(sk) || 0)) {
            successorBridgeScores.set(sk, bridged);
          }
        }
      }
      continue;
    }

    const refreshedRefs = lamMoiVanBanLienQuan(effectiveRefs, store, {
      pinnedSet,
      includeReplacements: true,
      taiNgay,
    });
    const haFuture = canHaUuTienTrangWiki(ownDoc, effectiveRefs, store, pinnedSet, qInfo, storeYear, taiNgay);
    if (!haFuture && !taiNgay && ownDoc?.so_hieu && layTinhTrangMoc(ownDoc) === 'CHUA_CO_HIEU_LUC') {
      allowFutureYearSet.add(khoa(ownDoc.so_hieu));
    }
    if (haFuture) {
      sapCoHieuLucPool.push({
        diem_phu_hop: score,
        _bm25Stat: bm25Stat || null,
        own_so_hieu: ownDoc?.so_hieu || null,
        loai: 'wiki_chunk',
        chunk_id: chunk.chunk_id,
        slug: chunk.slug,
        duong_dan: chunk.duong_dan,
        loai_trang: chunk.loai_trang,
        tieu_de: chunk.tieu_de,
        muc: chunk.muc,
        noi_dung: chunk.noi_dung,
        tinh_trang: layTinhTrangMoc(ownDoc, 'CHUA_CO_HIEU_LUC'),
        hieu_luc_tu: ownDoc?.hieu_luc_tu || null,
        tags: chunk.tags || [],
        confidence: chunk.confidence || null,
        canh_bao_hieu_luc: false,
        canh_bao: `Văn bản CHUA_CO_HIEU_LUC${ownDoc?.hieu_luc_tu ? ` (hiệu lực từ ${ownDoc.hieu_luc_tu})` : ''} — chỉ tham khảo chuẩn bị trước thời điểm có hiệu lực.`,
        van_ban_lien_quan: refreshedRefs,
      });
      score = haDiemChuaCoHieuLuc(score);
    }

    const vbHet = refreshedRefs.filter((v) => v.tinh_trang === 'HET_HIEU_LUC');
    const canhBaoChunkHieuLuc = taiNgay ? ownHetUnpinned : (Boolean(chunk.canh_bao_hieu_luc) || ownHetUnpinned);
    let canhBao = null;
    if (canhBaoChunkHieuLuc) {
      canhBao = `Cảnh báo hiệu lực: đoạn này dẫn văn bản hết hiệu lực (${vbHet.map((v) => v.so_hieu).join(', ') || 'kiểm tra sổ'}) mà chưa kèm ngữ cảnh lịch sử/thay thế; không dùng làm kết luận quy định hiện hành.`;
    } else if (vbHet.length > 0) {
      canhBao = `Lưu ý: đoạn có nhắc văn bản hết hiệu lực (${vbHet.map((v) => v.so_hieu).join(', ')}) trong ngữ cảnh lịch sử/thay thế; kiểm tra văn bản thay thế hoặc nguồn bậc A.`;
    }

    chunkCandidates.push({
      diem_phu_hop: score,
      _bm25Stat: bm25Stat || null,
      loai: 'wiki_chunk',
      chunk_id: chunk.chunk_id,
      slug: chunk.slug,
      duong_dan: chunk.duong_dan,
      loai_trang: chunk.loai_trang,
      tieu_de: chunk.tieu_de,
      muc: chunk.muc,
      noi_dung: chunk.noi_dung,
      tags: chunk.tags || [],
      confidence: chunk.confidence || null,
      canh_bao_hieu_luc: Boolean(canhBaoChunkHieuLuc),
      canh_bao: canhBao,
      van_ban_lien_quan: refreshedRefs,
    });
  }

  if (successorBridgeScores.size > 0) {
    for (const c of chunkCandidates) {
      const ownDoc = ownDocForSlug(c.slug);
      const ownK = ownDoc?.so_hieu ? khoa(ownDoc.so_hieu) : null;
      if (ownK && successorBridgeScores.has(ownK)) {
        c.diem_phu_hop += Math.round(successorBridgeScores.get(ownK) * 0.35);
      }
    }
  }

  chunkCandidates.sort((a, b) => b.diem_phu_hop - a.diem_phu_hop);

  const rawTopChunks = daDangHoaTheoDoPhuIdf(
    chunkCandidates,
    bm25,
    qSpec,
    (c) => c._bm25Stat,
    (c) => c.slug,
    Math.max(maxItems, 10),
    2,
  );
  const topWikiChunks = rawTopChunks.slice(0, maxItems);

  // Nếu có trang wiki-index khớp tiêu đề/tag mà chưa có chunk nào trong wikiSelected (vd trang có 0 chunks), đưa vào danh sách dự phòng
  const matchedChunkSlugs = new Set(chunkCandidates.map((c) => c.slug));
  for (const { trang, score } of pageMatches) {
    if (matchedChunkSlugs.has(trang.slug) || trang.so_chunks > 0) continue;
    const ownDoc = ownDocForSlug(trang.slug);
    if (ownDoc && layTinhTrangMoc(ownDoc) === 'HET_HIEU_LUC' && !pinnedSet.has(khoa(ownDoc.so_hieu))) {
      ghiNhanPhaHeHetHieuLuc(ownDoc);
      continue;
    }
    const mergedRefs = [...(trang.van_ban_lien_quan || []), ...ownSoHieuForSlug(trang.slug)].filter((ref) => {
      const rk = khoa(ref?.so_hieu);
      const rDoc = rk ? chonBanGhi(store.byKhoa.get(rk), rk) : null;
      return !biChanMien(rDoc);
    });
    const refreshedRefs = lamMoiVanBanLienQuan(mergedRefs, store, { pinnedSet, includeReplacements: true, taiNgay });
    topWikiChunks.push({
      diem_phu_hop: score,
      loai: 'wiki_index',
      chunk_id: null,
      slug: trang.slug,
      duong_dan: trang.duong_dan,
      loai_trang: trang.loai_trang,
      tieu_de: trang.tieu_de,
      muc: null,
      noi_dung: null,
      tags: trang.tags || [],
      confidence: trang.confidence || null,
      canh_bao_hieu_luc: Boolean(trang.canh_bao_hieu_luc),
      canh_bao: trang.canh_bao_hieu_luc
        ? 'Cảnh báo hiệu lực: trang wiki dẫn văn bản đã hết hiệu lực.'
        : null,
      van_ban_lien_quan: refreshedRefs,
    });
  }

  // Tập văn bản hiện hành ưu tiên từ top wiki + registry để dẫn hướng chọn điều khoản nguồn A chính xác
  const wikiPoolAll = [...rawTopChunks, ...chunkCandidates.filter((c) => !rawTopChunks.includes(c))];
  const wikiKetQua = topWikiChunks.slice(0, maxItems);
  const registryPoolLimit = Math.max(18, maxItems * 3);
  const registryHits = timTrongRegistry(store, qInfo, soHieuHits, { nhanh, limit: registryPoolLimit, storeYear, taiNgay, cauHoi })
    .filter((rh) => !biChanMien(rh.doc) && !biNhieuKhacMienShtt(rh.doc));

  const relevanceMap = new Map();
  const addRel = (soHieu, delta) => {
    const k = khoa(soHieu);
    if (!k) return;
    relevanceMap.set(k, (relevanceMap.get(k) || 0) + delta);
  };
  const secondaryRefStats = new Map();
  const addSecondaryRef = (soHieu, w) => {
    const k = khoa(soHieu);
    if (!k) return;
    const prev = secondaryRefStats.get(k) || { max: 0, count: 0 };
    if (w > prev.max) prev.max = w;
    prev.count += 1;
    secondaryRefStats.set(k, prev);
  };
  const docBm25Best = new Map();
  const docTermMap = new Map();
  const docClauseAgg = new Map();
  const addDocTerms = (k, termIterable) => {
    if (!k || !termIterable) return;
    let s = docTermMap.get(k);
    if (!s) {
      s = new Set();
      docTermMap.set(k, s);
    }
    for (const t of termIterable) s.add(t);
  };
  for (const [bIdx, st] of bm25Scores.entries()) {
    const meta = docMetaByIdx[bIdx];
    const k = meta?.so_hieu ? khoa(meta.so_hieu) : null;
    if (!k) continue;
    if (
      st.score >= Math.max(46, maxBm25Query * 0.20)
      && ((st.matchedUnigrams?.size || 0) >= 2 || st.bigramIdfCov >= 0.10)
      && (st.idfCov >= 0.18 || st.bigramIdfCov >= 0.10)
      && st.matchedTerms?.size
    ) {
      addDocTerms(k, st.matchedTerms);
    }
    if (
      st.score >= Math.max(30, maxBm25Query * 0.13)
      && ((st.matchedUnigrams?.size || 0) >= 2 || st.bigramIdfCov >= 0.06)
      && st.matchedTerms?.size
    ) {
      let agg = docClauseAgg.get(k);
      if (!agg) {
        agg = { topScores: [], bestScore: 0, unis: new Set(), terms: new Set(), hasBigram: false };
        docClauseAgg.set(k, agg);
      }
      agg.topScores.push(st.score);
      if (st.score > agg.bestScore) agg.bestScore = st.score;
      if (st.bigramIdfCov >= 0.06) agg.hasBigram = true;
      for (const u of st.matchedUnigrams || []) agg.unis.add(u);
      for (const t of st.matchedTerms) agg.terms.add(t);
    }
    const prev = docBm25Best.get(k);
    if (!prev || st.score > prev.score) {
      docBm25Best.set(k, st);
    }
  }
  const docClauseAggMeta = new Map();
  for (const [k, agg] of docClauseAgg.entries()) {
    if (agg.unis.size >= 3 && agg.hasBigram && agg.bestScore >= Math.max(36, maxBm25Query * 0.15)) {
      const sorted = agg.topScores.sort((a, b) => b - a);
      const aggScore = sorted[0] + (sorted[1] ? 0.55 * sorted[1] : 0) + (sorted[2] ? 0.25 * sorted[2] : 0);
      addDocTerms(k, agg.terms);
      docClauseAggMeta.set(k, {
        bestScore: agg.bestScore,
        aggScore,
        uniCount: agg.unis.size,
        hasBigram: agg.hasBigram,
      });
    }
  }

  for (const sk of soHieuHits) addRel(sk, 500);
  if (laShttBienGioiThuan && khungShttBienGioi) {
    for (const shttItem of [
      ...(khungShttBienGioi.van_ban_khung || []),
      ...(khungShttBienGioi.che_tai_vi_pham_shtt || []),
    ]) {
      const sh = shttItem?.so_hieu;
      if (!sh) continue;
      const dShtt = chonBanGhi(store.byKhoa.get(khoa(sh)), khoa(sh));
      if (!dShtt || (nhanh && !khopNhanh(nhanh, [{ so_hieu: dShtt.so_hieu }], dShtt.nhanh || [], store))) continue;
      addRel(dShtt.so_hieu, 65);
    }
  }
  const wikiSeedChunks = rawTopChunks.slice(0, Math.max(8, wikiKetQua.length));
  const maxWikiInitScore = wikiSeedChunks[0]?.diem_phu_hop || 0;
  const seenConceptRef = new Set();
  const seenParentRefFromSlug = new Set();
  for (let i = 0; i < Math.min(6, wikiSeedChunks.length); i += 1) {
    const item = wikiSeedChunks[i];
    const scoreRatio = maxWikiInitScore > 0 ? Math.min(1, item.diem_phu_hop / maxWikiInitScore) : 1;
    const scale = scoreRatio < 0.7 ? scoreRatio * scoreRatio : scoreRatio;
    const baseWeight = Math.max(10, 45 - i * 8);
    const weight = Math.max(4, Math.round(baseWeight * scale));
    const ownDoc = ownDocForSlug(item.slug);
    const ownK = ownDoc?.so_hieu ? khoa(ownDoc.so_hieu) : null;
    if (ownK) addRel(ownDoc.so_hieu, weight + Math.round(25 * scale));
    const structuralParents = ownDoc ? new Set([
      ...(ownDoc.quan_he?.huong_dan || []).map((e) => khoa(chuanCanh(e)?.so_hieu)).filter(Boolean),
      ...(ownDoc.quan_he?.sua_doi || []).map((e) => khoa(chuanCanh(e)?.so_hieu)).filter(Boolean),
    ]) : null;
    const otherRefs = (item.van_ban_lien_quan || []).filter((ref) => khoa(ref.so_hieu) !== ownK);
    const focalConceptBonus = !ownK && otherRefs.length <= 2 ? Math.round(15 * scale) : 0;
    const refWeight = otherRefs.length > 6
      ? Math.max(4, Math.round(weight * Math.min(1, 6 / otherRefs.length)))
      : weight;
    for (const ref of otherRefs) {
      const rk = khoa(ref.so_hieu);
      if (!rk) continue;
      if (ownK) {
        const slugParentKey = `${item.slug}::${rk}`;
        if (structuralParents?.has(rk) && !seenParentRefFromSlug.has(slugParentKey)) {
          seenParentRefFromSlug.add(slugParentKey);
          addRel(ref.so_hieu, Math.max(4, Math.round(refWeight * 0.8)));
        } else {
          addSecondaryRef(ref.so_hieu, refWeight);
        }
      } else {
        const slugRefKey = `${item.slug}::${rk}`;
        const mult = seenConceptRef.has(slugRefKey) ? 0.90 : 1.0;
        seenConceptRef.add(slugRefKey);
        addRel(ref.so_hieu, Math.max(2, Math.round((refWeight + focalConceptBonus) * mult)));
      }
      if (item._bm25Stat?.matchedTerms && !ownK) addDocTerms(rk, item._bm25Stat.matchedTerms);
    }
  }
  const applyRegistryBm25 = (rh, isTopSlot) => {
    const isHistAtDate = Boolean(taiNgay && rh.doc?.tinh_trang === 'HET_HIEU_LUC');
    const scoreGate = isTopSlot ? 68 : 64;
    const isStrongSparse = Boolean((rh._regOnlyActive || isHistAtDate) && rh.score >= scoreGate);
    const w = isStrongSparse
      ? (isHistAtDate
        ? Math.min(isTopSlot ? 145 : 108, Math.round(rh.score * (isTopSlot ? 0.96 : 0.74)))
        : Math.min(isTopSlot ? 92 : 64, Math.round(rh.score * (isTopSlot ? 0.60 : 0.44))))
      : (isTopSlot ? Math.min(26, Math.round(rh.score * 0.12)) : Math.min(14, Math.round(rh.score * 0.06)));
    addRel(rh.doc.so_hieu, w);
    if (rh._bm25Stat?.matchedTerms) {
      addDocTerms(rh.k, rh._bm25Stat.matchedTerms);
      if ((rh._regOnlyActive || isHistAtDate) || (!docBm25Best.has(rh.k) && rh.score >= 82)) {
        const regEquiv = Math.round((Math.min(130, rh.score) / 130) * Math.max(95, maxBm25Query));
        const prevBm = docBm25Best.get(rh.k);
        if (!prevBm || regEquiv > prevBm.score) {
          docBm25Best.set(rh.k, { ...rh._bm25Stat, score: regEquiv });
        }
      }
    }
  };
  for (const rh of registryHits.slice(0, 6)) applyRegistryBm25(rh, true);
  for (const rh of registryHits.slice(6)) applyRegistryBm25(rh, false);

  for (const [succK, bridgeScore] of successorBridgeScores.entries()) {
    const succDoc = chonBanGhi(store.byKhoa.get(succK), succK);
    if (succDoc && !biChanMien(succDoc)) {
      addRel(succDoc.so_hieu, Math.round(bridgeScore * 0.55));
    }
  }

  const preferredActiveSet = new Set(soHieuHits);
  for (const [succK] of successorBridgeScores.entries()) preferredActiveSet.add(succK);
  for (const [k] of [...relevanceMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
    const doc = chonBanGhi(store.byKhoa.get(k), k);
    if (
      doc &&
      layTinhTrangMoc(doc) !== 'HET_HIEU_LUC' &&
      !canHaUuTienChuaCoHieuLuc(doc.tinh_trang, doc.hieu_luc_tu, k, pinnedSet, qInfo, storeYear, taiNgay, doc, store)
    ) {
      preferredActiveSet.add(k);
    }
  }

  // 3. Tìm trên điều khoản NGUYEN_VAN_NGUON_A (đã lọc nhiễu)
  const canonicalShttDieuBoost = (kVb, dieuNum, khoanVal) => {
    if (!laShttBienGioiThuan) return 0;
    const dNum = Number(dieuNum);
    const kNum = khoanVal != null ? Number(khoanVal) : null;
    if (kVb === K_TT06 && dNum === 1 && kNum === 4) return 260;
    if (kVb === K_TT06 && dNum === 1 && (kNum === 3 || kNum === 6)) return 140;
    if (kVb === K_ND99 && dNum === 12 && coHoiCheTaiShtt) return 250;
    if (kVb === K_LHQ && (dNum === 73 || dNum === 74 || dNum === 76)) return 110;
    if (kVb === K_LSHTT && (dNum === 216 || dNum === 217)) return 110;
    if (kVb === K_TT13_2015 && (dNum === 6 || dNum === 9 || dNum === 10)) return 65;
    return 0;
  };
  const dkCandidates = [];
  for (const vb of store.dieuKhoan?.nguyen_van_nguon_a || []) {
    const kVb = khoa(vb.so_hieu);
    const docMeta = chonBanGhi(store.byKhoa.get(kVb), kVb);
    if (biChanMien(docMeta || vb)) continue;
    if (biNhieuKhacMienShtt(docMeta || vb)) continue;
    if (nhanh && !khopNhanh(nhanh, [{ so_hieu: vb.so_hieu }], docMeta?.nhanh || [], store)) continue;
    const vbTinhTrang = layTinhTrangMoc(docMeta, vb.tinh_trang || docMeta?.tinh_trang || null);
    const vbHieuLuc = vb.hieu_luc_tu || docMeta?.hieu_luc_tu || null;
    const haFuture = canHaUuTienChuaCoHieuLuc(vbTinhTrang, vbHieuLuc, kVb, pinnedSet, qInfo, storeYear, taiNgay, docMeta, store);
    if (!haFuture && !taiNgay && vbTinhTrang === 'CHUA_CO_HIEU_LUC') {
      allowFutureYearSet.add(kVb);
    }
    const unpinnedHet = Boolean(vbTinhTrang === 'HET_HIEU_LUC' && !pinnedSet.has(kVb));
    const isVbhn = Boolean(docMeta?.loai === 'VAN_BAN_HOP_NHAT');
    const tieuDeVb = `${vb.so_hieu} ${vb.ten || ''}`;
    const tagsVb = docMeta?.nhanh || [];
    const refsVb = [{ so_hieu: vb.so_hieu }];
    for (const dk of vb.dieu_khoan || []) {
      let prep = prepCache.get(dk);
      if (!prep) {
        const firstLine = String(dk.noi_dung || '').split(/\r?\n/)[0].slice(0, 140);
        prep = layPrepKhoi(dk, prepCache, {
          tieuDe: tieuDeVb,
          muc: `Điều ${dk.dieu}${dk.khoan ? ` khoản ${dk.khoan}` : ''}${dk.diem ? ` điểm ${dk.diem}` : ''} ${firstLine}`,
          noiDung: dk.noi_dung,
          tags: tagsVb,
          refs: refsVb,
        });
      }
      const bm25Stat = bm25Scores.get(dkaIndexMap.get(dk));
      const baseCham = chamDiemKhoi(
        {
          soHieuHits,
          preferredActiveSet,
          canhBaoHieuLuc: vbTinhTrang === 'HET_HIEU_LUC',
          loaiTrang: 'NGUYEN_VAN_NGUON_A',
          confidence: 'high',
        },
        qInfo,
        prep,
      );
      const bm25Boost = bm25.N >= 25 && bm25Stat && (baseCham > 0 || bm25Stat.idfCov >= 0.45)
        ? Math.round((bm25Stat.score / maxBm25Query) * 45 * (0.4 + 0.6 * bm25Stat.idfCov))
        : 0;
      const shttBoost = !unpinnedHet && !haFuture ? canonicalShttDieuBoost(kVb, dk.dieu, dk.khoan) : 0;
      let score = baseCham + bm25Boost + shttBoost;
      if (score === 0) continue;
      if (haFuture) {
        sapCoHieuLucPool.push({
          diem_phu_hop: score,
          _bm25Stat: bm25Stat || null,
          loai: 'dieu_khoan_nguon_a',
          tang_tin_cay: 'NGUYEN_VAN_NGUON_A',
          so_hieu: vb.so_hieu,
          slug: vb.slug,
          ten_van_ban: vb.ten || null,
          tinh_trang: vbTinhTrang || 'CHUA_CO_HIEU_LUC',
          hieu_luc_tu: vbHieuLuc || null,
          dieu: dk.dieu,
          khoan: dk.khoan ?? null,
          noi_dung: String(dk.noi_dung || '').slice(0, 600),
          nguon_a: vb.nguon_a || null,
          canh_bao: `Văn bản CHUA_CO_HIEU_LUC${vbHieuLuc ? ` (hiệu lực từ ${vbHieuLuc})` : ''} — chỉ tham khảo chuẩn bị trước thời điểm có hiệu lực.`,
          van_ban_lien_quan: [{ so_hieu: vb.so_hieu, tinh_trang: vbTinhTrang || 'CHUA_CO_HIEU_LUC', hieu_luc_tu: vbHieuLuc || null }],
        });
        score = haDiemChuaCoHieuLuc(score);
      }
      const notActiveDk = Boolean(
        vbTinhTrang === 'TAM_NGUNG_HIEU_LUC'
        || haFuture
        || unpinnedHet,
      );
      dkCandidates.push({
        diem_phu_hop: score,
        _bm25Stat: bm25Stat || null,
        _unpinnedHet: notActiveDk,
        _isVbhn: isVbhn,
        _ngay: vb.ngay_ban_hanh || docMeta?.ngay_ban_hanh || vb.hieu_luc_tu || docMeta?.hieu_luc_tu || '',
        loai: 'dieu_khoan_nguon_a',
        tang_tin_cay: 'NGUYEN_VAN_NGUON_A',
        nguyen_van_da_xac_minh: true,
        so_hieu: vb.so_hieu,
        slug: vb.slug || docMeta?.slug || null,
        ten_van_ban: vb.ten || null,
        tinh_trang: vbTinhTrang || null,
        ...(taiNgay ? { tinh_trang_tai_ngay: vbTinhTrang || null } : {}),
        hieu_luc_tu: vb.hieu_luc_tu || null,
        het_hieu_luc_tu: vb.het_hieu_luc_tu || null,
        nguon_a: vb.nguon_a || null,
        dieu: dk.dieu,
        khoan: dk.khoan ?? null,
        diem: dk.diem ?? null,
        ...(dk.phan ? { phan: dk.phan } : {}),
        noi_dung: dk.noi_dung,
        trang_pdf: dk.trang_pdf ?? null,
        sha256_pdf: dk.sha256_pdf ?? null,
        canh_bao:
          vbTinhTrang === 'HET_HIEU_LUC'
            ? `Lưu ý: điều khoản thuộc văn bản ${vb.so_hieu} đã HET_HIEU_LUC${taiNgay ? ` tại ngày ${taiNgay}` : ''}.`
            : vbTinhTrang === 'TAM_NGUNG_HIEU_LUC'
              ? `Lưu ý: điều khoản thuộc văn bản ${vb.so_hieu} đang TAM_NGUNG_HIEU_LUC${taiNgay ? ` tại ngày ${taiNgay}` : ''}.`
              : vbTinhTrang === 'CHUA_CO_HIEU_LUC'
                ? `Lưu ý: điều khoản thuộc văn bản ${vb.so_hieu} CHUA_CO_HIEU_LUC${taiNgay ? ` tại ngày ${taiNgay}` : ''}.`
                : null,
      });
    }
  }
  const uuTienTrangThaiDk = (tt) =>
    tt === 'CON_HIEU_LUC' ? 3 : tt === 'HET_HIEU_LUC_MOT_PHAN' ? 2 : 0;
  const soSanhDk = (a, b) =>
    Number(Boolean(a._unpinnedHet)) - Number(Boolean(b._unpinnedHet)) ||
    b.diem_phu_hop - a.diem_phu_hop ||
    uuTienTrangThaiDk(b.tinh_trang) - uuTienTrangThaiDk(a.tinh_trang) ||
    Number(Boolean(a._isVbhn)) - Number(Boolean(b._isVbhn)) ||
    String(b._ngay || '').localeCompare(String(a._ngay || '')) ||
    String(a.so_hieu || '').localeCompare(String(b.so_hieu || ''));
  dkCandidates.sort(soSanhDk);
  // Lọc trùng VBHN + đa dạng hóa theo độ phủ thuật ngữ IDF (tối đa 2 điều khoản/văn bản)
  const dkDedup = [];
  const seenDkContent = new Set();
  for (const item of dkCandidates) {
    const contentKey = `${item.dieu ?? ''}|${chuanHoaVanBan(String(item.noi_dung || '').slice(0, 80))}`;
    if (item._isVbhn && seenDkContent.has(contentKey)) continue;
    seenDkContent.add(contentKey);
    dkDedup.push(item);
  }
  // Đa dạng hóa 1 điều khoản đại diện mạnh nhất mỗi văn bản khi có >= 5 văn bản khác nhau đạt điểm cao (giúp top 5 phủ đủ đa trụ cột)
  const highDistinctVb = new Set(
    dkDedup.filter((d) => !d._unpinnedHet && d.diem_phu_hop >= 95).map((d) => khoa(d.so_hieu)),
  );
  const maxPerDocDk = (pinnedSet.size === 0 && highDistinctVb.size >= 5) ? 1 : 2;
  const dkSelected = daDangHoaTheoDoPhuIdf(
    dkDedup,
    bm25,
    qSpec,
    (d) => d._bm25Stat,
    (d) => khoa(d.so_hieu),
    Math.max(Math.min(5, maxItems), 12),
    maxPerDocDk,
  );
  const dkActiveEligible = dkSelected.some((d) => !d._unpinnedHet && d.diem_phu_hop >= 55);
  const normGraph = layNormGraphKho(store);
  const chuTheChuan = ctCheck.giaTri;
  const dkSelectedFiltered = [];
  for (const d of dkSelected) {
    if (dkActiveEligible && d._unpinnedHet) {
      if (d.tinh_trang === 'HET_HIEU_LUC') {
        const docHet = chonBanGhi(store.byKhoa.get(khoa(d.so_hieu)), khoa(d.so_hieu));
        ghiNhanPhaHeHetHieuLuc(docHet);
      }
      continue;
    }
    if (chuTheChuan !== 'CA_NHAN' && d.slug && d.dieu != null && normGraph) {
      const ruleDoc = normGraph.layQuyTacHeSoVanBan(d.slug);
      if (ruleDoc?.exceptions?.indiv_only_dieu?.includes(Number(d.dieu))) {
        continue;
      }
    }
    dkSelectedFiltered.push(d);
  }
  const topDieuKhoan = dkSelectedFiltered
    .slice(0, Math.min(5, maxItems))
    .map(({ _ngay, _unpinnedHet, _isVbhn, _bm25Stat, ...rest }) => rest);

  // 4. Tìm mở rộng tầng TOM_TAT_NHAP khi NGUYEN_VAN_NGUON_A ít hoặc thiếu cho văn bản đích danh (tách mảng riêng!)
  const dkTomTatCandidates = [];
  const pinMissingDka = soHieuHits.some((sk) => !store.dkNguonAByKhoa.has(sk) && store.dkTomTatByKhoa.has(sk));
  if (topDieuKhoan.length < 3 || pinMissingDka) {
    for (const vb of store.dieuKhoan?.tom_tat_nhap || []) {
      const kVb = khoa(vb.so_hieu);
      if (!kVb) continue;
      const docMeta = chonBanGhi(store.byKhoa.get(kVb), kVb);
      if (biChanMien(docMeta || vb)) continue;
      if (biNhieuKhacMienShtt(docMeta || vb)) continue;
      if (nhanh && !khopNhanh(nhanh, [{ so_hieu: vb.so_hieu }], docMeta?.nhanh || [], store)) continue;
      const vbTinhTrang = layTinhTrangMoc(docMeta, vb.tinh_trang || docMeta?.tinh_trang || null);
      const vbHieuLuc = vb.hieu_luc_tu || docMeta?.hieu_luc_tu || null;
      const haFuture = canHaUuTienChuaCoHieuLuc(vbTinhTrang, vbHieuLuc, kVb, pinnedSet, qInfo, storeYear, taiNgay, docMeta, store);
      const unpinnedHetTt = Boolean(vbTinhTrang === 'HET_HIEU_LUC' && !pinnedSet.has(kVb));
      const tieuDeTt = `${vb.so_hieu || vb.slug} ${docMeta?.ten || ''}`;
      const tagsTt = docMeta?.nhanh || [];
      const refsTt = vb.so_hieu ? [{ so_hieu: vb.so_hieu }] : [];
      for (const dk of vb.dieu_khoan || []) {
        let prep = prepCache.get(dk);
        if (!prep) {
          const text = `${dk.dieu || ''} ${dk.ten || ''} ${dk.tom_tat || ''} ${(dk.nghia_vu_xnk || []).join(' ')}`;
          prep = layPrepKhoi(dk, prepCache, {
            tieuDe: tieuDeTt,
            muc: `${dk.dieu || ''} ${dk.ten || ''}`,
            noiDung: text,
            tags: tagsTt,
            refs: refsTt,
          });
        }
        let score = chamDiemKhoi(
          {
            soHieuHits,
            preferredActiveSet,
            canhBaoHieuLuc: vbTinhTrang === 'HET_HIEU_LUC',
            loaiTrang: 'NGUYEN_VAN_NGUON_A',
            confidence: 'medium',
          },
          qInfo,
          prep,
        );
        if (score === 0) continue;
        if (haFuture) score = haDiemChuaCoHieuLuc(score);
        dkTomTatCandidates.push({
          diem_phu_hop: score,
          _unpinnedHet: unpinnedHetTt,
          _isVbhn: false,
          _ngay: vb.ngay_ban_hanh || docMeta?.ngay_ban_hanh || vb.hieu_luc_tu || docMeta?.hieu_luc_tu || '',
          loai: 'dieu_khoan_tom_tat_nhap',
          tang_tin_cay: 'TOM_TAT_NHAP',
          da_soat: false,
          so_hieu: vb.so_hieu || null,
          slug: vb.slug || null,
          tinh_trang: vbTinhTrang,
          ...(taiNgay ? { tinh_trang_tai_ngay: vbTinhTrang } : {}),
          nguon_a: vb.nguon_a || null,
          dieu: dk.dieu ?? null,
          ten: dk.ten ?? null,
          tom_tat: dk.tom_tat ?? null,
          nghia_vu_xnk: Array.isArray(dk.nghia_vu_xnk) ? dk.nghia_vu_xnk : [],
          canh_bao: CANH_BAO_TOM_TAT_NHAP,
        });
      }
    }
    dkTomTatCandidates.sort(soSanhDk);
  }
  const topDieuKhoanNhap = dkTomTatCandidates
    .slice(0, Math.min(3, maxItems))
    .map(({ _ngay, _unpinnedHet, _isVbhn, ...rest }) => rest);

  // Gom văn bản liên quan: ghim số hiệu hỏi đích danh -> wiki chunks -> điều khoản nguồn A -> registry hits
  const maxWikiScore = wikiKetQua[0]?.diem_phu_hop || 0;
  const maxDkScore = topDieuKhoan[0]?.diem_phu_hop || 0;
  const rawRefs = [];
  for (const sk of soHieuHits) {
    const doc = chonBanGhi(store.byKhoa.get(sk), sk);
    if (doc) rawRefs.push({ so_hieu: doc.so_hieu, _meta: { khopTrucTiep: true, bonus: 300 } });
  }
  for (const succK of successorBridgeScores.keys()) {
    const succDoc = chonBanGhi(store.byKhoa.get(succK), succK);
    if (succDoc && !biChanMien(succDoc)) {
      rawRefs.push({ so_hieu: succDoc.so_hieu, _meta: { bonus: 40 } });
    }
  }
  for (const item of wikiKetQua) {
    const ownDoc = ownDocForSlug(item.slug);
    if (ownDoc?.so_hieu && !laTbTchq(ownDoc)) rawRefs.push({ so_hieu: ownDoc.so_hieu });
    if (Array.isArray(item.van_ban_lien_quan)) rawRefs.push(...item.van_ban_lien_quan);
  }
  // Bổ sung tham chiếu từ các chunk wiki đạt ngưỡng cao (tránh rơi VB khi limit=5 cắt bớt ket_qua)
  const wikiExtraLimit = Math.max(maxItems, 24);
  const wikiExtraMinScore = Math.max(80, Math.round(maxWikiScore * 0.36));
  const seenOwnExtra = new Set();
  for (let i = wikiKetQua.length; i < Math.min(wikiPoolAll.length, wikiExtraLimit); i += 1) {
    const item = wikiPoolAll[i];
    if (item.diem_phu_hop < wikiExtraMinScore) break;
    const ownDoc = ownDocForSlug(item.slug);
    const ownK = ownDoc?.so_hieu ? khoa(ownDoc.so_hieu) : null;
    if (ownDoc?.so_hieu && !laTbTchq(ownDoc) && !seenOwnExtra.has(ownK)) {
      seenOwnExtra.add(ownK);
      const ownTt = layTinhTrangMoc(ownDoc);
      if (ownTt === 'CON_HIEU_LUC' || ownTt === 'HET_HIEU_LUC_MOT_PHAN' || (!taiNgay && allowFutureYearSet.has(ownK))) {
        rawRefs.push({ so_hieu: ownDoc.so_hieu });
        addRel(ownDoc.so_hieu, Math.max(14, Math.round(28 * (item.diem_phu_hop / Math.max(1, maxWikiScore)))));
      }
    }
    const otherRefs = (item.van_ban_lien_quan || []).filter((ref) => khoa(ref.so_hieu) !== ownK);
    const refWeight = otherRefs.length > 6
      ? Math.max(3, Math.round(6 * Math.min(1, 6 / otherRefs.length)))
      : 6;
    for (const ref of otherRefs) {
      rawRefs.push(ref);
      const rk = khoa(ref.so_hieu);
      if (!rk) continue;
      if (ownK) {
        addSecondaryRef(ref.so_hieu, refWeight);
      } else {
        const slugRefKey = `${item.slug}::${rk}`;
        const mult = seenConceptRef.has(slugRefKey) ? 0.35 : 1.0;
        seenConceptRef.add(slugRefKey);
        addRel(ref.so_hieu, Math.max(2, Math.round(refWeight * mult)));
      }
    }
  }
  // Cộng tham chiếu phụ từ trang sources/* với trần bão hòa (chống lạm phát VB khung chung 38/2015, 08/2015)
  for (const [rk, stRef] of secondaryRefStats.entries()) {
    const cappedSec = Math.min(50, stRef.max + Math.min(12, Math.max(0, stRef.count - 1) * 4));
    relevanceMap.set(rk, (relevanceMap.get(rk) || 0) + cappedSec);
  }
  const dkRelDenom = Math.max(240, Math.round(maxWikiScore * 0.75));
  for (let i = 0; i < topDieuKhoan.length; i += 1) {
    const dk = topDieuKhoan[i];
    if (dk.so_hieu) rawRefs.push({ so_hieu: dk.so_hieu });
    const baseDkWeight = Math.max(25, 65 - i * 8) + (dk.diem_phu_hop >= maxDkScore * 0.85 && dk.diem_phu_hop >= 240 ? 10 : 0);
    const ratio = Math.min(1, dk.diem_phu_hop / dkRelDenom);
    const dkWeight = Math.max(12, Math.round(baseDkWeight * (ratio < 1 ? ratio * ratio : 1)));
    addRel(dk.so_hieu, dkWeight);
  }
  // Bổ sung VB có điều khoản NGUYEN_VAN_NGUON_A đạt ngưỡng cao ngoài top 5
  const dkExtraMinScore = Math.max(90, Math.round(maxDkScore * 0.42));
  const seenDkExtra = new Set(topDieuKhoan.map((d) => khoa(d.so_hieu)));
  for (let i = 0; i < Math.min(dkSelected.length, 28); i += 1) {
    const dk = dkSelected[i];
    if (dk.diem_phu_hop < dkExtraMinScore) break;
    const kDk = khoa(dk.so_hieu);
    if (!kDk || seenDkExtra.has(kDk)) continue;
    seenDkExtra.add(kDk);
    rawRefs.push({ so_hieu: dk.so_hieu });
    addRel(dk.so_hieu, dk.diem_phu_hop >= maxDkScore * 0.85 ? 24 : 16);
    const dkDoc = chonBanGhi(store.byKhoa.get(kDk), kDk);
    const dkDocTt = layTinhTrangMoc(dkDoc);
    if (dkDoc && (dkDocTt === 'CON_HIEU_LUC' || dkDocTt === 'HET_HIEU_LUC_MOT_PHAN')) {
      for (const sd of dkDoc.quan_he_nguoc?.bi_sua_doi_boi || []) {
        const sdK = khoa(sd?.tu);
        if (!sdK) continue;
        const sdDoc = chonBanGhi(store.byKhoa.get(sdK), sdK);
        const sdDocTt = layTinhTrangMoc(sdDoc);
        if (sdDoc && (sdDocTt === 'CON_HIEU_LUC' || sdDocTt === 'HET_HIEU_LUC_MOT_PHAN')) {
          rawRefs.push({ so_hieu: sdDoc.so_hieu });
          addRel(sdDoc.so_hieu, 10);
        }
      }
    }
  }
  // Cứu ứng viên văn bản còn hiệu lực đạt BM25 cao (tránh rơi vế 2 đa bộ ngành ngoài giới hạn limit chunk)
  if (bm25.N >= 25 && maxBm25Query > 0 && docBm25Best.size > 0) {
    const bm25Candidates = [];
    for (const [kBm, stBm] of docBm25Best.entries()) {
      const aggMeta = docClauseAggMeta.get(kBm);
      const passSingle = stBm.score >= Math.max(54, maxBm25Query * 0.20) && (stBm.idfCov >= 0.18 || stBm.bigramIdfCov >= 0.10);
      const passMultiClause = Boolean(aggMeta && aggMeta.uniCount >= 4 && aggMeta.hasBigram && aggMeta.bestScore >= Math.max(42, maxBm25Query * 0.16));
      if (!passSingle && !passMultiClause) continue;
      const bDoc = chonBanGhi(store.byKhoa.get(kBm), kBm);
      if (!bDoc || laTbTchq(bDoc)) continue;
      if (nhanh && !khopNhanh(nhanh, [{ so_hieu: bDoc.so_hieu }], bDoc.nhanh || [], store)) continue;
      const bTt = layTinhTrangMoc(bDoc);
      const allowFuture = !taiNgay && bTt === 'CHUA_CO_HIEU_LUC'
        && !canHaUuTienChuaCoHieuLuc(bDoc.tinh_trang, bDoc.hieu_luc_tu, kBm, pinnedSet, qInfo, storeYear, taiNgay, bDoc, store);
      if (bTt !== 'CON_HIEU_LUC' && bTt !== 'HET_HIEU_LUC_MOT_PHAN' && !allowFuture) continue;
      if (allowFuture) allowFutureYearSet.add(kBm);
      const effScore = passSingle ? stBm.score : Math.max(stBm.score, aggMeta?.aggScore || 0);
      bm25Candidates.push({ kBm, bDoc, stBm, effScore, passSingle, rankScore: effScore * (0.55 + 0.45 * stBm.idfCov) });
    }
    bm25Candidates.sort((a, b) => b.rankScore - a.rankScore);
    for (const bc of bm25Candidates.slice(0, 48)) {
      rawRefs.push({ so_hieu: bc.bDoc.so_hieu });
      const bmRatio = Math.min(1, bc.effScore / maxBm25Query);
      const highCoherence = bc.passSingle && (
        (bmRatio >= 0.60 && bc.stBm.idfCov >= 0.44 && bc.stBm.bigramIdfCov >= 0.20)
        || (bmRatio >= 0.65 && bc.stBm.idfCov >= 0.28 && bc.stBm.bigramIdfCov >= 0.28)
      );
      const bmRel = highCoherence
        ? Math.max(45, Math.min(140, Math.round(bmRatio * 145 * (0.45 + 0.55 * bc.stBm.idfCov))))
        : Math.max(20, Math.min(72, Math.round(bmRatio * 66 * (0.5 + 0.5 * bc.stBm.idfCov))));
      if ((relevanceMap.get(bc.kBm) || 0) < bmRel) {
        relevanceMap.set(bc.kBm, bmRel);
      }
    }
  }
  for (const rh of registryHits) {
    rawRefs.push({ so_hieu: rh.doc.so_hieu });
  }

  // Khi tra cứu tại mốc lịch sử `taiNgay`, truy ngược các văn bản thay thế/bãi bỏ/sửa đổi tương lai (CHUA_CO_HIEU_LUC tại mốc)
  // khớp cao trong kho hiện đại (hoặc bị chặn trong HippoPPR) về văn bản tiền nhiệm ĐANG CÒN HIỆU LỰC tại `taiNgay`.
  const histPredTerms = new Map();
  const truyNguocTienNhiemTaiNgay = (fDoc, ratio, bmStat) => {
    if (!taiNgay || !fDoc || layTinhTrangMoc(fDoc) !== 'CHUA_CO_HIEU_LUC') return;
    const currentTopRel = Math.max(80, [...relevanceMap.values()].sort((a, b) => b - a)[0] || 80);
    const visitedPred = new Set([khoa(fDoc.so_hieu)]);
    const predQueue = [{ doc: fDoc, depth: 0, viaKind: 'thay_the' }];
    while (predQueue.length > 0) {
      const cur = predQueue.shift();
      if (cur.depth >= 2) continue;
      for (const qhKind of ['thay_the', 'bai_bo', 'sua_doi']) {
        for (const rawEdge of cur.doc.quan_he?.[qhKind] || []) {
          const cEdge = chuanCanh(rawEdge);
          const pk = cEdge ? khoa(cEdge.so_hieu) : null;
          if (!pk || visitedPred.has(pk)) continue;
          visitedPred.add(pk);
          const pDoc = chonBanGhi(store.byKhoa.get(pk), pk);
          if (!pDoc || laTbTchq(pDoc)) continue;
          if (nhanh && !khopNhanh(nhanh, [{ so_hieu: pDoc.so_hieu }], pDoc.nhanh || [], store)) continue;
          const pTt = layTinhTrangMoc(pDoc);
          if (pTt === 'CON_HIEU_LUC' || pTt === 'HET_HIEU_LUC_MOT_PHAN') {
            const effKind = cur.depth === 0 ? qhKind : cur.viaKind;
            const isReplace = effKind === 'thay_the' || effKind === 'bai_bo';
            const hasWikiDka = Boolean(
              pDoc.slug && store.wikiTrangBySlug.has(pDoc.slug) && store.dkNguonAByKhoa.has(pk),
            );
            const transferFactor = isReplace ? (hasWikiDka ? 0.72 : 0.96) : (hasWikiDka ? 0.45 : 0.68);
            const transferredRel = Math.max(45, Math.round(currentTopRel * ratio * transferFactor));
            rawRefs.push({ so_hieu: pDoc.so_hieu });
            if ((relevanceMap.get(pk) || 0) < transferredRel) {
              relevanceMap.set(pk, transferredRel);
            }
            if (bmStat?.matchedTerms) {
              let termSet = histPredTerms.get(pk);
              if (!termSet) {
                termSet = new Set();
                histPredTerms.set(pk, termSet);
              }
              for (const t of bmStat.matchedTerms) termSet.add(t);
              addDocTerms(pk, bmStat.matchedTerms);
              if (!docBm25Best.has(pk) || bmStat.score > docBm25Best.get(pk).score) {
                docBm25Best.set(pk, bmStat);
              }
            }
          } else if (pTt === 'CHUA_CO_HIEU_LUC' || pTt === 'HET_HIEU_LUC') {
            predQueue.push({ doc: pDoc, depth: cur.depth + 1, viaKind: cur.depth === 0 ? qhKind : cur.viaKind });
          }
        }
      }
    }
  };
  if (taiNgay && sapCoHieuLucPool.length > 0) {
    const preMaxActive = Math.max(maxWikiScore, maxDkScore);
    const futureThreshold = Math.max(70, Math.round(preMaxActive * 0.45));
    const sortedFuture = [...sapCoHieuLucPool]
      .filter((item) => item.diem_phu_hop >= futureThreshold)
      .sort((a, b) => b.diem_phu_hop - a.diem_phu_hop)
      .slice(0, 16);
    for (const sc of sortedFuture) {
      const fSo = sc.own_so_hieu || sc.so_hieu || sc.van_ban_lien_quan?.[0]?.so_hieu;
      const fDoc = fSo ? chonBanGhi(store.byKhoa.get(khoa(fSo)), khoa(fSo)) : ownDocForSlug(sc.slug);
      const ratio = preMaxActive > 0 ? Math.min(1.15, sc.diem_phu_hop / preMaxActive) : 0.8;
      truyNguocTienNhiemTaiNgay(fDoc, ratio, sc._bm25Stat);
    }
  }

  // Liên kết chuỗi sửa đổi/hướng dẫn còn hiệu lực từ các văn bản top CON_HIEU_LUC có điểm liên quan cao nhất (tối đa 3 bước cho cạnh sửa đổi)
  const topActiveSeeds = [...relevanceMap.entries()]
    .map(([k, rel]) => ({ k, rel, doc: chonBanGhi(store.byKhoa.get(k), k) }))
    .filter((x) => {
      if (!x.doc) return false;
      const tt = layTinhTrangMoc(x.doc);
      return tt === 'CON_HIEU_LUC' || tt === 'HET_HIEU_LUC_MOT_PHAN';
    })
    .sort((a, b) => b.rel - a.rel)
    .slice(0, 14);
  const maxTopRel = topActiveSeeds[0]?.rel || 0;
  if (maxTopRel > 1) {
    const queryMatchTerms = [...new Set([...(qInfo.specificTokens || []), ...(qInfo.expandedTokens || [])])];
    const bfsQueue = topActiveSeeds.map((s) => ({ ...s, depth: 0 }));
    const visitedSeeds = new Set(topActiveSeeds.map((s) => s.k));
    while (bfsQueue.length > 0) {
      const seed = bfsQueue.shift();
      const seedMainBranches = new Set(
        (seed.doc.nhanh || []).map((n) => String(n).split('/')[0]).filter(Boolean),
      );
      const qhn = seed.doc.quan_he_nguoc || {};
      const qh = seed.doc.quan_he || {};
      const relCandidates = [
        ...(qhn.bi_sua_doi_boi || []).map((e) => ({ so: e?.tu, kind: 'sua_doi' })),
        ...(qh.sua_doi || []).map((e) => ({ so: chuanCanh(e)?.so_hieu, kind: 'sua_doi' })),
        ...(qhn.duoc_huong_dan_boi || []).map((e) => ({ so: e?.tu, kind: 'huong_dan_in' })),
        ...(qh.huong_dan || []).map((e) => ({ so: chuanCanh(e)?.so_hieu, kind: 'huong_dan_out' })),
        // Liên kết bãi bỏ một phần còn hiệu lực (chỉ giữ target CON_HIEU_LUC / HET_HIEU_LUC_MOT_PHAN cùng phạm vi)
        ...(qh.bai_bo || [])
          .map((e) => chuanCanh(e))
          .filter((c) => c?.pham_vi)
          .map((c) => ({ so: c.so_hieu, kind: 'bai_bo_phan' })),
      ];
      // Bổ sung nghị định/văn bản hướng dẫn thi hành trực tiếp văn bản gốc trong cùng nhánh chính (khi YAML thiếu cạnh hướng dẫn)
      if (seed.depth === 0 && (seed.doc.loai === 'LUAT' || seed.doc.loai === 'NGHI_DINH')) {
        const seedTenNorm = chuanHoaVanBan(seed.doc.ten);
        if (seedTenNorm.length >= 10) {
          for (const d of store.registry?.van_ban || []) {
            if (!d?.so_hieu || laTbTchq(d)) continue;
            const dTt = layTinhTrangMoc(d);
            if (dTt !== 'CON_HIEU_LUC' && dTt !== 'HET_HIEU_LUC_MOT_PHAN') continue;
            const dTenNorm = chuanHoaVanBan(d.ten);
            if (!dTenNorm.includes(seedTenNorm)) continue;
            if (!/(?:huong dan thi hanh|quy dinh chi tiet)/.test(dTenNorm)) continue;
            if ((d.nhanh || []).some((n) => (seed.doc.nhanh || []).includes(n))) {
              relCandidates.push({ so: d.so_hieu, kind: 'huong_dan_in' });
            }
          }
        }
      }
      if (seed.depth === 0 && (seed.doc.loai === 'THONG_TU' || seed.doc.loai === 'QUYET_DINH')) {
        for (const pk of layChaHuongDanTuTen(seed.doc, store)) {
          const pDoc = chonBanGhi(store.byKhoa.get(pk), pk);
          if (pDoc) relCandidates.push({ so: pDoc.so_hieu, kind: 'huong_dan_out' });
        }
      }
      for (const { so, kind } of relCandidates) {
        const relK = khoa(so);
        if (!relK) continue;
        const relDoc = chonBanGhi(store.byKhoa.get(relK), relK);
        if (!relDoc) continue;
        const relTt = layTinhTrangMoc(relDoc);
        if (relTt !== 'CON_HIEU_LUC' && relTt !== 'HET_HIEU_LUC_MOT_PHAN') continue;
        if (nhanh && !khopNhanh(nhanh, [{ so_hieu: relDoc.so_hieu }], relDoc.nhanh || [], store)) continue;
        const relHay = chuanHoaVanBan(
          `${relDoc.so_hieu} ${relDoc.ten || ''} ${(relDoc.nhanh || []).join(' ')} ${relDoc.ghi_chu || ''}`,
        );
        const relWords = new Set(relHay.split(/[^a-z0-9]+/).filter(Boolean));
        const matchesSpec = queryMatchTerms.some(
          (t) => relWords.has(t) || (t.length >= 5 && relHay.includes(t)),
        );
        const sameMainBranch = (relDoc.nhanh || []).some((n) =>
          seedMainBranches.has(String(n).split('/')[0]),
        );
        const sameExactBranch = (relDoc.nhanh || []).some((n) => (seed.doc.nhanh || []).includes(n));
        let okRel = false;
        if (seed.depth === 0) {
          if (kind === 'sua_doi' || kind === 'huong_dan_out') {
            okRel = matchesSpec || sameMainBranch;
          } else if (kind === 'bai_bo_phan') {
            okRel = sameExactBranch || (sameMainBranch && matchesSpec);
          } else {
            okRel = matchesSpec || (sameMainBranch && sameExactBranch);
          }
        } else if (seed.depth === 1) {
          okRel =
            kind === 'sua_doi' || kind === 'huong_dan_out'
              ? sameMainBranch
              : (sameMainBranch && sameExactBranch);
        } else {
          // Bước 3 chỉ theo cạnh sửa đổi trực tiếp trong cùng nhánh chính (vd 121/2025 -> 38/2015 -> 08/2015 -> 167/2025)
          okRel = kind === 'sua_doi' && sameMainBranch;
        }
        if (!okRel) continue;
        rawRefs.push({ so_hieu: relDoc.so_hieu });
        const existingRel = relevanceMap.get(relK) || 0;
        const taxExemptionBfs = Boolean(
          seed.depth === 0
          && seed.doc.loai === 'LUAT'
          && kind === 'huong_dan_in'
          && laYeuCauMienGiamHoanThueXnk(qInfo.norm, true)
          && (relDoc.nhanh || []).includes('thue/mien-giam-hoan'),
        );
        const decay = taxExemptionBfs ? 0.68 : (seed.depth === 0 ? 0.38 : seed.depth === 1 ? 0.55 : 0.6);
        const cap = Math.max(1, maxTopRel - 1 - seed.depth);
        const linkedBonus = Math.min(Math.max(6, Math.round(seed.rel * decay)), cap);
        if (existingRel < linkedBonus) {
          relevanceMap.set(relK, linkedBonus);
        }
        if (seed.depth < 2 && !visitedSeeds.has(relK)) {
          visitedSeeds.add(relK);
          bfsQueue.push({ k: relK, rel: Math.max(existingRel, linkedBonus), doc: relDoc, depth: seed.depth + 1 });
        }
      }
    }
  }

  // Lọc tuyến 2 (văn bản sắp có hiệu lực CHUA_CO_HIEU_LUC đạt độ khớp cao; dùng ngưỡng không bị thổi phồng bởi bản ghi ghim số hiệu)
  const maxActiveScore = Math.max(maxWikiScore, maxDkScore);
  const maxUnpinnedWiki = wikiKetQua.reduce((mx, c) => {
    const kOwn = khoa(ownDocForSlug(c.slug)?.so_hieu);
    return (kOwn && pinnedSet.has(kOwn)) ? mx : Math.max(mx, c.diem_phu_hop || 0);
  }, 0);
  const maxUnpinnedDk = dkCandidates.reduce((mx, c) => {
    const kDk = khoa(c.so_hieu);
    return (kDk && pinnedSet.has(kDk)) ? mx : Math.max(mx, c.diem_phu_hop || 0);
  }, 0);
  const refUpcomingScore = Math.max(maxUnpinnedWiki, maxUnpinnedDk) || Math.min(maxActiveScore, 360);
  const sapDocCounts = new Map();
  const sapCoHieuLuc = [];
  for (const item of [...sapCoHieuLucPool]
    .filter((it) => it.diem_phu_hop >= Math.max(70, Math.round(refUpcomingScore * 0.56)))
    .sort((a, b) => b.diem_phu_hop - a.diem_phu_hop)) {
    const key = khoa(item.own_so_hieu || item.so_hieu || item.van_ban_lien_quan?.[0]?.so_hieu || item.slug);
    const cnt = sapDocCounts.get(key) || 0;
    if (key && cnt >= 2) continue;
    if (key) sapDocCounts.set(key, cnt + 1);
    const { _bm25Stat, own_so_hieu, ...rest } = item;
    sapCoHieuLuc.push(rest);
    if (sapCoHieuLuc.length >= Math.min(4, maxItems)) break;
  }
  for (const sc of sapCoHieuLuc) {
    for (const ref of sc.van_ban_lien_quan || []) {
      rawRefs.push(ref);
      addRel(ref.so_hieu, 2);
    }
  }

  // Chặng 1 + Chặng 3: Tìm kiếm Thực thể 3 Tầng + Truy hồi Hải mã Personalized PageRank 2 hướng (`hippo-ppr@1`)
  let ketQuaThucThe3Tang = null;
  let ketQuaHippoPpr = null;
  if (store.chiMucThucThe3Tang && qInfo.norm) {
    ketQuaThucThe3Tang = timThucThe3Tang(store.chiMucThucThe3Tang, cauHoi, { limit: 10 });
  }
  const thucTheChacChan = (ketQuaThucThe3Tang?.ket_qua || []).filter(
    (e) => e.tang_khop === 'KHOP_CHINH_XAC_NFC' || e.tang_khop === 'KHOP_KHONG_DAU_DA_UNG_VIEN',
  );

  // Kiểm tra cổng ngoài phạm vi thống kê (OOS Gate) bằng BM25 + độ phủ IDF + bigram đồng xuất hiện + biên miền PLHQ
  const { laChuDeThuanDanSuNoiDia, laChuDeDanSuNoiDia } = phanLoaiChuDeDanSuNoiDia(qInfo);
  const coNeoMienXnk =
    /\b(?:hai\s+quan|xuat\s+khau|nhap\s+khau|xnk|thong\s+quan|to\s+khai|ma\s+hs|hs\s+code|xuat\s+xu|c\/o|tri\s+gia|chong\s+ban\s+pha\s+gia|tu\s+ve|chong\s+tro\s+cap|thue\s+tro\s+cap|thue\s+(?:bao\s+ve\s+moi\s+truong|bvmt|tieu\s+thu\s+dac\s+biet|ttdb|gtgt\s+khau\s+nhap\s+khau|xuat\s+nhap\s+khau)|tui\s+ni\s*long|mang\s+nhua\s+(?:don|da\s+lop)|dncx|kcx|che\s+xuat|gia\s+cong|sxxk|tntx|tam\s+nhap|tai\s+xuat|qua\s+canh|ngoai\s+quan|cua\s+khau|cang\s+bien|van\s+don|ktcn|kiem\s+tra\s+chuyen\s+nganh|kiem\s+dich|hop\s+quy|qcvn|tcvn|nhan\s+phu|hoa\s+chat|tien\s+chat|cas|buon\s+lau|bien\s+gioi|ngoai\s+thuong|bieu\s+thue|ptpl|xac\s+dinh\s+truoc|sau\s+thong\s+quan|ktstq|thiet\s+bi\s+y\s+te|an\s+toan\s+buc\s+xa|mat\s+ma\s+dan\s+su)\b/.test(qInfo.norm);

  const hasStrongEntityAnchor = !laChuDeDanSuNoiDia && thucTheChacChan.some(
    (e) => e.nhom === 'QUY_CHUAN_TIEU_CHUAN' || e.nhom === 'LOAI_HINH_HAI_QUAN' || e.nhom === 'BIEN_PHAP_PVTM' || e.nhom === 'THU_TUC_CHUYEN_NGANH',
  );
  const hasHardDocAnchor =
    soHieuHits.length > 0
    || soHieuThieuTrongSo.length > 0
    || hasMatchedQcvn.length > 0
    || /\b\d{4}(?:\.\d{2}){1,2}\b/.test(qInfo.norm);
  const hasHardAnchor =
    hasHardDocAnchor
    || qInfo.exactDateGroups.length > 0
    || hasStrongEntityAnchor;

  const isOosScope = (!hasHardAnchor && bm25.N >= 50 && laChuDeDanSuNoiDia && !coNeoMienXnk)
    || (!hasHardDocAnchor && bm25.N >= 50 && laChuDeThuanDanSuNoiDia);

  const topEvalCandidates = [
    ...wikiKetQua.slice(0, 6),
    ...dkSelected.slice(0, 6),
    ...sapCoHieuLucPool.slice(0, 4),
  ];
  let bestIdfCov = 0;
  let bestBigramCov = 0;
  let bestBm25Raw = 0;
  let bestAccCov = qInfo.hasDiacritics ? 0 : 1;
  const rawCoreQueryWords = (qInfo.accentedCoreTokens || []).filter((w) => w.length >= 2 && w !== boDau(w));
  const accDfMap = store._bm25Cache?.accDf;
  const ultraRareCeil = Math.max(2, Math.floor(bm25.N * 0.00035));
  const TU_NGHI_VAN_CHUNG = new Set(['gì', 'nào', 'sao', 'đâu', 'mấy', 'ai']);
  const queryUltraRareWords = (qInfo.hasDiacritics && accDfMap && bm25.N >= 50)
    ? rawCoreQueryWords.filter((w) => w.length >= 3 && !TU_NGHI_VAN_CHUNG.has(w) && (accDfMap.get(w) || 0) <= ultraRareCeil)
    : [];
  let anyCoherentUltraRareDoc = queryUltraRareWords.length === 0;
  for (const c of topEvalCandidates) {
    const st = c?._bm25Stat;
    if (st) {
      if (st.idfCov > bestIdfCov) bestIdfCov = st.idfCov;
      if (st.bigramIdfCov > bestBigramCov) bestBigramCov = st.bigramIdfCov;
      if (st.score > bestBm25Raw) bestBm25Raw = st.score;
    }
    if (qInfo.hasDiacritics && rawCoreQueryWords.length > 0) {
      const hayRaw = `${c.tieu_de || ''} ${c.ten_van_ban || ''} ${c.muc || ''} ${c.noi_dung || ''}`.normalize('NFC').toLowerCase();
      const hayWordSet = new Set(hayRaw.split(/[^\p{L}\p{N}]+/u).filter(Boolean));
      const hitAccWords = rawCoreQueryWords.filter((w) => hayWordSet.has(w));
      const cov = hitAccWords.length / rawCoreQueryWords.length;
      if (cov > bestAccCov) bestAccCov = cov;
      if (!anyCoherentUltraRareDoc && cov >= 0.5 && queryUltraRareWords.every((uw) => hayWordSet.has(uw))) {
        anyCoherentUltraRareDoc = true;
      }
    }
  }
  const oovHighIdfTerms = qSpec.unigramTerms.filter((t) => !t.inCorpus && t.term.length >= 2).map((t) => t.term);
  const oovHighIdfCount = oovHighIdfTerms.length;
  const missedAccOov = queryUltraRareWords.length > 0 && !anyCoherentUltraRareDoc;
  const chuDeThieuLabel = (() => {
    const oovSet = new Set(oovHighIdfTerms);
    const rareSet = new Set(queryUltraRareWords.map((w) => boDau(w).toLowerCase()));
    const TU_NOI_CUM_CHU_DE = new Set([
      'cua', 'cho', 'voi', 'doi', 've', 'va', 'hoac', 'la', 'duoc', 'bi', 'theo', 'tai',
      'trong', 'ngoai', 'nhu', 'sau', 'cac', 'nhung', 'mot', 'hai', 'khi', 'neu', 'ma',
      'thi', 'de', 'den', 'tu', 'tren', 'duoi', 'ap', 'dung', 'muc', 'nam', 'the', 'nao',
    ]);
    const rawTokens = String(cauHoi || '').normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const phrases = [];
    let cur = [];
    let curStart = -1;
    const flushCur = () => {
      if (!cur.length) return;
      const expanded = [...cur];
      for (let k = curStart - 1; k >= Math.max(0, curStart - 2) && expanded.length < 4; k -= 1) {
        const prev = rawTokens[k];
        const prevAsc = boDau(prev).toLowerCase();
        if (!/^[\p{L}]{2,}$/u.test(prev) || TU_NGHI_VAN_CHUNG.has(prev) || TU_NOI_CUM_CHU_DE.has(prevAsc)) break;
        expanded.unshift(prev);
      }
      phrases.push(expanded.join(' '));
      cur = [];
      curStart = -1;
    };
    for (let idx = 0; idx < rawTokens.length; idx += 1) {
      const tok = rawTokens[idx];
      const asc = boDau(tok).toLowerCase();
      if (tok.length >= 2 && !TU_NGHI_VAN_CHUNG.has(tok) && (oovSet.has(asc) || rareSet.has(asc))) {
        if (curStart === -1) curStart = idx;
        cur.push(tok);
        if (cur.length >= 4) flushCur();
      } else {
        flushCur();
      }
    }
    flushCur();
    const unique = [...new Set(phrases.length ? phrases : [...queryUltraRareWords, ...oovHighIdfTerms])].filter(Boolean);
    return unique.slice(0, 5).join(', ') || (qInfo.accentedSpecificTokens || qInfo.specificTokens || []).slice(0, 4).join(', ');
  })();

  const top1Cand = wikiKetQua[0] || dkSelected[0] || null;
  const top1Doc = top1Cand
    ? (top1Cand.slug ? store.bySlug.get(top1Cand.slug) : chonBanGhi(store.byKhoa.get(khoa(top1Cand.so_hieu)), khoa(top1Cand.so_hieu)))
    : null;
  const isPureBoMayDoc = Boolean(
    top1Doc && Array.isArray(top1Doc.nhanh) && top1Doc.nhanh.length > 0
    && top1Doc.nhanh.every((n) => n === 'bo-may' || String(n).startsWith('bo-may/')),
  );
  const asksStateAgencyStructure = /\b(?:bo\s+tai\s+chinh|bo\s+cong\s+thuong|bo\s+y\s+te|bo\s+xay\s+dung|bo\s+nong\s+nghiep|tong\s+cuc|chi\s+cuc|cuc\s+hai\s+quan|chinh\s+phu|co\s+cau\s+to\s+chuc)\b/.test(qInfo.norm);
  const onlyInternalBoMayMatch = !coNeoMienXnk && isPureBoMayDoc && !asksStateAgencyStructure;
  let hasMultiDocUnionSupport = false;
  if (
    bm25.N >= 50
    && bestBigramCov < 0.25
    && !laChuDeDanSuNoiDia
    && !onlyInternalBoMayMatch
    && !missedAccOov
    && coNeoMienXnk
    && (oovHighIdfCount === 0 || (oovHighIdfCount === 1 && qSpec.unigramTerms.length >= 12))
  ) {
    const seenDocStats = new Map();
    const pushCandStat = (key, st) => {
      if (!key || !st || st.score < 45) return;
      const cur = seenDocStats.get(key);
      if (!cur || st.score > cur.score) seenDocStats.set(key, st);
    };
    for (const c of topEvalCandidates) {
      const key = c?.so_hieu ? khoa(c.so_hieu) : c?.slug;
      pushCandStat(key, c?._bm25Stat);
    }
    for (const [bIdx, st] of bm25Scores.entries()) {
      if (st.score < 50) continue;
      const meta = docMetaByIdx[bIdx];
      const key = meta?.so_hieu ? khoa(meta.so_hieu) : meta?.slug;
      pushCandStat(key, st);
    }
    const candStats = [...seenDocStats.values()].sort((a, b) => b.score - a.score);
    if (candStats.length >= 2 && bestBm25Raw >= 110) {
      const covUni = new Set();
      const covTerm = new Set();
      const inCorpUnis = qSpec.unigramTerms.filter((t) => t.inCorpus);
      const inCorpBis = qSpec.bigramTerms.filter((t) => t.inCorpus);
      const totUIdf = inCorpUnis.reduce((s, t) => s + t.idf, 0) || 1;
      const totBIdf = inCorpBis.reduce((s, t) => s + t.idf, 0) || 1;
      const poolU = candStats.slice(0, 18);
      const usedU = new Set();
      for (let step = 0; step < 3 && poolU.length > step; step += 1) {
        let bestIdxU = -1;
        let bestGainU = -1;
        for (let j = 0; j < poolU.length; j += 1) {
          if (usedU.has(j)) continue;
          const st = poolU[j];
          if (step === 0) {
            bestIdxU = j;
            break;
          }
          let gainU = 0;
          for (const t of inCorpUnis) {
            if (!covUni.has(t.term) && st.matchedUnigrams.has(t.term)) gainU += t.idf;
          }
          for (const bt of inCorpBis) {
            if (!covTerm.has(bt.term) && st.matchedTerms.has(bt.term)) gainU += bt.idf * 1.3;
          }
          if (gainU > bestGainU) {
            bestGainU = gainU;
            bestIdxU = j;
          }
        }
        if (bestIdxU === -1) break;
        usedU.add(bestIdxU);
        for (const u of poolU[bestIdxU].matchedUnigrams) covUni.add(u);
        for (const m of poolU[bestIdxU].matchedTerms) covTerm.add(m);
      }
      const union3Idf = inCorpUnis.filter((t) => covUni.has(t.term)).reduce((s, t) => s + t.idf, 0) / totUIdf;
      const union3Bigram = inCorpBis.length > 0
        ? inCorpBis.filter((t) => covTerm.has(t.term)).reduce((s, t) => s + t.idf, 0) / totBIdf
        : 0;
      if (union3Idf >= 0.60 && union3Bigram >= 0.22 && bestBigramCov >= 0.16) {
        hasMultiDocUnionSupport = true;
      }
    }
  }

  if ((!hasHardAnchor && qInfo.expandedGroups.length === 0 && bm25.N >= 50) || isOosScope) {
    const isOosStat =
      qInfo.expandedGroups.length === 0
      && !hasStrongEntityAnchor
      && !hasMultiDocUnionSupport
      && (topEvalCandidates.length === 0
        || (bestBm25Raw < 48 && bestIdfCov < 0.72)
        || (bestBigramCov < 0.18 && bestAccCov < 0.7)
        || (bestBigramCov < 0.15 && bestBm25Raw < 100)
        || (bestIdfCov < 0.44 && bestBigramCov < 0.25)
        || (oovHighIdfCount >= 1 && bestIdfCov < 0.64)
        || (!coNeoMienXnk && missedAccOov && bestBigramCov < 0.45)
        || onlyInternalBoMayMatch);

    if (isOosStat || isOosScope) {
      const coNeoNghiepVuXnkRoRang =
        (bestBm25Raw >= 48 && bestBigramCov >= 0.18 && !missedAccOov)
        || /\b(?:thue|to\s+khai|hai\s+quan|kiem\s+tra\s+chuyen\s+nganh|ktcn|kiem\s+dich|giay\s+phep|xuat\s+xu|c\/o|tri\s+gia|gia\s+cong|sxxk|dncx|kcx|ngoai\s+quan|sau\s+thong\s+quan|ktstq|chong\s+ban\s+pha\s+gia|tu\s+ve|chong\s+tro\s+cap|hoa\s+chat|tien\s+chat|nhan\s+phu|nhan\s+hang\s+hoa|han\s+ngach|xu\s+phat|vi\s+pham\s+hanh\s+chinh)\b/.test(qInfo.norm);
      const laChuDeThieuTrongKhoXnk = Boolean(
        isOosStat && !isOosScope && coNeoMienXnk && !laChuDeDanSuNoiDia && coNeoNghiepVuXnkRoRang,
      );
      if (laChuDeThieuTrongKhoXnk) {
        const nhanChuDe = chuDeThieuLabel || String(cauHoi || '').slice(0, 80);
        return {
          cau_hoi: String(cauHoi || ''),
          nhanh: nhanh || null,
          chuyen_huong: null,
          ngoai_pham_vi: false,
          tong: 0,
          ket_qua: [],
          sap_co_hieu_luc: [],
          trang_wiki_lien_quan: [],
          dieu_khoan_nguon_a: [],
          dieu_khoan_tom_tat_nhap: [],
          van_ban_lien_quan: [],
          canh_bao: [
            `Kho chưa có văn bản về chủ đề "${nhanChuDe}" — cần tra nguồn bậc A và bổ sung vào sổ đăng ký.`,
          ],
          do_tin_cay_tra_loi: 'KHONG_TIM_THAY',
          pham_vi_du_lieu: PHAM_VI_DU_LIEU_PLHQ,
          goi_y_du_phong: {
            can_tra_nguon_truc_tiep: true,
            cong_cu_de_xuat: 'tim_van_ban_lop_2',
            can_mo_the_bo_sung_so: true,
            chu_de_thieu: nhanChuDe,
            url_nguon_bac_a_goi_y: [],
            ly_do: `Kho chưa có văn bản về chủ đề "${nhanChuDe}" — mở thẻ [BỔ SUNG SỔ] và chuyển sang tim_van_ban lớp (ii) tìm nguồn .gov.vn.`,
          },
          ghi_nguon: GHI_NGUON_CC_BY,
          mien_tru: MIEN_TRU_PHAP_LY,
        };
      }
      return {
        cau_hoi: String(cauHoi || ''),
        nhanh: nhanh || null,
        chuyen_huong: null,
        ngoai_pham_vi: true,
        tong: 0,
        ket_qua: [],
        sap_co_hieu_luc: [],
        trang_wiki_lien_quan: [],
        dieu_khoan_nguon_a: [],
        dieu_khoan_tom_tat_nhap: [],
        van_ban_lien_quan: [],
        canh_bao: [
          'Câu hỏi có độ phủ thuật ngữ chuyên ngành XNK/hải quan quá thấp hoặc nằm ngoài phạm vi tri thức của oz-wiki-plhq.',
        ],
        do_tin_cay_tra_loi: 'KHONG_TIM_THAY',
        pham_vi_du_lieu: PHAM_VI_DU_LIEU_PLHQ,
        goi_y_du_phong: {
          can_tra_nguon_truc_tiep: true,
          cong_cu_de_xuat: 'tim_van_ban_lop_2',
          can_mo_the_bo_sung_so: false,
          url_nguon_bac_a_goi_y: [],
          ly_do: 'Truy vấn nằm ngoài phạm vi pháp luật hải quan / xuất nhập khẩu của oz-wiki-plhq — không suy diễn ngoài kho.',
        },
        ghi_nguon: GHI_NGUON_CC_BY,
        mien_tru: MIEN_TRU_PHAP_LY,
      };
    }
  }

  // Bơm tín hiệu từ Thực thể 3 Tầng & Đồ thị Hải mã Hippo-PPR 2 hướng (khi đã qua cổng OOS!)
  const baseRelScale = Math.max(60, [...relevanceMap.values()].sort((a, b) => b - a)[0] || 60);
  const thucTheChacChanSanh = locThucTheBiBaoHam(
    thucTheChacChan.filter((e) => e.nhom !== 'THOI_HAN_LUAT_DINH'
      && (e.nhom !== 'HOA_CHAT_CAS' || /\b\d{2,7}-\d{2}-\d\b/.test(e.khoa_khop || e.ma || ''))),
    cauHoi,
  );
  const bm25HaiKenhAll = (ketQuaThucThe3Tang?.ket_qua || [])
    .filter((e) => e.tang_khop === 'BM25_HAI_KENH' && e.diem >= 14 && e.nhom !== 'HOA_CHAT_CAS' && e.nhom !== 'THOI_HAN_LUAT_DINH');
  const bm25TopDiem = bm25HaiKenhAll[0]?.diem || 0;
  const bm25HaiKenhGiu = bm25HaiKenhAll
    .filter((e, idx) => idx === 0 || (bm25TopDiem > 0 && e.diem >= bm25TopDiem * 0.78))
    .slice(0, 2);
  const thucTheUngVienManh = [
    ...thucTheChacChanSanh,
    ...bm25HaiKenhGiu,
  ];
  if (thucTheUngVienManh.length > 0) {
    const daCoDkEnt = new Set(topDieuKhoan.map((d) => `${khoa(d.so_hieu)}::${chuanHoaDieu(d.dieu)}${d.phan ? `:${d.phan}` : ''}`));
    for (const ent of thucTheUngVienManh.slice(0, 7)) {
      const entScale = ent.tang_khop === 'KHOP_CHINH_XAC_NFC'
        ? 0.62
        : (ent.tang_khop === 'KHOP_KHONG_DAU_DA_UNG_VIEN' ? 0.52 : 0.36);
      const docCountSpread = (ent.van_ban_can_cu || []).length;
      const spreadScale = docCountSpread > 10 ? Math.max(0.45, Math.min(1, 8 / docCountSpread)) : 1;
      const entBonus = Math.max(22, Math.min(85, Math.round(baseRelScale * entScale * spreadScale)));
      const boostedDocsForEnt = new Set();
      // Nếu chính mã thực thể (vd QCVN 12-4:2015/BYT) là một văn bản trong sổ đăng ký -> đẩy thẳng vào rawRefs!
      const candidateDocRefs = [
        ...(ent.ma ? [ent.ma] : []),
        ...(ent.van_ban_can_cu || []),
      ];
      for (const sh of candidateDocRefs) {
        const dEnt = chonBanGhi(store.byKhoa.get(khoa(sh)), khoa(sh));
        if (!dEnt || laTbTchq(dEnt)) continue;
        if (biChanMien(dEnt) || biNhieuKhacMienShtt(dEnt)) continue;
        if (nhanh && !khopNhanh(nhanh, [{ so_hieu: dEnt.so_hieu }], dEnt.nhanh || [], store)) continue;
        const kEnt = khoa(dEnt.so_hieu);
        if (boostedDocsForEnt.has(kEnt)) continue;
        const ttEnt = layTinhTrangMoc(dEnt);
        if (ttEnt === 'CON_HIEU_LUC' || ttEnt === 'HET_HIEU_LUC_MOT_PHAN') {
          boostedDocsForEnt.add(kEnt);
          const isDirectCode = ent.ma && khoa(ent.ma) === kEnt;
          const isTier12Anchor = ent.tang_khop === 'KHOP_CHINH_XAC_NFC' || ent.tang_khop === 'KHOP_KHONG_DAU_DA_UNG_VIEN';
          rawRefs.push({
            so_hieu: dEnt.so_hieu,
            ...(isDirectCode && ent.tang_khop === 'KHOP_CHINH_XAC_NFC'
              ? { _meta: { khopTrucTiep: true, bonus: 180 } }
              : (isTier12Anchor && pinnedSet.size > 0 ? { _meta: { priorityOverride: 3 } } : {})),
          });
          addRel(dEnt.so_hieu, isDirectCode ? entBonus + 40 : entBonus);
        }
      }
      // Khử trùng điểm neo theo văn bản và ưu tiên văn bản đang hiệu lực / không phải VBHN / khớp BM25 cao nhất.
      const seenNeoCap = new Set();
      const sortedNeos = [...(ent.diem_neo_dieu_khoan || [])]
        .filter((neo) => {
          const cap = `${khoa(neo?.so_hieu)}::${String(neo?.id_dieu || '').replace(/:k:[^:]+(?::dm:[^:]+)?(?=(?::p:[^:]+)?$)/, '')}`;
          if (!neo?.so_hieu || seenNeoCap.has(cap)) return false;
          seenNeoCap.add(cap);
          return true;
        })
        .sort((a, b) => {
          const ka = khoa(a.so_hieu);
          const kb = khoa(b.so_hieu);
          const da = chonBanGhi(store.byKhoa.get(ka), ka);
          const db = chonBanGhi(store.byKhoa.get(kb), kb);
          const bma = docBm25Best.get(ka)?.score || 0;
          const bmb = docBm25Best.get(kb)?.score || 0;
          const vbhna = da?.loai === 'VAN_BAN_HOP_NHAT' ? 1 : 0;
          const vbhnb = db?.loai === 'VAN_BAN_HOP_NHAT' ? 1 : 0;
          return vbhna - vbhnb || bmb - bma;
        });
      const pickedNeoDocs = new Set();
      let neoCount = 0;
      for (const neo of sortedNeos) {
        const kNeo = khoa(neo.so_hieu);
        if (pickedNeoDocs.has(kNeo)) continue;
        const dNeo = chonBanGhi(store.byKhoa.get(kNeo), kNeo);
        if (!dNeo || laTbTchq(dNeo)) continue;
        if (biChanMien(dNeo) || biNhieuKhacMienShtt(dNeo)) continue;
        if (nhanh && !khopNhanh(nhanh, [{ so_hieu: dNeo.so_hieu }], dNeo.nhanh || [], store)) continue;
        const ttNeo = layTinhTrangMoc(dNeo);
        if (ttNeo === 'CON_HIEU_LUC' || ttNeo === 'HET_HIEU_LUC_MOT_PHAN') {
          pickedNeoDocs.add(kNeo);
          neoCount += 1;
          const isTier12Neo = ent.tang_khop === 'KHOP_CHINH_XAC_NFC' || ent.tang_khop === 'KHOP_KHONG_DAU_DA_UNG_VIEN';
          rawRefs.push({
            so_hieu: dNeo.so_hieu,
            ...(isTier12Neo && pinnedSet.size > 0 ? { _meta: { priorityOverride: 3 } } : {}),
          });
          if (!boostedDocsForEnt.has(kNeo)) {
            boostedDocsForEnt.add(kNeo);
            addRel(dNeo.so_hieu, entBonus + 12);
          }
          // Nếu có điều khoản nguồn A tại điểm neo thực thể mà chưa nằm trong topDieuKhoan -> chèn ứng viên neo!
          const capId = String(neo.id_dieu || '').replace(/:k:[^:]+(?::dm:[^:]+)?(?=(?::p:[^:]+)?$)/, '');
          const capEntry = store.dieuByCapId instanceof Map ? store.dieuByCapId.get(capId)?.[0] : null;
          if (capEntry && ent.tang_khop !== 'BM25_HAI_KENH') {
            const dKey = `${khoa(capEntry.vb.so_hieu)}::${chuanHoaDieu(capEntry.dk.dieu)}${capEntry.dk.phan ? `:${capEntry.dk.phan}` : ''}`;
            if (!daCoDkEnt.has(dKey)) {
              daCoDkEnt.add(dKey);
              const neoDkItem = {
                diem_phu_hop: Math.max(95, Math.round(maxDkScore * 0.72)),
                loai: 'dieu_khoan_nguon_a',
                tang_tin_cay: 'NGUYEN_VAN_NGUON_A',
                nguyen_van_da_xac_minh: true,
                nguon_neo_thuc_the: ent.id,
                so_hieu: capEntry.vb.so_hieu,
                slug: capEntry.vb.slug,
                ten_van_ban: capEntry.vb.ten || null,
                tinh_trang: ttNeo || null,
                ...(taiNgay ? { tinh_trang_tai_ngay: ttNeo || null } : {}),
                hieu_luc_tu: capEntry.vb.hieu_luc_tu || null,
                het_hieu_luc_tu: capEntry.vb.het_hieu_luc_tu || null,
                nguon_a: capEntry.vb.nguon_a || null,
                dieu: capEntry.dk.dieu,
                khoan: capEntry.dk.khoan ?? null,
                diem: capEntry.dk.diem ?? null,
                ...(capEntry.dk.phan ? { phan: capEntry.dk.phan } : {}),
                noi_dung: capEntry.dk.noi_dung,
                trang_pdf: capEntry.dk.trang_pdf ?? null,
                sha256_pdf: capEntry.dk.sha256_pdf ?? null,
                canh_bao: null,
              };
              if (topDieuKhoan.length < maxItems) {
                topDieuKhoan.push(neoDkItem);
              }
            }
          }
          if (neoCount >= 4) break;
        }
      }
    }
  }
  // THOI_HAN_LUAT_DINH chỉ đóng vai trò tie-break nhẹ cho văn bản đã có độ khớp BM25 thực chất.
  const boostedDurationDocs = new Set();
  for (const ent of thucTheChacChan) {
    if (ent.nhom !== 'THOI_HAN_LUAT_DINH') continue;
    for (const sh of ent.van_ban_can_cu || []) {
      const kDur = khoa(sh);
      if (!kDur || boostedDurationDocs.has(kDur)) continue;
      const bmDur = docBm25Best.get(kDur);
      if (!bmDur || bmDur.score < Math.max(85, maxBm25Query * 0.42) || bmDur.idfCov < 0.40) continue;
      const dDur = chonBanGhi(store.byKhoa.get(kDur), kDur);
      if (!dDur || laTbTchq(dDur)) continue;
      const ttDur = layTinhTrangMoc(dDur);
      if (ttDur === 'CON_HIEU_LUC' || ttDur === 'HET_HIEU_LUC_MOT_PHAN') {
        boostedDurationDocs.add(kDur);
        addRel(dDur.so_hieu, 12);
      }
    }
  }

  if (store.hippoPpr && !(soHieuThieuTrongSo.length > 0 && soHieuHits.length === 0)) {
    const hatGiongA = [];
    for (const sk of soHieuHits) {
      const d = chonBanGhi(store.byKhoa.get(sk), sk);
      if (d?.slug) hatGiongA.push({ id: `vb:${d.slug}`, trong_so: 1.5 });
    }
    for (let i = 0; i < Math.min(topDieuKhoan.length, 5); i += 1) {
      const dk = topDieuKhoan[i];
      if (dk.slug && dk.dieu != null) {
        hatGiongA.push({ id: idDieuKhoan(dk.slug, dk.dieu, null, null, dk.phan), trong_so: Math.max(0.4, 1.1 - i * 0.15) });
      }
    }
    const hatGiongB = [];
    for (const s of topActiveSeeds.slice(0, 6)) {
      if (s.doc?.slug) hatGiongB.push({ id: `vb:${s.doc.slug}`, trong_so: Math.max(0.35, Math.min(1.0, s.rel / Math.max(1, maxTopRel))) });
    }
    for (const rh of registryHits.slice(0, 4)) {
      if (rh.doc?.slug) hatGiongB.push({ id: `vb:${rh.doc.slug}`, trong_so: 0.7 });
    }
    ketQuaHippoPpr = chayHippoPprHaiHuong(store.hippoPpr, {
      cauHoi,
      taiNgay,
      hatGiongHuongA: hatGiongA,
      hatGiongHuongB: hatGiongB,
      limit: 12,
      dieuNoiDungMap: store.dieuNoiDungById,
    });

    const maxPprScore = ketQuaHippoPpr.ket_qua_dinh[0]?.diem || 0;
    if (maxPprScore > 0) {
      const daCoDkKey = new Set(topDieuKhoan.map((d) => `${khoa(d.so_hieu)}::${chuanHoaDieu(d.dieu)}${d.phan ? `:${d.phan}` : ''}`));
      for (const hit of ketQuaHippoPpr.ket_qua_dinh) {
        if (hit.bac_chung_cu_cao_nhat === 'BAC_3_BO_TRO') continue;
        if (hit.so_hieu) {
          const hitDoc = chonBanGhi(store.byKhoa.get(khoa(hit.so_hieu)), khoa(hit.so_hieu));
          if (hitDoc && !laTbTchq(hitDoc) && !biChanMien(hitDoc) && !biNhieuKhacMienShtt(hitDoc)) {
            if (!nhanh || khopNhanh(nhanh, [{ so_hieu: hitDoc.so_hieu }], hitDoc.nhanh || [], store)) {
              const ttHit = layTinhTrangMoc(hitDoc);
              if (ttHit === 'CON_HIEU_LUC' || ttHit === 'HET_HIEU_LUC_MOT_PHAN') {
                const pprRatio = hit.diem / maxPprScore;
                const pprBoost = Math.max(
                  14,
                  Math.min(72, Math.round(baseRelScale * pprRatio * (hit.hoi_tu_hai_huong ? 0.56 : 0.38))),
                );
                rawRefs.push({
                  so_hieu: hitDoc.so_hieu,
                  ...(hit.hoi_tu_hai_huong && pprRatio >= 0.45 && pinnedSet.size > 0 ? { _meta: { priorityOverride: 3 } } : {}),
                });
                addRel(hitDoc.so_hieu, pprBoost);
              }
            }
          }
        }
        if (hit.loai_dinh === 'DIEU_KHOAN' && store.dieuByCapId instanceof Map) {
          const capEntries = store.dieuByCapId.get(hit.id);
          const firstEntry = capEntries?.[0];
          if (firstEntry) {
            const { vb, dk } = firstEntry;
            const dKey = `${khoa(vb.so_hieu)}::${chuanHoaDieu(dk.dieu)}${dk.phan ? `:${dk.phan}` : ''}`;
            const vbDoc = chonBanGhi(store.byKhoa.get(khoa(vb.so_hieu)), khoa(vb.so_hieu));
            const ttVb = layTinhTrangMoc(vbDoc, vb.tinh_trang);
            if (
              !daCoDkKey.has(dKey)
              && !biChanMien(vbDoc)
              && !biNhieuKhacMienShtt(vbDoc)
              && (ttVb === 'CON_HIEU_LUC' || ttVb === 'HET_HIEU_LUC_MOT_PHAN')
              && (!nhanh || khopNhanh(nhanh, [{ so_hieu: vb.so_hieu }], vbDoc?.nhanh || [], store))
            ) {
              daCoDkKey.add(dKey);
              const pprDkItem = {
                diem_phu_hop: Math.max(55, Math.round((hit.diem / maxPprScore) * Math.max(105, maxDkScore * 0.74))),
                loai: 'dieu_khoan_nguon_a',
                tang_tin_cay: 'NGUYEN_VAN_NGUON_A',
                nguyen_van_da_xac_minh: true,
                nguon_mo_rong_do_thi: true,
                so_hieu: vb.so_hieu,
                slug: vb.slug,
                ten_van_ban: vb.ten || null,
                tinh_trang: ttVb || null,
                ...(taiNgay ? { tinh_trang_tai_ngay: ttVb || null } : {}),
                hieu_luc_tu: vb.hieu_luc_tu || null,
                het_hieu_luc_tu: vb.het_hieu_luc_tu || null,
                nguon_a: vb.nguon_a || null,
                dieu: dk.dieu,
                khoan: dk.khoan ?? null,
                diem: dk.diem ?? null,
                ...(dk.phan ? { phan: dk.phan } : {}),
                noi_dung: dk.noi_dung,
                trang_pdf: dk.trang_pdf ?? null,
                sha256_pdf: dk.sha256_pdf ?? null,
                canh_bao: null,
              };
              if (topDieuKhoan.length < maxItems) {
                topDieuKhoan.push(pprDkItem);
              }
            }
          }
        }
      }
    }
  }

  const { mentionedAgencies, mentionedDocTypes } = trichCoQuanVaLoaiTuCauHoi(qInfo.norm, store);
  const { mentionedFtas, docFtaMap } = trichFtaTuCauHoiVaKho(qInfo.norm, store);

  if (taiNgay && ketQuaHippoPpr?.canh_bao_bi_chan?.length) {
    const seenBlocked = new Set();
    for (const cb of ketQuaHippoPpr.canh_bao_bi_chan) {
      if (cb?.ly_do !== 'CHUA_CO_HIEU_LUC' || !cb?.so_hieu) continue;
      const fk = khoa(cb.so_hieu);
      if (!fk || seenBlocked.has(fk)) continue;
      seenBlocked.add(fk);
      const fDoc = chonBanGhi(store.byKhoa.get(fk), fk);
      const fbBm = docBm25Best.get(fk) || {
        matchedTerms: new Set((qSpec?.unigramTerms || []).filter((t) => t.inCorpus).map((t) => t.term)),
        score: Math.round(Math.max(85, maxBm25Query) * 0.72),
        idfCov: 0.4,
        bigramIdfCov: 0.15,
      };
      truyNguocTienNhiemTaiNgay(fDoc, 0.9, fbBm);
    }
  }

  // Hội tụ văn bản khung cấp Nghị định khi ≥ 4 văn bản hướng dẫn từ ≥ 3 cụm bộ/ngành độc lập cùng dẫn về nghị định cha.
  if (pinnedSet.size === 0 && mentionedAgencies.size === 0) {
    const cumBoNganh = (cq) => {
      if (cq === 'BTC' || cq === 'CHQ' || cq === 'TCHQ') return 'FINANCE';
      if (cq === 'BNNMT' || cq === 'BNNPTNT') return 'AGRI';
      if (cq === 'BXD' || cq === 'BGTVT') return 'TRANSPORT';
      if (cq === 'BKHCN' || cq === 'BTTTT') return 'TECH';
      return cq;
    };
    const parentSubDocs = new Map();
    const parentSubClusters = new Map();
    const topSubCandidates = [...relevanceMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 36);
    for (const [sk, relVal] of topSubCandidates) {
      if (relVal <= 0) continue;
      const sDoc = chonBanGhi(store.byKhoa.get(sk), sk);
      if (!sDoc) continue;
      const sTt = layTinhTrangMoc(sDoc);
      if (sTt !== 'CON_HIEU_LUC' && sTt !== 'HET_HIEU_LUC_MOT_PHAN') continue;
      for (const rawEdge of sDoc.quan_he?.huong_dan || []) {
        const cEdge = chuanCanh(rawEdge);
        const pk = cEdge ? khoa(cEdge.so_hieu) : null;
        if (!pk || pk === sk) continue;
        if (!parentSubDocs.has(pk)) {
          parentSubDocs.set(pk, new Set());
          parentSubClusters.set(pk, new Set());
        }
        parentSubDocs.get(pk).add(sk);
        if (sDoc.co_quan) parentSubClusters.get(pk).add(cumBoNganh(sDoc.co_quan));
      }
    }
    const maxTopRelNow = topSubCandidates[0]?.[1] || 100;
    for (const [pk, subSet] of parentSubDocs.entries()) {
      const clusterSet = parentSubClusters.get(pk);
      if (subSet.size < 4 || clusterSet.size < 3) continue;
      const pDoc = chonBanGhi(store.byKhoa.get(pk), pk);
      if (!pDoc || laTbTchq(pDoc) || pDoc.loai !== 'NGHI_DINH') continue;
      const pTt = layTinhTrangMoc(pDoc);
      if (pTt !== 'CON_HIEU_LUC' && pTt !== 'HET_HIEU_LUC_MOT_PHAN') continue;
      const bmP = docBm25Best.get(pk);
      const curRelP = relevanceMap.get(pk) || 0;
      if (curRelP < Math.round(maxTopRelNow * 0.45) && (bmP?.idfCov || 0) < 0.25) continue;
      const bonusP = Math.max(curRelP, maxTopRelNow + 25);
      rawRefs.push({ so_hieu: pDoc.so_hieu });
      relevanceMap.set(pk, bonusP);
    }
  }

  const rawRefsFiltered = rawRefs.filter((ref) => {
    const rk = khoa(ref?.so_hieu);
    const rDoc = rk ? chonBanGhi(store.byKhoa.get(rk), rk) : null;
    return !biChanMien(rDoc) && !biNhieuKhacMienShtt(rDoc);
  });

  const vanBanLienQuan = lamMoiVanBanLienQuan(rawRefsFiltered, store, {
    pinnedSet,
    relevanceMap,
    includeReplacements: true,
    taiNgay,
    allowFutureYearSet,
    aspectContext: {
      qSpec,
      qInfo,
      docTermMap,
      docBm25Best,
      docClauseAggMeta,
      maxBm25Query,
      mentionedAgencies,
      mentionedDocTypes,
      mentionedFtas,
      docFtaMap,
    },
  });

  const canhBaoList = [];
  for (const item of [...wikiKetQua, ...topDieuKhoan]) {
    if (item.canh_bao && !canhBaoList.includes(item.canh_bao)) canhBaoList.push(item.canh_bao);
  }
  for (const vb of vanBanLienQuan) {
    const laVbHetDaCoThayThe = vb.tinh_trang === 'HET_HIEU_LUC'
      && ((vb.bi_thay_the_boi?.length || 0) > 0 || (vb.bi_bai_bo_boi?.length || 0) > 0);
    if (vb.tinh_trang === 'HET_HIEU_LUC' && vb.canh_bao && !canhBaoList.includes(vb.canh_bao)) {
      canhBaoList.push(vb.canh_bao);
    }
    if (vb.khop_so_hieu_truc_tiep && vb.chua_co_toan_van_trong_kho && !laVbHetDaCoThayThe) {
      const msg = `Văn bản ${vb.so_hieu} đã có trong sổ đăng ký nhưng chưa được ingest wiki/điều khoản chi tiết trong kho; cần đối chiếu hoặc tải trực tiếp nguồn bậc A.`;
      if (!canhBaoList.includes(msg)) canhBaoList.push(msg);
    }
  }
  if (soHieuThieuTrongSo.length > 0) {
    canhBaoList.push(`Chưa có số hiệu ${soHieuThieuTrongSo.join(', ')} trong sổ đăng ký oz-wiki-plhq.`);
  }

  // Đánh giá độ tin cậy & hợp đồng gợi ý dự phòng (không báo thiếu sổ đối với VB hết hiệu lực đã có văn bản thay thế)
  const coPinnedThieuToanVan = vanBanLienQuan.some((v) => {
    if (!v.khop_so_hieu_truc_tiep || !v.chua_co_toan_van_trong_kho) return false;
    if (v.tinh_trang === 'HET_HIEU_LUC' && ((v.bi_thay_the_boi?.length || 0) > 0 || (v.bi_bai_bo_boi?.length || 0) > 0)) {
      return false;
    }
    return true;
  });
  const coPinnedCoTriThuc = soHieuHits.some((sk) => {
    const d = chonBanGhi(store.byKhoa.get(sk), sk);
    return d && !kiemVanBanChuaCoToanVan(d, store);
  });
  const coHieuLucHienHanh = vanBanLienQuan.some((v) => v.tinh_trang !== 'HET_HIEU_LUC');
  const daDuPhuDaVanBanXnk = Boolean(
    oovHighIdfCount === 0
    && !missedAccOov
    && coNeoMienXnk
    && maxWikiScore >= 140
    && maxDkScore >= 250
    && bestIdfCov >= 0.45,
  );
  const thieuTuKhoaHoacLechChuDe = Boolean(
    bm25.N >= 50
    && !coPinnedCoTriThuc
    && !hasStrongEntityAnchor
    && (
      oovHighIdfCount >= 1
      || (bestBigramCov < 0.25 && !hasMultiDocUnionSupport && !daDuPhuDaVanBanXnk)
    ),
  );

  let doTinCay = 'KHONG_TIM_THAY';
  if (soHieuThieuTrongSo.length > 0 && soHieuHits.length === 0) {
    doTinCay = 'KHONG_TIM_THAY';
  } else if (coPinnedThieuToanVan && !coPinnedCoTriThuc) {
    doTinCay = (wikiKetQua.length > 0 || topDieuKhoan.length > 0 || topDieuKhoanNhap.length > 0) ? 'TRUNG_BINH' : 'THAP';
  } else if (thieuTuKhoaHoacLechChuDe) {
    doTinCay = (wikiKetQua.length > 0 || topDieuKhoan.length > 0 || topDieuKhoanNhap.length > 0) ? 'TRUNG_BINH' : 'THAP';
  } else if (maxWikiScore >= 110 || maxDkScore >= 100 || (coPinnedCoTriThuc && (wikiKetQua.length > 0 || topDieuKhoan.length > 0))) {
    doTinCay = 'CAO';
  } else if (wikiKetQua.length > 0 || topDieuKhoan.length > 0 || topDieuKhoanNhap.length > 0 || coHieuLucHienHanh) {
    doTinCay = 'TRUNG_BINH';
  } else if (vanBanLienQuan.length > 0) {
    doTinCay = 'THAP';
  }

  const urlsBacAGoiY = [];
  for (const v of vanBanLienQuan) {
    for (const u of v.nguon_bac_a || []) {
      if (!urlsBacAGoiY.includes(u)) urlsBacAGoiY.push(u);
      if (urlsBacAGoiY.length >= 5) break;
    }
    if (urlsBacAGoiY.length >= 5) break;
  }

  const canDuPhong = doTinCay === 'THAP' || doTinCay === 'KHONG_TIM_THAY' || coPinnedThieuToanVan || thieuTuKhoaHoacLechChuDe;
  if (thieuTuKhoaHoacLechChuDe && chuDeThieuLabel && (doTinCay === 'THAP' || doTinCay === 'KHONG_TIM_THAY')) {
    const msg = `Kho chưa có văn bản khớp trực tiếp về chủ đề "${chuDeThieuLabel}" — độ tin cậy ${doTinCay}.`;
    if (!canhBaoList.includes(msg)) canhBaoList.push(msg);
  }
  const goiYDuPhong = canDuPhong
    ? {
        can_tra_nguon_truc_tiep: true,
        cong_cu_de_xuat: 'tim_van_ban_lop_2',
        can_mo_the_bo_sung_so: doTinCay === 'KHONG_TIM_THAY' || soHieuThieuTrongSo.length > 0 || coPinnedThieuToanVan || thieuTuKhoaHoacLechChuDe,
        ...(thieuTuKhoaHoacLechChuDe && chuDeThieuLabel ? { chu_de_thieu: chuDeThieuLabel } : {}),
        url_nguon_bac_a_goi_y: urlsBacAGoiY,
        ly_do:
          doTinCay === 'KHONG_TIM_THAY'
            ? 'Không tìm thấy văn bản/điều khoản khớp trong kho oz-wiki-plhq — chuyển sang tim_van_ban lớp (ii) tìm nguồn .gov.vn và mở thẻ [BỔ SUNG SỔ], tuyệt đối không suy diễn.'
            : (thieuTuKhoaHoacLechChuDe && chuDeThieuLabel
                ? `Câu hỏi có từ khóa chuyên biệt chưa phủ đủ trong kho ("${chuDeThieuLabel}") — cần tra trực tiếp nguồn bậc A qua tim_van_ban lớp (ii) và cân nhắc [BỔ SUNG SỔ].`
                : 'Văn bản đã nhận diện trong sổ nhưng chưa đủ điều khoản/wiki chi tiết (hoặc độ khớp thấp) — cần tra trực tiếp URL nguồn bậc A qua tim_van_ban lớp (ii).'),
      }
    : null;

  const phaHeLichSu = [...phaHeLichSuMap.values()];
  const mienBiChan = [...mienBiChanSet];
  const K_QD2123_CHQ = khoa('2123/QĐ-CHQ');
  const K_TT72_AEO = khoa('72/2015/TT-BTC');
  const K_TT07_AEO = khoa('07/2019/TT-BTC');
  const laHoiKtstqAeo = Boolean(
    store.ktstqAeo
    && (
      /\b(?:kiem\s+tra\s+sau\s+thong\s+quan|ktstq|hau\s+kiem|luu\s+(?:giu\s+)?ho\s+so(?:\s+hai\s+quan)?\s+5\s+nam|khai\s+bo\s+sung(?:\s+sau\s+thong\s+quan)?|60\s+ngay|an\s+dinh\s+thue(?:\s+hai\s+quan)?|doanh\s+nghiep\s+uu\s+tien|che\s+do\s+uu\s+tien|\baeo\b)\b/.test(qInfo.norm)
      || chuTheChuan === 'DN_UU_TIEN_AEO'
      || pinnedSet.has(K_QD2123_CHQ)
      || pinnedSet.has(K_TT72_AEO)
      || pinnedSet.has(K_TT07_AEO)
    )
  );
  const khungKtstqAeo = laHoiKtstqAeo
    ? traQuyDinhKtstqVaAeo(
        {
          ...(taiNgay ? { tai_ngay: taiNgay } : {}),
          la_doanh_nghiep_aeo: chuTheChuan === 'DN_UU_TIEN_AEO' || /\b(?:doanh\s+nghiep\s+uu\s+tien|\baeo\b)\b/.test(qInfo.norm),
        },
        store.ktstqAeo,
      )
    : null;
  const goiBangChungQuyetDinh = dongGoiBangChungQuyetDinhMcp({
    store,
    normGraph,
    taiNgay,
    chuThe: chuTheChuan,
    doTinCay: doTinCay,
    wikiKetQua,
    topDieuKhoan,
    vanBanLienQuan,
    phaHeLichSu,
    mienBiChan,
    canhBaoList,
  });

  return {
    cau_hoi: String(cauHoi || ''),
    nhanh: nhanh || null,
    chu_the: chuTheChuan,
    ...(taiNgay ? { tai_ngay: taiNgay } : {}),
    chuyen_huong: null,
    ngoai_pham_vi: false,
    tong: wikiKetQua.length,
    ket_qua: wikiKetQua.map(({ _bm25Stat, ...rest }) => rest),
    sap_co_hieu_luc: sapCoHieuLuc,
    trang_wiki_lien_quan: pageMatches.slice(0, maxItems).map(({ trang, score }) => ({
      slug: trang.slug,
      duong_dan: trang.duong_dan,
      loai_trang: trang.loai_trang,
      tieu_de: trang.tieu_de,
      confidence: trang.confidence || null,
      canh_bao_hieu_luc: Boolean(trang.canh_bao_hieu_luc),
      diem_phu_hop: score,
    })),
    dieu_khoan_nguon_a: topDieuKhoan,
    dieu_khoan_tom_tat_nhap: topDieuKhoanNhap,
    van_ban_lien_quan: vanBanLienQuan,
    ...(khungShttBienGioi ? { khung_shtt_bien_gioi: khungShttBienGioi } : {}),
    ...(khungKtstqAeo ? { khung_ktstq_aeo: khungKtstqAeo } : {}),
    pha_he_lich_su: phaHeLichSu,
    mien_bi_chan: mienBiChan,
    goi_bang_chung_quyet_dinh: goiBangChungQuyetDinh,
    ...(thucTheChacChan.length > 0 ? { thuc_the_phap_ly: thucTheChacChan.slice(0, 8) } : {}),
    ...(ketQuaHippoPpr ? {
      kiem_cheo_hai_huong: {
        chuan: ketQuaHippoPpr.chuan,
        muc_hoi_tu: ketQuaHippoPpr.muc_hoi_tu,
        hoi_tu_hai_huong: ketQuaHippoPpr.hoi_tu_hai_huong,
        van_ban_hoi_tu: ketQuaHippoPpr.van_ban_hoi_tu,
        canh_bao_bi_chan: ketQuaHippoPpr.canh_bao_bi_chan,
        thoi_gian_ms: ketQuaHippoPpr.thong_ke_chay.thoi_gian_ms,
      },
      goi_bang_chung_gon: ketQuaHippoPpr.goi_bang_chung_gon,
    } : {}),
    canh_bao: canhBaoList,
    do_tin_cay_tra_loi: doTinCay,
    pham_vi_du_lieu: PHAM_VI_DU_LIEU_PLHQ,
    goi_y_du_phong: goiYDuPhong,
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
  };
}

function chuanHoaPhuLucCas(phuLuc) {
  if (!phuLuc) return null;
  const s = String(phuLuc).trim().toUpperCase().replace(/^PHỤ\s*LỤC\s+/i, '').replace(/^PHU\s*LUC\s+/i, '');
  const mapSo = { '1': 'I', '2': 'II', '3': 'III', '4': 'IV' };
  return mapSo[s] || s;
}

/**
 * Tra cứu danh mục hóa chất theo mã CAS, tên chất, mã hóa chất, công thức (gồm cả `khong_co_cas` NĐ 24/2026/NĐ-CP).
 */
export function traHoaChatCas(store, query, { phu_luc, limit = 20 } = {}) {
  const maxItems = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Number(limit) : 20;
  const qRaw = String(query || '').trim();
  const plFilter = chuanHoaPhuLucCas(phu_luc);

  if (!qRaw && !plFilter) {
    return {
      truy_van: query ?? null,
      phu_luc: null,
      tong: 0,
      ket_qua: [],
      luu_y: 'Cần cung cấp mã CAS, tên chất, mã hóa chất, công thức hoặc bộ lọc Phụ lục (I..IV).',
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const THU_TU_PL = { I: 1, II: 2, III: 3, IV: 4 };
  const qNorm = chuanHoaVanBan(qRaw);
  const qCompact = qNorm.replace(/\s+/g, '');
  const qTokens = tachTuKhoa(qRaw).allTokens;

  // Khớp chính xác mã CAS trước nếu query là khóa trực tiếp trong theo_cas
  const theoCas = store.casIndex?.theo_cas || {};
  const exactCasHits = qRaw && Array.isArray(theoCas[qRaw]) ? theoCas[qRaw] : null;

  let scored = [];
  if (exactCasHits) {
    scored = exactCasHits
      .filter((item) => !plFilter || item.phu_luc === plFilter)
      .map((item) => ({ ...item, _score: 200 }));
  } else {
    for (const item of store.allCasEntries || []) {
      if (plFilter && item.phu_luc !== plFilter) continue;
      if (!qNorm) {
        scored.push({ ...item, _score: 10 });
        continue;
      }

      const casStr = String(item.cas || '').trim().toLowerCase();
      const tenNorm = chuanHoaVanBan(item.ten_chat);
      const maNorm = chuanHoaVanBan(item.ma_hoa_chat);
      const congThucNorm = chuanHoaVanBan(item.cong_thuc).replace(/\s+/g, '');

      let score = 0;
      if (casStr) {
        if (casStr === qNorm) score = Math.max(score, 200);
        else if (casStr.startsWith(qNorm)) score = Math.max(score, 140);
        else if (casStr.includes(qNorm)) score = Math.max(score, 100);
      }
      if (congThucNorm) {
        if (congThucNorm === qCompact) score = Math.max(score, 160);
        else if (congThucNorm.includes(qCompact) && qCompact.length >= 2) score = Math.max(score, 90);
      }
      if (tenNorm === qNorm || maNorm === qNorm) score = Math.max(score, 150);
      else if (tenNorm.includes(qNorm) || maNorm.includes(qNorm)) score = Math.max(score, 110);
      else if (qTokens.length > 0) {
        const hay = `${casStr} ${tenNorm} ${maNorm} ${congThucNorm}`;
        if (qTokens.every((t) => hay.includes(t))) score = Math.max(score, 70);
      }

      if (score > 0) {
        // Bù nhẹ cho kết quả không có CAS khi khớp tên nhóm chất (Diisocyanate, Amalgam...)
        if (!item.cas) score += 1;
        scored.push({ ...item, _score: score });
      }
    }
  }

  scored.sort(
    (a, b) =>
      b._score - a._score ||
      (THU_TU_PL[a.phu_luc] || 9) - (THU_TU_PL[b.phu_luc] || 9) ||
      String(a.ten_chat || '').localeCompare(String(b.ten_chat || '')),
  );

  const tongTruocGioiHan = scored.length;
  const ketQua = scored.slice(0, maxItems).map(({ _score, ...rest }) => rest);

  return {
    truy_van: qRaw || null,
    phu_luc: plFilter,
    tong: ketQua.length,
    tong_truoc_gioi_han: tongTruocGioiHan,
    ket_qua: ketQua,
    luu_y:
      ketQua.length > 0
        ? 'Một mã CAS có thể đồng thời nằm ở nhiều Phụ lục (I–IV). Kiểm tra quy tắc ngưỡng/hỗn hợp trong văn bản gốc nguồn bậc A trước khi áp dụng.'
        : null,
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
  };
}

function tongHopAnhXaAhtnCu(store, maChuan, ngoaiBieuThue, maMap, taiNgay) {
  const axObj = store.hsIndexTheoMa?.anh_xa_ahtn_cu;
  const axMap = axObj?.mapping && typeof axObj.mapping === 'object' && !Array.isArray(axObj.mapping)
    ? axObj.mapping
    : null;
  if (!axMap) return null;

  const ngoaiSet = new Set(ngoaiBieuThue || []);
  const chieuDi = [];
  for (const maCu of ngoaiSet) {
    if (!Object.hasOwn(axMap, maCu)) continue;
    const info = axMap[maCu];
    const hsMoi = info?.hs_moi != null ? String(info.hs_moi).trim() : '';
    if (!/^\d{4,8}$/.test(hsMoi)) continue;
    chieuDi.push({
      ma_cu: maCu,
      hs_moi: hsMoi,
      loai: info?.loai || null,
    });
  }

  const chieuNguoc = [];
  for (const [maCu, info] of Object.entries(axMap).sort(([a], [b]) => a.localeCompare(b))) {
    if (ngoaiSet.has(maCu)) continue;
    const hsMoi = info?.hs_moi != null ? String(info.hs_moi).trim() : '';
    if (!/^\d{4,8}$/.test(hsMoi)) continue;
    const phamViKhop = hsMoi === maChuan
      ? 'TRUNG_KHOP'
      : (maChuan.startsWith(hsMoi) ? 'TIEN_TO_CHA' : (hsMoi.startsWith(maChuan) ? 'MA_CON' : null));
    if (!phamViKhop) continue;

    const seenEdge = new Set();
    const vanBan = [];
    for (const edge of maMap?.[maCu] || []) {
      const doc = chonBanGhi(store.byKhoa?.get(khoa(edge.so_hieu)), khoa(edge.so_hieu));
      const ttInfo = taiNgay ? tinhTinhTrangTaiNgay(doc || edge, taiNgay, store) : null;
      const effTinhTrang = ttInfo ? ttInfo.tinh_trang_tai_ngay : (doc?.tinh_trang || edge.tinh_trang);
      const kEdge = [edge.so_hieu, effTinhTrang, edge.loai_tac_dong, edge.phu_luc || '', edge.dieu_kien || ''].join('\u0001');
      if (seenEdge.has(kEdge)) continue;
      seenEdge.add(kEdge);
      vanBan.push({
        so_hieu: edge.so_hieu,
        slug: edge.slug,
        tinh_trang: effTinhTrang,
        phien_ban_ahtn: edge.phien_ban_ahtn || null,
        loai_tac_dong: edge.loai_tac_dong,
        dieu_kien: edge.dieu_kien || null,
        phu_luc: edge.phu_luc || null,
      });
    }

    chieuNguoc.push({
      ma_cu: maCu,
      hs_moi: hsMoi,
      loai: info?.loai || null,
      pham_vi_khop: phamViKhop,
      van_ban: vanBan,
    });
  }

  if (chieuDi.length === 0 && chieuNguoc.length === 0) return null;
  return {
    lop_du_lieu: LOP_DU_LIEU.BO_TRO,
    phien_ban_cu: axObj?.phien_ban_cu || null,
    phien_ban_moi: axObj?.phien_ban_moi || null,
    ghi_chu: 'Gợi ý tham khảo ánh xạ mã AHTN cũ ↔ biểu thuế EN2022 (BO_TRO) — KHÔNG trộn vào kết quả LUAT; luôn đối chiếu văn bản gốc trước khi áp dụng.',
    chieu_di: chieuDi,
    chieu_nguoc: chieuNguoc,
  };
}

/**
 * Tra văn bản chính sách / KTCN / giấy phép theo mã HS ĐÃ BIẾT trên `hs-index-theo-ma.json`.
 * Không phân loại HS hay tính thuế suất (thuộc hs-code-api).
 */
export function traChinhSachTheoMaHs(store, maHs, { limit = 25, tai_ngay, cong_dung, congDung } = {}) {
  const tnCheck = chuanHoaTaiNgay(tai_ngay);
  const nhomRong = { dang_ap_dung: [], cat_giam: [], het_hieu_luc_hoac_sap_co_hieu_luc: [] };
  if (!tnCheck.hopLe) {
    const maLoi = String(maHs || '').replace(/[.\s-]/g, '').trim() || null;
    return {
      ma_hs: maLoi,
      ma_hs_goc: maHs ?? null,
      nut_bieu: maLoi && /^\d{4,8}$/.test(maLoi) ? `bieu:${maLoi}` : null,
      tai_ngay: String(tai_ngay),
      ranh_gioi: RANH_GIOI_HS_DA_BIET,
      loi: tnCheck.loi,
      tong: 0,
      can_kiem_cas: false,
      ly_do_kiem_cas: null,
      nhom_theo_trang_thai: nhomRong,
      dieu_khoan_lien_quan: [],
      ket_qua: [],
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  const taiNgay = tnCheck.giaTri;
  const maxItems = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Number(limit) : 25;
  const maChuan = String(maHs || '').replace(/[.\s-]/g, '').trim();

  if (!/^\d{4,8}$/.test(maChuan)) {
    return {
      ma_hs: maChuan || null,
      ma_hs_goc: maHs ?? null,
      nut_bieu: null,
      ...(taiNgay ? { tai_ngay: taiNgay } : {}),
      ranh_gioi: RANH_GIOI_HS_DA_BIET,
      loi: 'Mã HS tra cứu chính sách phải là 4 đến 8 chữ số (mã HS đã biết, bỏ dấu chấm). Nếu chưa có mã HS, hãy chuyển sang hs-code-api để phân loại.',
      tong: 0,
      can_kiem_cas: false,
      ly_do_kiem_cas: null,
      nhom_theo_trang_thai: nhomRong,
      dieu_khoan_lien_quan: [],
      ket_qua: [],
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const maMap = store.hsIndexTheoMa?.ma || {};
  const matchedKeys = [];

  for (const k of Object.keys(maMap)) {
    if (k === maChuan) {
      matchedKeys.push({ khoa_hs: k, pham_vi_khop: 'TRUNG_KHOP', uu_tien: 1 });
    } else if (maChuan.startsWith(k)) {
      matchedKeys.push({ khoa_hs: k, pham_vi_khop: 'TIEN_TO_CHA', uu_tien: 2 });
    } else if (k.startsWith(maChuan)) {
      matchedKeys.push({ khoa_hs: k, pham_vi_khop: 'MA_CON', uu_tien: 3 });
    }
  }

  matchedKeys.sort((a, b) => {
    if (a.uu_tien !== b.uu_tien) return a.uu_tien - b.uu_tien;
    if (a.uu_tien === 2) return b.khoa_hs.length - a.khoa_hs.length || a.khoa_hs.localeCompare(b.khoa_hs);
    return a.khoa_hs.length - b.khoa_hs.length || a.khoa_hs.localeCompare(b.khoa_hs);
  });

  const items = [];
  const ngoaiBieuThue = [];
  const matchedSlugs = new Set();
  for (const { khoa_hs, pham_vi_khop } of matchedKeys) {
    const laNgoaiBieuThue = store.canhBaoMaSet.has(khoa_hs);
    if (laNgoaiBieuThue) ngoaiBieuThue.push(khoa_hs);

    for (const edge of maMap[khoa_hs] || []) {
      if (edge.slug) matchedSlugs.add(edge.slug);
      const doc = chonBanGhi(store.byKhoa.get(khoa(edge.so_hieu)), khoa(edge.so_hieu));
      const nguonBacA = doc ? locNguonBacA(doc, store.nguonUyTin) : [];
      const ttInfo = taiNgay ? tinhTinhTrangTaiNgay(doc || edge, taiNgay, store) : null;
      const effTinhTrang = ttInfo ? ttInfo.tinh_trang_tai_ngay : (doc?.tinh_trang || edge.tinh_trang);
      items.push({
        khoa_hs,
        ma_nhom: khoa_hs,
        nut_bieu: edge.nut_bieu || `bieu:${khoa_hs}`,
        van: edge.van || null,
        pham_vi_khop,
        ngoai_bieu_thue: laNgoaiBieuThue,
        so_hieu: edge.so_hieu,
        slug: edge.slug,
        ten: edge.ten,
        tinh_trang: effTinhTrang,
        ...(ttInfo
          ? {
              tinh_trang_tai_ngay: ttInfo.tinh_trang_tai_ngay,
              do_chinh_xac_ngay: ttInfo.do_chinh_xac_ngay,
            }
          : {}),
        hieu_luc_tu: doc?.hieu_luc_tu ?? edge.hieu_luc_tu ?? null,
        het_hieu_luc_tu: doc?.het_hieu_luc_tu ?? edge.het_hieu_luc_tu ?? null,
        hieu_luc_da_doi_chieu: doc ? doc.xac_minh?.hieu_luc_da_doi_chieu === true : Boolean(edge.hieu_luc_da_doi_chieu),
        loai_tac_dong: edge.loai_tac_dong,
        muc_rui_ro: edge.muc_rui_ro || null,
        dieu_kien: edge.dieu_kien || null,
        nhom: edge.nhom || null,
        phu_luc: edge.phu_luc || null,
        nguon_bac_a: nguonBacA,
      });
    }
  }

  if (taiNgay) {
    const rankTt = (tt) => (
      tt === 'CON_HIEU_LUC' || tt === 'HET_HIEU_LUC_MOT_PHAN' ? 0
        : tt === 'CHUA_CO_HIEU_LUC' ? 1
          : tt === 'HET_HIEU_LUC' ? 3 : 2
    );
    items.sort((a, b) => rankTt(a.tinh_trang) - rankTt(b.tinh_trang));
  }

  const ketQua = items.slice(0, maxItems);

  // Liên kết tất định điều khoản NGUYEN_VAN_NGUON_A theo regex "Điều <số>" trong dieu_kien / phu_luc
  const dkTheoSlug = new Map();
  for (const vb of store.dieuKhoan?.nguyen_van_nguon_a || []) {
    if (!vb?.slug) continue;
    const byDieu = new Map();
    for (const c of vb.dieu_khoan || []) {
      if (c?.dieu === undefined || c?.dieu === null) continue;
      const key = String(c.dieu).toLowerCase();
      const prev = byDieu.get(key);
      if (!prev || (c.khoan == null && c.diem == null && (prev.khoan != null || prev.diem != null))) {
        byDieu.set(key, c);
      }
    }
    dkTheoSlug.set(vb.slug, byDieu);
  }

  const dieuKhoanLienQuan = [];
  const seenClauseIds = new Set();
  const reDieu = /Điều\s+(\d+[a-z]?)/gi;
  for (const item of ketQua) {
    const itemClauseIds = [];
    const seenItemIds = new Set();
    const byDieu = item.slug ? dkTheoSlug.get(item.slug) : null;
    if (byDieu) {
      const vanBanQuet = [item.dieu_kien, item.phu_luc].filter(Boolean).join(' ');
      if (vanBanQuet) {
        reDieu.lastIndex = 0;
        let match;
        while ((match = reDieu.exec(vanBanQuet)) !== null) {
          const clause = byDieu.get(match[1].toLowerCase());
          if (!clause) continue;
          const cid = clause.id || `vb:${item.slug}:d:${clause.dieu}`;
          if (!seenItemIds.has(cid)) {
            seenItemIds.add(cid);
            itemClauseIds.push(cid);
          }
          if (!seenClauseIds.has(cid)) {
            seenClauseIds.add(cid);
            dieuKhoanLienQuan.push({
              id: cid,
              so_hieu: item.so_hieu,
              slug: item.slug,
              dieu: String(clause.dieu),
              trang_thai_dieu: clause.trang_thai_dieu || 'HIEU_LUC',
              van: clause.van || null,
            });
          }
        }
      }
    }
    item.dieu_khoan_ids = itemClauseIds;
  }

  // Luôn kèm Điều 4 & Điều 13 (cùng Điều 18, 19, 7) Nghị định 15/2018/NĐ-CP cho mã HS thuộc diện kiểm tra ATTP;
  // nếu `cong_dung` chứa ý sản xuất nội bộ / gia công xuất khẩu / không bán, đánh dấu nổi miễn tự công bố (Đ.4.2) & miễn kiểm tra ATTP (Đ.13.7).
  const congDungRaw = cong_dung ?? congDung ?? null;
  const congDungPhanTich = phanTichCongDungMienAttp(congDungRaw);
  const SO_HIEU_ATTP_KHOA = new Set([
    khoa('15/2018/NĐ-CP'),
    khoa('15/2024/TT-BYT'),
    khoa('27/2026/TT-BYT'),
    khoa('28/2026/TT-BCT'),
    khoa('22/2026/TT-BNNMT'),
  ]);
  const laMucAttp = (it) => {
    const conHl = it.tinh_trang === 'CON_HIEU_LUC' || it.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN';
    if (!conHl) return false;
    return it.loai_tac_dong === 'KIEM_TRA_ATTP' || SO_HIEU_ATTP_KHOA.has(khoa(it.so_hieu || ''));
  };
  const attpItems = ketQua.filter(laMucAttp);
  let mienTruTheoCongDung = null;
  if (attpItems.length > 0) {
    const nd15Doc = chonBanGhi(store.byKhoa?.get(khoa('15/2018/NĐ-CP')), khoa('15/2018/NĐ-CP'));
    const nd15Tt = nd15Doc
      ? (taiNgay ? tinhTinhTrangTaiNgay(nd15Doc, taiNgay, store)?.tinh_trang_tai_ngay : nd15Doc.tinh_trang)
      : null;
    const nd15ConHieuLuc = nd15Tt === 'CON_HIEU_LUC' || nd15Tt === 'HET_HIEU_LUC_MOT_PHAN';
    const byDieuNd15 = dkTheoSlug.get('15-2018-nd-cp');
    if (nd15ConHieuLuc && byDieuNd15) {
      const vaiTroTheoDieu = new Map([
        ['4', 'Miễn tự công bố nếu chỉ dùng sản xuất nội bộ hoặc sản xuất, gia công hàng xuất khẩu không tiêu thụ trong nước (khoản 2 Điều 4)'],
        ['13', 'Miễn kiểm tra nhà nước về ATTP nhập khẩu đối với nguyên liệu sản xuất nội bộ / gia công XK (khoản 7) và các trường hợp tại Điều 13'],
        ['18', 'Hồ sơ đăng ký kiểm tra ATTP nhập khẩu theo phương thức giảm / thông thường / chặt'],
        ['19', 'Trình tự và thời hạn kiểm tra ATTP nhập khẩu (03 ngày làm việc / 07 ngày làm việc)'],
        ['7', 'Hồ sơ đăng ký bản công bố sản phẩm nhập khẩu (nếu thuộc diện Điều 6)'],
      ]);
      const dieuUuTien = ['4', '13', '18', '19', '7'];
      const injectedIds = [];
      for (const dKey of dieuUuTien) {
        const clause = byDieuNd15.get(dKey);
        if (!clause) continue;
        const cid = clause.id || idDieuKhoan('15-2018-nd-cp', clause.dieu, clause.khoan ?? null, clause.diem ?? null);
        injectedIds.push(cid);
        const laNoiBat = Boolean(congDungPhanTich.co_dau_hieu_mien && (dKey === '4' || dKey === '13'));
        const existingIdx = dieuKhoanLienQuan.findIndex((x) => x.id === cid);
        if (existingIdx === -1) {
          dieuKhoanLienQuan.push({
            id: cid,
            so_hieu: nd15Doc?.so_hieu || '15/2018/NĐ-CP',
            slug: '15-2018-nd-cp',
            dieu: String(clause.dieu),
            ...(clause.khoan != null ? { khoan: clause.khoan } : {}),
            trang_thai_dieu: clause.trang_thai_dieu || 'HIEU_LUC',
            van: clause.van || null,
            vai_tro_attp: vaiTroTheoDieu.get(dKey) || null,
            ...(laNoiBat ? { noi_bat_theo_cong_dung: true } : {}),
          });
        } else if (laNoiBat) {
          dieuKhoanLienQuan[existingIdx] = {
            ...dieuKhoanLienQuan[existingIdx],
            vai_tro_attp: vaiTroTheoDieu.get(dKey) || dieuKhoanLienQuan[existingIdx].vai_tro_attp || null,
            noi_bat_theo_cong_dung: true,
          };
        }
        seenClauseIds.add(cid);
      }
      for (const it of attpItems) {
        const merged = [...new Set([...(it.dieu_khoan_ids || []), ...injectedIds])];
        it.dieu_khoan_ids = merged;
      }
      if (congDungPhanTich.co_dau_hieu_mien) {
        dieuKhoanLienQuan.sort((a, b) => (b.noi_bat_theo_cong_dung ? 1 : 0) - (a.noi_bat_theo_cong_dung ? 1 : 0));
      }
    }
    if (congDungPhanTich.cong_dung_goc || congDungPhanTich.co_dau_hieu_mien) {
      mienTruTheoCongDung = congDungPhanTich;
    }
  }

  // Phân nhóm thuần dữ liệu theo trạng thái hiệu lực & tác động cắt giảm trên ketQua
  const nhomTheoTrangThai = {
    dang_ap_dung: [],
    cat_giam: [],
    het_hieu_luc_hoac_sap_co_hieu_luc: [],
  };
  for (const x of ketQua) {
    const hieuLuc = x.tinh_trang === 'CON_HIEU_LUC' || x.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN';
    if (x.loai_tac_dong !== 'CAT_GIAM_KIEM_TRA' && hieuLuc) {
      nhomTheoTrangThai.dang_ap_dung.push(x);
    } else if (x.loai_tac_dong === 'CAT_GIAM_KIEM_TRA' && hieuLuc) {
      nhomTheoTrangThai.cat_giam.push(x);
    } else {
      nhomTheoTrangThai.het_hieu_luc_hoac_sap_co_hieu_luc.push(x);
    }
  }

  // Cờ kiểm tra CAS tất định: Chương 28/29/38 hoặc khớp slug / mã HS trong casIndex
  const chuong = maChuan.slice(0, 2);
  const laChuongHoaChat = ['28', '29', '38'].includes(chuong);
  const casEntries = Array.isArray(store.allCasEntries)
    ? store.allCasEntries
    : [
        ...Object.values(store.casIndex?.theo_cas || {}).flat(),
        ...(store.casIndex?.khong_co_cas || []),
      ];
  const casVbList = Array.isArray(store.casIndex?.van_ban) ? store.casIndex.van_ban : [];
  const casDocKhopSet = new Set();
  let khopCasMaHs = false;

  for (const vb of casVbList) {
    const vbSlug = typeof vb === 'string' ? vb : vb?.slug;
    if (vbSlug && matchedSlugs.has(vbSlug)) {
      casDocKhopSet.add(vb?.so_hieu || vbSlug);
    }
  }
  for (const entry of casEntries) {
    if (entry?.slug && matchedSlugs.has(entry.slug)) {
      casDocKhopSet.add(entry.so_hieu || entry.slug);
    }
    if (entry?.ma_hs) {
      const casHs = String(entry.ma_hs).replace(/[.\s-]/g, '').trim();
      if (/^\d{4,8}$/.test(casHs) && (maChuan.startsWith(casHs) || casHs.startsWith(maChuan))) {
        khopCasMaHs = true;
      }
    }
  }
  const khopCasDoc = casDocKhopSet.size > 0 || khopCasMaHs;
  const canKiemCas = Boolean(laChuongHoaChat || khopCasDoc);
  let lyDoKiemCas = null;
  if (canKiemCas) {
    const docTag = casDocKhopSet.size > 0 ? Array.from(casDocKhopSet).join(', ') : null;
    if (laChuongHoaChat && khopCasDoc) {
      lyDoKiemCas = `Mã HS thuộc Chương ${chuong} (nhóm hóa chất) và khớp danh mục kiểm soát CAS${docTag ? ` (${docTag})` : ''} — cần tra plhq_tra_cas để đối chiếu tên chất/mã CAS.`;
    } else if (laChuongHoaChat) {
      lyDoKiemCas = `Mã HS thuộc Chương ${chuong} (hóa chất / sản phẩm hóa chất) — cần tra plhq_tra_cas để đối chiếu danh mục và ngưỡng kiểm soát theo mã CAS.`;
    } else {
      lyDoKiemCas = `Mã HS khớp ${docTag ? `văn bản kiểm soát CAS (${docTag})` : 'tiền tố mã HS trong cas-index'} — cần tra plhq_tra_cas để đối chiếu mã CAS cụ thể.`;
    }
  }

  const canhBao = [];
  if (mienTruTheoCongDung?.co_dau_hieu_mien && mienTruTheoCongDung.thong_diep_noi_bat) {
    canhBao.push(mienTruTheoCongDung.thong_diep_noi_bat);
  }
  if (ngoaiBieuThue.length > 0) {
    canhBao.push(
      `Cảnh báo canh_bao_ma: khóa ${ngoaiBieuThue.join(', ')} không có trong biểu thuế đối chiếu (có thể là mã AHTN cũ hoặc trích lệch) — dừng và đối chiếu lại văn bản gốc.`,
    );
  }
  if (items.some((x) => x.tinh_trang === 'HET_HIEU_LUC')) {
    canhBao.push(`Có văn bản đã HET_HIEU_LUC${taiNgay ? ` tại ngày ${taiNgay}` : ''} trong kết quả — kiểm tra văn bản thay thế trước khi áp dụng.`);
  }
  if (items.some((x) => !x.hieu_luc_da_doi_chieu)) {
    canhBao.push('Có văn bản chưa đối chiếu hiệu lực nguồn bậc A (hieu_luc_da_doi_chieu: false).');
  }

  const tl8 = store.hsIndexTheoMa?.tien_le_tb_tchq?.theo_ma_8?.[maChuan] || null;
  const tl4 = maChuan.length >= 4 ? store.hsIndexTheoMa?.tien_le_tb_tchq?.theo_nhom_4?.[maChuan.slice(0, 4)] || null : null;
  const anhXaAhtnCu = tongHopAnhXaAhtnCu(store, maChuan, ngoaiBieuThue, maMap, taiNgay);
  if (anhXaAhtnCu?.chieu_di?.length > 0) {
    const goiY = anhXaAhtnCu.chieu_di.map((x) => `${x.ma_cu} → ${x.hs_moi} (${x.loai || 'anh_xa'})`).join('; ');
    canhBao.push(
      `Tham khảo ánh xạ AHTN cũ sang EN2022 (BO_TRO): ${goiY} — chỉ để đối chiếu văn bản gốc, không tự áp mã.`,
    );
  }
  for (const itemAx of anhXaAhtnCu?.chieu_nguoc || []) {
    if (!itemAx.van_ban.length) continue;
    const vbTomTat = [...new Set(itemAx.van_ban.map((v) => `${v.so_hieu} (${v.loai_tac_dong})`))].join(', ');
    canhBao.push(
      `Tham khảo ánh xạ AHTN cũ (BO_TRO — KHÔNG trộn vào LUAT): mã cũ ${itemAx.ma_cu} → ${itemAx.hs_moi} (${itemAx.loai || 'anh_xa'}) có quy định tại ${vbTomTat} — đối chiếu văn bản gốc trước khi áp dụng.`,
    );
  }

  const ct28Raw = store.hsIndexTheoMa?.chuyen_tiep_hs_2028
    || (store.root ? docAnhXaAhtn(store.root)?.chuyen_tiep_hs_2028 : null)
    || null;
  let canhBaoChuyenTiepHs2028 = null;
  if (ct28Raw) {
    const ngayApDung2028 = ct28Raw.ngay_ap_dung_du_kien || '2028-01-01';
    const ngayMoc2028 = taiNgay || store.phien_ban || homNay();
    const daDenMoc2028 = Boolean(ngayMoc2028 >= ngayApDung2028);
    const m28 = ct28Raw.mapping_2022_2028 && typeof ct28Raw.mapping_2022_2028 === 'object' ? ct28Raw.mapping_2022_2028 : {};
    const anhXa2028Khop = [];
    for (const prefixLen of [8, 6, 4]) {
      if (maChuan.length < prefixLen) continue;
      const k22 = maChuan.slice(0, prefixLen);
      if (Object.hasOwn(m28, k22)) {
        anhXa2028Khop.push({ ma_2022: k22, ...m28[k22] });
      }
    }
    const phienBanAhtnDangAp = [
      ...new Set(
        (nhomTheoTrangThai.dang_ap_dung || [])
          .map((x) => {
            const edgeOrig = (maMap[x.khoa_hs] || []).find((e) => e.so_hieu === x.so_hieu);
            return edgeOrig?.phien_ban_ahtn || null;
          })
          .filter(Boolean),
      ),
    ];
    const soDongCu = (nhomTheoTrangThai.dang_ap_dung || []).filter((x) => {
      const edgeOrig = (maMap[x.khoa_hs] || []).find((e) => e.so_hieu === x.so_hieu);
      const pb = edgeOrig?.phien_ban_ahtn;
      return pb === 'AHTN_2017' || pb === 'AHTN_2022';
    }).length;
    const thongDiep28 = anhXa2028Khop.length > 0
      ? `Mã HS ${maChuan} có ${anhXa2028Khop.length} quy tắc ánh xạ sang AHTN 2028 (tham chiếu danh mục chính sách).`
      : daDenMoc2028 && soDongCu > 0
        ? `Đã qua mốc dự kiến AHTN 2028 (${ngayApDung2028}): có ${soDongCu} dòng chính sách vẫn khai theo ${phienBanAhtnDangAp.join('/') || 'AHTN cũ'} — kiểm tra tương quan sang AHTN 2028 trước khi áp.`
        : `Khung chuyển tiếp ${ct28Raw.chuan_anh_xa || 'hs-2028-migration@1'} sẵn sàng (mốc dự kiến ${ngayApDung2028}; hiện vẫn tra theo AHTN 2022).`;
    if ((daDenMoc2028 && soDongCu > 0) || anhXa2028Khop.length > 0) {
      canhBao.push(`Chuyển tiếp AHTN 2028 (${ct28Raw.chuan_anh_xa || 'hs-2028-migration@1'}): ${thongDiep28}`);
    }
    canhBaoChuyenTiepHs2028 = {
      chuan_anh_xa: ct28Raw.chuan_anh_xa || 'hs-2028-migration@1',
      trang_thai: ct28Raw.trang_thai || 'SAN_SANG_KHUNG_CHO_CONG_BO_AHTN_2028',
      ngay_ap_dung_du_kien: ngayApDung2028,
      da_den_moc_2028: daDenMoc2028,
      so_dong_chinh_sach_ahtn_cu: soDongCu,
      phien_ban_ahtn_dang_ap: phienBanAhtnDangAp,
      anh_xa_2028_khop: anhXa2028Khop,
      thong_diep: thongDiep28,
    };
  }

  return {
    ma_hs: maChuan,
    nut_bieu: `bieu:${maChuan}`,
    ...(taiNgay ? { tai_ngay: taiNgay } : {}),
    ranh_gioi: RANH_GIOI_HS_DA_BIET,
    tong_khoa_khop: matchedKeys.length,
    tong_truoc_gioi_han: items.length,
    tong: ketQua.length,
    can_kiem_cas: canKiemCas,
    ly_do_kiem_cas: lyDoKiemCas,
    nhom_theo_trang_thai: nhomTheoTrangThai,
    dieu_khoan_lien_quan: dieuKhoanLienQuan,
    canh_bao_ma: ngoaiBieuThue,
    canh_bao_ngoai_bieu_thue: ngoaiBieuThue,
    canh_bao: canhBao,
    ...(anhXaAhtnCu ? { anh_xa_ahtn_cu: anhXaAhtnCu } : {}),
    ...(mienTruTheoCongDung ? { mien_tru_theo_cong_dung: mienTruTheoCongDung } : {}),
    ...(canhBaoChuyenTiepHs2028 ? { canh_bao_chuyen_tiep_hs_2028: canhBaoChuyenTiepHs2028 } : {}),
    mat_do_tb_tchq_tham_khao: tl8 || tl4
      ? {
          ma_8: tl8,
          nhom_4: tl4,
          ghi_chu: 'Chỉ số mật độ tham khảo bậc C; tra cứu chi tiết tiền lệ thuộc hs-code-api.',
        }
      : null,
    ket_qua: ketQua,
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
  };
}

function parseNgayUtcMs(ymd) {
  const m = String(ymd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Liệt kê văn bản có `het_hieu_luc_tu` trong vòng `<= trong_so_ngay` ngày tính từ `hom_nay`,
 * sắp tăng dần theo ngày hết hiệu lực.
 */
export function lietKeSapHetHieuLuc(store, { trong_so_ngay = 60, hom_nay } = {}) {
  const ngayMoc = String(hom_nay || store.phien_ban || homNay()).trim();
  const mocMs = parseNgayUtcMs(ngayMoc);
  const soNgay = Number.isFinite(Number(trong_so_ngay)) ? Math.max(0, Number(trong_so_ngay)) : 60;

  if (mocMs === null) {
    return {
      hom_nay: ngayMoc,
      trong_so_ngay: soNgay,
      loi: `Ngày mốc không hợp lệ (cần YYYY-MM-DD): "${ngayMoc}".`,
      tong: 0,
      ket_qua: [],
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const ds = [];
  for (const doc of store.registry?.van_ban || []) {
    if (!doc.het_hieu_luc_tu) continue;
    const expMs = parseNgayUtcMs(doc.het_hieu_luc_tu);
    if (expMs === null) continue;
    const conLai = Math.round((expMs - mocMs) / 86400000);
    if (conLai < 0 || conLai > soNgay) continue;

    const ng = doc.quan_he_nguoc || {};
    ds.push({
      so_hieu: doc.so_hieu,
      loai: doc.loai || null,
      ten: doc.ten || null,
      co_quan: doc.co_quan || null,
      tinh_trang: doc.tinh_trang || 'CHUA_XAC_MINH',
      hieu_luc_tu: doc.hieu_luc_tu || null,
      het_hieu_luc_tu: doc.het_hieu_luc_tu,
      so_ngay_con_lai: conLai,
      con_lai_ngay: conLai,
      hieu_luc_da_doi_chieu: doc.xac_minh?.hieu_luc_da_doi_chieu === true,
      bi_thay_the_boi: [...new Set((ng.bi_thay_the_boi || []).map((e) => e.tu))],
      bi_bai_bo_boi: [...new Set((ng.bi_bai_bo_boi || []).map((e) => e.tu))],
      nguon_bac_a: locNguonBacA(doc, store.nguonUyTin),
      ghi_chu: doc.ghi_chu || null,
    });
  }

  ds.sort((a, b) => a.het_hieu_luc_tu.localeCompare(b.het_hieu_luc_tu) || a.so_hieu.localeCompare(b.so_hieu));

  return {
    hom_nay: ngayMoc,
    trong_so_ngay: soNgay,
    tong: ds.length,
    ket_qua: ds,
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
  };
}

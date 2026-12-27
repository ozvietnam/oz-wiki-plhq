// Đường thứ hai của luồng 11 (TB-TCHQ / TB-CHQ → kho tiền lệ hs-code-api): đóng gói lô từ
// `data/customs/processed/tb-noi-dung/<slug>.json` (PDF gốc customs.gov.vn đã trích) thay vì từ
// tệp "detail" của tracuuhs.com. Dùng cho thông báo đã vào sổ đăng ký nhưng tracuuhs chưa mở.
//
// PDF của Cục Hải quan từ 2025 gần như toàn ảnh scan ⇒ chữ đọc bằng OCR có nhiễu (mất dấu, lẫn
// ký tự, số hiệu bị dấu đỏ đè). Vì vậy KHÔNG tin một lần đọc: mỗi bản ghi chỉ vào lô khi HAI LẦN
// ĐỌC ĐỘC LẬP khớp nhau —
//   (1) sổ đăng ký (registry/van-ban/<slug>.yaml): người/agent đã đối chiếu PDF bậc A, ghi số hiệu,
//       ngày ký, tên hàng, mã kết luận, SHA-256 của chính tệp PDF;
//   (2) máy đọc PDF (tools/trich-noi-dung-tb.mjs): mã kết luận + chuỗi "thuộc nhóm … mã số …".
// và chuỗi kết luận (toàn chữ trích từ Danh mục hàng hoá XNK) được đối chiếu TỪNG ĐOẠN với chính
// Danh mục (biểu thuế của hs-code-api) rồi mới ghi theo chữ của Danh mục. Đoạn nào không khớp
// ⇒ cả bản ghi vào danh sách "cần xử tay". Thà thiếu còn hơn sai; không suy luận, không gọi LLM.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { boDau, fold1 } from './tb-tchq.mjs';

// ---------------------------------------------------------------- khoá số hiệu

/**
 * Khoá so khớp thông báo: số + cơ quan + NĂM (số TB đánh lại theo từng năm).
 *   "10280/TB-CHQ/2026" → { so: '10280', cq: 'CHQ', nam: '2026' }
 *   "503/TB-TCHQ" + ngày '2018-01-26' → { so: '503', cq: 'TCHQ', nam: '2018' }
 */
export function khoaThongBao(soHieu, ngay = null) {
  const m = String(soHieu ?? '').toUpperCase().replace(/\s+/g, '')
    .match(/^0*(\d+)\/TB[-–]?(TCHQ|CHQ)(?:\/((?:19|20)\d{2}))?$/);
  if (!m) return null;
  const nam = m[3] || (/^(19|20)\d{2}/.test(String(ngay ?? '')) ? String(ngay).slice(0, 4) : null);
  return { so: m[1], cq: m[2], nam, khoa: `${m[1]}|${m[2]}|${nam || '?'}` };
}

/**
 * Tập khoá "số|cơ quan|năm" của kho tiền lệ hs-code-api (data/precedents.json).
 * Bản ghi kho KHÔNG ghi năm (year null, không issuedDate) không khớp được theo năm ⇒ thêm khoá
 * "số|cơ quan|?|<mã 8 số>": cùng số + cùng mã mà kho không rõ năm thì coi là đã có (bên nhận cũng
 * bỏ qua bản trùng số + mã khi gộp), tránh gửi lại văn bản kho đang giữ.
 */
export function khoaTrongKhoTienLe(kho) {
  const co = new Set();
  for (const [ma, ds] of Object.entries(kho || {})) {
    for (const p of Array.isArray(ds) ? ds : []) {
      const nam = String(p?.issuedDate || '').slice(0, 4) || (p?.year ? String(p.year) : null);
      const k = khoaThongBao(p?.tbTchqNumber, nam);
      if (!k) continue;
      co.add(k.nam ? k.khoa : `${k.so}|${k.cq}|?|${String(p?.outcomeHs || p?.outcome || ma).replace(/\D/g, '')}`);
    }
  }
  return co;
}

// ---------------------------------------------------------------- chữ đã bỏ dấu

/** Bỏ dấu, hạ chữ, chỉ giữ a-z0-9 (không giữ độ dài) — để so hai lần đọc lệch dấu/khoảng trắng. */
export function gapChu(s) {
  return boDau(String(s ?? '').normalize('NFC')).toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** Các từ (bỏ dấu, ≥ 3 ký tự) — cùng cách đếm với `foldWords` bên hs-code-api. */
export function tachTu(s) {
  return boDau(String(s ?? '').normalize('NFC')).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
}

/** Khoảng cách sửa (Levenshtein) hai hàng — đủ cho chuỗi vài trăm ký tự. */
export function khoangCachSua(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let truoc = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const nay = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const doi = truoc[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      nay[j] = Math.min(doi, truoc[j] + 1, nay[j - 1] + 1);
    }
    truoc = nay;
  }
  return truoc[b.length];
}

/** Tỉ lệ từ của `moTa` có mặt trong `vanBan` (bước chống bịa: mô tả phải nằm trong văn bản gốc). */
export function tyLeTuCoTrongVanBan(moTa, vanBan) {
  const can = [...new Set(tachTu(moTa))];
  if (!can.length) return 0;
  const co = new Set(tachTu(vanBan));
  // OCR hay dính/tách chữ → cho phép khớp khi từ nằm trong chuỗi dính liền của văn bản
  const lien = gapChu(vanBan);
  return can.filter((w) => co.has(w) || (w.length >= 5 && lien.includes(w))).length / can.length;
}

// ---------------------------------------------------------------- đọc phần đầu PDF (OCR)

/** Số hiệu có đọc được ở phần đầu văn bản không — chịu nhiễu OCR quanh "/TB-CHQ". */
export function soHieuThayTrongDau(chu, so) {
  const dau = String(chu ?? '').slice(0, 1800);
  const ds = String(so ?? '').replace(/\D/g, '');
  if (!ds) return false;
  const soRe = [...ds].join('[ \\t]?');
  // "Số: 10280 /TB-CHQ", "só. 10280 /TB-CHỌQ", "Số: 1175/TB-CHQ" — phải dính liền ký hiệu TB
  return new RegExp(`(?<![\\d.,/])${soRe}[ \\t]{0,2}[/|l][ \\t]{0,2}TB[ \\t]?[-–—.]?[ \\t]?T?[CG][ \\t]?H`, 'i').test(dau);
}

/** Ngày trên dòng chữ ký số của Cổng Hải quan: "Thời gian ký: 09/02/2026 10:21:54 +07:00" → 2026-02-09. */
export function ngayKySo(chu) {
  const m = boDau(String(chu ?? '').slice(0, 1200)).match(/Thoi\s*gian\s*ky\s*[:.]?\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*((?:19|20)\d{2})/i);
  if (!m) return null;
  const [, d, th, y] = m;
  if (+d < 1 || +d > 31 || +th < 1 || +th > 12) return null;
  return `${y}-${String(+th).padStart(2, '0')}-${String(+d).padStart(2, '0')}`;
}

/** Mọi mã 8 số đứng sau chữ "mã số" trong văn bản (đã chuẩn hoá, không trùng), theo thứ tự gặp. */
export function cacMa8SoSauChuMaSo(chu) {
  const f = boDau(String(chu ?? '').normalize('NFC')).toLowerCase();
  const ra = [];
  for (const m of f.matchAll(/ma\s*s\s*o\s*[.:]?\s*(\d{4})\s*[.,]?\s*(\d{2})\s*[.,]?\s*(\d{2})(?!\d)/g)) {
    const ma = `${m[1]}${m[2]}${m[3]}`;
    if (!ra.includes(ma)) ra.push(ma);
  }
  return ra;
}

// ---------------------------------------------------------------- sổ đăng ký

/** SHA-256 của tệp PDF mà sổ đăng ký đã ghi khi đối chiếu nguồn bậc A. */
export function sha256TrongSo(vb) {
  const m = String(vb?.xac_minh?.pham_vi || '').match(/SHA-?256[:\s]+([0-9a-f]{64})/i);
  return m ? m[1].toLowerCase() : null;
}

/** URL tệp PDF gốc trên files.customs.gov.vn ghi trong `nguon` của sổ. */
export function urlPdfTrongSo(vb) {
  for (const n of vb?.nguon || []) {
    const u = String(n?.url || '');
    if (/^https:\/\/files\.customs\.gov\.vn\/.+\.(pdf|PDF)$/.test(u)) return u;
  }
  return null;
}

/** Mã 8 số mà sổ đăng ký ghi là kết luận (tiêu đề + ghi chú + phạm vi đối chiếu). */
export function maTrongSo(vb) {
  const ra = [];
  for (const truong of [vb?.ten, vb?.ghi_chu, vb?.xac_minh?.pham_vi]) {
    for (const ma of cacMa8SoSauChuMaSo(truong)) if (!ra.includes(ma)) ra.push(ma);
  }
  // sổ dựng từ chỉ mục tracuuhs ghi tiêu đề "Phân loại mã HS theo tracuuhs.com (3926.90.99)"
  const mTen = String(vb?.ten || '').match(/\((\d{4})\.(\d{2})\.(\d{2})\)\s*$/);
  if (mTen && !ra.includes(`${mTen[1]}${mTen[2]}${mTen[3]}`)) ra.push(`${mTen[1]}${mTen[2]}${mTen[3]}`);
  return ra;
}

const NHAN_SAN_XUAT = /(?:nhà|hãng|đơn vị|cơ sở|công ty)\s+(?:sản\s*xuất|sx|chế\s*tạo|cung\s*cấp)|\bNSX\b|nhà\s*SX/i;
// Khớp bộ lọc bên nhận (scripts/validate-community.mjs) + pháp nhân Việt Nam
const DAU_HIEU_DOANH_NGHIEP = /\b(Inc|Ltd|LLC|GmbH|B\.?V|S\.?A|AG|Co\.,?|Corp(oration)?|Group|JSC|Pte|Sdn\s+Bhd|Limited)\b\.?(?![-\d])|\b(?:Công\s*ty|Cty|TNHH|Cổ\s*phần|Tập\s*đoàn|Doanh\s*nghiệp|Chi\s*nhánh|Hợp\s*tác\s*xã)\b|\bMST\s*[:.]?\s*\d{6,}|mã\s*số\s*thuế|tờ\s*khai/i;

const DUOI_PHAP_NHAN = /^\s*(?:Inc|Ltd|LLC|GmbH|B\.?V|S\.?A|AG|Co|Corp(?:oration)?|Group|JSC|Pte|Sdn\s+Bhd|Limited)\b[\s.]*(?:Ltd|Inc)?[\s.]*$/i;

const canNgoac = (s) => {
  const n = (re) => (String(s).match(re) || []).length;
  return n(/\(/g) === n(/\)/g) && n(/“/g) === n(/”/g) && n(/"/g) % 2 === 0;
};

/** Tách theo dấu phân cách ở NGOÀI ngoặc đơn (ngoặc lồng vẫn giữ nguyên một mệnh đề). */
function tachNgoaiNgoac(s, dau) {
  const ra = [];
  let sau = 0;
  let cur = '';
  for (const c of String(s)) {
    if (c === '(') sau += 1;
    if (c === ')') sau = Math.max(0, sau - 1);
    if (c === dau && sau === 0) { ra.push(cur); cur = ''; } else cur += c;
  }
  ra.push(cur);
  return ra;
}

/**
 * Mô tả hàng lấy từ sổ đăng ký (đã đối chiếu PDF bậc A), bỏ mã số, bỏ nhà sản xuất / doanh nghiệp.
 * Trả { moTa, lyDo } — moTa null thì lyDo nói vì sao không dùng được.
 *
 * Mẫu ghi chú của sổ: "Xác định trước mã số mặt hàng <TÊN> (<đặc tính; …>) thuộc nhóm NN.NN, … mã số …".
 * Mẫu tiêu đề:        "Thông báo về kết quả … (<TÊN, đặc tính>, mã số NNNN.NN.NN)".
 */
/** Dấu gạch có khoảng trắng hai bên — dấu ranh "tên khai - mô tả giám định" của kho tiền lệ bên nhận; mô tả một khối không được mang. */
export const GACH_CO_CACH_HAI_BEN = /\s+([-–—])\s+/g;

export function moTaTuSo(vb, { toiDa = 480, toiThieu = 40 } = {}) {
  const ungVien = [];
  const ghi = String(vb?.ghi_chu || '').replace(/\s+/g, ' ').trim();
  const mGhi = ghi.match(/^(?:Xác định trước mã số|Kết quả phân loại|Phân loại)(?:\s+đối với)?\s+mặt hàng\s+([\s\S]+?)[,;]?\s+(?:được\s+phân\s+loại\s+vào|phân\s+loại\s+vào|thuộc)\s+(?:nhóm|phân\s*nhóm|mã\s*số)\s*\d/i);
  if (mGhi) ungVien.push(mGhi[1]);
  const ten = String(vb?.ten || '').replace(/\s+/g, ' ').trim();
  const mTen = ten.match(/\(([\s\S]+?),?\s*mã\s*số\s*\d{4}\.\d{2}\.\d{2}\s*\)\s*$/i);
  if (mTen) ungVien.push(mTen[1]);
  if (!ungVien.length) return { moTa: null, lyDo: 'sổ đăng ký không ghi tên hàng theo mẫu đọc được (ghi_chu / ten)' };

  let loi = 'mô tả từ sổ không đạt';
  // tên nhà sản xuất sổ đã nêu: sau khi bỏ mệnh đề, tên đó không được còn sót ở chỗ khác của mô tả
  // (vd lẫn trong tên máy chủ "… của máy hàn <Hãng> <model>") — còn thì giữ lại cả bản ghi, không tự xoá chữ
  const tenNsx = [...`${ghi} ${ten}`.matchAll(new RegExp(`(?:${NHAN_SAN_XUAT.source})\\s*:?\\s*([^;,)]{2,80})`, 'gi'))]
    .map((m) => m[1].trim().split(/\s+/)[0].replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((t) => t.length >= 3);
  for (const tho of ungVien) {
    let s = tho.trim();
    // "ký, mã hiệu X" là nhãn mục của biểu mẫu (bên nhận chặn) — giữ phần thông tin, bỏ nhãn
    s = s.replace(/\bký\s*,?\s*mã\s*hiệu(?:\s*,\s*chủng\s*loại)?\s*:?\s*/gi, 'mã hiệu ');
    // bỏ mệnh đề nhà sản xuất (tên doanh nghiệp) — tách theo ";" rồi "," ở ngoài ngoặc
    // tên pháp nhân thường có dấu phẩy ("… Co., Ltd") ⇒ bỏ luôn các mẩu đuôi pháp nhân đứng ngay sau
    const boPhanNsx = (md) => {
      const giu = [];
      let dangBo = false;
      for (const phan of tachNgoaiNgoac(md, ',')) {
        if (NHAN_SAN_XUAT.test(phan)) { dangBo = true; continue; }
        if (dangBo && DUOI_PHAP_NHAN.test(phan)) continue;
        dangBo = false;
        giu.push(phan);
      }
      return giu.join(',');
    };
    const locMenhDe = (chuoi) => tachNgoaiNgoac(chuoi, ';').map(boPhanNsx).filter((md) => md.trim()).join(';');
    s = s.replace(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (m0, trong) => {
      const con = locMenhDe(trong).trim().replace(/^[,;\s]+|[,;\s]+$/g, '');
      return con ? `(${con})` : '';
    });
    s = locMenhDe(s);
    s = s.replace(/\s+(?:của|cho|do)\s+(?:Công\s*ty|Cty|Chi\s*nhánh|Tập\s*đoàn|Doanh\s*nghiệp)[^,;()]*/gi, '');
    s = s.replace(/\b\d{4}\.\d{2}\.\d{2}\b/g, '').replace(/\(\s*\)/g, '');
    s = s.replace(/\s{2,}/g, ' ').replace(/\s+([,;.)])/g, '$1').replace(/\(\s+/g, '(').replace(/^[,;\s]+|[,;\s]+$/g, '').trim();
    // Kho tiền lệ bên nhận DÀNH RIÊNG dấu gạch có cách hai bên (" - ", " – ", " — ") làm ranh "tên khai - mô tả sau giám định":
    // hs-code-api scripts/do-hoi-thoai.mjs#napBoThu cắt bộ thử `thu-sach-hai-phan` đúng theo dấu đó. Mô tả lấy từ sổ là MỘT khối;
    // gạch trong đó chỉ là khoảng giá trị / cặp thông số / tên viết tắt ("175°C - 180°C", "DC 9V - 2.77A") ⇒ viết liền gạch,
    // không đổi chữ nào, để bản ghi không bị cắt nhầm thành ca thử hai phần (đo #3306: 3 ca bị cắt giữa thông số điện).
    s = s.replace(GACH_CO_CACH_HAI_BEN, '$1');
    if (s.length > toiDa) {
      // cắt ở ranh giới mệnh đề gần nhất còn cân ngoặc
      let cat = null;
      for (let i = toiDa; i >= toiThieu; i -= 1) {
        if (!/[;,]/.test(s[i] || '')) continue;
        const p = s.slice(0, i).trimEnd();
        const dong = `${p})`;
        if (canNgoac(p)) { cat = p; break; }
        if (canNgoac(dong) && dong.length <= toiDa) { cat = dong; break; }
      }
      s = cat || '';
    }
    if (s.length < toiThieu) { loi = `mô tả từ sổ dưới ${toiThieu} ký tự sau khi bỏ nhà sản xuất / mã số`; continue; }
    if (!canNgoac(s)) { loi = 'mô tả từ sổ lệch ngoặc'; continue; }
    const dn = s.match(DAU_HIEU_DOANH_NGHIEP);
    if (dn) { loi = `mô tả từ sổ còn dấu hiệu doanh nghiệp ("${dn[0]}")`; continue; }
    if (/\d{8}/.test(s.replace(/[.\s]/g, '')) && /mã\s*số/i.test(s)) { loi = 'mô tả từ sổ còn mã số'; continue; }
    const conNsx = tenNsx.find((t) => new RegExp(`(^|[^\\p{L}\\p{N}])${t}($|[^\\p{L}\\p{N}])`, 'iu').test(s));
    if (conNsx) { loi = `mô tả từ sổ còn tên nhà sản xuất ("${conNsx}") ngoài mệnh đề nhà sản xuất`; continue; }
    return { moTa: s, lyDo: null };
  }
  return { moTa: null, lyDo: loi };
}

/** Loại thông báo cho `attributes.loaiTB` — theo sổ, không có thì theo tiêu đề văn bản đọc được. */
export function loaiThongBao(vb, chuDau = '') {
  const l = String(vb?.loai_phan_loai || '');
  if (l === 'XAC_DINH_TRUOC') return 'XAC_DINH_TRUOC';
  if (l === 'KIEM_TRA_XAC_DINH_LAI') return 'KET_QUA_PHAN_LOAI';
  if (l === 'DINH_CHINH') return 'DINH_CHINH';
  const f = boDau(`${vb?.ten || ''}\n${String(chuDau).slice(0, 900)}`).toLowerCase();
  if (/dinh\s*chinh/.test(f)) return 'DINH_CHINH';
  if (/huy\s+thong\s*bao|huy\s*bo/.test(f)) return null;
  if (/xac\s*dinh\s*truoc\s*ma\s*so/.test(f)) return 'XAC_DINH_TRUOC';
  if (/ket\s*qua\s*phan\s*loai/.test(f)) return 'KET_QUA_PHAN_LOAI';
  return null;
}

// ---------------------------------------------------------------- Danh mục (biểu thuế hs-code-api)

const docJsonlGz = (tep) => gunzipSync(readFileSync(tep)).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const boGach = (s) => String(s ?? '').replace(/^[\s\-–—]+/, '').trim();

/** Thư mục biểu thuế mới nhất trong <hs-code-api>/data/bieu-thue/. */
export function thuMucBieuThueMoiNhat(goc) {
  const dir = join(goc, 'data', 'bieu-thue');
  if (!existsSync(dir)) return null;
  const ds = readdirSync(dir).filter((x) => /^\d{4}\.\d{2}\.\d{2}$/.test(x)).sort();
  return ds.length ? join(dir, ds[ds.length - 1]) : null;
}

/**
 * Nạp Danh mục: mọi dòng có mã (4/6/8 số) + mọi dòng tiêu đề không mã của sheet chính, theo thứ tự dòng.
 * Trả { phienBan, theoNhom: Map(hs4 → dòng[]), la: Map(hs8 → dòng) } với dòng = { r, ma, gach, chu }.
 */
export function napDanhMuc(thuMuc) {
  const chinh = docJsonlGz(join(thuMuc, 'bieu-chinh.jsonl.gz'));
  const tieuDe = docJsonlGz(join(thuMuc, 'tieu-de.jsonl.gz'));
  const sheet = chinh.length ? chinh[0].sheet : null;
  return dungDanhMuc(
    chinh.filter((x) => x.sheet === sheet).map((x) => ({ r: x.r, ma: String(x.maChuan || ''), gach: x.gach, chu: boGach(x.moTaVi) })),
    tieuDe.filter((x) => x.sheet === sheet && x.maSau && Number(x.gach) >= 1).map((x) => ({ r: x.r, ma: '', gach: x.gach, chu: boGach(x.chu), maSau: String(x.maSau) })),
    thuMuc.split(/[\\/]/).pop(),
  );
}

/** Dựng chỉ mục Danh mục từ danh sách dòng (tách riêng để test không cần tệp nén). */
export function dungDanhMuc(dongCoMa, dongTieuDe, phienBan = null) {
  const theoNhom = new Map();
  const la = new Map();
  const them = (hs4, d) => { if (!theoNhom.has(hs4)) theoNhom.set(hs4, []); theoNhom.get(hs4).push(d); };
  for (const d of dongCoMa) {
    if (!/^\d{4}(\d{2}(\d{2})?)?$/.test(d.ma)) continue;
    them(d.ma.slice(0, 4), d);
    if (d.ma.length === 8 && !la.has(d.ma)) la.set(d.ma, d);
  }
  for (const d of dongTieuDe) if (/^\d{4}/.test(d.maSau || '')) them(d.maSau.slice(0, 4), d);
  for (const ds of theoNhom.values()) ds.sort((a, b) => a.r - b.r);
  return { phienBan, theoNhom, la };
}

/**
 * Chuỗi cha của một mã 8 số theo số gạch: [nhóm (0 gạch), dòng 1 gạch, …, chính dòng lá].
 * null nếu mã không có trong Danh mục hoặc thiếu một tầng (dữ liệu lệch — không đoán).
 */
export function chuoiChaTrongDanhMuc(danhMuc, hs8) {
  const laDong = danhMuc.la.get(hs8);
  const ds = danhMuc.theoNhom.get(String(hs8).slice(0, 4));
  if (!laDong || !ds) return null;
  const i = ds.indexOf(laDong);
  if (i < 0) return null;
  const chuoi = [laDong];
  let can = laDong.gach - 1;
  for (let k = i - 1; k >= 0 && can >= 0; k -= 1) {
    if (ds[k].gach === can) { chuoi.unshift(ds[k]); can -= 1; }
  }
  if (can >= 0 || chuoi[0].gach !== 0) return null;
  return chuoi;
}

// ---------------------------------------------------------------- chuỗi kết luận

const cham = (hs) => (hs.length === 4 ? `${hs.slice(0, 2)}.${hs.slice(2)}`
  : hs.length === 6 ? `${hs.slice(0, 4)}.${hs.slice(4)}` : `${hs.slice(0, 4)}.${hs.slice(4, 6)}.${hs.slice(6)}`);
const gachDau = (n) => (n > 0 ? `${Array.from({ length: n }, () => '-').join(' ')} ` : '');

/** Bỏ dấu, hạ chữ, giữ a-z0-9 và dấu gạch (số gạch đầu dòng phân biệt các tầng "Loại khác"). */
export function gapChuGiuGach(s) {
  return boDau(String(s ?? '').normalize('NFC')).toLowerCase().replace(/[–—]/g, '-').replace(/[^a-z0-9-]+/g, '');
}

/** Cắt đuôi "tại Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam" khỏi chuỗi kết luận đọc từ PDF. */
export function thanChuoiKetLuan(lyDo) {
  const t = String(lyDo ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  // fold1 giữ nguyên độ dài (mỗi ký tự → 1 ký tự) nên chỉ số tìm được trỏ đúng vào chuỗi gốc
  const i = fold1(t).search(/\btai\s*danh\s*\.?\s*muc\b/);
  return i > 0 ? t.slice(0, i) : t;
}

/**
 * So khớp toàn cục chuỗi mong đợi `mong` (mỗi ký tự mang nhãn `nhan[i]`) với chuỗi đọc được `doc`.
 * Trả { khoangCach, loiTheoNhan: Map(nhãn → số lỗi) } — lỗi thay/xoá tính cho nhãn của ký tự mong đợi,
 * ký tự thừa trong `doc` tính cho nhãn của ký tự mong đợi kế tiếp (hết thì nhãn cuối).
 */
export function soKhopCoNhan(mong, nhan, doc) {
  const m = mong.length;
  const n = doc.length;
  const W = n + 1;
  const d = new Uint16Array((m + 1) * W);
  for (let j = 0; j <= n; j += 1) d[j] = j;
  for (let i = 1; i <= m; i += 1) {
    d[i * W] = i;
    const ci = mong.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const doi = d[(i - 1) * W + j - 1] + (ci === doc.charCodeAt(j - 1) ? 0 : 1);
      const xoa = d[(i - 1) * W + j] + 1;
      const chen = d[i * W + j - 1] + 1;
      d[i * W + j] = doi < xoa ? (doi < chen ? doi : chen) : (xoa < chen ? xoa : chen);
    }
  }
  const loiTheoNhan = new Map();
  const cong = (k) => loiTheoNhan.set(k, (loiTheoNhan.get(k) || 0) + 1);
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const cur = d[i * W + j];
    if (i > 0 && j > 0 && cur === d[(i - 1) * W + j - 1] + (mong.charCodeAt(i - 1) === doc.charCodeAt(j - 1) ? 0 : 1)) {
      if (mong.charCodeAt(i - 1) !== doc.charCodeAt(j - 1)) cong(nhan[i - 1]);
      i -= 1; j -= 1;
    } else if (i > 0 && cur === d[(i - 1) * W + j] + 1) { cong(nhan[i - 1]); i -= 1; }
    else { cong(nhan[Math.min(i, m - 1)]); j -= 1; }
  }
  return { khoangCach: d[m * W + n], loiTheoNhan };
}

export const NGUONG_CA_CHUOI = 0.85;       // cả chuỗi đọc được phải giống chuỗi Danh mục
export const NGUONG_CHU_DONG_CO_MA = 0.6;  // chữ của dòng có mã (mã đã khớp từng chữ số) — sàn chống lệch dòng
export const NGUONG_CHU_DONG_KHONG_MA = 0.75; // dòng không mã: chỉ chữ phân biệt ⇒ ngưỡng cao hơn
export const NGUONG_MOC = 0.6;             // mốc "thuộc nhóm / phân nhóm / mã số" + mã

/** Các phương án chuỗi kết luận mà một thông báo có thể viết cho mã `hs8` (bỏ tầng giữa, có/không ghi mã 6 số). */
function cacPhuongAn(cha, hs8) {
  const nhom = cha[0];
  const la = cha[cha.length - 1];
  const giua = cha.slice(1, -1);
  const ra = [];
  const k = giua.length;
  for (let mat = 0; mat < (1 << k); mat += 1) {
    const chon = giua.filter((_, i) => mat & (1 << i));
    const coMa = chon.map((x, i) => (x.ma ? i : -1)).filter((i) => i >= 0);
    for (let mm = 0; mm < (1 << coMa.length); mm += 1) {
      const ghiMa = new Set(coMa.filter((_, b) => mm & (1 << b)));
      const doan = [{ loai: 'nhom', moc: 'thuộc nhóm', ma: nhom.ma, dong: nhom }];
      chon.forEach((x, i) => doan.push({ loai: 'phan_nhom', moc: 'phân nhóm', ma: ghiMa.has(i) ? x.ma : '', dong: x }));
      // phân nhóm 6 số không chia tiếp (xxxx.xx.00): văn bản thường nêu "phân nhóm xxxx.xx" rồi mới "mã số"
      const lap = /00$/.test(hs8) && !giua.some((x) => x.ma === hs8.slice(0, 6));
      for (const them of lap ? [false, true] : [false]) {
        const ds = [...doan];
        if (them) ds.push({ loai: 'phan_nhom', moc: 'phân nhóm', ma: hs8.slice(0, 6), dong: la });
        ds.push({ loai: 'ma_so', moc: 'mã số', ma: hs8, dong: la });
        ra.push(ds);
      }
    }
  }
  return ra;
}

function dungMongDoi(doan) {
  let mong = '';
  const nhan = [];
  doan.forEach((x, i) => {
    const moc = gapChuGiuGach(x.moc) + x.ma;
    const chu = '-'.repeat(x.dong.gach) + gapChuGiuGach(x.dong.chu);
    mong += moc + chu;
    for (let c = 0; c < moc.length; c += 1) nhan.push(`${i}:moc`);
    for (let c = 0; c < chu.length; c += 1) nhan.push(`${i}:chu`);
    x.doDaiMoc = moc.length;
    x.doDaiChu = chu.length;
  });
  return { mong, nhan };
}

/**
 * Đối chiếu chuỗi kết luận đọc từ PDF với Danh mục và dựng lại theo chữ của Danh mục.
 *
 * Chuỗi kết luận của thông báo chỉ gồm mốc ("thuộc nhóm", "phân nhóm", "mã số"), mã và tên dòng trích từ
 * Danh mục hàng hoá XNK. Từ mã 8 số (đã khớp sổ đăng ký) dựng mọi phương án thông báo có thể viết
 * (nêu đủ hay bỏ bớt tầng giữa, có ghi mã 6 số hay không), so từng phương án với chữ đọc được, lấy phương án
 * gần nhất rồi kiểm TỪNG ĐOẠN: mốc + mã, và phần chữ của dòng. Một đoạn dưới ngưỡng ⇒ { loi } (bản ghi vào
 * "cần xử tay"). Không đoán, không sửa mã.
 *
 * Trả { chuoi, ma, doGiong, doGiongDoanThapNhat, soDoan } hoặc { loi }.
 */
export function doiChieuChuoiVoiDanhMuc(lyDo, hs8, danhMuc) {
  const chaGoc = chuoiChaTrongDanhMuc(danhMuc, hs8);
  if (!chaGoc) return { loi: `mã ${hs8} không có trong Danh mục ${danhMuc.phienBan || ''} (hoặc cây gạch lệch)`.trim() };
  const than = thanChuoiKetLuan(lyDo);
  // Danh mục đánh dấu dòng SEN bằng "(SEN)" ở cuối; thông báo thường không chép dấu này — chỉ giữ khi văn bản có ghi
  const coSen = /\(\s*SEN\s*\)/i.test(than);
  const cha = coSen ? chaGoc : chaGoc.map((d) => ({ ...d, chu: d.chu.replace(/\s*\(SEN\)\s*$/i, '') }));
  const doc = gapChuGiuGach(than);
  if (doc.length < 20) return { loi: 'chuỗi kết luận đọc được quá ngắn' };
  if (!doc.replace(/-/g, '').includes(hs8)) return { loi: `chuỗi kết luận đọc được không chứa mã ${cham(hs8)}` };
  if (!/^thuocnhom/.test(doc)) return { loi: 'chuỗi kết luận đọc được không mở đầu bằng "thuộc nhóm"' };

  let tot = null;
  for (const doan of cacPhuongAn(cha, hs8)) {
    const { mong, nhan } = dungMongDoi(doan);
    if (Math.abs(mong.length - doc.length) > Math.max(mong.length, doc.length) * 0.4) continue;
    const kc = khoangCachSua(mong, doc);
    const g = 1 - kc / Math.max(mong.length, doc.length);
    if (!tot || g > tot.g || (g === tot.g && doan.length > tot.doan.length)) tot = { doan, mong, nhan, g };
  }
  if (!tot) return { loi: 'chuỗi kết luận đọc được dài/ngắn lệch hẳn mọi cách viết theo Danh mục' };
  if (tot.g < NGUONG_CA_CHUOI) {
    return { loi: `chuỗi kết luận đọc được chỉ giống Danh mục ${tot.g.toFixed(2)} < ${NGUONG_CA_CHUOI} (đọc: "${than.slice(0, 90)}…")` };
  }
  const { loiTheoNhan } = soKhopCoNhan(tot.mong, tot.nhan, doc);
  let thapNhat = 1;
  for (let i = 0; i < tot.doan.length; i += 1) {
    const x = tot.doan[i];
    const gMoc = 1 - (loiTheoNhan.get(`${i}:moc`) || 0) / x.doDaiMoc;
    const gChu = x.doDaiChu ? 1 - (loiTheoNhan.get(`${i}:chu`) || 0) / x.doDaiChu : 1;
    const nguongChu = x.ma ? NGUONG_CHU_DONG_CO_MA : NGUONG_CHU_DONG_KHONG_MA;
    const ten = `${x.moc}${x.ma ? ` ${cham(x.ma)}` : ''} “${gachDau(x.dong.gach)}${x.dong.chu.slice(0, 50)}”`;
    if (gMoc < NGUONG_MOC) return { loi: `đoạn ${ten}: mốc/mã đọc được lệch (giống ${gMoc.toFixed(2)} < ${NGUONG_MOC})` };
    if (gChu < nguongChu) return { loi: `đoạn ${ten}: chữ đọc được không khớp Danh mục (giống ${gChu.toFixed(2)} < ${nguongChu})` };
    thapNhat = Math.min(thapNhat, gMoc, gChu);
  }
  const phan = tot.doan.map((x) => `${x.moc}${x.ma ? ` ${cham(x.ma)}` : ''} “${gachDau(x.dong.gach)}${x.dong.chu}”`);
  return {
    chuoi: `${phan.join(', ')} tại Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam`,
    ma: hs8,
    doGiong: Number(tot.g.toFixed(3)),
    doGiongDoanThapNhat: Number(thapNhat.toFixed(3)),
    soDoan: tot.doan.length,
  };
}

/** Biểu thuế áp dụng theo ngày ký — khớp `bieuThueTheoNgay` của hs-code-api. */
export function bieuThueTheoNgay(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return null;
  if (iso < '2018-01-01') return '2012';
  if (iso < '2022-12-01') return '2017';
  return '2022';
}

// ---------------------------------------------------------------- đóng gói lô

const namCua = (iso) => (/^(19|20)\d{2}/.test(String(iso || '')) ? String(iso).slice(0, 4) : null);
const soNgayGiua = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** Tiêu đề/ghi chú của sổ có phải thông báo phân loại hay xác định trước mã số không. */
export function laThongBaoPhanLoai(vb) {
  const f = boDau(`${vb?.ten || ''} ${vb?.ghi_chu || ''}`).toLowerCase();
  return /ket\s*qua\s*phan\s*loai|xac\s*dinh\s*truoc\s*ma\s*so|phan\s*loai\s*(?:hang\s*hoa|ma\s*hs)|huong\s*dan\s*ma\s*hs/.test(f)
    || ['XAC_DINH_TRUOC', 'KIEM_TRA_XAC_DINH_LAI', 'DINH_CHINH'].includes(String(vb?.loai_phan_loai || ''));
}

/** Mã lý do giữ lại → câu cho báo cáo "cần xử tay". Thứ tự = thứ tự kiểm. */
export const LY_DO_GIU = {
  da_co_trong_kho: 'đã có trong kho tiền lệ (trùng số + năm; hoặc trùng số + mã với bản ghi kho không ghi năm)',
  khong_phai_tb_phan_loai: 'không phải thông báo phân loại / xác định trước mã số (tiêu đề + sổ không ghi mã kết luận)',
  chua_co_pdf: 'chưa có PDF gốc trong kho và chưa trích nội dung (cần tải từ customs.gov.vn)',
  chua_trich: 'có PDF trong kho nhưng chưa chạy tools/trich-noi-dung-tb.mjs',
  pdf_hong: 'tệp PDF trong kho hỏng, không đọc được',
  khong_trich_duoc: 'máy không trích được nội dung từ PDF',
  chua_chac_dung_van_ban: 'chưa chắc PDF đã trích đúng là văn bản này (SHA-256 không khớp sổ, số hiệu/năm trong PDF không khớp)',
  so_chua_ghi_ma: 'sổ đăng ký chưa ghi mã kết luận nên không có lần đọc thứ hai để đối chiếu',
  so_nhieu_ma: 'sổ đăng ký ghi nhiều mã kết luận (nhiều mặt hàng) — cần tách tay từng mặt hàng',
  ma_lech_so: 'mã kết luận máy đọc từ PDF khác mã sổ đăng ký ghi',
  ma_khong_co_trong_bieu_thue: 'mã kết luận không có trong biểu thuế hiện hành của hs-code-api',
  chuoi_khong_khop_danh_muc: 'chuỗi kết luận đọc từ PDF không khớp Danh mục hàng hoá XNK',
  chuoi_qua_dai: 'chuỗi kết luận dài hơn 1000 ký tự (bên nhận giới hạn reasonVi) — không cắt bớt',
  ngay_lech: 'ngày ký số trong PDF không khớp ngày ban hành ghi trong sổ',
  loai_tb_khong_ro: 'không xác định được loại thông báo (xác định trước / kết quả phân loại / đính chính)',
  mo_ta_khong_dat: 'không dựng được mô tả hàng sạch từ sổ đăng ký',
  mo_ta_khong_co_trong_pdf: 'mô tả hàng trong sổ đăng ký không tìm thấy đủ trong chữ đọc từ PDF',
  co_dau_hieu_rieng_tu: 'còn dấu hiệu tên doanh nghiệp / MST / số tờ khai',
  bo_loc_ben_nhan_chan: 'bộ lọc riêng tư của hs-code-api (lib/privacy-filter.js) chặn — thường là chặn nhầm tên hoá chất / chữ thường; cần người soát bên nhận xác nhận, không lách',
  trung_trong_lo: 'trùng số + năm + mã với bản ghi khác trong lô',
};

export const NGUONG_TU_MO_TA = 0.6;
export const TOI_DA_REASON = 1000;

/**
 * Xét MỘT thông báo: trả { banGhi } (vào lô) hoặc { giu: <mã lý do>, chiTiet }.
 *   vb        — bản ghi sổ đăng ký (đã đọc YAML)
 *   noiDung   — tệp tb-noi-dung/<slug>.json (hoặc null)
 *   coPdf     — PDF gốc có trong repo không
 *   danhMuc   — kết quả napDanhMuc()
 *   maBieuThue — Set mã 8 số của data/tax.json (hs-code-api)
 *   khoaKho   — Set khoá "số|cơ quan|năm" đã có trong kho tiền lệ
 */
export function xetMotThongBao({ vb, noiDung, coPdf, danhMuc, maBieuThue, khoaKho, coDauHieuCaNhan = () => null, boLocBenNhan = null }) {
  const khoa = khoaThongBao(vb?.so_hieu, vb?.ngay_ban_hanh);
  const giu = (ma, chiTiet = '') => ({ giu: ma, chiTiet });
  if (!khoa || !khoa.nam) return giu('chua_chac_dung_van_ban', `số hiệu sổ "${vb?.so_hieu}" không đọc được số/năm`);
  if (khoaKho && khoaKho.has(khoa.khoa)) return giu('da_co_trong_kho');
  const maSo = maTrongSo(vb);
  if (!maSo.length && !laThongBaoPhanLoai(vb)) return giu('khong_phai_tb_phan_loai', String(vb?.ten || '').slice(0, 90));
  if (!noiDung) return giu(coPdf ? 'chua_trich' : 'chua_co_pdf', maSo.length ? `sổ ghi mã ${maSo.join(', ')}` : String(vb?.ten || '').slice(0, 90));
  const ng = noiDung.nguon || {};
  const dc = noiDung.doi_chieu_so || {};
  if (noiDung.trang_thai !== 'ok') {
    const hong = !ng.trang && /khong_co_anh|pdftoppm/.test(`${ng.cach_lay_chu} ${ng.loi_he_thong}`);
    return giu(hong ? 'pdf_hong' : 'khong_trich_duoc', noiDung.ly_do_khong_trich || ng.loi_he_thong || '');
  }
  // 1) đúng văn bản: tệp PDF đúng là tệp người vào sổ đã đối chiếu, hoặc số hiệu + năm đọc được trong PDF khớp
  const namPdf = namCua(dc.ngay_ky_so) || (ng.nam_trong_pdf ? String(ng.nam_trong_pdf) : null);
  const dungVanBan = dc.sha256_khop_so === true
    || ((ng.so_hieu_khop === true || dc.so_hieu_thay_o_dau === true) && namPdf === khoa.nam);
  if (!dungVanBan) {
    return giu('chua_chac_dung_van_ban', `sha256_khop_so=${dc.sha256_khop_so ?? 'không có'}, so_hieu_khop=${ng.so_hieu_khop ?? 'không đọc được'}, năm trong PDF=${namPdf || 'không đọc được'}, năm sổ=${khoa.nam}`);
  }
  // 2) mã: sổ ghi đúng một mã và máy đọc ra đúng mã đó
  if (!maSo.length) return giu('so_chua_ghi_ma', String(vb?.ten || '').slice(0, 90));
  if (maSo.length > 1) return giu('so_nhieu_ma', maSo.join(', '));
  const hs = String(noiDung.ma_ket_luan_8_so || '');
  if (hs !== maSo[0]) return giu('ma_lech_so', `PDF đọc ${hs || 'không ra mã'}, sổ ghi ${maSo[0]}`);
  if (khoaKho && khoaKho.has(`${khoa.so}|${khoa.cq}|?|${hs}`)) return giu('da_co_trong_kho', `kho đã có ${khoa.so}/TB-${khoa.cq} → ${hs} (bản ghi kho không ghi năm)`);
  if (/^(00|9[89])/.test(hs) || !danhMuc.la.has(hs) || (maBieuThue && !maBieuThue.has(hs))) return giu('ma_khong_co_trong_bieu_thue', hs);
  // 3) ngày: sổ là gốc; chữ ký số (nếu đọc được) phải cùng ngày hoặc trễ vài ngày
  const ngay = String(vb.ngay_ban_hanh || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay)) return giu('ngay_lech', `sổ ghi ngày "${ngay}"`);
  if (dc.ngay_ky_so) {
    const lech = soNgayGiua(ngay, dc.ngay_ky_so);
    if (!(lech >= 0 && lech <= 14)) return giu('ngay_lech', `sổ ${ngay}, ký số ${dc.ngay_ky_so}`);
  }
  // 4) chuỗi kết luận ↔ Danh mục
  const chuoi = doiChieuChuoiVoiDanhMuc(noiDung.ly_do, hs, danhMuc);
  if (chuoi.loi) return giu('chuoi_khong_khop_danh_muc', chuoi.loi);
  if (chuoi.chuoi.length > TOI_DA_REASON) return giu('chuoi_qua_dai', `${chuoi.chuoi.length} ký tự`);
  // 5) loại thông báo + mô tả (từ sổ, phải có mặt trong chữ PDF)
  const loaiTB = loaiThongBao(vb);
  if (!loaiTB) return giu('loai_tb_khong_ro', String(vb?.ten || '').slice(0, 90));
  const mt = moTaTuSo(vb);
  if (!mt.moTa) return giu('mo_ta_khong_dat', mt.lyDo);
  if (!(dc.ty_le_tu_mo_ta_so >= NGUONG_TU_MO_TA)) return giu('mo_ta_khong_co_trong_pdf', `tỉ lệ từ ${dc.ty_le_tu_mo_ta_so ?? 'chưa đo'} < ${NGUONG_TU_MO_TA}`);
  const rieng = coDauHieuCaNhan(mt.moTa) || coDauHieuCaNhan(chuoi.chuoi) || (DAU_HIEU_DOANH_NGHIEP.test(mt.moTa) ? 'ten_dn' : null);
  if (rieng) return giu('co_dau_hieu_rieng_tu', rieng);

  const reference = `${khoa.so}/TB-${khoa.cq}`;
  const url = urlPdfTrongSo(vb);
  const banGhi = {
    hsCode: hs,
    description: mt.moTa,
    source: { type: 'TB-TCHQ', reference, issuedDate: ngay, ...(url ? { url } : {}) },
    attributes: { bieuThue: bieuThueTheoNgay(ngay), loaiTB },
    reasonVi: chuoi.chuoi,
    evidence: { soHieu: reference, ketLuan: chuoi.chuoi },
  };
  // 6) bộ lọc riêng tư của chính bên nhận (nạp từ repo hs-code-api, không chép lại): chặn thì giữ, không lách
  const chan = boLocBenNhan ? boLocBenNhan(banGhi) : [];
  if (chan.length) return giu('bo_loc_ben_nhan_chan', chan.map((h) => `${h.path}: ${h.what} — "${h.match}"`).join('; '));
  return {
    banGhi,
    doGiong: chuoi.doGiong,
    doGiongDoanThapNhat: chuoi.doGiongDoanThapNhat,
  };
}

/**
 * Đóng gói cả danh sách. `danhSach` = [{ slug, vb, noiDung, coPdf }] theo thứ tự muốn ghi.
 * Trả { lo, xuTay: [{ slug, so_hieu, giu, lyDo, chiTiet }], vao: [{ slug, … }] }.
 */
export function dongGoiTuNoiDung({ danhSach, danhMuc, maBieuThue, khoaKho, coDauHieuCaNhan, boLocBenNhan, contributor, ngayNop, ghiChu }) {
  const records = [];
  const xuTay = [];
  const vao = [];
  const daThay = new Set();
  for (const x of danhSach) {
    const kq = xetMotThongBao({ ...x, danhMuc, maBieuThue, khoaKho, coDauHieuCaNhan, boLocBenNhan });
    let giu = kq.giu;
    let chiTiet = kq.chiTiet;
    if (!giu) {
      const k = `${kq.banGhi.source.reference}|${kq.banGhi.source.issuedDate.slice(0, 4)}|${kq.banGhi.hsCode}`;
      if (daThay.has(k)) { giu = 'trung_trong_lo'; chiTiet = k; } else daThay.add(k);
    }
    if (giu) { xuTay.push({ slug: x.slug, so_hieu: x.vb?.so_hieu || null, giu, lyDo: LY_DO_GIU[giu] || giu, chiTiet: chiTiet || '' }); continue; }
    records.push(kq.banGhi);
    vao.push({ slug: x.slug, so_hieu: x.vb.so_hieu, hsCode: kq.banGhi.hsCode, doGiong: kq.doGiong, doGiongDoanThapNhat: kq.doGiongDoanThapNhat });
  }
  const lo = {
    kind: 'precedent',
    contributor,
    license: 'CC-BY-SA-4.0',
    submittedAt: ngayNop,
    note: ghiChu(records.length, danhSach.length),
    records,
  };
  return { lo, xuTay, vao };
}

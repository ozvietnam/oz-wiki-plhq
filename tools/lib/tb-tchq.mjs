// Thư viện dùng chung cho 3 công cụ nạp nội dung TB-TCHQ (issue #232).
//
//   tools/tai-pdf-tb.mjs        — tải PDF gốc từ master CSV customs.gov.vn
//   tools/trich-noi-dung-tb.mjs — OCR + trích cấu trúc nội dung TB
//   tools/tb-chay-lo.mjs        — vòng chạy hàng loạt theo demand
//
// KHÔNG phụ thuộc gói npm nào: chạy được trên máy chủ Linux chỉ có node + poppler
// (pdftotext, pdftoppm) + tesseract. Không gọi LLM, không suy luận — mọi trường đều
// trích nguyên văn từ PDF.
//
// Nguyên tắc: thà thiếu còn hơn sai. Trích được thì ghi, không trích được thì
// ghi trang_thai "khong_trich_duoc" + lý do — KHÔNG bịa, KHÔNG đoán.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** User-Agent cố định — server customs.gov.vn cần nhận diện người tải. */
export const UA = 'oz-wiki-plhq/1.0 (ozvietnam, ceo@ozfreight.vn)';
export const CSV_MAC_DINH = 'data/customs/processed/all-1990-2026.csv';
export const KET_QUA_MAC_DINH = 'data/customs/processed/tracuuhs-ket-qua-phan-loai-2026-10-10.json';
export const THU_MUC_NOI_DUNG_MAC_DINH = 'data/customs/processed/tb-noi-dung';
export const FILE_NHAT_KY_MAC_DINH = 'nap-tb.jsonl';
export const FILE_LOI_NAP_MAC_DINH = 'loi-nap.jsonl';
export const FILE_LOG_MAC_DINH = 'log-nap.jsonl';

// ---------------------------------------------------------------- CSV

/** CSV theo RFC 4180 (dấu phẩy, ngoặc kép, xuống dòng trong ô). Không phụ thuộc gói ngoài. */
export function docCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  const s = String(text ?? '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (q) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i += 1;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some((c) => c !== '')) rows.push(row); }
  return rows;
}

/** Đọc CSV thành mảng đối tượng (khoá = tên cột đã trim). */
export function docCsvObject(text) {
  const rows = docCsv(text);
  const head = (rows.shift() || []).map((h) => h.trim());
  return rows.map((r) => Object.fromEntries(head.map((h, j) => [h, (r[j] ?? '').trim()])));
}

// ---------------------------------------------------------------- số hiệu

/** Bỏ dấu tiếng Việt → ascii thường (dùng cho slug). */
export function boDau(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/**
 * Tách số hiệu TB thành phần số + năm.
 *   "503/TB-TCHQ/2018" → { so_hieu, so_base: "503", num: 503, nam: 2018 }
 *   "503/TB-TCHQ"      → { so_hieu, so_base: "503", num: 503, nam: null }
 *   "503-508/TB-TCHQ"  → { ..., nums: [503..508], num: 503, nam: null }
 * Số hiệu trong master CSV KHÔNG có năm ("1005/TB-TCHQ"); số hiệu trong danh sách
 * tracuuhs CÓ năm ("503/TB-TCHQ/2018"). Khớp phải theo CẢ SỐ LẪN NĂM — số TB-TCHQ
 * đánh số lại theo từng năm nên khớp số mà lệch năm là văn bản KHÁC.
 */
export function tachSoHieu(soHieu) {
  const goc = String(soHieu ?? '').trim();
  const clean = goc.replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\s*-\s*/g, '-');
  const nam = (clean.match(/\/(19|20)\d{2}\s*$/)?.[0] || '').replace(/\D/g, '') || null;
  const thanh = clean.replace(/\/(19|20)\d{2}\s*$/, '');
  const phan = thanh.split('/')[0] || '';
  const nums = [...phan.matchAll(/\d+/g)].map((m) => Number(m[0]));
  // "503-508" là dải số: chỉ mở rộng các cặp có gạch ngang a-b (b > a && b - a <= 300);
  // các số phân cách bằng dấu phẩy/chấm ("801,836", "3308.3337.") giữ nguyên số đơn.
  const dai = [];
  const daCo = new Set();
  const themSo = (n) => {
    if (!daCo.has(n)) { daCo.add(n); dai.push(n); }
  };
  for (const m of phan.matchAll(/(\d+)\s*[-–]\s*(\d+)|(\d+)/g)) {
    if (m[1] !== undefined && m[2] !== undefined) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (b > a && b - a <= 300) {
        for (let n = a; n <= b; n += 1) themSo(n);
      } else {
        themSo(a);
        themSo(b);
      }
    } else if (m[3] !== undefined) {
      themSo(Number(m[3]));
    }
  }
  return {
    so_hieu: goc,
    so_base: thanh,
    num: nums.length ? nums[0] : null,
    nums,
    dai,
    nam: nam ? Number(nam) : null,
  };
}

/** Chuẩn hoá nhóm HS 4 số: "38.24" / "3824" → "3824". */
export function chuanHoaNhom(nhom) {
  return String(nhom || '').replace(/\D/g, '');
}

/** Slug tệp cho 1 TB: "503/TB-TCHQ/2018" → "503-tb-tchq-2018". */
export function slugTB(soHieu) {
  const { so_base: sb, nam } = tachSoHieu(soHieu);
  const s = boDau(sb).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return nam ? `${s}-${nam}` : s;
}

// ---------------------------------------------------------------- URL

/**
 * Chuẩn hoá URL PDF trong master CSV.
 * Lỗi thật gặp trong dữ liệu: tiền tố lặp ("https://files.customs.gov.vnhttps://files.customs.gov.vn/…"),
 * "//" thừa trong đường dẫn, khoảng trắng trong tên tệp. Không chuẩn hoá thì ~1/3 link chết
 * dù file có thật trên server.
 */
export function chuanHoaURL(raw) {
  let u = String(raw ?? '').trim();
  if (!u) return null;
  let truoc = '';
  do { truoc = u; u = u.replace(/^(https?:\/\/[^/]+?)(?=https?:\/\/)/i, ''); } while (u !== truoc);
  const pm = u.match(/^(https?:\/\/[^/]+)(\/.*)?$/i);
  if (!pm) return null;
  const duong = (pm[2] || '/').replace(/\/\/+/g, '/');
  try {
    const x = new URL(pm[1] + duong);
    x.hash = '';
    return x.toString();
  } catch { return null; }
}

// ---------------------------------------------------------------- chỉ mục PDF

/**
 * Dựng chỉ mục PDF từ master CSV.
 *   theoKhoa: Map("503@2018" → ô) — khớp đúng số + năm
 *   theoNum : Map(503 → [ô…]) — cùng số, mọi năm (dự phòng; KHÔNG tự tin)
 * Một dòng CSV có thể gộp nhiều TB ("503-508/TB-TCHQ") → mở rộng thành từng số.
 */
export function docChiMucPDF(rows) {
  const theoKhoa = new Map();
  const theoNum = new Map();
  for (const r of rows) {
    const sh = String(r.so_hieu || '');
    if (!/TB[-–]?TCHQ|TB[-–]?CHQ/i.test(sh)) continue;
    const nam = Number(r.nam) || null;
    const url = chuanHoaURL(r.pdf_url_primary);
    const { dai } = tachSoHieu(sh);
    if (!dai.length) continue;
    const ds = dai;
    for (const n of ds) {
      const o = { num: n, nam, so_hieu_csv: sh, url, ngay: r.ngay_ban_hanh || null, ten: r.noi_dung_tom_tat || null };
      if (nam && url) {
        const k = `${n}@${nam}`;
        if (!theoKhoa.has(k)) theoKhoa.set(k, o);
      }
      if (url) {
        if (!theoNum.has(n)) theoNum.set(n, []);
        const list = theoNum.get(n);
        if (!list.some((x) => x.url === o.url && x.nam === o.nam)) list.push(o);
      }
    }
  }
  return { theoKhoa, theoNum };
}

/**
 * Tìm ứng viên URL PDF cho 1 số hiệu TB.
 * Ưu tiên khớp đúng số + năm; nếu không có thì mới thử cùng số ở năm khác (đánh dấu
 * khop_nam_khac để người đọc biết độ tin cậy thấp hơn).
 */
export function timUNGPDF(chiMuc, soHieu) {
  const { num, nam } = tachSoHieu(soHieu);
  if (!num) return [];
  const ra = [];
  const thay = (o, doTinCay) => {
    if (!o || !o.url) return;
    if (ra.some((x) => x.url === o.url)) return;
    ra.push({ ...o, do_tin_cay: doTinCay });
  };
  if (nam) thay(chiMuc.theoKhoa.get(`${num}@${nam}`), 'khop_so_va_nam');
  for (const o of chiMuc.theoNum.get(num) || []) thay(o, o.nam === nam ? 'khop_so_va_nam' : 'khop_so_khac_nam');
  return ra;
}

// ---------------------------------------------------------------- đọc văn bản trong PDF

/**
 * Chuẩn hoá "Số: 1005 /TB-TCHQ" hoặc "Số: 503-508/TB-TCHQ" → danh sách số.
 * Dùng để đối chiếu xem PDF tải về có đúng là TB cần tìm không (OCR hay làm nhoè số).
 */
export function giaiMaSoHieuTrongVanBan(text) {
  const t = String(text ?? '');
  const out = new Set();
  // Lấy phần giữa "Số:" và "TB-TCHQ" rồi bóc SỐ trong đó — chấp nhận rác OCR
  // trong số ("50'26" thay vì "5076").
  // OCR (Tesseract lẫn Google Vision) hay đọc "Số:" thành "Só:"/"Sô:" → nhận biến thể o khi có dấu hai chấm.
  for (const m of t.matchAll(/(?:Số\s*:?|S[oóòỏõọôồổỗộ]\s*:)\s*([^\n]{0,40}?)\s*\/?\s*TB[-–]?(TCHQ|CHQ)\b/gi)) {
    const p = m[1];
    const nums = [...p.matchAll(/\d+/g)].map((x) => Number(x[0]));
    if (nums.length === 2 && nums[1] > nums[0] && nums[1] - nums[0] <= 300 && /-/.test(p)) {
      for (let n = nums[0]; n <= nums[1]; n += 1) out.add(n);   // dải số "503-508"
    } else if (nums.length > 1 && !/-\s*\d/.test(p)) {
      out.add(Number(nums.join('')));                      // rác OCR trong số: "50'26" → 5026
    } else for (const n of nums) out.add(n);
  }
  return [...out];
}

/** Số hiệu TB đọc được trong PDF (dùng để đối chiếu). */
export function docSoHieuTrongPDF(text) {
  const nums = giaiMaSoHieuTrongVanBan(text);
  return nums.length ? nums.map((n) => `${n}/TB-TCHQ`).join(', ') : null;
}

// ---------------------------------------------------------------- trích trường

/** Gộp khoảng trắng (PDF/OCR xuống dòng vụng) thành một dòng, giữ nguyên chữ. */
export function gonChu(s) {
  return String(s ?? '')
    .replace(/\|+\s*\|*/g, ' ')          // rác OCR: ký hiệu "|" của bảng
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Nhãn trong TB-TCHQ (dùng để biết đoạn lấy dừng ở đâu). Viết đúng chữ như trong văn bản gốc.
 */
const NHAN = [
  'Tên hàng theo khai báo', 'Tên thương mại', 'Tên gọi theo cấu tạo, công dụng', 'Tên gọi theo cấu tạo',
  'Ký, mã hiệu, chủng loại', 'Nhà sản xuất', 'Thành phần, cấu tạo, công thức hóa học', 'Thành phần, cấu tạo',
  'Công dụng theo thiết kế', 'Thông số kỹ thuật', 'Cơ chế hoạt động, cách thức sử dụng', 'Cơ chế hoạt động',
  'Quy trình sản xuất', 'Tóm tắt mô tả và đặc tính hàng hóa',
  'Tóm tắt mô tả hàng hóa được xác định trước mã số',
  'Đơn vị nhập khẩu', 'Đơn vị xuất khẩu', 'Đơn vị xuất khẩu/nhập khẩu',
  'Đơn vị xuất/nhập khẩu', 'Đơn vị xuất, nhập khẩu',
  'Số, ngày tờ khai', 'Tờ khai số', 'Số tờ khai', 'Địa chỉ:',
  'Kết quả phân loại', 'Kết quả xác định trước mã số', 'Nơi nhận', 'Mới nhận', 'Ghi chú', 'Thông tin khác',
];
// Dấu hiệu nằm TRONG câu — chỉ dùng để tìm, KHÔNG dùng làm ranh giới cắt giá trị
// ("… xác định trước mã số, thông tin mặt hàng …" không phải nhãn mới).
const NHAN_DAU = ['thuộc nhóm', 'mã số', 'đề nghị của'];

/**
 * Bỏ dấu + hạ chữ nhưng GIỮ NGUYÊN ĐỘ DÀI (mỗi ký tự → 1 ký tự).
 * Nhờ vậy vị trí tìm được trong chuỗi đã fold vẫn trỏ đúng vị trí trong chuỗi gốc,
 * và nhãn khớp được cả khi OCR đọc sai dấu hay dính liền chữ ("Tóm tắt" → "Tómtắt").
 */
export function fold1(s) {
  return [...String(s ?? '')].map((c) => {
    if (/\s/.test(c)) return ' ';
    const b = boDau(c).toLowerCase();
    return b.length ? b[0] : c.toLowerCase();
  }).join('');
}

const escapeRe = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Regex tìm nhãn: đã bỏ dấu, cho phép thiếu/thừa khoảng trắng giữa các chữ
 * (PDF xuống dòng và OCR hay dính liền chữ). KHÔNG cho qua dòng mới — tránh khớp nhầm.
 */
export function reNhanCham(nhan) {
  const f = fold1(nhan).replace(/\s+/g, '');
  return new RegExp([...f].map((c) => `${escapeRe(c)}[ \\t]*`).join(''), 'i');
}

const RE_NHAN = new Map(NHAN.map((n) => [n, reNhanCham(n)]));

/** Vị trí các nhãn trong văn bản (dùng để biết đoạn lấy dừng ở đâu). */
export function timNhan(text) {
  const f = fold1(text);
  const ra = [];
  for (const [nhan, re] of RE_NHAN) {
    const reG = new RegExp(re.source, 'gi');
    let m;
    while ((m = reG.exec(f)) !== null) {
      ra.push({ nhan, index: m.index, len: m[0].length });
      if (m[0].length === 0) reG.lastIndex += 1;
    }
  }
  ra.sort((a, b) => a.index - b.index);
  return ra;
}

/**
 * Lấy giá trị sau một nhãn: từ sau nhãn (bỏ dấu ":") đến nhãn kế tiếp (hoặc hết bài).
 * `maxLen` chặn đoạn quá dài (bản ghi phải gọn).
 */
export function layGiaTriSauNhan(text, nhan, { maxLen = 1200, stopRe = null, minLen = 1 } = {}) {
  const t = String(text ?? '');
  const re = RE_NHAN.get(nhan) || reNhanCham(nhan);
  const f = fold1(t);
  const m = re.exec(f);
  if (!m) return null;
  const batDau = m.index + m[0].length;
  let ket = t.slice(batDau, batDau + maxLen);
  // cắt tại nhãn kế tiếp
  const nhanSau = timNhan(t.slice(batDau, batDau + maxLen)).filter((n) => n.index > 0);
  if (nhanSau.length) ket = t.slice(batDau, batDau + nhanSau[0].index);
  if (stopRe) {
    const sm = ket.match(stopRe);
    if (sm && sm.index > 0) ket = ket.slice(0, sm.index);
  }
  const val = gonChu(ket).replace(/^[:\s]+/, '').trim();
  return val && val.length >= minLen ? val : null;
}

/** Tên hàng nguyên văn: "Tên hàng theo khai báo" → "Tên thương mại" → "Tên gọi theo cấu tạo, công dụng". */
export function trichTenHang(text) {
  const x = layGiaTriSauNhan(text, 'Tên hàng theo khai báo', { maxLen: 900, minLen: 3 })
    || layGiaTriSauNhan(text, 'Tên thương mại', { maxLen: 900, minLen: 3 })
    || layGiaTriSauNhan(text, 'Tên gọi theo cấu tạo, công dụng', { maxLen: 900, minLen: 3 });
  return x ? lamSachQuyenRiengTu(x) : null;
}

/**
 * Đặc tính hàng: "Tóm tắt mô tả và đặc tính hàng hóa" → "Tóm tắt mô tả hàng hóa được xác
 * định trước mã số" → ghép "Thành phần, cấu tạo, công thức hóa học" + "Công dụng theo thiết kế".
 */
export function trichDacTinh(text) {
  const x = layGiaTriSauNhan(text, 'Tóm tắt mô tả và đặc tính hàng hóa', { maxLen: 1400, minLen: 20 })
    || layGiaTriSauNhan(text, 'Tóm tắt mô tả hàng hóa được xác định trước mã số', { maxLen: 1400, minLen: 20 });
  // Bỏ câu dẫn kiểu "Theo hồ sơ …, thông tin mặt hàng như sau:" — phần mô tả
  // thật nằm SAU câu đó. Câu dẫn không phải mô tả hàng → bỏ, rồi tìm nguồn khác.
  const x2 = x ? x.replace(/^(Theo[^:]{0,200}?như sau:?)\s*/i, '').trim() : x;
  if (x2 && x2.length >= 20) return lamSachQuyenRiengTu(x2);
  const tp = layGiaTriSauNhan(text, 'Thành phần, cấu tạo, công thức hóa học', { maxLen: 900, minLen: 20 })
    || layGiaTriSauNhan(text, 'Thành phần, cấu tạo', { maxLen: 900, minLen: 20 });
  const cd = layGiaTriSauNhan(text, 'Công dụng theo thiết kế', { maxLen: 700, minLen: 10 });
  if (tp && cd) return lamSachQuyenRiengTu(`${tp} ${cd}`);
  if (tp) return lamSachQuyenRiengTu(tp);
  if (cd) return lamSachQuyenRiengTu(cd);
  return null;
}

/**
 * Mã kết luận 8 số: "mã số 0206.49.00" (chấp nhận cả "mã số 02064900").
 * Lấy MÃ CUỐI CÙNG trong văn bản — mã trong phần kết luận nằm sau các mã nhắc ở căn cứ.
 */
export function trichMaKetLuan8So(text) {
  // KHỚP TRÊN CHUỖI ĐÃ FOLD (bỏ dấu) — regex dựng từ nhãn cũng đã fold nên khớp được
  // cả khi OCR đọc sai dấu. fold giữ nguyên độ dài nên chỉ số vẫn đúng.
  const f = fold1(text);
  const re = new RegExp(`${reNhanCham('mã số').source}[.:]?[ \\t]*(\\d{4})[.\\s]*(\\d{2})[.\\s]*(\\d{2})`, 'gi');
  const ds = [...f.matchAll(re)];
  if (!ds.length) return null;
  const m = ds[ds.length - 1];
  return `${m[1]}${m[2]}${m[3]}`;
}

/**
 * Chuỗi lý do (nhóm → phân nhóm → mã): lấy nguyên văn từ "thuộc nhóm" tới "… Việt Nam".
 * Trả về cả mã 8 số đã bóc (tiện cho phần kiểm).
 */
/**
 * Mốc "thuộc nhóm" ở ĐẦU DÒNG mà mã nhóm bị OCR đọc lẫn ký tự (§, $, S…) hoặc lặp chữ "nhóm".
 * Trả { index } của mốc CUỐI CÙNG như vậy (chuỗi kết luận nằm cuối văn bản), không có thì null.
 */
export function mocThuocNhomChiuNhieu(text) {
  const t = String(text ?? '');
  // fold1 đổi mọi khoảng trắng (kể cả xuống dòng) thành dấu cách ⇒ kiểm "đầu dòng" trên chuỗi gốc
  // (cho phép vài ký tự rác OCR ở lề trái: ". thuộc nhóm …", "' thuộc nhóm …")
  const re = new RegExp(`${reNhanCham('thuộc nhóm').source}(?:n[ \\t]*h[ \\t]*o[ \\t]*m[ \\t]*)?[\\d§$s][\\d§$s.,]{2,6}(?=[\\s“”"'\`*])`, 'gi');
  const ds = [...fold1(t).matchAll(re)].filter((m) => /(?:^|\n)[ \t.,'`"‘’_|:;-]{0,4}$/.test(t.slice(Math.max(0, m.index - 12), m.index)));
  return ds.length ? { index: ds[ds.length - 1].index } : null;
}

export function trichLyDo(text) {
  const t = String(text ?? '').normalize('NFC');
  const re = new RegExp(`${reNhanCham('thuộc nhóm').source}[ \\t]*(\\d{2})[.\\s]*(\\d{2})`, 'gi');
  const ds = [...fold1(t).matchAll(re)];
  let moc = null;
  if (ds.length) {
    // Chuỗi kết luận mở đầu bằng "thuộc nhóm" ở ĐẦU DÒNG. Bên trong tên phân nhóm
    // cũng có "thuộc nhóm 85.28" (ví dụ "… dùng cho hàng hóa thuộc nhóm 85.28") —
    // bắt nhầm chỗ đó sẽ cắt mất đầu chuỗi.
    const dauDong = ds.filter((m) => m.index === 0 || t[m.index - 1] === '\n');
    moc = dauDong.length ? dauDong[0] : null;
    // PDF scan: OCR hay đọc sai chính mã nhóm của mốc mở đầu ("thuộc nhóm 8§.36", "thuộc nhóm nhóm 42.02")
    // trong khi mốc sạch duy nhất lại nằm TRONG tên phân nhóm. Chưa có mốc sạch ở đầu dòng thì nhận
    // mốc đầu dòng có mã lẫn ký tự nhiễu — mã thật vẫn do "mã số" 8 số cuối chuỗi quyết định.
    if (!moc) moc = mocThuocNhomChiuNhieu(t) || ds[ds.length - 1];
  } else if (mocThuocNhomChiuNhieu(t)) {
    moc = mocThuocNhomChiuNhieu(t);
  } else {
    // OCR có khi mất hẳn đoạn "thuộc nhóm … phân nhóm …" (đọc thành "thuộc mã số …")
    // → neo vào "mã số" để vẫn giữ được phần kết luận có mã.
    const reMa = new RegExp(`${reNhanCham('mã số').source}[.:]?[ \\t]*(\\d{4})[.\\s]*(\\d{2})[.\\s]*(\\d{2})`, 'gi');
    const dsMa = [...fold1(t).matchAll(reMa)];
    if (!dsMa.length) return null;
    moc = dsMa[dsMa.length - 1];
  }
  const sau = t.slice(moc.index, moc.index + 2000);
  // Cắt trước phần kết hành chính / nơi nhận có tên doanh nghiệp & địa chỉ
  const ranhGioiCuoi = fold1(sau).search(
    /(?:thong\s*bao\s*nay\s*co\s*hieu\s*luc|tong\s*cuc\s*truong[\s\S]{0,60}?thong\s*bao|kt\s*[.,]?\s*tong\s*cuc|noi\s*nha[nm]\s*[:;]|moi\s*nha[nm]\s*[:;]|dia\s*chi\s*:(?!\s*l\s*o\s*e\s*3\b)|\bmst\s*:)/i,
  );
  const sauSach = ranhGioiCuoi > 0 ? sau.slice(0, ranhGioiCuoi) : sau;
  const fSach = fold1(sauSach);
  const mDanhMuc = fSach.match(/danh\s+m[ua]c[\s\S]{0,60}?vi[e]t[\s.]*na[mf]n?/i);
  const mVn = mDanhMuc || fSach.match(/vi[e]t[\s.]*na[mf]n?/i) || fSach.match(/c[u]a\s+ch[i]nh\s+ph[u]\b/i);
  let ket = mVn ? sauSach.slice(0, mVn.index + mVn[0].length) : sauSach.slice(0, 900);
  const lyDoSach = lamSachQuyenRiengTu(gonChu(ket).replace(/[.\s/]*$/, ''));
  const ma = trichMaKetLuan8So(lyDoSach);
  if (!ma) return null;
  return { ly_do: lyDoSach, ma_ket_luan_8_so: ma };
}

/** Đơn vị đề nghị (cơ quan, không phải doanh nghiệp): "Theo đề nghị của Cục trưởng Cục Thuế XNK". */
export function trichDonViDeNghi(text) {
  const t = String(text ?? '');
  const re = new RegExp(`${reNhanCham('đề nghị của').source}[ \\t]*`, 'gi');
  const ds = [...fold1(t).matchAll(re)];
  if (!ds.length) return null;
  const m = ds[ds.length - 1];
  const phan = t.slice(m.index + m[0].length, m.index + m[0].length + 120);
  const dung = gonChu(phan).split(/[,;.]/)[0].trim();
  if (!dung || dung.length < 4) return null;
  return dung;
}

// ---------------------------------------------------------------- quyền riêng tư

/** Dấu hiệu còn sót tên doanh nghiệp / MST / số tờ khai trong chuỗi định ghi. */
export function coDauHieuCaNhan(text) {
  const t = String(text ?? '');
  if (/\bMST\b\s*[:.]?\s*\d{6,13}/i.test(t)) return 'mst';
  if (/mã\s*s\s*ố\s*th\s*u\s*ế\s*[:.]?\s*\d{6,13}/i.test(t)) return 'mst';
  if (/\bsố\s*C\.?\s*\/?\s*O\s*[:.]\s*(?!##CO##)[A-Z0-9-]{6,}/i.test(t)) return 'so_co';
  if (/\b\d[\d\s]{8,14}\s*\/\s*[A-Z]\d{2}\b/.test(t)) return 'so_to_khai';
  if (/\b(?:Công\s*ty|Cty|TNHH|Doanh\s*nghiệp|Hợp\s*doanh|Liên\s*doanh|Laboratories|Industry\s*(?:and|&)\s*Trade)\b/i.test(t)) return 'ten_dn';
  if (/(?:\bNh[àa]\s*SX|\bNSX)\s*[:.](?!\s*(?:\d|##DN##))[^,;()\n]{2,}/iu.test(t)) return 'ten_dn';
  for (const mNsx of t.matchAll(/\b(?:Nh[àa]\s*SX|NSX)\s*[:.]?\s*([^,;()\n]{1,80}?)##DN##/giu)) {
    const cleanMid = mNsx[1].trim();
    if (cleanMid && !/^\d/.test(cleanMid) && !/^##DN##/i.test(cleanMid)) return 'ten_dn';
  }
  if (/\b(?:Co[,.\s]*Ltd|Inc|GmbH|Corp(?:oration)?|Limited|Pte\s+Ltd)\b/i.test(t)) return 'ten_dn';
  if (/(?:\b(?:S\.A\.|B\.V\.|Sp\.?\s*z\.?\s*o\.?\s*o\.?)|##DN##\.?\s*z\.?\s*o\.?\s*o\.?)(?=$|[\s,;.)\]”"'])/i.test(t)) return 'ten_dn';
  return null;
}

/**
 * Bỏ dấu vết cá nhân khỏi chuỗi định ghi — theo luật riêng tư của kho công khai
 * (không tên doanh nghiệp, MST, số tờ khai, địa chỉ). Chỉ thay bằng khoảng trắng
 * (không bịa thêm nội dung).
 */
export function lamSachQuyenRiengTu(text) {
  let s = String(text ?? '').normalize('NFC');
  // MST / mã số thuế
  s = s.replace(/\b(MST)\s*[:.]?\s*\d{6,13}(?:-\d{3})?/gi, '$1: ##MST##');
  s = s.replace(/m\s*ã\s*s\s*ố\s*th\s*u\s*ế\s*[:.]?\s*\d{6,13}(?:-\d{3})?/gi, 'mã số thuế: ##MST##');
  // số C/O & số, ngày tờ khai hải quan (kể cả OCR tách khoảng trắng giữa dãy số)
  s = s.replace(/\b(s[ốồ]\s*C\.?\s*\/?\s*O)\s*[:.]?\s*[A-Z0-9-]{6,}(?:\s+ng[àa]y\s+\d{1,2}\/\d{1,2}\/\d{2,4})?/gi, '$1: ##CO##');
  s = s.replace(/\b\d[\d\s]{8,14}\s*\/\s*[A-Z]\d{2}\b/g, '##TOKHAI##');
  s = s.replace(/(?:T\s*[ờo]\s*k\s*h\s*a\s*i\s*s\s*[ốồ]|Số,\s*ngày\s*tờ\s*khai[^:]*)\s*[:.]?\s*[^;\n]{0,220}?(?=(?:\s*\d\.\s*|\s*$))/gi, ' ');
  // "Đơn vị nhập khẩu: …" / "Đơn vị xuất/ nhập khẩu ##DN##; …" (bắt buộc "khẩu" để không chém "đơn vị nhập/xuất" của nhóm 84.71)
  s = s.replace(/(?:\b\d\.\s*)?Đ\s*[ơo]\s*n\s*v\s*[iị]\s*(?:xu[ấa]t\s*[\/,-]?\s*nh[ậa]p|nh[ậa]p|xu[ấa]t)\s*k\s*h\s*[ẩa]\s*[uv][\s\S]{0,450}?(?=(?:[,;\s.]*\b[345]\.\s|\n|$))/gi, ' ');
  // phần kết hành chính / "Nơi nhận: …" / "Mới nhận: …" chứa DN & địa chỉ
  s = s.replace(/Thông\s*báo\s*này\s*có\s*hiệu\s*lực[\s\S]{0,900}/gi, ' ');
  s = s.replace(/(?:N\s*[ơoớ]\s*i|M\s*[ớo]\s*i)\s*nh\s*[ậa]\s*[nm]\s*[:.]?[\s\S]{0,900}/gi, ' ');
  // địa chỉ trong ngoặc sau tên DN hoặc nhãn Đ/c:, Địa chỉ: (chừa trụ sở TCHQ Lô E3 trong chữ ký số)
  s = s.replace(/\(\s*(?:Đ\s*\/\s*c|Đ\s*[iị]a\s*ch\s*[iỉ])\s*[:.]\s*[^)]*\)/gi, ' ');
  s = s.replace(/(?:Đ\s*[iị]a\s*ch\s*[iỉ]|Đ\s*\/\s*c)\s*[:.](?!\s*L\s*[oô]\s*[EÈ]\s*3\b)\s*[^;.\n]{0,260}/gi, ' ');
  // tên doanh nghiệp Việt + Anh
  s = s.replace(/(?:\bCh[iỉ]\s*nh[aá]nh\s+)?\b(?:Công\s*ty|Cty|TNHH|Doanh\s*nghiệp|Hợp\s*doanh|Liên\s*doanh|Công\s*ty\s*TNHH\s*\S+|Công\s*ty\s*Cổ\s*phần\s*[^,;.\n]{0,60})[^,;.\n]{0,80}/gi, '##DN##');
  s = s.replace(/\b(?:Co[,.\s]*Ltd|Inc|GmbH|Corp(?:oration)?|Limited|Pte\s+Ltd)\b\.?/gi, '##DN##');
  s = s.replace(/\b(?:S\.A\.|B\.V\.|Sp\.?\s*z\.?\s*o\.?\s*o\.?)(?=$|[\s,;.)\]”"'])/gi, '##DN##');
  s = s.replace(/##DN##\.?\s*z\.?\s*o\.?\s*o\.?(?=$|[\s,;.)\]”"'])/gi, '##DN##');
  // nhà sản xuất ghi tên doanh nghiệp ở đuôi dòng (giữ nguyên NSX: MM/YYYY ngày sản xuất)
  s = s.replace(/\b(Nh[àa]\s*SX|NSX)\s*[:.](?!\s*(?:\d|##DN##))\s*[^,;()\n]+?(?=\.\s+(?:S[ốồ]\b|\bHSD\b|\bHD\b)|\s*(?:--|\bHSD\b|\bHD\b|\bm[ớo]i\s*\d|[,;(\n]|$))/gi, '$1: ##DN##');
  s = s.replace(/\b(Nh[àa]\s*SX|NSX)(\s*[:.]?\s*)([^,;()\n]{1,80}?)##DN##/gi, (m, lbl, sep, mid) => {
    const cleanMid = mid.trim();
    if (!cleanMid || /^\d/.test(cleanMid) || /^##DN##/.test(cleanMid)) return m;
    return `${lbl}${sep.includes(':') ? ': ' : ' '}##DN##`;
  });
  // số điện thoại / email / fax (bắt buộc có dấu ':' hoặc dãy số điện thoại thật, tránh cắt nhầm chữ "điện thoại" mô tả hàng)
  s = s.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '##EMAIL##');
  s = s.replace(/\b(Điện\s*thoại|ĐT|Email|Fax)\s*[:.]\s*(?:[\w.+-]+@[\w.-]+|[+\d().\-\/]{6,}|[^\s,;]{4,})/gi, '$1: ##DT##');
  s = s.replace(/\b(Điện\s*thoại|ĐT|Fax)\s+([+\d().\-]{7,})/gi, '$1: ##DT##');
  s = s.replace(/\s{2,}/g, ' ').trim();
  return s;
}

// ---------------------------------------------------------------- tiện ích

/** Ghi 1 dòng JSONL (tạo thư mục nếu chưa có). */
export function ghiJsonl(file, obj) {
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(obj)}\n`);
}

/** Đọc 1 tệp JSON, trả null nếu hỏng/không có. */
export function docJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

/** Ngủ (ms) — dùng để giới hạn tần suất gọi server. */
export function nghe(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

/**
 * Đọc tham số dòng lệnh: `--ten giá trị` | `--ten=giá trị` | `--cờ` (cờ → true).
 * Trả { gia, duong } — duong là các đối số không theo tuỳ chọn.
 */
export function docArg(argv) {
  const gia = {};
  const duong = [];
  const a = Array.isArray(argv) ? argv : [];
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    if (typeof x === 'string' && x.startsWith('--')) {
      const eq = x.indexOf('=');
      if (eq >= 0) gia[x.slice(2, eq)] = x.slice(eq + 1);
      else if (i + 1 < a.length && !String(a[i + 1]).startsWith('--')) { gia[x.slice(2)] = a[i + 1]; i += 1; }
      else gia[x.slice(2)] = true;
    } else duong.push(x);
  }
  return { gia, duong };
}

/** Chuỗi so khớp số hiệu bỏ ký tự thừa: "503 /TB-TCHQ" → "503/TB-TCHQ". */
export function khoaSoHieu(soHieu) {
  return String(soHieu ?? '').normalize('NFC').toUpperCase().replace(/Đ/g, 'D').replace(/\s+/g, '');
}

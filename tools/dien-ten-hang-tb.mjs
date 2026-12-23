#!/usr/bin/env node
// Điền tên hàng thật vào `ten` của các thông báo phân loại / xác định trước mã số đang mang tên giả
// «Phân loại mã HS theo tracuuhs.com (NNNN.NN.NN)» trong registry/van-ban/ (issue #1326).
//
//   node tools/dien-ten-hang-tb.mjs                 # = --kiem: chỉ kiểm, KHÔNG ghi, in thống kê
//   node tools/dien-ten-hang-tb.mjs --ghi           # ghi vào registry/van-ban/*.yaml
//   node tools/dien-ten-hang-tb.mjs --kiem --json   # toàn bộ kết quả (đã điền + còn lại kèm lý do) dạng JSON
//   node tools/dien-ten-hang-tb.mjs --mau 30 --seed 1326   # bảng mẫu ngẫu nhiên (seed cố định) để soát tay
//   node tools/dien-ten-hang-tb.mjs --con-lai       # in danh sách còn tên giả kèm lý do (markdown)
//   [--root <dir>]                                  # chạy trên sổ khác (test)
//
// Quy ước đầu ra (theo 494 thông báo đã có tên trong sổ):
//   <phần đầu> (<tên hàng đã rút gọn>, mã số NNNN.NN.NN)
//
// ── QUYẾT ĐỊNH VỀ NGUỒN (đo trên 2.003 tên giả, 23/12/2026) ─────────────────────────────────────
// Chỉ dùng dữ liệu trong chính kho này. Thứ tự ưu tiên nguồn TÊN HÀNG:
//   1. LÔ  data/customs/lo/tracuuhs-*.json (`description`, `hsCode`, `source.reference` + `issuedDate`).
//      Lý do đứng đầu: là chữ gõ (không qua OCR), đã qua bộ làm sạch của bộ đóng gói lô (bỏ phần lớn tên
//      doanh nghiệp / trị giá — phần sót tool này lọc tiếp), khoá số + năm rõ ràng, và mã khớp mã sổ đang ghi
//      ở 1.824/1.826 bản ghi có mã đủ 8 số.
//   2. TỆP CHI TIẾT data/customs/processed/tracuuhs-detail-*.json (`ten_hang` + `mo_ta`, `ma_hs`) — cùng gốc
//      chữ với lô, chỉ dùng cho thông báo không lọt vào lô nào (bản bị bộ đóng gói giữ lại "xử tay").
//      NĂM lấy từ dòng «…, ngày … tháng … năm YYYY» của chính toàn văn, KHÔNG tin năm trong `so_hieu` của tệp
//      (có bản ghi «2840/TB-TCHQ/2026» mà văn bản ký năm 2018 — sổ đang có 5 bản tên giả nghi sai năm kiểu này).
//   3. NỘI DUNG TRÍCH PDF data/customs/processed/tb-noi-dung/<slug>.json (`ten_hang`, `ma_ket_luan_8_so`).
//      Đứng CUỐI dù là PDF Cổng Hải quan: 636/673 bản qua OCR (chữ lỗi dấu), và 213/673 bản có mã LỆCH
//      mã sổ — phần lớn do PDF của thông báo cùng số nhưng KHÁC NĂM (`canh_bao_nam` bật ở 565 bản).
//      Chỉ nhận khi `trang_thai: ok`, mã 8 số trùng đúng mã sổ và chữ không dính rác OCR. (Lần chạy đầu: nguồn này
//      không điền thêm được bản nào — các bản còn sót đều lệch mã hoặc ghi «theo phụ lục đính kèm»; giữ làm lưới
//      cho các bản trích về sau.)
// PHẦN ĐẦU của `ten` (thứ tự):
//   a. TIÊU ĐỀ in trên chính thông báo, đọc từ toàn văn trong tệp chi tiết («VỀ KẾT QUẢ PHÂN LOẠI ĐỐI VỚI HÀNG
//      HÓA XUẤT KHẨU, NHẬP KHẨU», «VỀ KẾT QUẢ XÁC ĐỊNH TRƯỚC MÃ SỐ»…) — chữ của văn bản, có ở gần hết các bản.
//   b. Trích yếu trên Cổng Hải quan (`noi_dung_tom_tat` trong all-1990-2026.csv) khi khớp số hiệu + ngày ban
//      hành. Trích yếu ở đó hay kèm tên doanh nghiệp / viết tắt "xk, nk" / hoặc chính là mô tả hàng, nên KHÔNG
//      chép nguyên: chỉ giữ nguyên văn khi nó đúng là một trích yếu chung, còn lại chỉ dùng để nhận loại.
//   c. `loai_phan_loai` của sổ → viết theo mẫu chuẩn.
//   Tiêu đề (a) khác loại với `loai_phan_loai` sổ đang ghi → vẫn viết theo tiêu đề, đếm riêng để báo cáo;
//   KHÔNG sửa `loai_phan_loai`. Trích yếu (b) khác loại mà không có toàn văn đối chứng → không điền.
//
// ── LUẬT (không đổi khi sửa tool) ───────────────────────────────────────────────────────────────
//   - Khớp theo SỐ + LOẠI (TB-TCHQ / TB-CHQ) + NĂM. Số TB đánh lại mỗi năm; lệch năm = văn bản khác.
//   - Mã trong `ten` mới phải trùng mã trong tên giả (mã sổ đã ghi nhận). Lệch → KHÔNG điền, báo cáo.
//     Riêng tên giả chỉ ghi nhóm 4 số («2920...»): chỉ điền khi nguồn có đúng MỘT mã 8 số thuộc nhóm đó,
//     và ghi rõ trong `ghi_chu` rằng mã 8 số lấy theo nguồn.
//   - Không tên doanh nghiệp, MST, số tờ khai, trị giá, số lô, hạn dùng trong `ten`. Đoạn nào còn dính → bỏ
//     cả đoạn; không còn gì → không điền.
//   - Chỉ đổi `ten` và `ghi_chu`. KHÔNG đổi `xac_minh`, `tinh_trang`, `loai_phan_loai`, `nguon`.
//   - Sửa theo dòng (không dump lại cả tệp) để diff chỉ có đúng 2 dòng mỗi tệp.
//   - Mọi regex chạm chữ dữ liệu thật đều chạy trên chuỗi đã chặn trần độ dài (TRAN_DAU_VAO) và không
//     lồng lượng từ — xem ca 40.000 từ lặp trong tools/test/test-dien-ten-hang-tb.mjs.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import yaml from 'js-yaml';
import { ROOT } from './lib/registry.mjs';
import { chuanBaseSoHieu, chuanNgayIso, parseCsv, tachKhoaRegistry } from './gan-nguon-tb-tchq-lv313.mjs';

export const TEN_TOOL = 'tools/dien-ten-hang-tb.mjs';
export const DO_DAI_MO_TA = 240;
export const TRAN_DAU_VAO = 2000;
const YAML_OPTS = { lineWidth: -1, noRefs: true, quotingType: "'" };

// ───────────────────────────── tên giả ─────────────────────────────
const RE_TEN_GIA = /^Phân loại mã HS theo tracuuhs\.com \((\d{4})(?:\.(\d{2})\.(\d{2})|\.\.\.)\)$/;

/**
 * Nhận tên giả. Trả `{ ma: '3504.00.00', ma8: '35040000', nhom: '3504', cut: false }`,
 * `{ ma: null, ma8: null, nhom: '2920', cut: true }` (tên giả chỉ ghi nhóm), hoặc null nếu không phải tên giả.
 * @param {unknown} ten
 */
export function tachTenGia(ten) {
  const m = String(ten ?? '').trim().match(RE_TEN_GIA);
  if (!m) return null;
  if (m[2] === undefined) return { ma: null, ma8: null, nhom: m[1], cut: true };
  return { ma: `${m[1]}.${m[2]}.${m[3]}`, ma8: `${m[1]}${m[2]}${m[3]}`, nhom: m[1], cut: false };
}

/** '35040000' → '3504.00.00' (null nếu không phải 8 chữ số). */
export function chamMa(ma8) {
  const s = String(ma8 ?? '').replace(/\D/g, '');
  return s.length === 8 ? `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6)}` : null;
}

// ───────────────────────────── làm sạch tên hàng ─────────────────────────────
// Cụm khuôn mẫu xoá hẳn (không mang nghĩa tên hàng). Mỗi mẫu có trần độ dài, không lồng lượng từ.
const XOA_CUM = [
  /Theo hồ sơ[^:]{0,140}(?:như sau|sau)\s*:/gi,
  /Thông tin (?:mô tả )?hàng h(?:óa|oá) do doanh nghiệp cung cấp\s*:/gi,
  /,?\s*\(?\s*(?:hàng\s+)?mới\s+100\s*%\s*\)?/gi,
  /\s*(?:phụ lục\s+tờ khai|PLTK)(?![\p{L}\d])/giu,
  /\(\s*mục(?:\s+số)?\s+\d{1,3}[^)]{0,30}\)/gi,
  /(?:visa\s*#?\s*:?\s*)?\d{3,6}\/\d{2}\/CBMP-QLD/gi,                 // số phiếu công bố mỹ phẩm (gắn với bên công bố)
  /,?\s*ngày\s+\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4}/gi,                      // ngày của chứng từ kèm theo
  /#&/g,
];
// Từ khoá mở đầu phần đuôi không thuộc tên hàng (nhà sản xuất, số lô, hạn dùng, tờ khai, công văn, phiếu giám định…):
// cắt đoạn từ vị trí khớp. Tìm trên bản chữ thường; `sauLaTen` = chỉ cắt khi ngay sau là chữ hoa / chữ số (tên riêng).
const CAT_DUOI = [
  { re: /(?:nhà\s+sản\s+xuất|nhà\s+sx|hãng\s+sản\s+xuất|hãng\s+sx|(?<![\p{L}\d])hsx|(?<![\p{L}\d])nsx)\s*[:.]?\s*/u, sauLaTen: true },
  { re: /(?:(?<![\p{L}\d])của\s+)?(?<![\p{L}\d])hãng\s*:?\s+/u, sauLaTen: true },
  { re: /do\s+(?:công ty|cty|hãng)(?![\p{L}\d])/u },
  { re: /,?\s*(?:sản xuất|sx)\s+(?:bởi|tại\s+nhà máy)(?![\p{L}\d])/u },
  { re: /(?:manufacturer|manufactured by|made by|producer|nhà cung cấp|(?<![\p{L}\d])ncc)\s*:?\s/u },
  { re: /(?:số\s+hđ|(?<![\p{L}\d])hđ\s*(?:số|:)|số\s+hợp đồng|(?<![\p{L}\d])inv(?:oice)?\s*(?:no|số|:))/u },
  { re: /(?:hàng\s+)?(?:nk|nhập khẩu|nhập)\s+theo(?![\p{L}\d])/u },
  { re: /(?<![\p{L}\d])(?:pd|mfg|exp)\s*:\s*\d/u },
  { re: /(?:số\s+lô|số\s+batch|batch\s+no|(?<![\p{L}\d])lot\s*(?:no\.?)?\s*:)/u },
  { re: /(?:hạn\s+sử\s+dụng|hạn\s+dùng|hạn\s+sd|(?<![\p{L}\d])hsd(?![\p{L}\d])|ngày\s+sx|ngày\s+sản\s+xuất)/u },
  { re: /(?:theo\s+)?(?:(?<![\p{L}\d])tk(?:nk|hq)?(?![\p{L}\d])|tờ khai)[^.;]{0,30}\d{9}/u },
  { re: /xđ\s+mã\s+hs/u },
  { re: /(?:(?<![\p{L}\d])kbhc(?![\p{L}\d])|khai báo h(?:óa|oá) chất)/u },
  { re: /(?:(?<![\p{L}\d])gplh|(?<![\p{L}\d])gpnk|giấy phép)\s*(?:số|:)/u },
  { re: /(?:nk\s+theo|theo|tham khảo)\s+(?:công văn|cv|tt\s?\d)/u },
  { re: /(?:theo\s+)?(?:kết quả giám định|kết quả phân tích|kq\s*ptpl|(?<![\p{L}\d])kqg[dđ]|(?<![\p{L}\d])kq\s*:|(?<![\p{L}\d])gđ\s*:|\/ptpl|xin\s+ptpl)/u },
  { re: /đơn\s+vị\s+(?:xuất|nhập)\s+khẩu/u },
  { re: /doanh nghiệp đề nghị/u },
  { re: /(?<![\p{L}\d])dn\s+cam kết/u },
  { re: /hàng\s+(?:nhập|dùng|nk)\s+cho\s+dự án/u },
  { re: /##/u },
];
// Còn dính một trong các dấu hiệu này sau khi cắt → bỏ cả đoạn (thà thiếu còn hơn lộ).
const CAM = [
  { ten: 'ten_doanh_nghiep', re: /công ty|(?<![\p{L}\d])cty(?![\p{L}\d])|c\.ty|tnhh|cổ phần|(?<![\p{L}\d])co\.?\s*,?\s*ltd|(?<![\p{L}\d])ltd(?![\p{L}\d])|(?<![\p{L}\d])jsc(?![\p{L}\d])|(?<![\p{L}\d])corp(?![\p{L}\d])|corporation|(?<![\p{L}\d])inc(?![\p{L}\d])|gmbh|sp\.?\s?z\.?\s?o\.?\s?o|(?<![\p{L}\d])pte(?![\p{L}\d])|limited|tập đoàn|chi nhánh|##/iu },
  { ten: 'so_to_khai_hoac_day_so_dai', re: /\d{10}/ },
  { ten: 'ma_so_thue', re: /(?<![\p{L}\d])mst(?![\p{L}\d])|mã số thuế/iu },
  { ten: 'tri_gia', re: /(?<![\p{L}\d])(?:usd|vnd|eur)(?![\p{L}\d])|đơn giá|trị giá|(?<![\p{L}\d])giá\s*:/iu },
  { ten: 'chung_tu', re: /hợp đồng|invoice|h(?:óa|oá) đơn|tờ khai/iu },
];
const RE_THEO_PHU_LUC = /phụ lục(?:\s+\S{1,12}){0,2}\s+(?:đính\s+)?kèm|theo\s+(?:các\s+)?phụ lục/i;   // chỉ xét trên đoạn ngắn (< 60 ký tự)
const RE_RAC_OCR = /[¡¿ˆ¬¦§¤\uFFFD]/;

/** Kiểm một chuỗi còn dính thông tin không được vào `ten` không. Trả tên luật đầu tiên vi phạm hoặc null. */
export function viPhamRiengTu(s) {
  const t = String(s ?? '').slice(0, TRAN_DAU_VAO);
  for (const c of CAM) if (c.re.test(t)) return c.ten;
  return null;
}

function boNgoacHo(s) {
  // Cắt tại ngoặc mở chưa đóng cuối cùng (phần đuôi bị cắt dở); bỏ ngoặc đóng thừa ở cuối.
  let out = s;
  for (let vong = 0; vong < 4; vong += 1) {
    const stack = [];
    let thua = -1;
    for (let i = 0; i < out.length; i += 1) {
      const c = out[i];
      if (c === '(' || c === '[') stack.push(i);
      else if (c === ')' || c === ']') { if (stack.length) stack.pop(); else thua = i; }
    }
    if (!stack.length && thua < 0) break;
    if (stack.length) out = out.slice(0, stack[stack.length - 1]);
    else out = out.slice(0, thua) + out.slice(thua + 1);
  }
  return out;
}

const tiaDuoi = (s) => s.replace(/[\s,;:.\-–—+/(\[]+$/u, '');
// Chữ treo cuối đoạn do nguồn cắt dở ("…, quy cách:", "…, hàng", "… KT:").
const boChuTreo = (s) => tiaDuoi(s.replace(/(?<=[\p{Ll}\d.\s)])VN$/u, '').replace(/[,.;]?\s+(?:hàng|quy cách|kt|kích thước|chiều dài|chiều rộng|size|của)\s*:?$/iu, ''));
const tiaDau = (s) => s.replace(/^[\s,;:.\-–—+•*)\]]+/u, '');

function catDuoi(seg) {
  const thuong = seg.toLowerCase();
  const coSo = thuong.length === seg.length ? thuong : seg;
  let cat = seg.length;
  for (const { re, sauLaTen } of CAT_DUOI) {
    const m = re.exec(coSo);
    if (!m || m.index >= cat) continue;
    if (sauLaTen) {
      const sau = seg[m.index + m[0].length] || '';      // hết đoạn ngay sau từ khoá ("…, nhà SX") cũng cắt
      if (sau && !/[\p{Lu}\d]/u.test(sau)) continue;
    }
    cat = m.index;
  }
  return cat < seg.length ? seg.slice(0, cat) : seg;
}

/**
 * Rút gọn về tối đa `max` ký tự, cắt ở ranh giới từ, thêm «…». Không để ngoặc mở dở.
 * @param {string} s
 * @param {number} [max]
 */
export function catGon(s, max = DO_DAI_MO_TA) {
  const t = String(s ?? '').trim();
  if (t.length <= max) return t;
  const dau = t.slice(0, max + 1);
  let i = dau.lastIndexOf(' ');
  if (i < Math.floor(max * 0.6)) i = max;
  let out = tiaDuoi(t.slice(0, i));
  const canBang = tiaDuoi(boNgoacHo(out));
  if (canBang.length >= Math.min(80, Math.floor(max / 3))) out = canBang;
  return `${out}…`;
}

/**
 * Làm sạch mô tả hàng lấy từ nguồn thành phần tên hàng cho `ten`.
 * @param {unknown} tho
 * @param {{ ocr?: boolean, max?: number }} [opts]
 * @returns {{ moTa: string | null, lyDo: string | null }}
 */
export function lamSachMoTa(tho, opts = {}) {
  let s = String(tho ?? '').normalize('NFC').slice(0, TRAN_DAU_VAO)
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return { moTa: null, lyDo: 'nguon_khong_co_ten_hang' };
  if (/^Đính chính Thông báo\s+\d{1,6}\/TB-/i.test(s)) return { moTa: null, lyDo: 'mo_ta_la_trich_dan_dinh_chinh' };
  if (opts.ocr) {
    if (RE_RAC_OCR.test(s)) return { moTa: null, lyDo: 'rac_ocr' };
    s = s.replace(/\s\d{1,2}\.$/, '');           // số mục kế tiếp dính đuôi ("… (mục 19) 2.")
  }
  for (const re of XOA_CUM) s = s.replace(re, ' ');
  s = s.replace(/[.,;]\s+(?=[.,;])/g, '').replace(/\s+([,.;])/g, '$1');
  s = s.replace(/(^|\s)Mục\s+\d{1,3}\s*[:.]\s*/gi, '$1')
    .replace(/^(?:Mục\s+\d{1,3}\s+)?(?:(?:của\s+)?phụ lục\s+)?tờ khai(?:\s+hải quan)?\s*:\s*/i, '')
    .replace(/^(?:Mục\s+\d{1,3}\s+)?(?:tờ khai hải quan|tờ khai|tờ)\s+(?=[-–—])/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  let gapPhuLuc = false;
  let gapCam = null;
  const giu = [];
  const doan = s.split(/\s+[-–—]+\s+|\s+[-–—]{2,}|^[-–—+]+\s+/u);
  for (let k = 0; k < doan.length; k += 1) {
    let seg = tiaDau(doan[k] || '');
    if (!seg) continue;
    if (seg.length < 60 && RE_THEO_PHU_LUC.test(seg)) { gapPhuLuc = true; continue; }
    seg = boChuTreo(tiaDuoi(boNgoacHo(tiaDuoi(catDuoi(seg))))).replace(/\s{2,}/g, ' ');
    if (!giu.length) {
      // Mã vật tư nội bộ dính liền đầu tên ("PG003Phụ gia…", "1062532-Thực phẩm…"): còn lại sau khi nguồn bỏ "#&".
      const m = seg.match(/^[A-Z0-9][A-Z0-9_.\-]{1,19}\/?(?=\p{Lu}\p{Ll})/u)
        || seg.match(/^[A-Z]{0,3}\d{5,12}\s*[-/]\s*(?=\p{L})/u)
        || seg.match(/^[A-Z]{0,3}\d{6,12}\s+(?=\p{Lu}\p{Ll})/u)
        || seg.match(/^\d{6,12}(?=[A-Z]{3})/u)
        || seg.match(/^\([A-Z0-9_.\-]{4,20}\)\s*(?=\p{L})/u);
      if (m && /[\d_]/.test(m[0])) seg = seg.slice(m[0].length);
    }
    seg = tiaDau(seg);
    if (seg.includes('; ')) {
      // "Hạt nhựa PET tái sinh.; Hạt nhựa PET tái sinh" — nguồn lặp tên thương mại và tên gọi: giữ một.
      const phan = [];
      for (const p of seg.split(/;\s+/)) {
        const chuan = p.replace(/[.\s]+$/, '').toLowerCase();
        if (chuan && !phan.some((x) => x.replace(/[.\s]+$/, '').toLowerCase() === chuan)) phan.push(p);
      }
      seg = phan.join('; ');
    }
    if ((seg.match(/\p{L}/gu) || []).length < 3) continue;
    const cam = viPhamRiengTu(seg);
    if (cam) { gapCam = gapCam || cam; continue; }
    if (giu.some((x) => x.toLowerCase() === seg.toLowerCase())) continue;
    giu.push(seg);
  }
  if (!giu.length) {
    if (gapCam) return { moTa: null, lyDo: `con_thong_tin_rieng:${gapCam}` };
    if (gapPhuLuc) return { moTa: null, lyDo: 'ten_hang_theo_phu_luc_dinh_kem' };
    return { moTa: null, lyDo: 'khong_con_ten_hang_sau_loc' };
  }
  const moTa = tiaDuoi(catGon(giu.join(' - '), opts.max ?? DO_DAI_MO_TA).replace(/\.(…?)$/, '$1'));
  const cam = viPhamRiengTu(moTa);
  if (cam) return { moTa: null, lyDo: `con_thong_tin_rieng:${cam}` };
  return { moTa, lyDo: null };
}

// ───────────────────────────── phần đầu của `ten` ─────────────────────────────
export const DAU_CHUAN = {
  XAC_DINH_TRUOC: 'Thông báo về kết quả xác định trước mã số',
  KIEM_TRA_XAC_DINH_LAI: 'Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu',
  DINH_CHINH: 'Thông báo đính chính',
  DINH_CHINH_XAC_DINH_TRUOC: 'Thông báo đính chính Thông báo kết quả xác định trước mã số',
  DINH_CHINH_PHAN_LOAI: 'Thông báo đính chính Thông báo kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu',
};
const RE_TRICH_YEU_CHUNG = [
  /^(?:thông báo )?(?:về (?:việc )?|v\/v )?kết quả xác định trước mã số\.?$/i,
  /^(?:thông báo )?(?:về (?:việc )?|v\/v )?kết quả phân loại đối với hàng h(?:óa|oá) xuất khẩu, nhập khẩu\.?$/i,
];

// Tiêu đề in ngay dưới dòng ngày ký của chính thông báo (toàn văn trong tệp chi tiết) → phần đầu của `ten`.
// Chỉ nhận đúng các tiêu đề đã biết; tiêu đề lỗi chữ ("ĐỐI VỚI HÓA…") bỏ qua, lùi về nguồn sau.
export const TIEU_DE_VAN_BAN = new Map([
  ['VỀ KẾT QUẢ PHÂN LOẠI ĐỐI VỚI HÀNG HÓA XUẤT KHẨU, NHẬP KHẨU', 'Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu'],
  ['VỀ KẾT QUẢ XÁC ĐỊNH TRƯỚC MÃ SỐ', 'Thông báo về kết quả xác định trước mã số'],
  ['VỀ SỬA ĐỔI, THAY THẾ THÔNG BÁO KẾT QUẢ XÁC ĐỊNH TRƯỚC MÃ SỐ', 'Thông báo về sửa đổi, thay thế Thông báo kết quả xác định trước mã số'],
  ['VỀ SỬA ĐỔI, THAY THẾ THÔNG BÁO KẾT QUẢ PHÂN LOẠI HÀNG HÓA', 'Thông báo về sửa đổi, thay thế Thông báo kết quả phân loại hàng hóa'],
  ['VỀ THAY THẾ THÔNG BÁO KẾT QUẢ PHÂN LOẠI ĐỐI VỚI HÀNG HÓA XUẤT KHẨU, NHẬP KHẨU', 'Thông báo về thay thế Thông báo kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu'],
]);

/**
 * Đọc tiêu đề của thông báo từ toàn văn: dòng chữ in hoa giữa «…, ngày … tháng … năm YYYY» và «Căn cứ…» /
 * «TỔNG CỤC TRƯỞNG…». Trả phần đầu chuẩn cho `ten` (theo TIEU_DE_VAN_BAN) hoặc null.
 */
export function tieuDeTuToanVan(noiDung) {
  const dau = String(noiDung ?? '').slice(0, 4000).replace(/\s+/g, ' ');
  const m = dau.match(/ngày \d{1,2} tháng [\d ]{1,4}năm \d{4} (.{0,220})/i);
  if (!m) return null;
  const i = m[1].search(/ (?:TỔNG CỤC TRƯỞNG|CỤC TRƯỞNG|Căn cứ)/);
  if (i <= 0) return null;
  const td = m[1].slice(0, i).trim().replace(/^THÔNG BÁO /, '');
  return TIEU_DE_VAN_BAN.get(td) || null;
}

/** Nhận loại thông báo từ trích yếu Cổng Hải quan. Trả khoá của DAU_CHUAN hoặc null. */
export function lopTuTrichYeu(tomTat) {
  const t = String(tomTat ?? '').slice(0, 400).toLowerCase();
  const dc = t.includes('đính chính');
  const xdt = /xác (?:định|nhận) trước/.test(t);
  const pl = /kết quả phân loại|phân loại đối với hàng|phân loại hàng h/.test(t);
  if (dc && xdt) return 'DINH_CHINH_XAC_DINH_TRUOC';
  if (dc && pl) return 'DINH_CHINH_PHAN_LOAI';
  if (dc) return 'DINH_CHINH';
  if (xdt) return 'XAC_DINH_TRUOC';
  if (pl) return 'KIEM_TRA_XAC_DINH_LAI';
  return null;
}

const lopGoc = (lop) => (lop && lop.startsWith('DINH_CHINH') ? 'DINH_CHINH' : lop);

/**
 * Chọn phần đầu của `ten`. Thứ tự: tiêu đề trong toàn văn của chính thông báo → trích yếu Cổng Hải quan →
 * `loai_phan_loai` của sổ. `lechLop` = phần đầu chọn được thuộc loại khác `loai_phan_loai` sổ đang ghi.
 * @param {{ loaiPhanLoai?: string | null, tomTatCsv?: string | null, tieuDe?: string | null }} p
 * @returns {{ dau: string, nguon: 'tieu_de_van_ban' | 'trich_yeu_csv' | 'trich_yeu_csv_chuan_hoa' | 'loai_phan_loai', lop: string, lechLop: boolean } | null}
 */
export function chonPhanDau({ loaiPhanLoai, tomTatCsv, tieuDe }) {
  const lopSo = Object.hasOwn(DAU_CHUAN, loaiPhanLoai || '') ? loaiPhanLoai : null;
  if (tieuDe) {
    const lop = lopTuTrichYeu(tieuDe);
    return { dau: tieuDe, nguon: 'tieu_de_van_ban', lop, lechLop: Boolean(lopSo) && lopGoc(lop) !== lopSo };
  }
  const tt = String(tomTatCsv ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
  const lopCsv = tt ? lopTuTrichYeu(tt) : null;
  if (lopCsv) {
    const lechLop = Boolean(lopSo) && lopGoc(lopCsv) !== lopSo;
    if (RE_TRICH_YEU_CHUNG.some((re) => re.test(tt))) {
      const dau = (tt[0].toUpperCase() + tt.slice(1)).replace(/\.$/, '');
      return { dau, nguon: 'trich_yeu_csv', lop: lopCsv, lechLop };
    }
    return { dau: DAU_CHUAN[lopCsv], nguon: 'trich_yeu_csv_chuan_hoa', lop: lopCsv, lechLop };
  }
  if (lopSo) return { dau: DAU_CHUAN[lopSo], nguon: 'loai_phan_loai', lop: lopSo, lechLop: false };
  return null;
}

/** Ghép `ten` theo quy ước: «<phần đầu> (<tên hàng>[ và N mặt hàng khác], mã số NNNN.NN.NN)». */
export function ghepTen(dau, moTa, ma, soKhac = 0) {
  const them = soKhac > 0 ? ` và ${soKhac} mặt hàng khác` : '';
  return `${dau} (${moTa}${them}, mã số ${ma})`;
}

// ───────────────────────────── sửa YAML theo dòng ─────────────────────────────
function dongVoHuong(khoa, giaTri) {
  return yaml.dump({ [khoa]: giaTri }, YAML_OPTS).replace(/\n$/, '');
}

/**
 * Thay dòng `ten:` và thêm / nối `ghi_chu:` cấp gốc; giữ nguyên mọi dòng khác.
 * Ném lỗi nếu tệp không đúng dạng một-dòng-một-trường, hoặc sau khi sửa có trường nào khác bị đổi.
 * @param {string} raw
 * @param {{ ten: string, ghiChu: string }} p
 */
export function suaYaml(raw, { ten, ghiChu }) {
  const truoc = yaml.load(raw, { schema: yaml.CORE_SCHEMA });
  const lines = raw.split('\n');
  const iTen = lines.findIndex((l) => /^ten:(?:\s|$)/.test(l));
  if (iTen < 0) throw new Error('không thấy dòng ten: cấp gốc');
  if (/^\s+\S/.test(lines[iTen + 1] || '') || /^ten:\s*[|>]/.test(lines[iTen])) throw new Error('ten: trải nhiều dòng — không sửa theo dòng được');
  lines[iTen] = dongVoHuong('ten', ten);

  const iGc = lines.findIndex((l) => /^ghi_chu:(?:\s|$)/.test(l));
  let ghiChuMoi = ghiChu;
  if (iGc >= 0) {
    if (/^\s+\S/.test(lines[iGc + 1] || '') || /^ghi_chu:\s*[|>]/.test(lines[iGc])) throw new Error('ghi_chu: trải nhiều dòng — không sửa theo dòng được');
    const cu = String(truoc.ghi_chu ?? '').trim();
    ghiChuMoi = !cu ? ghiChu : (cu.includes(TEN_TOOL) ? cu : `${cu} · ${ghiChu}`);
    lines[iGc] = dongVoHuong('ghi_chu', ghiChuMoi);
  } else {
    const iTv = lines.findIndex((l) => /^toan_van:(?:\s|$)/.test(l));
    if (iTv >= 0) lines.splice(iTv, 0, dongVoHuong('ghi_chu', ghiChu));
    else {
      let cuoi = lines.length;
      while (cuoi > 0 && lines[cuoi - 1].trim() === '') cuoi -= 1;
      lines.splice(cuoi, 0, dongVoHuong('ghi_chu', ghiChu));
    }
  }
  const moi = lines.join('\n');
  const sau = yaml.load(moi, { schema: yaml.CORE_SCHEMA });
  const { ten: tenSau, ghi_chu: gcSau, ...conSau } = sau;
  const { ten: _t, ghi_chu: _g, ...conTruoc } = truoc;
  if (tenSau !== ten || gcSau !== ghiChuMoi) throw new Error('đọc lại không ra đúng ten / ghi_chu vừa ghi');
  if (!isDeepStrictEqual(conSau, conTruoc)) throw new Error('trường ngoài ten / ghi_chu bị đổi');
  return moi;
}

// ───────────────────────────── chỉ mục nguồn ─────────────────────────────
const docJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const lietKe = (dir, re) => (existsSync(dir) ? readdirSync(dir).filter((f) => re.test(f)).sort() : []);
const them = (map, k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };

/** Lô đã đóng gói: khoá «<số>/TB-…|<năm>» → [{ tep, ma8, moTa, ngay }], tệp xếp tăng dần (bản sau đứng sau). */
export function xayChiMucLo(root) {
  const dir = join(root, 'data', 'customs', 'lo');
  const theoKhoa = new Map();
  const theoSo = new Map();
  for (const f of lietKe(dir, /^tracuuhs-.*\.json$/)) {
    let recs;
    try { recs = docJson(join(dir, f)).records; } catch { continue; }
    if (!Array.isArray(recs)) continue;
    for (const r of recs) {
      const base = chuanBaseSoHieu(r?.source?.reference);
      const ngay = String(r?.source?.issuedDate || '');
      const ma8 = String(r?.hsCode || '');
      if (!base || !/^\d{4}-\d{2}-\d{2}$/.test(ngay) || !/^\d{8}$/.test(ma8)) continue;
      const nam = ngay.slice(0, 4);
      const v = { loai: 'lo', tep: `data/customs/lo/${f}`, ma8, moTa: r.description, ngay };
      them(theoKhoa, `${base}|${nam}`, v);
      them(theoSo, base, nam);
    }
  }
  return { theoKhoa, theoSo };
}

/**
 * Năm ký đọc từ chính văn bản («…, ngày 23 tháng 05 năm 2018» ngay dưới dòng Số:). Trả 'YYYY' hoặc null.
 * Cần vì `so_hieu` trong tệp chi tiết mang năm của hàng đợi cào (có bản ghi «2840/TB-TCHQ/2026» mà văn bản ký năm 2018).
 */
export function namKyTuToanVan(noiDung) {
  const dau = String(noiDung ?? '').slice(0, 4000).replace(/\s+/g, ' ');
  const m = dau.match(/ngày \d{1,2} tháng [\d ]{1,4}năm (\d{4})/i);
  return m ? m[1] : null;
}

/** Tệp chi tiết tracuuhs: khớp theo số + NĂM KÝ đọc từ toàn văn (không tin năm trong `so_hieu` của tệp). */
export function xayChiMucChiTiet(root) {
  const dir = join(root, 'data', 'customs', 'processed');
  const theoKhoa = new Map();
  const theoSo = new Map();
  const tieuDe = new Map();          // «số|năm» → [phần đầu chuẩn đọc từ toàn văn]
  for (const f of lietKe(dir, /^tracuuhs-detail-.*\.json$/)) {
    let recs;
    try { recs = docJson(join(dir, f)).records; } catch { continue; }
    if (!Array.isArray(recs)) continue;
    for (const r of recs) {
      const base = chuanBaseSoHieu(r?.so_hieu);
      const nam = namKyTuToanVan(r?.noi_dung);
      const ma8 = String(r?.ma_hs || '');
      if (!base || !nam) continue;
      const td = tieuDeTuToanVan(r.noi_dung);
      if (td) them(tieuDe, `${base}|${nam}`, td);
      if (!/^\d{8}$/.test(ma8)) continue;
      const tenHang = String(r.ten_hang || '').trim();
      if (/^Thông báo\s/i.test(tenHang)) continue;          // dòng tiêu đề trang chỉ mục, không phải tên hàng
      const moTa = [tenHang, String(r.mo_ta || '').trim()].filter(Boolean).join(' - ');
      them(theoKhoa, `${base}|${nam}`, { loai: 'chi_tiet', tep: `data/customs/processed/${f}`, ma8, moTa, ngay: null });
      them(theoSo, base, nam);
    }
  }
  return { theoKhoa, theoSo, tieuDe };
}

/** Nội dung trích PDF của một thông báo (đọc theo slug — slug đã mang số + năm). */
export function docNoiDung(root, slug) {
  const rel = `data/customs/processed/tb-noi-dung/${slug}.json`;
  const p = join(root, rel);
  if (!existsSync(p)) return null;
  let j;
  try { j = docJson(p); } catch { return null; }
  return {
    loai: 'noi_dung_pdf',
    tep: rel,
    trangThai: j.trang_thai || null,
    ocr: Boolean(j.canh_bao_ocr) || j?.nguon?.cach_lay_chu !== 'pdftotext',
    ma8: /^\d{8}$/.test(String(j.ma_ket_luan_8_so || '')) ? String(j.ma_ket_luan_8_so) : null,
    moTa: j.ten_hang || '',
  };
}

/** Trích yếu Cổng Hải quan: khoá «<số>/TB-…|<năm>» → [{ ngay, tomTat }]. */
export function xayChiMucTrichYeu(root) {
  const p = join(root, 'data', 'customs', 'processed', 'all-1990-2026.csv');
  const idx = new Map();
  if (!existsSync(p)) return idx;
  for (const r of parseCsv(readFileSync(p, 'utf8'))) {
    const base = chuanBaseSoHieu(r.so_hieu);
    const ngay = chuanNgayIso(r.ngay_ban_hanh);
    if (!base || !ngay) continue;
    them(idx, `${base}|${ngay.slice(0, 4)}`, { ngay, tomTat: String(r.noi_dung_tom_tat || '').replace(/\s+/g, ' ').trim() });
  }
  return idx;
}

// ───────────────────────────── chọn tên cho một thông báo ─────────────────────────────
const NHAN_NGUON = {
  lo: (tep) => `lô ${tep}`,
  chi_tiet: (tep) => `tệp chi tiết ${tep}`,
  noi_dung_pdf: (tep) => `nội dung trích PDF qua OCR ${tep}`,
};

/**
 * Chọn ứng viên trong MỘT nguồn theo mã sổ đã ghi. Bản cùng mã ở tệp sau thay bản tệp trước (bản đóng gói lại).
 * @returns {{ ok: true, uv: object, ma: string, soKhac: number } | { ok: false, lyDo: string, chiTiet?: string }}
 */
export function chonTheoMa(ungVien, tenGia) {
  const theoMa = new Map();
  for (const u of ungVien) theoMa.set(u.ma8, u);       // ghi đè: tệp sau thắng
  const maNguon = [...theoMa.keys()].sort();
  if (!tenGia.cut) {
    const uv = theoMa.get(tenGia.ma8);
    if (!uv) return { ok: false, lyDo: 'lech_ma', chiTiet: `sổ ${tenGia.ma} ≠ nguồn ${maNguon.map(chamMa).join(', ')}` };
    return { ok: true, uv, ma: tenGia.ma, soKhac: maNguon.length - 1 };
  }
  const trongNhom = maNguon.filter((m) => m.startsWith(tenGia.nhom));
  if (!trongNhom.length) return { ok: false, lyDo: 'lech_ma', chiTiet: `sổ chỉ ghi nhóm ${tenGia.nhom}… ≠ nguồn ${maNguon.map(chamMa).join(', ')}` };
  if (trongNhom.length > 1) return { ok: false, lyDo: 'nhieu_ma_cung_nhom', chiTiet: `nhóm ${tenGia.nhom}…: ${trongNhom.map(chamMa).join(', ')}` };
  return { ok: true, uv: theoMa.get(trongNhom[0]), ma: chamMa(trongNhom[0]), soKhac: maNguon.length - 1 };
}

const UU_TIEN_LY_DO = ['lech_ma', 'nhieu_ma_cung_nhom', 'bi_loc', 'khong_khop_nam', 'khong_co_nguon'];

/**
 * @param {{ slug: string, doc: object }} vb
 * @param {{ lo: ReturnType<typeof xayChiMucLo>, chiTiet: ReturnType<typeof xayChiMucChiTiet>, trichYeu: Map<string, any[]>, root: string }} cm
 */
export function chonTen(vb, cm) {
  const { slug, doc } = vb;
  const tenGia = tachTenGia(doc.ten);
  if (!tenGia) return { ok: false, lyDo: 'khong_phai_ten_gia' };
  const khoa = tachKhoaRegistry(doc.so_hieu, doc.ngay_ban_hanh);
  if (!khoa) return { ok: false, lyDo: 'so_hieu_la', chiTiet: String(doc.so_hieu) };
  const namNgay = String(doc.ngay_ban_hanh || '').slice(0, 4);
  if (/^\d{4}$/.test(namNgay) && namNgay !== khoa.nam) {
    return { ok: false, lyDo: 'khong_khop_nam', chiTiet: `số hiệu ghi năm ${khoa.nam} nhưng ngay_ban_hanh ${doc.ngay_ban_hanh}` };
  }

  const hong = [];
  let chon = null;
  const thu = (loai, ungVien, opts = {}) => {
    if (chon || !ungVien.length) return;
    const c = chonTheoMa(ungVien, tenGia);
    if (!c.ok) { hong.push({ loai, lyDo: c.lyDo, chiTiet: c.chiTiet }); return; }
    const s = lamSachMoTa(c.uv.moTa, opts);
    if (!s.moTa) { hong.push({ loai, lyDo: 'bi_loc', chiTiet: `${s.lyDo} (${c.uv.tep})` }); return; }
    chon = { ...c, moTa: s.moTa };
  };

  thu('lo', cm.lo.theoKhoa.get(khoa.key) || []);
  thu('chi_tiet', cm.chiTiet.theoKhoa.get(khoa.key) || []);
  if (!chon) {
    const nd = docNoiDung(cm.root, slug);
    if (nd) {
      if (nd.trangThai !== 'ok' || !nd.ma8) hong.push({ loai: 'noi_dung_pdf', lyDo: 'khong_co_nguon', chiTiet: `tb-noi-dung: ${nd.trangThai || 'thiếu trạng thái'}, không dùng được` });
      else if (tenGia.cut) hong.push({ loai: 'noi_dung_pdf', lyDo: 'khong_co_nguon', chiTiet: 'tên giả chỉ ghi nhóm 4 số — không nhận mã 8 số từ bản OCR' });
      else thu('noi_dung_pdf', [nd], { ocr: true });
    }
  }

  if (!chon) {
    const namKhac = new Set();
    for (const idx of [cm.lo.theoSo, cm.chiTiet.theoSo]) for (const n of idx.get(khoa.baseSoHieu) || []) if (n !== khoa.nam) namKhac.add(n);
    const ghiNam = namKhac.size ? `lô / tệp chi tiết chỉ có ${khoa.baseSoHieu} năm ${[...namKhac].sort().join(', ')}` : null;
    // Chỉ còn lý do "không có nguồn" mà lô / tệp chi tiết có đúng số này ở năm khác → nghi sổ ghi sai năm.
    if (hong.every((h) => h.lyDo === 'khong_co_nguon') && ghiNam) {
      return { ok: false, lyDo: 'khong_khop_nam', chiTiet: [ghiNam, ...hong.map((h) => `${h.loai}: ${h.chiTiet}`)].join(' | ') };
    }
    if (!hong.length) return { ok: false, lyDo: 'khong_co_nguon' };
    hong.sort((a, b) => UU_TIEN_LY_DO.indexOf(a.lyDo) - UU_TIEN_LY_DO.indexOf(b.lyDo));
    return { ok: false, lyDo: hong[0].lyDo, chiTiet: [...hong.map((h) => `${h.loai}: ${h.chiTiet || h.lyDo}`), ...(ghiNam ? [ghiNam] : [])].join(' | ') };
  }

  // Phần đầu: tiêu đề trong toàn văn (các bản chi tiết cùng số + năm phải đọc ra cùng một tiêu đề) → trích yếu Cổng → loai_phan_loai.
  const tieuDes = [...new Set(cm.chiTiet.tieuDe.get(khoa.key) || [])];
  const tieuDe = tieuDes.length === 1 ? tieuDes[0] : null;
  const dongCsv = (cm.trichYeu.get(khoa.key) || []).filter((r) => r.ngay === String(doc.ngay_ban_hanh || ''));
  const dauCsv = [...new Set(dongCsv.map((r) => JSON.stringify(chonPhanDau({ loaiPhanLoai: null, tomTatCsv: r.tomTat }))))];
  const tomTatCsv = dauCsv.length === 1 && dauCsv[0] !== 'null' ? dongCsv[0].tomTat : null;
  const dau = chonPhanDau({ loaiPhanLoai: doc.loai_phan_loai, tomTatCsv, tieuDe });
  if (!dau) return { ok: false, lyDo: 'khong_xac_dinh_phan_dau', chiTiet: `loai_phan_loai: ${doc.loai_phan_loai || '(trống)'}, không có tiêu đề / trích yếu nhận được loại` };
  // Tiêu đề in trên chính văn bản thì dùng (đó là chữ của thông báo), chỉ ghi nhận độ lệch để báo cáo;
  // trích yếu Cổng trái loai_phan_loai mà không có toàn văn đối chứng thì không đoán.
  if (dau.lechLop && dau.nguon !== 'tieu_de_van_ban') {
    return { ok: false, lyDo: 'lech_loai_thong_bao', chiTiet: `trích yếu Cổng Hải quan nhận là ${dau.lop} nhưng sổ ghi loai_phan_loai ${doc.loai_phan_loai}` };
  }

  const ten = ghepTen(dau.dau, chon.moTa, chon.ma, chon.soKhac);
  const cauDau = dau.nguon === 'tieu_de_van_ban' ? 'theo tiêu đề trong toàn văn thông báo' : dau.nguon === 'loai_phan_loai'
    ? 'theo loai_phan_loai của sổ'
    : (dau.nguon === 'trich_yeu_csv'
      ? 'là trích yếu trên Cổng Hải quan (all-1990-2026.csv)'
      : 'theo loại nhận từ trích yếu trên Cổng Hải quan (all-1990-2026.csv)');
  const cauMa = tenGia.cut ? ` Tên cũ chỉ ghi nhóm ${tenGia.nhom}…; mã 8 số lấy theo nguồn tên hàng.` : '';
  const ghiChu = `Tên hàng trong ten do máy ghép và rút gọn từ ${NHAN_NGUON[chon.uv.loai](chon.uv.tep)} (${TEN_TOOL}, #1326), không phải trích yếu nguyên văn; phần đầu ${cauDau}.${cauMa}`;
  return {
    ok: true, ten, ghiChu, ma: chon.ma, moTa: chon.moTa, soKhac: chon.soKhac,
    nguon: chon.uv.loai, tep: chon.uv.tep, nguonDau: dau.nguon, maCut: tenGia.cut,
    lechLop: dau.lechLop ? `${doc.loai_phan_loai} ≠ tiêu đề văn bản (${dau.lop})` : null,
  };
}

// ───────────────────────────── chạy trên cả sổ ─────────────────────────────
/**
 * @param {{ root?: string, ghi?: boolean }} [opts]
 */
export function dienTenHangTb(opts = {}) {
  const root = opts.root ? resolve(opts.root) : ROOT;
  const ghi = Boolean(opts.ghi);
  const cm = { root, lo: xayChiMucLo(root), chiTiet: xayChiMucChiTiet(root), trichYeu: xayChiMucTrichYeu(root) };
  const dir = join(root, 'registry', 'van-ban');
  const daDien = [];
  const conLai = [];
  let tenGia = 0;
  for (const f of lietKe(dir, /\.yaml$/)) {
    const abs = join(dir, f);
    const raw = readFileSync(abs, 'utf8');
    if (!raw.includes('theo tracuuhs.com (')) continue;
    const doc = yaml.load(raw, { schema: yaml.CORE_SCHEMA });
    if (!doc || typeof doc !== 'object' || doc.loai !== 'THONG_BAO' || !tachTenGia(doc.ten)) continue;
    tenGia += 1;
    const slug = f.replace(/\.yaml$/, '');
    const file = `registry/van-ban/${f}`;
    let kq = chonTen({ slug, doc }, cm);
    let moi = null;
    if (kq.ok) {
      try { moi = suaYaml(raw, { ten: kq.ten, ghiChu: kq.ghiChu }); } catch (e) { kq = { ok: false, lyDo: 'loi_sua_yaml', chiTiet: e.message }; }
    }
    if (!kq.ok) { conLai.push({ file, so_hieu: doc.so_hieu, ten_cu: doc.ten, ly_do: kq.lyDo, chi_tiet: kq.chiTiet || null }); continue; }
    if (ghi) writeFileSync(abs, moi, 'utf8');
    daDien.push({
      file, so_hieu: doc.so_hieu, ten_cu: doc.ten, ten_moi: kq.ten, ma: kq.ma, nguon: kq.nguon, tep_nguon: kq.tep,
      nguon_phan_dau: kq.nguonDau, ma_cut: kq.maCut, so_mat_hang_khac: kq.soKhac, do_dai_mo_ta: kq.moTa.length,
      phan_dau_lech_loai_phan_loai: kq.lechLop,
    });
  }
  const dem = (ds, khoa) => ds.reduce((a, x) => { a[x[khoa]] = (a[x[khoa]] || 0) + 1; return a; }, {});
  return {
    che_do: ghi ? 'ghi' : 'kiem',
    ten_gia_dau_vao: tenGia,
    da_dien: daDien.length,
    con_lai: conLai.length,
    da_dien_theo_nguon: dem(daDien, 'nguon'),
    da_dien_theo_nguon_phan_dau: dem(daDien, 'nguon_phan_dau'),
    da_dien_ma_cut_4_so: daDien.filter((x) => x.ma_cut).length,
    da_dien_co_mat_hang_khac: daDien.filter((x) => x.so_mat_hang_khac > 0).length,
    da_dien_bi_rut_gon: daDien.filter((x) => x.ten_moi.includes('…')).length,
    da_dien_phan_dau_lech_loai_phan_loai: daDien.filter((x) => x.phan_dau_lech_loai_phan_loai).length,
    con_lai_theo_ly_do: dem(conLai, 'ly_do'),
    chi_tiet_da_dien: daDien,
    chi_tiet_con_lai: conLai,
  };
}

/** Lấy mẫu ngẫu nhiên có seed cố định (mulberry32 + Fisher–Yates) — cùng seed cùng mẫu. */
export function layMau(ds, n, seed) {
  let a = (Number(seed) >>> 0) || 1;
  const rnd = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const x = [...ds];
  for (let i = x.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x.slice(0, n);
}

const oBang = (s) => String(s ?? '').replace(/\|/g, '\\|');

function main() {
  const args = process.argv.slice(2);
  const opt = (k, def) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const ghi = args.includes('--ghi');
  if (ghi && args.includes('--kiem')) { console.error('Chọn một: --kiem (không ghi) hoặc --ghi.'); process.exit(2); }
  const kq = dienTenHangTb({ root: opt('root', ROOT), ghi });

  if (args.includes('--json')) { console.log(JSON.stringify(kq, null, 2)); return; }
  if (args.includes('--mau')) {
    const mau = layMau(kq.chi_tiet_da_dien, Number(opt('mau', '30')) || 30, Number(opt('seed', '1326')));
    console.log('| # | Số hiệu | Tên mới | Mã | Nguồn |');
    console.log('|---|---|---|---|---|');
    mau.forEach((x, i) => console.log(`| ${i + 1} | ${x.so_hieu} | ${oBang(x.ten_moi)} | ${x.ma} | ${oBang(x.tep_nguon)} |`));
    return;
  }
  if (args.includes('--con-lai')) {
    console.log('| Số hiệu | Tên giả | Lý do | Chi tiết |');
    console.log('|---|---|---|---|');
    for (const x of kq.chi_tiet_con_lai) console.log(`| ${x.so_hieu} | ${oBang(x.ten_cu.replace('Phân loại mã HS theo tracuuhs.com ', ''))} | ${x.ly_do} | ${oBang(x.chi_tiet || '')} |`);
    return;
  }
  const dong = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
  console.log(`Điền tên hàng thông báo (${kq.che_do === 'ghi' ? 'ĐÃ GHI' : 'chỉ kiểm, không ghi'}): ${kq.ten_gia_dau_vao} tên giả đầu vào`);
  console.log(`  ${ghi ? 'Đã điền' : 'Sẽ điền'}: ${kq.da_dien}  (theo nguồn: ${dong(kq.da_dien_theo_nguon)})`);
  console.log(`    phần đầu: ${dong(kq.da_dien_theo_nguon_phan_dau)}`);
  console.log(`    tên giả chỉ ghi nhóm 4 số, lấy mã 8 số theo nguồn: ${kq.da_dien_ma_cut_4_so} · có "và N mặt hàng khác": ${kq.da_dien_co_mat_hang_khac} · bị rút gọn (…): ${kq.da_dien_bi_rut_gon}`);
  console.log(`    tiêu đề trong toàn văn khác loại với loai_phan_loai của sổ (vẫn điền theo tiêu đề, KHÔNG đổi loai_phan_loai): ${kq.da_dien_phan_dau_lech_loai_phan_loai}`);
  console.log(`  Còn lại: ${kq.con_lai}  (theo lý do: ${dong(kq.con_lai_theo_ly_do)})`);
  if (!ghi && kq.da_dien) console.log('  Chạy lại với --ghi để ghi vào registry/van-ban/.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

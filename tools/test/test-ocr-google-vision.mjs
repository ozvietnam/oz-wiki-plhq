// Test đọc TB-TCHQ bằng Google Vision (tools/lib/ocr-google-vision.mjs, tools/tb-ocr-google.mjs).
// Chạy offline: fetch giả, không gọi Google, không cần khoá thật.
//
//   node tools/test/test-ocr-google-vision.mjs
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docKhoaVision, ocrPdfGoogle } from '../lib/ocr-google-vision.mjs';
import { chay, chonTB, quyetApDung, xepLoai } from '../tb-ocr-google.mjs';

let pass = 0;
let fail = 0;
function t(ten, dk) {
  if (dk) { pass += 1; console.log(`  ✓ ${ten}`); } else { fail += 1; console.log(`  ✗ ${ten}`); }
}

const KHOA_GIA = 'khoa-thu-khong-phai-that';
const tam = mkdtempSync(join(tmpdir(), 'ocr-gg-'));
const tepPdf = join(tam, 'a.pdf');
writeFileSync(tepPdf, '%PDF-1.4 gia');

/** fetch giả: PDF có `tong` trang; trang p trả chữ "T<p>". */
function fetchGia(tong, { loiLan = [] } = {}) {
  const goi = [];
  const f = async (url, opt) => {
    const than = JSON.parse(opt.body);
    goi.push({ url, khoa: opt.headers['x-goog-api-key'], trang: than.requests[0].pages });
    const ma = loiLan[goi.length - 1];
    if (ma) return { ok: false, status: ma, json: async () => ({ error: { code: ma, status: 'X', message: 'loi gia' } }) };
    const responses = than.requests[0].pages.filter((p) => p <= tong).map((p) => ({ fullTextAnnotation: { text: `T${p}` } }));
    return { ok: true, status: 200, json: async () => ({ responses: [{ totalPages: tong, responses }] }) };
  };
  return { f, goi };
}

// ---------------------------------------------------------------- thư viện
{
  const { f, goi } = fetchGia(7);
  const r = await ocrPdfGoogle(tepPdf, { apiKey: KHOA_GIA, fetchImpl: f });
  t('chia lượt 5 trang: 7 trang → 2 lượt [1..5] và [6,7]',
    goi.length === 2 && goi[0].trang.join() === '1,2,3,4,5' && goi[1].trang.join() === '6,7');
  t('khoá đi bằng header x-goog-api-key, không nằm trong URL',
    goi.every((g) => g.khoa === KHOA_GIA && !g.url.includes(KHOA_GIA)));
  t('ghép chữ đủ 7 trang theo thứ tự', r.chu === 'T1\nT2\nT3\nT4\nT5\nT6\nT7' && r.trang === 7 && r.loi === null);
  t('đánh dấu cách lấy chữ google_vision + canh_bao_ocr', r.cach === 'google_vision' && r.canh_bao_ocr === true);
}
{
  const { f, goi } = fetchGia(2);
  const r = await ocrPdfGoogle(tepPdf, { apiKey: KHOA_GIA, fetchImpl: f });
  t('PDF 2 trang → 1 lượt', goi.length === 1 && r.chu === 'T1\nT2');
}
{
  const { f, goi } = fetchGia(2, { loiLan: [403] });
  const r = await ocrPdfGoogle(tepPdf, { apiKey: KHOA_GIA, fetchImpl: f, choThuLaiMs: 1 });
  t('lỗi 403 (khoá/quyền) → báo lỗi, KHÔNG thử lại', goi.length === 1 && /403/.test(r.loi || '') && r.chu === '');
}
{
  const { f, goi } = fetchGia(2, { loiLan: [429] });
  const r = await ocrPdfGoogle(tepPdf, { apiKey: KHOA_GIA, fetchImpl: f, choThuLaiMs: 1 });
  t('lỗi 429 → thử lại rồi thành công', goi.length === 2 && r.loi === null && r.chu === 'T1\nT2');
}
{
  const r = await ocrPdfGoogle(tepPdf, { apiKey: null, fetchImpl: async () => { throw new Error('không được gọi'); } });
  t('không có khoá → báo lỗi rõ, không gọi mạng', /chưa cấu hình khoá/.test(r.loi || ''));
}
{
  const tepKhoa = join(tam, 'khoa');
  writeFileSync(tepKhoa, `${KHOA_GIA}\n`);
  t('đọc khoá từ GOOGLE_VISION_API_KEY_FILE (bỏ xuống dòng)', docKhoaVision({ GOOGLE_VISION_API_KEY_FILE: tepKhoa }) === KHOA_GIA);
  t('không có biến nào → null', docKhoaVision({}) === null);
}

// ---------------------------------------------------------------- xếp loại
t('xepLoai: cùng mã → giong', xepLoai({ trang_thai: 'ok', ma_ket_luan_8_so: '39269099' }, { trang_thai: 'ok', ma_ket_luan_8_so: '39269099' }) === 'giong');
t('xepLoai: khác mã → doi_ma', xepLoai({ trang_thai: 'ok', ma_ket_luan_8_so: '39269099' }, { trang_thai: 'ok', ma_ket_luan_8_so: '39269090' }) === 'doi_ma');
t('xepLoai: cũ lỗi, mới ok → moi_trich_duoc', xepLoai({ trang_thai: 'khong_trich_duoc' }, { trang_thai: 'ok', ma_ket_luan_8_so: '1' }) === 'moi_trich_duoc');
t('xepLoai: cũ ok, mới lỗi → mat', xepLoai({ trang_thai: 'ok', ma_ket_luan_8_so: '1' }, { trang_thai: 'khong_trich_duoc' }) === 'mat');

// ---------------------------------------------------------------- quyết định chép vào kho
const moiGia = (soHieu, khop, nam) => ({ so_hieu: soHieu, nguon: { so_hieu_khop: khop, nam_trong_pdf: nam } });
t('quyetApDung: giong → chép', quyetApDung('giong', moiGia('1/TB-TCHQ/2020', null, null)).ap_dung === true);
t('quyetApDung: moi_trich_duoc chưa đọc được số hiệu → KHÔNG chép',
  quyetApDung('moi_trich_duoc', moiGia('638/TB-TCHQ/2025', null, null)).ap_dung === false);
t('quyetApDung: moi_trich_duoc số hiệu khớp, PDF riêng → chép',
  quyetApDung('moi_trich_duoc', moiGia('4216/TB-TCHQ/2019', true, 2019)).ap_dung === true);
t('quyetApDung: PDF dùng chung (cùng số, khác năm), năm PDF ≠ năm yêu cầu → KHÔNG chép',
  quyetApDung('moi_trich_duoc', moiGia('1804/TB-TCHQ/2018', true, 2023), 1).ap_dung === false);
t('quyetApDung: PDF dùng chung, năm PDF = năm yêu cầu → chép',
  quyetApDung('moi_trich_duoc', moiGia('1804/TB-TCHQ/2023', true, 2023), 1).ap_dung === true);
t('quyetApDung: mat vì PDF là văn bản khác → chép bản "không trích được"',
  quyetApDung('mat', moiGia('1133/TB-TCHQ/2022', false, 2020)).ap_dung === true);
t('quyetApDung: mat không rõ lý do → giữ bản cũ', quyetApDung('mat', moiGia('1/TB-TCHQ/2020', null, null)).ap_dung === false);
t('quyetApDung: doi_ma → giữ bản cũ, cần soát', quyetApDung('doi_ma', moiGia('1/TB-TCHQ/2020', true, 2020)).ap_dung === false);

// ---------------------------------------------------------------- chạy lô (offline)
const VAN_BAN = (so, ma) => `BỘ TÀI CHÍNH TỔNG CỤC HẢI QUAN
Số: ${so}/TB-TCHQ
Hà Nội, ngày 2 tháng 6 năm 2019
THÔNG BÁO Về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu
1. Tên hàng theo khai báo: Chốt cài nhựa dùng để lắp ráp cốp xe máy điện.
4. Tóm tắt mô tả và đặc tính hàng hóa: Chốt cài bằng plastic POM.
5. Kết quả phân loại: Tên thương mại: Chốt cài nhựa
thuộc nhóm 39.26 “Các sản phẩm khác bằng plastic”, phân nhóm 3926.90 “- Loại khác”, mã số ${ma} “- - - Loại khác” tại Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam./.
Nơi nhận: Cục trưởng Cục Thuế xuất nhập khẩu`;

{
  const vao = join(tam, 'vao');
  const ra = join(tam, 'ra');
  const pdf = join(tam, 'pdf');
  mkdirSync(vao, { recursive: true });
  mkdirSync(pdf, { recursive: true });
  const cuJson = (so, trang_thai, ma, cach) => ({
    so_hieu: `${so}/TB-TCHQ/2019`, nhom_hs: '3926', trang_thai, ma_ket_luan_8_so: ma, nguon: { cach_lay_chu: cach },
  });
  // A: cũ ok cùng mã; B: cũ lỗi; C: cũ ok khác mã; D: lấy bằng pdftotext → không chọn
  writeFileSync(join(vao, '111-tb-tchq-2019.json'), JSON.stringify(cuJson(111, 'ok', '39269099', 'ocr')));
  writeFileSync(join(vao, '222-tb-tchq-2019.json'), JSON.stringify(cuJson(222, 'khong_trich_duoc', null, 'ocr')));
  writeFileSync(join(vao, '333-tb-tchq-2019.json'), JSON.stringify(cuJson(333, 'ok', '39269090', 'ocr')));
  writeFileSync(join(vao, '444-tb-tchq-2019.json'), JSON.stringify(cuJson(444, 'ok', '39269099', 'pdftotext')));
  for (const s of ['111', '222', '333', '444']) writeFileSync(join(pdf, `${s}-tb-tchq-2019.pdf`), `%PDF-1.4 gia ${s}`);

  t('chonTB --chon=ocr bỏ TB lấy bằng pdftotext', chonTB(vao, { chon: 'ocr' }).length === 3);
  t('chonTB --chon=loi chỉ lấy TB lỗi', chonTB(vao, { chon: 'loi' }).map((x) => x.slug).join() === '222-tb-tchq-2019');

  let soLanOcr = 0;
  const ocrGia = async (tep) => {
    soLanOcr += 1;
    const so = tep.match(/(\d+)-tb-tchq/)[1];
    return { chu: VAN_BAN(so, '3926.90.99'), cach: 'google_vision', trang: 2, canh_bao_ocr: true, loi: null };
  };
  const kq = await chay({ vaoDir: vao, outDir: ra, pdfDir: pdf, csv: join(tam, 'khong-co.csv'), ocr: ocrGia, apDung: true, inTienTrinh: false });
  t('chạy lô: 1 giong · 1 moi_trich_duoc · 1 doi_ma', kq.giong === 1 && kq.moi_trich_duoc === 1 && kq.doi_ma === 1 && kq.tong === 3);
  t('đếm trang Vision', kq.trang_vision === 6);
  const kho = (s) => JSON.parse(readFileSync(join(vao, `${s}-tb-tchq-2019.json`), 'utf8'));
  t('--ap-dung chép bản mới cho giong + moi_trich_duoc',
    kho(111).nguon.cach_lay_chu === 'google_vision' && kho(222).trang_thai === 'ok' && kq.da_ap_dung === 2);
  t('--ap-dung KHÔNG chép bản doi_ma (để soát theo luật)', kho(333).ma_ket_luan_8_so === '39269090' && kho(333).nguon.cach_lay_chu === 'ocr');
  t('ghi so-sanh.jsonl đủ 3 dòng', readFileSync(join(ra, 'so-sanh.jsonl'), 'utf8').trim().split('\n').length === 3);
  t('cất chữ Vision cạnh PDF', existsSync(join(pdf, '111-tb-tchq-2019.vision.txt')));
  t('ghi ap-dung.jsonl: 3 quyết định, 2 chép', (() => {
    const ds = readFileSync(join(ra, 'ap-dung.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    return ds.length === 3 && ds.filter((d) => d.da_chep).length === 2;
  })());

  // Chạy lại: dùng chữ đã cất, không gọi Vision lần nữa
  const truoc = soLanOcr;
  const kq2 = await chay({ vaoDir: vao, outDir: join(tam, 'ra2'), pdfDir: pdf, csv: join(tam, 'khong-co.csv'), ocr: ocrGia, inTienTrinh: false, soHieu: ['333/TB-TCHQ/2019'] });
  t('chạy lại dùng chữ đã cất → 0 lượt Vision, 0 trang', soLanOcr === truoc && kq2.trang_vision === 0 && kq2.doi_ma === 1);
}

rmSync(tam, { recursive: true, force: true });
console.log(`\n${pass} đạt · ${fail} hỏng`);
process.exit(fail ? 1 : 0);

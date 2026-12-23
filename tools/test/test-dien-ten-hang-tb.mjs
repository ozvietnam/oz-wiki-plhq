// Unit & E2E tests cho công cụ điền tên hàng vào thông báo mang tên giả (tools/dien-ten-hang-tb.mjs, #1326).
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT } from '../lib/registry.mjs';
import {
  DAU_CHUAN,
  DO_DAI_MO_TA,
  catGon,
  chamMa,
  chonPhanDau,
  chonTheoMa,
  dienTenHangTb,
  ghepTen,
  lamSachMoTa,
  layMau,
  lopTuTrichYeu,
  namKyTuToanVan,
  suaYaml,
  tachTenGia,
  tieuDeTuToanVan,
  viPhamRiengTu,
} from '../dien-ten-hang-tb.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name} ${extra}`);
  }
};

const tmpDirs = [];
const makeTmp = (prefix) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tmpDirs.push(d);
  return d;
};

try {
  // ── 1. Nhận tên giả ──
  const g1 = tachTenGia('Phân loại mã HS theo tracuuhs.com (3504.00.00)');
  t('tachTenGia: mã đủ 8 số', g1 && g1.ma === '3504.00.00' && g1.ma8 === '35040000' && g1.cut === false, JSON.stringify(g1));
  const g2 = tachTenGia('Phân loại mã HS theo tracuuhs.com (2920...)');
  t('tachTenGia: tên giả chỉ ghi nhóm 4 số', g2 && g2.ma === null && g2.nhom === '2920' && g2.cut === true, JSON.stringify(g2));
  t('tachTenGia: tên thật không bị coi là tên giả',
    tachTenGia('Thông báo về kết quả xác định trước mã số (Hạt nhựa PET, mã số 3907.69.10)') === null
    && tachTenGia('Phân loại mã HS theo tracuuhs.com (3504.00.00) và thêm chữ') === null
    && tachTenGia(undefined) === null);
  t('chamMa: 8 chữ số → NNNN.NN.NN', chamMa('39076910') === '3907.69.10' && chamMa('3907') === null);

  // ── 2. Làm sạch tên hàng ──
  const s1 = lamSachMoTa('Chế phẩm bôi trơn, dạng lỏng, hàng mới 100% - Chế phẩm tách khuôn dạng lỏng.');
  t('lamSachMoTa: bỏ «hàng mới 100%», giữ hai đoạn tên hàng',
    s1.moTa === 'Chế phẩm bôi trơn, dạng lỏng - Chế phẩm tách khuôn dạng lỏng', JSON.stringify(s1));

  const s2 = lamSachMoTa('Phụ gia thực phẩm E471 của Công ty TNHH Hóa Chất ABC Việt Nam - Chế phẩm nhũ hóa, dạng bột');
  t('lamSachMoTa: đoạn có tên doanh nghiệp bị bỏ cả đoạn, giữ đoạn mô tả của cơ quan hải quan',
    s2.moTa === 'Chế phẩm nhũ hóa, dạng bột', JSON.stringify(s2));

  const s3 = lamSachMoTa('Keo dán gỗ, 20kg/thùng. Nhà sản xuất: Guangdong Glue Factory, số lô 2209A - Keo dán đi từ polyme vinyl');
  t('lamSachMoTa: cắt đuôi nhà sản xuất + số lô',
    s3.moTa === 'Keo dán gỗ, 20kg/thùng - Keo dán đi từ polyme vinyl', JSON.stringify(s3));

  const s4 = lamSachMoTa('Thép tấm theo tờ khai 101459475131/E31 ngày 15/06/2017');
  t('lamSachMoTa: cắt số tờ khai, không để lọt dãy 10+ chữ số',
    s4.moTa === 'Thép tấm' && !/\d{9}/.test(s4.moTa), JSON.stringify(s4));

  const s5 = lamSachMoTa('Công ty CP Thép XYZ, MST 0101234567, trị giá 12.000 USD');
  t('lamSachMoTa: chỉ còn tên doanh nghiệp / MST / trị giá → không điền',
    s5.moTa === null && /^con_thong_tin_rieng:/.test(s5.lyDo), JSON.stringify(s5));

  const s6 = lamSachMoTa('(Theo Phụ lục đính kèm)');
  t('lamSachMoTa: «theo phụ lục đính kèm» không phải tên hàng', s6.moTa === null && s6.lyDo === 'ten_hang_theo_phu_luc_dinh_kem', JSON.stringify(s6));

  const s7 = lamSachMoTa('PG003Phụ gia sản xuất sơn - Chế phẩm phá bọt dạng lỏng');
  t('lamSachMoTa: bỏ mã vật tư nội bộ dính liền đầu tên', s7.moTa === 'Phụ gia sản xuất sơn - Chế phẩm phá bọt dạng lỏng', JSON.stringify(s7));
  const s7b = lamSachMoTa('SOAP xà phòng thơm dạng bánh');
  t('lamSachMoTa: không cắt nhầm tên hàng viết hoa không có số', s7b.moTa === 'SOAP xà phòng thơm dạng bánh', JSON.stringify(s7b));

  const s8 = lamSachMoTa('Đính chính Thông báo 1234/TB-TCHQ: mã số 3824.99.99 thay bằng 3208.20.90');
  t('lamSachMoTa: trích dẫn đính chính không phải tên hàng', s8.moTa === null && s8.lyDo === 'mo_ta_la_trich_dan_dinh_chinh', JSON.stringify(s8));

  const s9 = lamSachMoTa('Hạt nhựa PET tái sinh.; Hạt nhựa PET tái sinh');
  t('lamSachMoTa: tên lặp hai lần chỉ giữ một', s9.moTa === 'Hạt nhựa PET tái sinh', JSON.stringify(s9));

  const s10 = lamSachMoTa('Vitamin B12 bổ sung thức ăn chăn nuôi. Số HĐ: FSO180128N002 ngày 22/01/2018 - Chế phẩm chứa vitamin B12');
  t('lamSachMoTa: cắt số hợp đồng và ngày chứng từ',
    s10.moTa === 'Vitamin B12 bổ sung thức ăn chăn nuôi - Chế phẩm chứa vitamin B12', JSON.stringify(s10));

  const s11 = lamSachMoTa('Bột màu ¬§ đỏ', { ocr: true });
  t('lamSachMoTa: chữ OCR dính ký tự rác → không điền', s11.moTa === null && s11.lyDo === 'rac_ocr', JSON.stringify(s11));

  const s13 = lamSachMoTa('Thực phẩm bổ sung - vanilla shake ) 237 ml x 24 chai/thùng');
  t('lamSachMoTa: bỏ ngoặc đóng thừa không để lại hai dấu cách', s13.moTa === 'Thực phẩm bổ sung - vanilla shake 237 ml x 24 chai/thùng', JSON.stringify(s13));
  t('lamSachMoTa: rỗng / null → không điền', lamSachMoTa('').moTa === null && lamSachMoTa(null).moTa === null);

  const dai = `Chế phẩm hóa học ${'có thành phần gồm canxi cacbonat và phụ gia, '.repeat(20)}dạng bột`;
  const s12 = lamSachMoTa(dai);
  const than = s12.moTa.slice(0, -1);
  t(`lamSachMoTa: rút gọn ≤ ${DO_DAI_MO_TA} ký tự + «…», cắt ở ranh giới từ`,
    than.length <= DO_DAI_MO_TA && s12.moTa.endsWith('…') && !/[\s,;]$/.test(than)
    && dai.startsWith(than) && /[\s,]/.test(dai[than.length]),
    JSON.stringify(s12));
  t('catGon: chuỗi ngắn giữ nguyên, chuỗi dài không để ngoặc mở dở',
    catGon('Thép tấm') === 'Thép tấm'
    && !/\([^)]*…$/.test(catGon(`${'a'.repeat(120)} (${'b '.repeat(200)})`, 240)));

  // ReDoS: 40.000 từ lặp phải xong < 2 giây (mọi regex chạy trên chuỗi đã chặn trần)
  const bom = [
    'công ty '.repeat(40000),
    `${'a - '.repeat(40000)}b`,
    `${'((('.repeat(40000)}x`,
    `Theo hồ sơ ${'như '.repeat(40000)}sau:`,
    `${'tờ khai '.repeat(40000)}123456789`,
    `${'A1'.repeat(40000)}Phụ gia`,
  ];
  const t0 = Date.now();
  for (const b of bom) { lamSachMoTa(b); viPhamRiengTu(b); lopTuTrichYeu(b); namKyTuToanVan(b); chonPhanDau({ loaiPhanLoai: 'XAC_DINH_TRUOC', tomTatCsv: b }); }
  const ms = Date.now() - t0;
  t('ReDoS: 6 chuỗi 40.000 từ lặp xử lý xong < 2 giây', ms < 2000, `${ms} ms`);

  // ── 3. Phần đầu của ten ──
  const d1 = chonPhanDau({ loaiPhanLoai: 'XAC_DINH_TRUOC', tomTatCsv: null });
  t('chonPhanDau: không có trích yếu → theo loai_phan_loai', d1.dau === DAU_CHUAN.XAC_DINH_TRUOC && d1.nguon === 'loai_phan_loai');
  const d2 = chonPhanDau({ loaiPhanLoai: 'KIEM_TRA_XAC_DINH_LAI', tomTatCsv: null });
  t('chonPhanDau: KIEM_TRA_XAC_DINH_LAI → «kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu»',
    d2.dau === 'Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu');
  const d3 = chonPhanDau({ loaiPhanLoai: 'XAC_DINH_TRUOC', tomTatCsv: 'Kết quả xác định trước mã số' });
  t('chonPhanDau: trích yếu chung trên Cổng → giữ nguyên văn', d3.dau === 'Kết quả xác định trước mã số' && d3.nguon === 'trich_yeu_csv');
  const d4 = chonPhanDau({ loaiPhanLoai: 'XAC_DINH_TRUOC', tomTatCsv: 'Kết quả xác định trước mã số của Công ty TNHH URC Việt Nam' });
  t('chonPhanDau: trích yếu kèm tên doanh nghiệp → KHÔNG chép, viết theo mẫu chuẩn',
    d4.dau === DAU_CHUAN.XAC_DINH_TRUOC && d4.nguon === 'trich_yeu_csv_chuan_hoa' && !/URC|Công ty/.test(d4.dau), JSON.stringify(d4));
  const d5 = chonPhanDau({ loaiPhanLoai: 'DINH_CHINH', tomTatCsv: 'Kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu' });
  t('chonPhanDau: trích yếu trái loai_phan_loai của sổ → báo lệch loại', d5.lechLop === true, JSON.stringify(d5));
  t('chonPhanDau: không rõ loại và không có trích yếu → null',
    chonPhanDau({ loaiPhanLoai: 'CHUA_XAC_DINH', tomTatCsv: null }) === null
    && chonPhanDau({ loaiPhanLoai: undefined, tomTatCsv: 'Công khai thông tin nợ thuế' }) === null);
  t('chonPhanDau: sổ chưa có loại, trích yếu nhận được loại → dùng loại của trích yếu',
    chonPhanDau({ loaiPhanLoai: undefined, tomTatCsv: 'Về kết quả xác định trước mã số' })?.dau === 'Về kết quả xác định trước mã số');
  const d6 = chonPhanDau({ loaiPhanLoai: 'DINH_CHINH', tomTatCsv: 'Kết quả xác định trước mã số', tieuDe: 'Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu' });
  t('chonPhanDau: tiêu đề trong toàn văn đứng trên trích yếu Cổng và loai_phan_loai; lệch loại được đánh dấu',
    d6.dau === 'Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu' && d6.nguon === 'tieu_de_van_ban' && d6.lechLop === true, JSON.stringify(d6));
  const vanBan = (td) => `BỘ TÀI CHÍNH TỔNG CỤC HẢI QUAN\n-------\nSố: 08/TB-TCHQ\n\nHà Nội, ngày 02 tháng 01 năm 2020\n\n${td}\n\nCăn cứ Luật Hải quan số 54/2014/QH13 ngày 23 tháng 6 năm 2014;`;
  t('tieuDeTuToanVan: đọc tiêu đề in hoa dưới dòng ngày ký',
    tieuDeTuToanVan(vanBan('VỀ KẾT QUẢ PHÂN LOẠI ĐỐI VỚI\nHÀNG HÓA XUẤT KHẨU, NHẬP KHẨU')) === 'Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu'
    && tieuDeTuToanVan('Hà Nội, ngày 12 tháng 7 năm 2024 VỀ SỬA ĐỔI, THAY THẾ THÔNG BÁO KẾT QUẢ XÁC ĐỊNH TRƯỚC MÃ SỐ TỔNG CỤC TRƯỞNG TỔNG CỤC HẢI QUAN Căn cứ') === 'Thông báo về sửa đổi, thay thế Thông báo kết quả xác định trước mã số');
  t('tieuDeTuToanVan: tiêu đề lỗi chữ / lạ / thiếu → null (không đoán)',
    tieuDeTuToanVan(vanBan('VỀ KẾT QUẢ PHÂN LOẠI ĐỐI VỚI HÓA XUẤT KHẨU, NHẬP KHẨU')) === null
    && tieuDeTuToanVan(vanBan('Về việc công khai nợ thuế của Công ty TNHH Một Hai Ba')) === null
    && tieuDeTuToanVan('không có gì') === null && tieuDeTuToanVan(null) === null);
  t('lopTuTrichYeu: nhận đính chính', lopTuTrichYeu('Đính chính Thông báo kết quả xác định trước mã số') === 'DINH_CHINH_XAC_DINH_TRUOC');
  t('ghepTen: đúng quy ước «<đầu> (<tên hàng>, mã số NNNN.NN.NN)»',
    ghepTen('Kết quả xác định trước mã số', 'Hạt nhựa PET tái sinh', '3907.69.10') === 'Kết quả xác định trước mã số (Hạt nhựa PET tái sinh, mã số 3907.69.10)'
    && ghepTen('X', 'Y', '1234.56.78', 2) === 'X (Y và 2 mặt hàng khác, mã số 1234.56.78)');

  // ── 4. Chọn theo mã ──
  const uv = (ma8, moTa = 'x', tep = 'a.json') => ({ loai: 'lo', tep, ma8, moTa });
  t('chonTheoMa: mã đủ trùng → nhận', chonTheoMa([uv('35040000')], g1).ok === true);
  const c2 = chonTheoMa([uv('72287010')], tachTenGia('Phân loại mã HS theo tracuuhs.com (9811.00.10)'));
  t('chonTheoMa: mã lệch → KHÔNG nhận, lý do lech_ma', c2.ok === false && c2.lyDo === 'lech_ma', JSON.stringify(c2));
  const c3 = chonTheoMa([uv('29209000')], g2);
  t('chonTheoMa: tên giả nhóm 4 số, nguồn có đúng một mã trong nhóm → nhận mã nguồn', c3.ok && c3.ma === '2920.90.00', JSON.stringify(c3));
  const c4 = chonTheoMa([uv('29209000'), uv('29201100')], g2);
  t('chonTheoMa: tên giả nhóm 4 số, nguồn có 2 mã cùng nhóm → không nhận', c4.ok === false && c4.lyDo === 'nhieu_ma_cung_nhom', JSON.stringify(c4));
  const c5 = chonTheoMa([uv('38249099')], g2);
  t('chonTheoMa: tên giả nhóm 4 số, nguồn khác nhóm → lech_ma', c5.ok === false && c5.lyDo === 'lech_ma');
  const c6 = chonTheoMa([uv('35040000', 'cũ', 'a.json'), uv('35040000', 'mới', 'b.json'), uv('21069099', 'khác')], g1);
  t('chonTheoMa: bản đóng gói lại (tệp sau) thay bản trước; đếm mặt hàng khác mã', c6.ok && c6.uv.moTa === 'mới' && c6.soKhac === 1, JSON.stringify(c6));

  // ── 5. Năm ký từ toàn văn ──
  t('namKyTuToanVan: đọc năm dưới dòng Số, kể cả khi tháng bị tách chữ',
    namKyTuToanVan('Số:\n 2840/TB-TCHQ\n Hà\n Nội, ngày 23 tháng 05\n năm 2018\n\nCăn cứ Luật Hải quan ngày 23 tháng 6 năm 2014') === '2018'
    && namKyTuToanVan('Hà Nội, ngày 26 tháng 0 1 năm 2018') === '2018'
    && namKyTuToanVan('không có ngày') === null);

  // ── 6. Sửa YAML theo dòng ──
  const yamlB = [
    '# Sổ đăng ký văn bản — tự động từ tracuuhs.com',
    'so_hieu: 08/TB-TCHQ/2020',
    'loai: THONG_BAO',
    'loai_phan_loai: KIEM_TRA_XAC_DINH_LAI',
    'ten: Phân loại mã HS theo tracuuhs.com (2106.90.99)',
    'co_quan: TCHQ',
    "ngay_ban_hanh: '2020-01-01'",
    "hieu_luc_tu: '2020-01-01'",
    'tinh_trang: CHUA_XAC_MINH',
    'nhanh:',
    '  - phan-loai-hs',
    'xac_minh:',
    '  muc: NGUON_B',
    "  pham_vi: 'HS code lấy từ tracuuhs.com — TB-TCHQ 08/2020'",
    '  hieu_luc_da_doi_chieu: false',
    "  ngay: '2026-10-10'",
    '  boi: hermes-agent@ozvietnam',
    "  ghi_chu: 'Trích từ tracuuhs.com qua Chrome headless crawl — chưa đối chiếu nguồn A'",
    'nguon:',
    '  - url: https://www.tracuuhs.com/tin-tuc/tchq-08-2020',
    "    truy_cap: '2026-02-25'",
    'toan_van: chua_co',
    '',
  ].join('\n');
  const tenMoi = "Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu (Topping kem phủ 'Glassa': loại 5 kg, mã số 2106.90.99)";
  const sua = suaYaml(yamlB, { ten: tenMoi, ghiChu: 'ghi chú thử: có dấu hai chấm' });
  const dongCu = yamlB.split('\n');
  const dongMoi = sua.split('\n');
  const khac = dongMoi.filter((l) => !dongCu.includes(l));
  const docSua = yaml.load(sua, { schema: yaml.CORE_SCHEMA });
  t('suaYaml: chỉ thêm/đổi đúng 2 dòng (ten, ghi_chu), giữ nguyên dấu nháy các dòng khác',
    khac.length === 2 && dongMoi.length === dongCu.length + 1
    && sua.includes("  pham_vi: 'HS code lấy từ tracuuhs.com — TB-TCHQ 08/2020'")
    && sua.startsWith('# Sổ đăng ký văn bản — tự động từ tracuuhs.com\n'),
    JSON.stringify(khac));
  t('suaYaml: đọc lại ra đúng ten / ghi_chu; ghi_chu đứng ngay trước toan_van',
    docSua.ten === tenMoi && docSua.ghi_chu === 'ghi chú thử: có dấu hai chấm'
    && dongMoi.indexOf('toan_van: chua_co') === dongMoi.findIndex((l) => l.startsWith('ghi_chu:')) + 1);
  t('suaYaml: xac_minh, tinh_trang, loai_phan_loai, nguon không đổi',
    JSON.stringify(docSua.xac_minh) === JSON.stringify(yaml.load(yamlB, { schema: yaml.CORE_SCHEMA }).xac_minh)
    && docSua.tinh_trang === 'CHUA_XAC_MINH' && docSua.loai_phan_loai === 'KIEM_TRA_XAC_DINH_LAI'
    && docSua.nguon[0].url === 'https://www.tracuuhs.com/tin-tuc/tchq-08-2020');
  const coGhiChu = yamlB.replace('toan_van: chua_co', 'ghi_chu: Ghi chú cũ\ntoan_van: chua_co');
  t('suaYaml: đã có ghi_chu → nối thêm, không ghi đè',
    yaml.load(suaYaml(coGhiChu, { ten: tenMoi, ghiChu: 'mới' })).ghi_chu === 'Ghi chú cũ · mới');
  let nem = false;
  try { suaYaml(yamlB.replace(/^ten: .*$/m, 'ten: >-\n  Phân loại mã HS theo\n  tracuuhs.com (2106.90.99)'), { ten: tenMoi, ghiChu: 'x' }); } catch { nem = true; }
  t('suaYaml: ten trải nhiều dòng → từ chối sửa (không đoán)', nem);

  // ── 7. E2E trên sổ tạm ──
  const tmp = makeTmp('oz-dien-ten-');
  const dVb = join(tmp, 'registry', 'van-ban');
  const dLo = join(tmp, 'data', 'customs', 'lo');
  const dXl = join(tmp, 'data', 'customs', 'processed');
  const dNd = join(dXl, 'tb-noi-dung');
  for (const d of [dVb, dLo, dNd]) mkdirSync(d, { recursive: true });

  const vb = (so, nam, ma, extra = {}) => {
    const lines = [
      '# Sổ đăng ký văn bản — tự động từ tracuuhs.com',
      `so_hieu: ${so}/TB-TCHQ/${nam}`,
      'loai: THONG_BAO',
      ...(extra.lp === null ? [] : [`loai_phan_loai: ${extra.lp || 'KIEM_TRA_XAC_DINH_LAI'}`]),
      `ten: ${extra.ten || `Phân loại mã HS theo tracuuhs.com (${ma})`}`,
      'co_quan: TCHQ',
      `ngay_ban_hanh: '${extra.ngay || `${nam}-01-01`}'`,
      `hieu_luc_tu: '${extra.ngay || `${nam}-01-01`}'`,
      'tinh_trang: CHUA_XAC_MINH',
      'nhanh:',
      '  - phan-loai-hs',
      'xac_minh:',
      '  muc: NGUON_B',
      `  pham_vi: 'HS code lấy từ tracuuhs.com — TB-TCHQ ${so}/${nam}'`,
      '  hieu_luc_da_doi_chieu: false',
      "  ngay: '2026-10-10'",
      '  boi: hermes-agent@ozvietnam',
      'nguon:',
      `  - url: https://www.tracuuhs.com/tin-tuc/tchq-${so}-${nam}`,
      "    truy_cap: '2026-02-25'",
      'toan_van: chua_co',
      '',
    ];
    writeFileSync(join(dVb, `${so}-tb-tchq-${nam}.yaml`), lines.join('\n'), 'utf8');
  };
  vb(100, 2020, '3403.99.19');                                   // A: khớp lô → điền
  vb(101, 2020, '9811.00.10');                                   // B: lệch mã
  vb(102, 2020, '3824.99.99');                                   // C: lô chỉ có năm khác
  vb(103, 2020, '3824.99.99');                                   // D: mô tả chỉ có tên doanh nghiệp → bị lọc
  vb(104, 2020, '2920...');                                      // E: tên giả nhóm 4 số
  vb(105, 2020, '2106.90.99');                                   // F: không nguồn
  vb(106, 2020, '', { ten: 'Thông báo về kết quả xác định trước mã số (Máy đọc sách, mã số 8471.30.90)' }); // G: tên thật
  vb(107, 2024, '3907.69.10', { lp: 'XAC_DINH_TRUOC', ngay: '2024-07-10' }); // H: chi tiết + trích yếu Cổng
  vb(108, 2019, '3911.90.00');                                   // I: nội dung PDF khớp mã
  vb(109, 2019, '7228.30.10');                                   // K: nội dung PDF lệch mã
  vb(110, 2020, '3824.99.99');                                   // L: tên hàng theo phụ lục
  vb(111, 2020, '2907.23.00', { lp: 'DINH_CHINH' });             // M: tiêu đề trong toàn văn khác loai_phan_loai → vẫn điền theo tiêu đề
  vb(112, 2020, '2907.23.00', { lp: 'DINH_CHINH', ngay: '2020-07-07' }); // N: chỉ có trích yếu Cổng trái loại → không điền

  const lo = (so, ngay, hs, description) => ({ hsCode: hs, description, source: { reference: `${so}/TB-TCHQ`, issuedDate: ngay }, attributes: {} });
  writeFileSync(join(dLo, 'tracuuhs-2026-10-13-goi-001.json'), JSON.stringify({ records: [
    lo(100, '2020-03-02', '34039919', 'Chế phẩm bôi trơn bản cũ - Chế phẩm tách khuôn'),
    lo(101, '2020-03-02', '72287010', 'Thép hợp kim dạng thanh'),
    lo(102, '2018-05-23', '38249999', 'Chế phẩm hút ẩm dạng hạt'),
    lo(103, '2020-04-01', '38249999', 'Hàng của Công ty TNHH Một Hai Ba'),
    lo(104, '2020-05-05', '29209000', 'Silica sol, hàng mới 100% - Ethyl silicate, dạng lỏng'),
    lo(110, '2020-06-06', '38249999', '(Theo Phụ lục đính kèm)'),
    lo(111, '2020-07-07', '29072300', 'Bisphenol-A, dạng vảy'),
    lo(112, '2020-07-07', '29072300', 'Bisphenol-A, dạng bột'),
  ] }), 'utf8');
  writeFileSync(join(dLo, 'tracuuhs-2026-10-14-goi-001.json'), JSON.stringify({ records: [
    lo(100, '2020-03-02', '34039919', 'Chế phẩm bôi trơn, hãng Mclube Asia, hàng mới 100% (Mục 04) - Chế phẩm tách khuôn có thành phần chính là sáp, dạng lỏng.'),
  ] }), 'utf8');
  writeFileSync(join(dXl, 'tracuuhs-detail-2026-10-10.json'), JSON.stringify({ records: [
    { so_hieu: '107/TB-TCHQ/2024', ma_hs: '39076910', ten_hang: 'Hạt nhựa PET tái sinh.', mo_ta: 'Hạt nhựa PET tái sinh', noi_dung: 'Số: 107/TB-TCHQ\n\nHà Nội, ngày 10 tháng 7 năm 2024\n\nVỀ KẾT QUẢ XÁC ĐỊNH TRƯỚC MÃ SỐ' },
    { so_hieu: '111/TB-TCHQ/2020', ma_hs: '29072300', ten_hang: 'Bisphenol-A', mo_ta: '', noi_dung: 'Số: 111/TB-TCHQ\n Hà Nội, ngày 07 tháng 7 năm 2020\n\nVỀ KẾT QUẢ PHÂN LOẠI ĐỐI VỚI HÀNG HÓA XUẤT KHẨU, NHẬP KHẨU\n\nCăn cứ Luật Hải quan' },
    // tệp ghi năm 2020 nhưng văn bản ký năm 2018 → không được dùng cho 102/TB-TCHQ/2020
    { so_hieu: '102/TB-TCHQ/2020', ma_hs: '38249999', ten_hang: 'Chế phẩm hút ẩm', mo_ta: '', noi_dung: 'Số: 102/TB-TCHQ\n Hà Nội, ngày 23 tháng 05 năm 2018' },
  ] }), 'utf8');
  writeFileSync(join(dXl, 'all-1990-2026.csv'),
    'stt,so_hieu,ngay_ban_hanh,noi_dung_tom_tat,ma_noi_bo,linh_vuc,loai_van_ban,ngay_hieu_luc,pdf_url_primary,url_chi_tiet,nam\n'
    + '1,107/TB-TCHQ,10/07/2024,Kết quả xác định trước mã số,1,313,19,null,,,2024\n'
    + '2,100/TB-TCHQ,02/03/2020,Kết quả phân loại của Công ty TNHH Bí Mật,2,313,19,null,,,2020\n'
    + '3,112/TB-TCHQ,07/07/2020,"Kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu",3,313,19,null,,,2020\n', 'utf8');
  const nd = (slug, obj) => writeFileSync(join(dNd, `${slug}.json`), JSON.stringify(obj), 'utf8');
  nd('108-tb-tchq-2019', { trang_thai: 'ok', canh_bao_ocr: true, ma_ket_luan_8_so: '39119000', ten_hang: 'Chất làm cứng 1000HNX, dạng lỏng', nguon: { cach_lay_chu: 'ocr' } });
  nd('109-tb-tchq-2019', { trang_thai: 'ok', canh_bao_ocr: true, ma_ket_luan_8_so: '39119000', ten_hang: 'Chất làm cứng', nguon: { cach_lay_chu: 'ocr' } });
  nd('105-tb-tchq-2020', { trang_thai: 'khong_trich_duoc', ma_ket_luan_8_so: null, ten_hang: null });

  const chup = () => Object.fromEntries(readdirSync(dVb).sort().map((f) => [f, readFileSync(join(dVb, f), 'utf8')]));
  const truoc = chup();

  const kiem = dienTenHangTb({ root: tmp, ghi: false });
  t('E2E --kiem: không ghi tệp nào', JSON.stringify(chup()) === JSON.stringify(truoc));
  const lyDo = Object.fromEntries(kiem.chi_tiet_con_lai.map((x) => [x.so_hieu, x.ly_do]));
  const dien = Object.fromEntries(kiem.chi_tiet_da_dien.map((x) => [x.so_hieu, x]));
  t('E2E thống kê: 12 tên giả đầu vào (bỏ qua bản đã có tên thật), 5 điền, 7 còn lại',
    kiem.ten_gia_dau_vao === 12 && kiem.da_dien === 5 && kiem.con_lai === 7
    && kiem.da_dien_theo_nguon.lo === 3 && kiem.da_dien_theo_nguon.chi_tiet === 1 && kiem.da_dien_theo_nguon.noi_dung_pdf === 1,
    JSON.stringify({ n: kiem.ten_gia_dau_vao, d: kiem.da_dien, c: kiem.con_lai, ng: kiem.da_dien_theo_nguon, lyDo }));
  t('E2E lý do còn lại: lệch mã / không khớp năm / bị lọc / không nguồn',
    lyDo['101/TB-TCHQ/2020'] === 'lech_ma' && lyDo['102/TB-TCHQ/2020'] === 'khong_khop_nam'
    && lyDo['103/TB-TCHQ/2020'] === 'bi_loc' && lyDo['105/TB-TCHQ/2020'] === 'khong_co_nguon'
    && lyDo['109/TB-TCHQ/2019'] === 'lech_ma' && lyDo['110/TB-TCHQ/2020'] === 'bi_loc'
    && lyDo['112/TB-TCHQ/2020'] === 'lech_loai_thong_bao',
    JSON.stringify(lyDo));
  t('E2E A: lấy bản lô mới nhất, bỏ hãng / «mới 100%» / (Mục 04); trích yếu Cổng kèm tên doanh nghiệp không lọt vào ten',
    dien['100/TB-TCHQ/2020']?.ten_moi === 'Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu (Chế phẩm bôi trơn - Chế phẩm tách khuôn có thành phần chính là sáp, dạng lỏng, mã số 3403.99.19)'
    && dien['100/TB-TCHQ/2020'].tep_nguon === 'data/customs/lo/tracuuhs-2026-10-14-goi-001.json',
    JSON.stringify(dien['100/TB-TCHQ/2020']));
  t('E2E E: tên giả nhóm 4 số → mã 8 số theo lô, có đánh dấu',
    dien['104/TB-TCHQ/2020']?.ma === '2920.90.00' && dien['104/TB-TCHQ/2020'].ma_cut === true
    && dien['104/TB-TCHQ/2020'].ten_moi.endsWith('(Silica sol - Ethyl silicate, dạng lỏng, mã số 2920.90.00)'),
    JSON.stringify(dien['104/TB-TCHQ/2020']));
  t('E2E H: tệp chi tiết + trích yếu Cổng khớp ngày → giữ nguyên văn phần đầu',
    dien['107/TB-TCHQ/2024']?.ten_moi === 'Kết quả xác định trước mã số (Hạt nhựa PET tái sinh, mã số 3907.69.10)'
    && dien['107/TB-TCHQ/2024'].nguon === 'chi_tiet' && dien['107/TB-TCHQ/2024'].nguon_phan_dau === 'trich_yeu_csv',
    JSON.stringify(dien['107/TB-TCHQ/2024']));
  t('E2E M: tiêu đề trong toàn văn khác loai_phan_loai → điền theo tiêu đề, đánh dấu để báo cáo',
    dien['111/TB-TCHQ/2020']?.ten_moi === 'Thông báo về kết quả phân loại đối với hàng hóa xuất khẩu, nhập khẩu (Bisphenol-A, dạng vảy, mã số 2907.23.00)'
    && dien['111/TB-TCHQ/2020'].nguon_phan_dau === 'tieu_de_van_ban' && Boolean(dien['111/TB-TCHQ/2020'].phan_dau_lech_loai_phan_loai)
    && kiem.da_dien_phan_dau_lech_loai_phan_loai === 1,
    JSON.stringify(dien['111/TB-TCHQ/2020']));
  t('E2E I: nội dung trích PDF chỉ nhận khi mã 8 số trùng mã sổ',
    dien['108/TB-TCHQ/2019']?.nguon === 'noi_dung_pdf' && dien['108/TB-TCHQ/2019'].ten_moi.includes('Chất làm cứng 1000HNX, dạng lỏng, mã số 3911.90.00'),
    JSON.stringify(dien['108/TB-TCHQ/2019']));
  t('E2E: không tên nào dính tên doanh nghiệp / MST / số tờ khai / trị giá',
    kiem.chi_tiet_da_dien.every((x) => viPhamRiengTu(x.ten_moi) === null));

  const ghi = dienTenHangTb({ root: tmp, ghi: true });
  const sau = chup();
  const doi = Object.keys(sau).filter((f) => sau[f] !== truoc[f]);
  t('E2E --ghi: chỉ 5 tệp đổi, mỗi tệp đúng 2 dòng khác (ten + ghi_chu)',
    ghi.da_dien === 5 && doi.length === 5
    && doi.every((f) => sau[f].split('\n').filter((l) => !truoc[f].split('\n').includes(l)).length === 2),
    JSON.stringify(doi));
  const a = yaml.load(sau['100-tb-tchq-2020.yaml'], { schema: yaml.CORE_SCHEMA });
  const a0 = yaml.load(truoc['100-tb-tchq-2020.yaml'], { schema: yaml.CORE_SCHEMA });
  t('E2E --ghi: xac_minh / tinh_trang / loai_phan_loai / nguon giữ nguyên; ghi_chu nêu nguồn + không phải trích yếu nguyên văn',
    JSON.stringify(a.xac_minh) === JSON.stringify(a0.xac_minh) && a.tinh_trang === a0.tinh_trang
    && a.loai_phan_loai === a0.loai_phan_loai && JSON.stringify(a.nguon) === JSON.stringify(a0.nguon)
    && a.ghi_chu.includes('data/customs/lo/tracuuhs-2026-10-14-goi-001.json') && a.ghi_chu.includes('không phải trích yếu nguyên văn'),
    JSON.stringify(a));
  const m111 = yaml.load(sau['111-tb-tchq-2020.yaml'], { schema: yaml.CORE_SCHEMA });
  t('E2E --ghi: bản lệch loại vẫn giữ nguyên loai_phan_loai của sổ', m111.loai_phan_loai === 'DINH_CHINH' && m111.ghi_chu.includes('theo tiêu đề trong toàn văn'), JSON.stringify(m111));
  t('E2E --ghi: ghi_chu của bản nhóm 4 số nói rõ mã 8 số lấy theo nguồn',
    yaml.load(sau['104-tb-tchq-2020.yaml']).ghi_chu.includes('Tên cũ chỉ ghi nhóm 2920…'));
  const lan2 = dienTenHangTb({ root: tmp, ghi: true });
  t('E2E luỹ đẳng: chạy lại --ghi không đổi gì thêm',
    lan2.da_dien === 0 && lan2.ten_gia_dau_vao === 7 && JSON.stringify(chup()) === JSON.stringify(sau), JSON.stringify({ d: lan2.da_dien, n: lan2.ten_gia_dau_vao }));

  // CLI
  const out = execFileSync(process.execPath, [join(ROOT, 'tools', 'dien-ten-hang-tb.mjs'), '--kiem', '--root', tmp], { encoding: 'utf8' });
  t('CLI --kiem: in thống kê, không ghi', /7 tên giả đầu vào/.test(out) && /Còn lại: 7/.test(out) && JSON.stringify(chup()) === JSON.stringify(sau), out);
  let maThoat = 0;
  try { execFileSync(process.execPath, [join(ROOT, 'tools', 'dien-ten-hang-tb.mjs'), '--kiem', '--ghi', '--root', tmp], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { maThoat = e.status; }
  t('CLI: --kiem cùng --ghi → từ chối (mã thoát 2)', maThoat === 2);

  // ── 8. Lấy mẫu có seed ──
  const ds = Array.from({ length: 100 }, (_, i) => i);
  t('layMau: cùng seed cùng mẫu, khác seed khác mẫu, không lặp phần tử',
    JSON.stringify(layMau(ds, 30, 1326)) === JSON.stringify(layMau(ds, 30, 1326))
    && JSON.stringify(layMau(ds, 30, 1326)) !== JSON.stringify(layMau(ds, 30, 7))
    && new Set(layMau(ds, 30, 1326)).size === 30);
} finally {
  for (const d of tmpDirs) {
    rmSync(d, { recursive: true, force: true });
  }
}

console.log(`\nKết quả: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);

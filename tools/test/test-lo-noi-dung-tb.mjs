// Test đường thứ hai của luồng 11: đóng gói lô TB-TCHQ / TB-CHQ từ tb-noi-dung (PDF gốc customs.gov.vn)
//   tools/lib/lo-noi-dung-tb.mjs · tools/doi-chieu-so-voi-kho-tien-le.mjs ·
//   tools/trich-noi-dung-tb.mjs (doi_chieu_so, bộ đệm chữ OCR) · tools/dong-goi-lo-tb-tchq.mjs --vao-noi-dung
// Chạy offline, dữ liệu dựng tay (tên hàng/đơn vị bịa; chữ Danh mục là văn bản công khai).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import yaml from 'js-yaml';
import { coDauHieuCaNhan, mocThuocNhomChiuNhieu, trichLyDo } from '../lib/tb-tchq.mjs';
import {
  LY_DO_GIU, bieuThueTheoNgay, cacMa8SoSauChuMaSo, chuoiChaTrongDanhMuc, doiChieuChuoiVoiDanhMuc, dongGoiTuNoiDung,
  dungDanhMuc, khoaThongBao, khoaTrongKhoTienLe, laThongBaoPhanLoai, loaiThongBao, maTrongSo, moTaTuSo, napDanhMuc,
  ngayKySo, sha256TrongSo, soHieuThayTrongDau, soKhopCoNhan, thuMucBieuThueMoiNhat, tyLeTuCoTrongVanBan,
  urlPdfTrongSo, xetMotThongBao,
} from '../lib/lo-noi-dung-tb.mjs';
import { danhSachThieu } from '../doi-chieu-so-voi-kho-tien-le.mjs';
import { doiChieuVoiSo, layChuTrongPDF } from '../trich-noi-dung-tb.mjs';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};
const tmpDirs = [];
const makeTmp = (p) => { const d = mkdtempSync(join(tmpdir(), p)); tmpDirs.push(d); return d; };

// ------------------------------------------------------------------ fixture: một mẩu Danh mục
const NHOM_8536 = 'Thiết bị điện để đóng ngắt mạch hoặc bảo vệ mạch điện, hoặc dùng để đấu nối hoặc lắp trong mạch điện (ví dụ, cầu dao, rơ le, công tắc, phích cắm, ổ cắm, đui đèn và các đầu nối khác, hộp đấu nối), dùng cho điện áp không quá 1.000V';
const DONG_CO_MA = [
  { r: 10, ma: '8536', gach: 0, chu: NHOM_8536 },
  { r: 12, ma: '853669', gach: 2, chu: 'Loại khác:' },
  { r: 14, ma: '85366932', gach: 4, chu: 'Dòng điện dưới 16 A' },
  { r: 16, ma: '85366992', gach: 4, chu: 'Dòng điện dưới 16 A' },
  { r: 17, ma: '85366999', gach: 4, chu: 'Loại khác' },
  { r: 20, ma: '7601', gach: 0, chu: 'Nhôm chưa gia công' },
  { r: 21, ma: '76011000', gach: 1, chu: 'Nhôm, không hợp kim' },
  { r: 22, ma: '76012000', gach: 1, chu: 'Hợp kim nhôm' },
  { r: 30, ma: '2710', gach: 0, chu: 'Dầu có nguồn gốc từ dầu mỏ và các loại dầu thu được từ các khoáng bi-tum, trừ dầu thô' },
  { r: 32, ma: '271019', gach: 2, chu: 'Loại khác:' },
  { r: 33, ma: '27101989', gach: 3, chu: 'Dầu trung khác và các chế phẩm (SEN)' },
];
const DONG_TIEU_DE = [
  { r: 11, ma: '', gach: 1, chu: 'Đui đèn, phích cắm và ổ cắm:', maSau: '853669' },
  { r: 13, ma: '', gach: 3, chu: 'Đầu cắm và phích cắm cho cáp đồng trục và mạch in:', maSau: '85366932' },
  { r: 15, ma: '', gach: 3, chu: 'Loại khác:', maSau: '85366992' },
  { r: 31, ma: '', gach: 1, chu: 'Dầu có nguồn gốc từ dầu mỏ, trừ loại chứa dầu diesel sinh học và trừ dầu thải:', maSau: '271019' },
];
const DM = dungDanhMuc(DONG_CO_MA, DONG_TIEU_DE, 'thu-nghiem');

// chuỗi kết luận như OCR đọc: sai dấu, mã nhóm lẫn "§", ngoặc kép lệch, khoảng trắng thừa
const OCR_8536 = 'thuộc nhóm 8§.36 “Thiết bị điện đề đóng ngắt mạch hoặc bảo vệ mạch điện, hoặc dùng đề đầu nối hoặc lắp trong mạch điện (ví dụ, câu dao, rơ le, CÔNG tắc, phích cắm, ô cắm, đui đèn và các đâu nói khác, hộp đấu nói), dùng cho điện áp không quá 1.000V”, phân nhóm “- Đui đèn, phích cắm và õ căm ”, phân nhóm 8536.69 “- - Loại khác ”, phân nhóm “- - - Loại khác ”, mã số 8536. 69.92 “- - - - Dòng điện đưới 16 4” tại Danh mục hàng hóa xuất khẩu, nhập khâu Việt Nam';
const DUNG_8536 = `thuộc nhóm 85.36 “${NHOM_8536}”, phân nhóm “- Đui đèn, phích cắm và ổ cắm:”, phân nhóm 8536.69 “- - Loại khác:”, phân nhóm “- - - Loại khác:”, mã số 8536.69.92 “- - - - Dòng điện dưới 16 A” tại Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam`;

try {
  // ---------------------------------------------------------------- 1. khoá số + năm
  t('khoá: số + cơ quan + năm lấy từ đuôi số hiệu', khoaThongBao('10280/TB-CHQ/2026').khoa === '10280|CHQ|2026');
  t('khoá: năm lấy từ ngày khi số hiệu không ghi năm', khoaThongBao('0503 / TB-TCHQ', '2018-01-26').khoa === '503|TCHQ|2018');
  t('khoá: không phải TB-TCHQ/TB-CHQ → null', khoaThongBao('12/2022/TT-BTC') === null);
  const KHO = {
    85366992: [{ tbTchqNumber: '1151/TB-CHQ', issuedDate: '2026-03-01' }, { tbTchqNumber: '77/TB-TCHQ', year: 2019 }],
  };
  const khoa = khoaTrongKhoTienLe(KHO);
  t('kho: khoá theo issuedDate, không có thì theo year', khoa.has('1151|CHQ|2026') && khoa.has('77|TCHQ|2019') && khoa.size === 2);
  t('kho: cùng số khác năm KHÔNG coi là đã có', !khoa.has(khoaThongBao('1151/TB-CHQ/2025').khoa));

  // ---------------------------------------------------------------- 2. đọc phần đầu văn bản (OCR)
  t('đầu văn bản: số hiệu nhiễu OCR vẫn nhận ("só. 10280 /TB-CHỌQ")', soHieuThayTrongDau('CỤC HAI QUAN\nsó. 10280 /TB-CHỌQ Hà Nội, ngày 06', '10280'));
  t('đầu văn bản: số nằm trong số dài hơn không tính', !soHieuThayTrongDau('Số: 110280/TB-CHQ', '10280'));
  t('đầu văn bản: số không dính ký hiệu TB không tính', !soHieuThayTrongDau('Điện thoại 10280 Hà Nội TB-CHQ', '10280'));
  t('ngày ký số: đọc dòng "Thời gian ký"', ngayKySo('Ký bởi: CỤC HẢI QUAN\nThời gian ký: 09/02/2026 10:21:54 +07:00') === '2026-02-09');
  t('ngày ký số: không có dòng ký → null', ngayKySo('Số: 5/TB-CHQ ngày 09 tháng 02 năm 2026') === null);
  t('mã sau chữ "mã số": lấy đủ, không trùng, chịu khoảng trắng', cacMa8SoSauChuMaSo('mã số 8536. 69.92 … mã sô 8536.69.92, mã số 7601.20.00').join() === '85366992,76012000');

  // ---------------------------------------------------------------- 3. sổ đăng ký
  const VB = {
    so_hieu: '1151/TB-CHQ/2025',
    loai: 'THONG_BAO',
    loai_phan_loai: 'XAC_DINH_TRUOC',
    ten: 'Thông báo về kết quả xác định trước mã số (Bộ ổ cắm điện Model K1, mã số 8536.69.92)',
    ngay_ban_hanh: '2025-04-04',
    nguon: [{ url: 'https://www.customs.gov.vn/index.jsp?pageId=1' }, { url: 'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2025/4/4/VB_1151.pdf' }],
    xac_minh: { muc: 'NGUON_A', pham_vi: 'Đã đối chiếu PDF gốc, SHA-256: ' + 'ab'.repeat(32) + '; mã số 8536.69.92' },
    ghi_chu: 'Xác định trước mã số mặt hàng Bộ ổ cắm điện kéo dài 05 cụm công tắc (ký, mã hiệu K1; nhà sản xuất Hãng Bịa Đặt Co., Ltd; điện áp 250VAC - 10A, công suất 2500W, dây dẫn dài 2 mét) thuộc nhóm 85.36, phân nhóm 8536.69, mã số 8536.69.92.',
  };
  t('sổ: mã kết luận gom từ tiêu đề + ghi chú + phạm vi, không trùng', maTrongSo(VB).join() === '85366992');
  t('sổ: tiêu đề chỉ mục "(NNNN.NN.NN)" cũng tính là mã sổ ghi', maTrongSo({ ten: 'Phân loại mã HS theo tracuuhs.com (3926.90.99)' }).join() === '39269099');
  t('sổ: SHA-256 đọc từ xac_minh.pham_vi', sha256TrongSo(VB) === 'ab'.repeat(32));
  t('sổ: URL PDF gốc files.customs.gov.vn', urlPdfTrongSo(VB) === 'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2025/4/4/VB_1151.pdf');
  const mt = moTaTuSo(VB);
  t('mô tả: lấy từ ghi chú sổ, bỏ nhà sản xuất, bỏ nhãn "ký, mã hiệu", bỏ mã số',
    mt.moTa === 'Bộ ổ cắm điện kéo dài 05 cụm công tắc (mã hiệu K1; điện áp 250VAC-10A, công suất 2500W, dây dẫn dài 2 mét)', JSON.stringify(mt));
  t('mô tả: không còn dấu hiệu doanh nghiệp', !/Co\.|Ltd|Hãng Bịa/.test(mt.moTa) && coDauHieuCaNhan(mt.moTa) === null);
  const mtDn = moTaTuSo({ ghi_chu: 'Xác định trước mã số mặt hàng Thiết bị đo độ nhớt của Công ty TNHH Bịa Đặt Việt Nam, model Z9, dải đo 1-100000 mPa.s, dùng trong phòng thí nghiệm thuộc nhóm 90.27, mã số 9027.89.90.' });
  t('mô tả: "của Công ty …" bị cắt khỏi mô tả', mtDn.moTa && !/Công ty|TNHH|Bịa Đặt/.test(mtDn.moTa), JSON.stringify(mtDn));
  t('mô tả: tên doanh nghiệp dính liền không cắt được → không dùng',
    moTaTuSo({ ghi_chu: 'Xác định trước mã số mặt hàng Máy trộn bê tông Model B5 nhập bởi Bịa Đặt JSC dùng cho công trình dân dụng thuộc nhóm 84.74, mã số 8474.31.10.' }).moTa === null);
  t('mô tả: tên nhà sản xuất còn sót trong tên máy chủ → không dùng, không tự xoá chữ',
    /còn tên nhà sản xuất/.test(moTaTuSo({ ghi_chu: 'Xác định trước mã số mặt hàng Bộ con lăn đẩy dây hàn (ký, mã hiệu R7, nhà sản xuất Biadat Welding; lắp trong bộ cấp dây của máy hàn hồ quang Biadat W600) thuộc nhóm 85.15, mã số 8515.90.90.' }).lyDo || ''));
  // dấu gạch có cách hai bên là dấu ranh "tên khai - mô tả giám định" của kho bên nhận ⇒ mô tả một khối phải viết liền gạch
  const mtGach = moTaTuSo({ ghi_chu: 'Xác định trước mã số mặt hàng Bộ nguồn thử nghiệm kiểu Z (điện áp vào DC 9V - 2.77A, nhiệt độ làm việc 175°C – 180°C, dải đo 5 — 10 bar, loại hai cực - plug, dùng trong phòng thí nghiệm điện tử) thuộc nhóm 85.04, mã số 8504.40.90.' });
  t('mô tả: gạch có cách hai bên → viết liền, không còn dấu ranh hai phần', mtGach.moTa !== null && !/\s[-–—]\s/.test(mtGach.moTa)
    && mtGach.moTa.includes('DC 9V-2.77A') && mtGach.moTa.includes('175°C–180°C') && mtGach.moTa.includes('5—10 bar') && mtGach.moTa.includes('hai cực-plug'), mtGach.moTa);
  t('mô tả: viết liền gạch không đổi chữ nào (bỏ khoảng trắng quanh gạch thì hai bản trùng nhau)',
    mtGach.moTa.replace(/\s/g, '') === 'Bộ nguồn thử nghiệm kiểu Z (điện áp vào DC 9V - 2.77A, nhiệt độ làm việc 175°C – 180°C, dải đo 5 — 10 bar, loại hai cực - plug, dùng trong phòng thí nghiệm điện tử)'.replace(/\s/g, ''), mtGach.moTa);
  t('mô tả: quá ngắn → không dùng', moTaTuSo({ ghi_chu: 'Xác định trước mã số mặt hàng Ổ cắm thuộc nhóm 85.36, mã số 8536.69.92.' }).moTa === null);
  t('mô tả: sổ không theo mẫu → nói rõ lý do', /không ghi tên hàng/.test(moTaTuSo({ ten: 'Thông báo về tài khoản thu NSNN' }).lyDo));
  const daiQua = moTaTuSo({ ghi_chu: `Xác định trước mã số mặt hàng Máy thử (${Array.from({ length: 60 }, (_, i) => `thông số ${i} bằng ${i * 3} mm`).join('; ')}) thuộc nhóm 90.24, mã số 9024.80.10.` });
  t('mô tả: dài quá thì cắt ở ranh giới mệnh đề, vẫn cân ngoặc, ≤ 480', daiQua.moTa && daiQua.moTa.length <= 480 && daiQua.moTa.endsWith(')'), String(daiQua.moTa?.length));
  t('mô tả ↔ PDF: từ có mặt trong chữ OCR (chịu mất dấu)', tyLeTuCoTrongVanBan('Bộ ổ cắm điện kéo dài, công suất 2500W', 'Bo ô căm điện kéo dài … cong suat 2500W') === 1);
  t('mô tả ↔ PDF: mô tả lạc đề thì tỉ lệ thấp', tyLeTuCoTrongVanBan('Thuốc trừ sâu dạng bột hòa tan', 'Bộ ổ cắm điện kéo dài công suất 2500W') < 0.3);
  t('loại TB: theo loai_phan_loai của sổ', loaiThongBao(VB) === 'XAC_DINH_TRUOC' && loaiThongBao({ loai_phan_loai: 'KIEM_TRA_XAC_DINH_LAI' }) === 'KET_QUA_PHAN_LOAI');
  t('loại TB: sổ chưa xác định thì theo tiêu đề; huỷ thông báo → không rõ',
    loaiThongBao({ ten: 'Thông báo đính chính Thông báo kết quả xác định trước mã số' }) === 'DINH_CHINH'
    && loaiThongBao({ ten: 'Hủy Thông báo kết quả xác định trước mã số' }) === null);
  t('phân biệt TB phân loại với TB hành chính',
    laThongBaoPhanLoai(VB) && !laThongBaoPhanLoai({ ten: 'Thông báo về thông tin tài khoản thu NSNN' }));
  t('biểu thuế theo ngày ký', bieuThueTheoNgay('2017-12-31') === '2012' && bieuThueTheoNgay('2022-11-30') === '2017' && bieuThueTheoNgay('2025-04-04') === '2022');

  // ---------------------------------------------------------------- 4. Danh mục + chuỗi kết luận
  const cha = chuoiChaTrongDanhMuc(DM, '85366992');
  t('Danh mục: chuỗi cha theo số gạch (nhóm → tiêu đề → 6 số → tiêu đề → lá)',
    cha && cha.map((d) => `${d.gach}:${d.ma}`).join(' ') === '0:8536 1: 2:853669 3: 4:85366992', JSON.stringify(cha));
  t('Danh mục: lá cùng tên khác nhánh lấy đúng tiêu đề của mình',
    chuoiChaTrongDanhMuc(DM, '85366932')[3].chu.startsWith('Đầu cắm và phích cắm'));
  t('Danh mục: mã không có → null', chuoiChaTrongDanhMuc(DM, '85366900') === null);
  const sk = soKhopCoNhan('abcdef', ['x', 'x', 'x', 'y', 'y', 'y'], 'abXdef');
  t('so khớp có nhãn: lỗi tính đúng đoạn', sk.khoangCach === 1 && sk.loiTheoNhan.get('x') === 1 && !sk.loiTheoNhan.get('y'));

  const dc = doiChieuChuoiVoiDanhMuc(OCR_8536, '85366992', DM);
  t('chuỗi: OCR nhiễu khớp Danh mục → ghi lại theo chữ Danh mục', dc.chuoi === DUNG_8536, JSON.stringify(dc));
  t('chuỗi: báo độ giống để người soát xem', dc.doGiong >= 0.85 && dc.soDoan === 5);
  const boTang = OCR_8536.replace('phân nhóm “- - - Loại khác ”, ', '');
  t('chuỗi: thông báo bỏ một tầng thì bản ghi cũng không thêm tầng đó',
    doiChieuChuoiVoiDanhMuc(boTang, '85366992', DM).chuoi === DUNG_8536.replace('phân nhóm “- - - Loại khác:”, ', ''));
  t('chuỗi: thông báo không ghi mã 6 số thì bản ghi cũng không thêm mã',
    doiChieuChuoiVoiDanhMuc(OCR_8536.replace('phân nhóm 8536.69 ', 'phân nhóm '), '85366992', DM).chuoi === DUNG_8536.replace('phân nhóm 8536.69 ', 'phân nhóm '));
  t('chuỗi: tên dòng lá đọc được khác Danh mục → giữ lại, không đoán',
    /không khớp Danh mục/.test(doiChieuChuoiVoiDanhMuc(OCR_8536.replace('Dòng điện đưới 16 4', 'Bộ chia nguồn loại khác hẳn'), '85366992', DM).loi || ''));
  t('chuỗi: mã trong chuỗi khác mã kết luận → giữ lại',
    /không chứa mã/.test(doiChieuChuoiVoiDanhMuc(OCR_8536, '85366999', DM).loi || ''));
  t('chuỗi: mất mốc "thuộc nhóm" → giữ lại',
    /thuộc nhóm/.test(doiChieuChuoiVoiDanhMuc('mã số 8536.69.92 “- - - - Dòng điện dưới 16 A” tại Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam', '85366992', DM).loi || ''));
  t('chuỗi: mã không có trong Danh mục → giữ lại', /không có trong Danh mục/.test(doiChieuChuoiVoiDanhMuc(OCR_8536, '99999999', DM).loi || ''));
  t('chuỗi: nhóm → mã số (không tầng giữa)',
    doiChieuChuoiVoiDanhMuc('thuộc nhóm 76.01 “Nhôm chưa gia công ”, mã số 7601.20.00 “- Hợp kim nhôm” tại Danh mục hàng hóa xuất khâu, nhập khẩu Việt Nam', '76012000', DM).chuoi
      === 'thuộc nhóm 76.01 “Nhôm chưa gia công”, mã số 7601.20.00 “- Hợp kim nhôm” tại Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam');
  t('chuỗi: thông báo nêu "phân nhóm 7601.20" rồi "mã số 7601.20.00" cho cùng một dòng',
    doiChieuChuoiVoiDanhMuc('thuộc nhóm 76.01 “Nhôm chưa gia công”, phân nhóm 7601.20 “- Hợp kim nhôm”, mã số 7601.20.00 “- Hợp kim nhôm” tại Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam', '76012000', DM).soDoan === 3);
  const sen = 'thuộc nhóm 27.10 “Dầu có nguồn gốc từ dầu mỏ và các loại dầu thu được từ các khoáng bi-tum, trừ dầu thô”, phân nhóm “- Dầu có nguồn gốc từ dầu mỏ, trừ loại chứa dầu diesel sinh học và trừ dầu thải:”, phân nhóm 2710.19 “- - Loại khác:”, mã số 2710.19.89 “- - - Dầu trung khác và các chế phẩm” tại Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam';
  t('chuỗi: dấu "(SEN)" của Danh mục chỉ giữ khi thông báo có ghi',
    !/SEN/.test(doiChieuChuoiVoiDanhMuc(sen, '27101989', DM).chuoi || 'SEN')
    && /chế phẩm \(SEN\)”/.test(doiChieuChuoiVoiDanhMuc(sen.replace('các chế phẩm”', 'các chế phẩm (SEN)”'), '27101989', DM).chuoi || ''));

  // ---------------------------------------------------------------- 5. mốc "thuộc nhóm" chịu nhiễu OCR
  const vanBanOcr = `3. Kết quả xác định trước mã số:\nTên thương mại: Ổ cắm\n${OCR_8536.replace('thuộc nhóm 8§.36', '. thuộc nhóm nhóm 8§.36')}.\nThông báo này có hiệu lực từ ngày ký.`;
  t('mốc: "thuộc nhóm" đầu dòng có mã lẫn ký tự + lặp chữ "nhóm" + rác lề trái', mocThuocNhomChiuNhieu(vanBanOcr) !== null);
  t('mốc: "thuộc nhóm 85.28" giữa dòng (trong tên phân nhóm) không phải mốc mở đầu', mocThuocNhomChiuNhieu('dùng cho hàng hoá thuộc nhóm 8§.28 “x”') === null);
  const ld = trichLyDo(vanBanOcr);
  t('trích lý do: lấy trọn chuỗi từ mốc nhiễu tới "Việt Nam", mã kết luận đúng',
    ld && ld.ma_ket_luan_8_so === '85366992' && /^thuộc nhóm/.test(ld.ly_do) && /Việt Nam$/.test(ld.ly_do), JSON.stringify(ld));

  // ---------------------------------------------------------------- 6. xét một thông báo
  const SHA = 'ab'.repeat(32);
  const ND = {
    so_hieu: '1151/TB-CHQ/2025', ma_ket_luan_8_so: '85366992', ly_do: OCR_8536, trang_thai: 'ok', canh_bao_ocr: true,
    nguon: { sha256: SHA, trang: 3, cach_lay_chu: 'ocr', so_hieu_khop: null, nam_trong_pdf: null },
    doi_chieu_so: { ma_trong_so: ['85366992'], ma_khop_so: true, sha256_khop_so: true, so_hieu_thay_o_dau: false, ngay_ky_so: '2025-04-04', ty_le_tu_mo_ta_so: 0.95 },
  };
  const maBT = new Set(['85366992', '85366932', '76012000']);
  const xet = (o = {}) => xetMotThongBao({ vb: VB, noiDung: ND, coPdf: true, danhMuc: DM, maBieuThue: maBT, khoaKho: new Set(), coDauHieuCaNhan, ...o });
  const ok = xet();
  t('xét: hai lần đọc khớp → vào lô', !!ok.banGhi, JSON.stringify(ok));
  t('bản ghi: mã, số hiệu đúng định dạng kho, ngày theo sổ, URL PDF gốc',
    ok.banGhi.hsCode === '85366992' && ok.banGhi.source.reference === '1151/TB-CHQ' && ok.banGhi.source.issuedDate === '2025-04-04'
    && ok.banGhi.source.url.startsWith('https://files.customs.gov.vn/') && ok.banGhi.source.type === 'TB-TCHQ');
  t('bản ghi: reasonVi chứa nguyên văn ketLuan, ketLuan có mã, soHieu = reference',
    ok.banGhi.reasonVi.includes(ok.banGhi.evidence.ketLuan) && ok.banGhi.evidence.ketLuan.includes('8536.69.92') && ok.banGhi.evidence.soHieu === '1151/TB-CHQ');
  t('bản ghi: biểu thuế + loại TB', ok.banGhi.attributes.bieuThue === '2022' && ok.banGhi.attributes.loaiTB === 'XAC_DINH_TRUOC');
  t('bản ghi: KHÔNG tự suy girRule / confusedWith', !('girRule' in ok.banGhi) && !('confusedWith' in ok.banGhi) && !('girRule' in ok.banGhi.attributes));
  t('bản ghi: không tên doanh nghiệp ở bất kỳ trường nào', !/Co\.|Ltd|Công ty|Bịa/.test(JSON.stringify(ok.banGhi)));

  t('giữ: đã có trong kho (số + năm)', xet({ khoaKho: new Set(['1151|CHQ|2025']) }).giu === 'da_co_trong_kho');
  const khoKhongNam = khoaTrongKhoTienLe({ 85366992: [{ tbTchqNumber: '1151/TB-CHQ', year: null }], 76012000: [{ tbTchqNumber: '1151/TB-CHQ' }] });
  t('kho: bản ghi không ghi năm → khoá theo số + mã', khoKhongNam.has('1151|CHQ|?|85366992') && khoKhongNam.has('1151|CHQ|?|76012000') && khoKhongNam.size === 2);
  t('giữ: kho đã có cùng số + cùng mã nhưng không ghi năm', xet({ khoaKho: khoKhongNam }).giu === 'da_co_trong_kho');
  t('không giữ: kho không ghi năm, cùng số nhưng KHÁC mã', !!xet({ khoaKho: khoaTrongKhoTienLe({ 76012000: [{ tbTchqNumber: '1151/TB-CHQ' }] }) }).banGhi);
  t('không giữ: kho chỉ có cùng số ở năm khác', !!xet({ khoaKho: new Set(['1151|CHQ|2026']) }).banGhi);
  t('giữ: TB hành chính', xet({ vb: { so_hieu: '9/TB-CHQ/2026', ngay_ban_hanh: '2026-01-05', ten: 'Thông báo về thông tin tài khoản thu NSNN' } }).giu === 'khong_phai_tb_phan_loai');
  t('giữ: chưa có PDF', xet({ noiDung: null, coPdf: false }).giu === 'chua_co_pdf');
  t('giữ: có PDF chưa trích', xet({ noiDung: null, coPdf: true }).giu === 'chua_trich');
  t('giữ: máy không trích được', xet({ noiDung: { ...ND, trang_thai: 'khong_trich_duoc', ly_do_khong_trich: 'x' } }).giu === 'khong_trich_duoc');
  t('giữ: PDF hỏng', xet({ noiDung: { ...ND, trang_thai: 'khong_trich_duoc', nguon: { trang: 0, cach_lay_chu: 'khong_co_anh' } } }).giu === 'pdf_hong');
  t('giữ: SHA không khớp sổ và không đọc được số hiệu', xet({ noiDung: { ...ND, doi_chieu_so: { ...ND.doi_chieu_so, sha256_khop_so: false } } }).giu === 'chua_chac_dung_van_ban');
  t('không giữ: sổ không có SHA nhưng số hiệu + năm đọc được trong PDF khớp',
    !!xet({ noiDung: { ...ND, nguon: { ...ND.nguon, so_hieu_khop: true, nam_trong_pdf: 2025 }, doi_chieu_so: { ...ND.doi_chieu_so, sha256_khop_so: null, ngay_ky_so: null } } }).banGhi);
  t('giữ: số hiệu khớp nhưng năm trong PDF khác năm sổ',
    xet({ noiDung: { ...ND, nguon: { ...ND.nguon, so_hieu_khop: true, nam_trong_pdf: 2014 }, doi_chieu_so: { ...ND.doi_chieu_so, sha256_khop_so: null, ngay_ky_so: null } } }).giu === 'chua_chac_dung_van_ban');
  t('giữ: sổ chưa ghi mã', xet({ vb: { ...VB, ten: 'Thông báo về kết quả xác định trước mã số', ghi_chu: '', xac_minh: { pham_vi: `SHA-256: ${SHA}` } } }).giu === 'so_chua_ghi_ma');
  t('giữ: sổ ghi nhiều mã', xet({ vb: { ...VB, ghi_chu: `${VB.ghi_chu} Mặt hàng thứ hai mã số 7601.20.00.` } }).giu === 'so_nhieu_ma');
  t('giữ: mã máy đọc khác mã sổ (OCR đọc sai 1 chữ số)', xet({ noiDung: { ...ND, ma_ket_luan_8_so: '85366932' } }).giu === 'ma_lech_so');
  t('giữ: mã không có trong biểu thuế hiện hành', xet({ maBieuThue: new Set(['76012000']) }).giu === 'ma_khong_co_trong_bieu_thue');
  t('giữ: ngày ký số trước ngày sổ ghi', xet({ noiDung: { ...ND, doi_chieu_so: { ...ND.doi_chieu_so, ngay_ky_so: '2025-03-01' } } }).giu === 'ngay_lech');
  t('không giữ: ký số trễ vài ngày so với ngày văn bản', !!xet({ noiDung: { ...ND, doi_chieu_so: { ...ND.doi_chieu_so, ngay_ky_so: '2025-04-08' } } }).banGhi);
  t('giữ: chuỗi kết luận không khớp Danh mục', xet({ noiDung: { ...ND, ly_do: OCR_8536.replace('Dòng điện đưới 16 4', 'Loại dùng cho xe có động cơ khác') } }).giu === 'chuoi_khong_khop_danh_muc');
  t('giữ: mô tả sổ không có trong chữ PDF', xet({ noiDung: { ...ND, doi_chieu_so: { ...ND.doi_chieu_so, ty_le_tu_mo_ta_so: 0.4 } } }).giu === 'mo_ta_khong_co_trong_pdf');
  t('giữ: chưa đo tỉ lệ mô tả (tệp trích cũ) cũng không cho qua', xet({ noiDung: { ...ND, doi_chieu_so: { ...ND.doi_chieu_so, ty_le_tu_mo_ta_so: null } } }).giu === 'mo_ta_khong_co_trong_pdf');
  t('giữ: bộ lọc riêng tư bên nhận chặn', xet({ boLocBenNhan: () => [{ path: 'description', what: 'thử', match: 'x' }] }).giu === 'bo_loc_ben_nhan_chan');
  t('mọi mã lý do giữ đều có câu giải thích', ['da_co_trong_kho', 'khong_phai_tb_phan_loai', 'chua_co_pdf', 'chua_trich', 'pdf_hong', 'khong_trich_duoc', 'chua_chac_dung_van_ban',
    'so_chua_ghi_ma', 'so_nhieu_ma', 'ma_lech_so', 'ma_khong_co_trong_bieu_thue', 'chuoi_khong_khop_danh_muc', 'chuoi_qua_dai', 'ngay_lech', 'loai_tb_khong_ro', 'mo_ta_khong_dat',
    'mo_ta_khong_co_trong_pdf', 'co_dau_hieu_rieng_tu', 'bo_loc_ben_nhan_chan', 'trung_trong_lo'].every((k) => typeof LY_DO_GIU[k] === 'string'));

  // ---------------------------------------------------------------- 7. đóng gói cả lô
  const goi = dongGoiTuNoiDung({
    danhSach: [
      { slug: '1151-tb-chq-2025', vb: VB, noiDung: ND, coPdf: true },
      { slug: '1151-tb-chq-2025-lap', vb: VB, noiDung: ND, coPdf: true },
      { slug: '9-tb-chq-2026', vb: { so_hieu: '9/TB-CHQ/2026', ngay_ban_hanh: '2026-01-05', ten: 'Thông báo phát hành ấn chỉ' }, noiDung: null, coPdf: true },
    ],
    danhMuc: DM, maBieuThue: maBT, khoaKho: new Set(), coDauHieuCaNhan,
    contributor: { name: 'thu', github: 'ozvietnam' }, ngayNop: '2026-12-23', ghiChu: (n, tong) => `${n}/${tong}`,
  });
  t('lô: vỏ đúng format community (contributor là object, giấy phép, kind)',
    goi.lo.kind === 'precedent' && goi.lo.license === 'CC-BY-SA-4.0' && goi.lo.contributor.name === 'thu' && goi.lo.note === '1/3' && goi.lo.submittedAt === '2026-12-23');
  t('lô: bản trùng số + năm + mã trong cùng lô bị giữ', goi.lo.records.length === 1 && goi.xuTay.some((x) => x.giu === 'trung_trong_lo'));
  t('lô: mọi thông báo không vào lô đều nằm trong danh sách cần xử tay kèm lý do', goi.xuTay.length === 2 && goi.xuTay.every((x) => x.lyDo && x.so_hieu));

  // ---------------------------------------------------------------- 8. nạp Danh mục từ tệp nén của hs-code-api
  const hs = makeTmp('hs-api-');
  mkdirSync(join(hs, 'data/bieu-thue/2026.01.01'), { recursive: true });
  mkdirSync(join(hs, 'data/bieu-thue/2026.04.05'), { recursive: true });
  const jsonl = (ds) => gzipSync(`${ds.map((x) => JSON.stringify(x)).join('\n')}\n`);
  writeFileSync(join(hs, 'data/bieu-thue/2026.04.05/bieu-chinh.jsonl.gz'), jsonl([
    ...DONG_CO_MA.map((d) => ({ sheet: 'BT2026', r: d.r, maChuan: d.ma, soChuSo: d.ma.length, gach: d.gach, moTaVi: `${'- '.repeat(d.gach)}${d.chu} ` })),
    { sheet: 'KHAC', r: 1, maChuan: '85366992', soChuSo: 8, gach: 4, moTaVi: 'sheet khác không được lẫn vào' },
  ]));
  writeFileSync(join(hs, 'data/bieu-thue/2026.04.05/tieu-de.jsonl.gz'), jsonl([
    ...DONG_TIEU_DE.map((d) => ({ sheet: 'BT2026', r: d.r, gach: d.gach, chu: d.chu, maSau: d.maSau })),
    { sheet: 'BT2026', r: 1, gach: 0, chu: 'Chương 85', maSau: '8501' },
  ]));
  t('Danh mục: lấy thư mục biểu thuế mới nhất', thuMucBieuThueMoiNhat(hs).endsWith('2026.04.05') && thuMucBieuThueMoiNhat(makeTmp('rong-')) === null);
  const dmTep = napDanhMuc(thuMucBieuThueMoiNhat(hs));
  t('Danh mục: nạp từ tệp nén, bỏ gạch đầu dòng, chỉ sheet chính',
    dmTep.phienBan === '2026.04.05' && dmTep.la.get('85366992').chu === 'Dòng điện dưới 16 A'
    && doiChieuChuoiVoiDanhMuc(OCR_8536, '85366992', dmTep).chuoi === DUNG_8536);

  // ---------------------------------------------------------------- 9. danh sách thiếu (sổ ↔ kho, số + năm)
  const repo = makeTmp('wiki-');
  const so = join(repo, 'registry/van-ban');
  mkdirSync(so, { recursive: true });
  mkdirSync(join(repo, 'raw'), { recursive: true });
  mkdirSync(join(repo, 'data/customs/processed/tb-noi-dung'), { recursive: true });
  writeFileSync(join(repo, 'raw/1151.pdf'), 'khong-phai-pdf-that');
  const ghiSo = (slug, vb) => writeFileSync(join(so, `${slug}.yaml`), yaml.dump(vb));
  ghiSo('1151-tb-chq-2025', { ...VB, toan_van: 'raw/1151.pdf' });
  ghiSo('1151-tb-chq-2026', { ...VB, so_hieu: '1151/TB-CHQ/2026', ngay_ban_hanh: '2026-03-01' });
  ghiSo('77-tb-tchq-2019', { so_hieu: '77/TB-TCHQ/2019', loai: 'THONG_BAO', ten: 'Kết quả phân loại', ngay_ban_hanh: '2019-01-07' });
  ghiSo('5-tb-chq-2026', { so_hieu: '5/TB-CHQ/2026', loai: 'CONG_VAN', ten: 'không phải thông báo', ngay_ban_hanh: '2026-01-02' });
  ghiSo('12-2022-tt-btc', { so_hieu: '12/2022/TT-BTC', loai: 'THONG_TU', ten: 'thông tư' });
  const thieu = danhSachThieu({ thuMucSo: so, kho: KHO, goc: repo });
  t('thiếu: chỉ thông báo chưa có trong kho theo số + năm', thieu.tong_thong_bao_trong_so === 3 && thieu.thieu.map((x) => x.slug).join() === '1151-tb-chq-2025');
  t('thiếu: ghi PDF trong kho, URL gốc, mã sổ ghi, năm khác đang có trong kho',
    thieu.thieu[0].pdf === 'raw/1151.pdf' && thieu.thieu[0].url_pdf.endsWith('VB_1151.pdf') && thieu.thieu[0].ma_trong_so.join() === '85366992'
    && thieu.thieu[0].nam_khac_trong_kho.join() === '2026' && thieu.thieu[0].co_noi_dung === false);

  // ---------------------------------------------------------------- 10. trích: đối chiếu sổ + bộ đệm chữ OCR
  const chuPdf = `Ký bởi: CỤC HẢI QUAN\nThời gian ký: 04/04/2025 15:46:25 +07:00\nSố: 1151/TB-CHQ Hà Nội\nTên thương mại: Bộ ổ cắm điện kéo dài 05 cụm công tắc K1, điện áp 250VAC - 10A, công suất 2500W, dây dẫn dài 2 mét\n${OCR_8536}`;
  const shaTep = createHash('sha256').update(readFileSync(join(repo, 'raw/1151.pdf'))).digest('hex');
  const dcs = doiChieuVoiSo({ slug: '1151-tb-chq-2025', thuMucSo: so, chu: chuPdf, sha256: 'ab'.repeat(32), maKetLuan: '85366992' });
  t('trích: khối doi_chieu_so — mã khớp, SHA khớp, số hiệu thấy ở đầu, ngày ký số, tỉ lệ từ mô tả',
    dcs.ma_khop_so === true && dcs.sha256_khop_so === true && dcs.so_hieu_thay_o_dau === true && dcs.ngay_ky_so === '2025-04-04' && dcs.ty_le_tu_mo_ta_so >= 0.9, JSON.stringify(dcs));
  t('trích: mã lệch / SHA lệch được ghi nhận, không sửa',
    doiChieuVoiSo({ slug: '1151-tb-chq-2025', thuMucSo: so, chu: chuPdf, sha256: shaTep, maKetLuan: '85366932' }).ma_khop_so === false
    && doiChieuVoiSo({ slug: '1151-tb-chq-2025', thuMucSo: so, chu: chuPdf, sha256: shaTep, maKetLuan: '85366992' }).sha256_khop_so === false);
  t('trích: văn bản chưa vào sổ → không có khối đối chiếu', doiChieuVoiSo({ slug: 'khong-co', thuMucSo: so, chu: chuPdf, sha256: shaTep, maKetLuan: '1' }) === null);
  t('trích: khối đối chiếu không chứa toàn văn / tên đơn vị', !/Tên thương mại|Ký bởi/.test(JSON.stringify(dcs)));
  let coPoppler = true;
  try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); } catch (e) { coPoppler = e.code !== 'ENOENT'; }
  if (coPoppler) {
    const dem = makeTmp('dem-chu-');
    writeFileSync(join(dem, `${shaTep}.dpi300.psm4.vie.txt`), 'CHỮ ĐỌC SẴN');
    const kq = layChuTrongPDF(join(repo, 'raw/1151.pdf'), { dpi: 300, boDemChu: dem });
    t('bộ đệm chữ OCR: có tệp đệm đúng SHA + tham số thì dùng, không OCR lại', kq.chu === 'CHỮ ĐỌC SẴN' && kq.tu_bo_dem === true && kq.canh_bao_ocr === true, JSON.stringify(kq));
    const kq150 = layChuTrongPDF(join(repo, 'raw/1151.pdf'), { dpi: 150, boDemChu: dem });
    t('bộ đệm chữ OCR: khác tham số (dpi) thì không dùng nhầm tệp đệm', kq150.chu !== 'CHỮ ĐỌC SẴN');
  } else console.log('BỎ QUA bộ đệm chữ OCR: máy không có pdftotext');

  // ---------------------------------------------------------------- 11. CLI --vao-noi-dung (trên repo thật, đầu ra ra thư mục tạm)
  mkdirSync(join(hs, 'lib'), { recursive: true });
  mkdirSync(join(hs, 'data'), { recursive: true });
  writeFileSync(join(hs, 'lib/privacy-filter.js'), 'module.exports = { scanObject: () => [] };\n');
  writeFileSync(join(hs, 'data/tax.json'), JSON.stringify({ 85366992: { hs: '85366992' } }));
  writeFileSync(join(hs, 'data/precedents.json'), JSON.stringify({}));
  const ra = makeTmp('lo-ra-');
  let loi = '';
  let ma = 0;
  try {
    execFileSync('node', [join(ROOT, 'tools/dong-goi-lo-tb-tchq.mjs'), '--vao-noi-dung', join(ra, 'khong-co-noi-dung'), '--danh-sach', join(ra, 'ds.json'),
      '--hs-code-api', hs, '--ra', join(ra, 'lo.json'), '--bao-cao', join(ra, 'bc.md')], { encoding: 'utf8', stdio: 'pipe' });
  } catch (e) { ma = e.status; loi = `${e.stdout}${e.stderr}`; }
  t('CLI: thiếu tệp danh sách → báo lỗi, không ghi lô', ma === 2 && !existsSync(join(ra, 'lo.json')), `${ma} ${loi}`);
  writeFileSync(join(ra, 'ds.json'), JSON.stringify({ danh_sach: [{ slug: 'slug-khong-co-trong-so' }] }));
  ma = 0;
  try {
    execFileSync('node', [join(ROOT, 'tools/dong-goi-lo-tb-tchq.mjs'), '--vao-noi-dung', join(ra, 'khong-co-noi-dung'), '--danh-sach', join(ra, 'ds.json'),
      '--hs-code-api', hs, '--ra', join(ra, 'lo.json'), '--bao-cao', join(ra, 'bc.md')], { encoding: 'utf8', stdio: 'pipe' });
  } catch (e) { ma = e.status; }
  t('CLI: không bản ghi nào đạt → thoát mã 1, không ghi tệp lô rỗng, vẫn ghi báo cáo', ma === 1 && !existsSync(join(ra, 'lo.json')) && existsSync(join(ra, 'bc.md')));
} finally {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
}

console.log(`\nKết quả: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);

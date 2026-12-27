// Kiểm thử đơn vị + tích hợp đồ thị sửa đổi / bãi bỏ cấp Điều khoản (Wave 26 — schema 1.6.0).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LUOC_DO_PHIEN_BAN, ROOT, napSo } from '../lib/registry.mjs';
import {
  chuanHoaMaDieu,
  khoaDieuDich,
  napSuaDoiDieu,
  tinhTrangThaiDieu,
  kiemTraSuaDoiDieu,
} from '../lib/sua-doi-dieu.mjs';
import { trichTacDongVanBan } from '../trich-anh-xa-sua-doi.mjs';
import { dungDieuKhoan } from '../lib/dieu-khoan-dist.mjs';
import { taoKhoTraCuu, traDieuKhoan } from '../lib/tra-cuu-plhq.mjs';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}

// 1. Chuẩn hóa mã Điều + khóa
check(
  'chuanHoaMaDieu chuẩn hóa Điều 16a, 22, "Điều 22." đồng nhất',
  chuanHoaMaDieu('Điều 16a') === '16a'
  && chuanHoaMaDieu(22) === '22'
  && chuanHoaMaDieu('Điều 22.') === '22'
  && khoaDieuDich('38/2015/TT-BTC', 'Điều 22') === '38/2015/TT-BTC::22',
);

// 2. Suy luận tinhTrangThaiDieu
check(
  'tinhTrangThaiDieu: NGUYEN_BAN / DA_SUA_DOI / DA_BO_SUNG / DA_BAI_BO / TAM_NGUNG (và lọc theo taiNgay)',
  tinhTrangThaiDieu([]) === 'NGUYEN_BAN'
  && tinhTrangThaiDieu([{ loai: 'BO_SUNG', tu_ngay: '2025-01-01' }]) === 'DA_BO_SUNG'
  && tinhTrangThaiDieu([{ loai: 'SUA_DOI', tu_ngay: '2025-01-01' }]) === 'DA_SUA_DOI'
  && tinhTrangThaiDieu([{ loai: 'BAI_BO', khoan_dich: null, tu_ngay: '2026-07-01' }]) === 'DA_BAI_BO'
  && tinhTrangThaiDieu([{ loai: 'BAI_BO', khoan_dich: '2', tu_ngay: '2026-07-01' }]) === 'DA_SUA_DOI'
  && tinhTrangThaiDieu([{ loai: 'SUA_DOI', tu_ngay: '2020-01-01' }, { loai: 'TAM_NGUNG', tu_ngay: '2026-05-01' }]) === 'TAM_NGUNG'
  && tinhTrangThaiDieu([{ loai: 'SUA_DOI', tu_ngay: '2026-02-01' }], { taiNgay: '2025-12-31' }) === 'NGUYEN_BAN'
  && tinhTrangThaiDieu([{ loai: 'SUA_DOI', tu_ngay: '2026-02-01' }], { taiNgay: '2026-02-01' }) === 'DA_SUA_DOI',
);

// 3. Kiểm tra dữ liệu thật data/sua-doi-dieu/*.json đối chiếu với registry
const soReal = napSo(ROOT);
const ktReal = kiemTraSuaDoiDieu(soReal, ROOT);
const napReal = napSuaDoiDieu(ROOT);
check(
  'kho thật: kiemTraSuaDoiDieu 0 lỗi & có >= 50 tệp, >= 1000 tác động',
  ktReal.loi.length === 0 && napReal.tep >= 50 && ktReal.soTacDong >= 1000,
  JSON.stringify({ loi: ktReal.loi.slice(0, 3), tep: napReal.tep, soTacDong: ktReal.soTacDong }),
);

// 4. Phát hiện lỗi orphan & trùng trên mock
const tmp = mkdtempSync(join(tmpdir(), 'kb-sdd-'));
try {
  mkdirSync(join(tmp, 'data', 'sua-doi-dieu'), { recursive: true });
  const mockSo = {
    vanBan: [
      { so_hieu: '01/2026/TT-BTC', _slug: '01-2026-tt-btc', quan_he: { sua_doi: ['38/2015/TT-BTC'] } },
      { so_hieu: '38/2015/TT-BTC', _slug: '38-2015-tt-btc', quan_he: {} },
      { so_hieu: '99/2020/NĐ-CP', _slug: '99-2020-nd-cp', quan_he: {} },
    ],
    theoKhoa: new Map([
      ['01/2026/TT-BTC', [{ so_hieu: '01/2026/TT-BTC', _slug: '01-2026-tt-btc', quan_he: { sua_doi: ['38/2015/TT-BTC'] } }]],
      ['38/2015/TT-BTC', [{ so_hieu: '38/2015/TT-BTC', _slug: '38-2015-tt-btc', quan_he: {} }]],
      ['99/2020/ND-CP', [{ so_hieu: '99/2020/NĐ-CP', _slug: '99-2020-nd-cp', quan_he: {} }]],
    ]),
  };
  writeFileSync(join(tmp, 'data', 'sua-doi-dieu', '01-2026-tt-btc.json'), JSON.stringify({
    van_ban_nguon: '01/2026/TT-BTC',
    slug_nguon: '01-2026-tt-btc',
    hieu_luc_tu: '2026-02-01',
    tac_dong: [
      { van_ban_dich: '99/2020/NĐ-CP', dieu_dich: 5, khoan_dich: null, loai: 'SUA_DOI', dieu_nguon: 1, khoan_nguon: 1, tu_ngay: '2026-02-01', can_cu: 'Điều 1' },
      { van_ban_dich: '38/2015/TT-BTC', dieu_dich: 22, khoan_dich: null, loai: 'SUA_DOI', dieu_nguon: 1, khoan_nguon: 2, tu_ngay: '2026-02-01', can_cu: 'Điều 1' },
      { van_ban_dich: '38/2015/TT-BTC', dieu_dich: 22, khoan_dich: null, loai: 'SUA_DOI', dieu_nguon: 1, khoan_nguon: 2, tu_ngay: '2026-02-01', can_cu: 'Điều 1' },
    ],
  }));
  const ktBad = kiemTraSuaDoiDieu(mockSo, tmp);
  check(
    'kiemTraSuaDoiDieu phát hiện thiếu quan_he đích và bản ghi trùng',
    ktBad.loi.some((x) => x.msg.includes('chưa khai báo quan_he'))
    && ktBad.loi.some((x) => x.msg.includes('trùng bản ghi')),
    JSON.stringify(ktBad.loi),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// 5. Compile dist/dieu-khoan.json (in RAM) + traDieuKhoan gắn trang_thai_dieu & lich_su_tac_dong
const dkCompiled = dungDieuKhoan(soReal, ROOT, '2026-11-25');
check(
  'dungDieuKhoan gắn lược đồ 1.6.0 & thống kê sửa đổi điều khoản',
  dkCompiled.luoc_do_phien_ban === LUOC_DO_PHIEN_BAN
  && dkCompiled.thong_ke.so_tep_sua_doi_dieu >= 50
  && dkCompiled.thong_ke.so_dieu_co_lich_su_sua_doi >= 200,
  JSON.stringify(dkCompiled.thong_ke),
);

const store = await taoKhoTraCuu({ distDir: '__nonexistent_force_ram__', root: ROOT });
const resD22 = traDieuKhoan(store, { so_hieu: '38/2015/TT-BTC', dieu: 22, chi_nguyen_van: true });
const d22Item = resD22.nguyen_van_nguon_a[0];
const sourcesD22 = (d22Item?.lich_su_tac_dong || []).map((e) => e.van_ban_nguon);
check(
  'traDieuKhoan 38/2015/TT-BTC Điều 22 trả về DA_SUA_DOI kèm 39/2018/TT-BTC & 121/2025/TT-BTC + canh_bao_sua_doi',
  d22Item?.trang_thai_dieu === 'DA_SUA_DOI'
  && sourcesD22.includes('39/2018/TT-BTC')
  && sourcesD22.includes('121/2025/TT-BTC')
  && typeof d22Item?.canh_bao_sua_doi === 'string'
  && d22Item.canh_bao_sua_doi.includes('121/2025/TT-BTC')
  && (d22Item.dieu_khoan_sua_doi_lien_quan || []).length >= 1,
  JSON.stringify({ trang_thai: d22Item?.trang_thai_dieu, sources: sourcesD22 }),
);

const resD104 = traDieuKhoan(store, { so_hieu: '38/2015/TT-BTC', dieu: 104, chi_nguyen_van: true });
check(
  'traDieuKhoan 38/2015/TT-BTC Điều 104 trả về DA_BAI_BO (86/2026/TT-BTC)',
  resD104.nguyen_van_nguon_a[0]?.trang_thai_dieu === 'DA_BAI_BO'
  && resD104.nguyen_van_nguon_a[0]?.lich_su_tac_dong?.some((e) => e.van_ban_nguon === '86/2026/TT-BTC'),
  JSON.stringify(resD104.nguyen_van_nguon_a[0]?.trang_thai_dieu),
);

// 6. Kiểm tra 3 ca A2 mới trích: 02/2026/TT-BNNMT (BAI_BO Điều 5 01/2022), 1317/QĐ-BTC (đính chính 58/2012), 81/2019/TT-BTC (BAI_BO Điều 8..15 38/2015)
const td02 = napReal.theoDich.get('01/2022/TT-BNNPTNT::5') || [];
const td1317 = napReal.theoDich.get('58/2012/TT-BTC::11') || [];
const td81D8 = napReal.theoDich.get('38/2015/TT-BTC::8') || [];
const td81D15 = napReal.theoDich.get('38/2015/TT-BTC::15') || [];
check(
  'A2 mới bóc: 02/2026 bãi bỏ Điều 5 01/2022; 1317/QĐ-BTC đính chính Điều 11 58/2012 kèm trich_dan_thay_the; 81/2019 bãi bỏ Điều 8..15 38/2015',
  td02.some((e) => e.van_ban_nguon === '02/2026/TT-BNNMT' && e.loai === 'BAI_BO')
  && td1317.some((e) => e.van_ban_nguon === '1317/QĐ-BTC' && e.loai === 'SUA_DOI' && typeof e.trich_dan_thay_the === 'string' && e.trich_dan_thay_the.includes('cơ quan thuế quản lý trực tiếp'))
  && td81D8.some((e) => e.van_ban_nguon === '81/2019/TT-BTC' && e.loai === 'BAI_BO' && e.tu_ngay === '2021-01-01')
  && td81D15.some((e) => e.van_ban_nguon === '81/2019/TT-BTC' && e.loai === 'BAI_BO' && e.tu_ngay === '2021-01-01'),
  JSON.stringify({ td02: td02.length, td1317: td1317.length, td81D8: td81D8.length, td81D15: td81D15.length }),
);

// 7. Hồi quy 41/2026/NĐ-CP (tách điểm a/b Chương/Mục + Phụ lục III/II), 84/2025/TT-BNNMT (22/2023 Đ.3 + 16/2025 Đ.21-23, PL I-II, Đ.27) và 18/2023/TT-BTTTT (PL 01)
const rec41 = napReal.theoNguon.get('41/2026/ND-CP')?.tac_dong || [];
const rec84 = napReal.theoNguon.get('84/2025/TT-BNNMT')?.tac_dong || [];
const rec18 = napReal.theoNguon.get('18/2023/TT-BTTTT')?.tac_dong || [];
const res16D21 = traDieuKhoan(store, { so_hieu: '16/2025/TT-BNNMT', dieu: 21, chi_nguyen_van: true });
check(
  'Hồi quy tách điểm bãi bỏ & Phụ lục: 41/2026 (136 PL III + 131 PL II), 84/2025 (22/2023 Đ.3 + 16/2025 Đ.21-23, PL I-II, Đ.27), 18/2023 (PL 01)',
  rec41.some((e) => e.slug_dich === '136-2025-nd-cp' && e.phu_luc_dich === 'Phụ lục III' && e.loai === 'BAI_BO')
  && rec41.some((e) => e.slug_dich === '131-2025-nd-cp' && e.phu_luc_dich === 'Phụ lục II' && e.loai === 'BAI_BO')
  && !rec41.some((e) => e.slug_dich === '136-2025-nd-cp' && e.phu_luc_dich === 'Phụ lục II')
  && rec84.some((e) => e.slug_dich === '22-2023-tt-bnnptnt' && Number(e.dieu_dich) === 3 && e.loai === 'BAI_BO')
  && [21, 22, 23].every((d) => rec84.some((e) => e.slug_dich === '16-2025-tt-bnnmt' && Number(e.dieu_dich) === d && e.loai === 'BAI_BO'))
  && ['Phụ lục I', 'Phụ lục II'].every((pl) => rec84.some((e) => e.slug_dich === '16-2025-tt-bnnmt' && e.phu_luc_dich === pl && e.loai === 'BAI_BO'))
  && rec84.some((e) => e.slug_dich === '16-2025-tt-bnnmt' && Number(e.dieu_dich) === 27 && e.loai === 'THAY_THE_CUM_TU')
  && rec18.some((e) => e.slug_dich === '22-2018-tt-btttt' && Number(e.dieu_dich) === 1 && e.khoan_dich === '1' && e.loai === 'BAI_BO')
  && rec18.some((e) => e.slug_dich === '22-2018-tt-btttt' && e.phu_luc_dich === 'Phụ lục 01' && e.loai === 'BAI_BO')
  && res16D21.nguyen_van_nguon_a[0]?.trang_thai_dieu === 'DA_BAI_BO',
  JSON.stringify({ rec41: rec41.length, rec84: rec84.length, rec18: rec18.length, d21State: res16D21.nguyen_van_nguon_a[0]?.trang_thai_dieu }),
);

// 8. Hồi quy 57/2024/QH15: chống khớp nhầm tiền tố tên Luật ("Luật Đầu tư" ≠ PPP), chống bắt nhầm tiêu đề "Điều N." thành dieu_dich khi có khoản, chuẩn hóa khoan_dich "bổ sung X vào sau Y" -> Y
const mockDocNguon57 = { so_hieu: '57/2024/QH15', _slug: '57-2024-qh15', hieu_luc_tu: '2025-01-15', ten: 'Luật sửa đổi 4 Luật' };
const mockTargets57 = [
  { so_hieu: '61/2020/QH14', khoa: '61/2020/QH14', ten: 'Luật Đầu tư', loai_qh: 'sua_doi', tu_ngay: '2025-01-15', can_cu: 'Điều 2 Luật 57/2024/QH15' },
  { so_hieu: '22/2023/QH15', khoa: '22/2023/QH15', ten: 'Luật Đấu thầu', loai_qh: 'sua_doi', tu_ngay: '2025-01-15', can_cu: 'Điều 4 Luật 57/2024/QH15' },
];
const mockClauses57 = [
  { dieu: 2, khoan: 1, trang_pdf: 7, noi_dung: 'Điều 2. Sửa đổi, bổ sung một số điều của Luật Đầu tư 1. Bổ sung khoản 3a vào sau khoản 3 Điều 4 như sau: “3a. Quy định mới.”.' },
  { dieu: 3, khoan: 1, trang_pdf: 12, noi_dung: 'Điều 3. Sửa đổi, bổ sung một số điều của Luật Đầu tư theo phương thức đối tác công tư 1. Bổ sung điểm e1 vào sau điểm e khoản 16 Điều 3 như sau: “e1) Hợp đồng BT”.' },
  { dieu: 4, khoan: 1, trang_pdf: 26, noi_dung: 'Điều 4. Sửa đổi, bổ sung một số điều của Luật Đấu thầu 1. Sửa đổi, bổ sung một số điểm, khoản của Điều 3 như sau: “5. Quy định đấu thầu.”.' },
  { dieu: 4, khoan: 11, trang_pdf: 30, noi_dung: '11. Bổ sung khoản 3 vào sau khoản 2 Điều 34 như sau: “3. Lựa chọn nhà đầu tư.”.' },
];
const mockExt57 = trichTacDongVanBan(mockDocNguon57, mockClauses57, mockTargets57, []);
const real57 = napReal.theoNguon.get('57/2024/QH15')?.tac_dong || [];
check(
  'Hồi quy 57/2024/QH15: không bắt nhầm Luật PPP -> 61/2020, không bắt nhầm Điều 2/Điều 4 tiêu đề thành đích, chuẩn hóa khoan_dich chèn sau khoản',
  mockExt57.length === 3
  && mockExt57.some((e) => e.van_ban_dich === '61/2020/QH14' && Number(e.dieu_dich) === 4 && e.khoan_dich === '3')
  && !mockExt57.some((e) => e.van_ban_dich === '61/2020/QH14' && Number(e.dieu_dich) === 2)
  && !mockExt57.some((e) => Number(e.dieu_nguon) === 3)
  && mockExt57.some((e) => e.van_ban_dich === '22/2023/QH15' && Number(e.dieu_dich) === 3 && e.khoan_dich === null)
  && !mockExt57.some((e) => e.van_ban_dich === '22/2023/QH15' && Number(e.dieu_dich) === 4)
  && mockExt57.some((e) => e.van_ban_dich === '22/2023/QH15' && Number(e.dieu_dich) === 34 && e.khoan_dich === '2')
  && real57.length === 35
  && !real57.some((e) => Number(e.dieu_nguon) === 3)
  && !real57.some((e) => e.van_ban_dich === '61/2020/QH14' && Number(e.dieu_dich) === 2)
  && !real57.some((e) => e.van_ban_dich === '22/2023/QH15' && Number(e.dieu_dich) === 4),
  JSON.stringify({ mockLen: mockExt57.length, realLen: real57.length }),
);

// 9. Hồi quy: dungDieuKhoan(today) không gắn DA_BAI_BO/DA_SUA_DOI cho tác động tương lai (CHUA_CO_HIEU_LUC) hoặc TAM_NGUNG_HIEU_LUC, nhưng vẫn giữ đầy đủ lich_su_tac_dong
const dkBefore89 = dungDieuKhoan(soReal, ROOT, '2026-12-23');
const dkAfter89 = dungDieuKhoan(soReal, ROOT, '2027-03-01');
const d18_Before = dkBefore89.nguyen_van_nguon_a
  .find((v) => v.slug === '18-2024-tt-bnnptnt')?.dieu_khoan
  ?.find((c) => Number(c.dieu) === 1);
const d18_After = dkAfter89.nguyen_van_nguon_a
  .find((v) => v.slug === '18-2024-tt-bnnptnt')?.dieu_khoan
  ?.find((c) => Number(c.dieu) === 1);
const d136_Before = dkBefore89.nguyen_van_nguon_a
  .find((v) => v.slug === '136-2025-nd-cp')?.dieu_khoan
  ?.find((c) => Number(c.dieu) === 29);
check(
  'Hồi quy dungDieuKhoan(today): 18/2024 Điều 1 giữ NGUYEN_BAN trước 2027-02-15 và DA_BAI_BO từ 2027-03-01; 136/2025 Điều 29 không bị 46/2026 (TAM_NGUNG) gắn DA_BAI_BO',
  d18_Before?.trang_thai_dieu === 'NGUYEN_BAN'
  && (d18_Before?.lich_su_tac_dong || []).some((e) => e.van_ban_nguon === '89/2026/TT-BNNMT')
  && d18_After?.trang_thai_dieu === 'DA_BAI_BO'
  && d136_Before?.trang_thai_dieu === 'NGUYEN_BAN',
  JSON.stringify({
    before18: d18_Before?.trang_thai_dieu,
    after18: d18_After?.trang_thai_dieu,
    d136_29: d136_Before?.trang_thai_dieu,
  }),
);

assert.equal(fail, 0, `Có ${fail} kiểm thử thất bại`);
console.log(`\nHoàn tất test-sua-doi-dieu: ${pass} đạt, ${fail} lỗi.`);

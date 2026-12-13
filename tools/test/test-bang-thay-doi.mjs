// Bộ kiểm thử cho Q2-1 (`bang-thay-doi@1`): so sánh 2 snapshot tất định, ánh xạ Q2-Đ2 sang HS & thủ tục, CLI & tích hợp tools/dung.mjs.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, LUOC_DO_PHIEN_BAN } from '../lib/registry.mjs';
import { tinhVanTay } from '../lib/van-tay.mjs';
import {
  CHUAN_THAY_DOI,
  dinhDangMarkdownBangThayDoi,
  docBanChupDist,
  dungBangThayDoi,
  kiemTraBangThayDoi,
  locBangThayDoi,
} from '../lib/bang-thay-doi.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const tmpDirs = [];
const makeTmp = (p) => {
  const d = mkdtempSync(join(tmpdir(), p));
  tmpDirs.push(d);
  return d;
};

function mauSnapshot({
  phienBan = '2027-04-01',
  tinhTrang11 = 'CON_HIEU_LUC',
  hetHl11 = null,
  co63 = false,
  noiDung37 = 'Nhãn phụ bằng tiếng Việt.',
  trangThai37 = 'NGUYEN_BAN',
  lichSu37 = [],
  coCanhThayThe = false,
  hs8517Extra = false,
  pvtmTrangThai = 'DANG_AP_DUNG',
  ftaVanExtra = false,
  ttVanExtra = false,
} = {}) {
  const vanBan = [
    {
      id: 'vb:11-2018-tt-btttt',
      slug: '11-2018-tt-btttt',
      so_hieu: '11/2018/TT-BTTTT',
      loai: 'THONG_TU',
      ten: 'Danh mục sản phẩm CNTT đã qua sử dụng cấm nhập khẩu',
      tinh_trang: tinhTrang11,
      hieu_luc_tu: '2018-11-30',
      het_hieu_luc_tu: hetHl11,
      nhanh: ['quan-ly-ngoai-thuong/hang-da-qua-su-dung'],
      quan_he_nguoc: coCanhThayThe ? { bi_thay_the_boi: [{ tu: '63/2026/TT-BKHCN', quan_he: 'thay_the' }] } : {},
      van: tinhVanTay({ tinhTrang11, hetHl11 }),
    },
    {
      id: 'vb:37-2026-nd-cp',
      slug: '37-2026-nd-cp',
      so_hieu: '37/2026/NĐ-CP',
      loai: 'NGHI_DINH',
      ten: 'Nghị định ghi nhãn hàng hóa',
      tinh_trang: 'CON_HIEU_LUC',
      hieu_luc_tu: '2026-07-01',
      het_hieu_luc_tu: null,
      nhanh: ['kiem-tra-chuyen-nganh/nhan-hang-hoa'],
      quan_he_nguoc: {},
      van: tinhVanTay({ a: 37 }),
    },
  ];
  if (co63) {
    vanBan.push({
      id: 'vb:63-2026-tt-bkhcn',
      slug: '63-2026-tt-bkhcn',
      so_hieu: '63/2026/TT-BKHCN',
      loai: 'THONG_TU',
      ten: 'Danh mục sản phẩm công nghệ số đã qua sử dụng cấm nhập khẩu',
      tinh_trang: 'CON_HIEU_LUC',
      hieu_luc_tu: '2027-01-01',
      het_hieu_luc_tu: null,
      nhanh: ['quan-ly-ngoai-thuong/hang-da-qua-su-dung'],
      quan_he: { thay_the: ['11/2018/TT-BTTTT'] },
      quan_he_nguoc: {},
      van: tinhVanTay({ a: 63 }),
    });
  }

  const hsMa = {
    '851762': [
      {
        so_hieu: '11/2018/TT-BTTTT',
        loai_tac_dong: 'CAM_NHAP_KHAU',
        nut_bieu: 'bieu:851762',
        van: tinhVanTay({ hs: '851762', vb: '11/2018' }),
      },
    ],
    '71131190': [
      {
        so_hieu: '37/2026/NĐ-CP',
        loai_tac_dong: 'GHI_NHAN',
        nut_bieu: 'bieu:71131190',
        van: tinhVanTay({ hs: '71131190', vb: '37/2026' }),
      },
    ],
  };
  if (hs8517Extra) {
    hsMa['851762'].push({
      so_hieu: '63/2026/TT-BKHCN',
      loai_tac_dong: 'CAM_NHAP_KHAU',
      nut_bieu: 'bieu:851762',
      van: tinhVanTay({ hs: '851762', vb: '63/2026' }),
    });
  }

  const dkArr = [
    {
      id: 'vb:37-2026-nd-cp:d:40',
      dieu: 40,
      noi_dung: noiDung37,
      trang_thai_dieu: trangThai37,
      lich_su_tac_dong: lichSu37,
      van: tinhVanTay(noiDung37),
    },
  ];
  if (co63) {
    dkArr.push({
      id: 'vb:37-2026-nd-cp:d:41',
      dieu: 41,
      noi_dung: 'Trách nhiệm ghi nhãn.',
      trang_thai_dieu: 'NGUYEN_BAN',
      lich_su_tac_dong: [],
      van: tinhVanTay('Trách nhiệm ghi nhãn.'),
    });
  }

  const thuTuc = [
    {
      id: 'tt:btttt-cam-cntt-cu',
      ma_thu_tuc: 'BKHCN-CNTT-CU',
      ten_thu_tuc: 'Kiểm soát sản phẩm CNTT đã qua sử dụng',
      bo_quan_ly: 'BKHCN',
      so_hieu_danh_muc: ['11/2018/TT-BTTTT'],
      van_ban_chu_dao: [{ so_hieu: '11/2018/TT-BTTTT', vai_tro: 'DANH_MUC_HS' }],
      ho_so_bat_buoc: [{ id_dieu: 'vb:37-2026-nd-cp:d:40' }],
      van: tinhVanTay({ tt: 1, ttVanExtra }),
    },
  ];

  const pvtm = [
    {
      id: 'pvtm:er01.ad05',
      ma_vu_viec: 'ER01.AD05',
      trang_thai: pvtmTrangThai,
      ma_hs: ['76041010'],
      van: tinhVanTay({ pv: pvtmTrangThai }),
    },
  ];

  const xuatXuFta = [
    {
      id: 'fta:acfta',
      ma_fta: 'ACFTA',
      van: tinhVanTay({ ftaVanExtra }),
    },
  ];

  return {
    registry: { phien_ban: phienBan, luoc_do_phien_ban: LUOC_DO_PHIEN_BAN, van_ban: vanBan },
    dieuKhoan: { nguyen_van_nguon_a: [{ so_hieu: '37/2026/NĐ-CP', dieu_khoan: dkArr }] },
    hsIndexTheoMa: { ma: hsMa },
    thuTuc: { thu_tuc: thuTuc },
    pvtm: { vu_viec: pvtm },
    xuatXuFta: { hiep_dinh: xuatXuFta },
  };
}

try {
  // 1. Khởi tạo không có bản trước
  const cur0 = mauSnapshot();
  const initRes = dungBangThayDoi({ prevSnapshot: null, curSnapshot: cur0, today: '2027-04-01' });
  t('1. Không có bản trước -> KHOI_TAO_KHONG_CO_BAN_TRUOC, co_thay_doi=false & hợp lệ bang-thay-doi@1',
    initRes.chuan_thay_doi === CHUAN_THAY_DOI
    && initRes.che_do_so_sanh === 'KHOI_TAO_KHONG_CO_BAN_TRUOC'
    && initRes.co_thay_doi === false
    && kiemTraBangThayDoi(initRes).length === 0);

  // 2. So sánh 2 snapshot giống hệt nhau
  const sameRes = dungBangThayDoi({ prevSnapshot: cur0, curSnapshot: mauSnapshot({ phienBan: '2027-04-02' }), today: '2027-04-02' });
  t('2. Hai bản chụp giống hệt nhau -> co_thay_doi=false, thống kê = 0',
    sameRes.che_do_so_sanh === 'SO_SANH_BAN_CHUP'
    && sameRes.co_thay_doi === false
    && sameRes.thong_ke.van_ban_moi === 0
    && sameRes.thong_ke.ma_hs_anh_huong === 0);

  // 3 & 4 & 5 & 6. Full biến động: VB mới, đổi tình trạng, cạnh thay_the, sửa điều, PVTM, FTA, Thủ tục
  const nextSnap = mauSnapshot({
    phienBan: '2027-04-05',
    tinhTrang11: 'HET_HIEU_LUC',
    hetHl11: '2026-12-31',
    co63: true,
    noiDung37: 'Nhãn phụ tiếng Việt (đã sửa đổi).',
    trangThai37: 'DA_SUA_DOI',
    lichSu37: [{ so_hieu_nguon: '99/2027/NĐ-CP' }],
    coCanhThayThe: true,
    hs8517Extra: true,
    pvtmTrangThai: 'GIA_HAN',
    ftaVanExtra: true,
    ttVanExtra: true,
  });
  const diffRes = dungBangThayDoi({ prevSnapshot: cur0, curSnapshot: nextSnap, today: '2027-04-05' });
  const hs8517 = diffRes.ma_hs_anh_huong.find((h) => h.ma_hs === '851762');
  const hs7113 = diffRes.ma_hs_anh_huong.find((h) => h.ma_hs === '71131190');
  const hs7604 = diffRes.ma_hs_anh_huong.find((h) => h.ma_hs === '76041010');
  const dk40 = diffRes.dieu_khoan_bi_sua.find((d) => d.id === 'vb:37-2026-nd-cp:d:40');

  t('3. Phát hiện VB mới (63/2026), đổi tình trạng (11/2018 -> HET_HIEU_LUC) và cạnh thay_the mới',
    diffRes.co_thay_doi === true
    && diffRes.van_ban_moi.some((v) => v.so_hieu === '63/2026/TT-BKHCN')
    && diffRes.doi_tinh_trang.some((d) => d.so_hieu === '11/2018/TT-BTTTT' && d.trang_thai_moi === 'HET_HIEU_LUC')
    && diffRes.canh_quan_he_moi.some((c) => c.loai_quan_he === 'thay_the' && c.ma_hs_anh_huong.includes('851762')));

  t('4. Q2-Đ2: Sửa đổi cấp Điều lan truyền sang cả thủ tục neo id_dieu và mã HS',
    Boolean(dk40)
    && dk40.trang_thai_dieu === 'DA_SUA_DOI'
    && dk40.van_ban_tac_dong === '99/2027/NĐ-CP'
    && dk40.thu_tuc_anh_huong.includes('tt:btttt-cam-cntt-cu')
    && dk40.ma_hs_anh_huong.includes('71131190')
    && Boolean(hs8517?.ly_do.includes('DOI_TINH_TRANG'))
    && Boolean(hs8517?.ly_do.includes('DANH_MUC_HS_DOI'))
    && Boolean(hs7113?.ly_do.includes('SUA_DOI_DIEU')));

  t('5. Phát hiện biến động PVTM, FTA & Thủ tục chuyên ngành',
    diffRes.pvtm_thay_doi.some((p) => p.id === 'pvtm:er01.ad05' && p.loai_bien_dong === 'PVTM_CAP_NHAT')
    && Boolean(hs7604?.pvtm_ids.includes('pvtm:er01.ad05'))
    && diffRes.fta_thay_doi.some((f) => f.ma_fta === 'ACFTA' && f.loai_bien_dong === 'FTA_CAP_NHAT')
    && diffRes.thu_tuc_anh_huong.some((tt) => tt.id === 'tt:btttt-cam-cntt-cu' && tt.ly_do.includes('THU_TUC_CAP_NHAT')));

  // 7. Bộ lọc locBangThayDoi
  const fHs = locBangThayDoi(diffRes, { ma_hs: '85176200' });
  const fBad = locBangThayDoi(diffRes, { ma_hs: 'khong-hop-le' });
  const revDiff = dungBangThayDoi({ prevSnapshot: nextSnap, curSnapshot: cur0, today: '2027-04-06' });
  const fGoBo = locBangThayDoi(revDiff, { ma_hs: '851762', loai_bien_dong: 'VAN_BAN_GO_BO' });
  const fVbMoi = locBangThayDoi(diffRes, { loai_bien_dong: 'VAN_BAN_MOI' });
  const fPvtm = locBangThayDoi(diffRes, { loai_bien_dong: 'PVTM_DOI' });
  const mdVbMoi = dinhDangMarkdownBangThayDoi(fVbMoi);
  const mdPvtm = dinhDangMarkdownBangThayDoi(fPvtm);
  t('6. locBangThayDoi: khớp tiền tố mã HS (85176200 <-> 851762), lọc van_ban_go_bo, chặn mã HS lỗi & Markdown đủ các nhóm',
    !fHs.loi
    && fHs.ma_hs_anh_huong.some((x) => x.ma_hs === '851762')
    && fHs.doi_tinh_trang.some((x) => x.so_hieu === '11/2018/TT-BTTTT')
    && fGoBo.van_ban_go_bo.some((x) => x.so_hieu === '63/2026/TT-BKHCN')
    && fVbMoi.thong_ke?.van_ban_moi === 1
    && mdVbMoi.includes('63/2026/TT-BKHCN')
    && mdPvtm.includes('ER01.AD05')
    && Boolean(fBad.loi)
    && dinhDangMarkdownBangThayDoi(diffRes).includes('bang-thay-doi@1'));

  // 8. Chặn ranh giới / PII nếu có cố tình gài vào object
  const badRes = structuredClone(diffRes);
  badRes.van_ban_moi.push({ so_hieu: 'X', thue_suat: 10 });
  t('7. kiemTraBangThayDoi: chặn trường thuế suất / PII rò rỉ (Q2-Đ5)', kiemTraBangThayDoi(badRes).length > 0);

  // 9. Tích hợp E2E `tools/dung.mjs --prev-dist` & CLI `tools/bang-thay-doi.mjs`
  const mockA = makeTmp('btd-a-');
  const mockB = makeTmp('btd-b-');
  const prevDistDir = makeTmp('btd-prev-dist-');
  const outDistDir = makeTmp('btd-out-dist-');

  for (const r of [mockA, mockB]) {
    mkdirSync(join(r, 'registry', 'van-ban'), { recursive: true });
    for (const f of ['cay-xnk.yaml', 'co-quan.yaml', 'nguon-uy-tin.yaml']) {
      cpSync(join(ROOT, 'registry', f), join(r, 'registry', f));
    }
    writeFileSync(
      join(r, 'registry', 'van-ban', '99-2026-tt-btc.yaml'),
      [
        'so_hieu: 99/2026/TT-BTC',
        'loai: THONG_TU',
        'ten: Văn bản kiểm thử A',
        'co_quan: BTC',
        'ngay_ban_hanh: "2026-10-01"',
        'hieu_luc_tu: "2026-10-15"',
        'tinh_trang: CON_HIEU_LUC',
        'nhanh: [hai-quan/thu-tuc]',
        'nguon: [{ url: "https://congbao.chinhphu.vn/x", truy_cap: "2026-10-16" }]',
        'xac_minh: { muc: NGUON_A, hieu_luc_da_doi_chieu: true, ngay: "2026-10-16" }',
      ].join('\n'),
    );
  }
  writeFileSync(
    join(mockB, 'registry', 'van-ban', '88-2027-tt-btc.yaml'),
    [
      'so_hieu: 88/2027/TT-BTC',
      'loai: THONG_TU',
      'ten: Văn bản mới thay thế 99/2026/TT-BTC',
      'co_quan: BTC',
      'ngay_ban_hanh: "2027-04-02"',
      'hieu_luc_tu: "2027-04-10"',
      'tinh_trang: CON_HIEU_LUC',
      'nhanh: [hai-quan/thu-tuc]',
      'quan_he: { thay_the: ["99/2026/TT-BTC"] }',
      'nguon: [{ url: "https://congbao.chinhphu.vn/y", truy_cap: "2027-04-03" }]',
      'xac_minh: { muc: NGUON_A, hieu_luc_da_doi_chieu: true, ngay: "2027-04-03" }',
    ].join('\n'),
  );

  execFileSync('node', [join(ROOT, 'tools', 'dung.mjs'), '--root', mockA, '--out', prevDistDir], { cwd: ROOT, encoding: 'utf8' });
  execFileSync('node', [join(ROOT, 'tools', 'dung.mjs'), '--root', mockB, '--prev-dist', join(prevDistDir, 'dist'), '--out', outDistDir], { cwd: ROOT, encoding: 'utf8' });

  const btdCli = JSON.parse(
    execFileSync('node', [join(ROOT, 'tools', 'bang-thay-doi.mjs'), '--tu-dist', join(prevDistDir, 'dist'), '--den-dist', join(outDistDir, 'dist'), '--json'], { cwd: ROOT, encoding: 'utf8' }),
  );
  const btdOut = JSON.parse(readFileSync(join(outDistDir, 'dist', 'bang-thay-doi.json'), 'utf8'));
  const manifestOut = JSON.parse(readFileSync(join(outDistDir, 'dist', 'manifest.json'), 'utf8'));
  const shaActual = createHash('sha256').update(readFileSync(join(outDistDir, 'dist', 'bang-thay-doi.json'))).digest('hex');

  t('8. E2E tools/dung.mjs --prev-dist + CLI bang-thay-doi.mjs: sinh bang-thay-doi.json khớp manifest SHA-256 & bắt VB mới + cạnh thay thế',
    docBanChupDist(join(outDistDir, 'dist')) !== null
    && btdOut.che_do_so_sanh === 'SO_SANH_BAN_CHUP'
    && btdOut.van_ban_moi.some((v) => v.so_hieu === '88/2027/TT-BTC')
    && btdOut.canh_quan_he_moi.some((c) => c.loai_quan_he === 'thay_the' && c.tu === '88/2027/TT-BTC' && c.den === '99/2026/TT-BTC')
    && manifestOut.tep['bang-thay-doi.json']?.sha256 === shaActual
    && btdCli.van_ban_moi.some((v) => v.so_hieu === '88/2027/TT-BTC')
    && existsSync(join(outDistDir, 'dist', 'bang-thay-doi.json')));

  // 10. Hồi quy PR #1134: so sánh bản chụp có nhiều đoạn trùng dk.id & so sánh dist/ thật với chính nó -> 0 giả dương
  const realDistSnap = docBanChupDist(join(ROOT, 'dist'));
  if (realDistSnap) {
    const realSelf = dungBangThayDoi({ prevSnapshot: realDistSnap, curSnapshot: realDistSnap });
    t('9. Hồi quy trùng dk.id trên dist/ thật: so sánh dist với chính nó -> co_thay_doi=false, 0 điều giả',
      realSelf.co_thay_doi === false
      && realSelf.dieu_khoan_bi_sua.length === 0
      && realSelf.thu_tuc_anh_huong.length === 0
      && realSelf.ma_hs_anh_huong.length === 0);
  }
} finally {
  for (const d of tmpDirs) {
    try { rmSync(d, { recursive: true, force: true }); } catch {}
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

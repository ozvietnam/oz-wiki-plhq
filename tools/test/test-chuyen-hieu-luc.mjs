// Unit & E2E tests cho công cụ cắt chuyển trạng thái hiệu lực theo ngày (tools/chuyen-hieu-luc.mjs).
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, napSo } from '../lib/registry.mjs';
import { kiemTra } from '../kiem-tra.mjs';
import { apDungChuyenHieuLuc, phanTichChuyenHieuLuc } from '../chuyen-hieu-luc.mjs';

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
  const soHienTai = napSo(ROOT);
  const expectedHet = soHienTai.vanBan
    .filter((d) => d.tinh_trang === 'CON_HIEU_LUC' && d.het_hieu_luc_tu && d.het_hieu_luc_tu <= '2027-01-01')
    .map((d) => d.so_hieu)
    .sort();
  const expectedCon = soHienTai.vanBan
    .filter((d) => d.tinh_trang === 'CHUA_CO_HIEU_LUC' && d.hieu_luc_tu && d.hieu_luc_tu <= '2027-01-01' && (!d.het_hieu_luc_tu || d.het_hieu_luc_tu > '2027-01-01'))
    .map((d) => d.so_hieu)
    .sort();
  const expectedSoatTay = soHienTai.vanBan
    .filter((d) => d.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN' && d.het_hieu_luc_tu && d.het_hieu_luc_tu <= '2027-01-01')
    .map((d) => d.so_hieu)
    .sort();
  const expectedTongTuDong = expectedHet.length + expectedCon.length;

  // 1. Dry-run trên kho thật tại mốc 2027-01-01
  const kq2027 = phanTichChuyenHieuLuc({ root: ROOT, ngay: '2027-01-01' });
  const sangHet = kq2027.chuyen_trang_thai
    .filter((x) => x.trang_thai_moi === 'HET_HIEU_LUC')
    .map((x) => x.so_hieu)
    .sort();
  const sangCon = kq2027.chuyen_trang_thai
    .filter((x) => x.trang_thai_moi === 'CON_HIEU_LUC')
    .map((x) => x.so_hieu)
    .sort();
  const soatTay = kq2027.can_soat_tay.map((x) => x.so_hieu).sort();

  t('dry-run 2027-01-01: nhận diện đúng các VB CON_HIEU_LUC → HET_HIEU_LUC theo expectedHet động',
    JSON.stringify(sangHet) === JSON.stringify(expectedHet)
    && expectedHet.every((soH) => sangHet.includes(soH)),
    JSON.stringify(sangHet));

  t('dry-run 2027-01-01: nhận diện đúng các VB CHUA_CO_HIEU_LUC → CON_HIEU_LUC theo expectedCon động & không chạm nhóm 2027-03-01',
    JSON.stringify(sangCon) === JSON.stringify(expectedCon)
    && expectedCon.every((soH) => sangCon.includes(soH))
    && !sangCon.includes('417/2026/NĐ-CP')
    && !sangCon.includes('11/2026/QH16'),
    JSON.stringify(sangCon));

  t('dry-run 2027-01-01: bảo vệ VB HET_HIEU_LUC_MOT_PHAN vào can_soat_tay theo expectedSoatTay động',
    JSON.stringify(soatTay) === JSON.stringify(expectedSoatTay)
    && kq2027.da_ghi.length === 0,
    JSON.stringify({ soatTay, wikiCount: kq2027.wiki_can_ra_soat.length }));

  // Kiểm thêm mốc 2027-03-01 trên expectedCon động + sandbox cố định 417/2026 & 11/2026
  const kqThang3 = phanTichChuyenHieuLuc({ root: ROOT, ngay: '2027-03-01' });
  const sangConThang3 = kqThang3.chuyen_trang_thai
    .filter((x) => x.trang_thai_moi === 'CON_HIEU_LUC')
    .map((x) => x.so_hieu)
    .sort();
  const expectedConThang3 = soHienTai.vanBan
    .filter((d) => d.tinh_trang === 'CHUA_CO_HIEU_LUC' && d.hieu_luc_tu && d.hieu_luc_tu <= '2027-03-01' && (!d.het_hieu_luc_tu || d.het_hieu_luc_tu > '2027-03-01'))
    .map((d) => d.so_hieu)
    .sort();
  t('dry-run 2027-03-01: nhận diện chính xác nhóm đến hạn 2027-03-01 theo expectedConThang3 động',
    JSON.stringify(sangConThang3) === JSON.stringify(expectedConThang3),
    JSON.stringify(sangConThang3));

  // 2. Test --ghi trong thư mục cô lập tmpdir() với fixture cố định + kiểm chứng bằng tools/kiem-tra.mjs với today = 2027-01-01
  const tmpRepo = makeTmp('oz-chuyen-hl-');
  cpSync(join(ROOT, 'registry'), join(tmpRepo, 'registry'), { recursive: true });
  mkdirSync(join(tmpRepo, 'danh-muc'), { recursive: true });
  // Đảm bảo bộ mẫu kiểm thử trong tmpRepo luôn ở trạng thái tiền chuyển để test không phụ thuộc lịch
  const forcePreTransition = (relPath, fromStatus, toStatus) => {
    const p = join(tmpRepo, relPath);
    const cur = yaml.load(readFileSync(p, 'utf8'), { schema: yaml.CORE_SCHEMA });
    cur.tinh_trang = fromStatus;
    writeFileSync(p, yaml.dump(cur, { lineWidth: -1 }), 'utf8');
    return toStatus;
  };
  forcePreTransition('registry/van-ban/174-2025-nd-cp.yaml', 'CON_HIEU_LUC');
  forcePreTransition('registry/van-ban/154-2026-tt-btc.yaml', 'CHUA_CO_HIEU_LUC');
  forcePreTransition('registry/van-ban/08-2023-tt-bct.yaml', 'HET_HIEU_LUC_MOT_PHAN');
  forcePreTransition('registry/van-ban/12-2018-tt-bct.yaml', 'HET_HIEU_LUC_MOT_PHAN');
  forcePreTransition('registry/van-ban/417-2026-nd-cp.yaml', 'CHUA_CO_HIEU_LUC');
  forcePreTransition('registry/van-ban/11-2026-qh16.yaml', 'CHUA_CO_HIEU_LUC');
  mkdirSync(join(tmpRepo, 'wiki/summary'), { recursive: true });
  writeFileSync(
    join(tmpRepo, 'wiki/summary/test-ra-soat.md'),
    '# Tóm tắt thử nghiệm\n\nÁp dụng 174/2025/NĐ-CP và 154/2026/TT-BTC.\n',
    'utf8',
  );
  const tmpExpectedTongTuDong = napSo(tmpRepo).vanBan.filter((d) =>
    (d.tinh_trang === 'CON_HIEU_LUC' && d.het_hieu_luc_tu && d.het_hieu_luc_tu <= '2027-01-01')
    || (d.tinh_trang === 'CHUA_CO_HIEU_LUC' && d.hieu_luc_tu && d.hieu_luc_tu <= '2027-01-01')
  ).length;

  const applied = apDungChuyenHieuLuc({ root: tmpRepo, ngay: '2027-01-01', ghi: true });
  const tt174 = yaml.load(readFileSync(join(tmpRepo, 'registry/van-ban/174-2025-nd-cp.yaml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
  const tt154 = yaml.load(readFileSync(join(tmpRepo, 'registry/van-ban/154-2026-tt-btc.yaml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
  const tt08 = yaml.load(readFileSync(join(tmpRepo, 'registry/van-ban/08-2023-tt-bct.yaml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
  const tt12 = yaml.load(readFileSync(join(tmpRepo, 'registry/van-ban/12-2018-tt-bct.yaml'), 'utf8'), { schema: yaml.CORE_SCHEMA });

  const ktSauChuyen = kiemTra(napSo(tmpRepo), {
    today: '2027-01-01',
    root: ROOT,
    kiemChinhSachMoTa: false,
    kiemAnhXaAhtn: false,
  });
  const lapLai = phanTichChuyenHieuLuc({ root: tmpRepo, ngay: '2027-01-01' });

  t('--ghi trên tmpdir(): cập nhật đúng toàn bộ YAML đến hạn, giữ nguyên HET_HIEU_LUC_MOT_PHAN, ghi nhận wiki_can_ra_soat, không chạm 2027-03-01, kiemTra(2027-01-01) đạt 0 lỗi 0 cảnh báo & idempotent',
    applied.ghi === true
    && applied.da_ghi.length === tmpExpectedTongTuDong
    && applied.wiki_can_ra_soat.length > 0
    && applied.wiki_can_ra_soat.some((w) => w.file === 'wiki/summary/test-ra-soat.md')
    && !applied.can_soat_tay.some((x) => x.so_hieu === '08/2023/TT-BCT')
    && applied.can_soat_tay.some((x) => x.so_hieu === '12/2018/TT-BCT')
    && !applied.chuyen_trang_thai.some((x) => x.so_hieu === '417/2026/NĐ-CP' || x.so_hieu === '11/2026/QH16')
    && tt174.tinh_trang === 'HET_HIEU_LUC'
    && tt154.tinh_trang === 'CON_HIEU_LUC'
    && tt08.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN'
    && tt12.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN'
    && ktSauChuyen.loi.length === 0
    && ktSauChuyen.canhBao.length === 0
    && lapLai.chuyen_trang_thai.length === 0,
    JSON.stringify({
      daGhi: applied.da_ghi.length,
      wikiCanRaSoat: applied.wiki_can_ra_soat,
      canSoatTay: applied.can_soat_tay.map((x) => x.so_hieu),
      loi: ktSauChuyen.loi,
      canhBao: ktSauChuyen.canhBao,
      lapLai: lapLai.chuyen_trang_thai.length,
    }));

  const appliedThang3 = apDungChuyenHieuLuc({ root: tmpRepo, ngay: '2027-03-01', ghi: true });
  const tt417 = yaml.load(readFileSync(join(tmpRepo, 'registry/van-ban/417-2026-nd-cp.yaml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
  const tt11 = yaml.load(readFileSync(join(tmpRepo, 'registry/van-ban/11-2026-qh16.yaml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
  const ktThang3 = kiemTra(napSo(tmpRepo), {
    today: '2027-03-01',
    root: ROOT,
    kiemChinhSachMoTa: false,
    kiemAnhXaAhtn: false,
  });
  t('--ghi 2027-03-01 trên tmpRepo: chuyển 417/2026/NĐ-CP & 11/2026/QH16 sang CON_HIEU_LUC và kiemTra(2027-03-01) đạt 0 lỗi 0 cảnh báo',
    appliedThang3.ghi === true
    && tt417.tinh_trang === 'CON_HIEU_LUC'
    && tt11.tinh_trang === 'CON_HIEU_LUC'
    && ktThang3.loi.length === 0
    && ktThang3.canhBao.length === 0,
    JSON.stringify({
      tt417: tt417.tinh_trang,
      tt11: tt11.tinh_trang,
      loi: ktThang3.loi,
      canhBao: ktThang3.canhBao,
    }));

  // 3. Test thêm edge case CHUA_CO_HIEU_LUC vừa chạm hieu_luc_tu vừa chạm het_hieu_luc_tu -> thẳng HET_HIEU_LUC
  const tmpEdge = makeTmp('oz-chuyen-hl-edge-');
  cpSync(join(ROOT, 'registry/cay-xnk.yaml'), join(tmpEdge, 'registry/cay-xnk.yaml'));
  cpSync(join(ROOT, 'registry/co-quan.yaml'), join(tmpEdge, 'registry/co-quan.yaml'));
  cpSync(join(ROOT, 'registry/nguon-uy-tin.yaml'), join(tmpEdge, 'registry/nguon-uy-tin.yaml'));
  mkdirSync(join(tmpEdge, 'registry/van-ban'), { recursive: true });
  writeFileSync(join(tmpEdge, 'registry/van-ban/999-2026-nd-cp.yaml'), [
    'so_hieu: 999/2026/NĐ-CP',
    'loai: NGHI_DINH',
    'ten: Văn bản thử nghiệm hết hạn đồng thời',
    'co_quan: CP',
    "ngay_ban_hanh: '2026-11-01'",
    "hieu_luc_tu: '2026-12-01'",
    "het_hieu_luc_tu: '2026-12-31'",
    'tinh_trang: CHUA_CO_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
  ].join('\n'));
  const edgeRes = phanTichChuyenHieuLuc({ root: tmpEdge, ngay: '2027-01-01' });
  t('edge case: CHUA_CO_HIEU_LUC có cả hieu_luc_tu & het_hieu_luc_tu <= ngay chuyển thẳng HET_HIEU_LUC',
    edgeRes.chuyen_trang_thai.length === 1 && edgeRes.chuyen_trang_thai[0].trang_thai_moi === 'HET_HIEU_LUC');

  // 4. Test CLI --help, --json và ngày sai định dạng
  const cliHelp = execFileSync(process.execPath, [join(ROOT, 'tools/chuyen-hieu-luc.mjs'), '--help'], { encoding: 'utf8' });
  const cliJson = JSON.parse(execFileSync(process.execPath, [join(ROOT, 'tools/chuyen-hieu-luc.mjs'), '--ngay', '2027-01-01', '--json'], { encoding: 'utf8' }));
  const cliBadDate = spawnSync(process.execPath, [join(ROOT, 'tools/chuyen-hieu-luc.mjs'), '--ngay', '2027-13-45'], { encoding: 'utf8' });

  t('CLI: --help (exit 0), --json xuất cấu trúc hợp lệ & chặn ngày không hợp lệ (exit != 0)',
    cliHelp.includes('--ngay YYYY-MM-DD')
    && cliJson.ghi === false
    && cliJson.thong_ke?.tong_tu_dong === expectedTongTuDong
    && cliBadDate.status !== 0
    && cliBadDate.stderr.includes('LỖI'),
    JSON.stringify({ status: cliBadDate.status, tongTuDong: cliJson.thong_ke?.tong_tu_dong }));
} finally {
  for (const d of tmpDirs) {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch { /* ignore */ }
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

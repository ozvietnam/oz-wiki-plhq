// Unit & CLI tests cho công cụ canh hiệu lực hằng ngày (tools/canh-hieu-luc.mjs).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, napSo } from '../lib/registry.mjs';
import { baoCaoCanhHieuLuc, dinhDangMarkdownCanhHieuLuc } from '../canh-hieu-luc.mjs';
import { chayTestDienTapNgayG } from './test-dien-tap-ngay-g.mjs';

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
  const nonTbDocs = soHienTai.vanBan.filter((d) => !/(?:^|\/)TB-(?:TCHQ|CHQ)(?:\/|$)/i.test(String(d.so_hieu || '')));
  const expectedCoKhanNov26 = nonTbDocs
    .filter((d) => d.tinh_trang === 'CHUA_CO_HIEU_LUC' && d.hieu_luc_tu && d.hieu_luc_tu > '2026-11-26' && d.hieu_luc_tu <= '2026-12-26')
    .map((d) => d.so_hieu)
    .sort();
  const expectedJan01TuDongCount = nonTbDocs.filter((d) =>
    (d.tinh_trang === 'CON_HIEU_LUC' && d.het_hieu_luc_tu && d.het_hieu_luc_tu <= '2027-01-01')
    || (d.tinh_trang === 'CHUA_CO_HIEU_LUC' && d.hieu_luc_tu && d.hieu_luc_tu <= '2027-01-01')
  ).length;
  const expectedJan01SoatTayCount = nonTbDocs.filter((d) =>
    d.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN' && d.het_hieu_luc_tu && d.het_hieu_luc_tu <= '2027-01-01'
  ).length;

  // 1. Mốc 2026-11-26: chưa đến ngày cắt chuyển khi kiểm đối chiếu danh sách động trên ROOT
  const kqNov26 = baoCaoCanhHieuLuc({ root: ROOT, ngay: '2026-11-26' });
  const hetSomNov26 = kqNov26.sap_het_hieu_luc_som.map((x) => x.so_hieu);
  const coSomNov26 = kqNov26.sap_co_hieu_luc_som.map((x) => x.so_hieu);
  const coKhanNov26 = kqNov26.sap_co_hieu_luc_khan.map((x) => x.so_hieu).sort();

  t('2026-11-26: can_mo_pr === false và khớp chính xác expectedCoKhanNov26 động trên kho thật',
    kqNov26.can_mo_pr === false
    && kqNov26.cat_chuyen.chuyen_trang_thai.length === 0
    && kqNov26.cat_chuyen.can_soat_tay.length === 0
    && kqNov26.sap_het_hieu_luc_khan.length === 0
    && JSON.stringify(coKhanNov26) === JSON.stringify(expectedCoKhanNov26)
    && (!expectedCoKhanNov26.includes('1828/QĐ-CHQ') || coKhanNov26.includes('1828/QĐ-CHQ')),
    JSON.stringify(kqNov26.thong_ke));

  t('2026-11-26: sap_het_hieu_luc_som & sap_co_hieu_luc_som giữ đúng biên 31..60 ngày trên kho thật',
    kqNov26.sap_het_hieu_luc_som.every((x) => x.con_lai_ngay > 30 && x.con_lai_ngay <= 60)
    && kqNov26.sap_co_hieu_luc_som.every((x) => x.con_lai_ngay > 30 && x.con_lai_ngay <= 60)
    && (!hetSomNov26.includes('174/2025/NĐ-CP')
      || kqNov26.sap_het_hieu_luc_som.find((x) => x.so_hieu === '174/2025/NĐ-CP')?.con_lai_ngay === 35)
    && (!coSomNov26.includes('154/2026/TT-BTC')
      || kqNov26.sap_co_hieu_luc_som.find((x) => x.so_hieu === '154/2026/TT-BTC')?.con_lai_ngay === 36),
    JSON.stringify({ hetSomNov26, coSomNov26 }));

  // 2. Mốc 2026-12-05: nhóm khẩn <=30d khớp ngưỡng và đồng bộ cờ can_canh_bao_issue
  const kqDec05 = baoCaoCanhHieuLuc({ root: ROOT, ngay: '2026-12-05' });
  const hetKhanDec05 = kqDec05.sap_het_hieu_luc_khan.map((x) => x.so_hieu);
  const coKhanDec05 = kqDec05.sap_co_hieu_luc_khan.map((x) => x.so_hieu);
  const coCanhBaoDec05 = hetKhanDec05.length > 0
    || coKhanDec05.length > 0
    || kqDec05.cat_chuyen.can_soat_tay.length > 0
    || (kqDec05.san_hieu_luc?.lam_duoc?.length || 0) > 0
    || (kqDec05.san_hieu_luc?.chan_het_han?.length || 0) > 0;

  t('2026-12-05: sap_het_hieu_luc_khan & sap_co_hieu_luc_khan đúng ngưỡng <=30d và khớp cờ can_canh_bao_issue',
    kqDec05.can_mo_pr === false
    && kqDec05.can_canh_bao_issue === coCanhBaoDec05
    && kqDec05.sap_het_hieu_luc_khan.every((x) => x.con_lai_ngay > 0 && x.con_lai_ngay <= 30)
    && kqDec05.sap_co_hieu_luc_khan.every((x) => x.con_lai_ngay > 0 && x.con_lai_ngay <= 30),
    JSON.stringify({ hetKhanDec05, coKhanDec05, flag: kqDec05.can_canh_bao_issue }));

  // 3. Mốc 2027-01-01: ngày cắt chuyển G khớp đúng danh sách động trên ROOT
  const kqJan01 = baoCaoCanhHieuLuc({ root: ROOT, ngay: '2027-01-01' });
  t('2027-01-01: can_mo_pr === (expectedJan01TuDongCount > 0) và khớp chính xác đếm động trên ROOT',
    kqJan01.can_mo_pr === (expectedJan01TuDongCount > 0)
    && kqJan01.cat_chuyen.chuyen_trang_thai.length === expectedJan01TuDongCount
    && kqJan01.cat_chuyen.can_soat_tay.length === expectedJan01SoatTayCount,
    JSON.stringify(kqJan01.thong_ke));

  // 4. Sandbox cô lập bất biến theo lịch: kiểm tra đủ khẩn <=30d, sớm 31..60d, loại TB-TCHQ và CLI --markdown
  const tmpIso = makeTmp('oz-canh-hl-iso-');
  cpSync(join(ROOT, 'registry/cay-xnk.yaml'), join(tmpIso, 'registry/cay-xnk.yaml'));
  cpSync(join(ROOT, 'registry/co-quan.yaml'), join(tmpIso, 'registry/co-quan.yaml'));
  cpSync(join(ROOT, 'registry/nguon-uy-tin.yaml'), join(tmpIso, 'registry/nguon-uy-tin.yaml'));
  mkdirSync(join(tmpIso, 'registry/van-ban'), { recursive: true });
  writeFileSync(join(tmpIso, 'registry/van-ban/9999-tb-tchq.yaml'), [
    'so_hieu: 9999/TB-TCHQ',
    'loai: THONG_BAO',
    'ten: Thông báo cá biệt thử nghiệm',
    'co_quan: TCHQ',
    "ngay_ban_hanh: '2025-01-01'",
    "hieu_luc_tu: '2025-01-01'",
    "het_hieu_luc_tu: '2026-12-15'",
    'tinh_trang: CON_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
  ].join('\n'));
  writeFileSync(join(tmpIso, 'registry/van-ban/888-2026-nd-cp.yaml'), [
    'so_hieu: 888/2026/NĐ-CP',
    'loai: NGHI_DINH',
    'ten: Nghị định thử nghiệm sắp hết hạn',
    'co_quan: CP',
    "ngay_ban_hanh: '2026-01-01'",
    "hieu_luc_tu: '2026-02-01'",
    "het_hieu_luc_tu: '2026-12-15'",
    'tinh_trang: CON_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
  ].join('\n'));
  writeFileSync(join(tmpIso, 'registry/van-ban/777-2026-tt-btc.yaml'), [
    'so_hieu: 777/2026/TT-BTC',
    'loai: THONG_TU',
    'ten: Thông tư thử nghiệm sắp có hiệu lực',
    'co_quan: BTC',
    "ngay_ban_hanh: '2026-10-15'",
    "hieu_luc_tu: '2027-01-01'",
    'tinh_trang: CHUA_CO_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
  ].join('\n'));
  writeFileSync(join(tmpIso, 'registry/van-ban/666-2026-tt-bct.yaml'), [
    'so_hieu: 666/2026/TT-BCT',
    'loai: THONG_TU',
    'ten: Thông tư thử nghiệm sắp có hiệu lực khẩn',
    'co_quan: BCT',
    "ngay_ban_hanh: '2026-11-01'",
    "hieu_luc_tu: '2026-12-15'",
    'tinh_trang: CHUA_CO_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
  ].join('\n'));
  writeFileSync(join(tmpIso, 'registry/van-ban/555-2025-nd-cp.yaml'), [
    'so_hieu: 555/2025/NĐ-CP',
    'loai: NGHI_DINH',
    'ten: Nghị định thử nghiệm sắp hết hiệu lực sớm',
    'co_quan: CP',
    "ngay_ban_hanh: '2025-01-01'",
    "hieu_luc_tu: '2025-02-01'",
    "het_hieu_luc_tu: '2027-01-15'",
    'tinh_trang: CON_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
  ].join('\n'));
  writeFileSync(join(tmpIso, 'registry/van-ban/444-2024-tt-bct.yaml'), [
    'so_hieu: 444/2024/TT-BCT',
    'loai: THONG_TU',
    'ten: Thông tư hết hiệu lực một phần cần soát tay',
    'co_quan: BCT',
    "ngay_ban_hanh: '2024-01-01'",
    "hieu_luc_tu: '2024-02-01'",
    "het_hieu_luc_tu: '2026-12-15'",
    'tinh_trang: HET_HIEU_LUC_MOT_PHAN',
    'nhanh:',
    '  - hai-quan/thu-tuc',
  ].join('\n'));
  mkdirSync(join(tmpIso, 'wiki/concepts'), { recursive: true });
  writeFileSync(
    join(tmpIso, 'wiki/concepts/thu-nghiem-canh-hl.md'),
    '# Khái niệm thử nghiệm\n\nÁp dụng 888/2026/NĐ-CP và 666/2026/TT-BCT.\n',
    'utf8',
  );

  const isoRes = baoCaoCanhHieuLuc({ root: tmpIso, ngay: '2026-12-01' });
  const itemIso = isoRes.sap_het_hieu_luc_khan.find((x) => x.so_hieu === '888/2026/NĐ-CP');
  const itemCoKhanIso = isoRes.sap_co_hieu_luc_khan[0];
  const itemHetSomIso = isoRes.sap_het_hieu_luc_som[0];
  const itemSomIso = isoRes.sap_co_hieu_luc_som[0];
  const mdIso = dinhDangMarkdownCanhHieuLuc(isoRes);

  t('sandbox bất biến lịch (2026-12-01): tách đúng cả 4 giỏ khẩn <=30d / sớm 31..60d, loại TB-TCHQ & xuất markdown hợp lệ',
    isoRes.can_mo_pr === false
    && isoRes.can_canh_bao_issue === true
    && isoRes.sap_het_hieu_luc_khan.length === 2
    && isoRes.sap_het_hieu_luc_khan.some((x) => x.so_hieu === '444/2024/TT-BCT' && x.con_lai_ngay === 14)
    && isoRes.sap_co_hieu_luc_khan.length === 1
    && isoRes.sap_het_hieu_luc_som.length === 1
    && isoRes.sap_co_hieu_luc_som.length === 1
    && Boolean(itemIso)
    && itemIso.slug === '888-2026-nd-cp'
    && itemIso.file === 'registry/van-ban/888-2026-nd-cp.yaml'
    && itemIso.tinh_trang === 'CON_HIEU_LUC'
    && itemIso.ngay_moc === '2026-12-15'
    && itemIso.con_lai_ngay === 14
    && itemCoKhanIso.so_hieu === '666/2026/TT-BCT'
    && itemCoKhanIso.con_lai_ngay === 14
    && itemHetSomIso.so_hieu === '555/2025/NĐ-CP'
    && itemHetSomIso.con_lai_ngay === 45
    && itemSomIso.so_hieu === '777/2026/TT-BTC'
    && itemSomIso.con_lai_ngay === 31
    && Array.isArray(itemIso.nhanh)
    && itemIso.nhanh.includes('hai-quan/thu-tuc')
    && mdIso.includes('# Báo cáo canh hiệu lực — 2026-12-01')
    && mdIso.includes('888/2026/NĐ-CP')
    && mdIso.includes('666/2026/TT-BCT')
    && mdIso.includes('555/2025/NĐ-CP')
    && !mdIso.includes('9999/TB-TCHQ'),
    JSON.stringify({
      hetKhan: isoRes.sap_het_hieu_luc_khan,
      coKhan: isoRes.sap_co_hieu_luc_khan,
      hetSom: isoRes.sap_het_hieu_luc_som,
      coSom: isoRes.sap_co_hieu_luc_som,
    }));

  const isoCutRes = baoCaoCanhHieuLuc({ root: tmpIso, ngay: '2026-12-15' });
  t('sandbox bất biến lịch (2026-12-15): can_mo_pr === true, can_canh_bao_issue === true, gom đủ can_soat_tay & wiki_can_ra_soat',
    isoCutRes.can_mo_pr === true
    && isoCutRes.can_canh_bao_issue === true
    && isoCutRes.cat_chuyen.chuyen_trang_thai.some((x) => x.so_hieu === '888/2026/NĐ-CP')
    && isoCutRes.cat_chuyen.chuyen_trang_thai.some((x) => x.so_hieu === '666/2026/TT-BCT')
    && isoCutRes.cat_chuyen.can_soat_tay.some((x) => x.so_hieu === '444/2024/TT-BCT')
    && isoCutRes.cat_chuyen.wiki_can_ra_soat.some((w) => w.file === 'wiki/concepts/thu-nghiem-canh-hl.md'),
    JSON.stringify(isoCutRes.cat_chuyen));

  // 5. CLI --json, --markdown <tmp>, --help và ngày sai định dạng
  const tmpOutDir = makeTmp('oz-canh-hl-cli-');
  const mdOutPath = join(tmpOutDir, 'bao-cao-canh.md');
  const cliScript = join(ROOT, 'tools/canh-hieu-luc.mjs');

  const cliHelp = execFileSync(process.execPath, [cliScript, '--help'], { encoding: 'utf8' });
  const cliJson = JSON.parse(execFileSync(process.execPath, [cliScript, '--ngay', '2027-01-01', '--json'], { encoding: 'utf8' }));
  execFileSync(process.execPath, [cliScript, '--root', tmpIso, '--ngay', '2026-12-01', '--markdown', mdOutPath], { encoding: 'utf8' });
  const mdFileContent = existsSync(mdOutPath) ? readFileSync(mdOutPath, 'utf8') : '';
  const cliBadDate = spawnSync(process.execPath, [cliScript, '--ngay', '2026-02-30'], { encoding: 'utf8' });

  t('CLI: --help, --json, --markdown <tmp> và chặn ngày không hợp lệ',
    cliHelp.includes('--markdown <file>')
    && cliJson.ngay === '2027-01-01'
    && cliJson.can_mo_pr === (expectedJan01TuDongCount > 0)
    && cliJson.cat_chuyen?.chuyen_trang_thai?.length === expectedJan01TuDongCount
    && mdFileContent.includes('# Báo cáo canh hiệu lực — 2026-12-01')
    && mdFileContent.includes('888/2026/NĐ-CP')
    && cliBadDate.status !== 0
    && cliBadDate.stderr.includes('LỖI'),
    JSON.stringify({ badStatus: cliBadDate.status, mdLen: mdFileContent.length }));
} finally {
  for (const d of tmpDirs) {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch { /* ignore */ }
  }
}

const dtRes = chayTestDienTapNgayG();
pass += dtRes.pass;
fail += dtRes.fail;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// Unit & E2E tests cho công cụ gắn nguồn bậc A TB-TCHQ từ LV313 (tools/gan-nguon-tb-tchq-lv313.mjs).
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, napSo } from '../lib/registry.mjs';
import { kiemTra } from '../kiem-tra.mjs';
import {
  chuanBaseSoHieu,
  chuanHoaUrl,
  chuanNgayIso,
  ganNguonTbTchqLv313,
  parseCsv,
  tachKhoaRegistry,
  xayChiMucLv313,
} from '../gan-nguon-tb-tchq-lv313.mjs';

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
  // 1. parseCsv: hỗ trợ BOM, CRLF, dấu ngoặc kép thoát ("") và dấu phẩy trong ngoặc kép
  const csvSample = '\uFEFFstt,so_hieu,ngay_ban_hanh,noi_dung_tom_tat,ma_noi_bo,linh_vuc,loai_van_ban,ngay_hieu_luc,pdf_url_primary,url_chi_tiet,nam\r\n'
    + '1,1005/TB-TCHQ,27/02/2025,"Mặt hàng ""Dầu bôi trơn"", mã số 2710.19.89, dùng trong công nghiệp",99307,313,19,null,https://files.customs.gov.vn/a.pdf,https://www.customs.gov.vn/index.jsp?pageId=3&id=99307&cid=1294,2025\r\n';
  const parsed = parseCsv(csvSample);
  t('parseCsv: tách đúng trường có dấu phẩy và dấu ngoặc kép thoát ("")',
    parsed.length === 1
    && parsed[0].so_hieu === '1005/TB-TCHQ'
    && parsed[0].noi_dung_tom_tat === 'Mặt hàng "Dầu bôi trơn", mã số 2710.19.89, dùng trong công nghiệp'
    && parsed[0].ma_noi_bo === '99307',
    JSON.stringify(parsed));

  // 2. chuanHoaUrl: cắt tiền tố lặp và loại URL rỗng/lỗi
  t('chuanHoaUrl: sửa URL bị lặp tiền tố files.customs.gov.vnhttps://...',
    chuanHoaUrl('https://files.customs.gov.vnhttps://files.customs.gov.vn/CustomsCMS/TONG_CUC/2026/4/10/VB_15043 (1).pdf', {
      requireHostSuffix: 'files.customs.gov.vn',
      requirePathPrefix: true,
    }) === 'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2026/4/10/VB_15043%20(1).pdf');

  t('chuanHoaUrl: loại bỏ null, rỗng, domain trần và URL sai host',
    chuanHoaUrl('null') === null
    && chuanHoaUrl('') === null
    && chuanHoaUrl('https://files.customs.gov.vn/', { requireHostSuffix: 'files.customs.gov.vn', requirePathPrefix: true }) === null
    && chuanHoaUrl('https://evil.example.com/a.pdf', { requireHostSuffix: 'files.customs.gov.vn' }) === null
    && chuanHoaUrl('https://www.customs.gov.vn/foohttps://bar.com') === null);

  // 3. chuanBaseSoHieu & tachKhoaRegistry & chuanNgayIso
  t('chuanBaseSoHieu & tachKhoaRegistry: chuẩn hoá số hiệu có số 0 đầu và tách đúng năm',
    chuanBaseSoHieu('08/TB-TCHQ') === '8/TB-TCHQ'
    && chuanBaseSoHieu('1005/tb-chq/2025') === '1005/TB-CHQ'
    && chuanBaseSoHieu('1008/TB-KĐ3') === null
    && tachKhoaRegistry('08/TB-TCHQ/2020', '2020-01-01')?.key === '8/TB-TCHQ|2020'
    && tachKhoaRegistry('1005/TB-TCHQ', '2025-02-27')?.key === '1005/TB-TCHQ|2025'
    && chuanNgayIso('9/1/2026') === '2026-01-09'
    && chuanNgayIso('null') === null);

  // 4. xayChiMucLv313: khoá nghiêm ngặt theo (base_so_hieu, nam) + phát hiện xung đột khác id
  const idxRes = xayChiMucLv313([
    {
      sourceFile: 'a.csv',
      rows: [
        // Hợp lệ 2024
        {
          so_hieu: '8/TB-TCHQ',
          ngay_ban_hanh: '15/05/2024',
          noi_dung_tom_tat: 'Kết quả phân loại mặt hàng van bi; 8481.80.99',
          ma_noi_bo: '90001',
          linh_vuc: '313',
          loai_van_ban: '19',
          ngay_hieu_luc: 'null',
          pdf_url_primary: 'https://files.customs.gov.vnhttps://files.customs.gov.vn/CustomsCMS/2024/VB_8.pdf',
          url_chi_tiet: 'https://www.customs.gov.vn/index.jsp?pageId=3&id=90001&cid=1294',
          nam: '2024',
        },
        // Cùng số 8/TB-TCHQ nhưng năm 2023 -> không được gộp chung với 2024
        {
          so_hieu: '8/TB-TCHQ',
          ngay_ban_hanh: '10/01/2023',
          noi_dung_tom_tat: 'Kết quả phân loại mặt hàng năm 2023; 3926.90.99',
          ma_noi_bo: '80001',
          linh_vuc: '313',
          loai_van_ban: '19',
          ngay_hieu_luc: 'null',
          pdf_url_primary: 'https://files.customs.gov.vn/CustomsCMS/2023/VB_8.pdf',
          url_chi_tiet: 'https://www.customs.gov.vn/index.jsp?pageId=3&id=80001&cid=1294',
          nam: '2023',
        },
        // Xung đột khác id cùng (547/TB-TCHQ, 2022)
        {
          so_hieu: '547/TB-TCHQ',
          ngay_ban_hanh: '22/02/2022',
          noi_dung_tom_tat: 'Về kết quả xác định trước mã số',
          ma_noi_bo: '77195',
          linh_vuc: '313',
          loai_van_ban: '19',
          ngay_hieu_luc: 'null',
          pdf_url_primary: '',
          url_chi_tiet: 'https://www.customs.gov.vn/index.jsp?pageId=3&id=77195&cid=1294',
          nam: '2022',
        },
        {
          so_hieu: '547/TB-TCHQ',
          ngay_ban_hanh: '09/08/2022',
          noi_dung_tom_tat: 'Về kết quả phân tích kèm mã số hàng hóa xuất khẩu, nhập khẩu',
          ma_noi_bo: '80067',
          linh_vuc: '313',
          loai_van_ban: '19',
          ngay_hieu_luc: 'null',
          pdf_url_primary: '',
          url_chi_tiet: 'https://www.customs.gov.vn/index.jsp?pageId=3&id=80067&cid=1294',
          nam: '2022',
        },
        // Thông báo hành chính linh_vuc=305 -> phải bị loại
        {
          so_hieu: '22660/TB-CHQ',
          ngay_ban_hanh: '07/10/2026',
          noi_dung_tom_tat: 'Thông báo phát hành ấn chỉ bán thu tiền',
          ma_noi_bo: '106313',
          linh_vuc: '305',
          loai_van_ban: '19',
          ngay_hieu_luc: 'null',
          pdf_url_primary: '',
          url_chi_tiet: 'https://www.customs.gov.vn/index.jsp?pageId=3&id=106313&cid=1294',
          nam: '2026',
        },
      ],
    },
    {
      // Trùng id 90001 ở tệp CSV thứ 2 -> gộp sạch, không coi là xung đột
      sourceFile: 'b.csv',
      rows: [
        {
          so_hieu: '08/TB-TCHQ',
          ngay_ban_hanh: '15/05/2024',
          noi_dung_tom_tat: 'Kết quả phân loại mặt hàng van bi; 8481.80.99',
          ma_noi_bo: '90001',
          linh_vuc: '313',
          loai_van_ban: '19',
          ngay_hieu_luc: 'null',
          pdf_url_primary: 'https://files.customs.gov.vn/CustomsCMS/2024/VB_8.pdf',
          url_chi_tiet: 'https://www.customs.gov.vn/index.jsp?pageId=3&id=90001&cid=1294',
          nam: '2024',
        },
      ],
    },
  ]);

  t('xayChiMucLv313: tách riêng đúng năm, gộp bản trùng id, phát hiện xung đột khác id, loại ấn chỉ 305',
    idxRes.index.has('8/TB-TCHQ|2024')
    && idxRes.index.has('8/TB-TCHQ|2023')
    && idxRes.index.get('8/TB-TCHQ|2024').ma_noi_bo === '90001'
    && idxRes.index.get('8/TB-TCHQ|2023').ma_noi_bo === '80001'
    && !idxRes.index.has('547/TB-TCHQ|2022')
    && !idxRes.index.has('22660/TB-CHQ|2026')
    && idxRes.xungDot.some((x) => x.key === '547/TB-TCHQ|2022'),
    JSON.stringify(idxRes.thongKe));

  // 5. E2E trong tmpdir(): dry-run, write, kiểm tra hợp lệ với kiem-tra.mjs, và tính luỹ đẳng
  const tmpRepo = makeTmp('oz-lv313-');
  mkdirSync(join(tmpRepo, 'registry', 'van-ban'), { recursive: true });
  mkdirSync(join(tmpRepo, 'data', 'customs', 'processed'), { recursive: true });
  cpSync(join(ROOT, 'registry', 'cay-xnk.yaml'), join(tmpRepo, 'registry', 'cay-xnk.yaml'));
  cpSync(join(ROOT, 'registry', 'co-quan.yaml'), join(tmpRepo, 'registry', 'co-quan.yaml'));
  cpSync(join(ROOT, 'registry', 'nguon-uy-tin.yaml'), join(tmpRepo, 'registry', 'nguon-uy-tin.yaml'));

  const csvHeader = 'stt,so_hieu,ngay_ban_hanh,co_quan_ban_hanh,noi_dung_tom_tat,ma_noi_bo,linh_vuc,loai_van_ban,chuyen_trang,nguoi_ky,ngay_hieu_luc,pdf_url_primary,pdf_attachments,url_chi_tiet,nam,nam_thang,crawled_at\n';
  writeFileSync(
    join(tmpRepo, 'data', 'customs', 'processed', 'all-LV313.csv'),
    csvHeader
      + '1,08/TB-TCHQ,15/05/2024,Tổng cục Hải quan,"Kết quả phân loại, van bi 8481.80.99",90001,313,19,TONG_CUC,null,20/05/2024,https://files.customs.gov.vnhttps://files.customs.gov.vn/CustomsCMS/2024/VB_08.pdf,[],https://www.customs.gov.vn/index.jsp?pageId=3&id=90001&cid=1294,2024,05/2024,2026-10-09T00:00:00Z\n'
      + '2,547/TB-TCHQ,22/02/2022,Tổng cục Hải quan,Xác định trước mã số,77195,313,19,TONG_CUC,null,null,https://files.customs.gov.vn/a.pdf,[],https://www.customs.gov.vn/index.jsp?pageId=3&id=77195&cid=1294,2022,02/2022,2026-10-09T00:00:00Z\n'
      + '3,547/TB-TCHQ,09/08/2022,Tổng cục Hải quan,Kết quả phân tích phân loại,80067,313,19,TONG_CUC,null,null,https://files.customs.gov.vn/b.pdf,[],https://www.customs.gov.vn/index.jsp?pageId=3&id=80067&cid=1294,2022,08/2022,2026-10-09T00:00:00Z\n',
  );
  writeFileSync(join(tmpRepo, 'data', 'customs', 'processed', 'all-1990-2026.csv'), csvHeader);

  // Stub khớp (2024)
  writeFileSync(join(tmpRepo, 'registry', 'van-ban', '08-tb-tchq-2024.yaml'), `# Sổ đăng ký văn bản — tự động từ tracuuhs.com
so_hieu: 08/TB-TCHQ/2024
loai: THONG_BAO
ten: Phân loại mã HS theo tracuuhs.com (8481.80.99)
co_quan: TCHQ
ngay_ban_hanh: '2024-01-01'
hieu_luc_tu: '2024-01-01'
tinh_trang: CHUA_XAC_MINH
nhanh:
  - phan-loai-hs
xac_minh:
  muc: NGUON_B
  pham_vi: 'HS code lấy từ tracuuhs.com — TB-TCHQ 08/2024'
  hieu_luc_da_doi_chieu: false
  ngay: '2026-10-10'
  boi: hermes-agent@ozvietnam
nguon:
  - url: https://www.tracuuhs.com/tin-tuc/tchq-08-2024
    truy_cap: '2026-02-25'
toan_van: chua_co
`);

  // Cùng số 08/TB-TCHQ nhưng năm 2023 -> không được ghép nhầm sang dòng 2024
  writeFileSync(join(tmpRepo, 'registry', 'van-ban', '08-tb-tchq-2023.yaml'), `# Sổ đăng ký văn bản — tự động từ tracuuhs.com
so_hieu: 08/TB-TCHQ/2023
loai: THONG_BAO
ten: Phân loại mã HS theo tracuuhs.com (3926.90.99)
co_quan: TCHQ
ngay_ban_hanh: '2023-01-01'
hieu_luc_tu: '2023-01-01'
tinh_trang: CHUA_XAC_MINH
nhanh:
  - phan-loai-hs
xac_minh:
  muc: NGUON_B
  pham_vi: 'HS code lấy từ tracuuhs.com — TB-TCHQ 08/2023'
  hieu_luc_da_doi_chieu: false
  ngay: '2026-10-10'
  boi: hermes-agent@ozvietnam
nguon:
  - url: https://www.tracuuhs.com/tin-tuc/tchq-08-2023
    truy_cap: '2026-02-25'
toan_van: chua_co
`);

  // Bản xung đột 547/2022 -> phải bỏ qua an toàn
  writeFileSync(join(tmpRepo, 'registry', 'van-ban', '547-tb-tchq-2022.yaml'), `# Sổ đăng ký văn bản — tự động từ tracuuhs.com
so_hieu: 547/TB-TCHQ/2022
loai: THONG_BAO
ten: Phân loại mã HS theo tracuuhs.com (3824.99.99)
co_quan: TCHQ
ngay_ban_hanh: '2022-01-01'
hieu_luc_tu: '2022-01-01'
tinh_trang: CHUA_XAC_MINH
nhanh:
  - phan-loai-hs
xac_minh:
  muc: NGUON_B
  pham_vi: 'HS code lấy từ tracuuhs.com — TB-TCHQ 547/2022'
  hieu_luc_da_doi_chieu: false
  ngay: '2026-10-10'
  boi: hermes-agent@ozvietnam
nguon:
  - url: https://www.tracuuhs.com/tin-tuc/tchq-547-2022
    truy_cap: '2026-02-25'
toan_van: chua_co
`);

  // Dry-run CLI không được sửa tệp trên đĩa
  const truoc08 = readFileSync(join(tmpRepo, 'registry', 'van-ban', '08-tb-tchq-2024.yaml'), 'utf8');
  const dryStdout = execFileSync(process.execPath, [
    join(ROOT, 'tools', 'gan-nguon-tb-tchq-lv313.mjs'),
    '--dry-run', '--json', '--root', tmpRepo,
  ], { encoding: 'utf8' });
  const dryJson = JSON.parse(dryStdout);
  const sauDry08 = readFileSync(join(tmpRepo, 'registry', 'van-ban', '08-tb-tchq-2024.yaml'), 'utf8');

  t('E2E --dry-run: nhận diện đúng 1 cập nhật, 1 bỏ qua xung đột, 1 không khớp khác năm, không sửa đĩa',
    dryJson.che_do === 'dry-run'
    && dryJson.da_cap_nhat === 1
    && dryJson.bo_qua_xung_dot === 1
    && dryJson.khong_khop === 1
    && truoc08 === sauDry08,
    dryStdout);

  // Chạy --write CLI
  const writeStdout = execFileSync(process.execPath, [
    join(ROOT, 'tools', 'gan-nguon-tb-tchq-lv313.mjs'),
    '--write', '--json', '--root', tmpRepo,
  ], { encoding: 'utf8' });
  const writeJson = JSON.parse(writeStdout);

  const doc08 = yaml.load(readFileSync(join(tmpRepo, 'registry', 'van-ban', '08-tb-tchq-2024.yaml'), 'utf8'));
  const doc23 = yaml.load(readFileSync(join(tmpRepo, 'registry', 'van-ban', '08-tb-tchq-2023.yaml'), 'utf8'));
  const doc547 = yaml.load(readFileSync(join(tmpRepo, 'registry', 'van-ban', '547-tb-tchq-2022.yaml'), 'utf8'));
  const ktTmp = kiemTra(napSo(tmpRepo), { root: tmpRepo, today: '2026-12-09' });

  t('E2E --write: cập nhật đúng ngay_ban_hanh, hieu_luc_tu, nguồn A lên đầu, giữ tracuuhs, và xac_minh NGUON_A',
    writeJson.che_do === 'write'
    && writeJson.da_cap_nhat === 1
    && doc08.ngay_ban_hanh === '2024-05-15'
    && doc08.hieu_luc_tu === '2024-05-20'
    && doc08.nguon.length === 3
    && doc08.nguon[0].url === 'https://www.customs.gov.vn/index.jsp?pageId=3&id=90001&cid=1294'
    && doc08.nguon[1].url === 'https://files.customs.gov.vn/CustomsCMS/2024/VB_08.pdf'
    && doc08.nguon[2].url === 'https://www.tracuuhs.com/tin-tuc/tchq-08-2024'
    && doc08.xac_minh.muc === 'NGUON_A'
    && doc08.xac_minh.hieu_luc_da_doi_chieu === true
    && doc08.xac_minh.ngay === '2026-12-09'
    && doc08.xac_minh.boi === 'gan-nguon-lv313@ozvietnam'
    && doc08.xac_minh.pham_vi.includes('id=90001')
    && doc08.xac_minh.pham_vi.includes('2024-05-15'),
    JSON.stringify(doc08));

  t('E2E --write: giữ nguyên bản khác năm (2023) và bản xung đột (547/2022); kiemTra đạt 0 lỗi 0 cảnh báo',
    doc23.xac_minh.muc === 'NGUON_B'
    && doc547.xac_minh.muc === 'NGUON_B'
    && ktTmp.loi.length === 0
    && ktTmp.canhBao.length === 0,
    JSON.stringify({ ktTmp }));

  // Luỹ đẳng: chạy --write lần 2 phải cập nhật 0 tệp
  const secondRun = ganNguonTbTchqLv313({ root: tmpRepo, write: true });
  t('E2E luỹ đẳng: chạy lại --write không cập nhật trùng lặp',
    secondRun.da_cap_nhat === 0 && secondRun.da_co_nguon_a === 1,
    JSON.stringify(secondRun));
} finally {
  for (const d of tmpDirs) {
    rmSync(d, { recursive: true, force: true });
  }
}

console.log(`\nKết quả: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);

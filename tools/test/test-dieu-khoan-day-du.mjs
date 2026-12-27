#!/usr/bin/env node
// Kiểm thử trích xuất điều khoản đầy đủ (100% Điều N), gộp tầng NGUON_A, kiểm khớp & tra cứu O(1).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { kiemTraDieuKhoan } from '../kiem-tra-dieu-khoan.mjs';
import { dungDieuKhoan, gopDieuKhoanNguonA } from '../lib/dieu-khoan-dist.mjs';
import { khoa, napSo, ROOT } from '../lib/registry.mjs';
import { taoKhoTraCuu, traDieuKhoan } from '../lib/tra-cuu-plhq.mjs';
import {
  chayTrichDieuKhoanDayDu,
  duDieuKienTrichDayDu,
} from '../trich-dieu-khoan-day-du.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..', '..');

const tmpDirs = [];
function makeTmp() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'dk-day-du-test-')));
  tmpDirs.push(dir);
  return dir;
}

function writeMinimalRegistry(root, docs) {
  const regDir = join(root, 'registry');
  const vbDir = join(regDir, 'van-ban');
  mkdirSync(vbDir, { recursive: true });
  writeFileSync(join(regDir, 'cay-xnk.yaml'), '[]\n', 'utf8');
  writeFileSync(join(regDir, 'co-quan.yaml'), '[]\n', 'utf8');
  writeFileSync(join(regDir, 'nguon-uy-tin.yaml'), 'A:\n  - vbpl.vn\nB: []\n', 'utf8');
  for (const { slug, data } of docs) {
    writeFileSync(join(vbDir, `${slug}.yaml`), yaml.dump(data, { lineWidth: -1, noRefs: true }), 'utf8');
  }
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

try {
  // 1. gopDieuKhoanNguonA
  await test('gopDieuKhoanNguonA bảo toàn mục phân khoản YAML, nâng cấp điều ngắn, bổ sung điều mới', () => {
    const yamlClauses = [
      { dieu: 4, khoan: 1, noi_dung: 'Khoản 1 tuyển chọn', trang_pdf: 3, sha256_pdf: 'a'.repeat(64) },
      { dieu: 4, khoan: 2, noi_dung: 'Khoản 2 tuyển chọn', trang_pdf: 3, sha256_pdf: 'a'.repeat(64) },
      { dieu: 6, noi_dung: 'Điều 6 ngắn từ YAML.', trang_pdf: 4, sha256_pdf: 'a'.repeat(64) },
      { dieu: 10, noi_dung: 'Điều 10 rất chi tiết đầy đủ đã biên tập kỹ từ YAML dài hơn bản cắt.', trang_pdf: 6, sha256_pdf: 'a'.repeat(64) },
    ];
    const fullClauses = [
      { dieu: 4, noi_dung: 'Điều 4 bản gộp chung không nên đè 2 khoản tuyển chọn.', trang_pdf: 3, sha256_pdf: 'a'.repeat(64) },
      { dieu: 5, noi_dung: 'Điều 5 mới trích thêm từ toàn văn.', trang_pdf: 4, sha256_pdf: 'a'.repeat(64) },
      { dieu: 6, noi_dung: 'Điều 6 đầy đủ nguyên văn dài hơn rất nhiều từ bản trích đầy đủ.', trang_pdf: 4, sha256_pdf: 'a'.repeat(64) },
      { dieu: 10, noi_dung: 'Điều 10 ngắn hơn.', trang_pdf: 6, sha256_pdf: 'a'.repeat(64) },
    ];
    const merged = gopDieuKhoanNguonA(yamlClauses, fullClauses);
    assert.equal(merged.length, 5);
    assert.deepEqual(
      merged.map((x) => `${x.dieu}.${x.khoan ?? ''}`),
      ['4.1', '4.2', '5.', '6.', '10.'],
    );
    assert.equal(merged[3].noi_dung, fullClauses[2].noi_dung);
    assert.equal(merged[4].noi_dung, yamlClauses[3].noi_dung);
  });

  // 2. duDieuKienTrichDayDu & chayTrichDieuKhoanDayDu (trích >10 điều + kiểm khớp)
  await test('chayTrichDieuKhoanDayDu trích >10 điều, không giới hạn 10 điều, đạt 0 lỗi kiemTraDieuKhoan', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });

    const articles = [];
    for (let i = 1; i <= 16; i += 1) {
      articles.push(`Điều ${i}. Quy định chi tiết nội dung thứ ${i} về thủ tục kiểm tra hải quan đối với hàng hóa xuất khẩu nhập khẩu số ${i}.`);
    }
    const page1 = articles.slice(0, 8).join('\n\n');
    const page2 = articles.slice(8).join('\n\n');
    const rawTxt = `${page1}\f${page2}`;
    writeFileSync(join(tmp, 'raw', 'luat-mau.txt'), rawTxt, 'utf8');

    writeMinimalRegistry(tmp, [
      {
        slug: 'luat-mau',
        data: {
          so_hieu: '99/2026/QH16',
          loai: 'LUAT',
          ten: 'Luật mẫu kiểm thử',
          co_quan: 'QH',
          ngay_ban_hanh: '2026-01-01',
          tinh_trang: 'CON_HIEU_LUC',
          nguon: [{ url: 'https://vbpl.vn/luat-mau', truy_cap: '2026-01-01' }],
          toan_van: 'raw/luat-mau.txt',
          xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-01-01' },
        },
      },
      {
        slug: '1234-tb-tchq-2026',
        data: {
          so_hieu: '1234/TB-TCHQ',
          loai: 'TB_TCHQ',
          ten: 'Thông báo mẫu',
          co_quan: 'TCHQ',
          ngay_ban_hanh: '2026-01-01',
          tinh_trang: 'CON_HIEU_LUC',
          nguon: [{ url: 'https://vbpl.vn/tb', truy_cap: '2026-01-01' }],
          toan_van: 'raw/luat-mau.txt',
          xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-01-01' },
        },
      },
    ]);

    const res = chayTrichDieuKhoanDayDu({ root: tmp, write: true, coPdftotext: false });
    assert.equal(res.da_trich, 1);
    assert.equal(res.tong_dieu_khoan, 16);
    assert.equal(duDieuKienTrichDayDu({ loai: 'TB_TCHQ', so_hieu: '1234/TB-TCHQ', xac_minh: { muc: 'NGUON_A' } }), false);

    const soTmp = napSo(tmp);
    const ver = kiemTraDieuKhoan(soTmp, { root: tmp, coPdftotext: false });
    assert.equal(ver.loi.length, 0, JSON.stringify(ver.loi));
    assert.equal(ver.thongKe.soTepDieuKhoanDayDu, 1);
    assert.equal(ver.thongKe.soDieuKhoanDayDu, 16);

    const dkDist = dungDieuKhoan(soTmp, tmp, '2026-11-25');
    assert.equal(dkDist.thong_ke.so_van_ban_nguon_a, 1);
    assert.equal(dkDist.thong_ke.so_dieu_khoan_nguon_a, 16);
    assert.equal(dkDist.thong_ke.so_tep_dieu_khoan_day_du, 1);
  });

  // 3. dungDieuKhoan khóa ranh giới NGUON_A + kiemTraDieuKhoan bắt lỗi giả mạo & mồ côi
  await test('kiemTraDieuKhoan bắt lỗi giả mạo nội dung, sai SHA-256 và tệp mồ côi trong dieu-khoan-day-du', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    mkdirSync(join(tmp, 'data', 'dieu-khoan-day-du'), { recursive: true });

    const rawTxt = 'Điều 1. Quy định gốc hợp lệ về thủ tục hải quan điện tử tại cửa khẩu quốc tế.';
    writeFileSync(join(tmp, 'raw', 'mau-a.txt'), rawTxt, 'utf8');
    const realSha = createHash('sha256').update(rawTxt).digest('hex');

    writeMinimalRegistry(tmp, [
      {
        slug: 'mau-a',
        data: {
          so_hieu: '11/2026/TT-BTC',
          loai: 'THONG_TU',
          ten: 'Thông tư A',
          co_quan: 'BTC',
          ngay_ban_hanh: '2026-01-01',
          tinh_trang: 'CON_HIEU_LUC',
          nguon: [{ url: 'https://vbpl.vn/a', truy_cap: '2026-01-01' }],
          toan_van: 'raw/mau-a.txt',
          xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-01-01' },
        },
      },
      {
        slug: 'mau-b',
        data: {
          so_hieu: '12/2026/TT-BTC',
          loai: 'THONG_TU',
          ten: 'Thông tư B',
          co_quan: 'BTC',
          ngay_ban_hanh: '2026-01-01',
          tinh_trang: 'CON_HIEU_LUC',
          toan_van: 'raw/mau-a.txt',
          xac_minh: { muc: 'NGUON_B', ngay: '2026-01-01' },
        },
      },
    ]);

    // Ghi 1 tệp bịa nội dung + sai SHA, 1 tệp không thuộc NGUON_A, 1 tệp mồ côi
    writeFileSync(
      join(tmp, 'data', 'dieu-khoan-day-du', 'mau-a.dieu.jsonl'),
      `${JSON.stringify({ dieu: 1, noi_dung: 'Nội dung bịa không có trong toàn văn', sha256_pdf: '0'.repeat(64) })}\n`,
      'utf8',
    );
    writeFileSync(
      join(tmp, 'data', 'dieu-khoan-day-du', 'mau-b.dieu.jsonl'),
      `${JSON.stringify({ dieu: 1, noi_dung: rawTxt, sha256_pdf: realSha })}\n`,
      'utf8',
    );
    writeFileSync(
      join(tmp, 'data', 'dieu-khoan-day-du', 'mo-coi.dieu.jsonl'),
      `${JSON.stringify({ dieu: 1, noi_dung: rawTxt })}\n`,
      'utf8',
    );

    const soTmp = napSo(tmp);
    const dkDist = dungDieuKhoan(soTmp, tmp, '2026-11-25');
    // mau-b không thuộc NGUON_A nên không được đưa vào nguyen_van_nguon_a
    assert.equal(dkDist.nguyen_van_nguon_a.some((x) => x.slug === 'mau-b'), false);

    const ver = kiemTraDieuKhoan(soTmp, { root: tmp, coPdftotext: false });
    assert.ok(ver.loi.some((e) => e.msg.includes('lệch sha256_pdf')));
    assert.ok(ver.loi.some((e) => e.msg.includes('không thuộc NGUON_A')));
    assert.ok(ver.loi.some((e) => e.msg.includes('mồ côi')));
  });

  // 4. Kho thật: kiểm tra các điều giữa văn bản vốn trước đây bị cắt ở giới hạn 10 điều
  await test('kho thật: dungDieuKhoan + traDieuKhoan trả NGUYEN_VAN_NGUON_A cho các điều giữa (54/2014/QH13 Đ50, 08/2015/NĐ-CP Đ47, 38/2015/TT-BTC Đ16)', async () => {
    const so = napSo(REPO_ROOT);
    const dk = dungDieuKhoan(so, REPO_ROOT, '2026-11-25');
    assert.ok(dk.thong_ke.so_dieu_khoan_nguon_a >= 8000, `Quá ít điều khoản: ${dk.thong_ke.so_dieu_khoan_nguon_a}`);
    assert.ok(dk.thong_ke.so_tep_dieu_khoan_day_du >= 400, `Quá ít tệp đầy đủ: ${dk.thong_ke.so_tep_dieu_khoan_day_du}`);

    // Kiểm 85/2026/TT-BTC giữ đủ 21 mục tuyển chọn từ YAML
    const vb85 = dk.nguyen_van_nguon_a.find((x) => x.so_hieu === '85/2026/TT-BTC');
    assert.ok(vb85 && vb85.dieu_khoan.length >= 21);

    const store = await taoKhoTraCuu({ root: REPO_ROOT });
    store.dieuKhoan = dk;
    store.dkNguonAByKhoa = new Map(dk.nguyen_van_nguon_a.map((vb) => [khoa(vb.so_hieu), vb]));

    const checks = [
      ['54/2014/QH13', 50],
      ['08/2015/NĐ-CP', 47],
      ['38/2015/TT-BTC', 16],
    ];
    for (const [soHieu, dieu] of checks) {
      const r = traDieuKhoan(store, { so_hieu: soHieu, dieu, chi_nguyen_van: true });
      assert.ok(r.nguyen_van_nguon_a.length >= 1, `Thiếu ${soHieu} Điều ${dieu}`);
      assert.equal(r.nguyen_van_nguon_a[0].tang_tin_cay, 'NGUYEN_VAN_NGUON_A');
      assert.ok(r.nguyen_van_nguon_a[0].sha256_pdf, `Thiếu sha256_pdf ở ${soHieu} Điều ${dieu}`);
    }

    // Kiểm hồi quy #1327: TT 85/2026 đủ Điều 6, 11, 12 xuyên trang; 117/QĐ-CHQ & 2169/QĐ-CHQ tách đủ Quy trình đính kèm
    const r85d6 = traDieuKhoan(store, { so_hieu: '85/2026/TT-BTC', dieu: 6, chi_nguyen_van: true }).nguyen_van_nguon_a;
    assert.ok(r85d6.some((x) => x.noi_dung.includes('Cơ sở dữ liệu về Danh mục hàng hóa')));
    assert.ok(r85d6.some((x) => x.khoan === 2 && x.noi_dung.includes('Điều ước quốc tế')));
    const r85d11 = traDieuKhoan(store, { so_hieu: '85/2026/TT-BTC', dieu: 11, chi_nguyen_van: true }).nguyen_van_nguon_a;
    assert.ok(r85d11.some((x) => x.khoan === 3 && x.noi_dung.includes('Hủy mẫu hàng hóa')));
    const r85d12 = traDieuKhoan(store, { so_hieu: '85/2026/TT-BTC', dieu: 12, chi_nguyen_van: true }).nguyen_van_nguon_a;
    assert.ok(r85d12.some((x) => x.khoan === 7 && x.noi_dung.includes('không đồng ý với Thông báo kết quả phân tích')));

    const r117d1 = traDieuKhoan(store, { so_hieu: '117/QĐ-CHQ', dieu: 1, chi_nguyen_van: true }).nguyen_van_nguon_a;
    assert.ok(r117d1.length >= 2 && r117d1.some((x) => !x.phan) && r117d1.some((x) => x.phan === 'quy-trinh'));
    const r117d17 = traDieuKhoan(store, { so_hieu: '117/QĐ-CHQ', dieu: 17, chi_nguyen_van: true }).nguyen_van_nguon_a;
    assert.ok(r117d17.some((x) => x.phan === 'quy-trinh' && x.noi_dung.includes('bản chất hàng hóa')));
    const r2169d40 = traDieuKhoan(store, { so_hieu: '2169/QĐ-CHQ', dieu: 40, chi_nguyen_van: true }).nguyen_van_nguon_a;
    assert.ok(r2169d40.some((x) => x.phan === 'quy-trinh' && x.noi_dung.includes('Ban Tổ chức cán bộ')));
  });

  // 5. Wave 25: Tách khoản cho văn bản sửa đổi gộp (Điều 1 gồm nhiều khoản) & gopDieuKhoanNguonA giữ đủ các khoản
  await test('Wave 25: trichKhoanSuaDoiTuKhoi tách đúng các khoản sửa đổi & gopDieuKhoanNguonA giữ nguyên mọi khoản', async () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    const padded = [
      'Điều 1. Sửa đổi, bổ sung một số điều của Thông tư gốc',
      '1. Sửa đổi, bổ sung Điều 3 về khai hải quan điện tử tại cửa khẩu quốc tế và cảng biển với độ dài đủ lớn ' + 'a '.repeat(500) + '.',
      '2. Sửa đổi, bổ sung khoản 2 Điều 22 về hủy tờ khai hải quan khi quá hạn 15 ngày kể từ ngày đăng ký ' + 'b '.repeat(500) + '.',
      '3. Bãi bỏ Điều 30 và Phụ lục II ban hành kèm theo Thông tư gốc kể từ ngày có hiệu lực thi hành văn bản quy phạm pháp luật này.',
      'Điều 2. Hiệu lực thi hành',
      'Thông tư này có hiệu lực thi hành kể từ ngày 01 tháng 02 năm 2026; các cơ quan hải quan, người khai hải quan chịu trách nhiệm tổ chức thi hành thống nhất.',
    ].join('\n\n');
    writeFileSync(join(tmp, 'raw', 'sua.txt'), padded, 'utf8');
    writeMinimalRegistry(tmp, [
      {
        slug: 'goc',
        data: {
          so_hieu: '38/2015/TT-BTC',
          loai: 'THONG_TU',
          ten: 'Thông tư gốc',
          co_quan: 'BTC',
          ngay_ban_hanh: '2015-03-25',
          tinh_trang: 'CON_HIEU_LUC',
          nguon: [{ url: 'https://vbpl.vn/goc', truy_cap: '2026-01-01' }],
          xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-01-01' },
        },
      },
      {
        slug: 'sua',
        data: {
          so_hieu: '121/2025/TT-BTC',
          loai: 'THONG_TU',
          ten: 'Thông tư sửa đổi',
          co_quan: 'BTC',
          ngay_ban_hanh: '2025-12-18',
          tinh_trang: 'CON_HIEU_LUC',
          quan_he: { sua_doi: ['38/2015/TT-BTC'] },
          nguon: [{ url: 'https://vbpl.vn/sua', truy_cap: '2026-01-01' }],
          toan_van: 'raw/sua.txt',
          xac_minh: {
            muc: 'NGUON_A',
            hieu_luc_da_doi_chieu: true,
            ngay: '2026-01-01',
            dieu_khoan: [
              { dieu: 1, khoan: 1, noi_dung: '1. Sửa đổi, bổ sung Điều 3 về khai hải quan điện tử' },
            ],
          },
        },
      },
    ]);

    const res = chayTrichDieuKhoanDayDu({ root: tmp, slugs: ['sua'], write: true, coPdftotext: false });
    assert.equal(res.da_trich, 1);
    assert.equal(res.tong_dieu_khoan, 4); // 3 khoản của Điều 1 + Điều 2

    const soTmp = napSo(tmp);
    const dkDist = dungDieuKhoan(soTmp, tmp, '2026-11-25');
    const vbSua = dkDist.nguyen_van_nguon_a.find((x) => x.so_hieu === '121/2025/TT-BTC');
    assert.ok(vbSua && vbSua.dieu_khoan.length === 4, `Mong đợi 4 mục, nhận ${vbSua?.dieu_khoan?.length}`);
    assert.ok(vbSua.dieu_khoan.some((x) => x.dieu === 1 && x.khoan === 2));
    assert.ok(vbSua.dieu_khoan.some((x) => x.dieu === 1 && x.khoan === 3));

    const ver = kiemTraDieuKhoan(soTmp, { root: tmp, coPdftotext: false });
    assert.equal(ver.loi.length, 0, JSON.stringify(ver.loi));
  });

  // 6. Tách dòng ảo cho tệp .md một dòng dài (>2000 ký tự) & trích .doc với mock docDoc (0 lỗi kiemTraDieuKhoan)
  await test('chayTrichDieuKhoanDayDu tách được tệp .md một dòng dài và tệp .doc, đạt 0 lỗi kiểm chứng', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    const longMd = [
      'QUỐC HỘI ban hành Luật mẫu hợp nhất.',
      'Chương I NHỮNG QUY ÐỊNH CHUNG',
      `Ðiều 1. Phạm vi điều chỉnh của văn bản quy phạm pháp luật hợp nhất về thủ tục kiểm tra chuyên ngành và tuân thủ doanh nghiệp trên toàn lãnh thổ Việt Nam (${'a '.repeat(450)}).`,
      `Điều 2. Đối tượng áp dụng bao gồm mọi tổ chức, doanh nghiệp xuất khẩu, nhập khẩu, đại lý làm thủ tục hải quan theo quy định hiện hành tại Điều 1 và Điều 3 của Luật này (${'b '.repeat(450)}).`,
      `Điều 3. Xử lý vi phạm hành chính và thu hồi giấy phép nếu doanh nghiệp khai sai hàng hóa (${'c '.repeat(350)}).`,
    ].join(' ');
    writeFileSync(join(tmp, 'raw', 'hop-nhat-1-dong.md'), longMd, 'utf8');

    const docPath = join(tmp, 'raw', 'luat-nhi-phan.doc');
    writeFileSync(docPath, Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3, 4]));

    writeMinimalRegistry(tmp, [
      {
        slug: 'hop-nhat-1-dong',
        data: {
          so_hieu: '77/VBHN-VPQH',
          loai: 'VAN_BAN_HOP_NHAT',
          ten: 'Luật hợp nhất một dòng',
          co_quan: 'VPQH',
          ngay_ban_hanh: '2026-03-01',
          tinh_trang: 'CON_HIEU_LUC',
          nguon: [{ url: 'https://vbpl.vn/hn', truy_cap: '2026-03-02' }],
          toan_van: 'raw/hop-nhat-1-dong.md',
          xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-03-02' },
        },
      },
      {
        slug: 'luat-nhi-phan',
        data: {
          so_hieu: '88/2010/QH12',
          loai: 'LUAT',
          ten: 'Luật định dạng doc',
          co_quan: 'QH',
          ngay_ban_hanh: '2010-06-15',
          tinh_trang: 'CON_HIEU_LUC',
          nguon: [{ url: 'https://vbpl.vn/doc', truy_cap: '2026-03-02' }],
          toan_van: 'raw/luat-nhi-phan.doc',
          xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-03-02' },
        },
      },
    ]);

    const res = chayTrichDieuKhoanDayDu({
      root: tmp,
      slugs: ['hop-nhat-1-dong', 'luat-nhi-phan'],
      write: true,
      coPdftotext: false,
      docDoc: () => [
        'Điều 1. Quy định chung đối với tổ chức, cá nhân sản xuất và nhập khẩu hàng hóa phải đạt quy chuẩn kỹ thuật quốc gia.',
        'Điều 2. Trách nhiệm của doanh nghiệp trong việc lưu giữ hồ sơ kiểm tra chất lượng và chịu kiểm tra của cơ quan nhà nước.',
      ].join('\n'),
    });
    assert.equal(res.da_trich, 2, JSON.stringify(res));
    assert.equal(res.tong_dieu_khoan, 5);
    const mdOut = readFileSync(join(tmp, 'data', 'dieu-khoan-day-du', 'hop-nhat-1-dong.dieu.jsonl'), 'utf8');
    assert.ok(mdOut.includes('"dieu":1') && mdOut.includes('"dieu":2') && mdOut.includes('"dieu":3'));
    const docOut = readFileSync(join(tmp, 'data', 'dieu-khoan-day-du', 'luat-nhi-phan.dieu.jsonl'), 'utf8');
    assert.ok(!docOut.includes('"trang_pdf"') && docOut.includes('"sha256_pdf"'));

    const soTmp = napSo(tmp);
    const ver = kiemTraDieuKhoan(soTmp, { root: tmp, coPdftotext: false });
    assert.equal(ver.loi.length, 0, JSON.stringify(ver.loi));
  });

  // 7. Hồi quy trichKhoanSuaDoiTuKhoi: tiêu đề mở rộng (Đoạn/Bảng/Mẫu số/Các Phụ lục/Thay cụm từ),
  //    xuống dòng 2 dòng, trích dẫn lồng ”10. dính liền, giữ trích dẫn 1./2. bên trong “...” và loại năm 2026.
  await test('trichKhoanSuaDoiTuKhoi tách đủ khoản mở rộng, nối 2 dòng, tuần tự ngoài ngoặc và không nuốt nhầm trích dẫn/năm', async () => {
    const { phanTichCacKhoiDieu } = await import('../trich-dieu-khoan.mjs');
    const { trichKhoanSuaDoiTuKhoi } = await import('../trich-dieu-khoan-day-du.mjs');
    const pad = 'quy định chi tiết thủ tục kiểm tra chuyên ngành và thông quan hàng hóa xuất nhập khẩu '.repeat(12);
    const rawText = [
      'Điều 1. Sửa đổi, bổ sung một số điều của Nghị định gốc',
      `1. Đoạn 2 khoản 1 Điều 3 được sửa đổi như sau: “Thực hiện khai báo điện tử ${pad}.”`,
      `2. Gạch đầu dòng thứ nhất điểm a khoản 2 Điều 4 được bãi bỏ kể từ ngày có hiệu lực ${pad}.`,
      `3. Tên Điều 5 được sửa đổi như sau: “Điều 5. Trình tự kiểm tra” và ${pad}.`,
      `4. Bảng 1 Phụ lục I và Biểu mẫu số 01 được thay thế bằng Mẫu số 02 và Danh mục mới ${pad}.`,
      '5.',
      `Chú giải Chương 85 được bổ sung như sau: “Chú giải bổ sung ${pad}.”`,
      `6. Các Phụ lục ban hành kèm theo được sửa đổi, bổ sung như sau: “1. Mẫu số 01 ${pad}\n2. Mẫu số 02 ${pad}.”`,
      `7. Thay cụm từ “hải quan tỉnh” bằng cụm từ “chi cục hải quan khu vực” tại năm\n2026. Văn bản thi hành ${pad}.`,
      `8. Nội dung chuyển tiếp tiếp theo ngoài trích dẫn không khớp mẫu đầu mục sửa đổi ${pad}.”9. Điều 12 được sửa đổi như sau: “Điều 12. Áp dụng ${pad}.”`,
      'Điều 2. Hiệu lực thi hành từ ngày ký.',
    ].join('\n');

    const docData = { kind: 'text', pages: [rawText] };
    const blocks = phanTichCacKhoiDieu(docData.pages);
    assert.equal(blocks.length, 1);
    const items = trichKhoanSuaDoiTuKhoi(blocks[0], docData, 1800, { allowWithoutRelation: false });
    assert.deepEqual(
      items.map((x) => x.khoan),
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
      `Phải tách đủ 9 khoản 1..9, nhận: ${JSON.stringify(items.map((x) => x.khoan))}`,
    );
    assert.ok(!items.some((x) => x.khoan === 2026), 'Không được nuốt nhầm năm 2026.');

    // Kiểm tra hồi phục khi có dấu ” gãy bên trong trích dẫn (giống 32/2022/TT-BNNPTNT)
    const brokenQuoteText = [
      'Điều 1. Sửa đổi Thông tư gốc',
      `1. Sửa đổi Điều 10 như sau: “Nội dung Điều 10 ${pad}.”`,
      `2. Sửa đổi Điều 11 như sau: “Nội dung Điều 11 ${pad}.”`,
      `3. Sửa đổi khoản 3, khoản 4 và khoản 5 Điều 17 như sau: “3. Hồ sơ đăng ký ${pad}.”\n4. Trình tự thủ tục thực tế.\n5. Cấp lại giấy phép.”`,
      `4. Sửa đổi Điều 18 như sau: “Điều 18. Giấy xác nhận tập huấn kiến thức ${pad}.”`,
      `5. Bãi bỏ Điều 20 kể từ ngày Thông tư này có hiệu lực thi hành ${pad}.`,
    ].join('\n');
    const docBroken = { kind: 'text', pages: [brokenQuoteText] };
    const blocksBroken = phanTichCacKhoiDieu(docBroken.pages);
    const itemsBroken = trichKhoanSuaDoiTuKhoi(blocksBroken[0], docBroken, 1800, { allowWithoutRelation: false });
    assert.deepEqual(
      itemsBroken.map((x) => x.khoan),
      [1, 2, 3, 4, 5],
      'Phải hồi phục khi gặp dấu ” gãy giữa khoản 3 trước khoản 4 chuẩn',
    );
    assert.ok(itemsBroken[3].noi_dung.includes('Sửa đổi Điều 18'));
  });

  // 8. Hồi quy đồng bộ số trang đứng riêng ở lề đầu/cuối trang giữa trích điều khoản đầy đủ và kiểm tra điều khoản
  await test('kiemTraDieuKhoan khớp Điều vắt qua 2 trang có số trang lề riêng trên PDF không có CÔNG BÁO/Số', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    const fakePdfRel = 'raw/47-test.pdf';
    const fakePdfAbs = join(tmp, fakePdfRel);
    writeFileSync(fakePdfAbs, 'fake-pdf-content', 'utf8');
    const shaPdf = createHash('sha256').update('fake-pdf-content').digest('hex');

    const p1 = [
      'BỘ CÔNG THƯƠNG',
      'Số: 47/2026/TT-BCT',
      'THÔNG TƯ',
      'Điều 1. Phạm vi điều chỉnh và đối tượng áp dụng',
      '1. Thông tư này quy định chi tiết hồ sơ thành lập Sở giao dịch hàng hóa.',
      'a) Báo cáo mô tả hệ thống công nghệ thông tin đáp ứng điều kiện.',
      'b) Nội dung Đề án giải trình mô hình tổ chức hoạt động giao dịch.',
      'c) Chế độ báo cáo và kết nối dữ liệu trong hoạt động mua bán',
    ].join('\n');
    const p2 = [
      '2',
      'hàng hóa qua Sở giao dịch hàng hóa thuộc phạm vi quản lý nhà nước.',
      '2. Thông tư này áp dụng đối với:',
      'a) Sở giao dịch hàng hóa được thành lập và hoạt động tại Việt Nam;',
      'b) Trung tâm thanh toán bù trừ;',
      'c) Thành viên của Sở giao dịch hàng hóa và tổ chức liên quan.',
      'Điều 2. Hiệu lực thi hành',
      'Thông tư này có hiệu lực thi hành kể từ ngày 15 tháng 9 năm 2026.',
    ].join('\n');
    const rawPdfText = `${p1}\f${p2}`;

    writeMinimalRegistry(tmp, [
      {
        slug: '47-2026-tt-bct',
        data: {
          so_hieu: '47/2026/TT-BCT',
          loai: 'THONG_TU',
          ten: 'Thử nghiệm bỏ số trang lề',
          ngay_ban_hanh: '2026-09-03',
          hieu_luc_tu: '2026-09-15',
          tinh_trang: 'CON_HIEU_LUC',
          nhanh: ['quan-ly-ngoai-thuong'],
          nguon: [{ url: 'https://vbpl.vn/test', truy_cap: '2026-12-10' }],
          toan_van: fakePdfRel,
          xac_minh: {
            muc: 'NGUON_A',
            pham_vi: 'test',
            hieu_luc_da_doi_chieu: true,
            ngay: '2026-12-10',
            boi: 'test',
            dieu_khoan: [
              {
                dieu: 1,
                noi_dung: 'Điều 1. Phạm vi điều chỉnh và đối tượng áp dụng 1. Thông tư này quy định chi tiết hồ sơ thành lập Sở giao dịch hàng hóa.',
                trang_pdf: 1,
                sha256_pdf: shaPdf,
              },
            ],
          },
        },
      },
    ]);

    const resTrich = chayTrichDieuKhoanDayDu({
      root: tmp,
      write: true,
      slugs: ['47-2026-tt-bct'],
      coPdftotext: true,
      docPdf: () => rawPdfText,
    });
    assert.equal(resTrich.da_trich, 1);

    const kq = kiemTraDieuKhoan(napSo(tmp), {
      root: tmp,
      coPdftotext: true,
      docPdf: () => rawPdfText,
    });
    assert.deepEqual(kq.loi, []);
  });

  // 9. Hồi quy VBHN: cuối trang trước có số chú thích đứng riêng + dòng trống, đầu trang sau có số trang
  await test('kiemTraDieuKhoan khớp VBHN giữ số mũ chú thích cuối trang và bỏ số trang đầu trang kế', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    const fakePdfRel = 'raw/79-vbhn-test.pdf';
    writeFileSync(join(tmp, fakePdfRel), 'fake-vbhn-content', 'utf8');
    const shaPdf = createHash('sha256').update('fake-vbhn-content').digest('hex');

    const p1 = [
      '17',
      '',
      'Điều 24. Bộ Nông nghiệp và Phát triển nông thôn',
      '1. Quản lý danh mục hàng hóa nguy hiểm là hóa chất bảo vệ thực vật.',
      '2. Chủ trì, phối hợp với Bộ Giao thông vận tải sửa đổi danh mục.',
      'Khoản này được sửa đổi, bổ sung theo Nghị định 105/2025/NĐ-CP.',
      'Khoản này có hiệu lực thi hành kể từ ngày 01 tháng 7 năm 2025.',
      '5',
      '',
      '',
    ].join('\n');
    const p2 = [
      '18',
      '',
      '3. Phối hợp với các bộ, ngành có liên quan trong công tác kiểm tra.',
      'Điều 25. Bộ Công Thương',
      '1. Tổ chức thực hiện nhiệm vụ quản lý chuyên ngành.',
      '2. Phối hợp kiểm tra điều kiện an toàn vận chuyển.',
      '3. Báo cáo kết quả thực hiện định kỳ hàng năm.',
      '4. Công bố danh mục hàng hóa thuộc phạm vi quản lý.',
      '',
    ].join('\n');
    const rawPdfText = `${p1}\f${p2}`;

    writeMinimalRegistry(tmp, [
      {
        slug: '79-2026-vbhn-nd-bxd',
        data: {
          so_hieu: '79/2026/VBHN-NĐ-BXD',
          loai: 'VAN_BAN_HOP_NHAT',
          ten: 'Thử nghiệm VBHN số chú thích cuối trang',
          ngay_ban_hanh: '2026-09-15',
          hieu_luc_tu: '2026-09-15',
          tinh_trang: 'CON_HIEU_LUC',
          nhanh: ['kiem-tra-chuyen-nganh/bxd'],
          nguon: [{ url: 'https://vbpl.vn/test', truy_cap: '2026-12-10' }],
          toan_van: fakePdfRel,
          xac_minh: {
            muc: 'NGUON_A',
            pham_vi: 'test',
            hieu_luc_da_doi_chieu: true,
            ngay: '2026-12-10',
            boi: 'test',
            dieu_khoan: [
              {
                dieu: 24,
                noi_dung: 'Điều 24. Bộ Nông nghiệp và Phát triển nông thôn 1. Quản lý danh mục hàng hóa nguy hiểm là hóa chất bảo vệ thực vật.',
                trang_pdf: 1,
                sha256_pdf: shaPdf,
              },
            ],
          },
        },
      },
    ]);

    const resTrich = chayTrichDieuKhoanDayDu({
      root: tmp,
      write: true,
      slugs: ['79-2026-vbhn-nd-bxd'],
      coPdftotext: true,
      docPdf: () => rawPdfText,
    });
    assert.equal(resTrich.da_trich, 1);

    const kq = kiemTraDieuKhoan(napSo(tmp), {
      root: tmp,
      coPdftotext: true,
      docPdf: () => rawPdfText,
    });
    assert.deepEqual(kq.loi, []);
  });

  // 10. Tiêu đề Điều N tuần tự thiếu dấu chấm/hai chấm (như Điều 13 VBHN) không nuốt nhầm "Điều N+1 Nghị định này."
  await test('chayTrichDieuKhoanDayDu tách đúng Điều N tuần tự không dấu chấm và bỏ qua tham chiếu gãy dòng', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    const fakePdfRel = 'raw/142-nodot-test.pdf';
    writeFileSync(join(tmp, fakePdfRel), 'fake-nodot-content', 'utf8');
    const shaPdf = createHash('sha256').update('fake-nodot-content').digest('hex');

    const rawPdfText = [
      'Điều 1. Phạm vi điều chỉnh',
      '1. Thông tư này quy định chi tiết quản lý chất lượng sản phẩm, hàng hóa.',
      'Điều 2 Trách nhiệm của cơ quan chuyên môn',
      '1. Tổ chức thực hiện kiểm tra chuyên ngành theo đúng quy định tại',
      'Điều 3 Nghị định này.',
      '2. Phối hợp công bố danh mục hàng hóa thuộc diện kiểm tra chuyên ngành.',
      'Điều 3. Hiệu lực thi hành',
      '1. Thông tư này có hiệu lực thi hành kể từ ngày 01 tháng 01 năm 2027.',
      '',
    ].join('\n');

    writeMinimalRegistry(tmp, [
      {
        slug: '142-nodot-test',
        data: {
          so_hieu: '142/2026/VBHN-TT-TEST',
          loai: 'VAN_BAN_HOP_NHAT',
          ten: 'Thử nghiệm Điều thiếu dấu chấm câu',
          ngay_ban_hanh: '2026-12-12',
          hieu_luc_tu: '2026-07-01',
          tinh_trang: 'CON_HIEU_LUC',
          nhanh: ['kiem-tra-chuyen-nganh/bct'],
          nguon: [{ url: 'https://vbpl.vn/test-nodot', truy_cap: '2026-12-15' }],
          toan_van: fakePdfRel,
          xac_minh: {
            muc: 'NGUON_A',
            pham_vi: 'test',
            hieu_luc_da_doi_chieu: true,
            ngay: '2026-12-15',
            boi: 'test',
            dieu_khoan: [
              {
                dieu: 1,
                noi_dung: 'Điều 1. Phạm vi điều chỉnh 1. Thông tư này quy định chi tiết quản lý chất lượng sản phẩm, hàng hóa.',
                trang_pdf: 1,
                sha256_pdf: shaPdf,
              },
            ],
          },
        },
      },
    ]);

    const resTrich = chayTrichDieuKhoanDayDu({
      root: tmp,
      write: true,
      slugs: ['142-nodot-test'],
      coPdftotext: true,
      docPdf: () => rawPdfText,
    });
    assert.equal(resTrich.da_trich, 1);

    const rows = readFileSync(join(tmp, 'data/dieu-khoan-day-du/142-nodot-test.dieu.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    assert.deepEqual([...new Set(rows.map((r) => r.dieu))], [1, 2, 3]);
    const dieu2 = rows.find((r) => r.dieu === 2);
    const dieu3 = rows.find((r) => r.dieu === 3);
    assert.ok(dieu2.noi_dung.includes('Trách nhiệm của cơ quan chuyên môn'));
    assert.ok(dieu2.noi_dung.includes('Phối hợp công bố danh mục hàng hóa'));
    assert.ok(dieu3.noi_dung.startsWith('Điều 3. Hiệu lực thi hành'));

    const kq = kiemTraDieuKhoan(napSo(tmp), {
      root: tmp,
      coPdftotext: true,
      docPdf: () => rawPdfText,
    });
    assert.deepEqual(kq.loi, []);
  });

  // Kiểm tra 467/QĐ-CHQ trên kho thật dừng sạch trước "` lục I" (không nuốt Phụ lục I / Mẫu số 01)
  const f467 = join(ROOT, 'data/dieu-khoan-day-du/467-qd-chq-2025.dieu.jsonl');
  if (existsSync(f467)) {
    await test('kho thật #1327: 467/QĐ-CHQ dừng sạch trước Phụ lục I ("` lục I")', async () => {
      const rows467 = readFileSync(f467, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      const d14 = rows467.find((r) => r.dieu === 14 && r.phan === 'quy-trinh');
      assert.ok(Boolean(d14), 'Phải tách được Điều 14 quy trình 467/QĐ-CHQ');
      assert.ok(
        !/MẪU\s+SỐ\s+01|rcep\.sharepoint\.com|`\s*lục\s+I/iu.test(d14.noi_dung)
          && !rows467.some((r) => /rcep\.sharepoint\.com|`\s*lục\s+I/iu.test(r.noi_dung)),
        'Không được nuốt Phụ lục I / Mẫu số 01 vào cuối Điều 14 của 467/QĐ-CHQ',
      );
    });
  }

  // 11. subModOnly (b.dieu <= 3) không làm rơi preamble Điều N. Tiêu đề ở khoản 1
  await test('trichKhoanSuaDoiTuKhoi (b.dieu <= 3 / allowWithoutRelation) giữ nguyên tiêu đề Điều N ở khoản 1', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    const rawTxt = [
      'Điều 1. Ban hành kèm theo Thông tư này Quy tắc xuất xứ hàng hóa.',
      `Điều 2. Thủ tục cấp và kiểm tra C/O thực hiện theo quy định tại: (chú thích “Thông tư gốc sửa đổi ${'a '.repeat(850)})`,
      '1. Phụ lục III ban hành kèm theo Thông tư này về trình tự cấp chứng nhận xuất xứ hàng hóa;',
      '2. Nghị định số 31/2018/NĐ-CP và Thông tư số 05/2018/TT-BCT hướng dẫn về xuất xứ hàng hóa.',
    ].join('\n');
    writeFileSync(join(tmp, 'raw', 'giu-tieu-de.txt'), rawTxt, 'utf8');
    writeMinimalRegistry(tmp, [
      {
        slug: 'giu-tieu-de',
        data: {
          so_hieu: '04/2026/VBHN-BCT',
          loai: 'VAN_BAN_HOP_NHAT',
          ten: 'Kiểm thử giữ tiêu đề Điều 2 khoản 1',
          co_quan: 'BCT',
          ngay_ban_hanh: '2026-01-01',
          tinh_trang: 'CON_HIEU_LUC',
          nguon: [{ url: 'https://vbpl.vn/giu-tieu-de', truy_cap: '2026-01-01' }],
          toan_van: 'raw/giu-tieu-de.txt',
          xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-01-01' },
        },
      },
    ]);
    const res = chayTrichDieuKhoanDayDu({ root: tmp, slugs: ['giu-tieu-de'], write: true, coPdftotext: false });
    assert.equal(res.da_trich, 1);
    const rows = readFileSync(join(tmp, 'data/dieu-khoan-day-du/giu-tieu-de.dieu.jsonl'), 'utf8')
      .trim().split('\n').map((l) => JSON.parse(l));
    const d2k1 = rows.find((r) => r.dieu === 2 && r.khoan === 1);
    assert.ok(d2k1 && d2k1.noi_dung.startsWith('Điều 2. Thủ tục cấp và kiểm tra C/O'), `Mất tiêu đề Điều 2: ${d2k1?.noi_dung}`);
  });

  // 12. Hồi quy 163/2025/NĐ-CP Điều 82 đầy đủ 17 khoản (gồm khoản 7 miễn khai báo hóa chất), không còn cụt ở khoản 5
  const f163 = join(ROOT, 'data/dieu-khoan-day-du/163-2025-nd-cp.dieu.jsonl');
  if (existsSync(f163)) {
    await test('kho thật: 163/2025/NĐ-CP Điều 82 đủ cả 17 khoản (có khoản 7 miễn khai báo hóa chất) và Điều 5/62/83/89/95 giữ nguyên trọn điều', () => {
      const rows163 = readFileSync(f163, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      const d82 = rows163.filter((r) => r.dieu === 82);
      const khoans = d82.map((r) => r.khoan);
      assert.deepEqual(khoans, Array.from({ length: 17 }, (_, i) => i + 1));
      const k7 = d82.find((r) => r.khoan === 7);
      assert.ok(k7 && /không phải thực hiện thủ tục khai báo hóa chất/iu.test(k7.noi_dung), `Thiếu khoản 7 miễn khai báo hóa chất: ${k7?.noi_dung}`);
      for (const d of [5, 62, 83, 89, 95]) {
        const rs = rows163.filter((r) => r.dieu === d);
        assert.equal(rs.length, 1, `Điều ${d} không được tách lủng khoản từ OCR`);
        assert.equal(rs[0].khoan ?? null, null);
        assert.ok(rs[0].noi_dung.startsWith(`Điều ${d}.`), `Mất tiêu đề Điều ${d}`);
      }
    });
  }

  // 13. Không rớt mở đầu/khoản 1 khi thiếu "1." ở đầu điều hoặc tách nhầm "8)" sau trích dẫn mở ngoặc chưa đóng
  await test('chayTrichDieuKhoanDayDu giữ nguyên trọn điều khi thiếu khoản 1 hoặc có "8)" sau dấu ngoặc kép mở', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    writeFileSync(join(tmp, 'raw', 'luon-du-khoan-1.txt'), [
      'Điều 1. Phạm vi điều chỉnh',
      '1. Quy định chung.',
      '',
      'Điều 2. Thẩm quyền cấp phép',
      'Việc thẩm định thực hiện theo quy định sau đây:',
      '2. Hồ sơ nộp qua Cổng dịch vụ công.',
      '3. Thời hạn giải quyết 05 ngày làm việc.',
      '',
      'Điều 3. Thông quan hàng hóa',
      '1. Thông quan xuất khẩu "mẫu đối chiếu thiếu dấu đóng',
      '2. Kiểm tra điều kiện tại điểm a khoản 1:',
      '8) Phiếu kiểm nghiệm lô hàng nhập khẩu.',
    ].join('\n'), 'utf8');
    writeMinimalRegistry(tmp, [
      {
        slug: 'luon-du-khoan-1',
        data: {
          so_hieu: '99/2026/NĐ-CP',
          loai: 'NGHI_DINH',
          ten: 'Kiểm thử giữ mở đầu và chống tách nhầm ngoặc đơn',
          co_quan: 'CP',
          ngay_ban_hanh: '2026-01-01',
          tinh_trang: 'CON_HIEU_LUC',
          nguon: [{ url: 'https://vbpl.vn/luon-du-khoan-1', truy_cap: '2026-01-01' }],
          toan_van: 'raw/luon-du-khoan-1.txt',
          xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-01-01' },
        },
      },
    ]);
    const res = chayTrichDieuKhoanDayDu({ root: tmp, slugs: ['luon-du-khoan-1'], write: true, coPdftotext: false });
    assert.equal(res.da_trich, 1);
    const rows = readFileSync(join(tmp, 'data/dieu-khoan-day-du/luon-du-khoan-1.dieu.jsonl'), 'utf8')
      .trim().split('\n').map((l) => JSON.parse(l));
    const d2 = rows.filter((r) => r.dieu === 2);
    assert.equal(d2.length, 1);
    assert.equal(d2[0].khoan ?? null, null);
    assert.ok(d2[0].noi_dung.includes('Việc thẩm định thực hiện theo quy định sau đây:'), 'Không được làm rớt mở đầu trước khoản 2');
    const d3 = rows.filter((r) => r.dieu === 3);
    assert.equal(d3.length, 1);
    assert.equal(d3[0].khoan ?? null, null);
    assert.ok(d3[0].noi_dung.includes('8) Phiếu kiểm nghiệm lô hàng nhập khẩu.'), 'Không được mất nội dung sau "8)"');
  });

  console.log(`\n${passed}/${passed + failed} test điều khoản đầy đủ đạt.`);
} finally {
  for (const d of tmpDirs) {
    rmSync(d, { recursive: true, force: true });
  }
}

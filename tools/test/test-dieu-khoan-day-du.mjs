#!/usr/bin/env node
// Kiểm thử trích xuất điều khoản đầy đủ (100% Điều N), gộp tầng NGUON_A, kiểm khớp & tra cứu O(1).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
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

  // 11. Hồi quy #1327 (a): Điều trải qua nhiều trang Công báo không bị cắt cụt (trang_dau..trang_cuoi) + kiểm kho thật 85-2026-tt-btc
  await test('Hồi quy #1327 (a): Điều trải qua nhiều trang Công báo trích đủ nguyên văn và 85-2026-tt-btc đầy đủ Điều 6, 11, 12', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    const fakePdfRel = 'raw/85-cross-page.pdf';
    writeFileSync(join(tmp, fakePdfRel), 'fake-85-cross-page-pdf', 'utf8');
    const shaPdf = createHash('sha256').update('fake-85-cross-page-pdf').digest('hex');
    const pad = 'quy định phân loại hàng hóa xuất khẩu nhập khẩu theo Danh mục Việt Nam và Công ước HS '.repeat(14);

    const p1 = [
      'CÔNG BÁO/Số 409/Ngày 18-07-2026 25',
      'Điều 6. Phân loại, áp dụng mức thuế đối với một số trường hợp đặc biệt',
      '1. Trường hợp thực hiện phân loại hàng hóa nhưng chưa xác định được mã số duy nhất thì sử dụng các tài liệu sau:',
      'a) Chú giải chi tiết Danh mục HS;',
      'b) Tuyển tập ý kiến phân loại của WCO;',
      'c) Chú giải bổ sung Danh mục AHTN;',
    ].join('\n');
    const p2 = [
      'CÔNG BÁO/Số 409/Ngày 18-07-2026 26',
      'd) Cơ sở dữ liệu về Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam.',
      `2. Trường hợp có sự khác biệt về mô tả hàng hóa thì áp dụng trực tiếp mô tả hàng hóa theo Danh mục HS, Danh mục AHTN ${pad}.`,
    ].join('\n');
    const p3 = [
      'CÔNG BÁO/Số 409/Ngày 18-07-2026 27',
      `3. Trường hợp vẫn chưa đủ cơ sở xác định tên gọi thì sử dụng tiêu chí, tiêu chuẩn, quy chuẩn chuyên ngành ${pad}.`,
    ].join('\n');
    const rawPdfText = `${p1}\f${p2}\f${p3}`;

    writeMinimalRegistry(tmp, [
      {
        slug: '85-cross-test',
        data: {
          so_hieu: '85/2026/TT-TEST',
          loai: 'THONG_TU',
          ten: 'Thử nghiệm sang trang Công báo',
          ngay_ban_hanh: '2026-06-30',
          hieu_luc_tu: '2026-09-15',
          tinh_trang: 'CON_HIEU_LUC',
          nhanh: ['phan-loai-hs/quy-trinh-phan-loai'],
          nguon: [{ url: 'https://vbpl.vn/85-test', truy_cap: '2026-12-26' }],
          toan_van: fakePdfRel,
          xac_minh: {
            muc: 'NGUON_A',
            hieu_luc_da_doi_chieu: true,
            ngay: '2026-12-26',
            dieu_khoan: [{ dieu: 6, khoan: 1, diem: 'a', noi_dung: 'Chú giải chi tiết Danh mục HS', trang_pdf: 1, sha256_pdf: shaPdf }],
          },
        },
      },
    ]);

    const resTrich = chayTrichDieuKhoanDayDu({
      root: tmp,
      write: true,
      slugs: ['85-cross-test'],
      coPdftotext: true,
      docPdf: () => rawPdfText,
    });
    assert.equal(resTrich.da_trich, 1);
    const rows = readFileSync(join(tmp, 'data/dieu-khoan-day-du/85-cross-test.dieu.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    const k1 = rows.find((r) => r.dieu === 6 && r.khoan === 1);
    const k2 = rows.find((r) => r.dieu === 6 && r.khoan === 2);
    const k3 = rows.find((r) => r.dieu === 6 && r.khoan === 3);
    assert.ok(k1 && k1.trang_dau === 1 && k1.trang_cuoi === 2 && k1.noi_dung.includes('d) Cơ sở dữ liệu'));
    assert.ok(k2 && k2.trang_dau === 2 && k2.noi_dung.includes('Danh mục HS, Danh mục AHTN'));
    assert.ok(k3 && k3.trang_dau === 3 && k3.noi_dung.includes('quy chuẩn chuyên ngành'));

    const kq = kiemTraDieuKhoan(napSo(tmp), { root: tmp, coPdftotext: true, docPdf: () => rawPdfText });
    assert.deepEqual(kq.loi, []);

    // Kiểm kho thật 85-2026-tt-btc.dieu.jsonl: đủ Điều 1..17 xuyên trang (đặc biệt Điều 6, 11, 12)
    const real85 = readFileSync(join(REPO_ROOT, 'data/dieu-khoan-day-du/85-2026-tt-btc.dieu.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    assert.ok(real85.every((r) => Number.isInteger(r.trang_dau) && Number.isInteger(r.trang_cuoi)));
    const d6Text = real85.filter((r) => r.dieu === 6).map((r) => r.noi_dung).join(' ');
    const d11Text = real85.filter((r) => r.dieu === 11).map((r) => r.noi_dung).join(' ');
    const d12Text = real85.filter((r) => r.dieu === 12).map((r) => r.noi_dung).join(' ');
    assert.ok(d6Text.includes('d) Cơ sở dữ liệu') && d6Text.includes('áp dụng trực tiếp mô tả hàng hóa theo Danh mục HS'));
    assert.ok(d11Text.includes('120 ngày') && d11Text.includes('Hủy mẫu') && d11Text.includes('5. Trường hợp'));
    assert.ok(d12Text.includes('2. Chi cục trưởng') && d12Text.includes('Điều 30 Nghị định số 08/2015/NĐ-CP'));
  });

  // 12. Hồi quy #1327 (b): Quyết định kèm Quy trình giữ đủ 3 Điều QĐ + toàn bộ Điều Quy trình với ID :qt không đụng nhau
  await test('Hồi quy #1327 (b): Quyết định kèm Quy trình giữ đủ Điều QĐ + Quy trình, sinh ID :qt hợp lệ không trùng (và kho thật 117 & 2169)', () => {
    const tmp = makeTmp();
    mkdirSync(join(tmp, 'raw', 'ocr'), { recursive: true });
    const ocrRel = 'raw/ocr/117-mau.ocr.txt';
    const rawOcr = [
      'QUYẾT ĐỊNH:',
      'Điều 1. Ban hành kèm theo Quyết định này Quy trình xác định trước mã số và kiểm tra hàng hóa trong thông quan.',
      'Điều 2. Hiệu lực thi hành từ ngày 01 tháng 02 năm 2026 và bãi bỏ quyết định cũ.',
      'Điều 3. Thủ trưởng các đơn vị thuộc Cục Hải quan chịu trách nhiệm thi hành Quyết định này.',
      'Nơi nhận:',
      '- Như Điều 3;',
      '\f',
      'BỘ TÀI CHÍNH CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
      'QUY TRÌNH',
      'Quy trình xác định trước mã số',
      '(Kèm theo Quyết định số 117/QĐ-CHQ ngày 20 tháng 01 năm 2026 của Cục trưởng Cục Hải quan)',
      'Phần I',
      'Điều 1. Phạm vi điều chỉnh của Quy trình quy định trình tự kiểm tra tên hàng, mô tả hàng hóa và mã số.',
      'Chương 1',
      'Điều 2. Nguyên tắc thực hiện phân loại hàng hóa theo bản chất hàng hóa (thành phần, cấu tạo, chất liệu, tính chất lý, hóa).',
      'Điều 3. Tiếp nhận hồ sơ xác định trước mã số tại Văn phòng Cục Hải quan.',
      'Điều 4. Tổ chức thực hiện thống nhất trên toàn ngành Hải quan kể từ ngày có hiệu lực.',
      'Phụ lục I',
      'Điều 1. Mẫu biểu đính kèm trong Phụ lục không được lọt vào tập Điều của Quy trình.',
    ].join('\n');
    writeFileSync(join(tmp, ocrRel), rawOcr, 'utf8');

    writeMinimalRegistry(tmp, [
      {
        slug: '117-mau',
        data: {
          so_hieu: '117/QĐ-CHQ-MAU',
          loai: 'QUYET_DINH',
          ten: 'Quyết định mẫu kèm Quy trình',
          co_quan: 'CHQ',
          ngay_ban_hanh: '2026-01-20',
          hieu_luc_tu: '2026-02-01',
          tinh_trang: 'CON_HIEU_LUC',
          nhanh: ['phan-loai-hs/quy-trinh-phan-loai'],
          nguon: [{ url: 'https://vbpl.vn/117-mau', truy_cap: '2026-12-26' }],
          toan_van: ocrRel,
          xac_minh: {
            muc: 'NGUON_B',
            ngay: '2026-12-26',
            dieu_khoan: [
              { dieu: 1, noi_dung: 'Điều 1. Ban hành kèm theo Quyết định này Quy trình xác định trước mã số và kiểm tra hàng hóa trong thông quan.' },
              { dieu: 2, noi_dung: 'Điều 2. Hiệu lực thi hành từ ngày 01 tháng 02 năm 2026 và bãi bỏ quyết định cũ.' },
              { dieu: 3, noi_dung: 'Điều 3. Thủ trưởng các đơn vị thuộc Cục Hải quan chịu trách nhiệm thi hành Quyết định này.' },
            ],
          },
        },
      },
    ]);

    const res = chayTrichDieuKhoanDayDu({ root: tmp, slugs: ['117-mau'], write: true, coPdftotext: false });
    assert.equal(res.da_trich, 1);
    assert.equal(res.tong_dieu_khoan, 7);

    const soTmp = napSo(tmp);
    const kt = kiemTraDieuKhoan(soTmp, { root: tmp, coPdftotext: false });
    assert.deepEqual(kt.loi, []);

    const dkDist = dungDieuKhoan(soTmp, tmp, '2026-12-26');
    const vb = dkDist.nguyen_van_nguon_a.find((x) => x.slug === '117-mau');
    assert.ok(vb && vb.dieu_khoan.length === 7, `Mong đợi 7 điều (3 QĐ + 4 QT), nhận ${vb?.dieu_khoan?.length}`);
    const ids = vb.dieu_khoan.map((c) => c.id);
    assert.deepEqual(ids, [
      'vb:117-mau:d:1',
      'vb:117-mau:d:2',
      'vb:117-mau:d:3',
      'vb:117-mau:d:1:qt',
      'vb:117-mau:d:2:qt',
      'vb:117-mau:d:3:qt',
      'vb:117-mau:d:4:qt',
    ]);
    assert.ok(ids.every((id) => id.startsWith('vb:117-mau:d:')));

    // Kiểm kho thật 117-qd-chq-2026 và 2169-qd-chq-2025
    const real117 = readFileSync(join(REPO_ROOT, 'data/dieu-khoan-day-du/117-qd-chq-2026.dieu.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    const qt117Dieus = new Set(real117.filter((r) => /^vb:117-qd-chq-2026:qt(?::|$)/.test(r.parent_eid || '')).map((r) => r.dieu));
    assert.equal(real117.filter((r) => !r.parent_eid).length, 3);
    assert.equal(qt117Dieus.size, 20);
    assert.ok(real117.some((r) => r.dieu === 17 && r.noi_dung.includes('bản chất hàng hóa (thành phần, cấu tạo, chất liệu')));

    const real2169 = readFileSync(join(REPO_ROOT, 'data/dieu-khoan-day-du/2169-qd-chq-2025.dieu.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    const qt2169Dieus = new Set(real2169.filter((r) => /^vb:2169-qd-chq-2025:qt(?::|$)/.test(r.parent_eid || '')).map((r) => r.dieu));
    assert.equal(real2169.filter((r) => !r.parent_eid).length, 3);
    assert.equal(qt2169Dieus.size, 40);
  });

  console.log(`\n${passed}/12 test điều khoản đầy đủ đạt.`);
} finally {
  for (const d of tmpDirs) {
    rmSync(d, { recursive: true, force: true });
  }
}

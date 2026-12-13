#!/usr/bin/env node
// Unit & CLI tests (100% offline) cho tools/lay-mau-soat.mjs (V13 — soát mẫu hằng tháng).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { dinhDangMarkdownMauSoat, layMauSoat } from '../lay-mau-soat.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = resolve(HERE, '..', 'lay-mau-soat.mjs');

let pass = 0;
let fail = 0;
function check(label, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS [lay-mau-soat] ${label}`);
  } else {
    fail += 1;
    console.error(`FAIL [lay-mau-soat] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

export async function chayTestLayMauSoat() {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'lay-mau-soat-')));
  try {
    mkdirSync(join(tmp, 'registry', 'van-ban'), { recursive: true });
    writeFileSync(join(tmp, 'registry', 'cay-xnk.yaml'), '- id: chua-phan-loai\n  ten: Chưa phân loại\n', 'utf8');
    writeFileSync(join(tmp, 'registry', 'co-quan.yaml'), '- ky_hieu: BTC\n  ten: Bộ Tài chính\n- ky_hieu: CHQ\n  ten: Cục Hải quan\n', 'utf8');
    writeFileSync(join(tmp, 'registry', 'nguon-uy-tin.yaml'), 'A:\n  - ten_mien: congbao.chinhphu.vn\nC:\n  - ten_mien: "*"\n', 'utf8');

    for (let i = 1; i <= 30; i += 1) {
      const slug = `${String(i).padStart(2, '0')}-2026-tt-btc`;
      writeFileSync(
        join(tmp, 'registry', 'van-ban', `${slug}.yaml`),
        yaml.dump({
          so_hieu: `${i}/2026/TT-BTC`,
          loai: 'THONG_TU',
          ten: `Thông tư mẫu ${i}`,
          co_quan: 'BTC',
          ngay_ban_hanh: '2026-10-01',
          tinh_trang: 'CON_HIEU_LUC',
          nhanh: ['chua-phan-loai'],
          nguon: [{ url: `https://congbao.chinhphu.vn/${slug}.pdf`, truy_cap: '2026-11-01' }],
          xac_minh: {
            muc: 'NGUON_A',
            hieu_luc_da_doi_chieu: true,
            ngay: '2026-11-01',
            boi: i % 2 === 0 ? 'claude-code@ozvietnam' : 'zcode-glm@ozvietnam',
          },
        }),
        'utf8',
      );
    }

    // Thêm TB-TCHQ và văn bản CHUA đối chiếu -> không được bốc
    writeFileSync(
      join(tmp, 'registry', 'van-ban', '999-tb-tchq-2026.yaml'),
      yaml.dump({
        so_hieu: '999/TB-TCHQ/2026',
        loai: 'THONG_BAO',
        ten: 'Thông báo phân loại',
        co_quan: 'CHQ',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['chua-phan-loai'],
        xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true },
      }),
      'utf8',
    );
    writeFileSync(
      join(tmp, 'registry', 'van-ban', 'chua-doi-chieu.yaml'),
      yaml.dump({
        so_hieu: '88/2026/TT-BTC',
        loai: 'THONG_TU',
        ten: 'Chưa đối chiếu',
        co_quan: 'BTC',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['chua-phan-loai'],
        xac_minh: { muc: 'CHUA_XAC_MINH', hieu_luc_da_doi_chieu: false },
      }),
      'utf8',
    );

    const m1 = layMauSoat({ root: tmp, thang: '2027-02', soLuong: 20 });
    const m2 = layMauSoat({ root: tmp, thang: '2027-02', soLuong: 20 });
    const mKhacThang = layMauSoat({ root: tmp, thang: '2027-03', soLuong: 20 });
    const slugs1 = m1.danh_sach.map((x) => x.slug);
    const slugs2 = m2.danh_sach.map((x) => x.slug);
    const slugs3 = mKhacThang.danh_sach.map((x) => x.slug);
    const md = dinhDangMarkdownMauSoat(m1);

    check(
      '1. Cùng tháng luôn ra đúng cùng 20 văn bản (tất định theo SHA-256), khác tháng ra mẫu khác',
      slugs1.length === 20
      && JSON.stringify(slugs1) === JSON.stringify(slugs2)
      && JSON.stringify(slugs1) !== JSON.stringify(slugs3),
      JSON.stringify({ s1: slugs1.slice(0, 3), s3: slugs3.slice(0, 3) }),
    );

    check(
      '2. Chỉ bốc trong tập đã đối chiếu (hieu_luc_da_doi_chieu=true) và loại TB-TCHQ',
      !slugs1.includes('999-tb-tchq-2026')
      && !slugs1.includes('chua-doi-chieu')
      && md.includes('- [ ] **')
      && md.includes('Sai hiệu lực'),
    );

    const cliOut = JSON.parse(
      execFileSync('node', [CLI_PATH, '--root', tmp, '--thang', '2027-02', '--so-luong', '20', '--json'], { encoding: 'utf8' }),
    );
    check(
      '3. CLI --thang --json xuất đúng 20 mục khớp hoàn toàn',
      JSON.stringify(cliOut.danh_sach.map((x) => x.slug)) === JSON.stringify(slugs1),
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  return { pass, fail };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { pass: p, fail: f } = await chayTestLayMauSoat();
  console.log(`TONG (lay-mau-soat): ${p} PASS, ${f} FAIL`);
  process.exit(f > 0 ? 1 : 0);
}

#!/usr/bin/env node
// Unit & CLI tests (100% offline, dùng kho git giả lập) cho tools/do-tre-vao-so.mjs (V12).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  doTreVaoSo,
  phanLoaiNguonDoTre,
  tinhPhanVi,
  veBangDoTreMarkdown,
} from '../do-tre-vao-so.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = resolve(HERE, '..', 'do-tre-vao-so.mjs');

let pass = 0;
let fail = 0;
function check(label, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS [do-tre-vao-so] ${label}`);
  } else {
    fail += 1;
    console.error(`FAIL [do-tre-vao-so] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function gitCommitWithDate(cwd, relPath, content, commitDateIso) {
  const abs = join(cwd, relPath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
  execFileSync('git', ['add', relPath], { cwd });
  execFileSync('git', ['commit', '-q', '-m', `add ${relPath}`], {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: commitDateIso,
      GIT_COMMITTER_DATE: commitDateIso,
      GIT_AUTHOR_NAME: 'test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'test',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  });
}

export async function chayTestDoTreVaoSo() {
  // 1. Tính trung vị & p90 chuẩn xác
  {
    const pv = tinhPhanVi([1, 2, 3, 4, 10]);
    check(
      '1. tinhPhanVi tính đúng trung vị và mức 90% cho dãy số nguyên',
      pv.so_luong === 5 && pv.trung_vi === 3 && pv.muc_90 === 10 && pv.trung_binh === 4,
      JSON.stringify(pv),
    );
  }

  // 2. Phân loại nhóm nguồn chuẩn
  {
    check(
      '2. phanLoaiNguonDoTre tách đúng 4 nhóm nguồn',
      phanLoaiNguonDoTre({ loai: 'NGHI_DINH', co_quan: 'CP', nguon: [{ url: 'https://congbao.chinhphu.vn/a.pdf' }] }) === 'chinhphu_congbao'
      && phanLoaiNguonDoTre({ loai: 'CONG_VAN', co_quan: 'CHQ', nguon: [{ url: 'https://customs.gov.vn/x' }] }) === 'hai_quan_chq'
      && phanLoaiNguonDoTre({ loai: 'QUYET_DINH', co_quan: 'BCT', nguon: [{ url: 'https://pvtm.gov.vn/x' }] }) === 'bct_pvtm'
      && phanLoaiNguonDoTre({ loai: 'THONG_TU', co_quan: 'BYT', nguon: [] }) === 'bo_nganh_khac',
    );
  }

  // 3. Kho git giả lập: đo độ trễ trong cửa sổ 90 ngày, bỏ TB-TCHQ và văn bản > 90 ngày
  {
    const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'do-tre-test-')));
    try {
      execFileSync('git', ['init', '-q'], { cwd: tmp });
      mkdirSync(join(tmp, 'registry'), { recursive: true });
      writeFileSync(join(tmp, 'registry/co-quan.yaml'), '- ky_hieu: CP\n  ten: Chính phủ\n', 'utf8');
      writeFileSync(join(tmp, 'registry/nguon-uy-tin.yaml'), 'A:\n  - ten_mien: datafiles.chinhphu.vn\nC:\n  - ten_mien: "*"\n', 'utf8');
      gitCommitWithDate(tmp, 'registry/cay-xnk.yaml', '- id: chua-phan-loai\n  ten: Test\n', '2026-10-01T00:00:00Z');
      gitCommitWithDate(tmp, 'registry/van-ban/vb-chinhphu.yaml', [
        'so_hieu: 100/2026/NĐ-CP',
        'loai: NGHI_DINH',
        'co_quan: CP',
        'ngay_ban_hanh: "2026-11-10"',
        'nguon:',
        '  - url: https://datafiles.chinhphu.vn/100.pdf',
      ].join('\n'), '2026-11-12T00:00:00Z'); // độ trễ = 2 ngày
      gitCommitWithDate(tmp, 'registry/van-ban/vb-chq.yaml', [
        'so_hieu: 25000/CHQ-GSQL',
        'loai: CONG_VAN',
        'co_quan: CHQ',
        'ngay_ban_hanh: "2026-12-01"',
        'nguon:',
        '  - url: https://customs.gov.vn/25000',
      ].join('\n'), '2026-12-06T00:00:00Z'); // độ trễ = 5 ngày
      gitCommitWithDate(tmp, 'registry/van-ban/vb-cu-ngoai-90.yaml', [
        'so_hieu: 01/2025/NĐ-CP',
        'loai: NGHI_DINH',
        'co_quan: CP',
        'ngay_ban_hanh: "2025-01-01"',
      ].join('\n'), '2026-12-01T00:00:00Z'); // ngoài cửa sổ 90 ngày -> bỏ qua
      gitCommitWithDate(tmp, 'registry/van-ban/tb-tchq-loai-tru.yaml', [
        'so_hieu: 999/TB-TCHQ',
        'loai: THONG_BAO',
        'co_quan: TCHQ',
        'ngay_ban_hanh: "2026-11-01"',
      ].join('\n'), '2026-12-01T00:00:00Z'); // TB-TCHQ -> bỏ qua

      const kq = doTreVaoSo({ root: tmp, today: '2026-12-13', cuaSoNgay: 90 });
      const md = veBangDoTreMarkdown(kq);
      const cli = spawnSyncJson(tmp);

      check(
        '3. Tính đúng độ trễ từ git log giả lập (chỉ đếm 2 VBQPPL/CV trong 90 ngày, tách nguồn, CLI JSON OK)',
        kq.tong_do === 2
        && kq.tong_quan.trung_vi === 2
        && kq.tong_quan.muc_90 === 5
        && kq.theo_nguon.chinhphu_congbao.so_luong === 1
        && kq.theo_nguon.hai_quan_chq.so_luong === 1
        && md.includes('Độ trễ văn bản mới vào sổ')
        && cli?.tong_do === 2,
        JSON.stringify(kq),
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  return { pass, fail };
}

function spawnSyncJson(rootDir) {
  const { stdout, status } = execFileSyncSafe('node', [CLI_PATH, '--root', rootDir, '--ngay', '2026-12-13', '--json']);
  if (status !== 0) return null;
  return JSON.parse(stdout);
}

function execFileSyncSafe(bin, args) {
  try {
    return { status: 0, stdout: execFileSync(bin, args, { encoding: 'utf8' }) };
  } catch (err) {
    return { status: err.status ?? 1, stdout: err.stdout || '' };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { pass: p, fail: f } = await chayTestDoTreVaoSo();
  console.log(`TONG (do-tre-vao-so): ${p} PASS, ${f} FAIL`);
  process.exit(f > 0 ? 1 : 0);
}

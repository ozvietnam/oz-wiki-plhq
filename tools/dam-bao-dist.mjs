#!/usr/bin/env node
// Tự động dựng dist/ (chỉ dist/, không chạm bao-cao/) nếu bản chụp máy chưa đầy đủ trên đĩa.
// Dùng cho `npm test` (pretest) sau khi tắt commit dist/ lên main (C2 #1164).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/registry.mjs';

/** Trả true nếu dist/manifest.json và toàn bộ tệp kê khai trong manifest.tep đều tồn tại trên đĩa. */
export function kiemTraDistSanSang(root = ROOT) {
  const distDir = join(root, 'dist');
  const manifestPath = join(distDir, 'manifest.json');
  const registryPath = join(distDir, 'registry.json');
  if (!existsSync(manifestPath) || !existsSync(registryPath)) return false;
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const names = Object.keys(manifest?.tep || {});
    if (names.length === 0) return false;
    return names.every((name) => existsSync(join(distDir, name)));
  } catch {
    return false;
  }
}

/** Bảo đảm thư mục dist/ đủ 17+1 tệp; tự chạy `tools/dung.mjs --chi-dist` nếu thiếu hoặc truyền `--force`. */
export function damBaoDistSanSang({ root = ROOT, outRoot = root, force = false } = {}) {
  if (!force && kiemTraDistSanSang(outRoot)) {
    return { da_co_san: true, da_dung_lai: false };
  }
  execFileSync('node', [join(ROOT, 'tools', 'dung.mjs'), '--root', root, '--out', outRoot, '--chi-dist'], {
    cwd: root,
    stdio: 'inherit',
  });
  return { da_co_san: false, da_dung_lai: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const force = process.argv.includes('--force');
  damBaoDistSanSang({ root: ROOT, force });
}

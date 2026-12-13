#!/usr/bin/env node
// CLI so sánh 2 bản chụp dist/ để sinh `bang-thay-doi@1` tất định.
//   node tools/bang-thay-doi.mjs --tu-dist <dirA> --den-dist <dirB> [--ngay YYYY-MM-DD] [--out <file.json>] [--markdown <file.md|->] [--json]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { homNay, ROOT } from './lib/registry.mjs';
import { dinhDangMarkdownBangThayDoi, docBanChupDist, dungBangThayDoi } from './lib/bang-thay-doi.mjs';

export function docThamSoCli(argv) {
  const opts = {
    tuDist: null,
    denDist: join(ROOT, 'dist'),
    ngay: homNay(),
    out: null,
    markdown: null,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--tu-dist' && argv[i + 1]) opts.tuDist = resolve(argv[++i]);
    else if (a === '--den-dist' && argv[i + 1]) opts.denDist = resolve(argv[++i]);
    else if (a === '--ngay' && argv[i + 1]) opts.ngay = argv[++i];
    else if (a === '--out' && argv[i + 1]) opts.out = resolve(argv[++i]);
    else if (a === '--markdown' && argv[i + 1]) opts.markdown = argv[++i];
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help) {
    console.log('Cách dùng: node tools/bang-thay-doi.mjs [--tu-dist <dirA>] [--den-dist <dirB>] [--ngay YYYY-MM-DD] [--out <file.json>] [--markdown <file.md|->] [--json]');
    process.exit(0);
  }
  const prevSnapshot = opts.tuDist ? docBanChupDist(opts.tuDist) : null;
  const curSnapshot = docBanChupDist(opts.denDist);
  if (!curSnapshot) {
    console.error(`Không tìm thấy dist/registry.json tại ${opts.denDist}`);
    process.exit(1);
  }
  const ketQua = dungBangThayDoi({ prevSnapshot, curSnapshot, today: opts.ngay });
  if (opts.out) {
    mkdirSync(dirname(opts.out), { recursive: true });
    writeFileSync(opts.out, JSON.stringify(ketQua, null, 2) + '\n', 'utf8');
  }
  const md = dinhDangMarkdownBangThayDoi(ketQua);
  if (opts.markdown === '-') process.stdout.write(md);
  else if (opts.markdown) {
    const outMd = resolve(opts.markdown);
    mkdirSync(dirname(outMd), { recursive: true });
    writeFileSync(outMd, md, 'utf8');
  }
  if (opts.json) process.stdout.write(JSON.stringify(ketQua, null, 2) + '\n');
  else if (!opts.markdown) process.stdout.write(md);
}

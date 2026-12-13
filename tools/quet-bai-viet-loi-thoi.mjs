#!/usr/bin/env node
// CLI quét bài viết SEO / website / wiki dẫn văn bản hết hiệu lực quá 7 ngày (Q2-3 / Q2-Đ4).
//   node tools/quet-bai-viet-loi-thoi.mjs --thu-muc <dir> [--hom-nay YYYY-MM-DD] [--han-ngay 7] [--strict-sla] [--json]
//   node tools/quet-bai-viet-loi-thoi.mjs --tu-json <posts.json> [--bang-thay-doi dist/bang-thay-doi.json] [--strict-sla] [--json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { homNay, napSo, ROOT } from './lib/registry.mjs';
import {
  dinhDangMarkdownQuetBaiViet,
  docBaiVietTuJson,
  docBaiVietTuThuMuc,
  quetBaiVietLoiThoi,
} from './lib/quet-bai-viet-loi-thoi.mjs';

export function docThamSoCli(argv) {
  const opts = {
    thuMuc: null,
    thuMucList: [],
    tuJson: null,
    bangThayDoi: null,
    root: ROOT,
    homNay: homNay(),
    hanNgay: 7,
    strictSla: false,
    markdown: null,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--thu-muc' && argv[i + 1]) {
      const p = resolve(argv[++i]);
      if (!opts.thuMuc) opts.thuMuc = p;
      opts.thuMucList.push(p);
    }
    else if (a === '--tu-json' && argv[i + 1]) opts.tuJson = resolve(argv[++i]);
    else if (a === '--bang-thay-doi' && argv[i + 1]) opts.bangThayDoi = resolve(argv[++i]);
    else if (a === '--root' && argv[i + 1]) opts.root = resolve(argv[++i]);
    else if (a === '--hom-nay' && argv[i + 1]) opts.homNay = argv[++i];
    else if (a === '--han-ngay' && argv[i + 1]) opts.hanNgay = Number(argv[++i]);
    else if (a === '--strict-sla') opts.strictSla = true;
    else if (a === '--markdown' && argv[i + 1]) opts.markdown = argv[++i];
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
  }
  return opts;
}

function taiRegistryNguon(rootDir) {
  const distReg = join(rootDir, 'dist', 'registry.json');
  if (existsSync(distReg)) return JSON.parse(readFileSync(distReg, 'utf8'));
  const so = napSo(rootDir);
  return { van_ban: so.vanBan };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help || (!opts.thuMuc && !opts.tuJson)) {
    console.log('Cách dùng: node tools/quet-bai-viet-loi-thoi.mjs (--thu-muc <dir> | --tu-json <file.json>) [--hom-nay YYYY-MM-DD] [--han-ngay 7] [--strict-sla] [--markdown <file|->] [--json]');
    process.exit(opts.help ? 0 : 2);
  }
  const reg = taiRegistryNguon(opts.root);
  const btd = opts.bangThayDoi && existsSync(opts.bangThayDoi)
    ? JSON.parse(readFileSync(opts.bangThayDoi, 'utf8'))
    : null;
  const baiViet = opts.tuJson
    ? docBaiVietTuJson(readFileSync(opts.tuJson, 'utf8'))
    : opts.thuMucList.flatMap((dir) => docBaiVietTuThuMuc(dir));
  const kq = quetBaiVietLoiThoi({
    baiViet,
    registryJson: reg,
    bangThayDoi: btd,
    homNayNgay: opts.homNay,
    hanNgay: opts.hanNgay,
  });
  const md = dinhDangMarkdownQuetBaiViet(kq);
  if (opts.markdown === '-') process.stdout.write(md);
  else if (opts.markdown) {
    const outMd = resolve(opts.markdown);
    mkdirSync(dirname(outMd), { recursive: true });
    writeFileSync(outMd, md, 'utf8');
  }
  if (opts.json) process.stdout.write(JSON.stringify(kq, null, 2) + '\n');
  else if (!opts.markdown) process.stdout.write(md);
  if (opts.strictSla && !kq.dat_sla_7_ngay) process.exit(1);
}

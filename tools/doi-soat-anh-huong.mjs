#!/usr/bin/env node
// CLI đối soát một chiều 0-PII từ `bang-thay-doi@1` sang danh sách lô hàng mở hoặc tập đồng bộ hs-code-api.
//   node tools/doi-soat-anh-huong.mjs --bang-thay-doi dist/bang-thay-doi.json --lo-hang lo-hang.json [--json]
//   node tools/doi-soat-anh-huong.mjs --bang-thay-doi dist/bang-thay-doi.json --che-do hs-code-api [--json]
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { doiSoatDanhSachLoHang, trichTapDongBoHsCodeApi } from './lib/doi-soat-anh-huong.mjs';

export function docThamSoCli(argv) {
  const opts = {
    bangThayDoi: resolve('dist', 'bang-thay-doi.json'),
    loHang: null,
    cheDo: 'erp-xnk',
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--bang-thay-doi' && argv[i + 1]) opts.bangThayDoi = resolve(argv[++i]);
    else if (a === '--lo-hang' && argv[i + 1]) opts.loHang = resolve(argv[++i]);
    else if (a === '--che-do' && argv[i + 1]) opts.cheDo = argv[++i];
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help || (opts.cheDo !== 'hs-code-api' && !opts.loHang)) {
    console.log('Cách dùng: node tools/doi-soat-anh-huong.mjs [--bang-thay-doi dist/bang-thay-doi.json] (--lo-hang <file.json> | --che-do hs-code-api) [--json]');
    process.exit(opts.help ? 0 : 2);
  }
  if (!existsSync(opts.bangThayDoi)) {
    console.error(`Không tìm thấy tệp bảng thay đổi: ${opts.bangThayDoi}`);
    process.exit(1);
  }
  const btd = JSON.parse(readFileSync(opts.bangThayDoi, 'utf8'));
  let kq;
  if (opts.cheDo === 'hs-code-api') {
    kq = trichTapDongBoHsCodeApi(btd);
  } else {
    const ds = JSON.parse(readFileSync(opts.loHang, 'utf8'));
    kq = doiSoatDanhSachLoHang(btd, Array.isArray(ds) ? ds : (ds?.lo_hang || []));
  }
  if (opts.json) {
    process.stdout.write(JSON.stringify(kq, null, 2) + '\n');
  } else if (opts.cheDo === 'hs-code-api') {
    console.log(`hs-code-api cần dựng lại: ${kq.tong_ma_hs_can_dung_lai} mã HS (${kq.van_ban_thay_doi.length} văn bản đổi).`);
  } else {
    console.log(`Đối soát ${kq.tong_lo_kiem} lô: ${kq.tong_lo_anh_huong} lô bị ảnh hưởng (CAN_RA_SOAT_PHAP_LY).`);
  }
}

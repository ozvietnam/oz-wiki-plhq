#!/usr/bin/env node
// CLI chạy Quy trình "Dream Data" Ngủ mơ an toàn (`ngu-mo-plhq@1`):
//   node tools/ngu-mo-plhq.mjs [--json] [--markdown <path>] [--strict] [--root <dir>]
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { homNay, napSo, ROOT } from './lib/registry.mjs';
import { chayNguMoTatDinh, kiemTraKhoDreamDeXuat } from './lib/ngu-mo-plhq.mjs';

function parseArgs(argv) {
  const out = { json: false, strict: false, markdownPath: null, root: ROOT };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (a === '--strict') out.strict = true;
    else if (a === '--markdown' && argv[i + 1]) out.markdownPath = resolve(argv[++i]);
    else if (a === '--root' && argv[i + 1]) out.root = resolve(argv[++i]);
  }
  return out;
}

export function xuatMarkdownBaoCaoNguMo(kqTatDinh, kqKhoDream) {
  const lines = [
    `# Báo cáo Ngủ Mơ Tri Thức An Toàn (${kqTatDinh.chuan}) — ${kqTatDinh.phien_ban}`,
    '',
    `- **Thời gian chạy tất định (` + '`0 token LLM`' + `):** \`${kqTatDinh.thoi_gian_ms}ms\``,
    `- **Điểm neo điều khoản kiểm vân tay SHA-256:** \`${kqTatDinh.kiem_van_tay.tong_diem_kiem}\` (lệch vân tay: \`${kqTatDinh.kiem_van_tay.so_lech_van_tay}\`, cảnh báo biến động điều: \`${kqTatDinh.kiem_van_tay.so_canh_bao_bien_dong}\`)`,
    `- **Văn bản nguồn A có sửa đổi/bãi bỏ chờ bóc cạnh cấp điều:** \`${kqTatDinh.thieu_sua_doi_dieu.tong}\``,
    `- **Văn bản còn hiệu lực chưa có hồ sơ Wiki:** \`${kqTatDinh.van_ban_mo_coi.tong_con_hieu_luc_chua_co_wiki}\` (\`${kqTatDinh.van_ban_mo_coi.so_nhanh_uu_tien_co_nguon_a}\` nhánh ưu tiên có nguồn A / danh mục HS)`,
    `- **Khu cách ly đề xuất Dream (\`data/dream-de-xuat/\`):** \`${kqKhoDream.soTep}\` tệp (lỗi cổng kiểm byte/PROV-O: \`${kqKhoDream.loi.length}\`)`,
    '',
  ];
  if (kqTatDinh.van_ban_mo_coi.goi_viec_tong_hop.length > 0) {
    lines.push('## Top nhánh ưu tiên tổng hợp hồ sơ mới', '');
    for (const g of kqTatDinh.van_ban_mo_coi.goi_viec_tong_hop.slice(0, 10)) {
      const mau = g.van_ban_mau.slice(0, 4).map((x) => x.so_hieu).join(', ');
      lines.push(`- \`${g.nhanh}\`: **${g.so_van_ban_uu_tien}** văn bản ưu tiên (ví dụ: ${mau})`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = parseArgs(process.argv.slice(2));
  const so = napSo(args.root);
  const kqTatDinh = chayNguMoTatDinh(so, args.root, homNay());
  const kqKhoDream = kiemTraKhoDreamDeXuat(so, args.root);
  const md = xuatMarkdownBaoCaoNguMo(kqTatDinh, kqKhoDream);

  if (args.markdownPath) {
    writeFileSync(args.markdownPath, `${md}\n`, 'utf8');
  }
  if (args.json) {
    console.log(JSON.stringify({ tat_dinh: kqTatDinh, kho_dream_de_xuat: kqKhoDream }, null, 2));
  } else {
    console.log(md);
  }

  if (args.strict && (kqTatDinh.kiem_van_tay.so_lech_van_tay > 0 || !kqKhoDream.hopLe)) {
    process.exit(1);
  }
}

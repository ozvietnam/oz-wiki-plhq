#!/usr/bin/env node
// Công cụ rút 20 văn bản ngẫu nhiên có hạt giống theo tháng (`V13`) để người làm nghiệp vụ soát mẫu nguồn gốc.
// Cùng `--thang YYYY-MM` luôn cho đúng cùng một danh sách. Không bốc TB-TCHQ cá biệt.
//   node tools/lay-mau-soat.mjs [--thang YYYY-MM] [--so-luong 20] [--json] [--markdown <file|->] [--mo-the] [--repo <owner/repo>]
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bacNguon, homNay, napSo, ROOT } from './lib/registry.mjs';

const RE_THANG = /^\d{4}-\d{2}$/;

function laTbTchq(d) {
  return d?.loai === 'THONG_BAO' && /TB-(?:TCHQ|CHQ)/i.test(String(d?.so_hieu || ''));
}

export function thangHienTaiVn() {
  return homNay().slice(0, 7);
}

export function layMauSoat({ root = ROOT, thang = thangHienTaiVn(), soLuong = 20, so = null } = {}) {
  const th = String(thang || '').trim();
  if (!RE_THANG.test(th)) {
    throw new Error(`--thang không hợp lệ (cần YYYY-MM): "${th}"`);
  }
  const n = Number.isInteger(soLuong) && soLuong > 0 ? soLuong : 20;
  const registry = so || napSo(resolve(root));

  const ungVien = (registry.vanBan || []).filter((d) => {
    if (laTbTchq(d)) return false;
    return d?.xac_minh?.hieu_luc_da_doi_chieu === true;
  });

  const xepHang = ungVien
    .map((d) => ({
      hash: createHash('sha256').update(`${th}:${d._slug}`).digest('hex'),
      doc: d,
    }))
    .sort((a, b) => a.hash.localeCompare(b.hash) || a.doc._slug.localeCompare(b.doc._slug))
    .slice(0, n)
    .map(({ hash, doc }) => {
      const urlBacA = (doc.nguon || [])
        .map((x) => (typeof x === 'string' ? x : x?.url || ''))
        .find((u) => u && bacNguon(u, registry.nguon) === 'A')
        || (doc.nguon?.[0]?.url || doc.nguon?.[0] || null);
      return {
        so_hieu: doc.so_hieu,
        slug: doc._slug,
        file: doc._file,
        loai: doc.loai,
        co_quan: doc.co_quan || null,
        tinh_trang: doc.tinh_trang,
        ngay_ban_hanh: doc.ngay_ban_hanh || null,
        het_hieu_luc_tu: doc.het_hieu_luc_tu || null,
        url_nguon: urlBacA,
        doi_chieu_boi: doc.xac_minh?.boi || null,
        doi_chieu_ngay: doc.xac_minh?.ngay || null,
        hat_giong: hash.slice(0, 12),
      };
    });

  return {
    thang: th,
    tong_ung_vien_da_doi_chieu: ungVien.length,
    so_luong: xepHang.length,
    danh_sach: xepHang,
  };
}

export function dinhDangMarkdownMauSoat(kq) {
  const lines = [
    `# Soát mẫu đối chiếu nguồn gốc — Tháng ${kq.thang}`,
    '',
    `- **Hạt giống tất định**: \`${kq.thang}\` (cùng tháng luôn cho đúng cùng một danh sách)`,
    `- **Quần thể rút mẫu**: ${kq.tong_ung_vien_da_doi_chieu} văn bản quy phạm & công văn đã đánh dấu \`hieu_luc_da_doi_chieu: true\` (loại trừ \`TB-TCHQ\`)`,
    `- **Hướng dẫn cho người làm nghiệp vụ**: Mở liên kết nguồn chính thống, đối chiếu **tình trạng hiệu lực** và **ngày hiệu lực / hết hiệu lực** rồi tích từng dòng. Nếu phát hiện sai lệch, mở thẻ theo mẫu \`Sai hiệu lực\` và gắn nhãn \`sai-hieu-luc\`.`,
    '',
  ];

  for (const v of kq.danh_sach || []) {
    const nguonLink = v.url_nguon ? ` · [Nguồn gốc](${v.url_nguon})` : '';
    const han = v.het_hieu_luc_tu ? `, hết HL \`${v.het_hieu_luc_tu}\`` : '';
    lines.push(
      `- [ ] **${v.so_hieu}** (\`${v.tinh_trang}\`${han} · \`${v.co_quan || '—'}\` · agent \`${v.doi_chieu_boi || '—'}\`)${nguonLink} — tệp \`${v.file}\``,
    );
  }

  return `${lines.join('\n')}\n`;
}

function docThamSoCli(argv) {
  const opts = {
    root: ROOT,
    thang: thangHienTaiVn(),
    soLuong: 20,
    json: false,
    markdown: null,
    moThe: false,
    repo: process.env.GITHUB_REPOSITORY || 'ozvietnam/oz-wiki-plhq',
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--mo-the') opts.moThe = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--root' && argv[i + 1]) opts.root = resolve(argv[++i]);
    else if (a === '--thang' && argv[i + 1]) opts.thang = argv[++i];
    else if (a === '--so-luong' && argv[i + 1]) opts.soLuong = Number(argv[++i]);
    else if (a === '--markdown' && argv[i + 1]) opts.markdown = argv[++i];
    else if (a === '--repo' && argv[i + 1]) opts.repo = argv[++i];
  }
  return opts;
}

function moHoacBoQuaTheGithub({ kq, repo, markdownPath }) {
  const title = `[soát-mẫu] Đối chiếu ngẫu nhiên ${kq.so_luong} văn bản — ${kq.thang}`;
  const existing = JSON.parse(
    execFileSync(
      'gh',
      ['issue', 'list', '--repo', repo, '--state', 'all', '--search', `in:title "${title}"`, '--limit', '5', '--json', 'number,title,url'],
      { encoding: 'utf8', timeout: 15000 },
    ) || '[]',
  );
  const match = existing.find((x) => x.title === title);
  if (match) return { action: 'da_ton_tai', number: match.number, url: match.url };

  const url = execFileSync(
    'gh',
    ['issue', 'create', '--repo', repo, '--title', title, '--label', 'can-nguoi-nghe,luong:hieu-luc', '--body-file', markdownPath],
    { encoding: 'utf8', timeout: 15000 },
  ).trim();
  return { action: 'da_tao', url };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help) {
    console.log('Cách dùng: node tools/lay-mau-soat.mjs [--thang YYYY-MM] [--so-luong 20] [--json] [--markdown <file|->] [--mo-the] [--repo <owner/repo>]');
    process.exit(0);
  }
  const kq = layMauSoat({ root: opts.root, thang: opts.thang, soLuong: opts.soLuong });
  const md = dinhDangMarkdownMauSoat(kq);
  const mdOutPath = opts.markdown && opts.markdown !== '-' ? resolve(opts.markdown) : resolve('/tmp', `soat-mau-${kq.thang}.md`);

  if ((opts.markdown && opts.markdown !== '-') || opts.moThe) {
    mkdirSync(dirname(mdOutPath), { recursive: true });
    writeFileSync(mdOutPath, md, 'utf8');
  }
  if (opts.markdown === '-' && !opts.json) process.stdout.write(md);

  let issueInfo = null;
  if (opts.moThe) {
    issueInfo = moHoacBoQuaTheGithub({ kq, repo: opts.repo, markdownPath: mdOutPath });
  }

  if (opts.json) {
    console.log(JSON.stringify({ ...kq, ...(issueInfo ? { issue: issueInfo } : {}) }, null, 2));
  } else if (opts.markdown !== '-') {
    console.log(`Đã rút ${kq.so_luong} văn bản mẫu cho tháng ${kq.thang}${issueInfo ? ` (${issueInfo.action}: ${issueInfo.url})` : ''}`);
  }
}

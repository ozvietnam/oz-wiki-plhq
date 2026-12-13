#!/usr/bin/env node
// Công cụ đo độ trễ văn bản mới vào sổ (`V12`):
// Với văn bản ban hành trong 90 ngày gần nhất (không tính TB-TCHQ cá biệt):
//   độ trễ (ngày) = ngày tệp YAML xuất hiện lần đầu trong lịch sử git (`--diff-filter=A`) - ngay_ban_hanh.
//   node tools/do-tre-vao-so.mjs [--ngay YYYY-MM-DD] [--cua-so 90] [--json] [--markdown <file|->] [--root <dir>]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { homNay, napSo, ROOT } from './lib/registry.mjs';

const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/;
const MS_NGAY = 86400000;

export const NHAN_NGUON_DO_TRE = Object.freeze({
  chinhphu_congbao: 'Chính phủ / Công báo',
  bct_pvtm: 'Bộ Công Thương / Cục PVTM',
  hai_quan_chq: 'Cục Hải quan (CHQ)',
  bo_nganh_khac: 'Bộ / Ngành khác',
});

function laTbTchq(d) {
  return d?.loai === 'THONG_BAO' && /TB-(?:TCHQ|CHQ)/i.test(String(d?.so_hieu || ''));
}

function truNgay(ngay, soNgay) {
  const d = new Date(`${ngay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - soNgay);
  return d.toISOString().slice(0, 10);
}

function hieuNgay(tuNgay, denNgay) {
  return Math.round((Date.parse(`${denNgay}T00:00:00Z`) - Date.parse(`${tuNgay}T00:00:00Z`)) / MS_NGAY);
}

export function tinhPhanVi(values = []) {
  const ds = (Array.isArray(values) ? values : [])
    .map(Number)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  const n = ds.length;
  if (n === 0) {
    return { so_luong: 0, trung_vi: null, muc_90: null, trung_binh: null, toi_thieu: null, toi_da: null };
  }
  const p50 = ds[Math.min(n - 1, Math.max(0, Math.ceil(0.5 * n) - 1))];
  const p90 = ds[Math.min(n - 1, Math.max(0, Math.ceil(0.9 * n) - 1))];
  const sum = ds.reduce((acc, x) => acc + x, 0);
  return {
    so_luong: n,
    trung_vi: p50,
    muc_90: p90,
    trung_binh: Number((sum / n).toFixed(1)),
    toi_thieu: ds[0],
    toi_da: ds[n - 1],
  };
}

export function phanLoaiNguonDoTre(doc) {
  const urls = (Array.isArray(doc?.nguon) ? doc.nguon : [])
    .map((x) => (typeof x === 'string' ? x : x?.url || ''))
    .join(' ')
    .toLowerCase();
  const cq = String(doc?.co_quan || '').toUpperCase();

  if (cq === 'CHQ' || cq === 'TCHQ' || /customs\.gov\.vn/.test(urls)) return 'hai_quan_chq';
  if (/pvtm\.gov\.vn|moit\.gov\.vn/.test(urls) || cq === 'BCT') return 'bct_pvtm';
  if (/(?:congbao|vanban|datafiles)\.chinhphu\.vn/.test(urls) || ['CP', 'QH', 'TTG', 'UBTVQH'].includes(cq)) {
    return 'chinhphu_congbao';
  }
  return 'bo_nganh_khac';
}

export function layNgayVaoSoTuGit(root = ROOT) {
  const map = new Map();
  let raw = '';
  try {
    raw = execFileSync(
      'git',
      ['log', '--diff-filter=A', '--format=COMMIT:%cs', '--name-only', '--', 'registry/van-ban/'],
      { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
    );
  } catch {
    return map;
  }

  let curDate = null;
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    if (s.startsWith('COMMIT:')) {
      const d = s.slice('COMMIT:'.length).trim();
      curDate = RE_NGAY.test(d) ? d : null;
      continue;
    }
    if (curDate && s.startsWith('registry/van-ban/') && s.endsWith('.yaml')) {
      const prev = map.get(s);
      if (!prev || curDate < prev) {
        map.set(s, curDate);
      }
    }
  }
  return map;
}

export function doTreVaoSo({ root = ROOT, today = homNay(), cuaSoNgay = 90, so = null, ngayVaoSoMap = null } = {}) {
  const baseRoot = resolve(root);
  const soRegistry = so || napSo(baseRoot);
  const gitMap = ngayVaoSoMap || layNgayVaoSoTuGit(baseRoot);
  const tuNgay = truNgay(today, cuaSoNgay);

  const mau = [];
  for (const d of soRegistry.vanBan || []) {
    if (laTbTchq(d)) continue;
    const ngayBh = d.ngay_ban_hanh ? String(d.ngay_ban_hanh).trim() : '';
    if (!RE_NGAY.test(ngayBh) || ngayBh < tuNgay || ngayBh > today) continue;
    const ngayVao = gitMap.get(d._file);
    if (!ngayVao || !RE_NGAY.test(ngayVao)) continue;
    const tre = Math.max(0, hieuNgay(ngayBh, ngayVao));
    mau.push({
      so_hieu: d.so_hieu,
      slug: d._slug,
      co_quan: d.co_quan || null,
      nguon_nhom: phanLoaiNguonDoTre(d),
      ngay_ban_hanh: ngayBh,
      ngay_vao_so: ngayVao,
      do_tre_ngay: tre,
    });
  }

  mau.sort((a, b) => b.do_tre_ngay - a.do_tre_ngay || a.slug.localeCompare(b.slug));

  const theo_nguon = {};
  for (const nhom of Object.keys(NHAN_NGUON_DO_TRE)) {
    theo_nguon[nhom] = tinhPhanVi(mau.filter((x) => x.nguon_nhom === nhom).map((x) => x.do_tre_ngay));
  }

  return {
    ngay: today,
    cua_so_ngay: cuaSoNgay,
    tu_ngay: tuNgay,
    tong_do: mau.length,
    tong_quan: tinhPhanVi(mau.map((x) => x.do_tre_ngay)),
    theo_nguon,
    cham_nhat: mau.slice(0, 10),
  };
}

function fmtNgay(val) {
  return val === null || val === undefined ? '—' : `${val} ngày`;
}

export function veBangDoTreMarkdown(kq) {
  const tq = kq?.tong_quan || {};
  const lines = [
    `## Độ trễ văn bản mới vào sổ (${kq?.cua_so_ngay ?? 90} ngày gần nhất tính đến ${kq?.ngay || ''})`,
    '',
    `- **Số văn bản đo được** (loại trừ \`TB-TCHQ\`): **${kq?.tong_do ?? 0}** · **Trung vị**: **${fmtNgay(tq.trung_vi)}** · **Mức 90%**: **${fmtNgay(tq.muc_90)}** · **Trung bình**: ${fmtNgay(tq.trung_binh)}`,
    '',
    '| Nhóm nguồn | Số văn bản | Trung vị | Mức 90% | Trung bình |',
    '|---|---:|---:|---:|---:|',
  ];

  for (const [nhom, nhan] of Object.entries(NHAN_NGUON_DO_TRE)) {
    const s = kq?.theo_nguon?.[nhom] || {};
    lines.push(`| ${nhan} | ${s.so_luong ?? 0} | ${fmtNgay(s.trung_vi)} | ${fmtNgay(s.muc_90)} | ${fmtNgay(s.trung_binh)} |`);
  }

  if (Array.isArray(kq?.cham_nhat) && kq.cham_nhat.length > 0) {
    lines.push('', '### Văn bản trễ cao nhất trong cửa sổ 90 ngày', '');
    for (const x of kq.cham_nhat.slice(0, 5)) {
      lines.push(`- **${x.so_hieu}** (\`${NHAN_NGUON_DO_TRE[x.nguon_nhom] || x.nguon_nhom}\`): ban hành \`${x.ngay_ban_hanh}\` → vào sổ \`${x.ngay_vao_so}\` (**${x.do_tre_ngay} ngày**)`);
    }
  }

  return `${lines.join('\n')}\n`;
}

function docThamSoCli(argv) {
  const opts = { root: ROOT, today: homNay(), cuaSoNgay: 90, json: false, markdown: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--root' && argv[i + 1]) opts.root = resolve(argv[++i]);
    else if (a === '--ngay' && argv[i + 1]) opts.today = argv[++i];
    else if (a === '--cua-so' && argv[i + 1]) opts.cuaSoNgay = Number(argv[++i]);
    else if (a === '--markdown' && argv[i + 1]) opts.markdown = argv[++i];
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help) {
    console.log('Cách dùng: node tools/do-tre-vao-so.mjs [--ngay YYYY-MM-DD] [--cua-so 90] [--json] [--markdown <file|->] [--root <dir>]');
    process.exit(0);
  }
  const kq = doTreVaoSo({ root: opts.root, today: opts.today, cuaSoNgay: opts.cuaSoNgay });
  const md = veBangDoTreMarkdown(kq);
  if (opts.markdown) {
    if (opts.markdown === '-') {
      if (!opts.json) process.stdout.write(md);
    } else {
      mkdirSync(dirname(resolve(opts.markdown)), { recursive: true });
      writeFileSync(resolve(opts.markdown), md, 'utf8');
    }
  }
  if (opts.json) console.log(JSON.stringify(kq, null, 2));
  else if (opts.markdown !== '-') process.stdout.write(md);
}

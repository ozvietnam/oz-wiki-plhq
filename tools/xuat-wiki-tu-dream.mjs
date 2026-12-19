#!/usr/bin/env node
// Xuất trang `wiki/sources/<slug>.md` tất định từ khu cách ly đề xuất Dream đã duyệt
// (`data/dream-de-xuat/*.dream.json` với `trang_thai === 'DA_DUYET'` và `ket_qua_soat_cheo === 'DAT'`),
// đối chiếu khớp byte SHA-256 nguồn bậc A (`data/dieu-khoan-day-du/`), chặn 0% rò rỉ `hs-code-api`
// và chặn sinh điểm mù `WIKI_NHAC_CHUA_DANG_KY` / liên kết gãy `L05`.
//
//   node tools/xuat-wiki-tu-dream.mjs [--dry-run] [--write] [--slug <slug>] [--json] [--root <dir>]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { RE_TU_CAM_HS_API } from './chay-ngu-mo-pha-2.mjs';
import { RE_SO_HIEU } from './diem-mu.mjs';
import { docDieuKhoanDayDu } from './lib/dieu-khoan-dist.mjs';
import { homNay, khoa, napSo, ROOT } from './lib/registry.mjs';
import { idDieuKhoan, tinhVanTay } from './lib/van-tay.mjs';

const ANH_XA_NHANH_SANG_WIKI = {
  'bo-may': ['concepts/co-quan-tiep-nhan-sau-sap-nhap', 'summary/khung-thu-tuc-hai-quan'],
  'hai-quan/kiem-tra-giam-sat': ['concepts/kiem-tra-sau-thong-quan-va-aeo', 'summary/khung-thu-tuc-hai-quan'],
  'hai-quan/mot-cua': ['concepts/thu-tuc-hai-quan-xnk', 'summary/khung-thu-tuc-hai-quan'],
  'hai-quan/thu-tuc': ['concepts/thu-tuc-hai-quan-xnk', 'summary/khung-thu-tuc-hai-quan'],
  'kiem-tra-chuyen-nganh/an-toan-thuc-pham': ['concepts/kiem-tra-nha-nuoc-an-toan-thuc-pham', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'kiem-tra-chuyen-nganh/bca': ['concepts/ktcl-bca-2026', 'concepts/thiet-bi-pccc', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'kiem-tra-chuyen-nganh/bct': ['concepts/ktcl-bct-2026', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'kiem-tra-chuyen-nganh/bkhcn': ['concepts/ktcl-bkhcn-2026', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'kiem-tra-chuyen-nganh/bnnmt': ['concepts/ktcl-bnnmt-2026', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'kiem-tra-chuyen-nganh/bxd': ['concepts/kiem-tra-chat-luong-bxd', 'concepts/ktcl-bxd-vlxd-2026', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'kiem-tra-chuyen-nganh/byt': ['concepts/ktcl-byt-attp-2024', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'kiem-tra-chuyen-nganh/khung-chat-luong': ['concepts/kiem-tra-chuyen-nganh', 'concepts/muc-do-rui-ro-hang-hoa', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'kiem-tra-chuyen-nganh/kiem-dich': ['concepts/kiem-dich-dong-thuc-vat', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'phong-ve-thuong-mai/chong-ban-pha-gia': ['concepts/thue-chong-ban-pha-gia-thep', 'summary/khung-thu-tuc-hai-quan'],
  'quan-ly-ngoai-thuong': ['concepts/thu-tuc-hai-quan-xnk', 'concepts/xuat-nhap-khau-tai-cho'],
  'quan-ly-ngoai-thuong/giay-phep': ['concepts/kiem-tra-chuyen-nganh', 'concepts/thu-tuc-hai-quan-xnk'],
  'quan-ly-ngoai-thuong/hang-da-qua-su-dung': ['concepts/hang-cu-cam-nhap-khau', 'summary/khung-kiem-tra-chuyen-nganh-2026'],
  'thue/luat-thue': ['concepts/thue-gtgt-hang-nhap-khau', 'concepts/mien-thue-xuat-nhap-khau', 'summary/khung-thu-tuc-hai-quan'],
  'thue/mien-giam-hoan': ['concepts/mien-thue-xuat-nhap-khau', 'summary/khung-thu-tuc-hai-quan'],
  'thue/thue-noi-dia-khau-nk': ['concepts/thue-gtgt-hang-nhap-khau', 'summary/khung-thu-tuc-hai-quan'],
  'thue/thue-noi-dia-khau-nk/thue-bvmt': ['concepts/thue-bao-ve-moi-truong-hang-nhap-khau', 'summary/khung-thu-tuc-hai-quan'],
  'thue/thue-noi-dia-khau-nk/thue-ttdb': ['concepts/thue-gtgt-hang-nhap-khau', 'summary/khung-thu-tuc-hai-quan'],
};

const TRONG_SO_LOAI = {
  HIEN_PHAP: 5,
  LUAT: 5,
  NGHI_DINH: 4,
  PHAP_LENH: 4,
  NGHI_QUYET: 4,
  THONG_TU: 3,
  THONG_TU_LIEN_TICH: 3,
  QUYET_DINH: 2,
  CHI_THI: 2,
  CONG_VAN: 1,
};

function taoSlugTag(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function dinhDangNgayVn(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || 'chưa rõ');
}

function chuoiChiChuaSoHieuDaDangKy(text, daDangKySet) {
  const matches = String(text || '').match(RE_SO_HIEU) || [];
  return matches.every((m) => daDangKySet.has(khoa(m)));
}

function chuanHoaTieuDe(doc) {
  const raw = `${doc.so_hieu} — ${String(doc.ten || '').replace(/\s+/g, ' ').trim()}`;
  if (raw.length <= 120) return raw;
  return `${raw.slice(0, 117).replace(/\s+\S*$/, '')}...`;
}

function tachMucLucDieuKhoan(clauses, daDangKySet, limit = 15) {
  const out = [];
  const seenDieu = new Set();
  for (const c of clauses || []) {
    if (c.dieu == null || seenDieu.has(c.dieu)) continue;
    const raw = String(c.noi_dung || '').replace(/\s+/g, ' ').trim();
    const m = raw.match(/^(Điều\s+\d+[a-z]?\.?\s+[^.!?;:\n]{4,110})/iu);
    if (!m) continue;
    const heading = m[1].trim();
    if (!chuoiChiChuaSoHieuDaDangKy(heading, daDangKySet)) continue;
    seenDieu.add(c.dieu);
    out.push({ dieu: c.dieu, heading, trang: c.trang_pdf ?? null });
    if (out.length >= limit) break;
  }
  return out;
}

function thuThapLienKetNoiBo(doc, existingTargets, targetsByKhoa) {
  const out = [];
  const seen = new Set();
  const pushIfValid = (targetRel, label) => {
    if (!targetRel || seen.has(targetRel) || !existingTargets.has(targetRel)) return;
    seen.add(targetRel);
    out.push({ target: targetRel, label });
  };

  for (const n of doc.nhanh || []) {
    for (const cTarget of ANH_XA_NHANH_SANG_WIKI[n] || []) {
      pushIfValid(cTarget, null);
    }
    const prefix = n.split('/')[0];
    if (out.length === 0) {
      for (const [k, list] of Object.entries(ANH_XA_NHANH_SANG_WIKI)) {
        if (k === prefix || k.startsWith(`${prefix}/`)) {
          for (const cTarget of list) pushIfValid(cTarget, null);
          break;
        }
      }
    }
  }
  if (out.length === 0) pushIfValid('summary/khung-thu-tuc-hai-quan', null);

  for (const loaiQh of ['thay_the', 'sua_doi', 'bai_bo', 'huong_dan', 'can_cu', 'hop_nhat']) {
    for (const entry of doc.quan_he?.[loaiQh] || []) {
      const sh = typeof entry === 'string' ? entry : entry?.so_hieu;
      if (!sh) continue;
      const targetDoc = targetsByKhoa.get(khoa(sh));
      if (!targetDoc || targetDoc._slug === doc._slug) continue;
      if (targetDoc.tinh_trang === 'HET_HIEU_LUC') continue;
      pushIfValid(`sources/${targetDoc._slug}`, targetDoc.so_hieu);
    }
  }
  return out;
}

/**
 * Kết xuất toàn bộ nội dung Markdown + frontmatter YAML chuẩn Lumina từ một bản nháp Dream đã duyệt.
 */
export function ketXuatTrangWikiTuDream({
  slug,
  dream,
  doc,
  clauses = [],
  existingTargets = new Set(),
  targetsByKhoa = new Map(),
  daDangKySet = new Set(),
  today = homNay(),
}) {
  const year = Number(String(doc.ngay_ban_hanh || '').slice(0, 4))
    || Number((String(slug).match(/-(20\d{2}|19\d{2})\b/) || [])[1])
    || Number(today.slice(0, 4));
  const urls = [...new Set((doc.nguon || []).map((n) => n?.url).filter(Boolean))];
  const rawPaths = (Array.isArray(doc.toan_van) ? doc.toan_van : (doc.toan_van ? [doc.toan_van] : []))
    .map((x) => (typeof x === 'string' ? x : x?.tep || x?.path))
    .filter(Boolean);

  const tags = [...new Set([
    taoSlugTag(doc.loai || 'van-ban'),
    taoSlugTag(doc.co_quan || 'chinh-phu'),
    ...(doc.nhanh || []).map((n) => taoSlugTag(n.split('/').pop())),
    taoSlugTag(doc.tinh_trang || 'con-hieu-luc'),
  ].filter(Boolean))].slice(0, 8);

  const fm = {
    id: slug,
    title: chuanHoaTieuDe(doc),
    type: 'source',
    created: today,
    updated: today,
    authors: [String(doc.co_quan || 'CHINH_PHU').trim()],
    year,
    source_type: 'legal',
    importance: TRONG_SO_LOAI[doc.loai] || 3,
    provenance: 'replayable',
    confidence: 'high',
    ingest_status: 'verified',
    tags,
    ...(urls.length ? { urls } : {}),
    ...(rawPaths.length ? { raw_paths: rawPaths } : {}),
  };

  const bcHopLe = (dream.bang_chung || []).filter((bc) => chuoiChiChuaSoHieuDaDangKy(bc.trich_nguyen_van, daDangKySet));
  const mucLuc = tachMucLucDieuKhoan(clauses, daDangKySet);
  const links = thuThapLienKetNoiBo(doc, existingTargets, targetsByKhoa);

  const lines = [
    '---',
    yaml.dump(fm, { lineWidth: 1000, noRefs: true }).trimEnd(),
    '---',
    '',
    '## Summary',
    '',
    String(dream.tom_tat_de_xuat || '').trim(),
    '',
    `- **Số hiệu & cơ quan ban hành:** \`${doc.so_hieu}\` (${doc.co_quan || 'Cơ quan có thẩm quyền'}) · **Ngày ban hành:** ${dinhDangNgayVn(doc.ngay_ban_hanh)}`,
    `- **Hiệu lực & tình trạng:** ${doc.hieu_luc_tu ? `có hiệu lực từ ${dinhDangNgayVn(doc.hieu_luc_tu)}` : 'theo quy định thi hành của văn bản'} · trạng thái sổ: \`${doc.tinh_trang}\``,
    `- **Độ phủ điều khoản nguồn A:** \`${clauses.length}\` đơn vị điều/khoản trong \`NGUON_A\`; tổng hợp & soát chéo qua \`${dream.prov?.dong_mo_hinh_viet || 'dream'}\` ↔ \`${dream.prov?.dong_mo_hinh_soat_cheo || 'reviewer'}\` (\`${dream.prov?.ket_qua_soat_cheo || 'DAT'}\`).`,
    '',
    '## Tình trạng hiệu lực',
    '',
    '| Mốc | Sự kiện |',
    '|---|---|',
    `| ${dinhDangNgayVn(doc.ngay_ban_hanh)} | Ban hành \`${doc.so_hieu}\` |`,
    ...(doc.hieu_luc_tu ? [`| ${dinhDangNgayVn(doc.hieu_luc_tu)} | Có hiệu lực thi hành |`] : []),
    ...(doc.het_hieu_luc_tu ? [`| ${dinhDangNgayVn(doc.het_hieu_luc_tu)} | Mốc hết hiệu lực ghi nhận trong sổ |`] : []),
    `| ${dinhDangNgayVn(today)} | Tình trạng kiểm chứng nguồn bậc A: \`${doc.tinh_trang}\` |`,
    '',
    '## Căn cứ nguyên văn đã xác thực (SHA-256)',
    '',
  ];

  for (const bc of bcHopLe) {
    const pos = Array.isArray(bc.vi_tri) ? `[${bc.vi_tri[0]}, ${bc.vi_tri[1]}]` : 'neo SHA-256';
    lines.push(`- **\`${bc.id_dieu}\`** (${pos}, \`sha256:${String(bc.van_tay || '').slice(0, 16)}...\`):`);
    lines.push(`  > "${String(bc.trich_nguyen_van || '').replace(/\s+/g, ' ').trim()}"`);
  }

  if (mucLuc.length > 0) {
    lines.push('', '## Cấu trúc điều khoản chính', '');
    for (const m of mucLuc) {
      lines.push(`- ${m.heading}${m.trang != null ? ` *(trang PDF ${m.trang})*` : ''}`);
    }
  }

  lines.push('', '## Liên kết nội bộ', '');
  for (const lk of links) {
    lines.push(lk.label ? `- [[${lk.target}|${lk.label}]]` : `- [[${lk.target}]]`);
  }
  lines.push('');

  return `${lines.join('\n')}`;
}

/**
 * Rà khu `data/dream-de-xuat/*.dream.json` và xuất các trang `wiki/sources/<slug>.md` còn thiếu đạt chuẩn.
 */
export function xuatCacTrangWikiTuKhoDream({
  root = ROOT,
  slugFilter = null,
  write = false,
  today = homNay(),
} = {}) {
  const so = napSo(root);
  const { fullBySlug } = docDieuKhoanDayDu(root);
  const bySlug = new Map(so.vanBan.map((d) => [d._slug, d]));
  const targetsByKhoa = new Map();
  const daDangKySet = new Set();
  for (const d of so.vanBan) {
    daDangKySet.add(khoa(d.so_hieu));
    targetsByKhoa.set(khoa(d.so_hieu), d);
    for (const a of d.so_hieu_khac || []) {
      daDangKySet.add(khoa(a));
      targetsByKhoa.set(khoa(a), d);
    }
  }

  const dreamDir = join(root, 'data', 'dream-de-xuat');
  const wikiDir = join(root, 'wiki');
  const sourcesDir = join(wikiDir, 'sources');

  const existingTargets = new Set();
  for (const sub of ['sources', 'concepts', 'summary']) {
    const dir = join(wikiDir, sub);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (f.endsWith('.md')) existingTargets.add(`${sub}/${f.slice(0, -3)}`);
    }
  }

  const dreamFiles = existsSync(dreamDir)
    ? readdirSync(dreamDir).filter((f) => f.endsWith('.dream.json')).sort()
    : [];

  const daXuat = [];
  const boQua = [];
  const pagesToWrite = [];

  for (const f of dreamFiles) {
    const slug = f.slice(0, -'.dream.json'.length);
    if (slugFilter && slug !== slugFilter) continue;
    if (existsSync(join(sourcesDir, `${slug}.md`))) {
      boQua.push({ slug, ly_do: 'DA_CO_WIKI_SOURCE' });
      continue;
    }

    const dream = JSON.parse(readFileSync(join(dreamDir, f), 'utf8'));
    const doc = bySlug.get(slug);
    if (dream.trang_thai !== 'DA_DUYET' || dream.prov?.ket_qua_soat_cheo !== 'DAT') {
      boQua.push({ slug, ly_do: 'CHUA_DAT_SOAT_CHEO' });
      continue;
    }
    if (!doc || doc.xac_minh?.muc !== 'NGUON_A') {
      boQua.push({ slug, ly_do: 'KHONG_NGUON_A' });
      continue;
    }
    if (RE_TU_CAM_HS_API.test(dream.tom_tat_de_xuat || '')) {
      boQua.push({ slug, ly_do: 'RANH_GIOI_HS_API' });
      continue;
    }
    if (!chuoiChiChuaSoHieuDaDangKy(doc.ten || '', daDangKySet)) {
      boQua.push({ slug, ly_do: 'TEN_NHAC_SO_HIEU_CHUA_DANG_KY' });
      continue;
    }
    if (!chuoiChiChuaSoHieuDaDangKy(dream.tom_tat_de_xuat || '', daDangKySet)) {
      boQua.push({ slug, ly_do: 'NHAC_SO_HIEU_CHUA_DANG_KY' });
      continue;
    }

    const clauses = fullBySlug.get(slug) || [];
    const clauseById = new Map();
    for (const c of clauses) {
      clauseById.set(idDieuKhoan(slug, c.dieu, c.khoan ?? null, c.diem ?? null), c);
    }

    const evidenceOk = (dream.bang_chung || []).length > 0 && (dream.bang_chung || []).every((bc) => {
      if (tinhVanTay(bc.trich_nguyen_van || '') !== bc.van_tay) return false;
      const cl = clauseById.get(bc.id_dieu);
      if (!cl || !Array.isArray(bc.vi_tri)) return false;
      return String(cl.noi_dung || '').slice(bc.vi_tri[0], bc.vi_tri[1]) === bc.trich_nguyen_van;
    });
    if (!evidenceOk) {
      boQua.push({ slug, ly_do: 'LECH_VAN_TAY_NGUYEN_VAN' });
      continue;
    }

    const hasCleanQuote = (dream.bang_chung || []).some((bc) => chuoiChiChuaSoHieuDaDangKy(bc.trich_nguyen_van, daDangKySet));
    if (!hasCleanQuote) {
      boQua.push({ slug, ly_do: 'TRICH_DAN_NHAC_VB_CHUA_DANG_KY' });
      continue;
    }

    existingTargets.add(`sources/${slug}`);
    pagesToWrite.push({ slug, dream, doc, clauses });
  }

  for (const item of pagesToWrite) {
    const md = ketXuatTrangWikiTuDream({
      ...item,
      existingTargets,
      targetsByKhoa,
      daDangKySet,
      today,
    });
    if (write) {
      mkdirSync(sourcesDir, { recursive: true });
      writeFileSync(join(sourcesDir, `${item.slug}.md`), md, 'utf8');
    }
    daXuat.push({ slug: item.slug, so_hieu: item.doc.so_hieu, rel_path: `wiki/sources/${item.slug}.md` });
  }

  return {
    tong_ung_vien: dreamFiles.length,
    so_trang_xuat: daXuat.length,
    da_ghi: write,
    da_xuat: daXuat,
    bo_qua: boQua,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let write = false;
  let json = false;
  let slug = null;
  let root = ROOT;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--write') write = true;
    else if (args[i] === '--dry-run') write = false;
    else if (args[i] === '--json') json = true;
    else if (args[i] === '--slug' && args[i + 1]) slug = args[++i].trim();
    else if (args[i] === '--root' && args[i + 1]) root = resolve(args[++i]);
  }
  const res = xuatCacTrangWikiTuKhoDream({ root, slugFilter: slug, write });
  if (json) console.log(JSON.stringify(res, null, 2));
  else console.log(`Xuất wiki từ Dream: ${res.so_trang_xuat} trang (${res.da_ghi ? 'ĐÃ GHI' : 'dry-run'}), bỏ qua ${res.bo_qua.length} mục.`);
}

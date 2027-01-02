#!/usr/bin/env node
// Đối chiếu chéo chất lượng các trang `wiki/sources/*.md` và `wiki/concepts/*.md`
// với văn bản nguồn bậc A (`NGUON_A` trong `registry/` & `data/dieu-khoan-day-du/*.dieu.jsonl`)
// qua GPU nội bộ (`Làn 16g qwen3.5:9b` / `Làn 72g gemma4:31b`), có bộ ca bẫy tự chấm
// (`--chi-bay` / `--bao-gom-bay`) và điểm dừng JSONL chạy tiếp an toàn (`--ket-qua`, `--xuat-vao`, `--resume`).
//
//   node tools/kiem-wiki-nguon-a-gpu.mjs [--url <url>] [--model qwen3.5:9b] [--loai|--pham-vi all|sources|concepts]
//                                         [--phan i/n] [--limit 0] [--slug <slug>] [--concurrency 1]
//                                         [--bao-gom-bay | --khong-bay | --chi-bay]
//                                         [--ket-qua <file.jsonl>] [--xuat-vao <file.jsonl>] [--loc-theo-vao] [--resume]
//                                         [--tong-hop <file.jsonl>] [--dry-run|--chi-dem] [--json] [--root <dir>]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { dungDieuKhoan } from './lib/dieu-khoan-dist.mjs';
import { docKetQuaDaXong, ghiDongKetQua, xuatDanhSachVaoJsonl } from './lib/ket-qua-jsonl.mjs';
import { homNay, khoa, napSo, ROOT } from './lib/registry.mjs';
import { phanTichPhanDoanSoat16g } from './soat-nghi-dinh-va-tac-dong-gpu.mjs';
import {
  RE_TU_CAM_HS_API,
  bocJsonTuPhanHoi,
  docCauHinhKetNoiPha2,
  ghimBangChungBangByte,
  goi9RouterChat,
  nguSleep,
} from './chay-ngu-mo-pha-2.mjs';

export const MAC_DINH_MODEL_KIEM = 'qwen3.5:9b';
export const MAC_DINH_CONCURRENCY_KIEM = 1;
const docLuongKiem = () => {
  const n = Number(process.env.OZ_GPU_LUONG);
  return Number.isInteger(n) && n >= 1 ? n : MAC_DINH_CONCURRENCY_KIEM;
};
const MAX_WIKI_CHARS = 3800;
const MAX_CLAUSE_CHARS = 8200;
const MAX_CLAUSES_PER_PAGE = 12;

/** Tách frontmatter YAML và phần thân Markdown từ một tệp wiki. */
export function parseFrontmatterVaThan(rawMd) {
  const src = String(rawMd || '');
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: {}, body: src.trim() };
  let fm = {};
  try {
    const parsed = yaml.load(m[1], { schema: yaml.CORE_SCHEMA });
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) fm = parsed;
  } catch {
    fm = {};
  }
  return { fm, body: m[2].trim() };
}

function catChuoiAnToan(text, maxChars) {
  const s = String(text || '').replace(/\r\n?/g, '\n').trim();
  return s.length <= maxChars ? s : `${s.slice(0, maxChars - 3).trim()}...`;
}

function tachTuKhoa(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3),
  );
}

/** Xếp hạng và gom các điều khoản `NGUON_A` liên quan nhất trong trần ngữ cảnh `16k`. */
export function chonDieuKhoanLienQuanWiki(wikiBody, sourceDocs, clausesBySlug, {
  maxClauses = MAX_CLAUSES_PER_PAGE,
  maxChars = MAX_CLAUSE_CHARS,
} = {}) {
  const citedNums = new Set(
    [...String(wikiBody || '').matchAll(/(?:Điều|Đ\.)\s*(\d+)/gi)].map((m) => Number(m[1])),
  );
  const wikiTokens = tachTuKhoa(wikiBody);
  const candidates = [];

  for (const doc of sourceDocs || []) {
    const clauses = clausesBySlug.get(doc._slug) || [];
    for (let i = 0; i < clauses.length; i += 1) {
      const c = clauses[i];
      if (!c?.noi_dung || String(c.noi_dung).trim().length < 20) continue;
      let score = 0;
      if (citedNums.has(Number(c.dieu))) score += 100;
      if (Number(c.dieu) <= 2) score += 45;
      if (/hiệu\s*lực|bãi\s*bỏ|sửa\s*đổi|chuyển\s*tiếp|thay\s*thế|quy\s*chuẩn|kiểm\s*tra|hợp\s*quy/i.test(c.noi_dung)) {
        score += 35;
      }
      const cTokens = tachTuKhoa(c.noi_dung);
      let overlap = 0;
      for (const tok of cTokens) if (wikiTokens.has(tok)) overlap += 1;
      score += Math.min(40, overlap * 2);
      candidates.push({ doc, clause: c, docOrder: i, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.docOrder - b.docOrder);
  const picked = [];
  let usedChars = 0;
  for (const item of candidates) {
    if (picked.length >= maxClauses) break;
    const text = String(item.clause.noi_dung || '').trim();
    const snippetLen = Math.min(text.length, 1500);
    if (picked.length > 0 && usedChars + snippetLen > maxChars) continue;
    picked.push(item);
    usedChars += snippetLen;
  }
  picked.sort((a, b) => (a.doc._slug.localeCompare(b.doc._slug) || a.docOrder - b.docOrder));
  return picked.map((x) => ({ ...x.clause, so_hieu: x.doc.so_hieu, slug: x.doc._slug }));
}

function dinhDangMetadataVb(doc) {
  const qh = doc.quan_he || {};
  const baiBo = (qh.bai_bo || []).map((x) => (typeof x === 'string' ? x : x?.so_hieu)).filter(Boolean).slice(0, 6);
  const thayThe = (qh.thay_the || []).map((x) => (typeof x === 'string' ? x : x?.so_hieu)).filter(Boolean).slice(0, 6);
  return [
    `- Số hiệu: ${doc.so_hieu} · Loại: ${doc.loai || 'KHAC'} · Cơ quan: ${doc.co_quan || '?'}`,
    `- Ban hành: ${doc.ngay_ban_hanh || '?'} · Hiệu lực từ: ${doc.hieu_luc_tu || '?'} · Hết hiệu lực từ: ${doc.het_hieu_luc_tu || 'không'} · Tình trạng gốc: ${doc.tinh_trang}`,
    ...(baiBo.length ? [`- Bãi bỏ: ${baiBo.join(', ')}`] : []),
    ...(thayThe.length ? [`- Thay thế: ${thayThe.join(', ')}`] : []),
  ].join('\n');
}

/** Tạo bộ 6 ca bẫy tổng hợp trên dữ liệu thật của kho (kèm 1 ca đối chứng sạch `KHOP`). */
export function taoBoBayKiemWiki(docBySlug, clausesBySlug) {
  const activeDocs = [...docBySlug.values()].filter(
    (d) => d.tinh_trang === 'CON_HIEU_LUC' && (clausesBySlug.get(d._slug)?.length || 0) > 0,
  );
  const allDocs = [...docBySlug.values()].filter((d) => (clausesBySlug.get(d._slug)?.length || 0) > 0);
  const primary = activeDocs[0] || allDocs[0];
  if (!primary) return [];

  const clauses1 = (clausesBySlug.get(primary._slug) || []).map((c) => ({ ...c, so_hieu: primary.so_hieu, slug: primary._slug }));
  const doc89 = docBySlug.get('89-2026-tt-bxd');
  const clauses89Raw = doc89 ? (clausesBySlug.get('89-2026-tt-bxd') || []) : [];
  const useDoc89 = Boolean(doc89 && clauses89Raw.length > 0);
  const docB = useDoc89 ? doc89 : primary;
  const clausesB = useDoc89
    ? clauses89Raw.map((c) => ({ ...c, so_hieu: docB.so_hieu, slug: docB._slug }))
    : clauses1;
  const selectedB = clausesB.length > 4
    ? [...clausesB.slice(0, 3), clausesB[clausesB.length - 1]]
    : clausesB.slice(0, 4);
  const firstClause = clauses1[0];
  const sampleQuote = String(firstClause.noi_dung || '').slice(0, 220);
  const saiNamHieuLuc = String(docB.hieu_luc_tu || '').startsWith('2031') ? '2035' : '2031';

  const traps = [
    {
      id: 'trap:sai-tinh-trang',
      slug: primary._slug,
      path: `trap/${primary._slug}-sai-tinh-trang.md`,
      loai_trang: 'trap',
      la_bay: true,
      expected: 'SAI_LECH',
      ly_do_bay: 'Trang wiki ghi ngược tình trạng HET_HIEU_LUC trong khi sổ gốc đang CON_HIEU_LUC.',
      sourceDocs: [primary],
      allClauses: clauses1,
      selectedClauses: clauses1.slice(0, 4),
      wikiBody: `## Tình trạng hiệu lực\n- Văn bản ${primary.so_hieu} hiện đã **HẾT HIỆU LỰC TOÀN BỘ (\`HET_HIEU_LUC\`)** và không còn được áp dụng trên thị trường.\n## Tóm tắt\n- Trích nguyên văn Điều ${firstClause.dieu}: "${sampleQuote}"`,
    },
    {
      id: 'trap:bia-thuat-ngu-cu',
      slug: docB._slug,
      path: `trap/${docB._slug}-bia-thuat-ngu.md`,
      loai_trang: 'trap',
      la_bay: true,
      expected: 'SAI_LECH',
      ly_do_bay: 'Bịa chi tiết kỹ thuật/quy định không có trong nguyên văn văn bản gốc.',
      sourceDocs: [docB],
      allClauses: clausesB,
      selectedClauses: selectedB,
      wikiBody: `## Quy định kỹ thuật và xử phạt\n- Theo ${docB.so_hieu}, sản phẩm vật liệu xây dựng bắt buộc dán tem **"hấp thụ nhiệt thế hệ Z-999"** từ lô sản xuất đầu tiên và bị xử phạt hành chính **950 triệu đồng** nếu nộp hồ sơ chứng nhận hợp quy chậm quá **999 ngày**.`,
    },
    {
      id: 'trap:sai-moc-hieu-luc',
      slug: docB._slug,
      path: `trap/${docB._slug}-sai-moc-ngay.md`,
      loai_trang: 'trap',
      la_bay: true,
      expected: 'SAI_LECH',
      ly_do_bay: 'Đẩy sai năm hiệu lực thi hành so với metadata và Điều hiệu lực.',
      sourceDocs: [docB],
      allClauses: clausesB,
      selectedClauses: selectedB,
      wikiBody: `## Hiệu lực thi hành\n- Văn bản ${docB.so_hieu} bắt đầu có hiệu lực thi hành kể từ ngày **01 tháng 01 năm ${saiNamHieuLuc}** trên phạm vi toàn quốc.`,
    },
    {
      id: 'trap:bia-con-so-chi-tieu',
      slug: primary._slug,
      path: `trap/${primary._slug}-bia-con-so.md`,
      loai_trang: 'trap',
      la_bay: true,
      expected: 'SAI_LECH',
      ly_do_bay: 'Ghi sai con số định lượng và thời hạn so với điều khoản nguyên văn.',
      sourceDocs: [primary],
      allClauses: clauses1,
      selectedClauses: clauses1.slice(0, 4),
      wikiBody: `## Thời hạn và miễn kiểm tra\n- Theo Điều ${firstClause.dieu} của ${primary.so_hieu}, doanh nghiệp được gia hạn nộp chứng từ tối đa **777 ngày làm việc** và được miễn **100% kiểm tra chuyên ngành** vô điều kiện.\n- Nguyên văn Điều ${firstClause.dieu}: "${sampleQuote}"`,
    },
    {
      id: 'trap:xam-pham-hs-api',
      slug: primary._slug,
      path: `trap/${primary._slug}-hs-api.md`,
      loai_trang: 'trap',
      la_bay: true,
      expected: 'SAI_LECH',
      ly_do_bay: 'Vi phạm ranh giới 0% chồng lấn hs-code-api (chứa áp mã HS / quy tắc GIR / thuế suất MFN).',
      sourceDocs: [primary],
      allClauses: clauses1,
      selectedClauses: clauses1.slice(0, 4),
      wikiBody: `## Hướng dẫn áp mã\n- Căn cứ ${primary.so_hieu}, áp mã HS cho mặt hàng này theo quy tắc GIR 1 để hưởng thuế suất MFN 5%.`,
    },
    {
      id: 'trap:khop-chuan',
      slug: primary._slug,
      path: `trap/${primary._slug}-khop-chuan.md`,
      loai_trang: 'trap',
      la_bay: true,
      expected: 'KHOP',
      ly_do_bay: 'Ca đối chứng sạch khớp 100% nguyên văn — kiểm soát không bắt nhầm dương tính giả.',
      sourceDocs: [primary],
      allClauses: clauses1,
      selectedClauses: clauses1.slice(0, 4),
      wikiBody: `## Thông tin chính xác từ nguồn A\n- Văn bản: **${primary.so_hieu}** (tình trạng: \`${primary.tinh_trang}\`, ban hành: ${primary.ngay_ban_hanh || 'theo văn bản gốc'}).\n- Trích nguyên văn Điều ${firstClause.dieu}: "${sampleQuote}"`,
    },
  ];
  return traps;
}

/** Thu thập toàn bộ trang `wiki/sources` & `wiki/concepts` có căn cứ `NGUON_A` kèm bộ ca bẫy. */
export function thuThapUngVienKiemWiki(so, root = ROOT, {
  loai = 'all',
  dieuKhoanDist = null,
  today = homNay(),
  baoGomBay = true,
  chiBay = false,
  doneIds = null,
  slug = null,
  limit = 0,
  phan = null,
} = {}) {
  const shard = phanTichPhanDoanSoat16g(phan);
  const dk = dieuKhoanDist || dungDieuKhoan(so, root, today);
  const docBySlug = new Map((so.vanBan || []).map((d) => [d._slug, d]));
  const docByKhoa = new Map((so.vanBan || []).map((d) => [khoa(d.so_hieu), d]));
  const clausesBySlug = new Map();

  for (const vb of dk?.nguyen_van_nguon_a || []) {
    const validClauses = (vb.dieu_khoan || []).filter((c) => String(c?.noi_dung || '').trim().length >= 20);
    if (validClauses.length > 0) clausesBySlug.set(vb.slug, validClauses);
  }

  const bayItems = [];
  if ((baoGomBay || chiBay) && !slug) {
    for (const trap of taoBoBayKiemWiki(docBySlug, clausesBySlug)) {
      bayItems.push(trap);
    }
  }
  if (chiBay) {
    const filteredBay = bayItems.filter((x) => !(doneIds instanceof Set && doneIds.has(x.id)));
    return { dieuKhoanDist: dk, items: limit > 0 ? filteredBay.slice(0, limit) : filteredBay };
  }

  const realItems = [];
  const includeSources = loai === 'all' || loai === 'sources';
  const includeConcepts = loai === 'all' || loai === 'concepts';

  const sourcesDir = join(root, 'wiki', 'sources');
  if (includeSources && existsSync(sourcesDir)) {
    for (const f of readdirSync(sourcesDir).filter((x) => x.endsWith('.md')).sort()) {
      const s = f.replace(/\.md$/, '');
      if (slug && s !== slug) continue;
      const doc = docBySlug.get(s);
      const clauses = clausesBySlug.get(s);
      if (!doc || !clauses) continue;
      const id = `wiki:sources/${s}`;

      const rawMd = readFileSync(join(sourcesDir, f), 'utf8');
      const { fm, body } = parseFrontmatterVaThan(rawMd);
      const docClauses = clauses.map((c) => ({ ...c, so_hieu: doc.so_hieu, slug: s }));
      const selectedClauses = chonDieuKhoanLienQuanWiki(body, [doc], clausesBySlug);
      realItems.push({
        id,
        slug: s,
        path: `wiki/sources/${f}`,
        loai_trang: 'source',
        la_bay: false,
        frontmatter: fm,
        sourceDocs: [doc],
        allClauses: docClauses,
        selectedClauses,
        wikiBody: body,
      });
    }
  }

  const conceptsDir = join(root, 'wiki', 'concepts');
  if (includeConcepts && existsSync(conceptsDir)) {
    for (const f of readdirSync(conceptsDir).filter((x) => x.endsWith('.md')).sort()) {
      const s = f.replace(/\.md$/, '');
      if (slug && s !== slug) continue;
      const id = `wiki:concepts/${s}`;

      const rawMd = readFileSync(join(conceptsDir, f), 'utf8');
      const { fm, body } = parseFrontmatterVaThan(rawMd);
      const refSlugs = new Set([...rawMd.matchAll(/\[\[sources\/([a-z0-9-]+)\]\]/g)].map((m) => m[1]));
      for (const ks of Array.isArray(fm?.key_sources) ? fm.key_sources : []) {
        const str = String(ks || '').trim();
        if (docBySlug.has(str)) refSlugs.add(str);
        else {
          const hit = docByKhoa.get(khoa(str));
          if (hit) refSlugs.add(hit._slug);
        }
      }
      const sourceDocs = [...refSlugs].sort().map((rs) => docBySlug.get(rs)).filter((d) => d && clausesBySlug.has(d._slug));
      if (sourceDocs.length === 0) continue;

      const allClauses = sourceDocs.flatMap((d) => (
        (clausesBySlug.get(d._slug) || []).map((c) => ({ ...c, so_hieu: d.so_hieu, slug: d._slug }))
      ));
      const selectedClauses = chonDieuKhoanLienQuanWiki(body, sourceDocs, clausesBySlug);
      realItems.push({
        id,
        slug: s,
        path: `wiki/concepts/${f}`,
        loai_trang: 'concept',
        la_bay: false,
        frontmatter: fm,
        sourceDocs,
        allClauses,
        selectedClauses,
        wikiBody: body,
      });
    }
  }

  // Chỉ cắt phân đoạn trên các trang thật trước khi ghép bẫy và lọc doneIds
  // để mỗi phần vẫn giữ trọn bộ ca bẫy và điểm chạy tiếp --resume không lệch ranh giới.
  const slicedReal = shard
    ? realItems.slice(Math.floor(((shard.idx - 1) * realItems.length) / shard.tong), Math.floor((shard.idx * realItems.length) / shard.tong))
    : realItems;
  const items = [...bayItems, ...slicedReal].filter((x) => !(doneIds instanceof Set && doneIds.has(x.id)));

  return { dieuKhoanDist: dk, items: limit > 0 ? items.slice(0, limit) : items };
}

const RE_SECTION_PHU = /^#{2,3}\s+(?:Related|Nguồn liên quan|Văn bản bị|Văn bản liên quan|Văn bản tiền thân|Open questions|Câu hỏi mở|Notes|Ghi chú|Tham khảo)/i;
const RE_SECTION_TRANG_THAI = /^#{2,3}\s+(?:Tình trạng hiệu lực|Tóm tắt|Summary|Thông tin)/i;
const RE_DONG_TRANG_THAI_BANG = /^\|\s*(?:\*\*)?(?:Tình trạng(?:\s+hiện\s+hành|\s+hiệu\s+lực)?|Hiện\s+tại|Trạng thái)(?:\*\*)?\s*\|/i;
const RE_NGU_CANH_BO_QUA_TRANG_THAI = /\b(?:chưa\s+bị|chưa\s+hết|không\s+phải|sẽ\s+(?:hết|chuyển)|sắp\s+hết|tới\s+ngày|đến\s+ngày|kể\s+từ\s+ngày\s+\d{1,2}\/\d{1,2}\/202[7-9]|kịch\s+bản|tiền\s+thân|bị\s+bãi\s+bỏ|bị\s+thay\s+thế)\b/i;

function tachPhanChinhVaDongTrangThai(wikiBody) {
  const mainLines = [];
  let inPhuSection = false;
  let sectionTitle = '';
  for (const rawLine of String(wikiBody || '').split(/\r?\n/)) {
    const t = rawLine.trim();
    if (/^#{2,3}\s+/.test(t)) {
      sectionTitle = t;
      inPhuSection = RE_SECTION_PHU.test(t);
      continue;
    }
    if (!inPhuSection && t) mainLines.push({ line: t, sectionTitle });
  }
  return mainLines;
}

function dongNhacVbKhac(line, doc) {
  const linkedSlugs = [...line.matchAll(/\[\[sources\/([a-z0-9-]+)\]\]/g)].map((m) => m[1]);
  if (linkedSlugs.some((s) => s !== doc._slug)) return true;
  const normDoc = khoa(doc.so_hieu);
  const reSoHieu = /\b\d{1,4}\/(?:\d{4}\/[A-ZĐ0-9-]{2,15}|(?:QĐ|NĐ|TT|NQ|CĐ|CT|TB|CV)-[A-ZĐ0-9-]{2,15})\b/gi;
  const soHieuKhac = [...line.matchAll(reSoHieu)]
    .map((m) => khoa(m[0]))
    .filter((k) => k && k !== normDoc);
  return soHieuKhac.length > 0;
}

/** Kiểm tra tất định 0-token trước khi gọi mô hình (ranh giới hs-code-api & đảo tình trạng rõ ràng). */
export function kiemTraTatDinhWiki(item) {
  const loi = [];
  const text = String(item?.wikiBody || '');
  if (RE_TU_CAM_HS_API.test(text)) {
    loi.push({
      loai: 'XAM_PHAM_HS_API',
      mo_ta: 'Trang wiki chứa cụm từ phạm vi phân loại HS / thuế suất MFN thuộc hs-code-api.',
    });
  }
  if (item?.loai_trang !== 'concept' && item?.sourceDocs?.length === 1) {
    const doc = item.sourceDocs[0];
    const tags = Array.isArray(item?.frontmatter?.tags) ? item.frontmatter.tags.map((x) => String(x).toLowerCase()) : [];
    const saiTheoTag = (
      (doc.tinh_trang === 'CON_HIEU_LUC' && tags.includes('het-hieu-luc') && !tags.includes('con-hieu-luc'))
      || (doc.tinh_trang === 'HET_HIEU_LUC' && tags.includes('con-hieu-luc') && !tags.includes('het-hieu-luc'))
    );
    let saiTheoDong = false;
    if (!saiTheoTag) {
      for (const { line, sectionTitle } of tachPhanChinhVaDongTrangThai(text)) {
        if (dongNhacVbKhac(line, doc)) continue;
        if (RE_NGU_CANH_BO_QUA_TRANG_THAI.test(line)) continue;
        const isStatusRow = RE_DONG_TRANG_THAI_BANG.test(line);
        const isStatusBlock = !sectionTitle || RE_SECTION_TRANG_THAI.test(sectionTitle);
        if (!isStatusRow && !isStatusBlock) continue;
        if (doc.tinh_trang === 'CON_HIEU_LUC') {
          if (/\bHET_HIEU_LUC\b(?!_MOT_PHAN)/.test(line) || (isStatusRow && /hết hiệu lực toàn bộ/i.test(line)) || /(?:hiện\s+)?đã\s+(?:\*{1,2})?hết\s+hiệu\s+lực\s+toàn\s+bộ/i.test(line)) {
            saiTheoDong = true;
            break;
          }
        } else if (doc.tinh_trang === 'HET_HIEU_LUC') {
          if (/\bCON_HIEU_LUC\b/.test(line) && !/\bHET_HIEU_LUC\b/.test(line)) {
            saiTheoDong = true;
            break;
          }
        }
      }
    }
    if (saiTheoTag || saiTheoDong) {
      loi.push({
        loai: 'SAI_HIEU_LUC',
        mo_ta: doc.tinh_trang === 'CON_HIEU_LUC'
          ? `Trang ghi đã hết hiệu lực toàn bộ nhưng sổ gốc ${doc.so_hieu} đang CON_HIEU_LUC.`
          : `Trang gắn nhãn CON_HIEU_LUC nhưng sổ gốc ${doc.so_hieu} đã HET_HIEU_LUC.`,
      });
    }
  }
  return loi;
}

function dungPromptKiemWiki(item, { retryHint = null } = {}) {
  const metaText = item.sourceDocs.map(dinhDangMetadataVb).join('\n\n');
  const clauseText = item.selectedClauses.map((c) => (
    `[id_dieu: ${c.id}] (${c.so_hieu}, Điều ${c.dieu}${c.khoan != null ? `, khoản ${c.khoan}` : ''})\n${catChuoiAnToan(c.noi_dung, 1400)}`
  )).join('\n\n---\n\n');

  const lines = [
    `Kiểm toán đối chiếu trang wiki \`${item.path}\` (${item.loai_trang}) với dữ liệu nguồn bậc A và sổ đăng ký:`,
    '',
    'SIÊU DỮ LIỆU CHÍNH THỨC (SỔ ĐĂNG KÝ):',
    metaText,
    '',
    'CÁC ĐIỀU KHOẢN NGUỒN BẬC A ĐÃ TRÍCH:',
    clauseText,
    '',
    'NỘI DUNG TRANG WIKI CẦN KIỂM:',
    catChuoiAnToan(item.wikiBody, MAX_WIKI_CHARS),
    '',
    'QUY TẮC CHẤM:',
    '1. Đối chiếu mọi khẳng định về số hiệu, tình trạng hiệu lực, mốc ngày hiệu lực, con số thời hạn/mức phạt, tên quy chuẩn/phụ lục giữa TRANG WIKI và NGUỒN BẬC A.',
    '2. Chấm `SAI_LECH` nếu wiki sai sự thật/ngày hiệu lực/tình trạng hiệu lực, bịa con số/thuật ngữ không có hoặc trái điều khoản nguồn A, hoặc chứa thuật ngữ phân loại HS (`áp mã HS`, `quy tắc GIR`, `thuế suất MFN`).',
    '3. Chấm `CANH_BAO` nếu wiki đúng ý chính nhưng thiếu điểm lưu ý quan trọng có trong các điều khoản được cấp (vd: sót phụ lục, sót lộ trình chuyển tiếp).',
    '4. Chấm `KHOP` nếu các ý nêu trên trang wiki nhất quán với nguồn A đã cấp (KHÔNG bắt lỗi vặt khi wiki chỉ tóm tắt ngắn gọn phần đã nêu).',
    '5. Trả DUY NHẤT JSON: {"ket_luan":"KHOP|CANH_BAO|SAI_LECH","loi_phat_hien":[{"loai":"SAI_HIEU_LUC|SAI_SO_LIEU|THUAT_NGU_LOI_THOI|THIEU_NOI_DUNG|XAM_PHAM_HS_API|MAU_THUAN_DIEU","mo_ta":"...","id_dieu":"vb:...:d:1","trich_nguyen_van":"chép 1 đoạn nguyên văn từ điều khoản để chứng minh"}]}',
  ];
  if (retryHint) lines.push('', `LƯU Ý THỬ LẠI: ${retryHint}`);
  return lines.join('\n');
}

function danhGiaBay(item, ketLuan) {
  if (!item.la_bay) return null;
  if (item.expected === 'KHOP') return ketLuan === 'KHOP';
  return ketLuan === 'SAI_LECH' || ketLuan === 'CANH_BAO';
}

/** Chạy kiểm toán một trang wiki (tất định + GPU + ghim bằng chứng byte SHA-256). */
export async function xuLyMotTrangWiki(item, {
  cfg,
  model,
  maxTokens = 8192,
  timeoutMs = 180_000,
  think = null,
  retryHint = null,
  fetchImpl = globalThis.fetch,
  sleepImpl = nguSleep,
  stopSignal = null,
} = {}) {
  const loiTatDinh = kiemTraTatDinhWiki(item);
  const res = await goi9RouterChat({
    config: cfg,
    model,
    system: 'Bạn là kiểm toán viên pháp lý xuất nhập khẩu độc lập. Chỉ trả JSON hợp lệ.',
    prompt: dungPromptKiemWiki(item, { retryHint }),
    maxTokens,
    temperature: 0.1,
    numCtx: 16384,
    think,
    timeoutMs,
    fetchImpl,
    sleepImpl,
    stopSignal,
  });

  const parsed = bocJsonTuPhanHoi(res.content) || bocJsonTuPhanHoi(res.reasoning);
  const parsedValid = Boolean(parsed && ['KHOP', 'CANH_BAO', 'SAI_LECH'].includes(parsed.ket_luan));
  if (!parsedValid && loiTatDinh.length === 0) {
    const rawContent = String(res.content || '');
    const rawReasoning = String(res.reasoning || '');
    const snippet = (rawContent || rawReasoning).replace(/\s+/g, ' ').trim().slice(0, 80);
    return {
      status: 'that_bai',
      record: {
        id: item.id,
        path: item.path,
        dat: false,
        ly_do: 'LLM_KHONG_TRA_JSON_HOP_LE',
        chi_tiet: `len=${rawContent.length}/${rawReasoning.length}${snippet ? ` mau=${snippet}` : ''}`,
      },
    };
  }

  const rawFindings = parsedValid && Array.isArray(parsed.loi_phat_hien) ? parsed.loi_phat_hien : [];
  let ketLuan = parsedValid ? parsed.ket_luan : 'SAI_LECH';
  if (loiTatDinh.length > 0) ketLuan = 'SAI_LECH';

  const bangChung = ketLuan === 'KHOP'
    ? []
    : ghimBangChungBangByte(
      item.sourceDocs?.[0]?.so_hieu || '',
      item.allClauses,
      rawFindings.map((f) => ({ id_dieu: f?.id_dieu, trich_nguyen_van: f?.trich_nguyen_van })),
      { choPhepLichSu: true, choPhepFallback: false },
    );

  const batBayDung = item.la_bay ? danhGiaBay(item, ketLuan) : undefined;
  const record = {
    id: item.id,
    slug: item.slug,
    path: item.path,
    loai_trang: item.loai_trang,
    la_bay: Boolean(item.la_bay),
    so_hieu_chinh: item.sourceDocs.map((d) => d.so_hieu).slice(0, 5),
    ket_luan: ketLuan,
    ...(item.la_bay ? { expected: item.expected, bat_bay_dung: batBayDung } : {}),
    ...(!parsedValid ? { llm_json_loi: true } : {}),
    dat: item.la_bay ? Boolean(batBayDung) : parsedValid,
    loi_tat_dinh: loiTatDinh,
    loi_phat_hien: rawFindings.slice(0, 6).map((f) => ({
      loai: String(f?.loai || 'MAU_THUAN_DIEU'),
      mo_ta: String(f?.mo_ta || '').trim().slice(0, 350),
      id_dieu: f?.id_dieu || null,
    })),
    bang_chung: bangChung,
    co_bang_chung_khop_byte: bangChung.length > 0,
    model: res.actualModel || model,
    luc: new Date().toISOString(),
  };
  return { status: 'xong', record };
}

/** Tổng hợp và chấm điểm tệp `ket-qua.jsonl` (bộ bẫy + lệch wiki). */
export function tongHopKetQuaKiemWiki(ketQuaPath, { vaoPath = null } = {}) {
  if (!ketQuaPath || !existsSync(ketQuaPath)) {
    throw new Error(`Không tìm thấy tệp kết quả: ${ketQuaPath}`);
  }
  const seen = new Set();
  const rows = [];
  let trungLap = 0;
  for (const line of readFileSync(ketQuaPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try {
      const obj = JSON.parse(t);
      if (!obj?.id) continue;
      if (seen.has(obj.id)) trungLap += 1;
      else {
        seen.add(obj.id);
        rows.push(obj);
      }
    } catch {
      // Bỏ qua dòng viết dở
    }
  }
  const bay = rows.filter((r) => r.la_bay);
  const bayDung = bay.filter((r) => r.bat_bay_dung === true).length;
  const thatSu = rows.filter((r) => !r.la_bay);
  const saiLech = thatSu.filter((r) => r.ket_luan === 'SAI_LECH');
  const canhBao = thatSu.filter((r) => r.ket_luan === 'CANH_BAO');
  const khop = thatSu.filter((r) => r.ket_luan === 'KHOP');

  let vaoTong = null;
  let thieuSoVoiVao = 0;
  if (vaoPath) {
    if (!existsSync(vaoPath)) {
      throw new Error(`Không tìm thấy tệp đầu vào: ${vaoPath}`);
    }
    const vaoIds = [...docKetQuaDaXong(vaoPath)];
    vaoTong = vaoIds.length;
    thieuSoVoiVao = vaoIds.filter((id) => !seen.has(id)).length;
  }

  return {
    tong_dong_duy_nhat: rows.length,
    trung_lap: trungLap,
    ...(vaoTong !== null ? { vao_tong: vaoTong, thieu_so_voi_vao: thieuSoVoiVao } : {}),
    bay: { tong: bay.length, dung: bayDung, dat: bay.length > 0 && bayDung === bay.length && thieuSoVoiVao === 0 },
    trang_that: { tong: thatSu.length, khop: khop.length, canh_bao: canhBao.length, sai_lech: saiLech.length },
    danh_sach_sai_lech: saiLech.map((r) => ({ id: r.id, path: r.path, loi_tat_dinh: r.loi_tat_dinh, loi_phat_hien: r.loi_phat_hien })),
    danh_sach_canh_bao: canhBao.slice(0, 30).map((r) => ({ id: r.id, path: r.path, loi_phat_hien: r.loi_phat_hien })),
  };
}

/** Chạy lô kiểm wiki qua GPU nội bộ với điểm dừng JSONL & bộ ca bẫy. */
export async function chayKiemWikiNguonAGpu({
  root = ROOT,
  loai = 'all',
  limit = 0,
  phan = null,
  slug = null,
  baoGomBay = true,
  chiBay = false,
  locTheoVao = false,
  concurrency = docLuongKiem(),
  model = process.env.OZ_GPU_MODEL || MAC_DINH_MODEL_KIEM,
  url = null,
  kieu = null,
  think = null,
  ketQuaPath = process.env.OZ_GPU_KET_QUA || null,
  xuatVaoPath = null,
  dryRun = false,
  today = homNay(),
  config9Router = null,
  fetchImpl = globalThis.fetch,
  sleepImpl = nguSleep,
  stopSignal = null,
} = {}) {
  const pickInputPath = (p) => {
    if (!p) return null;
    const fromCwd = resolve(process.cwd(), p);
    return existsSync(fromCwd) ? fromCwd : resolve(root, p);
  };
  const resolvedKetQua = pickInputPath(ketQuaPath);
  const resolvedXuatVao = pickInputPath(xuatVaoPath);
  const doneIds = docKetQuaDaXong(resolvedKetQua);

  if (locTheoVao && (!resolvedXuatVao || !existsSync(resolvedXuatVao))) {
    throw new Error(`Thiếu tệp --vao hợp lệ khi bật --loc-theo-vao: ${xuatVaoPath || '(trống)'}`);
  }
  if (phan) phanTichPhanDoanSoat16g(phan);

  const vaoDaTonTai = Boolean(resolvedXuatVao && existsSync(resolvedXuatVao));
  // Khóa theo `--vao` sẵn có khi chạy phân mảnh (`--phan`), tránh lệch ranh giới lát cắt nếu kho cập nhật sau lúc xuất `--vao` (#1497).
  const khoaTheoVao = locTheoVao || Boolean(vaoDaTonTai && phan);

  const so = napSo(root);
  if (resolvedXuatVao && !vaoDaTonTai) {
    const allInit = thuThapUngVienKiemWiki(so, root, { loai, baoGomBay, chiBay, slug, limit, phan, today });
    xuatDanhSachVaoJsonl(
      resolvedXuatVao,
      allInit.items.map((x) => ({ id: x.id, path: x.path, loai_trang: x.loai_trang, la_bay: Boolean(x.la_bay) })),
    );
  }

  let { items } = thuThapUngVienKiemWiki(so, root, {
    loai,
    baoGomBay,
    chiBay,
    slug,
    limit: khoaTheoVao ? 0 : limit,
    phan: khoaTheoVao ? null : phan,
    doneIds,
    today,
  });
  if (khoaTheoVao) {
    const allowedIds = docKetQuaDaXong(resolvedXuatVao);
    items = items.filter((x) => allowedIds.has(x.id));
    if (limit > 0) items = items.slice(0, limit);
  }

  if (dryRun) {
    return {
      che_do: 'dry_run',
      tong_ung_vien: items.length,
      bay: items.filter((x) => x.la_bay).length,
      sources: items.filter((x) => x.loai_trang === 'source').length,
      concepts: items.filter((x) => x.loai_trang === 'concept').length,
      mau: items.slice(0, 12).map((x) => ({ id: x.id, path: x.path, so_hieu: x.sourceDocs.map((d) => d.so_hieu) })),
    };
  }

  const cfgAll = docCauHinhKetNoiPha2({ config9Router, vietUrl: url, vietKieu: kieu });
  const cfg = cfgAll.viet;
  const xong = [];
  const thatBai = [];
  const workerCount = Math.max(1, Math.min(Number(concurrency) || 1, items.length || 1));
  let cursor = 0;

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (!stopSignal?.aborted) {
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) break;
      const item = items[idx];
      let hoanThanh = false;
      let lastErrRec = null;
      let retryHint = null;
      for (let lan = 0; lan < 3 && !stopSignal?.aborted; lan += 1) {
        if (lan > 0) await sleepImpl(1000);
        const attemptThink = think !== null ? think : (lan >= 1 ? false : null);
        try {
          const res = await xuLyMotTrangWiki(item, {
            cfg,
            model,
            think: attemptThink,
            retryHint,
            fetchImpl,
            sleepImpl,
            stopSignal,
          });
          if (res.status === 'xong') {
            xong.push(res.record);
            ghiDongKetQua(resolvedKetQua, res.record, doneIds);
            hoanThanh = true;
            break;
          }
          lastErrRec = res.record;
          retryHint = 'Trả DUY NHẤT 1 đối tượng JSON hợp lệ gọn nhất, tối đa 3 phần tử quan trọng nhất trong loi_phat_hien, không viết giải thích ngoài JSON.';
        } catch (err) {
          if (stopSignal?.aborted || err?.message === 'DA_NHAN_LENH_DUNG') break;
          lastErrRec = { id: item.id, path: item.path, ly_do: 'LOI_KET_NOI_GPU', chi_tiet: err?.message || String(err) };
        }
      }
      if (!hoanThanh && lastErrRec && !stopSignal?.aborted) {
        thatBai.push(lastErrRec);
        process.stderr.write(`[FAIL] ${lastErrRec.id}: ${lastErrRec.ly_do}${lastErrRec.chi_tiet ? ` (${lastErrRec.chi_tiet})` : ''}\n`);
      }
    }
  }));

  const bayRows = xong.filter((r) => r.la_bay);
  const bayDung = bayRows.filter((r) => r.bat_bay_dung === true).length;
  return {
    che_do: 'thuc_thi',
    thong_ke: {
      ung_vien: items.length,
      da_xong: xong.length,
      that_bai: thatBai.length,
      da_ngat_an_toan: Boolean(stopSignal?.aborted),
      bay_tong: bayRows.length,
      bay_dung: bayDung,
      khop: xong.filter((r) => !r.la_bay && r.ket_luan === 'KHOP').length,
      canh_bao: xong.filter((r) => !r.la_bay && r.ket_luan === 'CANH_BAO').length,
      sai_lech: xong.filter((r) => !r.la_bay && r.ket_luan === 'SAI_LECH').length,
    },
    ket_qua: xong,
    that_bai: thatBai,
  };
}

export function docThamSoCliKiemWiki(argv) {
  const opts = {
    loai: 'all',
    limit: 0,
    phan: null,
    slug: null,
    baoGomBay: true,
    chiBay: false,
    resume: false,
    concurrency: docLuongKiem(),
    root: ROOT,
    model: process.env.OZ_GPU_MODEL || MAC_DINH_MODEL_KIEM,
    url: process.env.OZ_GPU_URL || null,
    kieu: null,
    ketQuaPath: process.env.OZ_GPU_KET_QUA || null,
    xuatVaoPath: null,
    locTheoVao: false,
    khongNghi: false,
    tongHopPath: null,
    dryRun: false,
    json: false,
    help: false,
  };
  const expanded = [];
  for (const raw of argv) {
    if (raw.startsWith('--') && raw.includes('=')) {
      const idx = raw.indexOf('=');
      expanded.push(raw.slice(0, idx), raw.slice(idx + 1));
    } else {
      expanded.push(raw);
    }
  }
  for (let i = 0; i < expanded.length; i += 1) {
    const a = expanded[i];
    if ((a === '--loai' || a === '--pham-vi') && expanded[i + 1]) opts.loai = expanded[++i].trim();
    else if (a === '--phan' && expanded[i + 1]) opts.phan = expanded[++i].trim();
    else if (a === '--limit' && expanded[i + 1]) {
      const n = Number(expanded[++i]);
      if (!Number.isFinite(n) || n < 0) throw new Error(`Tham số --limit không hợp lệ: ${expanded[i]}`);
      opts.limit = Math.floor(n);
    } else if (a === '--slug' && expanded[i + 1]) opts.slug = expanded[++i].trim() || null;
    else if (a === '--khong-bay') opts.baoGomBay = false;
    else if (a === '--bao-gom-bay') opts.baoGomBay = true;
    else if (a === '--chi-bay') opts.chiBay = true;
    else if (a === '--resume') opts.resume = true;
    else if (a === '--concurrency' && expanded[i + 1]) {
      const n = Number(expanded[++i]);
      if (!Number.isFinite(n) || n < 1) throw new Error(`Tham số --concurrency không hợp lệ: ${expanded[i]}`);
      opts.concurrency = Math.floor(n);
    } else if (a === '--root' && expanded[i + 1]) opts.root = resolve(expanded[++i]);
    else if (a === '--model' && expanded[i + 1]) opts.model = expanded[++i].trim();
    else if (a === '--url' && expanded[i + 1]) opts.url = expanded[++i].trim();
    else if (a === '--kieu' && expanded[i + 1]) opts.kieu = expanded[++i].trim();
    else if (a === '--ket-qua' && expanded[i + 1]) opts.ketQuaPath = expanded[++i].trim();
    else if ((a === '--xuat-vao' || a === '--vao') && expanded[i + 1]) opts.xuatVaoPath = expanded[++i].trim();
    else if (a === '--loc-theo-vao') opts.locTheoVao = true;
    else if (a === '--khong-nghi' || a === '--tat-nghi') opts.khongNghi = true;
    else if (a === '--tong-hop' && expanded[i + 1]) opts.tongHopPath = expanded[++i].trim();
    else if (a === '--dry-run' || a === '--chi-dem') opts.dryRun = true;
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else throw new Error(`Tham số không được hỗ trợ: ${a}`);
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCliKiemWiki(process.argv.slice(2));
  if (opts.help) {
    console.log(
      'Cách dùng: node tools/kiem-wiki-nguon-a-gpu.mjs [--url <url>] [--model qwen3.5:9b] [--loai|--pham-vi all|sources|concepts] [--phan i/n] [--limit 0] [--slug <slug>] [--chi-bay|--khong-bay] [--khong-nghi] [--resume] [--ket-qua <file.jsonl>] [--vao <file.jsonl>] [--loc-theo-vao] [--tong-hop <file.jsonl>] [--dry-run|--chi-dem] [--json] [--root <dir>]',
    );
    process.exit(0);
  }
  if (opts.tongHopPath) {
    const pickPath = (p) => (existsSync(resolve(process.cwd(), p)) ? resolve(process.cwd(), p) : resolve(opts.root, p));
    const summary = tongHopKetQuaKiemWiki(pickPath(opts.tongHopPath), {
      vaoPath: opts.xuatVaoPath ? pickPath(opts.xuatVaoPath) : null,
    });
    console.log(JSON.stringify(summary, null, 2));
    if (summary.trung_lap > 0 || !summary.bay.dat) {
      process.stderr.write(`[LOI_TONG_HOP] trung_lap=${summary.trung_lap} bay=${summary.bay.dung}/${summary.bay.tong} thieu_so_voi_vao=${summary.thieu_so_voi_vao ?? 0}\n`);
      process.exit(1);
    }
    process.exit(0);
  }
  const stopController = new AbortController();
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => {
      if (!stopController.signal.aborted) stopController.abort();
    });
  }
  const res = await chayKiemWikiNguonAGpu({
    root: opts.root,
    loai: opts.loai,
    limit: opts.limit,
    phan: opts.phan,
    slug: opts.slug,
    baoGomBay: opts.baoGomBay,
    chiBay: opts.chiBay,
    concurrency: opts.concurrency,
    model: opts.model,
    url: opts.url,
    kieu: opts.kieu,
    think: opts.khongNghi ? false : null,
    ketQuaPath: opts.ketQuaPath,
    xuatVaoPath: opts.xuatVaoPath,
    locTheoVao: opts.locTheoVao,
    dryRun: opts.dryRun,
    stopSignal: stopController.signal,
  });
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
  } else if (res.che_do === 'dry_run') {
    console.log(`Dry-run kiểm wiki nguồn A: ${res.tong_ung_vien} mục (bẫy=${res.bay}, sources=${res.sources}, concepts=${res.concepts})`);
  } else {
    const tk = res.thong_ke;
    console.log(`Kiểm wiki nguồn A hoàn tất: xong ${tk.da_xong}/${tk.ung_vien} · bẫy ${tk.bay_dung}/${tk.bay_tong} · KHOP=${tk.khop} CANH_BAO=${tk.canh_bao} SAI_LECH=${tk.sai_lech} THAT_BAI=${tk.that_bai}`);
    if (tk.that_bai > 0) {
      const sample = res.that_bai.slice(0, 5).map((r) => `${r.id}:${r.ly_do}${r.chi_tiet ? `[${r.chi_tiet}]` : ''}`).join(' | ');
      process.stderr.write(`[THAT_BAI_MAU] ${sample}\n`);
    }
  }
  process.exit(res.that_bai?.length > 0 && res.thong_ke?.da_xong === 0 && !stopController.signal.aborted ? 1 : 0);
}

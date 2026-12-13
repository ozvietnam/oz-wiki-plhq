// Bộ quét bài viết SEO / nội dung / wiki dẫn văn bản hết hiệu lực quá 7 ngày (Q2-3 / Q2-Đ4).
// Hỗ trợ quét thư mục .md/.html hoặc JSON từ WordPress / content-factory, trả cờ CHUA_CAP_NHAT_LUAT.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { homNay, khoa } from './registry.mjs';
import { RE_SO_HIEU_WIKI, phanTichFrontmatter } from './wiki-dist.mjs';

export const CHUAN_QUET_BAI_VIET = 'quet-bai-viet-loi-thoi@1';
const RE_NGU_CANH_LICH_SU = /hết hiệu lực|HET_HIEU_LUC|bị thay|bị bãi bỏ|bãi bỏ bởi|thay thế bởi|tiền thân|trước đây|lịch sử|tạm ngưng|TAM_NGUNG_HIEU_LUC|không còn áp dụng|không áp dụng từ|đã sửa đổi bởi|dẫn nhầm|gỡ bỏ dẫn chiếu/i;

function boTheHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function soNgayGiua(ngayCu, ngayMoi) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ngayCu || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(ngayMoi || ''))) {
    return null;
  }
  const a = Date.parse(`${ngayCu}T00:00:00Z`);
  const b = Date.parse(`${ngayMoi}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

/** Tạo bảng tra cứu văn bản theo `khoa(so_hieu)` (gồm cả `so_hieu_khac` và `bi_thay_the_boi`/`bi_bai_bo_boi`). */
export function taoBanDoTraCuuHieuLuc(regInput) {
  const map = new Map();
  const ds = Array.isArray(regInput?.van_ban) ? regInput.van_ban : (Array.isArray(regInput) ? regInput : []);
  for (const d of ds) {
    if (!d?.so_hieu) continue;
    const thayThe = new Set([
      ...(d.quan_he_nguoc?.bi_thay_the_boi || []).map((e) => (typeof e === 'string' ? e : e?.tu)),
      ...(d.quan_he_nguoc?.bi_bai_bo_boi || []).map((e) => (typeof e === 'string' ? e : e?.tu)),
    ].filter(Boolean));
    const entry = {
      so_hieu: d.so_hieu,
      loai: d.loai || null,
      tinh_trang: d.tinh_trang || 'CHUA_XAC_MINH',
      hieu_luc_tu: d.hieu_luc_tu || null,
      het_hieu_luc_tu: d.het_hieu_luc_tu || null,
      bi_thay_the_boi: [...thayThe].sort(),
    };
    map.set(khoa(d.so_hieu), entry);
    for (const alt of d.so_hieu_khac || []) {
      if (alt && !map.has(khoa(alt))) map.set(khoa(alt), entry);
    }
  }
  // Bổ sung quan hệ ngược từ cạnh xuôi thay_the / bai_bo (hỗ trợ truyền thẳng napSo(ROOT) chưa dựng quan_he_nguoc).
  for (const d of ds) {
    if (!d?.so_hieu || !d?.quan_he) continue;
    for (const qhKey of ['thay_the', 'bai_bo']) {
      for (const raw of d.quan_he[qhKey] || []) {
        const targetSh = typeof raw === 'string' ? raw : raw?.so_hieu;
        if (!targetSh) continue;
        const targetEntry = map.get(khoa(targetSh));
        if (targetEntry && !targetEntry.bi_thay_the_boi.includes(d.so_hieu)) {
          targetEntry.bi_thay_the_boi = [...targetEntry.bi_thay_the_boi, d.so_hieu].sort();
        }
      }
    }
  }
  return map;
}

/** Đọc đệ quy mọi bài .md / .html trong thư mục (bỏ qua file index/log/graph/node_modules). */
export function docBaiVietTuThuMuc(dirPath, { boQuaTen = new Set(['index.md', 'log.md', 'chuan-mau-wiki-source.md']) } = {}) {
  const bai = [];
  const walk = (cur) => {
    if (!existsSync(cur)) return;
    for (const name of readdirSync(cur).sort()) {
      if (name === 'graph' || name === 'node_modules' || name === '.git') continue;
      const full = join(cur, name);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
        continue;
      }
      const ext = extname(name).toLowerCase();
      if (ext !== '.md' && ext !== '.html' && ext !== '.htm') continue;
      if (boQuaTen.has(name)) continue;
      const raw = readFileSync(full, 'utf8');
      if (ext === '.md') {
        const { meta, body } = phanTichFrontmatter(raw);
        bai.push({
          id: relative(dirPath, full).replace(/\\/g, '/'),
          tieu_de: meta.title || name,
          duong_dan: relative(dirPath, full).replace(/\\/g, '/'),
          noi_dung: body,
        });
      } else {
        const titleM = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        bai.push({
          id: relative(dirPath, full).replace(/\\/g, '/'),
          tieu_de: titleM ? boTheHtml(titleM[1]) : name,
          duong_dan: relative(dirPath, full).replace(/\\/g, '/'),
          noi_dung: boTheHtml(raw),
        });
      }
    }
  };
  walk(dirPath);
  return bai;
}

/** Đọc mảng bài viết từ JSON (WordPress / content-factory: hỗ trợ mảng hoặc `{ posts / bai_viet }`). */
export function docBaiVietTuJson(jsonInput) {
  const parsed = typeof jsonInput === 'string' ? JSON.parse(jsonInput) : jsonInput;
  const arr = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed?.posts) ? parsed.posts : (Array.isArray(parsed?.bai_viet) ? parsed.bai_viet : []));
  return arr.map((p, idx) => ({
    id: String(p.id ?? p.slug ?? `post-${idx + 1}`),
    tieu_de: p.title || p.tieu_de || p.slug || `Bài viết #${idx + 1}`,
    duong_dan: p.url || p.link || p.slug || p.duong_dan || `post-${idx + 1}`,
    noi_dung: /<[a-z][\s\S]*>/i.test(String(p.content || p.noi_dung || p.body || ''))
      ? boTheHtml(p.content || p.noi_dung || p.body || '')
      : String(p.content || p.noi_dung || p.body || ''),
  }));
}

/** Quét danh sách bài viết đối chiếu sổ hiệu lực và SLA `<= hanNgay` ngày (mặc định 7). */
export function quetBaiVietLoiThoi({
  baiViet = [],
  registryJson,
  bangThayDoi = null,
  homNayNgay = homNay(),
  hanNgay = 7,
} = {}) {
  const vbMap = taoBanDoTraCuuHieuLuc(registryJson);
  const han = Number.isFinite(Number(hanNgay)) ? Math.max(0, Number(hanNgay)) : 7;

  const thayTheTuBtd = new Map();
  for (const d of bangThayDoi?.doi_tinh_trang || []) {
    if (d?.so_hieu && Array.isArray(d.thay_the_boi) && d.thay_the_boi.length) {
      thayTheTuBtd.set(khoa(d.so_hieu), d.thay_the_boi);
    }
  }

  const danhSach = [];
  let tongViPhamSla = 0;
  let tongCanCapNhat = 0;

  for (const bv of baiViet) {
    const text = String(bv?.noi_dung || '');
    const re = new RegExp(RE_SO_HIEU_WIKI.source, 'g');
    const seenKeys = new Set();
    const occByKey = new Map();
    const matches = [];
    for (const m of text.matchAll(re)) {
      const sh = m[0];
      const k = khoa(sh);
      const idx = m.index ?? 0;
      if (!occByKey.has(k)) occByKey.set(k, []);
      occByKey.get(k).push({ sh, idx });
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        matches.push({ sh, k });
      }
    }

    const vanBanLoiThoi = [];
    for (const { k } of matches) {
      const entry = vbMap.get(k);
      if (!entry) continue;
      if (entry.loai === 'THONG_BAO') continue;
      if (entry.tinh_trang !== 'HET_HIEU_LUC' && entry.tinh_trang !== 'TAM_NGUNG_HIEU_LUC') continue;

      const thayTheList = [...new Set([...entry.bi_thay_the_boi, ...(thayTheTuBtd.get(k) || [])])].sort();
      const daNhacThayThe = thayTheList.some((tt) => seenKeys.has(khoa(tt)));
      if (daNhacThayThe) continue;

      const occs = occByKey.get(k) || [];
      const coNguCanhLichSu = occs.some(({ sh, idx }) => {
        const doanXungQuanh = text.slice(Math.max(0, idx - 100), Math.min(text.length, idx + sh.length + 220));
        return RE_NGU_CANH_LICH_SU.test(doanXungQuanh);
      });
      if (coNguCanhLichSu) continue;

      const soNgayQuaHan = soNgayGiua(entry.het_hieu_luc_tu, homNayNgay);
      const viPhamSla = soNgayQuaHan !== null ? soNgayQuaHan > han : true;
      vanBanLoiThoi.push({
        so_hieu: entry.so_hieu,
        tinh_trang: entry.tinh_trang,
        het_hieu_luc_tu: entry.het_hieu_luc_tu,
        so_ngay_qua_han: soNgayQuaHan,
        vi_pham_sla_7_ngay: viPhamSla,
        goi_y_thay_the: thayTheList,
      });
    }

    if (vanBanLoiThoi.length > 0) {
      tongCanCapNhat += 1;
      const viPhamSlaBai = vanBanLoiThoi.some((v) => v.vi_pham_sla_7_ngay);
      if (viPhamSlaBai) tongViPhamSla += 1;
      danhSach.push({
        id: bv.id,
        tieu_de: bv.tieu_de,
        duong_dan: bv.duong_dan,
        nhan_goi_y: 'CHUA_CAP_NHAT_LUAT',
        muc_canh_bao: viPhamSlaBai ? 'VI_PHAM_SLA_7_NGAY' : 'CAN_CAP_NHAT_TRONG_HAN',
        vi_pham_sla_7_ngay: viPhamSlaBai,
        van_ban_loi_thoi: vanBanLoiThoi,
      });
    }
  }

  return {
    chuan_quet: CHUAN_QUET_BAI_VIET,
    hom_nay: homNayNgay,
    han_ngay_sla: han,
    tong_bai_quet: baiViet.length,
    tong_bai_can_cap_nhat: tongCanCapNhat,
    tong_bai_vi_pham_sla: tongViPhamSla,
    dat_sla_7_ngay: tongViPhamSla === 0,
    ket_qua: danhSach,
  };
}

/** Xuất báo cáo Markdown cho kết quả quét bài viết lỗi thời. */
export function dinhDangMarkdownQuetBaiViet(res) {
  const lines = [
    `# Báo cáo quét bài viết dẫn văn bản hết hiệu lực (SLA <= ${res.han_ngay_sla} ngày)`,
    '',
    `- **Ngày mốc:** \`${res.hom_nay}\` | **Đã quét:** ${res.tong_bai_quet} bài | **Cần cập nhật:** ${res.tong_bai_can_cap_nhat} | **Vi phạm SLA (> ${res.han_ngay_sla} ngày):** ${res.tong_bai_vi_pham_sla}`,
  ];
  for (const b of res.ket_qua || []) {
    const vbStr = b.van_ban_loi_thoi
      .map((v) => `${v.so_hieu} [${v.tinh_trang}${v.het_hieu_luc_tu ? `, hết HL ${v.het_hieu_luc_tu}` : ''}${v.goi_y_thay_the.length ? ` -> ${v.goi_y_thay_the.join(', ')}` : ''}]`)
      .join('; ');
    lines.push(`- \`${b.duong_dan}\` (**${b.nhan_goi_y}** | ${b.muc_canh_bao}): ${vbStr}`);
  }
  return lines.join('\n') + '\n';
}

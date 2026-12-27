#!/usr/bin/env node
// Công cụ nhúng vector nhị phân bit(768) toàn kho PLHQ qua trạm GPU nội bộ (9Router) & lưu trữ gọn trong data/embed-bit768/.
// Chạy đầy đủ:   node tools/nhung-bit768.mjs
// Chạy gia tăng: node tools/nhung-bit768.mjs --gia-tang
// Kiểm tra recall: node tools/nhung-bit768.mjs --kiem-tra-recall
// Test offline:  node tools/nhung-bit768.mjs --mock --out-dir /tmp/test-bit768
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { homNay, khoa, napSo, ROOT } from './lib/registry.mjs';
import { docDieuKhoanDayDu, dungDieuKhoan } from './lib/dieu-khoan-dist.mjs';
import { dungThuTucChuyenNganh } from './lib/thu-tuc-chuyen-nganh.mjs';
import { dungXuatXuFta } from './lib/xuat-xu-fta.mjs';
import { dungPhongVeThuongMai } from './lib/phong-ve-thuong-mai.mjs';
import { napSuaDoiDieu } from './lib/sua-doi-dieu.mjs';
import { dungThucThePlhq } from './lib/thuc-the-plhq.mjs';
import { dungWikiDist } from './lib/wiki-dist.mjs';
import { idDieuKhoan, tinhVanTay } from './lib/van-tay.mjs';
import { docKetQuaDaXong, ghiDongKetQua, xuatDanhSachVaoJsonl } from './lib/ket-qua-jsonl.mjs';
import {
  BIT768_SCHEMA_VERSION,
  SO_BIT,
  SO_BYTE_MOI_DOAN,
  SO_TU_U32,
  dongGoiMotVectorBit768,
  luongTuHoaRaBitQ768,
  napChiMucBit768TuKho,
  nhungNgoaiTuyenQuaGpu,
  tinhTamTrungBinh768,
  truyVanHammingBit768,
} from './lib/adapters/embed-bit768-adapter.mjs';

export const DEFAULT_EMBED_MODEL = 'nomic-embed-text-v2-moe:latest';
const MAX_EMBED_CHARS = 4000;

export function docCauHinh9Router({ env = process.env, envFilePath = join(homedir(), '.config', 'oz', '9router.env') } = {}) {
  let baseUrl = env.OZ_GPU_EMBED_URL || env.OZ_GPU_URL || env.OZ_9ROUTER_BASE_URL || '';
  let apiKey = env.OZ_9ROUTER_API_KEY || '';
  if ((!baseUrl || !apiKey) && envFilePath && existsSync(envFilePath)) {
    const raw = readFileSync(envFilePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const s = line.trim();
      if (!s || s.startsWith('#')) continue;
      const m = s.match(/^([A-Z0-9_]+)\s*=\s*(.+)$/);
      if (!m) continue;
      const val = m[2].trim().replace(/^['"]|['"]$/g, '');
      if (m[1] === 'OZ_9ROUTER_BASE_URL' && !baseUrl) baseUrl = val;
      if (m[1] === 'OZ_9ROUTER_API_KEY' && !apiKey) apiKey = val;
    }
  }
  return { baseUrl: baseUrl.trim(), apiKey: apiKey.trim() };
}

export function catNoiDungNhung(text, maxChars = MAX_EMBED_CHARS) {
  const s = String(text || '').normalize('NFC').replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  return s.length <= maxChars ? s : `${s.slice(0, maxChars - 3)}...`;
}

export function taoVectorMock768(text) {
  const digest = tinhVanTay(text);
  const vec = new Float32Array(SO_BIT);
  let seed = parseInt(digest.slice(0, 8), 16) >>> 0;
  for (let d = 0; d < SO_BIT; d += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    vec[d] = ((seed & 0xffff) / 32767.5) - 1.0;
  }
  return vec;
}

function xayBanDoDieuNguonALocal(dieuKhoanDist, root) {
  const byId = new Map();
  const byCapDieu = new Map();
  for (const vb of dieuKhoanDist?.nguyen_van_nguon_a || []) {
    for (const dk of vb.dieu_khoan || []) {
      const id = dk.id || idDieuKhoan(vb.slug, dk.dieu, dk.khoan, dk.diem, dk.phan);
      const rec = { ...dk, id, so_hieu: vb.so_hieu, slug: vb.slug, tinh_trang_vb: vb.tinh_trang };
      byId.set(id, rec);
      const capDieu = idDieuKhoan(vb.slug, dk.dieu, null, null, dk.phan);
      let arr = byCapDieu.get(capDieu);
      if (!arr) { arr = []; byCapDieu.set(capDieu, arr); }
      arr.push(rec);
    }
  }
  if (root) {
    const { fullBySlug } = docDieuKhoanDayDu(root);
    for (const [slug, clauses] of fullBySlug.entries()) {
      for (const c of clauses || []) {
        const id = idDieuKhoan(slug, c.dieu, c.khoan ?? null, c.diem ?? null, c.phan ?? null);
        const existing = byId.get(id) || byCapDieu.get(idDieuKhoan(slug, c.dieu, null, null, c.phan ?? null))?.[0];
        byId.set(id, {
          ...c,
          id,
          van: tinhVanTay(c.noi_dung || ''),
          so_hieu: existing?.so_hieu || slug,
          slug,
          tinh_trang_vb: existing?.tinh_trang_vb || null,
        });
      }
    }
  }
  return { byId, byCapDieu };
}

export function thuThapMucNhungBit768(root = ROOT, today = homNay(), { khongTienTo = false } = {}) {
  const so = napSo(root);
  const dieuKhoan = dungDieuKhoan(so, root, today);
  const thuTuc = dungThuTucChuyenNganh(so, root, today);
  const fta = dungXuatXuFta(so, root, today);
  const pvtm = dungPhongVeThuongMai(so, root, today);
  const sdd = napSuaDoiDieu(root);
  const thucThe = dungThucThePlhq(so, root, today, { dieuKhoanDist: dieuKhoan, thuTucDist: thuTuc, pvtmDist: pvtm });
  const wiki = dungWikiDist(so, root, today);

  const { byId, byCapDieu } = xayBanDoDieuNguonALocal(dieuKhoan, root);
  const anchorIds = new Set();

  for (const tt of thuTuc?.thu_tuc || []) {
    for (const hs of tt.ho_so_bat_buoc || []) if (hs.id_dieu) anchorIds.add(hs.id_dieu);
    if (tt.thoi_han_giai_quyet?.id_dieu) anchorIds.add(tt.thoi_han_giai_quyet.id_dieu);
    for (const mg of tt.truong_hop_mien_giam || []) if (mg.id_dieu) anchorIds.add(mg.id_dieu);
  }
  for (const qt of fta?.quy_tac_tham_dinh_co || []) {
    for (const cc of qt.can_cu_dieu_khoan || []) if (cc.id_dieu) anchorIds.add(cc.id_dieu);
  }
  for (const vv of pvtm?.vu_viec || []) {
    for (const qd of vv.quyet_dinh_hien_hanh || []) if (qd.id_dieu) anchorIds.add(qd.id_dieu);
  }
  for (const rec of sdd?.banGhi || []) {
    for (const td of rec.tac_dong || []) if (td.id_dieu_nguon && td.van_dieu_nguon) anchorIds.add(td.id_dieu_nguon);
  }
  const conceptsDir = join(root, 'wiki', 'concepts');
  if (existsSync(conceptsDir)) {
    for (const f of readdirSync(conceptsDir).filter((x) => x.endsWith('.md')).sort()) {
      const raw = readFileSync(join(conceptsDir, f), 'utf8');
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!m) continue;
      try {
        const fm = yaml.load(m[1], { schema: yaml.CORE_SCHEMA });
        for (const dep of fm?.dep_units || []) if (dep?.unit_eid) anchorIds.add(String(dep.unit_eid).trim());
      } catch { /* bỏ qua frontmatter lỗi */ }
    }
  }
  for (const e of thucThe?.thuc_the || []) {
    for (const a of e.diem_neo_dieu_khoan || []) {
      const id = a?.id_dieu || a?.unit_eid;
      if (id) anchorIds.add(id);
    }
  }

  const items = [];
  const seenIds = new Set();

  for (const idDieu of [...anchorIds].sort()) {
    const hit = byId.get(idDieu) || (byCapDieu.get(idDieu)?.[0] ?? null);
    if (!hit || !hit.noi_dung) continue;
    if (seenIds.has(idDieu)) continue;
    seenIds.add(idDieu);
    const sha256 = hit.van || tinhVanTay(hit.noi_dung || '');
    const header = `${hit.so_hieu || hit.slug} Điều ${hit.dieu}${hit.khoan != null ? ` Khoản ${hit.khoan}` : ''}${hit.diem != null ? ` Điểm ${hit.diem}` : ''}`;
    const docPrefix = khongTienTo ? '' : 'search_document: ';
    items.push({
      id: idDieu,
      loai: 'dieu_khoan',
      so_hieu: hit.so_hieu || hit.slug || null,
      nguon: hit.slug ? `data/dieu-khoan-day-du/${hit.slug}` : null,
      sha256,
      text: catNoiDungNhung(`${docPrefix}${header}\n${hit.noi_dung}`),
    });
  }

  for (const c of wiki?.chunks?.chunks || []) {
    const id = c.chunk_id;
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    const soHieu = (c.van_ban_lien_quan || []).map((v) => v?.so_hieu).filter(Boolean).slice(0, 4).join(', ') || null;
    const sha256 = tinhVanTay(`${c.tieu_de || ''}\n${c.muc || ''}\n${c.noi_dung || ''}`);
    const docPrefix = khongTienTo ? '' : 'search_document: ';
    items.push({
      id,
      loai: 'wiki_chunk',
      so_hieu: soHieu,
      nguon: c.duong_dan || null,
      sha256,
      text: catNoiDungNhung(`${docPrefix}${c.tieu_de || c.slug}${c.muc ? ` — ${c.muc}` : ''}\n${c.noi_dung || ''}`),
    });
  }

  return items;
}

export async function nhungTheoLoAnToan(texts, {
  model = DEFAULT_EMBED_MODEL,
  endpoint,
  apiKey,
  batchSize = 64,
  maxRetries = 12,
  retryMaxWaitMs = 1_800_000,
  minIntervalMs = null,
  mock = false,
  embedFn = null,
  onProgress = null,
  onBatchDone = null,
  sleepImpl = (ms) => new Promise((r) => setTimeout(r, ms)),
  stopSignal = null,
} = {}) {
  const out = [];
  const totalBatches = Math.ceil(texts.length / batchSize);
  const paceMs = minIntervalMs ?? ((!mock && !embedFn) ? 1100 : 0);
  let lastReqAt = 0;
  for (let start = 0, batchIdx = 0; start < texts.length; start += batchSize, batchIdx += 1) {
    if (stopSignal?.aborted) throw new Error('DA_NHAN_LENH_DUNG');
    const batch = texts.slice(start, start + batchSize);
    let vecs = null;
    let waitedBatchMs = 0;
    let errAttempts = 0;
    while (true) {
      if (stopSignal?.aborted) throw new Error('DA_NHAN_LENH_DUNG');
      try {
        if (paceMs > 0) {
          const wait = paceMs - (Date.now() - lastReqAt);
          if (wait > 0) await sleepImpl(wait);
          lastReqAt = Date.now();
        }
        if (embedFn) {
          vecs = await embedFn(batch, { model, endpoint, apiKey });
        } else if (mock) {
          vecs = batch.map((t) => taoVectorMock768(t));
        } else {
          vecs = await nhungNgoaiTuyenQuaGpu({ texts: batch, model, endpoint, apiKey, timeoutMs: 90_000 });
        }
        if (!Array.isArray(vecs) || vecs.length !== batch.length) {
          throw new Error(`Số vector trả về (${vecs?.length}) lệch batch (${batch.length})`);
        }
        break;
      } catch (err) {
        if (stopSignal?.aborted || err?.message === 'DA_NHAN_LENH_DUNG') {
          throw new Error('DA_NHAN_LENH_DUNG');
        }
        const msg = String(err?.message || '');
        const isBusy = err?.status === 429 || err?.status === 503 || /\b(?:429|503)\b/.test(msg);
        if (isBusy) {
          if (waitedBatchMs >= retryMaxWaitMs) throw err;
          const retryMs = Number.isFinite(err?.retryAfterMs) ? err.retryAfterMs : 20_000;
          const backoffMs = Math.min(retryMaxWaitMs - waitedBatchMs, Math.max(500, retryMs));
          waitedBatchMs += backoffMs;
          await sleepImpl(backoffMs);
          continue;
        }
        errAttempts += 1;
        if (errAttempts > maxRetries) throw err;
        await sleepImpl(500 * (2 ** (errAttempts - 1)));
      }
    }
    for (const v of vecs) out.push(v);
    if (onBatchDone) onBatchDone({ start, end: start + batch.length, vecs, batchIdx: batchIdx + 1, totalBatches });
    if (onProgress) onProgress({ batchIdx: batchIdx + 1, totalBatches, done: out.length, total: texts.length });
  }
  return out;
}

function docPartialVecs(partialPath) {
  const map = new Map();
  if (!partialPath || !existsSync(partialPath)) return map;
  for (const line of readFileSync(partialPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try {
      const obj = JSON.parse(t);
      if (obj?.id && obj?.sha256 && Array.isArray(obj.vec) && obj.vec.length >= SO_BIT) {
        map.set(obj.id, { sha256: obj.sha256, vec: obj.vec });
      }
    } catch {
      // Bỏ qua dòng viết dở khi bị SIGTERM
    }
  }
  return map;
}

export function chuanHoaTenMoHinhMeta(model) {
  return String(model || '').trim().replace(/^gpu-5060\//, '');
}

export async function chayNhungBit768({
  root = ROOT,
  outDir = join(ROOT, 'data', 'embed-bit768'),
  model = DEFAULT_EMBED_MODEL,
  batchSize = 64,
  giaTang = false,
  mock = false,
  dryRun = false,
  khongTienTo = false,
  itemsOverride = null,
  embedFn = null,
  endpoint = '',
  apiKey = '',
  ketQuaPath = process.env.OZ_GPU_KET_QUA || null,
  xuatVaoPath = null,
  quiet = false,
  stopSignal = null,
  sleepImpl = (ms) => new Promise((r) => setTimeout(r, ms)),
  maxRetries = 12,
  retryMaxWaitMs = 1_800_000,
  minIntervalMs = null,
} = {}) {
  const t0 = performance.now();
  const cfg = (!dryRun && !mock && !embedFn) ? docCauHinh9Router() : { baseUrl: '', apiKey: '' };
  const resolvedEndpoint = endpoint || cfg.baseUrl;
  const resolvedApiKey = apiKey || cfg.apiKey;
  if (!dryRun && !mock && !embedFn && !resolvedEndpoint) {
    throw new Error('Thiếu OZ_GPU_URL / OZ_GPU_EMBED_URL / OZ_9ROUTER_BASE_URL để nhúng qua GPU.');
  }

  const items = itemsOverride || thuThapMucNhungBit768(root, homNay(), { khongTienTo });
  const resolvedKetQua = ketQuaPath ? resolve(root, ketQuaPath) : null;
  const resolvedXuatVao = xuatVaoPath ? resolve(root, xuatVaoPath) : null;
  if (resolvedXuatVao && (dryRun || !existsSync(resolvedXuatVao))) {
    xuatDanhSachVaoJsonl(
      resolvedXuatVao,
      items.map((x) => ({ id: x.id, loai: x.loai })),
    );
  }
  if (dryRun) {
    return {
      che_do: 'dry_run',
      tong_muc: items.length,
      vao_path: resolvedXuatVao,
      ms: Number((performance.now() - t0).toFixed(1)),
    };
  }
  const doneIds = docKetQuaDaXong(resolvedKetQua);
  const partialPath = join(outDir, '.partial-vecs.jsonl');
  const partialMap = docPartialVecs(partialPath);
  const metaPath = join(outDir, 'plhq-bit768.meta.json');
  const binPath = join(outDir, 'plhq-bit768.bin');

  let prevMap = null;
  let prevMean = null;
  if (giaTang && existsSync(metaPath) && existsSync(binPath)) {
    try {
      const prevMeta = JSON.parse(readFileSync(metaPath, 'utf8'));
      const prevBin = readFileSync(binPath);
      const prevModelBase = chuanHoaTenMoHinhMeta(prevMeta?.model);
      const curModelBase = chuanHoaTenMoHinhMeta(model);
      if (
        prevMeta?.schema === BIT768_SCHEMA_VERSION
        && prevModelBase === curModelBase
        && Array.isArray(prevMeta.mean) && prevMeta.mean.length === SO_BIT
        && Array.isArray(prevMeta.items)
        && prevMeta.items.length * SO_BYTE_MOI_DOAN === prevBin.byteLength
      ) {
        prevMean = Float64Array.from(prevMeta.mean);
        prevMap = new Map();
        prevMeta.items.forEach((it, idx) => {
          prevMap.set(it.id, {
            sha256: it.sha256,
            slice: prevBin.subarray(idx * SO_BYTE_MOI_DOAN, (idx + 1) * SO_BYTE_MOI_DOAN),
          });
        });
        const identical = prevMeta.items.length === items.length
          && items.every((it, idx) => prevMeta.items[idx]?.id === it.id && prevMeta.items[idx]?.sha256 === it.sha256);
        if (identical) {
          if (resolvedKetQua) {
            for (const it of items) ghiDongKetQua(resolvedKetQua, { id: it.id, status: 'skip', dat: true, sha256: it.sha256 }, doneIds);
          }
          rmSync(partialPath, { force: true });
          return {
            skipped: true,
            tong_muc: items.length,
            api_calls_items: 0,
            byteLength: prevBin.byteLength,
            metaPath,
            binPath,
            ms: Number((performance.now() - t0).toFixed(1)),
          };
        }
      }
    } catch {
      prevMap = null;
      prevMean = null;
    }
  }

  let binOut;
  let meanRounded;
  let apiCalledItems = 0;

  const luuBatchTam = (batchIdxList, vecs) => {
    if (resolvedKetQua || stopSignal) {
      mkdirSync(outDir, { recursive: true });
      const cacheLines = [];
      for (let j = 0; j < batchIdxList.length; j += 1) {
        const it = items[batchIdxList[j]];
        const v = Array.from(vecs[j]);
        cacheLines.push(JSON.stringify({ id: it.id, sha256: it.sha256, vec: v }));
        partialMap.set(it.id, { sha256: it.sha256, vec: v });
      }
      if (cacheLines.length > 0) appendFileSync(partialPath, `${cacheLines.join('\n')}\n`, 'utf8');
    }
    if (resolvedKetQua) {
      for (const itemIdx of batchIdxList) {
        const it = items[itemIdx];
        ghiDongKetQua(resolvedKetQua, { id: it.id, status: 'xong', dat: true, sha256: it.sha256 }, doneIds);
      }
    }
  };

  try {
    if (prevMap && prevMean) {
      const needIdx = [];
      const todoIdx = [];
      const todoTexts = [];
      items.forEach((it, idx) => {
        const hit = prevMap.get(it.id);
        if (!hit || hit.sha256 !== it.sha256) {
          needIdx.push(idx);
          const cached = partialMap.get(it.id);
          if (!(doneIds.has(it.id) && cached && cached.sha256 === it.sha256)) {
            todoIdx.push(idx);
            todoTexts.push(it.text);
          }
        } else if (resolvedKetQua) {
          ghiDongKetQua(resolvedKetQua, { id: it.id, status: 'skip', dat: true, sha256: it.sha256 }, doneIds);
        }
      });
      apiCalledItems = todoTexts.length;
      const newVecs = todoTexts.length > 0
        ? await nhungTheoLoAnToan(todoTexts, {
          model,
          endpoint: resolvedEndpoint,
          apiKey: resolvedApiKey,
          batchSize,
          maxRetries,
          retryMaxWaitMs,
          minIntervalMs,
          mock,
          embedFn,
          stopSignal,
          sleepImpl,
          onBatchDone: ({ start, end, vecs }) => luuBatchTam(todoIdx.slice(start, end), vecs),
        })
        : [];
      const vecByItemIdx = new Map();
      for (const idx of needIdx) {
        const c = partialMap.get(items[idx].id);
        if (c && c.sha256 === items[idx].sha256) vecByItemIdx.set(idx, c.vec);
      }
      todoIdx.forEach((itemIdx, pos) => { vecByItemIdx.set(itemIdx, newVecs[pos]); });

      binOut = Buffer.allocUnsafe(items.length * SO_BYTE_MOI_DOAN);
      const tmpU32 = new Uint32Array(SO_TU_U32);
      for (let i = 0; i < items.length; i += 1) {
        const targetOff = i * SO_BYTE_MOI_DOAN;
        if (vecByItemIdx.has(i)) {
          dongGoiMotVectorBit768(vecByItemIdx.get(i), prevMean, tmpU32, 0);
          Buffer.from(tmpU32.buffer, tmpU32.byteOffset, SO_BYTE_MOI_DOAN).copy(binOut, targetOff);
        } else {
          prevMap.get(items[i].id).slice.copy(binOut, targetOff);
        }
      }
      meanRounded = Array.from(prevMean, (x) => Number(x.toFixed(6)));
    } else {
      const todoIdx = [];
      const todoTexts = [];
      items.forEach((it, idx) => {
        const cached = partialMap.get(it.id);
        if (!(doneIds.has(it.id) && cached && cached.sha256 === it.sha256)) {
          todoIdx.push(idx);
          todoTexts.push(it.text);
        }
      });
      apiCalledItems = todoTexts.length;
      const computedVecs = todoTexts.length > 0
        ? await nhungTheoLoAnToan(todoTexts, {
          model,
          endpoint: resolvedEndpoint,
          apiKey: resolvedApiKey,
          batchSize,
          maxRetries,
          retryMaxWaitMs,
          minIntervalMs,
          mock,
          embedFn,
          stopSignal,
          sleepImpl,
          onBatchDone: ({ start, end, vecs }) => luuBatchTam(todoIdx.slice(start, end), vecs),
          onProgress: quiet ? null : ({ batchIdx, totalBatches, done, total }) => {
            if (batchIdx === 1 || batchIdx % 25 === 0 || batchIdx === totalBatches) {
              console.log(`  [nhung-bit768] batch ${batchIdx}/${totalBatches} (${done}/${total})`);
            }
          },
        })
        : [];
      const allVecs = new Array(items.length);
      items.forEach((it, idx) => {
        const c = partialMap.get(it.id);
        if (c && c.sha256 === it.sha256) allVecs[idx] = c.vec;
      });
      todoIdx.forEach((itemIdx, pos) => { allVecs[itemIdx] = computedVecs[pos]; });
      const rawMean = tinhTamTrungBinh768(allVecs);
      meanRounded = Array.from(rawMean, (x) => Number(x.toFixed(6)));
      const packed = luongTuHoaRaBitQ768(allVecs, Float64Array.from(meanRounded));
      binOut = Buffer.from(packed.db64.buffer, packed.db64.byteOffset, packed.byteLength);
    }
  } catch (err) {
    if (err?.message === 'DA_NHAN_LENH_DUNG' || stopSignal?.aborted) {
      return {
        skipped: false,
        da_ngat_an_toan: true,
        tong_muc: items.length,
        da_xong_tam: doneIds.size,
        api_calls_items: apiCalledItems,
        ms: Number((performance.now() - t0).toFixed(1)),
      };
    }
    throw err;
  }

  mkdirSync(outDir, { recursive: true });
  const countDk = items.filter((x) => x.loai === 'dieu_khoan').length;
  const countWiki = items.filter((x) => x.loai === 'wiki_chunk').length;
  const metaOut = {
    schema: BIT768_SCHEMA_VERSION,
    model: chuanHoaTenMoHinhMeta(model),
    so_bit: SO_BIT,
    so_byte_moi_doan: SO_BYTE_MOI_DOAN,
    tong_muc: items.length,
    thong_ke: { dieu_khoan: countDk, wiki_chunk: countWiki },
    ngay_tao: homNay(),
    mean: meanRounded,
    items: items.map(({ text: _omit, ...rest }) => rest),
  };
  const binTmp = `${binPath}.tmp.${process.pid}`;
  const metaTmp = `${metaPath}.tmp.${process.pid}`;
  writeFileSync(binTmp, binOut);
  writeFileSync(metaTmp, `${JSON.stringify(metaOut)}\n`, 'utf8');
  renameSync(binTmp, binPath);
  renameSync(metaTmp, metaPath);
  rmSync(partialPath, { force: true });

  return {
    skipped: false,
    da_ngat_an_toan: false,
    tong_muc: items.length,
    dieu_khoan: countDk,
    wiki_chunk: countWiki,
    api_calls_items: apiCalledItems,
    byteLength: binOut.byteLength,
    metaPath,
    binPath,
    ms: Number((performance.now() - t0).toFixed(1)),
  };
}

export async function kiemTraRecallBit768({
  root = ROOT,
  evalPath = join(ROOT, 'eval', 'cau-hoi-nghiep-vu.yaml'),
  limitQueries = 60,
  model = DEFAULT_EMBED_MODEL,
  outDir = null,
  khongTienTo = false,
  endpoint = '',
  apiKey = '',
  mock = false,
  embedFn = null,
} = {}) {
  const idx = napChiMucBit768TuKho(root, outDir ? {
    binPath: join(outDir, 'plhq-bit768.bin'),
    metaPath: join(outDir, 'plhq-bit768.meta.json'),
  } : {});
  const so = napSo(root);
  const cfg = (!mock && !embedFn) ? docCauHinh9Router() : { baseUrl: '', apiKey: '' };
  const resolvedEndpoint = endpoint || cfg.baseUrl;
  const resolvedApiKey = apiKey || cfg.apiKey;
  if (!mock && !embedFn && !resolvedEndpoint) throw new Error('Thiếu OZ_GPU_URL / OZ_GPU_EMBED_URL / OZ_9ROUTER_BASE_URL để kiểm tra recall trực tiếp trên GPU.');
  const evalDoc = yaml.load(readFileSync(evalPath, 'utf8'));
  const questions = (Array.isArray(evalDoc?.cau_hoi) ? evalDoc.cau_hoi : []).filter((q) => Array.isArray(q.van_ban_bat_buoc) && q.van_ban_bat_buoc.length > 0).slice(0, limitQueries);

  // Lọc an toàn hậu kiểm: loại văn bản HET_HIEU_LUC khỏi allowedIdxMask
  const activeMask = new Uint8Array(idx.N);
  for (let i = 0; i < idx.N; i += 1) {
    const it = idx.items[i];
    const shList = String(it.so_hieu || '').split(',').map((s) => s.trim()).filter(Boolean);
    const hasExpiredOnly = shList.length > 0 && shList.every((sh) => so.theoKhoa.get(khoa(sh))?.[0]?.tinh_trang === 'HET_HIEU_LUC');
    activeMask[i] = hasExpiredOnly ? 0 : 1;
  }

  const queryPrefix = khongTienTo ? '' : 'search_query: ';
  const queryTexts = questions.map((q) => `${queryPrefix}${q.cau_hoi}`);
  const qVecs = await nhungTheoLoAnToan(queryTexts, { model, endpoint: resolvedEndpoint, apiKey: resolvedApiKey, batchSize: 32, mock, embedFn });

  // Làm nóng JIT 1 lượt
  truyVanHammingBit768(idx, qVecs[0], { topK: 50, allowedIdxMask: activeMask, meanVec: idx.mean });

  const normSh = (s) => String(s || '').toUpperCase().replace(/\s+/g, '').replace(/Đ/g, 'D');
  let hitTop10 = 0;
  let hitTop20 = 0;
  let hitTop50 = 0;
  const latencies = [];

  for (let i = 0; i < questions.length; i += 1) {
    const t0 = performance.now();
    const hits = truyVanHammingBit768(idx, qVecs[i], { topK: 50, allowedIdxMask: activeMask, meanVec: idx.mean });
    latencies.push(performance.now() - t0);
    const expected = new Set(questions[i].van_ban_bat_buoc.map(normSh));
    const checkTopN = (n) => hits.slice(0, n).some((h) => {
      const it = idx.items[h.idx];
      const shs = String(it?.so_hieu || '').split(',').map((s) => normSh(s));
      return shs.some((s) => expected.has(s));
    });
    if (checkTopN(10)) hitTop10 += 1;
    if (checkTopN(20)) hitTop20 += 1;
    if (checkTopN(50)) hitTop50 += 1;
  }

  latencies.sort((a, b) => a - b);
  const p50 = Number((latencies[Math.floor(latencies.length * 0.5)] || 0).toFixed(3));
  const avg = Number((latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length)).toFixed(3));
  return {
    tong_cau: questions.length,
    tong_muc: idx.N,
    hit_top10: hitTop10,
    hit_top20: hitTop20,
    hit_top50: hitTop50,
    ti_le_top10: `${((100 * hitTop10) / questions.length).toFixed(1)}%`,
    ti_le_top20: `${((100 * hitTop20) / questions.length).toFixed(1)}%`,
    ti_le_top50: `${((100 * hitTop50) / questions.length).toFixed(1)}%`,
    hamming_p50_ms: p50,
    hamming_avg_ms: avg,
  };
}

export function tongHopKetQuaNhung(ketQuaPath) {
  if (!ketQuaPath || !existsSync(ketQuaPath)) {
    throw new Error(`Không tìm thấy tệp kết quả: ${ketQuaPath}`);
  }
  const seen = new Set();
  let trungLap = 0;
  let xong = 0;
  let skip = 0;
  let loi = 0;
  for (const line of readFileSync(ketQuaPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try {
      const obj = JSON.parse(t);
      if (!obj?.id) continue;
      if (seen.has(obj.id)) trungLap += 1;
      else {
        seen.add(obj.id);
        if (obj.status === 'skip') skip += 1;
        else if (obj.status === 'loi') loi += 1;
        else xong += 1;
      }
    } catch {
      // Bỏ qua dòng viết dở
    }
  }
  return {
    tong_dong_duy_nhat: seen.size,
    trung_lap: trungLap,
    xong,
    skip,
    loi,
    dat: trungLap === 0 && loi === 0 && seen.size > 0,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const argv = [];
  for (const raw of process.argv.slice(2)) {
    if (raw.startsWith('--') && raw.includes('=')) {
      const idx = raw.indexOf('=');
      argv.push(raw.slice(0, idx), raw.slice(idx + 1));
    } else {
      argv.push(raw);
    }
  }
  if (argv.includes('-h') || argv.includes('--help')) {
    console.log(
      'Cách dùng: node tools/nhung-bit768.mjs [--url <url>] [--model nomic-embed-text-v2-moe:latest] [--gia-tang] [--khong-tien-to] [--vao <file.jsonl>] [--ket-qua <file.jsonl>] [--tong-hop <file.jsonl>] [--dry-run] [--kiem-tra-recall] [--kem-recall] [--batch-size 64] [--out-dir <dir>] [--root <dir>] [--mock]',
    );
    process.exit(0);
  }
  const argVal = (flag) => {
    const idx = argv.indexOf(flag);
    return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : null;
  };
  const root = argVal('--root') ? resolve(argVal('--root')) : ROOT;
  if (argVal('--tong-hop')) {
    const p = argVal('--tong-hop');
    const resolvedTongHop = existsSync(resolve(process.cwd(), p)) ? resolve(process.cwd(), p) : resolve(root, p);
    const sum = tongHopKetQuaNhung(resolvedTongHop);
    console.log(JSON.stringify(sum, null, 2));
    process.exit(sum.dat ? 0 : 1);
  }
  const outDir = argVal('--out-dir') ? resolve(argVal('--out-dir')) : join(root, 'data', 'embed-bit768');
  const model = argVal('--model') || process.env.OZ_GPU_MODEL || process.env.OZ_EMBED_MODEL || DEFAULT_EMBED_MODEL;
  const endpoint = argVal('--url') || argVal('--endpoint') || process.env.OZ_GPU_URL || '';
  const ketQuaPath = argVal('--ket-qua') || process.env.OZ_GPU_KET_QUA || null;
  const xuatVaoPath = argVal('--vao') || argVal('--xuat-vao') || null;
  const batchSize = Number(argVal('--batch-size')) || 64;
  const giaTang = argv.includes('--gia-tang');
  const khongTienTo = argv.includes('--khong-tien-to');
  const mock = argv.includes('--mock');
  const dryRun = argv.includes('--dry-run') || argv.includes('--prepare-vao');

  if (argv.includes('--kiem-tra-recall')) {
    const res = await kiemTraRecallBit768({ root, model, outDir: argVal('--out-dir') ? resolve(argVal('--out-dir')) : null, khongTienTo, endpoint, mock });
    console.log(JSON.stringify(res, null, 2));
  } else {
    const stopController = new AbortController();
    for (const sig of ['SIGTERM', 'SIGINT']) {
      process.on(sig, () => {
        if (!stopController.signal.aborted) stopController.abort();
      });
    }
    const res = await chayNhungBit768({
      root,
      outDir,
      model,
      batchSize,
      giaTang,
      khongTienTo,
      mock,
      dryRun,
      endpoint,
      ketQuaPath,
      xuatVaoPath,
      stopSignal: stopController.signal,
    });
    if (argv.includes('--kem-recall') && !dryRun && !res.da_ngat_an_toan) {
      const recall = await kiemTraRecallBit768({ root, model, outDir, khongTienTo, endpoint, mock });
      writeFileSync(join(outDir, 'recall.json'), `${JSON.stringify(recall, null, 2)}\n`, 'utf8');
      res.recall = recall;
    }
    console.log(JSON.stringify(res, null, 2));
  }
}

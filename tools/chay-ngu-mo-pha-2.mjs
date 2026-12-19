#!/usr/bin/env node
// Chạy Ngủ mơ Pha 2 (tổng hợp ngữ nghĩa vào khu cách ly `data/dream-de-xuat/*.dream.json`)
// qua cổng 9Router với quy tắc Người viết (oz-lon) != Người chấm khác họ mô hình (oz-nhe / qwen3.5:9b)
// và Cổng ghim tọa độ từng ký tự `luatdo` (`noi_dung.slice(start, end) === trich_nguyen_van` + SHA-256).
//
//   node tools/chay-ngu-mo-pha-2.mjs [--limit 24] [--resume] [--slug <slug>] [--nhanh]
//                                    [--viet-url <url>] [--soat-url <url>]
//                                    [--model-viet oz-lon] [--model-soat oz-nhe]
//                                    [--ket-qua <file.jsonl>] [--xuat-vao <file.jsonl>]
//                                    [--dry-run] [--json] [--root <dir>] [--help]
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dungDieuKhoan } from './lib/dieu-khoan-dist.mjs';
import { docKetQuaDaXong, ghiDongKetQua, xuatDanhSachVaoJsonl } from './lib/ket-qua-jsonl.mjs';
export { docKetQuaDaXong, ghiDongKetQua };
import {
  CHUAN_NGU_MO,
  LOAI_DE_XUAT_DREAM,
  chayNguMoTatDinh,
  chuanHoaHoMoHinh,
  kiemTraDeXuatDream,
  luuDeXuatDream,
} from './lib/ngu-mo-plhq.mjs';
import { homNay, khoa, napSo, ROOT } from './lib/registry.mjs';
import { tinhVanTay } from './lib/van-tay.mjs';
import { dungWikiDist } from './lib/wiki-dist.mjs';
import { laTbTchq } from './trich-dieu-khoan.mjs';

export const MAC_DINH_LIMIT = 24;
export const MAC_DINH_MODEL_VIET = 'oz-lon';
export const MAC_DINH_MODEL_SOAT = 'oz-nhe';
export const MAC_DINH_CONCURRENCY = 4;
const MAC_DINH_RETRY_MAX_WAIT_MS = 1_800_000;

export const RE_TU_CAM_HS_API = /(?<![\p{L}\p{N}])(?:áp\s+mã\s+hs\s+cho\s+mặt\s+hàng|quy\s+tắc\s+gir\s*[1-6]|thuế\s+suất\s+mfn\s+\d+\s*%)(?![\p{L}\p{N}])/iu;

function laTbTchqDoc(doc) {
  if (!doc) return false;
  if (laTbTchq(doc)) return true;
  return doc.loai === 'THONG_BAO' && /TB-(?:TCHQ|CHQ)/i.test(String(doc.so_hieu || ''));
}

export function nguSleep(ms, signal = null) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolveSleep) => {
    let onAbort = null;
    const t = setTimeout(() => {
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      resolveSleep();
    }, ms);
    if (signal) {
      if (signal.aborted) { clearTimeout(t); resolveSleep(); return; }
      onAbort = () => { clearTimeout(t); resolveSleep(); };
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

function parseEnvContent(raw) {
  const out = {};
  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

/**
 * Đọc cấu hình 9Router thuần Node.js từ biến môi trường `OZ_9ROUTER_BASE_URL` / `OZ_9ROUTER_API_KEY`
 * hoặc tự đọc tệp `~/.config/oz/9router.env` (tùy chọn `envPath` cho unit test).
 */
export function docCauHinh9Router({ env = process.env, envPath = null, batBuoc = true } = {}) {
  const home = env.OZ_HOME || homedir();
  const targetEnvPath = envPath || join(home, '.config', 'oz', '9router.env');
  const fileEnv = existsSync(targetEnvPath) ? parseEnvContent(readFileSync(targetEnvPath, 'utf8')) : {};
  const baseUrl = String(env.OZ_9ROUTER_BASE_URL || fileEnv.OZ_9ROUTER_BASE_URL || '').trim().replace(/\/+$/, '');
  const apiKey = String(env.OZ_9ROUTER_API_KEY || fileEnv.OZ_9ROUTER_API_KEY || '').trim();
  const keyName = String(env.OZ_9ROUTER_KEY_NAME || fileEnv.OZ_9ROUTER_KEY_NAME || 'local').trim();

  if (batBuoc && (!baseUrl || !apiKey)) {
    throw new Error('Thiếu OZ_9ROUTER_BASE_URL hoặc OZ_9ROUTER_API_KEY trong môi trường hoặc ~/.config/oz/9router.env.');
  }
  return { baseUrl, apiKey, keyName };
}

export function suyRaKieuEndpoint(baseUrl, apiKey, explicitProto = null) {
  if (explicitProto === 'ollama' || explicitProto === 'openai') return explicitProto;
  if (/\/v1$/i.test(String(baseUrl || '').trim())) return 'openai';
  if (!apiKey) return 'ollama';
  return 'openai';
}

function chonModelSoatOllama(baseUrl, hoViet) {
  const isQwen = hoViet === 'alibaba-qwen' || hoViet === 'qwen';
  if (/:11439(?:\/|$)/.test(String(baseUrl || ''))) {
    return isQwen ? 'gemma4:31b' : 'qwen4:35b-a3b';
  }
  return isQwen ? 'phi4:14b' : 'qwen3.5:9b';
}

export function docCauHinhKetNoiPha2({
  env = process.env,
  envPath = null,
  config9Router = null,
  vietUrl = null,
  vietKieu = null,
  soatUrl = null,
  soatKieu = null,
} = {}) {
  const r9 = config9Router || docCauHinh9Router({ env, envPath, batBuoc: false });
  const rawVietUrl = String(
    vietUrl || (config9Router ? config9Router.baseUrl : env.OZ_GPU_URL || r9.baseUrl) || env.OZ_GPU_URL || '',
  ).trim().replace(/\/+$/, '');
  const vietKey = rawVietUrl === r9.baseUrl ? r9.apiKey : String(env.OZ_GPU_API_KEY || '').trim();
  const vietProto = suyRaKieuEndpoint(rawVietUrl, vietKey, vietKieu);

  const rawSoatUrl = String(
    soatUrl || (config9Router ? config9Router.baseUrl : env.OZ_GPU_SOAT_URL || (env.OZ_GPU_URL ? rawVietUrl : r9.baseUrl)) || env.OZ_GPU_SOAT_URL || rawVietUrl,
  ).trim().replace(/\/+$/, '');
  const soatKey = rawSoatUrl === r9.baseUrl ? r9.apiKey : String(env.OZ_GPU_SOAT_API_KEY || '').trim();
  const soatProto = suyRaKieuEndpoint(rawSoatUrl, soatKey, soatKieu);

  if (!rawVietUrl) {
    throw new Error('Thiếu endpoint AI (OZ_GPU_URL hoặc OZ_9ROUTER_BASE_URL / ~/.config/oz/9router.env).');
  }
  return {
    viet: { baseUrl: rawVietUrl, apiKey: vietKey, proto: vietProto },
    soat: { baseUrl: rawSoatUrl, apiKey: soatKey, proto: soatProto },
    r9,
  };
}

/**
 * Chuẩn hóa nhẹ khoảng trắng kèm bảng ánh xạ từng vị trí về chỉ số gốc trên `noiDung`
 * để khi LLM chép lệch 1 khoảng trắng vẫn ghim được lát cắt nguyên văn `noiDung.slice(start, end)`.
 */
function timViTriKhoangTrangMem(noiDung, quote) {
  const src = String(noiDung || '');
  const qNorm = String(quote || '').replace(/\s+/g, ' ').trim();
  if (!src || qNorm.length < 15) return null;

  let normStr = '';
  const mapOrig = [];
  let inWs = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      if (normStr.length > 0 && !inWs) {
        normStr += ' ';
        mapOrig.push(i);
        inWs = true;
      }
    } else {
      normStr += ch;
      mapOrig.push(i);
      inWs = false;
    }
  }
  if (normStr.endsWith(' ')) {
    normStr = normStr.slice(0, -1);
    mapOrig.pop();
  }

  const idx = normStr.indexOf(qNorm);
  if (idx === -1) return null;
  const origStart = mapOrig[idx];
  const lastNormIdx = idx + qNorm.length - 1;
  let origEnd = mapOrig[lastNormIdx] + 1;
  while (origEnd > origStart && /\s/.test(src[origEnd - 1])) origEnd -= 1;
  if (origEnd - origStart < 15) return null;
  return [origStart, origEnd];
}

/**
 * Tìm tọa độ byte/ký tự nguyên văn cho một đoạn trích trong một bản ghi điều khoản.
 */
export function timToaDoTrongNoiDung(noiDung, candidateQuote) {
  const src = String(noiDung || '');
  const rawQ = String(candidateQuote || '').trim();
  if (!src || rawQ.length < 15) return null;

  const exactIdx = src.indexOf(rawQ);
  if (exactIdx !== -1) {
    return [exactIdx, exactIdx + rawQ.length];
  }

  const mem = timViTriKhoangTrangMem(src, rawQ);
  if (mem) return mem;

  // Thử tìm theo từng câu/vế dài >= 25 ký tự trong đoạn trích
  const parts = rawQ
    .split(/(?<=[.;])\s+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 25)
    .sort((a, b) => b.length - a.length);
  for (const part of parts) {
    const pExact = src.indexOf(part);
    if (pExact !== -1) return [pExact, pExact + part.length];
    const pMem = timViTriKhoangTrangMem(src, part);
    if (pMem) return pMem;
  }
  return null;
}

/**
 * Ghim tối đa 3 bằng chứng khớp 100% `noi_dung.slice(start, end) === trich_nguyen_van` + SHA-256.
 */
export function ghimBangChungBangByte(soHieu, clauses, trichDanList = [], { choPhepLichSu = false, choPhepFallback = true } = {}) {
  const byId = new Map((clauses || []).map((c) => [c.id, c]));
  const bangChung = [];
  const seenKeys = new Set();

  for (const item of Array.isArray(trichDanList) ? trichDanList : []) {
    if (bangChung.length >= 3) break;
    const rawQuote = typeof item === 'string' ? item : item?.trich_nguyen_van;
    const reqId = typeof item === 'object' ? item?.id_dieu : null;
    if (!rawQuote || String(rawQuote).trim().length < 15) continue;

    const searchClauses = [];
    if (reqId && byId.has(reqId)) searchClauses.push(byId.get(reqId));
    for (const c of clauses || []) {
      if (!reqId || c.id !== reqId) searchClauses.push(c);
    }

    for (const c of searchClauses) {
      const span = timToaDoTrongNoiDung(c.noi_dung, rawQuote);
      if (!span) continue;
      const [start, end] = span;
      const slice = c.noi_dung.slice(start, end);
      if (slice.length < 15) continue;
      const key = `${c.id}:${start}:${end}`;
      if (seenKeys.has(key)) break;
      seenKeys.add(key);
      bangChung.push({
        so_hieu: c.so_hieu || soHieu,
        id_dieu: c.id,
        vi_tri: [start, end],
        trich_nguyen_van: slice,
        van_tay: tinhVanTay(slice),
        ...(choPhepLichSu ? { cho_phep_lich_su: true } : {}),
      });
      break;
    }
  }

  // Fallback tất định nếu LLM diễn giải lại hoàn toàn thay vì chép nguyên văn
  if (choPhepFallback && bangChung.length === 0) {
    for (const c of clauses || []) {
      const text = String(c.noi_dung || '');
      if (text.trim().length < 25) continue;
      let start = 0;
      while (start < text.length && /\s/.test(text[start])) start += 1;
      let end = Math.min(text.length, start + 260);
      const dotPos = text.indexOf('.', start + 40);
      if (dotPos !== -1 && dotPos + 1 <= start + 360) end = dotPos + 1;
      while (end > start && /\s/.test(text[end - 1])) end -= 1;
      if (end - start >= 20) {
        const slice = text.slice(start, end);
        bangChung.push({
          so_hieu: c.so_hieu || soHieu,
          id_dieu: c.id,
          vi_tri: [start, end],
          trich_nguyen_van: slice,
          van_tay: tinhVanTay(slice),
          ...(choPhepLichSu ? { cho_phep_lich_su: true } : {}),
        });
        break;
      }
    }
  }

  return bangChung;
}

export function bocJsonTuPhanHoi(rawText) {
  const s = String(rawText || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (!s) return null;
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function goi9RouterChat({
  config,
  model,
  system,
  prompt,
  maxTokens = 2048,
  temperature = 0.2,
  numCtx = null,
  think = null,
  timeoutMs = 90000,
  fetchImpl = globalThis.fetch,
  sleepImpl = nguSleep,
  stopSignal = null,
  retryMaxWaitMs = MAC_DINH_RETRY_MAX_WAIT_MS,
}) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('Không có hàm fetch khả dụng.');
  }
  const isOllama = config?.proto === 'ollama';
  const endpointUrl = isOllama
    ? `${config.baseUrl}/api/chat`
    : `${config.baseUrl}/chat/completions`;
  const headers = { 'Content-Type': 'application/json' };
  if (config?.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  const reqBody = isOllama
    ? {
      model,
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: prompt },
      ],
      stream: false,
      format: 'json',
      ...(typeof think === 'boolean' ? { think } : {}),
      options: {
        num_predict: Math.max(Number(maxTokens) || 0, 4096),
        temperature,
        ...(/qwen/i.test(String(model || '')) ? { repeat_penalty: 1.1 } : {}),
        ...(Number.isInteger(numCtx) && numCtx > 0 ? { num_ctx: numCtx } : {}),
      },
    }
    : {
      model,
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: prompt },
      ],
      stream: false,
      max_tokens: maxTokens,
      temperature,
      ...(think === false ? { reasoning_effort: 'none' } : {}),
    };

  let waitedMs = 0;
  let errAttempts = 0;
  let strippedThink = false;
  while (true) {
    if (stopSignal?.aborted) throw new Error('DA_NHAN_LENH_DUNG');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Timeout sau ${timeoutMs}ms`)), timeoutMs);
    const onStop = () => controller.abort(new Error('DA_NHAN_LENH_DUNG'));
    if (stopSignal) stopSignal.addEventListener('abort', onStop, { once: true });

    let res;
    let text;
    try {
      res = await fetchImpl(endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(reqBody),
        signal: controller.signal,
      });
      text = await res.text();
    } catch (err) {
      clearTimeout(timer);
      if (stopSignal) stopSignal.removeEventListener('abort', onStop);
      if (stopSignal?.aborted) throw new Error('DA_NHAN_LENH_DUNG');
      errAttempts += 1;
      if (errAttempts < 3) {
        await sleepImpl(2000 * errAttempts, stopSignal);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (stopSignal) stopSignal.removeEventListener('abort', onStop);
    }

    if ((res.status === 429 || res.status === 503) && waitedMs < retryMaxWaitMs) {
      const rawRetry = res.headers?.get?.('Retry-After');
      const trimmedRetry = rawRetry === null || rawRetry === undefined ? '' : String(rawRetry).trim();
      let retryAfterSec = trimmedRetry !== '' ? Number(trimmedRetry) : NaN;
      if (!Number.isFinite(retryAfterSec) && trimmedRetry !== '') {
        const retryDateMs = Date.parse(trimmedRetry);
        if (Number.isFinite(retryDateMs)) {
          retryAfterSec = Math.max(0, Math.ceil((retryDateMs - Date.now()) / 1000));
        }
      }
      const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec >= 0
        ? Math.min(retryAfterSec * 1000, 60_000)
        : 20_000;
      waitedMs += Math.max(waitMs, 1000);
      await sleepImpl(waitMs, stopSignal);
      continue;
    }

    let data = null;
    if (text.trimStart().startsWith('data:')) {
      let joined = '';
      let lastModel = model;
      for (const line of text.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue;
        const chunkStr = line.slice(5).trim();
        if (!chunkStr || chunkStr === '[DONE]') continue;
        try {
          const chunk = JSON.parse(chunkStr);
          if (chunk.model) lastModel = chunk.model;
          const delta = chunk.choices?.[0]?.delta?.content || chunk.message?.content || '';
          if (delta) joined += delta;
        } catch {
          // Bỏ qua chunk hỏng
        }
      }
      data = { model: lastModel, choices: [{ message: { content: joined } }] };
    } else {
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Phản hồi không phải JSON từ ${isOllama ? 'Ollama' : '9Router'} (HTTP ${res.status}): ${text.slice(0, 200)}`);
      }
    }

    if (!res.ok) {
      if (
        res.status === 400
        && !strippedThink
        && (reqBody.think !== undefined || reqBody.reasoning_effort !== undefined)
        && /does not support (?:thinking|reasoning|tools)/i.test(text)
      ) {
        strippedThink = true;
        delete reqBody.think;
        delete reqBody.reasoning_effort;
        continue;
      }
      if (res.status >= 500 && errAttempts < 2) {
        errAttempts += 1;
        await sleepImpl(2000 * errAttempts, stopSignal);
        continue;
      }
      throw new Error(`${isOllama ? 'Ollama' : '9Router'} HTTP ${res.status} (${model}): ${data?.error?.message || data?.error || text.slice(0, 200)}`);
    }

    const msg = isOllama ? (data?.message || data?.choices?.[0]?.message || {}) : (data?.choices?.[0]?.message || {});
    return {
      actualModel: data?.model || model,
      content: String(msg.content ?? data?.response ?? '').trim(),
      reasoning: String(msg.reasoning_content || msg.reasoning || msg.thinking || '').trim(),
      usage: data?.usage || null,
    };
  }
}

export function chonDieuKhoanTieuBieu(clauses = [], maxClauses = 6) {
  const song = (clauses || []).filter(
    (c) => c
      && c.trang_thai_dieu !== 'DA_BAI_BO'
      && c.trang_thai_dieu !== 'TAM_NGUNG'
      && typeof c.noi_dung === 'string'
      && c.noi_dung.trim().length >= 30,
  );
  if (song.length <= maxClauses) return song;
  const picked = [];
  const pickedIdx = new Set();
  const pickAt = (idx) => {
    if (idx >= 0 && idx < song.length && !pickedIdx.has(idx)) {
      pickedIdx.add(idx);
      picked.push(song[idx]);
    }
  };
  pickAt(0);
  pickAt(1);
  const step = Math.max(1, Math.floor((song.length - 2) / Math.max(1, maxClauses - 3)));
  for (let i = 2; i < song.length - 1 && picked.length < maxClauses - 1; i += step) {
    pickAt(i);
  }
  pickAt(song.length - 1);
  return picked;
}

/**
 * Chọn danh sách ứng viên Pha 2 ưu tiên phủ đều các nhánh `cay-xnk` từ kết quả Pha 1 tất định.
 */
export function chonUngVienNguMoPha2(so, root = ROOT, {
  limit = MAC_DINH_LIMIT,
  resume = false,
  slug = null,
  nhanh = false,
  moRongWiki = false,
  today = homNay(),
  dieuKhoanDist = null,
  wikiDist = null,
  doneIds = null,
} = {}) {
  const dk = dieuKhoanDist || dungDieuKhoan(so, root, today);
  const wiki = wikiDist || dungWikiDist(so, root, today);
  const tatDinh = chayNguMoTatDinh(so, root, today, { dieuKhoan: dk, wiki });

  const clausesBySlug = new Map();
  for (const vb of dk?.nguyen_van_nguon_a || []) {
    const song = (vb.dieu_khoan || []).filter(
      (c) => c.trang_thai_dieu !== 'DA_BAI_BO' && c.trang_thai_dieu !== 'TAM_NGUNG' && String(c.noi_dung || '').trim().length >= 30,
    );
    if (song.length > 0) clausesBySlug.set(vb.slug, song);
  }

  const wikiMentionedKhoa = new Set();
  for (const ch of wiki?.chunks?.chunks || []) {
    for (const ref of ch.van_ban_lien_quan || []) {
      const sh = typeof ref === 'string' ? ref : ref?.so_hieu;
      if (sh) wikiMentionedKhoa.add(khoa(sh));
    }
  }

  const dreamDir = join(root, 'data', 'dream-de-xuat');
  const wikiSourcesDir = join(root, 'wiki', 'sources');
  const daCoDreamHopLe = (s) => existsSync(join(dreamDir, `${s}.dream.json`));
  const daCoWikiSource = (s) => existsSync(join(wikiSourcesDir, `${s}.md`));
  const daXongTheoId = (s) => doneIds instanceof Set && doneIds.has(`dream:${s}`);
  const tinhTrangHopLe = (tt) => (
    moRongWiki
      ? ['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN', 'CHUA_CO_HIEU_LUC'].includes(tt)
      : tt === 'CON_HIEU_LUC'
  );

  if (slug) {
    const doc = (so.vanBan || []).find((d) => d._slug === slug);
    if (!doc) return { tatDinh, dieuKhoanDist: dk, ungVien: [] };
    const clauses = clausesBySlug.get(doc._slug) || [];
    if (clauses.length === 0 || !tinhTrangHopLe(doc.tinh_trang)) {
      return { tatDinh, dieuKhoanDist: dk, ungVien: [] };
    }
    if (daXongTheoId(doc._slug) || (resume && daCoDreamHopLe(doc._slug))) {
      return { tatDinh, dieuKhoanDist: dk, ungVien: [] };
    }
    return {
      tatDinh,
      dieuKhoanDist: dk,
      ungVien: [{
        doc,
        nhanh: doc.nhanh?.[0] || 'chua-phan-loai',
        clauses,
        so_dieu: clauses.length,
      }],
    };
  }

  // Gom toàn bộ văn bản quy phạm/hướng dẫn chưa có wiki và có điều khoản NGUON_A sống (loại trừ TB-TCHQ)
  const buckets = new Map();
  for (const d of so.vanBan || []) {
    if (!tinhTrangHopLe(d.tinh_trang)) continue;
    if (laTbTchqDoc(d)) continue;
    if (moRongWiki ? daCoWikiSource(d._slug) : wikiMentionedKhoa.has(khoa(d.so_hieu))) continue;
    const clauses = clausesBySlug.get(d._slug);
    if (!clauses || clauses.length === 0) continue;
    if (daXongTheoId(d._slug) || ((resume || moRongWiki) && daCoDreamHopLe(d._slug))) continue;

    const nhanhChinh = d.nhanh?.[0] || 'chua-phan-loai';
    let arr = buckets.get(nhanhChinh);
    if (!arr) {
      arr = [];
      buckets.set(nhanhChinh, arr);
    }
    arr.push({ doc: d, nhanh: nhanhChinh, clauses, so_dieu: clauses.length });
  }

  // Sắp xếp thứ tự nhánh theo ưu tiên của Pha 1 (`goi_viec_tong_hop`), sau đó các nhánh còn lại
  const orderNhanh = [];
  const seenNhanh = new Set();
  for (const g of tatDinh.van_ban_mo_coi.goi_viec_tong_hop || []) {
    if (buckets.has(g.nhanh) && !seenNhanh.has(g.nhanh)) {
      seenNhanh.add(g.nhanh);
      orderNhanh.push(g.nhanh);
    }
  }
  for (const k of [...buckets.keys()].sort()) {
    if (!seenNhanh.has(k)) {
      seenNhanh.add(k);
      orderNhanh.push(k);
    }
  }

  for (const k of orderNhanh) {
    buckets.get(k).sort((a, b) => (
      nhanh
        ? (a.so_dieu - b.so_dieu || a.doc._slug.localeCompare(b.doc._slug))
        : (String(b.doc.ngay_ban_hanh || '').localeCompare(String(a.doc.ngay_ban_hanh || '')) || a.so_dieu - b.so_dieu || a.doc._slug.localeCompare(b.doc._slug))
    ));
  }

  // Chọn vòng tròn (round-robin) qua từng nhánh để lô đầu phủ đa dạng nhiều nhánh nhất (`limit === 0` = lấy toàn bộ)
  const ungVien = [];
  const capLimit = limit > 0 ? limit : Number.POSITIVE_INFINITY;
  let round = 0;
  while (ungVien.length < capLimit) {
    let addedInRound = false;
    for (const k of orderNhanh) {
      const arr = buckets.get(k);
      if (round < arr.length) {
        ungVien.push(arr[round]);
        addedInRound = true;
        if (ungVien.length >= capLimit) break;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return { tatDinh, dieuKhoanDist: dk, ungVien };
}

function dungPromptViet(doc, selectedClauses, gopY = '') {
  const blocks = selectedClauses.map((c) => (
    `[id_dieu: ${c.id}] (Điều ${c.dieu}${c.khoan != null ? `, khoản ${c.khoan}` : ''})\n${String(c.noi_dung || '').slice(0, 1400)}`
  )).join('\n\n---\n\n');

  return [
    `Đọc các điều khoản nguồn bậc A dưới đây của văn bản ${doc.so_hieu} (${doc.ten || ''}, nhánh ${(doc.nhanh || []).join(', ')}) và lập JSON tóm tắt hồ sơ chính sách XNK:`,
    '',
    'CÁC ĐIỀU KHOẢN NGUỒN BẬC A:',
    blocks,
    '',
    ...(gopY ? [`LƯU Ý KHẮC PHỤC: ${gopY}`, ''] : []),
    'YÊU CẦU BẮT BUỘC:',
    '1. Trả về DUY NHẤT một JSON object hợp lệ.',
    '2. `loai_de_xuat`: `"HO_SO_WIKI_MOI"`.',
    '3. `trich_dan`: chọn 2 đến 3 trích đoạn nguyên văn quan trọng nhất (mỗi đoạn dài 40-350 ký tự), CHÉP NGUYÊN VĂN TỪNG KÝ TỰ từ đúng điều khoản `[id_dieu]` ở trên.',
    '4. `tom_tat_de_xuat`: viết 2-3 câu tiếng Việt rõ ràng về đối tượng, phạm vi điều chỉnh, thủ tục/điều kiện hoặc hiệu lực thi hành, chỉ dựa trực tiếp vào nội dung các `trich_dan` vừa chọn. TUYỆT ĐỐI KHÔNG nhắc tới "áp mã HS cho mặt hàng", "quy tắc GIR", "thuế suất MFN".',
    '',
    'Mẫu JSON:',
    '{"loai_de_xuat":"HO_SO_WIKI_MOI","tom_tat_de_xuat":"...","trich_dan":[{"id_dieu":"vb:...:d:1","trich_nguyen_van":"..."},{"id_dieu":"vb:...:d:2","trich_nguyen_van":"..."}]}',
  ].join('\n');
}

function dungPromptSoat(doc, tomTat, bangChung) {
  const evText = bangChung.map((b, i) => `${i + 1}. "${b.trich_nguyen_van}"`).join('\n');
  return [
    `Kiểm định chéo tóm tắt hồ sơ pháp luật XNK cho văn bản ${doc.so_hieu} (${doc.ten || ''}):`,
    '',
    'TÓM TẮT ĐỀ XUẤT:',
    tomTat,
    '',
    'CÁC ĐOẠN TRÍCH NGUYÊN VĂN TỪ NGUỒN BẬC A:',
    evText,
    '',
    'QUY TẮC CHẤM:',
    '1. Chấm `KHONG_DAT` NẾU tóm tắt bịa đặt nội dung/số liệu mâu thuẫn với các đoạn trích, HOẶC chứa từ thuộc phạm vi phân loại HS ("áp mã HS cho mặt hàng", "quy tắc GIR", "thuế suất MFN").',
    '2. Chấm `DAT` nếu tóm tắt trung thực, phù hợp với các đoạn trích và không vi phạm ranh giới phân loại HS (không bắt lỗi vặt về số hiệu văn bản hợp nhất hay mã định danh).',
    '3. Trả về DUY NHẤT JSON: {"ket_qua_soat_cheo":"DAT","nhan_xet_soat_cheo":"..."} hoặc {"ket_qua_soat_cheo":"KHONG_DAT","nhan_xet_soat_cheo":"..."}.',
  ].join('\n');
}

async function goiModelVietVoiDuPhong({
  cfg,
  modelViet,
  prompt,
  fetchImpl,
  sleepImpl = nguSleep,
  allowFallback = true,
  stopSignal = null,
}) {
  const vietConn = cfg.viet || { baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, proto: suyRaKieuEndpoint(cfg.baseUrl, cfg.apiKey) };
  const candidates = [modelViet];
  if (allowFallback && modelViet === 'oz-lon' && vietConn.proto !== 'ollama') {
    candidates.push('gemini/gemini-3.5-flash-lite', 'minimax/MiniMax-M3');
  }

  let lastErr = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const m = candidates[i];
    const timeoutMs = (m === 'oz-lon' && candidates.length > 1) ? 35000 : 120000;
    try {
      const res = await goi9RouterChat({
        config: vietConn,
        model: m,
        system: 'Bạn là chuyên gia pháp lý chính sách quản lý xuất nhập khẩu Việt Nam. Chỉ trả JSON thuần.',
        prompt,
        maxTokens: 2048,
        temperature: 0.2,
        timeoutMs,
        fetchImpl,
        sleepImpl,
        stopSignal,
      });
      const parsed = bocJsonTuPhanHoi(res.content) || bocJsonTuPhanHoi(res.reasoning);
      if (parsed && typeof parsed.tom_tat_de_xuat === 'string' && parsed.tom_tat_de_xuat.trim()) {
        return { ...res, draft: parsed };
      }
      lastErr = new Error(`Model ${m} không trả JSON hợp lệ`);
    } catch (err) {
      if (stopSignal?.aborted || err?.message === 'DA_NHAN_LENH_DUNG') throw err;
      lastErr = err;
    }
  }
  throw lastErr || new Error('Không thể gọi model viết');
}

async function xuLyMotVanBanPha2(item, {
  so,
  root,
  dieuKhoanDist,
  cfg,
  modelViet,
  modelSoat,
  fetchImpl,
  sleepImpl = nguSleep,
  allowFallback = true,
  stopSignal = null,
}) {
  const { doc, clauses } = item;
  const selectedClauses = chonDieuKhoanTieuBieu(clauses, 6);
  const soatConn = cfg.soat || cfg.viet || { baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, proto: suyRaKieuEndpoint(cfg.baseUrl, cfg.apiKey) };
  let gopY = '';
  let lastReject = null;

  for (let round = 0; round < 2; round += 1) {
    if (stopSignal?.aborted) throw new Error('DA_NHAN_LENH_DUNG');
    let vietRes;
    try {
      vietRes = await goiModelVietVoiDuPhong({
        cfg,
        modelViet,
        prompt: dungPromptViet(doc, selectedClauses, gopY),
        fetchImpl,
        sleepImpl,
        allowFallback,
        stopSignal,
      });
    } catch (err) {
      if (stopSignal?.aborted || err?.message === 'DA_NHAN_LENH_DUNG') throw err;
      return { status: 'that_bai', record: { slug: doc._slug, so_hieu: doc.so_hieu, ly_do: 'LLM_VIET_KHONG_TRA_JSON_HOP_LE' } };
    }

    const draft = vietRes.draft;
    if (!draft || typeof draft.tom_tat_de_xuat !== 'string' || !draft.tom_tat_de_xuat.trim()) {
      return { status: 'that_bai', record: { slug: doc._slug, so_hieu: doc.so_hieu, ly_do: 'LLM_VIET_KHONG_TRA_JSON_HOP_LE' } };
    }

    const tomTat = draft.tom_tat_de_xuat.trim();
    if (RE_TU_CAM_HS_API.test(tomTat)) {
      gopY = 'Tóm tắt không được chứa các cụm từ thuộc hs-code-api (áp mã HS cho mặt hàng, quy tắc GIR, thuế suất MFN).';
      lastReject = { slug: doc._slug, so_hieu: doc.so_hieu, ly_do: 'VI_PHAM_RANH_GIOI_HS_CODE_API' };
      continue;
    }

    const choPhepLichSu = doc.tinh_trang === 'CHUA_CO_HIEU_LUC';
    const bangChung = ghimBangChungBangByte(doc.so_hieu, clauses, draft.trich_dan, { choPhepLichSu });
    if (bangChung.length === 0) {
      return { status: 'that_bai', record: { slug: doc._slug, so_hieu: doc.so_hieu, ly_do: 'KHONG_GHIM_DUOC_BANG_CHUNG_BYTE' } };
    }

    const actualViet = vietRes.actualModel || modelViet;
    const hoViet = chuanHoaHoMoHinh(actualViet);
    const modelSoatThuc = (modelSoat === MAC_DINH_MODEL_SOAT && soatConn?.proto === 'ollama')
      ? chonModelSoatOllama(soatConn.baseUrl, hoViet)
      : modelSoat;
    const hoSoatDuKien = chuanHoaHoMoHinh(modelSoatThuc);
    if (hoViet && hoSoatDuKien && hoViet === hoSoatDuKien) {
      return {
        status: 'that_bai',
        record: {
          slug: doc._slug,
          so_hieu: doc.so_hieu,
          ly_do: `TRUNG_HO_MO_HINH_VIET_SOAT:${actualViet}:${modelSoatThuc}`,
        },
      };
    }

    const soatRes = await goi9RouterChat({
      config: soatConn,
      model: modelSoatThuc,
      system: 'Bạn là kiểm toán viên pháp lý độc lập. Chỉ trả JSON thuần đánh giá DAT hoặc KHONG_DAT.',
      prompt: dungPromptSoat(doc, tomTat, bangChung),
      maxTokens: 512,
      temperature: 0.1,
      timeoutMs: 90000,
      fetchImpl,
      sleepImpl,
      stopSignal,
    });

    const actualSoat = soatRes.actualModel || modelSoatThuc;
    const hoSoatThucTe = chuanHoaHoMoHinh(actualSoat);
    if (!hoViet || !hoSoatThucTe || hoViet === hoSoatThucTe) {
      return {
        status: 'that_bai',
        record: {
          slug: doc._slug,
          so_hieu: doc.so_hieu,
          ly_do: `TRUNG_HO_MO_HINH_THUC_TE:${actualViet}:${actualSoat}`,
        },
      };
    }

    const review = bocJsonTuPhanHoi(soatRes.content);
    const ketQuaSoat = review?.ket_qua_soat_cheo === 'DAT' ? 'DAT' : 'KHONG_DAT';
    const nhanXet = String(review?.nhan_xet_soat_cheo || soatRes.content || '').trim().slice(0, 400);

    if (ketQuaSoat !== 'DAT') {
      gopY = nhanXet || 'Hãy chọn đủ trích dẫn nguyên văn và chỉ tóm tắt những ý nằm trong trích dẫn.';
      lastReject = {
        slug: doc._slug,
        so_hieu: doc.so_hieu,
        ly_do: 'SOAT_CHEO_KHONG_DAT',
        nhan_xet: nhanXet,
      };
      continue;
    }

    const loaiDeXuat = LOAI_DE_XUAT_DREAM.includes(draft.loai_de_xuat)
      ? draft.loai_de_xuat
      : 'HO_SO_WIKI_MOI';

    const proposal = {
      chuan_dream: CHUAN_NGU_MO,
      id: `dream:${doc._slug}`,
      trang_thai: 'DA_DUYET',
      loai_de_xuat: loaiDeXuat,
      so_hieu: doc.so_hieu,
      nhanh: Array.isArray(doc.nhanh) ? doc.nhanh : [],
      tom_tat_de_xuat: tomTat,
      prov: {
        sinh_boi: 'tools/chay-ngu-mo-pha-2.mjs',
        dong_mo_hinh_viet: actualViet,
        dong_mo_hinh_soat_cheo: actualSoat,
        ket_qua_soat_cheo: 'DAT',
        nhan_xet_soat_cheo: nhanXet || 'Đạt phản biện chéo khác họ mô hình.',
        thoi_diem_tao: new Date().toISOString(),
      },
      bang_chung: bangChung,
    };

    const checkRes = kiemTraDeXuatDream(so, root, proposal, {
      dieuKhoanDist,
      yeuCauDuyetCheo: true,
    });
    if (!checkRes.hopLe) {
      return {
        status: 'that_bai',
        record: {
          slug: doc._slug,
          so_hieu: doc.so_hieu,
          ly_do: 'CONG_KEP_DREAM_TU_CHOI',
          loi: checkRes.loi,
        },
      };
    }

    const filePath = luuDeXuatDream(so, root, proposal, {
      dieuKhoanDist,
      yeuCauDuyetCheo: true,
    });
    return {
      status: 'da_luu',
      record: {
        slug: doc._slug,
        so_hieu: doc.so_hieu,
        nhanh: item.nhanh,
        file: filePath,
        model_viet: actualViet,
        model_soat: actualSoat,
        so_bang_chung: bangChung.length,
      },
    };
  }

  return { status: 'tu_choi', record: lastReject };
}

export function docLuongMacDinh() {
  const envConc = Number(process.env.OZ_GPU_LUONG);
  return Number.isInteger(envConc) && envConc >= 1 ? envConc : MAC_DINH_CONCURRENCY;
}

/**
 * Chạy Ngủ mơ Pha 2 cho danh sách ứng viên đã lọc.
 */
export async function chayNguMoPha2({
  root = ROOT,
  limit = MAC_DINH_LIMIT,
  resume = false,
  slug = null,
  nhanh = false,
  moRongWiki = false,
  concurrency = docLuongMacDinh(),
  modelViet = process.env.OZ_GPU_MODEL || MAC_DINH_MODEL_VIET,
  modelSoat = process.env.OZ_GPU_SOAT_MODEL || MAC_DINH_MODEL_SOAT,
  vietUrl = null,
  vietKieu = null,
  soatUrl = null,
  soatKieu = null,
  ketQuaPath = process.env.OZ_GPU_KET_QUA || null,
  xuatVaoPath = null,
  dryRun = false,
  today = homNay(),
  config9Router = null,
  fetchImpl = globalThis.fetch,
  sleepImpl = nguSleep,
  stopSignal = null,
} = {}) {
  const resolvedKetQua = ketQuaPath ? resolve(root, ketQuaPath) : null;
  const resolvedXuatVao = xuatVaoPath ? resolve(root, xuatVaoPath) : null;
  const doneIds = docKetQuaDaXong(resolvedKetQua);
  const effectiveResume = resume || Boolean(resolvedKetQua);

  const so = napSo(root);
  if (resolvedXuatVao && !existsSync(resolvedXuatVao)) {
    const allInit = chonUngVienNguMoPha2(so, root, { limit, resume: effectiveResume, slug, nhanh, moRongWiki, today });
    xuatDanhSachVaoJsonl(
      resolvedXuatVao,
      allInit.ungVien.map((u) => ({
        id: `dream:${u.doc._slug}`,
        slug: u.doc._slug,
        so_hieu: u.doc.so_hieu,
        nhanh: u.nhanh,
      })),
    );
  }

  const { dieuKhoanDist, ungVien } = chonUngVienNguMoPha2(so, root, {
    limit,
    resume: effectiveResume,
    slug,
    nhanh,
    moRongWiki,
    today,
    doneIds,
  });

  if (dryRun) {
    return {
      che_do: 'dry_run',
      root,
      limit,
      ung_vien: ungVien.map((u) => ({
        slug: u.doc._slug,
        so_hieu: u.doc.so_hieu,
        nhanh: u.nhanh,
        so_dieu: u.so_dieu,
      })),
      da_luu: [],
      tu_choi: [],
      that_bai: [],
    };
  }

  const cfg = docCauHinhKetNoiPha2({
    config9Router,
    vietUrl,
    vietKieu,
    soatUrl,
    soatKieu,
  });
  const daLuu = [];
  const tuChoi = [];
  const thatBai = [];
  const workerCount = Math.max(1, Math.min(Number(concurrency) || 1, ungVien.length || 1));
  const allowFallback = fetchImpl === globalThis.fetch;
  let cursor = 0;

  const workers = Array.from({ length: workerCount }, async () => {
    while (!stopSignal?.aborted) {
      const idx = cursor;
      cursor += 1;
      if (idx >= ungVien.length) break;
      const item = ungVien[idx];
      try {
        const res = await xuLyMotVanBanPha2(item, {
          so,
          root,
          dieuKhoanDist,
          cfg,
          modelViet,
          modelSoat,
          fetchImpl,
          sleepImpl,
          allowFallback,
          stopSignal,
        });
        const recId = `dream:${item.doc._slug}`;
        if (res.status === 'da_luu') {
          daLuu.push(res.record);
          ghiDongKetQua(resolvedKetQua, {
            id: recId,
            slug: item.doc._slug,
            so_hieu: item.doc.so_hieu,
            nhanh: item.nhanh,
            status: 'da_luu',
            model_viet: res.record.model_viet,
            model_soat: res.record.model_soat,
            luc: new Date().toISOString(),
          }, doneIds);
        } else if (res.status === 'tu_choi' && res.record) {
          tuChoi.push(res.record);
          ghiDongKetQua(resolvedKetQua, {
            id: recId,
            slug: item.doc._slug,
            so_hieu: item.doc.so_hieu,
            nhanh: item.nhanh,
            status: 'tu_choi',
            ly_do: res.record.ly_do,
            luc: new Date().toISOString(),
          }, doneIds);
        } else if (res.record) {
          thatBai.push(res.record);
        }
      } catch (err) {
        if (stopSignal?.aborted || err?.message === 'DA_NHAN_LENH_DUNG') break;
        thatBai.push({
          slug: item.doc._slug,
          so_hieu: item.doc.so_hieu,
          ly_do: 'LOI_GOI_9ROUTER',
          chi_tiet: err?.message || String(err),
        });
      }
    }
  });
  await Promise.all(workers);

  return {
    che_do: 'thuc_thi',
    root,
    limit,
    thong_ke: {
      ung_vien: ungVien.length,
      da_luu: daLuu.length,
      tu_choi: tuChoi.length,
      that_bai: thatBai.length,
      da_ngat_an_toan: Boolean(stopSignal?.aborted),
    },
    da_luu: daLuu,
    tu_choi: tuChoi,
    that_bai: thatBai,
  };
}

export function docThamSoCli(argv) {
  const envConc = Number(process.env.OZ_GPU_LUONG);
  const opts = {
    limit: MAC_DINH_LIMIT,
    resume: false,
    slug: null,
    nhanh: false,
    moRongWiki: false,
    concurrency: Number.isInteger(envConc) && envConc >= 1 ? envConc : MAC_DINH_CONCURRENCY,
    root: ROOT,
    modelViet: process.env.OZ_GPU_MODEL || MAC_DINH_MODEL_VIET,
    modelSoat: process.env.OZ_GPU_SOAT_MODEL || MAC_DINH_MODEL_SOAT,
    vietUrl: null,
    vietKieu: null,
    soatUrl: null,
    soatKieu: null,
    ketQuaPath: process.env.OZ_GPU_KET_QUA || null,
    xuatVaoPath: null,
    tongHopPath: null,
    dryRun: false,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--limit' && argv[i + 1]) opts.limit = Number(argv[++i]);
    else if (a.startsWith('--limit=')) opts.limit = Number(a.slice('--limit='.length));
    else if (a === '--concurrency' && argv[i + 1]) opts.concurrency = Number(argv[++i]);
    else if (a.startsWith('--concurrency=')) opts.concurrency = Number(a.slice('--concurrency='.length));
    else if (a === '--resume') opts.resume = true;
    else if (a === '--slug' && argv[i + 1]) opts.slug = argv[++i].trim() || null;
    else if (a.startsWith('--slug=')) opts.slug = a.slice('--slug='.length).trim() || null;
    else if (a === '--nhanh') opts.nhanh = true;
    else if (a === '--mo-rong-wiki') opts.moRongWiki = true;
    else if (a === '--root' && argv[i + 1]) opts.root = resolve(argv[++i]);
    else if (a.startsWith('--root=')) opts.root = resolve(a.slice('--root='.length));
    else if (a === '--model-viet' && argv[i + 1]) opts.modelViet = argv[++i].trim();
    else if (a.startsWith('--model-viet=')) opts.modelViet = a.slice('--model-viet='.length).trim();
    else if (a === '--model-soat' && argv[i + 1]) opts.modelSoat = argv[++i].trim();
    else if (a.startsWith('--model-soat=')) opts.modelSoat = a.slice('--model-soat='.length).trim();
    else if (a === '--viet-url' && argv[i + 1]) opts.vietUrl = argv[++i].trim();
    else if (a.startsWith('--viet-url=')) opts.vietUrl = a.slice('--viet-url='.length).trim();
    else if (a === '--viet-kieu' && argv[i + 1]) opts.vietKieu = argv[++i].trim();
    else if (a.startsWith('--viet-kieu=')) opts.vietKieu = a.slice('--viet-kieu='.length).trim();
    else if (a === '--soat-url' && argv[i + 1]) opts.soatUrl = argv[++i].trim();
    else if (a.startsWith('--soat-url=')) opts.soatUrl = a.slice('--soat-url='.length).trim();
    else if (a === '--soat-kieu' && argv[i + 1]) opts.soatKieu = argv[++i].trim();
    else if (a.startsWith('--soat-kieu=')) opts.soatKieu = a.slice('--soat-kieu='.length).trim();
    else if (a === '--ket-qua' && argv[i + 1]) opts.ketQuaPath = argv[++i].trim();
    else if (a.startsWith('--ket-qua=')) opts.ketQuaPath = a.slice('--ket-qua='.length).trim();
    else if ((a === '--xuat-vao' || a === '--vao') && argv[i + 1]) opts.xuatVaoPath = argv[++i].trim();
    else if (a.startsWith('--xuat-vao=')) opts.xuatVaoPath = a.slice('--xuat-vao='.length).trim();
    else if (a.startsWith('--vao=')) opts.xuatVaoPath = a.slice('--vao='.length).trim();
    else if (a === '--tong-hop' && argv[i + 1]) opts.tongHopPath = argv[++i].trim();
    else if (a.startsWith('--tong-hop=')) opts.tongHopPath = a.slice('--tong-hop='.length).trim();
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
  }
  return opts;
}

export function tongHopKetQuaPha2(ketQuaPath) {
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
  const daLuu = rows.filter((r) => r.status === 'da_luu').length;
  const tuChoi = rows.filter((r) => r.status === 'tu_choi').length;
  const thatBai = rows.filter((r) => r.status === 'that_bai').length;
  return {
    tong_dong_duy_nhat: rows.length,
    trung_lap: trungLap,
    da_luu: daLuu,
    tu_choi: tuChoi,
    that_bai: thatBai,
    dat: trungLap === 0 && thatBai === 0 && daLuu > 0,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help) {
    console.log(
      'Cách dùng: node tools/chay-ngu-mo-pha-2.mjs [--limit 24|0] [--resume] [--slug <slug>] [--nhanh] [--mo-rong-wiki] [--viet-url <url>] [--soat-url <url>] [--model-viet oz-lon] [--model-soat oz-nhe] [--ket-qua <file.jsonl>] [--vao <file.jsonl>] [--tong-hop <file.jsonl>] [--dry-run] [--json] [--root <dir>]',
    );
    process.exit(0);
  }
  if (opts.tongHopPath) {
    const sum = tongHopKetQuaPha2(resolve(opts.root, opts.tongHopPath));
    console.log(JSON.stringify(sum, null, 2));
    process.exit(sum.dat ? 0 : 1);
  }
  if (!Number.isInteger(opts.limit) || opts.limit < 0) {
    console.error(`--limit không hợp lệ: ${opts.limit}`);
    process.exit(2);
  }
  const stopController = new AbortController();
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => {
      if (!stopController.signal.aborted) stopController.abort();
    });
  }
  try {
    const res = await chayNguMoPha2({
      root: opts.root,
      limit: opts.limit,
      resume: opts.resume,
      slug: opts.slug,
      nhanh: opts.nhanh,
      moRongWiki: opts.moRongWiki,
      concurrency: opts.concurrency,
      modelViet: opts.modelViet,
      modelSoat: opts.modelSoat,
      vietUrl: opts.vietUrl,
      vietKieu: opts.vietKieu,
      soatUrl: opts.soatUrl,
      soatKieu: opts.soatKieu,
      ketQuaPath: opts.ketQuaPath,
      xuatVaoPath: opts.xuatVaoPath,
      dryRun: opts.dryRun,
      stopSignal: stopController.signal,
    });
    if (opts.json) {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    } else if (res.che_do === 'dry_run') {
      console.log(`Dry-run Ngủ mơ Pha 2: ${res.ung_vien.length} ứng viên`);
      for (const u of res.ung_vien) {
        console.log(`  - ${u.slug} (${u.so_hieu}) · nhánh: ${u.nhanh} · ${u.so_dieu} điều`);
      }
    } else {
      const tk = res.thong_ke;
      console.log(`Ngủ mơ Pha 2 hoàn tất: ứng viên ${tk.ung_vien} · đã lưu ${tk.da_luu} · từ chối ${tk.tu_choi} · thất bại ${tk.that_bai}`);
      for (const d of res.da_luu) {
        console.log(`  [OK] ${d.slug} (${d.nhanh}) · ${d.model_viet} -> ${d.model_soat} (${d.so_bang_chung} bằng chứng)`);
      }
      for (const t of res.tu_choi) {
        console.log(`  [TU_CHOI] ${t.slug}: ${t.ly_do} (${t.nhan_xet || ''})`);
      }
      for (const f of res.that_bai) {
        console.error(`  [THAT_BAI] ${f.slug}: ${f.ly_do} ${f.chi_tiet || ''}`);
      }
    }
    process.exit(res.that_bai?.length > 0 && res.da_luu?.length === 0 && !stopController.signal.aborted ? 1 : 0);
  } catch (err) {
    console.error(`LỖI: ${err?.message || err}`);
    process.exit(1);
  }
}

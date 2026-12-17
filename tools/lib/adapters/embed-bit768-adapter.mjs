// Đầu nối Rút-Cắm Nhúng Nhị Phân `bit(768)` (`96 byte/đoạn`) & Quét Hamming `SWAR popcnt32` (< 0.5 ms)
// Thuần Node.js 22+ (0 thư viện C++ ngoài), chỉ đặt SAU 3 cổng chặn cứng (HS boundary, OOS, tai_ngay).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BIT768_SCHEMA_VERSION = 'bit768-plhq@1.0.0', SO_BIT = 768, SO_TU_U64 = 12, SO_TU_U32 = 24, SO_BYTE_MOI_DOAN = 96;

export function popcnt32(v) {
  let x = v >>> 0;
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24) >>> 0;
}

export function tinhTamTrungBinh768(vectorsFloat) {
  const n = vectorsFloat.length, mean = new Float64Array(SO_BIT);
  for (let i = 0; i < n; i += 1) {
    const v = vectorsFloat[i];
    if (!v || v.length < SO_BIT) throw new Error(`Vector thứ ${i} thiếu đủ ${SO_BIT} chiều`);
    for (let d = 0; d < SO_BIT; d += 1) mean[d] += v[d];
  }
  if (n > 0) for (let d = 0; d < SO_BIT; d += 1) mean[d] /= n;
  return mean;
}

export function dongGoiMotVectorBit768(vecFloat, meanVec = null, outU32 = new Uint32Array(SO_TU_U32), baseOffset = 0) {
  if (!vecFloat || vecFloat.length < SO_BIT) throw new Error(`Cần vector >= ${SO_BIT} chiều`);
  for (let w = 0; w < SO_TU_U32; w += 1) {
    let word = 0;
    const dimBase = w * 32;
    for (let b = 0; b < 32; b += 1) if ((vecFloat[dimBase + b] - (meanVec ? meanVec[dimBase + b] : 0)) > 0) word |= (1 << b);
    outU32[baseOffset + w] = word >>> 0;
  }
  return outU32;
}

export function luongTuHoaRaBitQ768(vectorsFloat, meanVec = null) {
  const center = meanVec || tinhTamTrungBinh768(vectorsFloat);
  const n = vectorsFloat.length, db64 = new BigUint64Array(n * SO_TU_U64);
  const u32View = new Uint32Array(db64.buffer, db64.byteOffset, n * SO_TU_U32);
  for (let i = 0; i < n; i += 1) dongGoiMotVectorBit768(vectorsFloat[i], center, u32View, i * SO_TU_U32);
  return { db64, u32View, mean: center, byteLength: db64.byteLength };
}

export function taoChiMucBit768(bufOrDb64, ids = []) {
  let alignedBuf, byteOffset = 0, byteLength = 0;
  if (bufOrDb64 instanceof BigUint64Array) {
    alignedBuf = bufOrDb64.buffer; byteOffset = bufOrDb64.byteOffset; byteLength = bufOrDb64.byteLength;
  } else if (Buffer.isBuffer(bufOrDb64) || bufOrDb64 instanceof Uint8Array) {
    byteLength = bufOrDb64.byteLength;
    if (bufOrDb64.byteOffset % 8 === 0) { alignedBuf = bufOrDb64.buffer; byteOffset = bufOrDb64.byteOffset; }
    else { const copy = new Uint8Array(byteLength); copy.set(bufOrDb64); alignedBuf = copy.buffer; }
  } else throw new TypeError('Dữ liệu bit(768) phải là BigUint64Array hoặc Buffer/Uint8Array');
  if (byteLength % SO_BYTE_MOI_DOAN !== 0) throw new Error(`Byte (${byteLength}) không chia hết cho ${SO_BYTE_MOI_DOAN}`);
  const N = byteLength / SO_BYTE_MOI_DOAN;
  if (ids.length !== 0 && ids.length !== N) throw new Error(`Số ID (${ids.length}) lệch số đoạn (${N})`);
  return { schema: BIT768_SCHEMA_VERSION, N, ids, db64: new BigUint64Array(alignedBuf, byteOffset, N * SO_TU_U64), u32: new Uint32Array(alignedBuf, byteOffset, N * SO_TU_U32), byteLength };
}

export function napChiMucBit768TuKho(root, { binPath, metaPath } = {}) {
  const dir = join(root, 'data', 'embed-bit768');
  const meta = JSON.parse(readFileSync(metaPath || join(dir, 'plhq-bit768.meta.json'), 'utf8'));
  const bin = readFileSync(binPath || join(dir, 'plhq-bit768.bin'));
  const items = Array.isArray(meta?.items) ? meta.items : [];
  const N = items.length;
  if (meta?.schema !== BIT768_SCHEMA_VERSION) throw new Error(`Schema bit768 không khớp: ${meta?.schema}`);
  if (N * SO_BYTE_MOI_DOAN !== bin.byteLength || (meta.tong_muc != null && meta.tong_muc !== N)) throw new Error(`Kích thước bit768 lệch chuẩn: N=${N}, byteLength=${bin.byteLength}`);
  const ids = items.map((x) => x.id);
  const idx = taoChiMucBit768(bin, ids);
  const mean = Array.isArray(meta.mean) && meta.mean.length >= SO_BIT ? Float64Array.from(meta.mean) : null;
  return { ...idx, meta, items, mean, idToIdx: new Map(ids.map((id, i) => [id, i])) };
}

export function truyVanHammingBit768(index, queryU32OrVec, { topK = 50, allowedIdxMask = null, meanVec = null } = {}) {
  const { N, u32, ids } = index;
  if (N === 0 || topK <= 0) return [];
  if (allowedIdxMask && allowedIdxMask.length !== N) throw new Error(`allowedIdxMask (${allowedIdxMask.length}) lệch N (${N})`);
  const kMax = Math.min(topK, N);
  const qU32 = queryU32OrVec instanceof Uint32Array && queryU32OrVec.length === SO_TU_U32 ? queryU32OrVec : dongGoiMotVectorBit768(queryU32OrVec, meanVec);
  const topIdx = new Int32Array(kMax).fill(-1), topDist = new Int32Array(kMax).fill(SO_BIT + 1);
  let count = 0;
  for (let i = 0; i < N; i += 1) {
    if (allowedIdxMask && !allowedIdxMask[i]) continue;
    const base = i * SO_TU_U32;
    let dist = 0;
    for (let w = 0; w < SO_TU_U32; w += 4) {
      dist += popcnt32(u32[base + w] ^ qU32[w]) + popcnt32(u32[base + w + 1] ^ qU32[w + 1])
        + popcnt32(u32[base + w + 2] ^ qU32[w + 2]) + popcnt32(u32[base + w + 3] ^ qU32[w + 3]);
    }
    if (count < kMax || dist < topDist[kMax - 1]) {
      let pos = count < kMax ? count : kMax - 1;
      if (count < kMax) count += 1;
      while (pos > 0 && dist < topDist[pos - 1]) { topDist[pos] = topDist[pos - 1]; topIdx[pos] = topIdx[pos - 1]; pos -= 1; }
      topDist[pos] = dist; topIdx[pos] = i;
    }
  }
  return Array.from({ length: count }, (_, j) => ({ idx: topIdx[j], id: ids[topIdx[j]] ?? topIdx[j], hamming: topDist[j], similarity: Number((1 - topDist[j] / SO_BIT).toFixed(6)) }));
}

export function hopNhatRrfSauCongAnToan(baseIds, bitHits, { kRrf = 60, weightBit = 0.25, allowedIdSet = null } = {}) {
  const scores = new Map();
  let rA = 0, rB = 0;
  const seenA = new Set(), seenB = new Set();
  for (const id of baseIds) {
    if ((allowedIdSet && !allowedIdSet.has(id)) || seenA.has(id)) continue;
    seenA.add(id); rA += 1; scores.set(id, (scores.get(id) || 0) + 1 / (kRrf + rA));
  }
  for (const h of bitHits) {
    const id = h?.id;
    if (!id || (allowedIdSet && !allowedIdSet.has(id)) || seenB.has(id)) continue;
    seenB.add(id); rB += 1; scores.set(id, (scores.get(id) || 0) + weightBit / (kRrf + rB));
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([id, s]) => ({ id, rrfScore: Number(s.toFixed(8)) }));
}

export async function nhungNgoaiTuyenQuaGpu({ texts, model = 'BAAI/bge-m3', endpoint = process.env.OZ_GPU_EMBED_URL || process.env.OZ_GPU_URL || process.env.OZ_9ROUTER_BASE_URL, apiKey = process.env.OZ_9ROUTER_API_KEY, timeoutMs = 60_000, fetchImpl = globalThis.fetch }) {
  if (!Array.isArray(texts) || texts.length === 0) return [];
  if (!endpoint || typeof endpoint !== 'string') throw new Error('Thiếu biến môi trường OZ_GPU_EMBED_URL, OZ_GPU_URL hoặc OZ_9ROUTER_BASE_URL');
  const base = endpoint.trim().replace(/\/+$/, '');
  const url = base.endsWith('/v1') ? `${base}/embeddings` : `${base}/v1/embeddings`;
  const headers = { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) };
  const res = await fetchImpl(url, { method: 'POST', headers, signal: AbortSignal.timeout(timeoutMs), body: JSON.stringify({ model, input: texts }) });
  if (!res.ok) {
    const h = res.headers?.get?.('retry-after'), sec = h && String(h).trim() ? Number(h) : NaN;
    throw Object.assign(new Error(`Trạm GPU Embed trả mã lỗi HTTP ${res.status}`), { status: res.status, ...(Number.isFinite(sec) && sec >= 0 ? { retryAfterMs: sec * 1000 } : {}) });
  }
  return [...((await res.json())?.data || [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((item) => item.embedding);
}

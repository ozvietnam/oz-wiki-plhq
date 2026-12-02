// Động cơ Truy hồi Liên tưởng Hải mã (Hippocampal Associative Retrieval — hippo-ppr@1):
//   1. Nén đồ thị lưỡng thời gian `do-thi-plhq@1` sang cấu trúc mảng thưa phẳng CSR (Int32Array + Float64Array, 0 thư viện ngoài).
//   2. Lọc cứng hiệu lực nửa mở `[hieu_luc_tu, het_hieu_luc_tu)` tại `tai_ngay` & khóa đỉnh nguồn `TAM_NGUNG_HIEU_LUC` / `CHUA_CO_HIEU_LUC` / `HET_HIEU_LUC`.
//   3. Chạy Personalized PageRank (`alpha = 0.85`, 20 vòng lặp < 5ms) theo 2 hướng độc lập:
//        - Hướng A (Dưới lên): Thực thể 3 tầng & điều khoản khớp từ câu hỏi khách.
//        - Hướng B (Trên xuống): Nhánh nghiệp vụ `cay-xnk`, thủ tục `tt:*`, FTA/PVTM, nhóm HS 4 số `bieu:*`.
//   4. Kiểm chéo hội tụ A ∩ B, bảo toàn trần chứng cứ (`BAC_3_BO_TRO` không bao giờ đè `BAC_1_CONG_BO` / `BAC_2_TAT_DINH`),
//      và đóng gói Hồ sơ Bằng chứng Nguyên văn gọn `<= 8192` byte UTF-8.
import { homNay } from './registry.mjs';
import { chuanHoaTaiNgay } from './hieu-luc-theo-ngay.mjs';
import { taoChiMucThucThe3Tang, timThucThe3Tang } from './tim-kiem-3-tang.mjs';

export const CHUAN_HIPPO_PPR = 'hippo-ppr@1';
export const TRAN_BYTE_GOI_BANG_CHUNG = 8192;

const TRONG_SO_BAC_CHUNG_CU = Object.freeze({
  BAC_1_CONG_BO: 1.0,
  BAC_2_TAT_DINH: 0.78,
  BAC_3_BO_TRO: 0.22,
});

const HE_SO_LOAI_CANH = Object.freeze({
  MIEN_TRU_THU_TUC: 1.35,
  QUY_DINH_THU_TUC: 1.25,
  SUA_DOI_DIEU: 1.25,
  BO_SUNG_DIEU: 1.2,
  BAI_BO_DIEU: 1.15,
  THAY_THE_CUM_TU: 1.1,
  THAY_THE: 1.2,
  SUA_DOI: 1.15,
  TAM_NGUNG: 1.1,
  VAN_BAN_FTA: 1.15,
  QUY_TAC_THAM_DINH_CO: 1.2,
  AP_BIEN_PHAP_PVTM: 1.2,
  CHINH_SACH_NHOM_HS: 1.1,
  DAN_CHIEU_DIEU: 1.0,
  HOP_NHAT: 0.9,
  HUONG_DAN: 0.95,
  WIKI_DAN_NGUON: 0.45,
});

const HE_SO_NGUOC = 0.82;

function catCapDieuId(id) {
  const s = String(id || '').trim();
  const m = s.match(/^(vb:[a-z0-9-]+:d:[0-9a-z]+)(?::k:[^:]+)?(?::dm:[^:]+)?$/i);
  return m ? m[1] : null;
}

function rutIdVanBanCha(dinh) {
  if (!dinh) return null;
  if (dinh.id_van_ban) return dinh.id_van_ban;
  const loai = dinh.loai_dinh || dinh.loai;
  if (loai === 'VAN_BAN') return dinh.id;
  const m = String(dinh.id || '').match(/^(vb:[a-z0-9-]+):d:/);
  return m ? m[1] : null;
}

export function kiemDinhSongTaiMoc(dinh, mocNgay, dinhById) {
  if (!dinh) return { hieuLuc: false, lyDo: 'KHONG_TON_TAI' };
  const checkOne = (node) => {
    if (!node) return { hieuLuc: true, lyDo: null };
    const tt = node.tinh_trang || null;
    if (mocNgay) {
      if (node.hieu_luc_tu && mocNgay < node.hieu_luc_tu) {
        return { hieuLuc: false, lyDo: 'CHUA_CO_HIEU_LUC' };
      }
      if (!node.hieu_luc_tu && node.ngay_ban_hanh && mocNgay < node.ngay_ban_hanh) {
        return { hieuLuc: false, lyDo: 'CHUA_CO_HIEU_LUC' };
      }
      if (node.het_hieu_luc_tu && mocNgay >= node.het_hieu_luc_tu) {
        return { hieuLuc: false, lyDo: 'HET_HIEU_LUC' };
      }
    }
    if (tt === 'TAM_NGUNG_HIEU_LUC' || node.trang_thai_dieu === 'TAM_NGUNG') {
      const dates = Array.isArray(node.tam_ngung_tu) ? node.tam_ngung_tu.filter(Boolean) : [];
      if (mocNgay && dates.length > 0 && dates.every((d) => d > mocNgay)) {
        return { hieuLuc: true, lyDo: null };
      }
      return { hieuLuc: false, lyDo: 'TAM_NGUNG_HIEU_LUC' };
    }
    if (tt === 'CHUA_CO_HIEU_LUC' && !node.hieu_luc_tu) {
      return { hieuLuc: false, lyDo: 'CHUA_CO_HIEU_LUC' };
    }
    if (tt === 'HET_HIEU_LUC' && !node.het_hieu_luc_tu) {
      return { hieuLuc: false, lyDo: 'HET_HIEU_LUC' };
    }
    return { hieuLuc: true, lyDo: null };
  };

  const cSelf = checkOne(dinh);
  if (!cSelf.hieuLuc) return cSelf;
  const idCha = rutIdVanBanCha(dinh);
  if (idCha && idCha !== dinh.id && dinhById instanceof Map) {
    const vbCha = dinhById.get(idCha);
    const cParent = checkOne(vbCha);
    if (!cParent.hieuLuc) return cParent;
  }
  return { hieuLuc: true, lyDo: null };
}

/**
 * Dựng bộ truy hồi CSR siêu nhẹ trên RAM từ `do-thi-plhq@1` và `thuc-the-plhq@1` (tùy chọn).
 */
export function taoBoTruyHoiHippoPpr(doThi, thucTheDist = null) {
  const dinh = Array.isArray(doThi?.dinh) ? doThi.dinh : [];
  const canh = Array.isArray(doThi?.canh) ? doThi.canh : [];
  const N = dinh.length;

  const idToIdx = new Map();
  const dinhById = new Map();
  const soHieuToVbIdx = new Map();
  const vbIdxToDieuIdxs = new Map();
  const maxTierByNode = new Uint8Array(N); // 3 = BAC_1, 2 = BAC_2, 1 = BAC_3, 0 = none

  for (let i = 0; i < N; i += 1) {
    const v = dinh[i];
    if (!v?.id) continue;
    idToIdx.set(v.id, i);
    dinhById.set(v.id, v);
    const loai = v.loai_dinh || v.loai;
    if (loai !== 'TRANG_WIKI') maxTierByNode[i] = 3;
    else maxTierByNode[i] = 1;
    const sh = v.so_hieu || v.nhan;
    if (loai === 'VAN_BAN' && sh) {
      soHieuToVbIdx.set(String(sh).toUpperCase().replace(/\s+/g, '').replace(/Đ/g, 'D'), i);
    }
  }

  for (let i = 0; i < N; i += 1) {
    const v = dinh[i];
    const loai = v?.loai_dinh || v?.loai;
    if (loai === 'DIEU_KHOAN') {
      const idCha = rutIdVanBanCha(v);
      const vbIdx = idCha ? idToIdx.get(idCha) : undefined;
      if (vbIdx !== undefined) {
        let arr = vbIdxToDieuIdxs.get(vbIdx);
        if (!arr) {
          arr = [];
          vbIdxToDieuIdxs.set(vbIdx, arr);
        }
        arr.push(i);
      }
    }
  }

  // Gom cung hai chiều (xuôi + ngược có chiết khấu) để nén CSR
  const adjBuckets = Array.from({ length: N }, () => []);
  const edgeMeta = [];

  for (let m = 0; m < canh.length; m += 1) {
    const e = canh[m];
    if (!e?.tu || !e?.den) continue;
    let u = idToIdx.get(e.tu);
    if (u === undefined) {
      const cu = catCapDieuId(e.tu);
      if (cu) u = idToIdx.get(cu);
    }
    let v = idToIdx.get(e.den);
    if (v === undefined) {
      const cv = catCapDieuId(e.den);
      if (cv) v = idToIdx.get(cv);
    }
    if (u === undefined || v === undefined || u === v) continue;

    const bac = e.bac_chung_cu || 'BAC_1_CONG_BO';
    const loaiCanh = e.loai_canh || e.loai || 'HUONG_DAN';
    const wBase = (TRONG_SO_BAC_CHUNG_CU[bac] ?? 0.5) * (HE_SO_LOAI_CANH[loaiCanh] ?? 1.0);
    const tierRank = bac === 'BAC_1_CONG_BO' ? 3 : (bac === 'BAC_2_TAT_DINH' ? 2 : 1);
    if (tierRank > maxTierByNode[u] && (dinh[u].loai_dinh || dinh[u].loai) !== 'TRANG_WIKI') maxTierByNode[u] = tierRank;
    if (tierRank > maxTierByNode[v] && (dinh[v].loai_dinh || dinh[v].loai) !== 'TRANG_WIKI') maxTierByNode[v] = tierRank;

    const metaIdx = edgeMeta.length;
    edgeMeta.push({
      u,
      v,
      hieu_luc_tu: e.hieu_luc_tu || null,
      het_hieu_luc_tu: e.het_hieu_luc_tu || null,
      bac_chung_cu: bac,
      loai_canh: loaiCanh,
    });

    adjBuckets[u].push({ to: v, w: wBase, metaIdx });
    adjBuckets[v].push({ to: u, w: wBase * HE_SO_NGUOC, metaIdx });
  }

  let totalArcs = 0;
  for (let i = 0; i < N; i += 1) totalArcs += adjBuckets[i].length;

  const rowPtr = new Int32Array(N + 1);
  const colIdx = new Int32Array(totalArcs);
  const arcWeight = new Float64Array(totalArcs);
  const arcMetaIdx = new Int32Array(totalArcs);

  let cursor = 0;
  for (let i = 0; i < N; i += 1) {
    rowPtr[i] = cursor;
    const list = adjBuckets[i];
    for (let j = 0; j < list.length; j += 1) {
      colIdx[cursor] = list[j].to;
      arcWeight[cursor] = list[j].w;
      arcMetaIdx[cursor] = list[j].metaIdx;
      cursor += 1;
    }
  }
  rowPtr[N] = cursor;

  const chiMucThucThe = thucTheDist ? taoChiMucThucThe3Tang(thucTheDist) : null;

  return {
    chuan: CHUAN_HIPPO_PPR,
    N,
    totalArcs,
    dinh,
    dinhById,
    idToIdx,
    soHieuToVbIdx,
    vbIdxToDieuIdxs,
    maxTierByNode,
    edgeMeta,
    rowPtr,
    colIdx,
    arcWeight,
    arcMetaIdx,
    chiMucThucThe,
    phienBanDoThi: doThi?.phien_ban || null,
  };
}

function giaiQuyetIdHatGiong(bo, rawId) {
  if (!rawId) return -1;
  const s = String(rawId).trim();
  const direct = bo.idToIdx.get(s);
  if (direct !== undefined) return direct;
  const capDieu = catCapDieuId(s);
  if (capDieu && bo.idToIdx.has(capDieu)) return bo.idToIdx.get(capDieu);
  const normSh = s.toUpperCase().replace(/\s+/g, '').replace(/Đ/g, 'D');
  const bySh = bo.soHieuToVbIdx.get(normSh);
  return bySh !== undefined ? bySh : -1;
}

/**
 * Chạy Personalized PageRank trên mảng phẳng `Float64Array` có lọc mặt nạ thời gian.
 */
export function chayPprMangPhang(bo, seedWeightsMap, activeNodeMask, activeEdgeMask, {
  alpha = 0.85,
  maxIter = 20,
  tol = 1e-6,
} = {}) {
  const { N, rowPtr, colIdx, arcWeight, arcMetaIdx } = bo;
  const p = new Float64Array(N);
  if (N === 0 || seedWeightsMap.size === 0) return { scores: p, iterations: 0 };

  const p0 = new Float64Array(N);
  let seedSum = 0;
  for (const [idx, w] of seedWeightsMap.entries()) {
    if (idx >= 0 && idx < N && w > 0 && activeNodeMask[idx] === 1) {
      p0[idx] += w;
      seedSum += w;
    }
  }
  if (seedSum <= 0) return { scores: p, iterations: 0 };
  for (let i = 0; i < N; i += 1) {
    if (p0[i] > 0) {
      p0[i] /= seedSum;
      p[i] = p0[i];
    }
  }

  // Tính tổng trọng số ra hợp lệ cho từng đỉnh
  const outSum = new Float64Array(N);
  for (let u = 0; u < N; u += 1) {
    if (activeNodeMask[u] === 0) continue;
    let s = 0;
    for (let k = rowPtr[u]; k < rowPtr[u + 1]; k += 1) {
      const v = colIdx[k];
      if (activeNodeMask[v] === 1 && activeEdgeMask[arcMetaIdx[k]] === 1) {
        s += arcWeight[k];
      }
    }
    outSum[u] = s;
  }

  const next = new Float64Array(N);
  let iter = 0;
  for (iter = 1; iter <= maxIter; iter += 1) {
    next.fill(0);
    let danglingMass = 0;
    for (let u = 0; u < N; u += 1) {
      const pu = p[u];
      if (pu === 0 || activeNodeMask[u] === 0) continue;
      const denom = outSum[u];
      if (denom <= 0) {
        danglingMass += pu;
        continue;
      }
      const scale = (alpha * pu) / denom;
      for (let k = rowPtr[u]; k < rowPtr[u + 1]; k += 1) {
        const v = colIdx[k];
        if (activeNodeMask[v] === 1 && activeEdgeMask[arcMetaIdx[k]] === 1) {
          next[v] += scale * arcWeight[k];
        }
      }
    }

    const teleportScale = (1 - alpha) + alpha * danglingMass;
    let diff = 0;
    for (let i = 0; i < N; i += 1) {
      if (activeNodeMask[i] === 0) {
        p[i] = 0;
        continue;
      }
      const val = next[i] + teleportScale * p0[i];
      diff += Math.abs(val - p[i]);
      p[i] = val;
    }
    if (diff < tol) break;
  }

  return { scores: p, iterations: iter };
}

/**
 * Đóng gói Hồ sơ Bằng chứng Nguyên văn gọn `<= 8192` byte UTF-8.
 */
export function dongGoiBangChungGon(ketQuaDinh, { maxBytes = TRAN_BYTE_GOI_BANG_CHUNG, dieuNoiDungMap = null } = {}) {
  const muc = [];
  let currentBytes = 64; // khung JSON bao ngoài
  for (const item of ketQuaDinh) {
    const id = item.id;
    const noiDungGoc = dieuNoiDungMap instanceof Map ? (dieuNoiDungMap.get(id) || '') : '';
    const snippet = noiDungGoc ? String(noiDungGoc).slice(0, 520) : (item.nhan || item.tieu_de || '');
    const entry = {
      id,
      loai_dinh: item.loai_dinh,
      so_hieu: item.so_hieu || null,
      diem_ppr: Number(item.diem.toFixed(6)),
      hoi_tu_hai_huong: Boolean(item.hoi_tu_hai_huong),
      bac_chung_cu_cao_nhat: item.bac_chung_cu_cao_nhat,
      trich_dan_gon: snippet,
    };
    const serialized = JSON.stringify(entry);
    const entryBytes = Buffer.byteLength(serialized, 'utf8') + 2;
    if (currentBytes + entryBytes > maxBytes) break;
    muc.push(entry);
    currentBytes += entryBytes;
  }
  const payload = { chuan: CHUAN_HIPPO_PPR, so_muc: muc.length, muc };
  const totalBytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  return { ...payload, kich_thuoc_byte: totalBytes };
}

/**
 * Truy hồi Hải mã Hai Hướng (Dual-Path Cross-Check + Personalized PageRank) tại `taiNgay`.
 */
export function chayHippoPprHaiHuong(bo, {
  cauHoi = '',
  taiNgay = null,
  hatGiongHuongA = [],
  hatGiongHuongB = [],
  alpha = 0.85,
  maxIter = 20,
  limit = 12,
  dieuNoiDungMap = null,
  maxBytes = TRAN_BYTE_GOI_BANG_CHUNG,
} = {}) {
  const t0 = performance.now();
  const tnCheck = chuanHoaTaiNgay(taiNgay);
  if (!tnCheck.hopLe) {
    throw new Error(tnCheck.loi);
  }
  const mocNgay = tnCheck.giaTri || bo.phienBanDoThi || homNay();
  const { N, dinh, dinhById, edgeMeta } = bo;

  // 1. Mặt nạ hiệu lực tại `mocNgay`
  const activeNodeMask = new Uint8Array(N);
  const lyDoLoaiByIdx = new Map();
  for (let i = 0; i < N; i += 1) {
    const st = kiemDinhSongTaiMoc(dinh[i], mocNgay, dinhById);
    if (st.hieuLuc) activeNodeMask[i] = 1;
    else lyDoLoaiByIdx.set(i, st.lyDo);
  }

  const M = edgeMeta.length;
  const activeEdgeMask = new Uint8Array(M);
  for (let m = 0; m < M; m += 1) {
    const em = edgeMeta[m];
    if (activeNodeMask[em.u] === 0 || activeNodeMask[em.v] === 0) continue;
    if (em.hieu_luc_tu && mocNgay < em.hieu_luc_tu) continue;
    if (em.het_hieu_luc_tu && mocNgay >= em.het_hieu_luc_tu) continue;
    activeEdgeMask[m] = 1;
  }

  // 2. Thu thập Hạt giống Hướng A (Dưới lên: Thực thể 3 tầng + hạt giống điều khoản/văn bản từ câu hỏi)
  const seedsA = new Map();
  const seedsB = new Map();
  const canhBaoBiChan = [];
  const seenBlocked = new Set();

  const napSeed = (map, rawId, weight) => {
    const idx = giaiQuyetIdHatGiong(bo, rawId);
    if (idx < 0 || weight <= 0) return;
    if (activeNodeMask[idx] === 0) {
      if (!seenBlocked.has(idx)) {
        seenBlocked.add(idx);
        const node = dinh[idx];
        canhBaoBiChan.push({
          id: node.id,
          so_hieu: node.so_hieu || node.nhan || null,
          ly_do: lyDoLoaiByIdx.get(idx) || 'KHONG_HIEU_LUC_TAI_NGAY',
          tai_ngay: mocNgay,
        });
      }
      return;
    }
    map.set(idx, (map.get(idx) || 0) + weight);
  };

  let ketQuaThucThe = null;
  if (bo.chiMucThucThe && cauHoi) {
    ketQuaThucThe = timThucThe3Tang(bo.chiMucThucThe, cauHoi, { limit: 10 });
    const listEnt = ketQuaThucThe.ket_qua || [];
    for (const ent of listEnt) {
      const baseW = ent.tang_khop === 'KHOP_CHINH_XAC_NFC'
        ? 1.2
        : (ent.tang_khop === 'KHOP_KHONG_DAU_DA_UNG_VIEN'
          ? 0.9 / Math.max(1, Math.min(4, listEnt.length))
          : 0.45);
      // Hạt giống trực tiếp nếu thực thể là đỉnh đồ thị (tt:*, pvtm:*)
      napSeed(seedsA, ent.id, baseW);
      if (ent.nhom === 'THU_TUC_CHUYEN_NGANH' || ent.nhom === 'BIEN_PHAP_PVTM') {
        napSeed(seedsB, ent.id, baseW);
      }
      for (const neo of ent.diem_neo_dieu_khoan || []) {
        napSeed(seedsA, neo.id_dieu, baseW * 1.15);
      }
      for (const sh of ent.van_ban_can_cu || ent.van_ban_lien_quan || []) {
        napSeed(seedsA, sh, baseW * 0.85);
      }
    }
  }

  for (const s of hatGiongHuongA || []) {
    if (typeof s === 'string') napSeed(seedsA, s, 1.0);
    else if (s && typeof s === 'object') napSeed(seedsA, s.id || s.so_hieu, Number(s.trong_so ?? s.weight ?? 1.0));
  }

  for (const s of hatGiongHuongB || []) {
    if (typeof s === 'string') napSeed(seedsB, s, 1.0);
    else if (s && typeof s === 'object') napSeed(seedsB, s.id || s.so_hieu, Number(s.trong_so ?? s.weight ?? 1.0));
  }

  // 3. Chạy PPR độc lập trên Hướng A và Hướng B
  const pprA = chayPprMangPhang(bo, seedsA, activeNodeMask, activeEdgeMask, { alpha, maxIter });
  const pprB = chayPprMangPhang(bo, seedsB, activeNodeMask, activeEdgeMask, { alpha, maxIter });

  const hasA = seedsA.size > 0;
  const hasB = seedsB.size > 0;

  // Tìm đỉnh văn bản hội tụ giữa Hướng A và Hướng B
  const topVbA = new Set();
  const topVbB = new Set();
  if (hasA && hasB) {
    const collectTopVb = (arr, outSet) => {
      const pairs = [];
      for (let i = 0; i < N; i += 1) {
        if (arr[i] > 1e-5) pairs.push([i, arr[i]]);
      }
      pairs.sort((x, y) => y[1] - x[1]);
      for (const [idx] of pairs.slice(0, 15)) {
        const idVb = rutIdVanBanCha(dinh[idx]);
        if (idVb) outSet.add(idVb);
      }
    };
    collectTopVb(pprA.scores, topVbA);
    collectTopVb(pprB.scores, topVbB);
  }

  const tapVbHoiTu = new Set([...topVbA].filter((x) => topVbB.has(x)));
  const mucHoiTu = (hasA && hasB)
    ? (tapVbHoiTu.size >= 1 ? 'CAO' : 'PHAN_KY')
    : ((hasA || hasB) ? 'MOT_HUONG' : 'KHONG_CO_HAT_GIONG');

  // 4. Hợp nhất điểm & Áp trần chứng cứ (BAC_3_BO_TRO không bao giờ đè BAC_1/BAC_2)
  const candidates = [];
  let maxStatutoryRaw = 0;
  for (let i = 0; i < N; i += 1) {
    if (activeNodeMask[i] === 0) continue;
    const sa = pprA.scores[i];
    const sb = pprB.scores[i];
    if (sa <= 1e-7 && sb <= 1e-7) continue;

    const node = dinh[i];
    const loaiDinh = node.loai_dinh || node.loai;
    const idVb = rutIdVanBanCha(node);
    const hoiTu = Boolean(hasA && hasB && ((sa > 1e-4 && sb > 1e-4) || (idVb && tapVbHoiTu.has(idVb))));

    let fused = hasA && hasB
      ? (0.58 * sa + 0.42 * sb) * (hoiTu ? 1.28 : 1.0)
      : (hasA ? sa : sb);

    const tierCode = bo.maxTierByNode[i];
    if (loaiDinh !== 'TRANG_WIKI' && tierCode >= 2 && fused > maxStatutoryRaw) {
      maxStatutoryRaw = fused;
    }

    candidates.push({
      idx: i,
      id: node.id,
      loai_dinh: loaiDinh,
      so_hieu: node.so_hieu || (loaiDinh === 'VAN_BAN' ? node.nhan : null) || null,
      nhan: node.nhan || node.ten || node.tieu_de || node.id,
      diem_a: sa,
      diem_b: sb,
      diem_tho: fused,
      hoi_tu_hai_huong: hoiTu,
      tierCode,
      bac_chung_cu_cao_nhat: tierCode === 3 ? 'BAC_1_CONG_BO' : (tierCode === 2 ? 'BAC_2_TAT_DINH' : 'BAC_3_BO_TRO'),
    });
  }

  // Trần cứng: mọi đỉnh chỉ có chứng cứ BAC_3_BO_TRO (TRANG_WIKI) bị ghìm dưới đỉnh luật mạnh nhất
  const wikiCap = maxStatutoryRaw > 0 ? maxStatutoryRaw * 0.49 : Infinity;
  for (const c of candidates) {
    c.diem = c.tierCode <= 1 ? Math.min(c.diem_tho, wikiCap) : c.diem_tho;
  }

  candidates.sort((a, b) => (b.diem - a.diem) || (b.tierCode - a.tierCode) || a.id.localeCompare(b.id));
  const topDinh = candidates.slice(0, Math.max(1, limit));
  const goiBangChung = dongGoiBangChungGon(topDinh, { maxBytes, dieuNoiDungMap });

  return {
    chuan: CHUAN_HIPPO_PPR,
    tai_ngay: mocNgay,
    muc_hoi_tu: mucHoiTu,
    hoi_tu_hai_huong: tapVbHoiTu.size > 0,
    van_ban_hoi_tu: [...tapVbHoiTu],
    canh_bao_bi_chan: canhBaoBiChan,
    thuc_the_khop: ketQuaThucThe ? ketQuaThucThe.ket_qua.slice(0, 8) : [],
    da_nghia_khong_dau: Boolean(ketQuaThucThe?.da_nghia),
    ket_qua_dinh: topDinh,
    goi_bang_chung_gon: goiBangChung,
    thong_ke_chay: {
      vong_lap_a: pprA.iterations,
      vong_lap_b: pprB.iterations,
      hat_giong_a: seedsA.size,
      hat_giong_b: seedsB.size,
      thoi_gian_ms: Number((performance.now() - t0).toFixed(3)),
    },
  };
}

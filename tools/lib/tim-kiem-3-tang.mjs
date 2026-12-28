// Bộ Tìm kiếm Thực thể Pháp lý 3 Tầng không chập dấu tiếng Việt (thuc-the-plhq@1):
//   Tầng 1 (KHOP_CHINH_XAC_NFC): Khớp chính xác chuỗi chuẩn hóa NFC chữ thường (giữ nguyên dấu tiếng Việt).
//   Tầng 2 (KHOP_KHONG_DAU_DA_UNG_VIEN): Chỉ kích hoạt cho truy vấn/cụm từ không dấu; trả ĐẦY ĐỦ MỌI ứng viên trùng khóa không dấu.
//   Tầng 3 (BM25_HAI_KENH): Xếp hạng Okapi BM25 hai kênh (ASCII + có dấu/mã số) có rào chắn chống chập dấu cho mô tả tự do dài.
import { STOP_WORDS_BM25, tachTokenBm25, taoChiMucBm25, chuanBiTruyVanBm25, truyVanBm25 } from './bm25-vi.mjs';
import { chuanKhoaNfc, chuanKhoaKhongDau } from './thuc-the-plhq.mjs';

export const TANG_TIM_KIEM = Object.freeze({
  KHOP_CHINH_XAC_NFC: 'KHOP_CHINH_XAC_NFC',
  KHOP_KHONG_DAU_DA_UNG_VIEN: 'KHOP_KHONG_DAU_DA_UNG_VIEN',
  BM25_HAI_KENH: 'BM25_HAI_KENH',
  KHONG_TIM_THAY: 'KHONG_TIM_THAY',
});

const RE_DAU_CAU_RIA = /^[()[\]{}"'“”‘’,;!?.:]+|[()[\]{}"'“”‘’,;!?.:]+$/gu;
const RE_TOKEN_CHU_THUAN = /^[a-z]{3,6}$/u;
const RE_TOKEN_CO_SO_HOAC_KY_HIEU = /^(?:[a-z]+(?:[./:-]*\d)[a-z0-9./:-]*|\d+[a-z0-9./:-]*|c\/o)$/u;
const RE_TEN_MIEN_URL = /^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?$/iu;
const RE_MA_LO_NOI_GACH = /^[a-z0-9]+(?:-[a-z0-9]+)+$/iu;

const NHOM_CHO_PHEP_GHIM_CHU_THUAN = new Set([
  'LOAI_HINH_HAI_QUAN',
  'CHUNG_TU_BIEU_MAU',
  'THU_TUC_CHUYEN_NGANH',
  'CO_QUAN_THAM_QUYEN',
  'QUY_CHUAN_TIEU_CHUAN',
  'BIEN_PHAP_PVTM',
]);

const TU_DON_CHUNG_KHONG_GHIM_PHU = new Set([
  'cấp', 'nhập', 'xuất', 'thuế', 'hàng', 'mẫu', 'giấy', 'phép', 'kho', 'khu',
  'cap', 'nhap', 'xuat', 'thue', 'hang', 'mau', 'giay', 'phep',
  'bao', 'cao', 'nam', 'ngay', 'theo', 'cho', 'khi', 'sau', 'don', 'ban', 'loai',
]);

function rutKhoaTuThucThe(ent) {
  if (Array.isArray(ent.khoa_chinh_xac_nfc) && Array.isArray(ent.khoa_khong_dau)) {
    return {
      nfcKeys: ent.khoa_chinh_xac_nfc,
      asciiKeys: ent.khoa_khong_dau,
    };
  }
  const nfcSet = new Set();
  const asciiSet = new Set();
  const push = (v) => {
    const kn = chuanKhoaNfc(v);
    if (!kn) return;
    nfcSet.add(kn);
    const ka = chuanKhoaKhongDau(kn);
    if (ka) asciiSet.add(ka);
  };
  push(ent.id);
  const shortId = String(ent.id || '').includes(':') ? String(ent.id).split(':').slice(1).join(':') : '';
  if (shortId && shortId.length >= 2) push(shortId);
  if (ent.ma) push(ent.ma);
  if (ent.ten) push(ent.ten);
  for (const kw of ent.tu_khoa_dong_nghia || []) push(kw);
  for (const sh of ent.van_ban_can_cu || []) push(sh);
  return {
    nfcKeys: [...nfcSet],
    asciiKeys: [...asciiSet],
  };
}

function vanBanMoTaThuocTinh(ent) {
  const tt = ent.thuoc_tinh || {};
  const parts = [];
  for (const k of [
    'ghi_chu_chinh_sach',
    'ghi_chu_phap_ly',
    'co_quan_thuc_hien',
    'bo_quan_ly',
    'loai_nghia_vu',
    'loai_bien_phap',
    'loai_chung_tu',
    'ma_fta',
    'ten_chat',
    'cong_thuc',
    'nhom_nghiep_vu',
  ]) {
    if (tt[k] != null && typeof tt[k] !== 'boolean') {
      parts.push(Array.isArray(tt[k]) ? tt[k].join(' ') : String(tt[k]));
    }
  }
  return parts.join(' ');
}

function themVaoBanDoChiMuc(map, key, idx) {
  if (!key) return;
  let arr = map.get(key);
  if (!arr) {
    arr = [];
    map.set(key, arr);
  }
  if (arr[arr.length - 1] !== idx && !arr.includes(idx)) {
    arr.push(idx);
  }
}

/**
 * Xây dựng chỉ mục tìm kiếm 3 tầng trên gói `thuc-the-plhq@1` (hoặc mảng thực thể).
 */
export function taoChiMucThucThe3Tang(thucTheDist) {
  const entities = Array.isArray(thucTheDist)
    ? thucTheDist
    : (Array.isArray(thucTheDist?.thuc_the) ? thucTheDist.thuc_the : []);

  const nfcMap = new Map();
  const asciiMap = new Map();
  const rawWordSets = new Array(entities.length);
  const asciiWordSets = new Array(entities.length);
  const bm25Docs = new Array(entities.length);

  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    const { nfcKeys, asciiKeys } = rutKhoaTuThucThe(ent);
    for (const kn of nfcKeys) themVaoBanDoChiMuc(nfcMap, kn, i);
    for (const ka of asciiKeys) themVaoBanDoChiMuc(asciiMap, ka, i);

    const tieuDe = `${ent.ma || ''} ${ent.ten || ''}`.trim();
    const muc = `${(ent.tu_khoa_dong_nghia || []).join(' ')} ${(ent.van_ban_can_cu || []).join(' ')}`.trim();
    const noiDung = vanBanMoTaThuocTinh(ent);
    bm25Docs[i] = { id: ent.id, tieuDe, muc, noiDung };

    const fullTextNfc = chuanKhoaNfc(`${tieuDe} ${muc} ${noiDung}`);
    const rWords = fullTextNfc.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const rSet = new Set(rWords);
    const aSet = new Set();
    for (const rw of rWords) {
      aSet.add(chuanKhoaKhongDau(rw));
    }
    rawWordSets[i] = rSet;
    asciiWordSets[i] = aSet;
  }

  const bm25 = taoChiMucBm25(bm25Docs);

  return {
    entities,
    nfcMap,
    asciiMap,
    rawWordSets,
    asciiWordSets,
    bm25,
  };
}

function tachCumTuTruyVan(qNfc) {
  // Gọt dấu câu sát rìa đầu/cuối token (kể cả '.' và ':'), nhưng giữ nguyên ký hiệu nối bên trong (EUR.1, QCVN 16:2023/BXD, cfs.gov.vn, LOT-E31-99)
  return qNfc
    .split(/\s+/u)
    .map((t) => t.replace(RE_DAU_CAU_RIA, ''))
    .filter(Boolean);
}

function laTokenTenMienHoacMaLoLa(tok, chiMuc) {
  if (!tok) return false;
  if (chiMuc.nfcMap.has(tok) || chiMuc.asciiMap.has(chuanKhoaKhongDau(tok))) return false;
  return RE_TEN_MIEN_URL.test(tok) || RE_MA_LO_NOI_GACH.test(tok);
}

function sapXepIdxsUuTienKhopChinh(chiMuc, idxs, khoaChuan, { ascii = false } = {}) {
  if (!idxs || idxs.length <= 1) return idxs;
  const chuan = (v) => (ascii ? chuanKhoaKhongDau(chuanKhoaNfc(v)) : chuanKhoaNfc(v));
  const xepHang = (idx) => {
    const ent = chiMuc.entities[idx];
    if (!ent) return 3;
    const shortId = String(ent.id || '').includes(':') ? String(ent.id).split(':').slice(1).join(':') : '';
    if (
      (ent.ma && chuan(ent.ma) === khoaChuan)
      || (ent.id && chuan(ent.id) === khoaChuan)
      || (shortId && chuan(shortId) === khoaChuan)
    ) {
      return 0;
    }
    if (
      (ent.ten && chuan(ent.ten) === khoaChuan)
      || (ent.tu_khoa_dong_nghia || []).some((kw) => chuan(kw) === khoaChuan)
    ) {
      return 1;
    }
    return 2;
  };
  return [...idxs].sort((a, b) => xepHang(a) - xepHang(b) || a - b);
}

/**
 * Truy vấn thực thể pháp lý qua 3 tầng:
 *   1. `KHOP_CHINH_XAC_NFC`
 *   2. `KHOP_KHONG_DAU_DA_UNG_VIEN` (trả đầy đủ 100% ứng viên trùng khóa không dấu, không cắt 1)
 *   3. `BM25_HAI_KENH` (có kiểm tra chống chập dấu tiếng Việt)
 */
export function timThucThe3Tang(chiMuc, cauTruyVan, opts = {}) {
  const t0 = performance.now();
  const limit = Math.max(1, Number(opts.limit ?? 10));
  const nhomSet = opts.nhom
    ? new Set(Array.isArray(opts.nhom) ? opts.nhom : [opts.nhom])
    : null;

  const qNfc = chuanKhoaNfc(cauTruyVan).replace(RE_DAU_CAU_RIA, '').trim();
  const qAscii = chuanKhoaKhongDau(qNfc);
  const coDau = qNfc !== qAscii;

  const locTheoNhom = (idxs) => {
    if (!idxs || idxs.length === 0) return [];
    if (!nhomSet) return idxs;
    return idxs.filter((idx) => nhomSet.has(chiMuc.entities[idx]?.nhom));
  };

  const dongGoiUngVien = (idx, tangKhop, diem, khoaKhop) => ({
    ...chiMuc.entities[idx],
    tang_khop: tangKhop,
    diem,
    khoa_khop: khoaKhop,
  });

  if (!qNfc || !chiMuc?.entities?.length) {
    return {
      tang_khop: TANG_TIM_KIEM.KHONG_TIM_THAY,
      da_nghia: false,
      ung_vien: [],
      ket_qua: [],
      truy_van_chuan_nfc: qNfc,
      truy_van_khong_dau: qAscii,
      co_dau: coDau,
      chi_tiet_tang: { tang_1_nfc: [], tang_2_khong_dau: [], tang_3_bm25: [] },
      thoi_gian_ms: Number((performance.now() - t0).toFixed(3)),
    };
  }

  // ==========================================================================
  // 1. Kiểm tra khớp trọn câu truy vấn ở Tầng 1 (NFC) & Tầng 2 (Không dấu đa ứng viên)
  // ==========================================================================
  const wholeNfcIdxs = sapXepIdxsUuTienKhopChinh(chiMuc, locTheoNhom(chiMuc.nfcMap.get(qNfc)), qNfc);
  const wholeAsciiIdxs = !coDau
    ? sapXepIdxsUuTienKhopChinh(chiMuc, locTheoNhom(chiMuc.asciiMap.get(qAscii)), qAscii, { ascii: true })
    : [];

  // Nếu truy vấn không dấu có nhiều ứng viên không dấu hơn khớp chữ trần (vd "kho hang" vs "khổ hàng"),
  // chuyển sang Tầng 2 để trả ĐẦY ĐỦ MỌI ứng viên, tuyệt đối không bỏ sót thực thể có dấu!
  if (wholeNfcIdxs.length > 0 && (coDau || wholeAsciiIdxs.length <= wholeNfcIdxs.length)) {
    const ungVien = wholeNfcIdxs.map((idx) => dongGoiUngVien(idx, TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC, 1.0, qNfc));
    return {
      tang_khop: TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC,
      da_nghia: ungVien.length > 1,
      ung_vien: ungVien,
      ket_qua: ungVien,
      truy_van_chuan_nfc: qNfc,
      truy_van_khong_dau: qAscii,
      co_dau: coDau,
      chi_tiet_tang: { tang_1_nfc: ungVien, tang_2_khong_dau: [], tang_3_bm25: [] },
      thoi_gian_ms: Number((performance.now() - t0).toFixed(3)),
    };
  }

  if (!coDau && wholeAsciiIdxs.length > 0) {
    // Tầng 2 BẮT BUỘC trả đầy đủ mọi ứng viên cùng khóa không dấu, không bị cắt bởi limit!
    const ungVien = wholeAsciiIdxs.map((idx) => dongGoiUngVien(idx, TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN, 0.9, qAscii));
    return {
      tang_khop: TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN,
      da_nghia: ungVien.length > 1,
      ung_vien: ungVien,
      ket_qua: ungVien,
      truy_van_chuan_nfc: qNfc,
      truy_van_khong_dau: qAscii,
      co_dau: coDau,
      chi_tiet_tang: { tang_1_nfc: [], tang_2_khong_dau: ungVien, tang_3_bm25: [] },
      thoi_gian_ms: Number((performance.now() - t0).toFixed(3)),
    };
  }

  // ==========================================================================
  // 2. Quét cụm từ con (n-gram 1..6) cho câu truy vấn nhiều từ + Tầng 3 BM25 hai kênh
  // ==========================================================================
  const tokensNfc = tachCumTuTruyVan(qNfc);
  const tang1List = [];
  const tang2List = [];
  const seenIdx = new Set();

  if (tokensNfc.length >= 2) {
    const maxGram = Math.min(6, tokensNfc.length);

    // 2a. Quét cụm NFC chính xác trong câu
    for (let g = maxGram; g >= 1; g -= 1) {
      for (let i = 0; i <= tokensNfc.length - g; i += 1) {
        const phraseNfc = tokensNfc.slice(i, i + g).join(' ');
        if (g === 1) {
          if (phraseNfc.length < 2 || TU_DON_CHUNG_KHONG_GHIM_PHU.has(phraseNfc)) continue;
          if (laTokenTenMienHoacMaLoLa(phraseNfc, chiMuc)) continue;
          const laChuThuan = RE_TOKEN_CHU_THUAN.test(phraseNfc);
          const laMaCoSo = RE_TOKEN_CO_SO_HOAC_KY_HIEU.test(phraseNfc);
          if (!laChuThuan && !laMaCoSo) continue;
        }
        let nIdxs = locTheoNhom(chiMuc.nfcMap.get(phraseNfc));
        if (g === 1 && RE_TOKEN_CHU_THUAN.test(phraseNfc)) {
          // Token chữ thuần 3..6 ký tự (vd CFS, CPP, GMP, REX, TCHQ) tuyệt đối không ghim vào HOA_CHAT_CAS hay THOI_HAN_LUAT_DINH
          nIdxs = nIdxs.filter((idx) => NHOM_CHO_PHEP_GHIM_CHU_THUAN.has(chiMuc.entities[idx]?.nhom));
        }
        if (nIdxs.length === 0) continue;
        const phraseAscii = chuanKhoaKhongDau(phraseNfc);
        const aIdxs = !coDau ? locTheoNhom(chiMuc.asciiMap.get(phraseAscii)) : [];
        if (!coDau && aIdxs.length > nIdxs.length) continue;

        for (const idx of sapXepIdxsUuTienKhopChinh(chiMuc, nIdxs, phraseNfc)) {
          if (!seenIdx.has(idx)) {
            seenIdx.add(idx);
            tang1List.push(dongGoiUngVien(idx, TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC, 0.95, phraseNfc));
          }
        }
      }
    }

    // 2b. Quét cụm không dấu (CHỈ khi câu truy vấn không dấu — chống chập dấu cho câu đã gõ dấu!)
    if (!coDau) {
      const tokensAscii = tokensNfc.map((t) => chuanKhoaKhongDau(t));
      for (let g = maxGram; g >= 1; g -= 1) {
        for (let i = 0; i <= tokensAscii.length - g; i += 1) {
          const phraseAscii = tokensAscii.slice(i, i + g).join(' ');
          if (g === 1) {
            if (phraseAscii.length < 2 || TU_DON_CHUNG_KHONG_GHIM_PHU.has(phraseAscii)) continue;
            if (laTokenTenMienHoacMaLoLa(tokensNfc[i], chiMuc)) continue;
            const laChuThuan = RE_TOKEN_CHU_THUAN.test(phraseAscii);
            const laMaCoSo = RE_TOKEN_CO_SO_HOAC_KY_HIEU.test(phraseAscii);
            if (!laChuThuan && !laMaCoSo) continue;
          }
          let aIdxs = locTheoNhom(chiMuc.asciiMap.get(phraseAscii));
          if (g === 1 && RE_TOKEN_CHU_THUAN.test(phraseAscii)) {
            aIdxs = aIdxs.filter((idx) => NHOM_CHO_PHEP_GHIM_CHU_THUAN.has(chiMuc.entities[idx]?.nhom));
          }
          if (aIdxs.length === 0) continue;
          // Trả ĐẦY ĐỦ MỌI ứng viên của khóa không dấu khớp được
          for (const idx of sapXepIdxsUuTienKhopChinh(chiMuc, aIdxs, phraseAscii, { ascii: true })) {
            if (!seenIdx.has(idx)) {
              seenIdx.add(idx);
              tang2List.push(dongGoiUngVien(idx, TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN, 0.85, phraseAscii));
            }
          }
        }
      }
    }
  }

  // ==========================================================================
  // 3. Tầng 3: BM25 hai kênh (ASCII + có dấu/mã số) kèm rào chắn chống chập dấu
  // ==========================================================================
  const tang3List = [];
  // Loại bỏ token tên miền (cfs.gov.vn) hoặc mã lô nối gạch lạ (LOT-E31-99) trước khi tách từ BM25 để không rò mảnh con "cfs", "e31"
  const tokensChoBm25 = tokensNfc.filter((t) => !laTokenTenMienHoacMaLoLa(t, chiMuc));
  const qNfcChoBm25 = tokensChoBm25.join(' ');
  const qSpec = qNfcChoBm25 ? chuanBiTruyVanBm25(chiMuc.bm25, qNfcChoBm25) : { terms: [] };
  const bm25Scores = qNfcChoBm25 ? truyVanBm25(chiMuc.bm25, qSpec) : new Map();

  if (bm25Scores.size > 0) {
    const qTok = tachTokenBm25(qNfcChoBm25);
    const contentPairs = [];
    for (let i = 0; i < qTok.rawWords.length; i += 1) {
      const rw = qTok.rawWords[i];
      const aw = qTok.asciiWords[i];
      if (!STOP_WORDS_BM25.has(aw) && rw.length >= 2) {
        contentPairs.push({ rw, aw, hasAccent: rw !== aw });
      }
    }

    const scored = [];
    for (const [docIdx, st] of bm25Scores.entries()) {
      if (seenIdx.has(docIdx)) continue;
      if (nhomSet && !nhomSet.has(chiMuc.entities[docIdx]?.nhom)) continue;

      if (contentPairs.length >= 3 && st.idfCov < 0.35) {
        continue;
      }
      if (contentPairs.length === 2 && st.idfCov < 0.35 && st.bigramIdfCov === 0) {
        continue;
      }

      if (coDau && contentPairs.length > 0) {
        const docRaw = chiMuc.rawWordSets[docIdx];
        const docAscii = chiMuc.asciiWordSets[docIdx];
        let exactRawMatches = 0;
        let conflictingWords = 0;

        for (const cp of contentPairs) {
          if (docRaw.has(cp.rw)) {
            exactRawMatches += 1;
          } else if (docAscii.has(cp.aw)) {
            // Tài liệu có từ cùng khung không dấu nhưng KHÁC dấu tiếng Việt (vd "màu" vs "mẫu", "giá" vs "gia", "cập" vs "cấp")
            conflictingWords += 1;
          }
        }

        if (exactRawMatches === 0) continue;
        if (contentPairs.length >= 3 && exactRawMatches / contentPairs.length < 0.35) continue;
        if (conflictingWords > 0 && (exactRawMatches < 2 || exactRawMatches <= conflictingWords * 2)) {
          continue;
        }
      } else if (!coDau && contentPairs.length >= 2 && st.matchedUnigrams.size < 2 && st.matchedTerms.size < 2) {
        continue;
      }

      scored.push({ docIdx, score: st.score, idfCov: st.idfCov });
    }

    scored.sort((a, b) => b.score - a.score || a.docIdx - b.docIdx);
    const remainingBudget = Math.max(0, limit - tang1List.length - tang2List.length);
    const bm25Take = tang1List.length === 0 && tang2List.length === 0 ? limit : remainingBudget;
    for (let i = 0; i < Math.min(bm25Take, scored.length); i += 1) {
      const item = scored[i];
      tang3List.push(
        dongGoiUngVien(item.docIdx, TANG_TIM_KIEM.BM25_HAI_KENH, Number(item.score.toFixed(4)), qNfc),
      );
    }
  }

  const combined = [...tang1List, ...tang2List, ...tang3List];
  let tangKhop = TANG_TIM_KIEM.KHONG_TIM_THAY;
  if (tang1List.length > 0) {
    tangKhop = TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC;
  } else if (tang2List.length > 0) {
    tangKhop = TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN;
  } else if (tang3List.length > 0) {
    tangKhop = TANG_TIM_KIEM.BM25_HAI_KENH;
  }

  const daNghia = tangKhop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
    ? tang2List.length > 1
    : combined.length > 1;

  return {
    tang_khop: tangKhop,
    da_nghia: daNghia,
    ung_vien: combined,
    ket_qua: combined,
    truy_van_chuan_nfc: qNfc,
    truy_van_khong_dau: qAscii,
    co_dau: coDau,
    chi_tiet_tang: {
      tang_1_nfc: tang1List,
      tang_2_khong_dau: tang2List,
      tang_3_bm25: tang3List,
    },
    thoi_gian_ms: Number((performance.now() - t0).toFixed(3)),
  };
}

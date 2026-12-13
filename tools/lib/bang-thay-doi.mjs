// Bộ sinh & tra cứu bảng thay đổi pháp luật tất định (`bang-thay-doi@1`) cho Quý 2/2027 "Luật đổi, ai bị ảnh hưởng".
// So sánh 2 bản chụp dist/ liền kề (không dùng LLM, 0% chồng lấn hs-code-api, 0% dữ liệu khách hàng).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LUOC_DO_PHIEN_BAN, chuanCanh, homNay, khoa } from './registry.mjs';
import { LOP_DU_LIEU, nutBieuHs, tinhVanTay } from './van-tay.mjs';

export const CHUAN_THAY_DOI = 'bang-thay-doi@1';
const LOAI_CANH_HIEU_LUC = ['thay_the', 'sua_doi', 'bai_bo', 'tam_ngung'];
const RE_KHOA_CAM_RANH_GIOI = /^(?:thue_suat|mfn_rate|acfta_rate|vat_rate|phan_loai_gir|mst|ma_so_thue|ten_khach|ten_khach_hang|partnerEntityId|so_to_khai)$/i;

function docJsonNeuCo(filePath) {
  if (!existsSync(filePath)) return null;
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

/** Đọc bản chụp dist/ hiện có (nếu có) trước khi ghi đè; trả null nếu thiếu registry.json. */
export function docBanChupDist(distDir) {
  if (!distDir || !existsSync(join(distDir, 'registry.json'))) return null;
  return {
    registry: docJsonNeuCo(join(distDir, 'registry.json')),
    dieuKhoan: docJsonNeuCo(join(distDir, 'dieu-khoan.json')),
    hsIndexTheoMa: docJsonNeuCo(join(distDir, 'hs-index-theo-ma.json')),
    thuTuc: docJsonNeuCo(join(distDir, 'thu-tuc.json')),
    pvtm: docJsonNeuCo(join(distDir, 'pvtm.json')),
    xuatXuFta: docJsonNeuCo(join(distDir, 'xuat-xu-fta.json')),
    manifest: docJsonNeuCo(join(distDir, 'manifest.json')),
  };
}

function themVaoTap(map, key, value) {
  if (!key || !value) return;
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
}

function thuThapIdDieuTrongThuTuc(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const it of node) thuThapIdDieuTrongThuTuc(it, out);
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === 'id_dieu' && typeof v === 'string' && v.trim()) out.add(v.trim());
    else if (v && typeof v === 'object') thuThapIdDieuTrongThuTuc(v, out);
  }
}

function danhSachIdQuanHeNguoc(doc, truong) {
  const arr = doc?.quan_he_nguoc?.[truong];
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr.map((x) => (typeof x === 'string' ? x : x?.tu)).filter(Boolean))].sort();
}

function trichVanBanChuDao(tt) {
  const ds = new Set();
  for (const vb of tt?.van_ban_chu_dao || []) {
    if (vb?.so_hieu) ds.add(vb.so_hieu);
  }
  for (const sh of tt?.so_hieu_danh_muc || []) {
    if (sh) ds.add(sh);
  }
  return [...ds];
}

function taoChiMucLienKet(prevSnapshot, curSnapshot) {
  const docKeyToHs = new Map();
  const docKeyToThuTuc = new Map();
  const dieuIdToThuTuc = new Map();
  const thuTucToHs = new Map();

  for (const snap of [prevSnapshot, curSnapshot]) {
    const hsMap = snap?.hsIndexTheoMa?.ma || {};
    for (const [maHs, edges] of Object.entries(hsMap)) {
      for (const e of edges || []) {
        if (e?.so_hieu) themVaoTap(docKeyToHs, khoa(e.so_hieu), maHs);
      }
    }
    const dsTt = snap?.thuTuc?.thu_tuc || [];
    for (const tt of dsTt) {
      if (!tt?.id) continue;
      for (const sh of trichVanBanChuDao(tt)) {
        themVaoTap(docKeyToThuTuc, khoa(sh), tt.id);
      }
      const dieuIds = new Set();
      thuThapIdDieuTrongThuTuc(tt, dieuIds);
      for (const idDieu of dieuIds) {
        themVaoTap(dieuIdToThuTuc, idDieu, tt.id);
      }
    }
  }

  for (const snap of [prevSnapshot, curSnapshot]) {
    for (const tt of snap?.thuTuc?.thu_tuc || []) {
      if (!tt?.id) continue;
      for (const sh of tt.so_hieu_danh_muc || []) {
        for (const maHs of docKeyToHs.get(khoa(sh)) || []) {
          themVaoTap(thuTucToHs, tt.id, maHs);
        }
      }
      if (!thuTucToHs.get(tt.id)?.size) {
        for (const vb of tt.van_ban_chu_dao || []) {
          if (vb?.vai_tro === 'DANH_MUC_HS' && vb?.so_hieu) {
            for (const maHs of docKeyToHs.get(khoa(vb.so_hieu)) || []) {
              themVaoTap(thuTucToHs, tt.id, maHs);
            }
          }
        }
      }
    }
  }

  return { docKeyToHs, docKeyToThuTuc, dieuIdToThuTuc, thuTucToHs };
}

function tapMaHsCuaCacVanBan(soHieuList, idx) {
  const out = new Set();
  for (const sh of soHieuList) {
    if (!sh) continue;
    for (const hs of idx.docKeyToHs.get(khoa(sh)) || []) out.add(hs);
  }
  return [...out].sort();
}

function tapThuTucCuaCacVanBan(soHieuList, idx) {
  const out = new Set();
  for (const sh of soHieuList) {
    if (!sh) continue;
    for (const ttId of idx.docKeyToThuTuc.get(khoa(sh)) || []) out.add(ttId);
  }
  return [...out].sort();
}

function tapCanhHsChuoi(edges) {
  return [...new Set((edges || []).map((e) => `${khoa(e.so_hieu)}|${e.loai_tac_dong || ''}|${e.van || ''}`))].sort();
}

function mangGiongNhau(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function vanBanToiGian(doc, fallbackVan) {
  return doc?.van || fallbackVan(doc);
}

function tinhVanMacDinhVb(d) {
  return tinhVanTay({
    so_hieu: d.so_hieu,
    ten: d.ten,
    tinh_trang: d.tinh_trang,
    hieu_luc_tu: d.hieu_luc_tu || null,
    het_hieu_luc_tu: d.het_hieu_luc_tu || null,
    quan_he: d.quan_he || null,
  });
}

function taoBanDoVanBan(reg) {
  const map = new Map();
  for (const d of reg?.van_ban || []) {
    if (d?.so_hieu) map.set(khoa(d.so_hieu), d);
  }
  return map;
}

function taoBanDoCanhQuanHe(reg) {
  const map = new Map();
  for (const d of reg?.van_ban || []) {
    if (!d?.so_hieu) continue;
    for (const loaiQh of LOAI_CANH_HIEU_LUC) {
      for (const raw of d.quan_he?.[loaiQh] || []) {
        const c = chuanCanh(raw);
        if (!c?.so_hieu) continue;
        const k = `${loaiQh}|${khoa(d.so_hieu)}|${khoa(c.so_hieu)}`;
        map.set(k, {
          loai_quan_he: loaiQh,
          tu: d.so_hieu,
          den: c.so_hieu,
          pham_vi: c.pham_vi || null,
          tu_ngay: c.tu_ngay || null,
          can_cu: c.can_cu || null,
        });
      }
    }
  }
  return map;
}

function gomDieuKhoanTheoId(dieuKhoanJson) {
  const vbSet = new Set();
  const vbOrder = [];
  const buckets = new Map();
  for (const vb of dieuKhoanJson?.nguyen_van_nguon_a || []) {
    const vbKey = khoa(vb.so_hieu);
    if (!vbSet.has(vbKey)) {
      vbSet.add(vbKey);
      vbOrder.push(vbKey);
    }
    for (const dk of vb.dieu_khoan || []) {
      if (!dk?.id) continue;
      if (!buckets.has(dk.id)) buckets.set(dk.id, []);
      buckets.get(dk.id).push({ so_hieu: vb.so_hieu, ...dk });
    }
  }
  const byId = new Map();
  for (const [id, items] of buckets.entries()) {
    const sorted = [...items].sort((a, b) =>
      `${a.trang_thai_dieu || 'NGUYEN_BAN'}:${a.van || ''}`.localeCompare(`${b.trang_thai_dieu || 'NGUYEN_BAN'}:${b.van || ''}`));
    const trangThaiKhac = [...new Set(sorted.map((x) => x.trang_thai_dieu || 'NGUYEN_BAN'))]
      .filter((s) => s !== 'NGUYEN_BAN');
    const lichSu = [];
    const seenLs = new Set();
    for (const it of sorted) {
      for (const h of Array.isArray(it.lich_su_tac_dong) ? it.lich_su_tac_dong : []) {
        const key = JSON.stringify(h);
        if (!seenLs.has(key)) { seenLs.add(key); lichSu.push(h); }
      }
    }
    byId.set(id, {
      id,
      so_hieu: sorted[0].so_hieu,
      dieu: sorted.find((x) => x.dieu !== undefined && x.dieu !== null)?.dieu ?? null,
      trang_thai_dieu: trangThaiKhac.length ? trangThaiKhac.sort().join('+') : 'NGUYEN_BAN',
      van: sorted.length === 1
        ? (sorted[0].van || null)
        : tinhVanTay(sorted.map((x) => ({ trang_thai_dieu: x.trang_thai_dieu || 'NGUYEN_BAN', van: x.van || null }))),
      lich_su_tac_dong: lichSu,
    });
  }
  return { vbSet, vbOrder, byId };
}

/** Kiểm tra bảo mật & ranh giới nội bộ của bảng thay đổi (Q2-Đ5). */
export function kiemTraBangThayDoi(doc) {
  const loi = [];
  if (!doc || typeof doc !== 'object') {
    return ['bang-thay-doi phải là object JSON hợp lệ.'];
  }
  if (doc.chuan_thay_doi !== CHUAN_THAY_DOI) {
    loi.push(`chuan_thay_doi phải là "${CHUAN_THAY_DOI}".`);
  }
  if (doc.lop_du_lieu !== LOP_DU_LIEU.LUAT) {
    loi.push(`lop_du_lieu phải là "${LOP_DU_LIEU.LUAT}".`);
  }
  if (!/^[0-9a-f]{64}$/.test(String(doc.van || ''))) {
    loi.push('Thiếu vân tay SHA-256 hợp lệ ở trường "van".');
  }
  const quetKhoaCam = (val, path) => {
    if (!val || typeof val !== 'object') return;
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i += 1) quetKhoaCam(val[i], `${path}[${i}]`);
      return;
    }
    for (const [k, v] of Object.entries(val)) {
      if (RE_KHOA_CAM_RANH_GIOI.test(k)) {
        loi.push(`Vi phạm ranh giới/bảo mật tại ${path}.${k}`);
      }
      if (v && typeof v === 'object') quetKhoaCam(v, `${path}.${k}`);
    }
  };
  quetKhoaCam(doc, 'root');
  return loi;
}

/**
 * Dựng gói `dist/bang-thay-doi.json` (`bang-thay-doi@1`) bằng so sánh tất định 2 bản chụp `dist/`.
 */
export function dungBangThayDoi({ prevSnapshot = null, curSnapshot, today = homNay() } = {}) {
  if (!curSnapshot?.registry) {
    throw new Error('dungBangThayDoi yêu cầu curSnapshot.registry hợp lệ.');
  }
  const tuPhienBan = prevSnapshot?.registry?.phien_ban || null;
  const denPhienBan = curSnapshot?.registry?.phien_ban || today;
  const ghiNguon = `Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0, bản ${today}).`;
  const mienTru = 'Thông tin pháp luật dùng để tra cứu tham khảo, không phải tư vấn pháp lý.';

  const dongGoi = (cheDo, payload) => {
    const tong =
      payload.van_ban_moi.length +
      payload.van_ban_go_bo.length +
      payload.doi_tinh_trang.length +
      payload.canh_quan_he_moi.length +
      payload.dieu_khoan_bi_sua.length +
      payload.pvtm_thay_doi.length +
      payload.fta_thay_doi.length +
      payload.thu_tuc_anh_huong.length +
      payload.ma_hs_anh_huong.length;
    const core = {
      phien_ban: today,
      luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
      chuan_thay_doi: CHUAN_THAY_DOI,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      giay_phep: 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/',
      ghi_nguon_chuan: ghiNguon,
      mien_tru: mienTru,
      che_do_so_sanh: cheDo,
      tu_phien_ban: tuPhienBan,
      den_phien_ban: denPhienBan,
      co_thay_doi: tong > 0,
      thong_ke: {
        van_ban_moi: payload.van_ban_moi.length,
        van_ban_go_bo: payload.van_ban_go_bo.length,
        doi_tinh_trang: payload.doi_tinh_trang.length,
        canh_quan_he_moi: payload.canh_quan_he_moi.length,
        dieu_khoan_bi_sua: payload.dieu_khoan_bi_sua.length,
        so_van_ban_bo_sung_dieu_khoan_nguon_a: payload.soVbBoSungDieuKhoan || 0,
        pvtm_thay_doi: payload.pvtm_thay_doi.length,
        fta_thay_doi: payload.fta_thay_doi.length,
        thu_tuc_anh_huong: payload.thu_tuc_anh_huong.length,
        ma_hs_anh_huong: payload.ma_hs_anh_huong.length,
      },
      van_ban_moi: payload.van_ban_moi,
      van_ban_go_bo: payload.van_ban_go_bo,
      doi_tinh_trang: payload.doi_tinh_trang,
      canh_quan_he_moi: payload.canh_quan_he_moi,
      dieu_khoan_bi_sua: payload.dieu_khoan_bi_sua,
      pvtm_thay_doi: payload.pvtm_thay_doi,
      fta_thay_doi: payload.fta_thay_doi,
      thu_tuc_anh_huong: payload.thu_tuc_anh_huong,
      ma_hs_anh_huong: payload.ma_hs_anh_huong,
    };
    return { ...core, van: tinhVanTay(core) };
  };

  if (!prevSnapshot?.registry) {
    return dongGoi('KHOI_TAO_KHONG_CO_BAN_TRUOC', {
      van_ban_moi: [],
      van_ban_go_bo: [],
      doi_tinh_trang: [],
      canh_quan_he_moi: [],
      dieu_khoan_bi_sua: [],
      soVbBoSungDieuKhoan: 0,
      pvtm_thay_doi: [],
      fta_thay_doi: [],
      thu_tuc_anh_huong: [],
      ma_hs_anh_huong: [],
    });
  }

  const idx = taoChiMucLienKet(prevSnapshot, curSnapshot);
  const prevVbMap = taoBanDoVanBan(prevSnapshot.registry);
  const curVbMap = taoBanDoVanBan(curSnapshot.registry);

  const hsAgg = new Map();
  const ttAgg = new Map();

  const ghiNhanHs = (maHs, { lyDo, soHieu = null, thuTucId = null, pvtmId = null }) => {
    if (!maHs) return;
    if (!hsAgg.has(maHs)) {
      hsAgg.set(maHs, {
        ma_hs: maHs,
        nut_bieu: nutBieuHs(maHs),
        ly_do: new Set(),
        van_ban: new Set(),
        thu_tuc_ids: new Set(),
        pvtm_ids: new Set(),
      });
    }
    const row = hsAgg.get(maHs);
    if (lyDo) row.ly_do.add(lyDo);
    if (soHieu) row.van_ban.add(soHieu);
    if (thuTucId) row.thu_tuc_ids.add(thuTucId);
    if (pvtmId) row.pvtm_ids.add(pvtmId);
  };

  const ghiNhanTt = (ttId, { lyDo, soHieu = null, maHsList = [] }) => {
    if (!ttId) return;
    if (!ttAgg.has(ttId)) {
      ttAgg.set(ttId, { id: ttId, ly_do: new Set(), van_ban: new Set(), ma_hs_lien_quan: new Set() });
    }
    const row = ttAgg.get(ttId);
    if (lyDo) row.ly_do.add(lyDo);
    if (soHieu) row.van_ban.add(soHieu);
    for (const hs of maHsList) row.ma_hs_lien_quan.add(hs);
  };

  const lanTruyenTheoVanBan = (soHieuList, lyDo) => {
    const hsList = tapMaHsCuaCacVanBan(soHieuList, idx);
    const ttList = tapThuTucCuaCacVanBan(soHieuList, idx);
    for (const maHs of hsList) {
      for (const sh of soHieuList) ghiNhanHs(maHs, { lyDo, soHieu: sh });
      for (const ttId of ttList) ghiNhanHs(maHs, { lyDo, thuTucId: ttId });
    }
    for (const ttId of ttList) {
      for (const sh of soHieuList) ghiNhanTt(ttId, { lyDo, soHieu: sh, maHsList: hsList });
    }
    return { hsList, ttList };
  };

  const vanBanMoi = [];
  for (const [k, cur] of curVbMap.entries()) {
    if (prevVbMap.has(k)) continue;
    const { hsList, ttList } = lanTruyenTheoVanBan([cur.so_hieu], 'VAN_BAN_MOI');
    vanBanMoi.push({
      id: cur.id || `vb:${cur.slug}`,
      slug: cur.slug,
      so_hieu: cur.so_hieu,
      loai: cur.loai || null,
      ten: cur.ten || null,
      hieu_luc_tu: cur.hieu_luc_tu || null,
      tinh_trang: cur.tinh_trang || 'CHUA_XAC_MINH',
      nhanh: Array.isArray(cur.nhanh) ? cur.nhanh : [],
      van: vanBanToiGian(cur, tinhVanMacDinhVb),
      ma_hs_lien_quan: hsList,
      thu_tuc_anh_huong: ttList,
    });
  }
  vanBanMoi.sort((a, b) => a.so_hieu.localeCompare(b.so_hieu));

  const vanBanGoBo = [];
  for (const [k, prev] of prevVbMap.entries()) {
    if (curVbMap.has(k)) continue;
    const { hsList, ttList } = lanTruyenTheoVanBan([prev.so_hieu], 'VAN_BAN_GO_BO');
    vanBanGoBo.push({
      id: prev.id || `vb:${prev.slug}`,
      slug: prev.slug,
      so_hieu: prev.so_hieu,
      tinh_trang_cu: prev.tinh_trang || null,
      ma_hs_anh_huong: hsList,
      thu_tuc_anh_huong: ttList,
    });
  }
  vanBanGoBo.sort((a, b) => a.so_hieu.localeCompare(b.so_hieu));

  const doiTinhTrang = [];
  for (const [k, cur] of curVbMap.entries()) {
    const prev = prevVbMap.get(k);
    if (!prev) continue;
    const ttChanged = prev.tinh_trang !== cur.tinh_trang || (prev.het_hieu_luc_tu || null) !== (cur.het_hieu_luc_tu || null);
    if (!ttChanged) continue;
    const { hsList, ttList } = lanTruyenTheoVanBan([cur.so_hieu], 'DOI_TINH_TRANG');
    doiTinhTrang.push({
      id: cur.id || `vb:${cur.slug}`,
      slug: cur.slug,
      so_hieu: cur.so_hieu,
      ten: cur.ten || null,
      trang_thai_cu: prev.tinh_trang || null,
      trang_thai_moi: cur.tinh_trang || null,
      ngay_moc: cur.het_hieu_luc_tu || cur.hieu_luc_tu || today,
      thay_the_boi: danhSachIdQuanHeNguoc(cur, 'bi_thay_the_boi'),
      bai_bo_boi: danhSachIdQuanHeNguoc(cur, 'bi_bai_bo_boi'),
      sua_doi_boi: danhSachIdQuanHeNguoc(cur, 'bi_sua_doi_boi'),
      tam_ngung_boi: danhSachIdQuanHeNguoc(cur, 'bi_tam_ngung_boi'),
      van_cu: vanBanToiGian(prev, tinhVanMacDinhVb),
      van_moi: vanBanToiGian(cur, tinhVanMacDinhVb),
      ma_hs_anh_huong: hsList,
      thu_tuc_anh_huong: ttList,
    });
  }
  doiTinhTrang.sort((a, b) => a.so_hieu.localeCompare(b.so_hieu));

  const prevCanh = taoBanDoCanhQuanHe(prevSnapshot.registry);
  const curCanh = taoBanDoCanhQuanHe(curSnapshot.registry);
  const canhQuanHeMoi = [];
  for (const [k, c] of curCanh.entries()) {
    if (prevCanh.has(k)) continue;
    const { hsList, ttList } = lanTruyenTheoVanBan([c.tu, c.den], 'CANH_QUAN_HE_MOI');
    canhQuanHeMoi.push({
      ...c,
      ma_hs_anh_huong: hsList,
      thu_tuc_anh_huong: ttList,
    });
  }
  canhQuanHeMoi.sort((a, b) => `${a.loai_quan_he}:${a.tu}:${a.den}`.localeCompare(`${b.loai_quan_he}:${b.tu}:${b.den}`));

  const prevGrouped = gomDieuKhoanTheoId(prevSnapshot.dieuKhoan);
  const curGrouped = gomDieuKhoanTheoId(curSnapshot.dieuKhoan);

  const dieuKhoanBiSua = [];
  let soVbBoSungDieuKhoan = 0;
  for (const vbKey of curGrouped.vbOrder) {
    if (prevVbMap.has(vbKey) && !prevGrouped.vbSet.has(vbKey)) {
      soVbBoSungDieuKhoan += 1;
    }
  }

  for (const dk of curGrouped.byId.values()) {
    const vbKey = khoa(dk.so_hieu);
    const laVbCu = prevVbMap.has(vbKey);
    const daCoDkTruoc = prevGrouped.vbSet.has(vbKey);
    const prevDk = prevGrouped.byId.get(dk.id);
    let loaiBienDong = null;
    if (prevDk) {
      if (prevDk.trang_thai_dieu !== dk.trang_thai_dieu) {
        loaiBienDong = 'TRANG_THAI_DIEU_DOI';
      } else if (prevDk.van !== dk.van) {
        loaiBienDong = 'NOI_DUNG_DOI';
      }
    } else if (daCoDkTruoc) {
      loaiBienDong = 'DIEU_MOI';
    } else if (laVbCu && dk.trang_thai_dieu !== 'NGUYEN_BAN') {
      loaiBienDong = 'TRANG_THAI_DIEU_DOI';
    }
    if (!loaiBienDong) continue;

    const hist = Array.isArray(dk.lich_su_tac_dong) ? dk.lich_su_tac_dong : [];
    const tacDongMoi = hist.length ? hist[hist.length - 1] : null;
    const hsList = tapMaHsCuaCacVanBan([dk.so_hieu, tacDongMoi?.so_hieu_nguon].filter(Boolean), idx);
    const ttSet = new Set([
      ...(idx.dieuIdToThuTuc.get(dk.id) || []),
      ...tapThuTucCuaCacVanBan([dk.so_hieu], idx),
    ]);
    const ttList = [...ttSet].sort();
    for (const maHs of hsList) {
      ghiNhanHs(maHs, { lyDo: 'SUA_DOI_DIEU', soHieu: dk.so_hieu });
      for (const ttId of ttList) ghiNhanHs(maHs, { lyDo: 'SUA_DOI_DIEU', thuTucId: ttId });
    }
    for (const ttId of ttList) {
      ghiNhanTt(ttId, { lyDo: 'SUA_DOI_DIEU', soHieu: dk.so_hieu, maHsList: hsList });
    }
    dieuKhoanBiSua.push({
      id: dk.id,
      so_hieu: dk.so_hieu,
      dieu: dk.dieu ?? null,
      loai_bien_dong: loaiBienDong,
      trang_thai_dieu_cu: prevDk?.trang_thai_dieu || null,
      trang_thai_dieu: dk.trang_thai_dieu || 'NGUYEN_BAN',
      van_ban_tac_dong: tacDongMoi?.so_hieu_nguon || null,
      van_cu: prevDk?.van || null,
      van_moi: dk.van || null,
      ma_hs_anh_huong: hsList,
      thu_tuc_anh_huong: ttList,
    });
  }
  for (const [id, prevDk] of prevGrouped.byId.entries()) {
    if (curGrouped.byId.has(id)) continue;
    const hsList = tapMaHsCuaCacVanBan([prevDk.so_hieu], idx);
    const ttList = [...new Set([
      ...(idx.dieuIdToThuTuc.get(id) || []),
      ...tapThuTucCuaCacVanBan([prevDk.so_hieu], idx),
    ])].sort();
    for (const maHs of hsList) {
      ghiNhanHs(maHs, { lyDo: 'DIEU_GO_BO', soHieu: prevDk.so_hieu });
      for (const ttId of ttList) ghiNhanHs(maHs, { lyDo: 'DIEU_GO_BO', thuTucId: ttId });
    }
    for (const ttId of ttList) ghiNhanTt(ttId, { lyDo: 'DIEU_GO_BO', soHieu: prevDk.so_hieu, maHsList: hsList });
    dieuKhoanBiSua.push({
      id,
      so_hieu: prevDk.so_hieu,
      dieu: prevDk.dieu ?? null,
      loai_bien_dong: 'DIEU_GO_BO',
      trang_thai_dieu_cu: prevDk.trang_thai_dieu || 'NGUYEN_BAN',
      trang_thai_dieu: null,
      van_ban_tac_dong: null,
      van_cu: prevDk.van || null,
      van_moi: null,
      ma_hs_anh_huong: hsList,
      thu_tuc_anh_huong: ttList,
    });
  }
  dieuKhoanBiSua.sort((a, b) => a.id.localeCompare(b.id));

  const prevHsMap = prevSnapshot.hsIndexTheoMa?.ma || {};
  const curHsMap = curSnapshot.hsIndexTheoMa?.ma || {};
  for (const maHs of new Set([...Object.keys(prevHsMap), ...Object.keys(curHsMap)])) {
    const cuTap = tapCanhHsChuoi(prevHsMap[maHs]);
    const moiTap = tapCanhHsChuoi(curHsMap[maHs]);
    if (mangGiongNhau(cuTap, moiTap)) continue;
    const soHieuLienQuan = [...new Set([
      ...(prevHsMap[maHs] || []).map((e) => e.so_hieu),
      ...(curHsMap[maHs] || []).map((e) => e.so_hieu),
    ].filter(Boolean))];
    for (const sh of soHieuLienQuan) ghiNhanHs(maHs, { lyDo: 'DANH_MUC_HS_DOI', soHieu: sh });
    if (!soHieuLienQuan.length) ghiNhanHs(maHs, { lyDo: 'DANH_MUC_HS_DOI' });
  }

  const prevTtMap = new Map((prevSnapshot.thuTuc?.thu_tuc || []).map((x) => [x.id, x]));
  const curTtMap = new Map((curSnapshot.thuTuc?.thu_tuc || []).map((x) => [x.id, x]));
  for (const ttId of new Set([...prevTtMap.keys(), ...curTtMap.keys()])) {
    const cu = prevTtMap.get(ttId);
    const moi = curTtMap.get(ttId);
    if (cu && moi && cu.van === moi.van) continue;
    const target = moi || cu;
    const hsList = [...(idx.thuTucToHs.get(ttId) || [])].sort();
    const shList = trichVanBanChuDao(target);
    for (const sh of shList) ghiNhanTt(ttId, { lyDo: 'THU_TUC_CAP_NHAT', soHieu: sh, maHsList: hsList });
    if (!shList.length) ghiNhanTt(ttId, { lyDo: 'THU_TUC_CAP_NHAT', maHsList: hsList });
    for (const maHs of hsList) {
      ghiNhanHs(maHs, { lyDo: 'THU_TUC_CAP_NHAT', thuTucId: ttId });
    }
  }

  const prevPvMap = new Map((prevSnapshot.pvtm?.vu_viec || []).map((x) => [x.id, x]));
  const curPvMap = new Map((curSnapshot.pvtm?.vu_viec || []).map((x) => [x.id, x]));
  const pvtmThayDoi = [];
  for (const pvId of new Set([...prevPvMap.keys(), ...curPvMap.keys()])) {
    const cu = prevPvMap.get(pvId);
    const moi = curPvMap.get(pvId);
    if (cu && moi && cu.van === moi.van) continue;
    const ref = moi || cu;
    const loaiBienDong = !cu ? 'PVTM_MOI' : !moi ? 'PVTM_GO_BO' : 'PVTM_CAP_NHAT';
    const dsMaHs = [...new Set([...(cu?.ma_hs || []), ...(moi?.ma_hs || [])])].sort();
    for (const maHs of dsMaHs) {
      ghiNhanHs(maHs, { lyDo: 'PVTM_DOI', pvtmId: pvId });
    }
    const dsVanBan = [...new Set([
      ...(Array.isArray(cu?.van_ban) ? cu.van_ban : (cu?.so_hieu ? [cu.so_hieu] : [])),
      ...(Array.isArray(moi?.van_ban) ? moi.van_ban : (moi?.so_hieu ? [moi.so_hieu] : [])),
    ])].sort();
    pvtmThayDoi.push({
      id: pvId,
      ma_vu_viec: ref.ma_vu_viec,
      loai_bien_dong: loaiBienDong,
      trang_thai_cu: cu?.trang_thai || null,
      trang_thai_moi: moi?.trang_thai || null,
      van_ban: dsVanBan,
      ma_hs: dsMaHs,
      van_cu: cu?.van || null,
      van_moi: moi?.van || null,
    });
  }
  pvtmThayDoi.sort((a, b) => a.id.localeCompare(b.id));

  const prevFtaMap = new Map((prevSnapshot.xuatXuFta?.hiep_dinh || []).map((x) => [x.id, x]));
  const curFtaMap = new Map((curSnapshot.xuatXuFta?.hiep_dinh || []).map((x) => [x.id, x]));
  const ftaThayDoi = [];
  for (const ftaId of new Set([...prevFtaMap.keys(), ...curFtaMap.keys()])) {
    const cu = prevFtaMap.get(ftaId);
    const moi = curFtaMap.get(ftaId);
    if (cu && moi && cu.van === moi.van) continue;
    const ref = moi || cu;
    const dsVanBanFta = [...new Set([
      ...(Array.isArray(cu?.van_ban) ? cu.van_ban : (cu?.so_hieu ? [cu.so_hieu] : [])),
      ...(Array.isArray(moi?.van_ban) ? moi.van_ban : (moi?.so_hieu ? [moi.so_hieu] : [])),
    ])].sort();
    ftaThayDoi.push({
      id: ftaId,
      ma_fta: ref.ma_fta,
      loai_bien_dong: !cu ? 'FTA_MOI' : !moi ? 'FTA_GO_BO' : 'FTA_CAP_NHAT',
      van_ban: dsVanBanFta,
      van_cu: cu?.van || null,
      van_moi: moi?.van || null,
    });
  }
  ftaThayDoi.sort((a, b) => a.id.localeCompare(b.id));

  const thuTucAnhHuong = [...ttAgg.values()]
    .map((x) => {
      const ref = curTtMap.get(x.id) || prevTtMap.get(x.id);
      return {
        id: x.id,
        ma_thu_tuc: ref?.ma_thu_tuc || null,
        ten_thu_tuc: ref?.ten_thu_tuc || null,
        bo_quan_ly: ref?.bo_quan_ly || null,
        ly_do: [...x.ly_do].sort(),
        van_ban: [...x.van_ban].sort(),
        ma_hs_lien_quan: [...x.ma_hs_lien_quan].sort(),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  const maHsAnhHuong = [...hsAgg.values()]
    .map((x) => ({
      ma_hs: x.ma_hs,
      nut_bieu: x.nut_bieu,
      ly_do: [...x.ly_do].sort(),
      van_ban: [...x.van_ban].sort(),
      thu_tuc_ids: [...x.thu_tuc_ids].sort(),
      pvtm_ids: [...x.pvtm_ids].sort(),
    }))
    .sort((a, b) => a.ma_hs.localeCompare(b.ma_hs));

  const out = dongGoi('SO_SANH_BAN_CHUP', {
    van_ban_moi: vanBanMoi,
    van_ban_go_bo: vanBanGoBo,
    doi_tinh_trang: doiTinhTrang,
    canh_quan_he_moi: canhQuanHeMoi,
    dieu_khoan_bi_sua: dieuKhoanBiSua,
    soVbBoSungDieuKhoan,
    pvtm_thay_doi: pvtmThayDoi,
    fta_thay_doi: ftaThayDoi,
    thu_tuc_anh_huong: thuTucAnhHuong,
    ma_hs_anh_huong: maHsAnhHuong,
  });

  const loiNoiBo = kiemTraBangThayDoi(out);
  if (loiNoiBo.length) {
    throw new Error(`Bang thay doi khong hop le: ${loiNoiBo.join('; ')}`);
  }
  return out;
}

function khopTienToHs(hsA, hsB) {
  return hsA === hsB || hsA.startsWith(hsB) || hsB.startsWith(hsA);
}

/** Lọc bảng thay đổi theo `ma_hs` (tiền tố 4/6/8 số), `so_hieu`, `loai_bien_dong` cho MCP & CLI. */
export function locBangThayDoi(bangThayDoi, { ma_hs, so_hieu, loai_bien_dong, limit = 25 } = {}) {
  const maChuan = ma_hs ? String(ma_hs).replace(/[\s.]/g, '').trim() : null;
  if (maChuan !== null && !/^\d{4,8}$/.test(maChuan)) {
    return { loi: `Mã HS không hợp lệ (cần 4 đến 8 chữ số): "${ma_hs}".` };
  }
  const keySoHieu = so_hieu ? khoa(so_hieu) : null;
  const loaiLoc = loai_bien_dong ? String(loai_bien_dong).trim().toUpperCase() : null;
  const lim = Math.min(100, Math.max(1, Number(limit) || 25));

  const khopHsTrongMang = (arr) => !maChuan || (Array.isArray(arr) && arr.some((h) => khopTienToHs(maChuan, String(h))));
  const khopSoHieuTrongMang = (arr) => !keySoHieu || (Array.isArray(arr) && arr.some((sh) => khoa(sh) === keySoHieu));

  const vanBanMoi = (bangThayDoi?.van_ban_moi || [])
    .filter((x) => (!keySoHieu || khoa(x.so_hieu) === keySoHieu) && khopHsTrongMang(x.ma_hs_lien_quan) && (!loaiLoc || loaiLoc === 'VAN_BAN_MOI'))
    .slice(0, lim);

  const vanBanGoBo = (bangThayDoi?.van_ban_go_bo || [])
    .filter((x) => (!keySoHieu || khoa(x.so_hieu) === keySoHieu) && khopHsTrongMang(x.ma_hs_anh_huong) && (!loaiLoc || loaiLoc === 'VAN_BAN_GO_BO'))
    .slice(0, lim);

  const doiTinhTrang = (bangThayDoi?.doi_tinh_trang || [])
    .filter((x) => (
      !keySoHieu
      || khoa(x.so_hieu) === keySoHieu
      || khopSoHieuTrongMang(x.thay_the_boi)
      || khopSoHieuTrongMang(x.bai_bo_boi)
      || khopSoHieuTrongMang(x.sua_doi_boi)
      || khopSoHieuTrongMang(x.tam_ngung_boi)
    ) && khopHsTrongMang(x.ma_hs_anh_huong) && (!loaiLoc || loaiLoc === 'DOI_TINH_TRANG'))
    .slice(0, lim);

  const canhQuanHeMoi = (bangThayDoi?.canh_quan_he_moi || [])
    .filter((x) => (!keySoHieu || khoa(x.tu) === keySoHieu || khoa(x.den) === keySoHieu) && khopHsTrongMang(x.ma_hs_anh_huong) && (!loaiLoc || loaiLoc === 'CANH_QUAN_HE_MOI'))
    .slice(0, lim);

  const dieuKhoanBiSua = (bangThayDoi?.dieu_khoan_bi_sua || [])
    .filter((x) => (!keySoHieu || khoa(x.so_hieu) === keySoHieu || (x.van_ban_tac_dong && khoa(x.van_ban_tac_dong) === keySoHieu)) && khopHsTrongMang(x.ma_hs_anh_huong) && (!loaiLoc || loaiLoc === 'SUA_DOI_DIEU' || loaiLoc === x.loai_bien_dong))
    .slice(0, lim);

  const maHsAnhHuong = (bangThayDoi?.ma_hs_anh_huong || [])
    .filter((x) => (!maChuan || khopTienToHs(maChuan, x.ma_hs)) && (!keySoHieu || khopSoHieuTrongMang(x.van_ban)) && (!loaiLoc || (x.ly_do || []).includes(loaiLoc)))
    .slice(0, lim);

  const thuTucAnhHuong = (bangThayDoi?.thu_tuc_anh_huong || [])
    .filter((x) => (!keySoHieu || khopSoHieuTrongMang(x.van_ban)) && khopHsTrongMang(x.ma_hs_lien_quan) && (!loaiLoc || (x.ly_do || []).includes(loaiLoc)))
    .slice(0, lim);

  const pvtmThayDoi = (bangThayDoi?.pvtm_thay_doi || [])
    .filter((x) => (!keySoHieu || khopSoHieuTrongMang(x.van_ban)) && khopHsTrongMang(x.ma_hs) && (!loaiLoc || loaiLoc === 'PVTM_DOI' || loaiLoc === x.loai_bien_dong))
    .slice(0, lim);

  const ftaThayDoi = (bangThayDoi?.fta_thay_doi || [])
    .filter((x) => (!keySoHieu || khopSoHieuTrongMang(x.van_ban)) && (!maChuan || khopHsTrongMang(x.ma_hs_anh_huong)) && (!loaiLoc || loaiLoc === 'FTA_DOI' || loaiLoc === x.loai_bien_dong))
    .slice(0, lim);

  return {
    phien_ban: bangThayDoi?.phien_ban || bangThayDoi?.den_phien_ban || null,
    chuan_thay_doi: bangThayDoi?.chuan_thay_doi || CHUAN_THAY_DOI,
    luoc_do_phien_ban: bangThayDoi?.luoc_do_phien_ban || LUOC_DO_PHIEN_BAN,
    che_do_so_sanh: bangThayDoi?.che_do_so_sanh || null,
    tu_phien_ban: bangThayDoi?.tu_phien_ban || null,
    den_phien_ban: bangThayDoi?.den_phien_ban || null,
    co_thay_doi: Boolean(bangThayDoi?.co_thay_doi),
    bo_loc: {
      ...(maChuan ? { ma_hs: maChuan } : {}),
      ...(so_hieu ? { so_hieu } : {}),
      ...(loaiLoc ? { loai_bien_dong: loaiLoc } : {}),
      limit: lim,
    },
    thong_ke: {
      van_ban_moi: vanBanMoi.length,
      van_ban_go_bo: vanBanGoBo.length,
      doi_tinh_trang: doiTinhTrang.length,
      canh_quan_he_moi: canhQuanHeMoi.length,
      dieu_khoan_bi_sua: dieuKhoanBiSua.length,
      pvtm_thay_doi: pvtmThayDoi.length,
      fta_thay_doi: ftaThayDoi.length,
      thu_tuc_anh_huong: thuTucAnhHuong.length,
      ma_hs_anh_huong: maHsAnhHuong.length,
    },
    van_ban_moi: vanBanMoi,
    van_ban_go_bo: vanBanGoBo,
    doi_tinh_trang: doiTinhTrang,
    canh_quan_he_moi: canhQuanHeMoi,
    dieu_khoan_bi_sua: dieuKhoanBiSua,
    ma_hs_anh_huong: maHsAnhHuong,
    thu_tuc_anh_huong: thuTucAnhHuong,
    pvtm_thay_doi: pvtmThayDoi,
    fta_thay_doi: ftaThayDoi,
    ghi_nguon: bangThayDoi?.ghi_nguon_chuan || '',
    mien_tru: bangThayDoi?.mien_tru || '',
  };
}

/** Xuất tóm tắt Markdown gọn cho `bang-thay-doi@1`. */
export function dinhDangMarkdownBangThayDoi(btd) {
  const tk = btd?.thong_ke || {};
  const lines = [
    `# Bảng thay đổi pháp luật (\`${btd?.chuan_thay_doi || CHUAN_THAY_DOI}\`)`,
    '',
    `- **Mốc so sánh:** \`${btd?.tu_phien_ban || 'Chưa có bản trước'}\` → \`${btd?.den_phien_ban || btd?.phien_ban || 'hiện hành'}\` (\`${btd?.che_do_so_sanh || 'TRUC_TIEP'}\`)`,
    `- **Có biến động:** \`${Boolean(btd?.co_thay_doi)}\` | VB mới: **${tk.van_ban_moi || 0}** | Gỡ bỏ: **${tk.van_ban_go_bo || 0}** | Đổi tình trạng: **${tk.doi_tinh_trang || 0}** | Cạnh mới: **${tk.canh_quan_he_moi || 0}** | Điều sửa: **${tk.dieu_khoan_bi_sua || 0}** | PVTM: **${tk.pvtm_thay_doi || 0}** | FTA: **${tk.fta_thay_doi || 0}** | Thủ tục: **${tk.thu_tuc_anh_huong || 0}** | Mã HS: **${tk.ma_hs_anh_huong || 0}**`,
  ];
  if (btd?.van_ban_moi?.length) {
    lines.push('', '## Văn bản mới');
    for (const v of btd.van_ban_moi.slice(0, 20)) {
      lines.push(`- **${v.so_hieu}** [${v.tinh_trang || '?'}] (hiệu lực: \`${v.hieu_luc_tu || '—'}\`, HS: ${(v.ma_hs_lien_quan || []).length})`);
    }
  }
  if (btd?.van_ban_go_bo?.length) {
    lines.push('', '## Văn bản gỡ bỏ khỏi bản chụp');
    for (const v of btd.van_ban_go_bo.slice(0, 20)) {
      lines.push(`- **${v.so_hieu}** (HS từng liên quan: ${(v.ma_hs_anh_huong || []).length})`);
    }
  }
  if (btd?.doi_tinh_trang?.length) {
    lines.push('', '## Văn bản đổi tình trạng');
    for (const d of btd.doi_tinh_trang.slice(0, 20)) {
      lines.push(`- **${d.so_hieu}**: \`${d.trang_thai_cu}\` → \`${d.trang_thai_moi}\` (mốc \`${d.ngay_moc}\`, HS: ${(d.ma_hs_anh_huong || []).length})`);
    }
  }
  if (btd?.canh_quan_he_moi?.length) {
    lines.push('', '## Cạnh quan hệ mới');
    for (const c of btd.canh_quan_he_moi.slice(0, 20)) {
      lines.push(`- **${c.tu}** —[${c.loai_quan_he}]→ **${c.den}** (HS: ${(c.ma_hs_anh_huong || []).length})`);
    }
  }
  if (btd?.dieu_khoan_bi_sua?.length) {
    lines.push('', '## Điều khoản thay đổi');
    for (const dk of btd.dieu_khoan_bi_sua.slice(0, 20)) {
      lines.push(`- \`${dk.id}\` (${dk.so_hieu} · \`${dk.loai_bien_dong}\` · \`${dk.trang_thai_dieu || 'NGUYEN_BAN'}\`)`);
    }
  }
  if (btd?.pvtm_thay_doi?.length) {
    lines.push('', '## Biến động Phòng vệ thương mại');
    for (const p of btd.pvtm_thay_doi.slice(0, 20)) {
      lines.push(`- **${p.ma_vu_viec || p.id}** (\`${p.loai_bien_dong}\`: \`${p.trang_thai_cu || '—'}\` → \`${p.trang_thai_moi || '—'}\`)`);
    }
  }
  if (btd?.fta_thay_doi?.length) {
    lines.push('', '## Biến động Hiệp định FTA');
    for (const f of btd.fta_thay_doi.slice(0, 20)) {
      lines.push(`- **${f.ma_fta || f.id}** (\`${f.loai_bien_dong}\`)`);
    }
  }
  if (btd?.thu_tuc_anh_huong?.length) {
    lines.push('', '## Thủ tục chuyên ngành chịu ảnh hưởng');
    for (const tt of btd.thu_tuc_anh_huong.slice(0, 20)) {
      lines.push(`- \`${tt.id}\` — ${tt.ten_thu_tuc || ''} (${(tt.ly_do || []).join(', ')})`);
    }
  }
  if (btd?.ma_hs_anh_huong?.length) {
    lines.push('', '## Mã HS bị ảnh hưởng');
    for (const h of btd.ma_hs_anh_huong.slice(0, 20)) {
      lines.push(`- \`${h.ma_hs}\` (${(h.ly_do || []).join(', ')}): ${(h.van_ban || []).join(', ')}`);
    }
  }
  return lines.join('\n') + '\n';
}

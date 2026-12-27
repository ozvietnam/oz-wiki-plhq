// Đồ thị Thuộc tính Pháp lý Lưỡng Thời Gian (Bi-Temporal Legal Property Graph — do-thi-plhq@1).
// Tuân thủ thứ bậc bằng chứng ADR-0002 (BAC_1_CONG_BO / BAC_2_TAT_DINH / BAC_3_BO_TRO) và ranh giới sắt với hs-code-api.
import {
  chuanCanh,
  dungDoThi,
  homNay,
  khoa,
  LUOC_DO_PHIEN_BAN,
  ROOT,
} from './registry.mjs';
import { dungChiMuc, dungChiMucTheoMa } from './danh-muc.mjs';
import { docDieuKhoanDayDu, dungDieuKhoan } from './dieu-khoan-dist.mjs';
import { chuanHoaTaiNgay } from './hieu-luc-theo-ngay.mjs';
import { dungPhongVeThuongMai } from './phong-ve-thuong-mai.mjs';
import { chuanHoaMaDieu, napSuaDoiDieu } from './sua-doi-dieu.mjs';
import { dungThuTucChuyenNganh } from './thu-tuc-chuyen-nganh.mjs';
import { idDieuKhoan, LOP_DU_LIEU, nutBieuHs, tinhVanTay } from './van-tay.mjs';
import { xacDinhPhamViApDungVanBan } from './adapters/norm-graph-sqlite-adapter.mjs';
import { CHU_THE_TUAN_THU_PLHQ } from './thuc-the-plhq.mjs';
import { dungWikiDist } from './wiki-dist.mjs';
import { dungXuatXuFta } from './xuat-xu-fta.mjs';

export const CHUAN_DO_THI = 'do-thi-plhq@1';
export const GIAY_PHEP = 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/';
export const MIEN_TRU = 'Tham khảo, không phải tư vấn pháp lý. Xem và đối chiếu văn bản gốc nguồn bậc A trước khi áp dụng.';

export const BAC_CHUNG_CU = Object.freeze({
  BAC_1_CONG_BO: 'BAC_1_CONG_BO',
  BAC_2_TAT_DINH: 'BAC_2_TAT_DINH',
  BAC_3_BO_TRO: 'BAC_3_BO_TRO',
});

export const LOAI_DINH_DO_THI = Object.freeze([
  'VAN_BAN',
  'DIEU_KHOAN',
  'THU_TUC',
  'FTA',
  'QUY_TAC_CO',
  'PVTM',
  'NHOM_HS',
  'TRANG_WIKI',
  'CHU_THE_TUAN_THU',
]);

export const LOAI_CANH_DO_THI = Object.freeze([
  // BAC_1_CONG_BO — cấp văn bản
  'THAY_THE',
  'SUA_DOI',
  'BAI_BO',
  'TAM_NGUNG',
  'HOP_NHAT',
  'HUONG_DAN',
  // BAC_1_CONG_BO — sửa đổi cấp điều
  'SUA_DOI_DIEU',
  'BO_SUNG_DIEU',
  'BAI_BO_DIEU',
  'THAY_THE_CUM_TU',
  'TAM_NGUNG_DIEU',
  // BAC_1_CONG_BO — thủ tục, xuất xứ FTA, PVTM, danh mục nhóm HS 4 số
  'QUY_DINH_THU_TUC',
  'MIEN_TRU_THU_TUC',
  'VAN_BAN_FTA',
  'QUY_TAC_THAM_DINH_CO',
  'AP_BIEN_PHAP_PVTM',
  'CHINH_SACH_NHOM_HS',
  // BAC_2_TAT_DINH — dẫn chiếu điều khoản & thực thể tuân thủ
  'DAN_CHIEU_DIEU',
  'AP_DUNG_CHO',
  'NGUONG_HINH_SU_CUA',
  // BAC_3_BO_TRO — trang wiki dẫn nguồn
  'WIKI_DAN_NGUON',
]);

export const LOAI_CANH_MENH_DE_V2 = Object.freeze([
  'NGOAI_LE_CUA',
  'KHAC_PHUC_CHO',
  'THAY_THE_QUY_PHAM',
]);

const LOAI_DINH_SET = new Set(LOAI_DINH_DO_THI);
const LOAI_CANH_SET = new Set(LOAI_CANH_DO_THI);
const BAC_CHUNG_CU_SET = new Set(Object.values(BAC_CHUNG_CU));

const MAP_QH_VAN_BAN = Object.freeze({
  thay_the: 'THAY_THE',
  sua_doi: 'SUA_DOI',
  bai_bo: 'BAI_BO',
  tam_ngung: 'TAM_NGUNG',
  hop_nhat: 'HOP_NHAT',
  huong_dan: 'HUONG_DAN',
});

const MAP_LOAI_SUA_DOI_DIEU = Object.freeze({
  SUA_DOI: 'SUA_DOI_DIEU',
  BO_SUNG: 'BO_SUNG_DIEU',
  BAI_BO: 'BAI_BO_DIEU',
  THAY_THE_CUM_TU: 'THAY_THE_CUM_TU',
  TAM_NGUNG: 'TAM_NGUNG_DIEU',
});

const RE_NGAY_ISO = /^\d{4}-\d{2}-\d{2}$/;
const RE_SHA256 = /^[0-9a-f]{64}$/;
const RE_ID_DIEU_PARSE = /^vb:([a-z0-9-]+):d:([0-9a-z]+)(?::k:([^:\s]+))?(?::dm:([^:\s]+))?(?::p:([^:\s]+))?$/;
const RE_CO_SO_HIEU_TRONG_DOAN = /\b\d{1,4}\/(?:\d{4}\/)?[A-ZĐa-z]{2,}[A-ZĐa-z0-9-]*\b/u;
const RE_LOAI_VB_HOAC_TU_QUY_CHIEU_GIUA = /(?<![\p{L}\p{N}])(?:Luật|Bộ\s+luật|Pháp\s+lệnh|Nghị\s+quyết|Nghị\s+định|Thông\s+tư|Quyết\s+định|Công\s+văn|Hiến\s+pháp|Hiệp\s+định|này|trên|đó)(?![\p{L}\p{N}])/iu;

// Quét tất định cụm dẫn chiếu rõ "Điều X ... Nghị định/Thông tư/Luật/Quyết định/Nghị quyết [số] Y"
const RE_DAN_CHIEU_DIEU = /(?:(?:[Đđ]iểm\s+[a-zđ0-9]+\s+)?(?:[Kk]hoản\s+\d+[a-z]?\s+)?)?(?<![\p{L}\p{N}])[Đđ]iều\s+(\d+[a-z]?)(?![\p{L}\p{N}])([^.;:“”"\n]{0,90}?)(?<![\p{L}\p{N}])(?:Luật|Bộ\s+luật|Pháp\s+lệnh|Nghị\s+quyết|Nghị\s+định|Thông\s+tư(?:\s+liên\s+tịch)?|Quyết\s+định)(?:\s+[^.;:“”"\n0-9]{1,50}?)?(?:\s+số)?\s+(\d{1,4}\/(?:\d{4}\/)?[A-ZĐa-z0-9-]+)(?![\p{L}\p{N}])/gu;

const CACHE_CHI_MUC = new WeakMap();
const CACHE_NOI_DUNG_NGUON_THEO_ROOT = new Map();

function chuanNgay(val) {
  if (!val || typeof val !== 'string') return null;
  const s = val.trim();
  return RE_NGAY_ISO.test(s) ? s : null;
}

function trichDanhSachDieuTrongCum(text) {
  const out = [];
  const seen = new Set();
  for (const m of String(text || '').matchAll(/(?<![\p{L}\p{N}])[Đđ]iều\s+(\d+[a-z]?)(?![\p{L}\p{N}])/gu)) {
    const code = chuanHoaMaDieu(m[1]);
    if (code && !seen.has(code)) {
      seen.add(code);
      out.push(code);
    }
  }
  return out;
}

/**
 * Quét tất định một điều khoản nguồn A để rút các cạnh `DAN_CHIEU_DIEU` có ghim `vi_tri_byte` và `trich_dan`.
 * Chặn triệt để trường hợp xen giữa bởi tên loại văn bản khác hoặc từ tự quy chiếu ("Thông tư này", "Nghị định trên"...).
 */
export function trichDanChieuDieuTuNoiDung(noiDung, kSelf, so) {
  const text = String(noiDung || '');
  if (text.length < 15) return [];
  const ketQua = [];
  RE_DAN_CHIEU_DIEU.lastIndex = 0;
  let m;
  while ((m = RE_DAN_CHIEU_DIEU.exec(text)) !== null) {
    const middleBeforeDocType = m[2] || '';
    // Không nhảy qua số hiệu văn bản khác, tên loại văn bản khác hoặc từ tự quy chiếu ("này", "trên", "đó");
    // lùi lastIndex về ngay sau mã Điều đầu tiên để vẫn bắt đúng cụm "và Điều 8 Nghị định 08/2015/NĐ-CP" đứng sau!
    if (
      RE_CO_SO_HIEU_TRONG_DOAN.test(middleBeforeDocType)
      || RE_LOAI_VB_HOAC_TU_QUY_CHIEU_GIUA.test(middleBeforeDocType)
    ) {
      const firstDieuRel = m[0].indexOf(m[1]);
      RE_DAN_CHIEU_DIEU.lastIndex = m.index + (firstDieuRel >= 0 ? firstDieuRel + m[1].length : 1);
      continue;
    }

    const rawSh = m[3];
    const kTarget = khoa(rawSh);
    if (!kTarget || kTarget === kSelf) continue;
    const docTarget = so?.theoKhoa?.get(kTarget)?.[0];
    if (!docTarget) continue;

    const start = m.index;
    const end = m.index + m[0].length;
    const trichDan = text.slice(start, end);
    const dieuCodes = trichDanhSachDieuTrongCum(trichDan);
    for (const dCode of dieuCodes) {
      ketQua.push({
        docTarget,
        dieuTarget: dCode,
        idDich: idDieuKhoan(docTarget._slug, dCode),
        vi_tri_byte: [start, end],
        trich_dan: trichDan,
      });
    }
  }
  return ketQua;
}

/**
 * Dựng Đồ thị Thuộc tính Lưỡng Thời Gian (`do-thi-plhq@1`).
 */
export function dungDoThiPlhq(so, root = ROOT, today = homNay(), bundles = {}) {
  const { nguoc } = dungDoThi(so);
  const bySlug = new Map((so?.vanBan || []).map((d) => [d._slug, d]));

  const suaDoi = bundles.suaDoiDieu || bundles.sua_doi_dieu || napSuaDoiDieu(root);
  const thuTuc = bundles.thuTuc || bundles.thu_tuc || dungThuTucChuyenNganh(so, root, today);
  const xuatXuFta = bundles.xuatXuFta || bundles.xuat_xu_fta || dungXuatXuFta(so, root, today);
  const pvtm = bundles.pvtm || bundles.phongVeThuongMai || dungPhongVeThuongMai(so, root, today);
  const cmMa = bundles.chiMucTheoMa
    || bundles.cmMa
    || bundles.hsIndexTheoMa
    || bundles.hs_index_theo_ma
    || dungChiMucTheoMa(bundles.chiMuc || bundles.cm || bundles.hsIndex || dungChiMuc(so, root, today));
  const dieuKhoan = bundles.dieuKhoan || bundles.dieu_khoan || dungDieuKhoan(so, root, today);
  const wikiIndex = bundles.wikiIndex
    || bundles.wiki_index
    || bundles.wiki?.index
    || dungWikiDist(so, root, today).index;

  const dinhMap = new Map();
  const canh = [];
  const seenCanhKey = new Set();

  const themDinh = (v) => {
    if (!v?.id || dinhMap.has(v.id)) return;
    dinhMap.set(v.id, v);
  };

  // Đảm bảo mọi ID điều khoản `vb:<slug>:d:...` được tham chiếu đều có đỉnh hợp lệ trong đồ thị
  const damBaoDinhDieuKhoan = (idDieu) => {
    if (!idDieu || dinhMap.has(idDieu)) return;
    const m = String(idDieu).match(RE_ID_DIEU_PARSE);
    if (!m) return;
    const [, slug, dieuStr, khoanStr, diemStr, phanStr] = m;
    const doc = bySlug.get(slug);
    if (!doc) return;
    themDinh({
      id: idDieu,
      loai_dinh: 'DIEU_KHOAN',
      id_van_ban: `vb:${doc._slug}`,
      so_hieu: doc.so_hieu,
      dieu: /^\d+$/.test(dieuStr) ? Number(dieuStr) : dieuStr,
      khoan: khoanStr != null ? (/^\d+$/.test(khoanStr) ? Number(khoanStr) : khoanStr) : null,
      diem: diemStr ?? null,
      ...(phanStr ? { phan: phanStr } : {}),
      trang_thai_dieu: 'NGUYEN_BAN',
      hieu_luc_tu: chuanNgay(doc.hieu_luc_tu),
      het_hieu_luc_tu: chuanNgay(doc.het_hieu_luc_tu),
    });
  };

  const damBaoDinhNhomHs = (nhom4) => {
    if (!/^\d{4}$/.test(String(nhom4 || ''))) return null;
    const id = nutBieuHs(nhom4);
    if (!dinhMap.has(id)) {
      themDinh({
        id,
        loai_dinh: 'NHOM_HS',
        nhom_hs: nhom4,
        hieu_luc_tu: null,
        het_hieu_luc_tu: null,
      });
    }
    return id;
  };

  const themCanh = (rawEdge, extraDedup = '') => {
    if (!rawEdge.tu || !rawEdge.den || rawEdge.tu === rawEdge.den) return;
    if (!dinhMap.has(rawEdge.tu) || !dinhMap.has(rawEdge.den)) return;
    const dedupKey = `${rawEdge.loai_canh}|${rawEdge.tu}|${rawEdge.den}|${rawEdge.hieu_luc_tu || ''}|${extraDedup}`;
    if (seenCanhKey.has(dedupKey)) return;
    seenCanhKey.add(dedupKey);
    canh.push({
      id: `e:${canh.length + 1}`,
      ...rawEdge,
      hieu_luc_tu: chuanNgay(rawEdge.hieu_luc_tu),
      het_hieu_luc_tu: chuanNgay(rawEdge.het_hieu_luc_tu),
      phien_ban_ghi_nhan: today,
    });
  };

  // 1. Nạp toàn bộ đỉnh VAN_BAN từ sổ đăng ký
  for (const d of so.vanBan) {
    const ng = nguoc.get(khoa(d.so_hieu)) || {};
    const tamNgungDates = (ng.bi_tam_ngung_boi || [])
      .map((x) => chuanNgay(x.tu_ngay) || chuanNgay(so.theoKhoa.get(khoa(x.tu))?.[0]?.hieu_luc_tu))
      .filter(Boolean)
      .sort();
    themDinh({
      id: `vb:${d._slug}`,
      loai_dinh: 'VAN_BAN',
      so_hieu: d.so_hieu,
      slug: d._slug,
      loai_van_ban: d.loai,
      ten: d.ten,
      tinh_trang: d.tinh_trang,
      pham_vi_ap_dung: xacDinhPhamViApDungVanBan(d),
      ...(chuanNgay(d.ngay_ban_hanh) ? { ngay_ban_hanh: chuanNgay(d.ngay_ban_hanh) } : {}),
      hieu_luc_tu: chuanNgay(d.hieu_luc_tu),
      het_hieu_luc_tu: chuanNgay(d.het_hieu_luc_tu),
      ...(tamNgungDates.length > 0 ? { tam_ngung_tu: tamNgungDates } : {}),
    });
  }

  // 2. Nạp toàn bộ đỉnh DIEU_KHOAN nguồn bậc A (khử trùng lặp ID bằng bản ghi dài nhất để van đỉnh == van_tay_nguon cạnh)
  const canonicalClauses = [];
  const seenClauseById = new Map();
  for (const vb of dieuKhoan?.nguyen_van_nguon_a || []) {
    const doc = bySlug.get(vb.slug) || so.theoKhoa.get(khoa(vb.so_hieu))?.[0] || null;
    const idVb = doc ? `vb:${doc._slug}` : `vb:${vb.slug}`;
    for (const c of vb.dieu_khoan || []) {
      const prev = seenClauseById.get(c.id);
      if (!prev || String(c.noi_dung || '').length > String(prev.c.noi_dung || '').length) {
        seenClauseById.set(c.id, { vb, doc, idVb, c });
      }
    }
  }

  for (const item of seenClauseById.values()) {
    const { vb, doc, idVb, c } = item;
    canonicalClauses.push(item);
    const tamNgungDates = (c.lich_su_tac_dong || [])
      .filter((x) => x.loai === 'TAM_NGUNG' && chuanNgay(x.tu_ngay))
      .map((x) => chuanNgay(x.tu_ngay))
      .sort();
    themDinh({
      id: c.id,
      loai_dinh: 'DIEU_KHOAN',
      id_van_ban: idVb,
      so_hieu: vb.so_hieu,
      dieu: c.dieu,
      khoan: c.khoan ?? null,
      diem: c.diem ?? null,
      van: c.van || tinhVanTay(c.noi_dung || ''),
      trang_thai_dieu: c.trang_thai_dieu || 'NGUYEN_BAN',
      hieu_luc_tu: chuanNgay(vb.hieu_luc_tu ?? doc?.hieu_luc_tu),
      het_hieu_luc_tu: chuanNgay(vb.het_hieu_luc_tu ?? doc?.het_hieu_luc_tu),
      ...(tamNgungDates.length > 0 ? { tam_ngung_tu: tamNgungDates } : {}),
    });
  }

  // 3. BAC_1_CONG_BO — Quan hệ cấp văn bản từ so.vanBan
  for (const d of so.vanBan) {
    const idNguon = `vb:${d._slug}`;
    for (const [qhKey, loaiCanh] of Object.entries(MAP_QH_VAN_BAN)) {
      for (const raw of d.quan_he?.[qhKey] || []) {
        const c = chuanCanh(raw);
        if (!c) continue;
        const targetDoc = so.theoKhoa.get(khoa(c.so_hieu))?.[0];
        if (!targetDoc) continue;
        themCanh({
          tu: idNguon,
          den: `vb:${targetDoc._slug}`,
          loai_canh: loaiCanh,
          bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
          lop_du_lieu: LOP_DU_LIEU.LUAT,
          hieu_luc_tu: c.tu_ngay || d.hieu_luc_tu || null,
          het_hieu_luc_tu: d.het_hieu_luc_tu || null,
          ...(c.pham_vi ? { pham_vi: String(c.pham_vi) } : {}),
          ...(c.can_cu ? { can_cu: String(c.can_cu) } : {}),
        }, c.pham_vi || '');
      }
    }
  }

  // 4. BAC_1_CONG_BO — Quan hệ sửa đổi cấp Điều từ napSuaDoiDieu(root)
  for (const rec of suaDoi?.banGhi || []) {
    const docNguon = bySlug.get(rec.slug_nguon) || so.theoKhoa.get(khoa(rec.van_ban_nguon))?.[0];
    if (!docNguon) continue;
    for (const t of rec.tac_dong || []) {
      const loaiCanh = MAP_LOAI_SUA_DOI_DIEU[t.loai];
      if (!loaiCanh) continue;
      const docDich = (t.slug_dich && bySlug.get(t.slug_dich)) || so.theoKhoa.get(khoa(t.van_ban_dich))?.[0];
      if (!docDich) continue;

      const idNguon = t.id_dieu_nguon || idDieuKhoan(docNguon._slug, t.dieu_nguon, t.khoan_nguon);
      damBaoDinhDieuKhoan(idNguon);

      const maDieuDich = t.dieu_dich != null ? chuanHoaMaDieu(t.dieu_dich) : null;
      const idDich = t.id_dieu_dich || (maDieuDich ? idDieuKhoan(docDich._slug, maDieuDich) : `vb:${docDich._slug}`);
      if (idDich.includes(':d:')) damBaoDinhDieuKhoan(idDich);

      themCanh({
        tu: idNguon,
        den: idDich,
        loai_canh: loaiCanh,
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        hieu_luc_tu: t.tu_ngay ?? rec.hieu_luc_tu ?? docNguon.hieu_luc_tu ?? null,
        het_hieu_luc_tu: docNguon.het_hieu_luc_tu ?? null,
        ...(t.khoan_dich != null ? { khoan_dich: String(t.khoan_dich) } : {}),
        ...(t.phu_luc_dich ? { phu_luc_dich: String(t.phu_luc_dich) } : {}),
        ...(t.can_cu ? { can_cu: String(t.can_cu) } : {}),
        ...(t.van_dieu_nguon ? { van_tay_nguon: t.van_dieu_nguon } : {}),
        ...(t.vi_tri_trich_dan ? { vi_tri_trich_dan: t.vi_tri_trich_dan } : {}),
      }, `${t.khoan_dich ?? ''}:${t.phu_luc_dich ?? ''}`);
    }
  }

  // 5. BAC_1_CONG_BO — Quan hệ thủ tục chuyên ngành từ dungThuTucChuyenNganh
  for (const tt of thuTuc?.thu_tuc || []) {
    themDinh({
      id: tt.id,
      loai_dinh: 'THU_TUC',
      ma_thu_tuc: tt.ma_thu_tuc,
      ten_thu_tuc: tt.ten_thu_tuc,
      bo_quan_ly: tt.bo_quan_ly,
      loai_nghia_vu: tt.loai_nghia_vu,
      thoi_diem_kiem_tra: tt.thoi_diem_kiem_tra,
      hieu_luc_tu: chuanNgay(tt.hieu_luc_tu),
      het_hieu_luc_tu: chuanNgay(tt.het_hieu_luc_tu),
      van: tt.van || null,
    });

    for (const v of tt.van_ban_chu_dao || []) {
      const doc = (v.slug && bySlug.get(v.slug)) || so.theoKhoa.get(khoa(v.so_hieu))?.[0];
      if (!doc) continue;
      themCanh({
        tu: `vb:${doc._slug}`,
        den: tt.id,
        loai_canh: 'QUY_DINH_THU_TUC',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        vai_tro: v.vai_tro || 'QUY_DINH_CHINH',
        hieu_luc_tu: v.hieu_luc_tu ?? doc.hieu_luc_tu ?? tt.hieu_luc_tu ?? null,
        het_hieu_luc_tu: v.het_hieu_luc_tu ?? doc.het_hieu_luc_tu ?? tt.het_hieu_luc_tu ?? null,
      }, v.vai_tro || '');
    }

    for (const hs of tt.ho_so_bat_buoc || []) {
      if (!hs.id_dieu) continue;
      damBaoDinhDieuKhoan(hs.id_dieu);
      const srcNode = dinhMap.get(hs.id_dieu);
      themCanh({
        tu: hs.id_dieu,
        den: tt.id,
        loai_canh: 'QUY_DINH_THU_TUC',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        vai_tro: 'HO_SO_BAT_BUOC',
        ...(hs.van_dieu ? { van_tay_nguon: hs.van_dieu } : {}),
        hieu_luc_tu: srcNode?.hieu_luc_tu ?? tt.hieu_luc_tu ?? null,
        het_hieu_luc_tu: srcNode?.het_hieu_luc_tu ?? tt.het_hieu_luc_tu ?? null,
      }, 'HO_SO_BAT_BUOC');
    }

    const sla = tt.thoi_han_giai_quyet;
    if (sla?.id_dieu) {
      damBaoDinhDieuKhoan(sla.id_dieu);
      const srcNode = dinhMap.get(sla.id_dieu);
      themCanh({
        tu: sla.id_dieu,
        den: tt.id,
        loai_canh: 'QUY_DINH_THU_TUC',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        vai_tro: 'THOI_HAN_SLA',
        hieu_luc_tu: srcNode?.hieu_luc_tu ?? tt.hieu_luc_tu ?? null,
        het_hieu_luc_tu: srcNode?.het_hieu_luc_tu ?? tt.het_hieu_luc_tu ?? null,
      }, 'THOI_HAN_SLA');
    }

    for (const m of tt.truong_hop_mien_giam || []) {
      let idNguonMien = null;
      if (m.id_dieu) {
        damBaoDinhDieuKhoan(m.id_dieu);
        idNguonMien = m.id_dieu;
      } else if (m.so_hieu) {
        const docM = so.theoKhoa.get(khoa(m.so_hieu))?.[0];
        if (docM) idNguonMien = `vb:${docM._slug}`;
      }
      if (!idNguonMien) continue;
      const srcNode = dinhMap.get(idNguonMien);
      themCanh({
        tu: idNguonMien,
        den: tt.id,
        loai_canh: 'MIEN_TRU_THU_TUC',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        loai_mien: m.loai_mien || null,
        hieu_luc_tu: srcNode?.hieu_luc_tu ?? tt.hieu_luc_tu ?? null,
        het_hieu_luc_tu: srcNode?.het_hieu_luc_tu ?? tt.het_hieu_luc_tu ?? null,
      }, m.loai_mien || '');
    }
  }

  // 6. BAC_1_CONG_BO — Quan hệ xuất xứ & FTA từ dungXuatXuFta
  const ftaIdByMa = new Map();
  for (const fta of xuatXuFta?.hiep_dinh || []) {
    themDinh({
      id: fta.id,
      loai_dinh: 'FTA',
      ma_fta: fta.ma_fta,
      ten_hiep_dinh: fta.ten_hiep_dinh,
      mau_co: fta.mau_co || [],
      hieu_luc_tu: chuanNgay(fta.hieu_luc_tu),
      het_hieu_luc_tu: chuanNgay(fta.het_hieu_luc_tu),
      van: fta.van || null,
    });
    ftaIdByMa.set(String(fta.ma_fta).toUpperCase(), fta.id);

    for (const v of fta.van_ban || []) {
      const doc = (v.slug && bySlug.get(v.slug)) || so.theoKhoa.get(khoa(v.so_hieu))?.[0];
      if (!doc) continue;
      themCanh({
        tu: `vb:${doc._slug}`,
        den: fta.id,
        loai_canh: 'VAN_BAN_FTA',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        vai_tro: v.vai_tro || null,
        hieu_luc_tu: doc.hieu_luc_tu ?? fta.hieu_luc_tu ?? null,
        het_hieu_luc_tu: doc.het_hieu_luc_tu ?? fta.het_hieu_luc_tu ?? null,
      }, v.vai_tro || '');
    }
  }

  if (Array.isArray(xuatXuFta?.van_ban_khung_chung) && xuatXuFta.van_ban_khung_chung.length > 0) {
    const idKhung = 'fta:khung-chung';
    themDinh({
      id: idKhung,
      loai_dinh: 'FTA',
      ma_fta: 'KHUNG_CHUNG',
      ten_hiep_dinh: 'Khung pháp lý xuất xứ hàng hóa chung',
      mau_co: [],
      hieu_luc_tu: null,
      het_hieu_luc_tu: null,
    });
    for (const v of xuatXuFta.van_ban_khung_chung) {
      const doc = (v.slug && bySlug.get(v.slug)) || so.theoKhoa.get(khoa(v.so_hieu))?.[0];
      if (!doc) continue;
      themCanh({
        tu: `vb:${doc._slug}`,
        den: idKhung,
        loai_canh: 'VAN_BAN_FTA',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        vai_tro: v.vai_tro || 'KHUNG_CHUNG',
        hieu_luc_tu: doc.hieu_luc_tu || null,
        het_hieu_luc_tu: doc.het_hieu_luc_tu || null,
      }, v.vai_tro || '');
    }
  }

  for (const r of xuatXuFta?.quy_tac_tham_dinh_co || []) {
    themDinh({
      id: r.id,
      loai_dinh: 'QUY_TAC_CO',
      ma_quy_tac: r.ma_quy_tac,
      ten_quy_tac: r.ten_quy_tac,
      hieu_luc_tu: null,
      het_hieu_luc_tu: null,
      van: r.van || null,
    });
    for (const cc of r.can_cu_dieu_khoan || []) {
      if (!cc.id_dieu) continue;
      damBaoDinhDieuKhoan(cc.id_dieu);
      const srcNode = dinhMap.get(cc.id_dieu);
      themCanh({
        tu: cc.id_dieu,
        den: r.id,
        loai_canh: 'QUY_TAC_THAM_DINH_CO',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        ...(cc.van_dieu ? { van_tay_nguon: cc.van_dieu } : {}),
        hieu_luc_tu: srcNode?.hieu_luc_tu ?? null,
        het_hieu_luc_tu: srcNode?.het_hieu_luc_tu ?? null,
      });
    }
    for (const mf of r.ap_dung_fta || []) {
      const idFta = ftaIdByMa.get(String(mf).toUpperCase());
      if (!idFta) continue;
      const ftaNode = dinhMap.get(idFta);
      themCanh({
        tu: r.id,
        den: idFta,
        loai_canh: 'QUY_TAC_THAM_DINH_CO',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        hieu_luc_tu: ftaNode?.hieu_luc_tu ?? null,
        het_hieu_luc_tu: ftaNode?.het_hieu_luc_tu ?? null,
      });
    }
  }

  // 7. BAC_1_CONG_BO — Quan hệ phòng vệ thương mại từ dungPhongVeThuongMai
  for (const v of pvtm?.vu_viec || []) {
    themDinh({
      id: v.id,
      loai_dinh: 'PVTM',
      ma_vu_viec: v.ma_vu_viec,
      loai_bien_phap: v.loai_bien_phap,
      ten_mat_hang: v.ten_mat_hang,
      trang_thai: v.trang_thai,
      xuat_xu_bi_ap: v.xuat_xu_bi_ap || [],
      hieu_luc_tu: chuanNgay(v.hieu_luc_tu),
      het_hieu_luc_tu: chuanNgay(v.het_hieu_luc_tu),
      van: v.van || null,
    });

    for (const qd of v.chuoi_quyet_dinh || []) {
      const doc = (qd.slug && bySlug.get(qd.slug)) || so.theoKhoa.get(khoa(qd.so_hieu))?.[0];
      if (!doc) continue;
      themCanh({
        tu: `vb:${doc._slug}`,
        den: v.id,
        loai_canh: 'AP_BIEN_PHAP_PVTM',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        vai_tro: qd.vai_tro || null,
        hieu_luc_tu: qd.hieu_luc_tu ?? doc.hieu_luc_tu ?? v.hieu_luc_tu ?? null,
        het_hieu_luc_tu: qd.het_hieu_luc_tu ?? doc.het_hieu_luc_tu ?? v.het_hieu_luc_tu ?? null,
      }, qd.vai_tro || '');
    }

    const nhom4Set = new Set(
      (v.ma_hs || [])
        .map((h) => String(h || '').replace(/\D/g, '').slice(0, 4))
        .filter((h) => h.length === 4),
    );
    for (const nhom4 of [...nhom4Set].sort()) {
      const idNhom = damBaoDinhNhomHs(nhom4);
      if (!idNhom) continue;
      themCanh({
        tu: v.id,
        den: idNhom,
        loai_canh: 'AP_BIEN_PHAP_PVTM',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        loai_bien_phap: v.loai_bien_phap,
        hieu_luc_tu: v.hieu_luc_tu || null,
        het_hieu_luc_tu: v.het_hieu_luc_tu || null,
      }, v.loai_bien_phap || '');
    }
  }

  // 8. BAC_1_CONG_BO — Quan hệ danh mục mã biểu gom ở cấp nhóm 4 số `bieu:<nhom4so>`
  const maObj = cmMa?.ma || {};
  for (const maHs of Object.keys(maObj).sort()) {
    const nhom4 = String(maHs).replace(/\D/g, '').slice(0, 4);
    if (nhom4.length !== 4) continue;
    const idNhom = damBaoDinhNhomHs(nhom4);
    if (!idNhom) continue;
    for (const item of maObj[maHs] || []) {
      const doc = (item.slug && bySlug.get(item.slug)) || so.theoKhoa.get(khoa(item.so_hieu))?.[0];
      if (!doc) continue;
      themCanh({
        tu: `vb:${doc._slug}`,
        den: idNhom,
        loai_canh: 'CHINH_SACH_NHOM_HS',
        bac_chung_cu: BAC_CHUNG_CU.BAC_1_CONG_BO,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        loai_tac_dong: item.loai_tac_dong || null,
        hieu_luc_tu: item.hieu_luc_tu ?? doc.hieu_luc_tu ?? null,
        het_hieu_luc_tu: item.het_hieu_luc_tu ?? doc.het_hieu_luc_tu ?? null,
      }, item.loai_tac_dong || '');
    }
  }

  // 9. BAC_2_TAT_DINH — Quét tất định dẫn chiếu điều khoản trên điều khoản nguồn A
  for (const { vb, c } of canonicalClauses) {
    const kSelf = khoa(vb.so_hieu);
    const refs = trichDanChieuDieuTuNoiDung(c.noi_dung, kSelf, so);
    if (refs.length === 0) continue;
    const vanNguon = c.van || tinhVanTay(c.noi_dung || '');
    for (const r of refs) {
      damBaoDinhDieuKhoan(r.idDich);
      themCanh({
        tu: c.id,
        den: r.idDich,
        loai_canh: 'DAN_CHIEU_DIEU',
        bac_chung_cu: BAC_CHUNG_CU.BAC_2_TAT_DINH,
        lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
        vi_tri_byte: r.vi_tri_byte,
        trich_dan: r.trich_dan,
        van_tay_nguon: vanNguon,
        hieu_luc_tu: vb.hieu_luc_tu || null,
        het_hieu_luc_tu: vb.het_hieu_luc_tu || null,
      });
    }
  }

  // 10. BAC_3_BO_TRO — Liên kết từ trang wiki/ (`wiki:<slug>` → `vb:<slug>`)
  for (const p of wikiIndex?.trang || []) {
    const idWiki = `wiki:${p.slug}`;
    themDinh({
      id: idWiki,
      loai_dinh: 'TRANG_WIKI',
      slug: p.slug,
      loai_trang: p.loai_trang,
      tieu_de: p.tieu_de,
      duong_dan: p.duong_dan,
      hieu_luc_tu: null,
      het_hieu_luc_tu: null,
    });
    for (const ref of p.van_ban_lien_quan || []) {
      const doc = so.theoKhoa.get(khoa(ref.so_hieu))?.[0];
      if (!doc) continue;
      themCanh({
        tu: idWiki,
        den: `vb:${doc._slug}`,
        loai_canh: 'WIKI_DAN_NGUON',
        bac_chung_cu: BAC_CHUNG_CU.BAC_3_BO_TRO,
        lop_du_lieu: LOP_DU_LIEU.BO_TRO,
        hieu_luc_tu: doc.hieu_luc_tu || null,
        het_hieu_luc_tu: doc.het_hieu_luc_tu || null,
      });
    }
  }

  // 11. CHU_THE_TUAN_THU (DOANH_NGHIEP + HO_KINH_DOANH + CA_NHAN + PHAP_NHAN_THUONG_MAI_HS) & cạnh AP_DUNG_CHO + NGUONG_HINH_SU_CUA
  for (const actor of CHU_THE_TUAN_THU_PLHQ) {
    themDinh({
      id: actor.id,
      loai_dinh: 'CHU_THE_TUAN_THU',
      ma: actor.ma,
      nhom_chu_the: actor.nhom_chu_the,
      actor_bit: actor.bit,
      ten: actor.ten,
      hieu_luc_tu: null,
      het_hieu_luc_tu: null,
    });
  }

  for (const d of so.vanBan) {
    const idVb = `vb:${d._slug}`;
    if (!dinhMap.has(idVb)) continue;
    const phamVi = xacDinhPhamViApDungVanBan(d);
    if (phamVi !== 'HAI_QUAN_XNK' && !(d.nhanh || []).includes('xu-phat')) continue;
    const textCheck = `${d.ten || ''} ${d.ghi_chu || ''}`.toLowerCase();
    const hFrom = chuanNgay(d.hieu_luc_tu);
    const hTo = chuanNgay(d.het_hieu_luc_tu);
    const targetActors = ['ct_dn:doanh-nghiep-xnk-thuong-mai'];
    if (/(gia công|sản xuất xuất khẩu|chế xuất|dncx|báo cáo quyết toán|định mức)/u.test(textCheck)) {
      targetActors.push('ct_dn:doanh-nghiep-gia-cong-sxxk-dncx');
    }
    if (/(doanh nghiệp ưu tiên|aeo|81\/2019|quản lý rủi ro|tuân thủ)/u.test(textCheck)) {
      targetActors.push('ct_dn:doanh-nghiep-uu-tien-aeo');
    }
    if (/(đại lý làm thủ tục hải quan|đại lý hải quan)/u.test(textCheck)) {
      targetActors.push('ct_dn:dai-ly-hai-quan');
    }
    if (/(kho ngoại quan|cảng|kho bãi|địa điểm tập kết|vận tải|quá cảnh)/u.test(textCheck)) {
      targetActors.push('ct_dn:doanh-nghiep-kho-bai-cang-van-tai');
    }
    for (const aid of targetActors) {
      themCanh({
        tu: idVb,
        den: aid,
        loai_canh: 'AP_DUNG_CHO',
        bac_chung_cu: BAC_CHUNG_CU.BAC_2_TAT_DINH,
        lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
        hieu_luc_tu: hFrom,
        het_hieu_luc_tu: hTo,
      });
    }
  }

  // Tách riêng Điều 11 NĐ 169/2026/NĐ-CP: chỉ áp dụng cho CA_NHAN xuất nhập cảnh, KHÔNG gắn vào DOANH_NGHIEP
  const vb169Doc = so.theoKhoa.get(khoa('169/2026/NĐ-CP'))?.[0] || null;
  if (vb169Doc) {
    const id169D11 = [...dinhMap.keys()].find((k) => k === 'vb:169-2026-nd-cp:d:11' || k.startsWith('vb:169-2026-nd-cp:d:11:'));
    if (id169D11) {
      themCanh({
        tu: id169D11,
        den: 'ct_cn:ca-nhan',
        loai_canh: 'AP_DUNG_CHO',
        bac_chung_cu: BAC_CHUNG_CU.BAC_2_TAT_DINH,
        lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
        hieu_luc_tu: chuanNgay(vb169Doc.hieu_luc_tu),
        het_hieu_luc_tu: chuanNgay(vb169Doc.het_hieu_luc_tu),
      });
    }
  }

  // Nối NGUONG_HINH_SU_CUA từ Bộ luật Hình sự 100/2015/QH13 (Điều 76, 188, 189, 200) -> 169/2026/NĐ-CP & Pháp nhân thương mại
  const blhsDoc = so.theoKhoa.get(khoa('100/2015/QH13'))?.[0] || null;
  if (blhsDoc) {
    const blhsFrom = chuanNgay(blhsDoc.hieu_luc_tu);
    const blhsTo = chuanNgay(blhsDoc.het_hieu_luc_tu);
    const targetAdminId = (vb169Doc && dinhMap.has('vb:169-2026-nd-cp:d:10:k:1'))
      ? 'vb:169-2026-nd-cp:d:10:k:1'
      : (vb169Doc ? 'vb:169-2026-nd-cp' : null);
    for (const dNum of [76, 188, 189, 200]) {
      const blhsNode = dinhMap.has(`vb:100-2015-qh13:d:${dNum}`)
        ? `vb:100-2015-qh13:d:${dNum}`
        : (dinhMap.has('vb:100-2015-qh13') ? 'vb:100-2015-qh13' : null);
      if (!blhsNode) continue;
      if (dNum === 76) {
        themCanh({
          tu: blhsNode,
          den: 'ct_pn:phap-nhan-thuong-mai-hinh-su',
          loai_canh: 'AP_DUNG_CHO',
          bac_chung_cu: BAC_CHUNG_CU.BAC_2_TAT_DINH,
          lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
          hieu_luc_tu: blhsFrom,
          het_hieu_luc_tu: blhsTo,
        });
      }
      if (targetAdminId && dNum !== 76) {
        themCanh({
          tu: blhsNode,
          den: targetAdminId,
          loai_canh: 'NGUONG_HINH_SU_CUA',
          bac_chung_cu: BAC_CHUNG_CU.BAC_2_TAT_DINH,
          lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
          hieu_luc_tu: blhsFrom,
          het_hieu_luc_tu: blhsTo,
        });
      }
    }
  }

  const dinh = [...dinhMap.values()].sort((a, b) => a.id.localeCompare(b.id));

  const dinhTheoLoai = {};
  for (const v of dinh) {
    dinhTheoLoai[v.loai_dinh] = (dinhTheoLoai[v.loai_dinh] || 0) + 1;
  }
  const canhTheoBac = {
    [BAC_CHUNG_CU.BAC_1_CONG_BO]: 0,
    [BAC_CHUNG_CU.BAC_2_TAT_DINH]: 0,
    [BAC_CHUNG_CU.BAC_3_BO_TRO]: 0,
  };
  const canhTheoLoai = {};
  for (const e of canh) {
    canhTheoBac[e.bac_chung_cu] = (canhTheoBac[e.bac_chung_cu] || 0) + 1;
    canhTheoLoai[e.loai_canh] = (canhTheoLoai[e.loai_canh] || 0) + 1;
  }

  return {
    phien_ban: today,
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    chuan_do_thi: CHUAN_DO_THI,
    lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
    lop_du_lieu_theo_bac: {
      [BAC_CHUNG_CU.BAC_1_CONG_BO]: LOP_DU_LIEU.LUAT,
      [BAC_CHUNG_CU.BAC_2_TAT_DINH]: LOP_DU_LIEU.RUT_TU_LUAT,
      [BAC_CHUNG_CU.BAC_3_BO_TRO]: LOP_DU_LIEU.BO_TRO,
    },
    giay_phep: GIAY_PHEP,
    mien_tru: MIEN_TRU,
    thong_ke: {
      tong_dinh: dinh.length,
      tong_canh: canh.length,
      dinh_theo_loai: dinhTheoLoai,
      canh_theo_bac: canhTheoBac,
      canh_theo_loai: canhTheoLoai,
    },
    dinh,
    canh,
  };
}

function layChiMucDoThi(doThi) {
  if (!doThi || typeof doThi !== 'object') {
    return { dinhById: new Map(), canhDi: new Map(), canhDen: new Map() };
  }
  const cached = CACHE_CHI_MUC.get(doThi);
  if (cached && cached.soDinh === (doThi.dinh?.length || 0) && cached.soCanh === (doThi.canh?.length || 0)) {
    return cached;
  }
  const dinhById = new Map();
  for (const v of doThi.dinh || []) {
    if (v?.id) dinhById.set(v.id, v);
  }
  const canhDi = new Map();
  const canhDen = new Map();
  for (const e of doThi.canh || []) {
    if (!e) continue;
    if (!canhDi.has(e.tu)) canhDi.set(e.tu, []);
    canhDi.get(e.tu).push(e);
    if (!canhDen.has(e.den)) canhDen.set(e.den, []);
    canhDen.get(e.den).push(e);
  }
  const idx = {
    soDinh: doThi.dinh?.length || 0,
    soCanh: doThi.canh?.length || 0,
    dinhById,
    canhDi,
    canhDen,
  };
  CACHE_CHI_MUC.set(doThi, idx);
  return idx;
}

function dinhKhongHieuLucTaiNgay(dinh, dNgay) {
  if (!dinh) return false;

  if (dNgay) {
    if (dinh.hieu_luc_tu && dNgay < dinh.hieu_luc_tu) return true;
    if (!dinh.hieu_luc_tu && dinh.ngay_ban_hanh && dNgay < dinh.ngay_ban_hanh) return true;
    if (dinh.het_hieu_luc_tu && dNgay >= dinh.het_hieu_luc_tu) return true;
  }

  if (dinh.tinh_trang === 'TAM_NGUNG_HIEU_LUC') {
    const dates = Array.isArray(dinh.tam_ngung_tu) ? dinh.tam_ngung_tu.filter(Boolean) : [];
    if (dNgay && dates.length > 0 && dates.every((d) => d > dNgay)) {
      return false;
    }
    return true;
  }
  if (dinh.trang_thai_dieu === 'TAM_NGUNG') {
    const dates = Array.isArray(dinh.tam_ngung_tu) ? dinh.tam_ngung_tu.filter(Boolean) : [];
    if (dNgay && dates.length > 0 && dates.every((d) => d > dNgay)) {
      return false;
    }
    return true;
  }

  // Chặn đỉnh văn bản có tinh_trang CHUA_CO_HIEU_LUC hoặc HET_HIEU_LUC khi khuyết ngày hiệu lực (hoặc ngoài khoảng hiệu lực)
  if (dinh.tinh_trang === 'CHUA_CO_HIEU_LUC') {
    if (!dinh.hieu_luc_tu || !dNgay || dNgay < dinh.hieu_luc_tu) return true;
  }
  if (dinh.tinh_trang === 'HET_HIEU_LUC') {
    if (!dinh.het_hieu_luc_tu || !dNgay || dNgay >= dinh.het_hieu_luc_tu) return true;
  }

  return false;
}

function canhHieuLucTaiMoc(e, mocNgay, dinhById) {
  if (!e) return false;
  if (mocNgay) {
    if (e.hieu_luc_tu && mocNgay < e.hieu_luc_tu) return false;
    if (e.het_hieu_luc_tu && mocNgay >= e.het_hieu_luc_tu) return false;
  }
  const dinhNguon = dinhById.get(e.tu);
  if (dinhKhongHieuLucTaiNgay(dinhNguon, mocNgay)) return false;
  if (dinhNguon?.id_van_ban) {
    const vbCha = dinhById.get(dinhNguon.id_van_ban);
    if (dinhKhongHieuLucTaiNgay(vbCha, mocNgay)) return false;
  }
  return true;
}

/**
 * Lọc danh sách cạnh đang có hiệu lực tại `taiNgay` (`YYYY-MM-DD`):
 * thoả nửa mở `[hieu_luc_tu, het_hieu_luc_tu)` VÀ đỉnh nguồn (cùng văn bản cha nếu là điều khoản)
 * không ở trạng thái `TAM_NGUNG_HIEU_LUC` / `CHUA_CO_HIEU_LUC` / `HET_HIEU_LUC` tại `taiNgay`.
 */
export function locCanhHieuLucTaiNgay(doThi, taiNgay) {
  const chuan = chuanHoaTaiNgay(taiNgay);
  if (!chuan.hopLe) {
    throw new Error(chuan.loi);
  }
  const mocNgay = chuan.giaTri || chuanNgay(doThi?.phien_ban) || homNay();
  const { dinhById } = layChiMucDoThi(doThi);
  return (doThi?.canh || []).filter((e) => canhHieuLucTaiMoc(e, mocNgay, dinhById));
}

function chuanHoaChieu(chieu) {
  if (chieu === undefined || chieu === null || String(chieu).trim() === '') return 'CA_HAI';
  const s = String(chieu).trim().toUpperCase();
  if (['DI', 'RA', 'XUOI', 'CHIEU_DI', 'OUT', 'OUTGOING'].includes(s)) return 'DI';
  if (['DEN', 'VAO', 'NGUOC', 'CHIEU_NGUOC', 'IN', 'INCOMING'].includes(s)) return 'DEN';
  if (['CA_HAI', 'HAI_CHIEU', 'BOTH', 'ALL'].includes(s)) return 'CA_HAI';
  throw new Error(`Tham số chieu "${chieu}" không hợp lệ (hỗ trợ DI | DEN | CA_HAI).`);
}

/**
 * Truy vấn láng giềng 1 bước quanh `idDinh` trên đồ thị lưỡng thời gian (O(bậc đỉnh)).
 * Khi `taiNgay == null`, mặc định lọc theo mốc hiện hành (`homNay()`) để không trả cạnh từ văn bản đang tạm ngưng / chưa hiệu lực / hết hiệu lực.
 */
export function timLangGiengDoThi(doThi, idDinh, opts = {}) {
  const {
    taiNgay = opts?.tai_ngay ?? null,
    chieu = 'CA_HAI',
    loaiCanh = opts?.loai_canh ?? null,
    baoGomHetHieuLuc = opts?.bao_gom_het_hieu_luc ?? false,
  } = opts || {};

  const chuanNgayTra = chuanHoaTaiNgay(taiNgay);
  if (!chuanNgayTra.hopLe) {
    throw new Error(chuanNgayTra.loi);
  }
  const mocNgay = chuanNgayTra.giaTri;
  const mocKiem = mocNgay || homNay();
  const chieuChuan = chuanHoaChieu(chieu);
  const loaiSet = loaiCanh == null
    ? null
    : new Set(Array.isArray(loaiCanh) ? loaiCanh : (loaiCanh instanceof Set ? [...loaiCanh] : [loaiCanh]));

  const { dinhById, canhDi, canhDen } = layChiMucDoThi(doThi);
  const targetId = String(idDinh || '').trim();
  const dinhGoc = dinhById.get(targetId) || null;

  const ungVien = [];
  if (chieuChuan === 'DI' || chieuChuan === 'CA_HAI') {
    for (const e of canhDi.get(targetId) || []) {
      ungVien.push({ huong: 'DI', idLangGieng: e.den, edge: e });
    }
  }
  if (chieuChuan === 'DEN' || chieuChuan === 'CA_HAI') {
    for (const e of canhDen.get(targetId) || []) {
      ungVien.push({ huong: 'DEN', idLangGieng: e.tu, edge: e });
    }
  }

  const canhKhop = [];
  const langGieng = [];
  const dinhLangGiengMap = new Map();

  for (const { huong, idLangGieng, edge } of ungVien) {
    if (loaiSet && !loaiSet.has(edge.loai_canh)) continue;
    if (!baoGomHetHieuLuc && !canhHieuLucTaiMoc(edge, mocKiem, dinhById)) continue;
    canhKhop.push(edge);
    const nbNode = dinhById.get(idLangGieng) || null;
    if (nbNode && !dinhLangGiengMap.has(idLangGieng)) {
      dinhLangGiengMap.set(idLangGieng, nbNode);
    }
    langGieng.push({
      huong,
      loai_canh: edge.loai_canh,
      bac_chung_cu: edge.bac_chung_cu,
      id_dinh: idLangGieng,
      dinh: nbNode,
      canh: edge,
    });
  }

  return {
    id_dinh: targetId,
    dinh: dinhGoc,
    tai_ngay: mocNgay ?? mocKiem,
    chieu: chieuChuan,
    tong_canh: canhKhop.length,
    tong_dinh_lang_gieng: dinhLangGiengMap.size,
    canh: canhKhop,
    dinh_lang_gieng: [...dinhLangGiengMap.values()],
    lang_gieng: langGieng,
  };
}

function napBanDoNoiDungDieuNguonTuKho(so, root = ROOT) {
  const cacheKey = `${root}::${so?.vanBan?.length || 0}`;
  if (CACHE_NOI_DUNG_NGUON_THEO_ROOT.has(cacheKey)) {
    return CACHE_NOI_DUNG_NGUON_THEO_ROOT.get(cacheKey);
  }
  const map = new Map();
  const ghiNeuDaiHon = (id, text) => {
    if (!id || typeof text !== 'string') return;
    const prev = map.get(id);
    if (prev === undefined || text.length > prev.length) {
      map.set(id, text);
    }
  };
  for (const d of so?.vanBan || []) {
    if (!d?._slug || !Array.isArray(d.xac_minh?.dieu_khoan)) continue;
    for (const c of d.xac_minh.dieu_khoan) {
      if (Number.isInteger(c?.dieu) && typeof c?.noi_dung === 'string') {
        ghiNeuDaiHon(idDieuKhoan(d._slug, c.dieu, c.khoan, c.diem, c.phan), c.noi_dung);
      }
    }
  }
  try {
    const { fullBySlug } = docDieuKhoanDayDu(root);
    for (const [slug, items] of fullBySlug.entries()) {
      for (const c of items) {
        if (Number.isInteger(c?.dieu) && typeof c?.noi_dung === 'string') {
          ghiNeuDaiHon(idDieuKhoan(slug, c.dieu, c.khoan, c.diem, c.phan), c.noi_dung);
        }
      }
    }
  } catch {
    // Cho phép chạy trên mock root không có thư mục data/dieu-khoan-day-du
  }
  CACHE_NOI_DUNG_NGUON_THEO_ROOT.set(cacheKey, map);
  return map;
}

function taoBanDoNoiDungDieuNguon(so, opts = {}) {
  const provided = opts?.dieuKhoan ?? opts?.danhSachDieuNguon ?? null;
  if (provided) {
    const map = new Map();
    const ghi = (id, val) => {
      const txt = typeof val === 'string' ? val : val?.noi_dung;
      if (!id || typeof txt !== 'string') return;
      const prev = map.get(id);
      if (prev === undefined || txt.length > prev.length) map.set(id, txt);
    };
    if (provided instanceof Map) {
      for (const [k, v] of provided.entries()) ghi(k, v);
    } else if (Array.isArray(provided)) {
      for (const item of provided) ghi(item?.id, item);
    } else if (Array.isArray(provided.nguyen_van_nguon_a)) {
      for (const vb of provided.nguyen_van_nguon_a) {
        for (const c of vb?.dieu_khoan || []) ghi(c?.id, c);
      }
    }
    return map;
  }
  if (so?.vanBan?.length > 0) {
    return napBanDoNoiDungDieuNguonTuKho(so, opts?.root || ROOT);
  }
  return new Map();
}

/**
 * Kiểm tra toàn vẹn cấu trúc, khóa ngoại, thứ bậc bằng chứng, đối chiếu `slice` trực tiếp và lưỡng thời gian của `do-thi-plhq@1`.
 */
export function kiemTraDoThiPlhq(arg1, arg2, arg3 = {}) {
  const isFirstGraph = Boolean(arg1 && typeof arg1 === 'object' && !Array.isArray(arg1.vanBan) && arg1.chuan_do_thi);
  const so = isFirstGraph ? arg2 : arg1;
  const doThi = isFirstGraph ? arg1 : arg2;
  const opts = (arg3 && typeof arg3 === 'object') ? arg3 : {};

  const loi = [];
  const canhBao = [];

  if (!doThi || typeof doThi !== 'object' || Array.isArray(doThi)) {
    loi.push('do-thi-plhq phải là object hợp lệ');
    const badRes = { hopLe: false, loi, canhBao, soDinh: 0, soCanh: 0 };
    Object.defineProperty(badRes, Symbol.iterator, { value: () => loi[Symbol.iterator]() });
    return badRes;
  }

  if (doThi.chuan_do_thi !== CHUAN_DO_THI) {
    loi.push(`chuan_do_thi phải là "${CHUAN_DO_THI}" (nhận "${doThi.chuan_do_thi}")`);
  }
  if (doThi.lop_du_lieu !== LOP_DU_LIEU.RUT_TU_LUAT) {
    loi.push(`lop_du_lieu phải là "${LOP_DU_LIEU.RUT_TU_LUAT}" (nhận "${doThi.lop_du_lieu}")`);
  }
  if (!RE_NGAY_ISO.test(String(doThi.phien_ban || ''))) {
    loi.push(`phien_ban "${doThi.phien_ban}" phải đúng dạng YYYY-MM-DD`);
  }
  if (!Array.isArray(doThi.dinh) || doThi.dinh.length === 0) {
    loi.push('dinh[] phải là mảng không rỗng');
  }
  if (!Array.isArray(doThi.canh) || doThi.canh.length === 0) {
    loi.push('canh[] phải là mảng không rỗng');
  } else if (doThi.canh.length >= 50_000) {
    loi.push(`canh[] vượt trần 50.000 cạnh (${doThi.canh.length})`);
  }

  const dinhById = new Map();
  for (let i = 0; i < (doThi.dinh || []).length; i += 1) {
    const v = doThi.dinh[i];
    const at = `dinh[${i}]`;
    if (!v || typeof v !== 'object') {
      loi.push(`${at} không phải object`);
      continue;
    }
    if (typeof v.id !== 'string' || !v.id.trim()) {
      loi.push(`${at} thiếu id`);
      continue;
    }
    if (dinhById.has(v.id)) {
      loi.push(`${at} trùng id đỉnh "${v.id}"`);
    }
    dinhById.set(v.id, v);
    if (!LOAI_DINH_SET.has(v.loai_dinh)) {
      loi.push(`${at} (${v.id}) loai_dinh "${v.loai_dinh}" không hợp lệ`);
    }
    if (v.hieu_luc_tu !== null && v.hieu_luc_tu !== undefined && !RE_NGAY_ISO.test(String(v.hieu_luc_tu))) {
      loi.push(`${at} (${v.id}) hieu_luc_tu "${v.hieu_luc_tu}" sai định dạng YYYY-MM-DD`);
    }
    if (v.het_hieu_luc_tu !== null && v.het_hieu_luc_tu !== undefined && !RE_NGAY_ISO.test(String(v.het_hieu_luc_tu))) {
      loi.push(`${at} (${v.id}) het_hieu_luc_tu "${v.het_hieu_luc_tu}" sai định dạng YYYY-MM-DD`);
    }
    if (v.loai_dinh === 'VAN_BAN' && so?.theoKhoa instanceof Map) {
      if (!so.theoKhoa.has(khoa(v.so_hieu))) {
        loi.push(`${at} (${v.id}) văn bản "${v.so_hieu}" không tồn tại trong so.theoKhoa`);
      }
    }
    if (v.loai_dinh === 'NHOM_HS' && !/^bieu:\d{4}$/.test(v.id)) {
      loi.push(`${at} (${v.id}) đỉnh NHOM_HS phải gom ở cấp 4 chữ số bieu:<nhom4so>`);
    }
  }

  const hasDanChieu = Array.isArray(doThi.canh) && doThi.canh.some((e) => e?.loai_canh === 'DAN_CHIEU_DIEU');
  const noiDungById = hasDanChieu ? taoBanDoNoiDungDieuNguon(so, opts) : new Map();

  const seenEdgeId = new Set();
  for (let i = 0; i < (doThi.canh || []).length; i += 1) {
    const e = doThi.canh[i];
    const at = `canh[${i}]`;
    if (!e || typeof e !== 'object') {
      loi.push(`${at} không phải object`);
      continue;
    }
    if (typeof e.id !== 'string' || !e.id.trim()) {
      loi.push(`${at} thiếu id cạnh`);
    } else if (seenEdgeId.has(e.id)) {
      loi.push(`${at} trùng id cạnh "${e.id}"`);
    } else {
      seenEdgeId.add(e.id);
    }
    if (!LOAI_CANH_SET.has(e.loai_canh)) {
      loi.push(`${at} (${e.id}) loai_canh "${e.loai_canh}" không hợp lệ`);
    }
    if (!BAC_CHUNG_CU_SET.has(e.bac_chung_cu)) {
      loi.push(`${at} (${e.id}) bac_chung_cu "${e.bac_chung_cu}" không hợp lệ`);
    }
    if (!dinhById.has(e.tu)) {
      loi.push(`${at} (${e.id}) đỉnh nguồn tu="${e.tu}" không tồn tại trong dinh[]`);
    }
    if (!dinhById.has(e.den)) {
      loi.push(`${at} (${e.id}) đỉnh đích den="${e.den}" không tồn tại trong dinh[]`);
    }
    if (e.tu && e.tu === e.den) {
      loi.push(`${at} (${e.id}) cạnh tự khuyên tu === den ("${e.tu}")`);
    }
    if (e.hieu_luc_tu !== null && !RE_NGAY_ISO.test(String(e.hieu_luc_tu))) {
      loi.push(`${at} (${e.id}) hieu_luc_tu "${e.hieu_luc_tu}" phải là YYYY-MM-DD hoặc null`);
    }
    if (e.het_hieu_luc_tu !== null && !RE_NGAY_ISO.test(String(e.het_hieu_luc_tu))) {
      loi.push(`${at} (${e.id}) het_hieu_luc_tu "${e.het_hieu_luc_tu}" phải là YYYY-MM-DD hoặc null`);
    }
    if (e.hieu_luc_tu && e.het_hieu_luc_tu && e.het_hieu_luc_tu < e.hieu_luc_tu) {
      loi.push(`${at} (${e.id}) het_hieu_luc_tu (${e.het_hieu_luc_tu}) trước hieu_luc_tu (${e.hieu_luc_tu})`);
    }
    if (!RE_NGAY_ISO.test(String(e.phien_ban_ghi_nhan || ''))) {
      loi.push(`${at} (${e.id}) phien_ban_ghi_nhan "${e.phien_ban_ghi_nhan}" phải là YYYY-MM-DD`);
    }
    if (e.loai_canh === 'DAN_CHIEU_DIEU') {
      if (e.bac_chung_cu !== BAC_CHUNG_CU.BAC_2_TAT_DINH) {
        loi.push(`${at} (${e.id}) DAN_CHIEU_DIEU phải thuộc BAC_2_TAT_DINH`);
      }
      const spanHopLe = Array.isArray(e.vi_tri_byte)
        && e.vi_tri_byte.length === 2
        && Number.isInteger(e.vi_tri_byte[0])
        && Number.isInteger(e.vi_tri_byte[1])
        && e.vi_tri_byte[0] >= 0
        && e.vi_tri_byte[0] < e.vi_tri_byte[1];
      if (!spanHopLe) {
        loi.push(`${at} (${e.id}) DAN_CHIEU_DIEU thiếu vi_tri_byte [start, end] hợp lệ`);
      } else if (typeof e.trich_dan !== 'string' || e.trich_dan.length !== e.vi_tri_byte[1] - e.vi_tri_byte[0]) {
        loi.push(`${at} (${e.id}) DAN_CHIEU_DIEU có độ dài trich_dan lệch với vi_tri_byte`);
      }
      if (typeof e.van_tay_nguon !== 'string' || !RE_SHA256.test(e.van_tay_nguon)) {
        loi.push(`${at} (${e.id}) DAN_CHIEU_DIEU thiếu van_tay_nguon SHA-256 hợp lệ`);
      }

      const srcText = noiDungById.get(e.tu);
      if (typeof srcText === 'string') {
        if (spanHopLe && typeof e.trich_dan === 'string') {
          const [s, end] = e.vi_tri_byte;
          if (srcText.slice(s, end) !== e.trich_dan) {
            loi.push(`${at} (${e.id}) DAN_CHIEU_DIEU có noi_dung.slice(${s}, ${end}) không khớp với trich_dan`);
          }
        }
        if (typeof e.van_tay_nguon === 'string' && RE_SHA256.test(e.van_tay_nguon) && tinhVanTay(srcText) !== e.van_tay_nguon) {
          loi.push(`${at} (${e.id}) DAN_CHIEU_DIEU có van_tay_nguon lệch với SHA-256 nội dung điều nguồn`);
        }
      }
    }
  }

  const res = {
    hopLe: loi.length === 0,
    loi,
    canhBao,
    soDinh: doThi.dinh?.length || 0,
    soCanh: doThi.canh?.length || 0,
  };
  Object.defineProperty(res, Symbol.iterator, { value: () => loi[Symbol.iterator]() });
  return res;
}

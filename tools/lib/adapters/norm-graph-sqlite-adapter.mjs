// Đầu nối Rút-Cắm Lược Đồ Mệnh Đề Quy Phạm Thống Nhất (`do-thi-plhq@2` — Issue #49)
// @radar-review-after: 2027-02-06
// Hợp nhất OASIS Akoma Ntoso v1.0 (`unit_eid`), OASIS LegalRuleML Core v1.0 (`norm_unit_anchors`),
// Catala (`NGOAI_LE_CUA` / `KHAC_PHUC_CHO`), OpenSPG/KAG, Graphiti (`[valid_from, valid_to)`), HippoRAG 2 (`pham_vi_ap_dung`),
// và biên dịch mảng CSR (Int32Array / Float64Array / Uint8Array, 0 BigInt) thuần Node.js 22+ `node:sqlite`.
import { createRequire } from 'node:module';
import { chuanHoaTaiNgay } from '../hieu-luc-theo-ngay.mjs';
import { khoa } from '../registry.mjs';
import { idDieuKhoan, tinhVanTay } from '../van-tay.mjs';

const requireNode = createRequire(import.meta.url);

export const NORM_GRAPH_SCHEMA = 'do-thi-plhq@2';

export const PHAM_VI_AP_DUNG = Object.freeze({
  HAI_QUAN_XNK: 'HAI_QUAN_XNK',
  THUE_NOI_DIA_HOA_DON: 'THUE_NOI_DIA_HOA_DON',
  CHUNG_TOAN_QUOC: 'CHUNG_TOAN_QUOC',
});

export const LOAI_MENH_DE = Object.freeze({
  CHE_TAI: 'CHE_TAI',
  NGHIA_VU: 'NGHIA_VU',
  QUYEN_MIEN: 'QUYEN_MIEN',
  KHAC_PHUC: 'KHAC_PHUC',
  THU_TUC: 'THU_TUC',
  PVTM_THUE: 'PVTM_THUE',
  XUAT_XU_FTA: 'XUAT_XU_FTA',
});

export const LOAI_CANH_MENH_DE = Object.freeze({
  NGOAI_LE_CUA: 1,
  KHAC_PHUC_CHO: 2,
  THAY_THE_QUY_PHAM: 3,
  SUA_DOI_DIEU: 4,
  DAN_CHIEU: 5,
});

const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/;

function kiemNgayOrMax(val, fallback = '9999-12-31') {
  if (!val) return fallback;
  const parsed = chuanHoaTaiNgay(val);
  if (parsed?.hopLe && parsed.giaTri) return parsed.giaTri;
  const s = String(val).trim();
  return RE_NGAY.test(s) ? s : fallback;
}

/**
 * Phân định tất định phạm vi áp dụng văn bản (`HAI_QUAN_XNK` vs `THUE_NOI_DIA_HOA_DON`)
 * dùng làm bộ lọc tiền nhận diện kiểu HippoRAG 2, tuyệt đối không nhầm nghị định thuế nội địa & hóa đơn
 * (như 125/2020/NĐ-CP) vào câu hỏi thủ tục/xử phạt hải quan cửa khẩu.
 */
export function xacDinhPhamViApDungVanBan(doc) {
  if (!doc) return PHAM_VI_AP_DUNG.HAI_QUAN_XNK;
  const nhanhSet = new Set((doc.nhanh || []).map((x) => String(x || '').trim()));
  const coNhanhHaiQuan = [...nhanhSet].some((n) =>
    n.startsWith('hai-quan')
    || n.startsWith('quan-ly-ngoai-thuong')
    || n.startsWith('kiem-tra-chuyen-nganh')
    || n.startsWith('xuat-xu')
    || n.startsWith('phong-ve')
    || n.startsWith('tri-gia')
    || n.startsWith('luat-chung')
  );
  const ten = String(doc.ten || '').normalize('NFC').toLowerCase();
  const ghiChu = String(doc.ghi_chu || '').normalize('NFC').toLowerCase();
  const text = `${ten} ${ghiChu}`;
  const coTuHaiQuan = /(hải quan|xuất nhập khẩu|nhập khẩu|xuất khẩu|cửa khẩu|khu phi thuế quan|ngoại thương|chống bán phá giá|xuất xứ hàng hóa|quản lý thuế)/u.test(ten)
    || /(hải quan|xuất nhập khẩu|nhập khẩu|xuất khẩu|cửa khẩu|khu phi thuế quan|ngoại thương|chống bán phá giá|xuất xứ hàng hóa)/u.test(ghiChu);
  const laThueNoiDiaHoaDon = /(về thuế,\s*hóa đơn|về hóa đơn,\s*chứng từ|hóa đơn điện tử|thuế nội địa|thuế thu nhập cá nhân|thuế sử dụng đất|thuế tài nguyên|phí bảo vệ môi trường nội địa|lệ phí môn bài)/u.test(ten)
    || /(về thuế,\s*hóa đơn|về hóa đơn,\s*chứng từ|thuế nội địa)/u.test(ghiChu);

  if (laThueNoiDiaHoaDon && !coNhanhHaiQuan && !coTuHaiQuan && doc.loai !== 'LUAT') {
    return PHAM_VI_AP_DUNG.THUE_NOI_DIA_HOA_DON;
  }
  if (coTuHaiQuan || coNhanhHaiQuan || nhanhSet.has('xu-phat')) {
    return PHAM_VI_AP_DUNG.HAI_QUAN_XNK;
  }
  return PHAM_VI_AP_DUNG.CHUNG_TOAN_QUOC;
}

function rutHeQuaVaDieuKienTuKhoan(dk, doc, soHieu) {
  const txt = String(dk?.noi_dung || '').normalize('NFC');
  const lower = txt.toLowerCase();
  const isCheTai = /phạt tiền từ|phạt \d+\s*%|phạt \d+\s*lần|xử phạt|trốn thuế|khai sai/u.test(lower);
  const isNguongMien = /không xử phạt|chỉ áp dụng trong trường hợp|số tiền thuế chênh lệch từ|bằng 1\/2 mức phạt tiền/u.test(lower);
  const isKhacPhuc = /khai bổ sung|trước thời điểm|trong thời hạn 60 ngày|tự phát hiện|nộp đủ số tiền thuế/u.test(lower);
  const isKtstq = /thời hiệu xử phạt|kiểm tra sau thông quan|05 năm/u.test(lower);

  if (!isCheTai && !isNguongMien && !isKhacPhuc && !isKtstq) return null;

  let loaiMenhDe = LOAI_MENH_DE.NGHIA_VU;
  if (isNguongMien) loaiMenhDe = LOAI_MENH_DE.QUYEN_MIEN;
  else if (isKhacPhuc && !/phạt 20%|phạt 01 lần|trốn thuế/u.test(lower)) loaiMenhDe = LOAI_MENH_DE.KHAC_PHUC;
  else if (isCheTai || isKtstq) loaiMenhDe = LOAI_MENH_DE.CHE_TAI;

  const pctMatches = [...txt.matchAll(/(\d{1,3})\s*%/gu)].map((m) => Number(m[1]));
  const vndMatches = [...txt.matchAll(/(\d{1,3}(?:\.\d{3})+)\s*đồng/giu)].map((m) => Number(m[1].replace(/\./g, '')));
  const lanMatches = [...txt.matchAll(/(\d{1,2})\s*lần/giu)].map((m) => Number(m[1]));

  return {
    loai_menh_de: loaiMenhDe,
    hanh_vi_dieu_kien: {
      so_hieu: soHieu,
      dieu: dk.dieu,
      khoan: dk.khoan ?? null,
      tinh_huong: isNguongMien
        ? 'NGOAI_LE_NGUONG_HOAC_CA_NHAN'
        : isKhacPhuc
          ? 'TU_KHAI_BO_SUNG_KHAC_PHUC'
          : isKtstq
            ? 'THOI_HIEU_KTSTQ'
            : 'XU_PHAT_HAI_QUAN',
    },
    he_qua: {
      ty_le_phan_tram: pctMatches,
      khung_tien_vnd: vndMatches,
      so_lan_thue: lanMatches,
    },
    nguong_so: vndMatches.length > 0 ? { moc_vnd: vndMatches } : null,
  };
}

/**
 * Khởi tạo Kho Đồ Thị Mệnh Đề Thống Nhất trên `node:sqlite` + biên dịch mảng CSR RAM (0 BigInt).
 */
function taoInstanceTuDatabaseSync(DatabaseSync, { dbPath = ':memory:' } = {}) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS legal_units (
      unit_eid TEXT PRIMARY KEY,
      doc_slug TEXT NOT NULL,
      unit_type TEXT NOT NULL,
      parent_eid TEXT,
      code TEXT,
      heading TEXT,
      trang_dau INTEGER,
      trang_cuoi INTEGER,
      char_start INTEGER,
      char_end INTEGER,
      verbatim_nfc TEXT NOT NULL,
      van_sha256 TEXT NOT NULL,
      sha256_pdf TEXT
    );
    CREATE TABLE IF NOT EXISTS legal_norms (
      norm_id TEXT PRIMARY KEY,
      doc_slug TEXT NOT NULL,
      pham_vi_ap_dung TEXT NOT NULL,
      loai_menh_de TEXT NOT NULL,
      hanh_vi_dieu_kien_json TEXT NOT NULL,
      he_qua_json TEXT NOT NULL,
      nguong_so_json TEXT,
      hs_prefix_mask TEXT,
      loai_hinh_mask TEXT,
      valid_from TEXT NOT NULL,
      valid_to TEXT NOT NULL DEFAULT '9999-12-31',
      status TEXT NOT NULL DEFAULT 'CON_HIEU_LUC'
    );
    CREATE TABLE IF NOT EXISTS norm_unit_anchors (
      norm_id TEXT NOT NULL,
      unit_eid TEXT NOT NULL,
      vai_tro_neo TEXT NOT NULL,
      PRIMARY KEY (norm_id, unit_eid, vai_tro_neo)
    );
    CREATE TABLE IF NOT EXISTS norm_edges (
      src_id TEXT NOT NULL,
      dst_id TEXT NOT NULL,
      edge_type TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 1.0,
      valid_from TEXT NOT NULL,
      valid_to TEXT NOT NULL DEFAULT '9999-12-31',
      meta_json TEXT,
      PRIMARY KEY (src_id, dst_id, edge_type, valid_from)
    );
    CREATE INDEX IF NOT EXISTS idx_units_slug ON legal_units(doc_slug);
    CREATE INDEX IF NOT EXISTS idx_norms_slug ON legal_norms(doc_slug, pham_vi_ap_dung);
    CREATE INDEX IF NOT EXISTS idx_edges_src ON norm_edges(src_id);
    CREATE INDEX IF NOT EXISTS idx_edges_dst ON norm_edges(dst_id);
  `);

  const insUnit = db.prepare(`
    INSERT OR REPLACE INTO legal_units
      (unit_eid, doc_slug, unit_type, parent_eid, code, heading, trang_dau, trang_cuoi, char_start, char_end, verbatim_nfc, van_sha256, sha256_pdf)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insNorm = db.prepare(`
    INSERT OR REPLACE INTO legal_norms
      (norm_id, doc_slug, pham_vi_ap_dung, loai_menh_de, hanh_vi_dieu_kien_json, he_qua_json, nguong_so_json, hs_prefix_mask, loai_hinh_mask, valid_from, valid_to, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insAnchor = db.prepare('INSERT OR REPLACE INTO norm_unit_anchors (norm_id, unit_eid, vai_tro_neo) VALUES (?, ?, ?)');
  const insEdge = db.prepare(`
    INSERT OR REPLACE INTO norm_edges
      (src_id, dst_id, edge_type, weight, valid_from, valid_to, meta_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  function napTuKho(input = {}) {
    const so = input.so || (input.registry ? { vanBan: input.registry.van_ban || [], theoKhoa: input.byKhoa } : {});
    const dieuKhoanDist = input.dieuKhoanDist || input.dieuKhoan || null;
    const thuTucDist = input.thuTucDist ?? null;
    const pvtmDist = input.pvtmDist ?? null;
    const xuatXuFtaDist = input.xuatXuFtaDist ?? null;
    const bySlug = new Map((so?.vanBan || []).map((d) => [d._slug || d.slug, d]));
    const normIdsBySlugAndDieu = new Map();

    db.exec('BEGIN');
    try {
      // 1. Nạp mọi điều/khoản NGUYEN_VAN_NGUON_A vào `legal_units` + rút mệnh đề xử phạt/khắc phục/miễn ngưỡng tất định
      for (const vb of dieuKhoanDist?.nguyen_van_nguon_a || []) {
        const doc = bySlug.get(vb.slug) || so?.theoKhoa?.get(khoa(vb.so_hieu))?.[0] || null;
        const slug = doc?._slug || doc?.slug || vb.slug;
        const phamVi = xacDinhPhamViApDungVanBan(doc || vb);
        const vFrom = kiemNgayOrMax(vb.hieu_luc_tu ?? doc?.hieu_luc_tu, '1970-01-01');
        const vTo = kiemNgayOrMax(vb.het_hieu_luc_tu ?? doc?.het_hieu_luc_tu, '9999-12-31');
        const status = vb.tinh_trang || doc?.tinh_trang || 'CON_HIEU_LUC';

        for (const dk of vb.dieu_khoan || []) {
          const eid = dk.id || idDieuKhoan(slug, dk.dieu, dk.khoan, dk.diem);
          const verbatim = String(dk.noi_dung || '').normalize('NFC');
          const van = dk.van || tinhVanTay(verbatim);
          const trangDau = dk.trang_dau ?? dk.trang_pdf ?? null;
          const trangCuoi = dk.trang_cuoi ?? dk.trang_pdf ?? null;

          insUnit.run(
            eid,
            slug,
            dk.diem != null ? 'pnt' : (dk.khoan != null ? 'para' : 'art'),
            dk.parent_eid || `vb:${slug}`,
            String(dk.khoan ?? dk.dieu ?? ''),
            `Điều ${dk.dieu}${dk.khoan != null ? ` Khoản ${dk.khoan}` : ''}`,
            trangDau,
            trangCuoi,
            0,
            verbatim.length,
            verbatim,
            van,
            dk.sha256_pdf || null,
          );

          const parsedNorm = rutHeQuaVaDieuKienTuKhoan(dk, doc || vb, vb.so_hieu);
          if (parsedNorm) {
            const normId = `norm:${slug}:d${dk.dieu}${dk.khoan != null ? `:k${dk.khoan}` : ''}`;
            insNorm.run(
              normId,
              slug,
              phamVi,
              parsedNorm.loai_menh_de,
              JSON.stringify(parsedNorm.hanh_vi_dieu_kien),
              JSON.stringify(parsedNorm.he_qua),
              parsedNorm.nguong_so ? JSON.stringify(parsedNorm.nguong_so) : null,
              null,
              null,
              vFrom,
              vTo,
              status,
            );
            const vaiTroNeo = parsedNorm.loai_menh_de === LOAI_MENH_DE.QUYEN_MIEN
              ? 'NGOAI_LE_NGUONG'
              : parsedNorm.loai_menh_de === LOAI_MENH_DE.KHAC_PHUC
                ? 'CUA_KHAC_PHUC'
                : 'MUC_PHAT';
            insAnchor.run(normId, eid, vaiTroNeo);

            const keySlugDieu = `${slug}::${dk.dieu}`;
            if (!normIdsBySlugAndDieu.has(keySlugDieu)) normIdsBySlugAndDieu.set(keySlugDieu, []);
            normIdsBySlugAndDieu.get(keySlugDieu).push({
              normId,
              loai: parsedNorm.loai_menh_de,
              dieu: dk.dieu,
              khoan: dk.khoan ?? null,
              vFrom,
              vTo,
            });
          }
        }
      }

      // 2. Tự động nối cạnh NGOAI_LE_CUA & KHAC_PHUC_CHO giữa các khoản trong cùng Điều hoặc sang Điều khai bổ sung (Điều 9 <-> Điều 10)
      for (const [key, list] of normIdsBySlugAndDieu.entries()) {
        const cheTaiList = list.filter((x) => x.loai === LOAI_MENH_DE.CHE_TAI);
        const ngoaiLeList = list.filter((x) => x.loai === LOAI_MENH_DE.QUYEN_MIEN);
        const khacPhucList = list.filter((x) => x.loai === LOAI_MENH_DE.KHAC_PHUC);
        for (const ct of cheTaiList) {
          for (const nl of ngoaiLeList) {
            insEdge.run(nl.normId, ct.normId, 'NGOAI_LE_CUA', 1.35, ct.vFrom, ct.vTo, JSON.stringify({ cung_dieu: ct.dieu }));
          }
          for (const kp of khacPhucList) {
            insEdge.run(kp.normId, ct.normId, 'KHAC_PHUC_CHO', 1.25, ct.vFrom, ct.vTo, JSON.stringify({ cung_dieu: ct.dieu }));
          }
        }
        // Liên kết ngưỡng miễn cá nhân/tổ chức (Điều 6 Khoản 3) và cửa khai bổ sung (Điều 9) cho các điều chế tài cùng văn bản xử phạt
        const [slug] = key.split('::');
        const d5List = normIdsBySlugAndDieu.get(`${slug}::5`) || [];
        const d6List = normIdsBySlugAndDieu.get(`${slug}::6`) || [];
        const d9List = normIdsBySlugAndDieu.get(`${slug}::9`) || [];
        const d10List = normIdsBySlugAndDieu.get(`${slug}::10`) || [];
        for (const ct of cheTaiList) {
          if (ct.dieu !== 6) {
            for (const nl of d6List.filter((x) => x.loai === LOAI_MENH_DE.QUYEN_MIEN)) {
              insEdge.run(nl.normId, ct.normId, 'NGOAI_LE_CUA', 1.15, ct.vFrom, ct.vTo, JSON.stringify({ quy_tac_chung_dieu: 6 }));
            }
          }
          if (ct.dieu === 9 || ct.dieu === 10 || ct.dieu === 15) {
            for (const nl of d10List.filter((x) => x.loai === LOAI_MENH_DE.QUYEN_MIEN)) {
              insEdge.run(nl.normId, ct.normId, 'NGOAI_LE_CUA', 1.30, ct.vFrom, ct.vTo, JSON.stringify({ nguong_mien_thue_dieu_10_k6: true }));
            }
            for (const kp of d9List.filter((x) => x.loai === LOAI_MENH_DE.KHAC_PHUC || x.khoan === 6)) {
              insEdge.run(kp.normId, ct.normId, 'KHAC_PHUC_CHO', 1.20, ct.vFrom, ct.vTo, JSON.stringify({ khai_sai_khong_thieu_thue: 9 }));
            }
            for (const th of d5List.slice(0, 2)) {
              insEdge.run(th.normId, ct.normId, 'KHAC_PHUC_CHO', 1.05, ct.vFrom, ct.vTo, JSON.stringify({ thoi_hieu_xu_phat: 5 }));
            }
          }
        }
      }

      // 3. Tự động nối cạnh THAY_THE_QUY_PHAM theo quan hệ văn bản trong sổ đăng ký
      for (const doc of so?.vanBan || []) {
        const docSlug = doc._slug || doc.slug;
        for (const rawEdge of doc.quan_he?.thay_the || []) {
          const targetSh = typeof rawEdge === 'string' ? rawEdge : rawEdge?.so_hieu;
          const targetDoc = targetSh ? so?.theoKhoa?.get(khoa(targetSh))?.[0] : null;
          if (!targetDoc) continue;
          const targetSlug = targetDoc._slug || targetDoc.slug;
          const newNorms = [...normIdsBySlugAndDieu.entries()]
            .filter(([k]) => k.startsWith(`${docSlug}::`))
            .flatMap(([, v]) => v);
          const oldNorms = [...normIdsBySlugAndDieu.entries()]
            .filter(([k]) => k.startsWith(`${targetSlug}::`))
            .flatMap(([, v]) => v);
          if (newNorms.length > 0 && oldNorms.length > 0) {
            insEdge.run(
              oldNorms[0].normId,
              newNorms[0].normId,
              'THAY_THE_QUY_PHAM',
              0.85,
              kiemNgayOrMax(doc.hieu_luc_tu, '1970-01-01'),
              '9999-12-31',
              JSON.stringify({ tu_van_ban: targetDoc.so_hieu, sang_van_ban: doc.so_hieu }),
            );
          }
        }
      }

      // 4. Hợp nhất thủ tục chuyên ngành (`thu-tuc@1`), PVTM (`pvtm@1`), và Xuất xứ FTA (`fta-psr@1`) vào cùng bảng `legal_norms`
      for (const tt of thuTucDist?.thu_tuc || []) {
        const normId = `norm:${tt.id}`;
        const vFrom = kiemNgayOrMax(tt.hieu_luc_tu, '1970-01-01');
        const vTo = kiemNgayOrMax(tt.het_hieu_luc_tu, '9999-12-31');
        insNorm.run(
          normId,
          tt.van_ban_chu_dao?.[0]?.slug || tt.id,
          PHAM_VI_AP_DUNG.HAI_QUAN_XNK,
          LOAI_MENH_DE.THU_TUC,
          JSON.stringify({ bo_quan_ly: tt.bo_quan_ly, thoi_diem_kiem_tra: tt.thoi_diem_kiem_tra }),
          JSON.stringify({ loai_nghia_vu: tt.loai_nghia_vu, ten_thu_tuc: tt.ten_thu_tuc }),
          null,
          (tt.danh_muc_ap_dung || []).join(',') || null,
          null,
          vFrom,
          vTo,
          tt.tinh_trang || 'CON_HIEU_LUC',
        );
        for (const hs of tt.ho_so_bat_buoc || []) {
          if (hs.id_dieu) insAnchor.run(normId, hs.id_dieu, 'CAN_CU_CHINH');
        }
        for (const m of tt.truong_hop_mien_giam || []) {
          if (m.id_dieu) {
            const mienNormId = `norm:mien:${tt.id}:${m.loai_mien || m.id_dieu}`;
            insNorm.run(
              mienNormId,
              tt.van_ban_chu_dao?.[0]?.slug || tt.id,
              PHAM_VI_AP_DUNG.HAI_QUAN_XNK,
              LOAI_MENH_DE.QUYEN_MIEN,
              JSON.stringify({ loai_mien: m.loai_mien || 'MIEN_GIAM' }),
              JSON.stringify({ mo_ta: m.mo_ta || '' }),
              null,
              null,
              null,
              vFrom,
              vTo,
              tt.tinh_trang || 'CON_HIEU_LUC',
            );
            insAnchor.run(mienNormId, m.id_dieu, 'NGOAI_LE_NGUONG');
            insEdge.run(mienNormId, normId, 'NGOAI_LE_CUA', 1.35, vFrom, vTo, JSON.stringify({ loai_mien: m.loai_mien || null }));
          }
        }
      }

      for (const vv of pvtmDist?.vu_viec || []) {
        const normId = `norm:pvtm:${vv.ma_vu_viec}`;
        insNorm.run(
          normId,
          vv.chuoi_quyet_dinh?.[0]?.slug || vv.ma_vu_viec,
          PHAM_VI_AP_DUNG.HAI_QUAN_XNK,
          LOAI_MENH_DE.PVTM_THUE,
          JSON.stringify({ xuat_xu_bi_ap: vv.xuat_xu_bi_ap || [], loai_bien_phap: vv.loai_bien_phap }),
          JSON.stringify({ dai_thue_suat_phan_tram: vv.dai_thue_suat_phan_tram || null }),
          null,
          (vv.ma_hs || []).slice(0, 64).join(',') || null,
          null,
          kiemNgayOrMax(vv.hieu_luc_tu, '1970-01-01'),
          kiemNgayOrMax(vv.het_hieu_luc_tu, '9999-12-31'),
          vv.trang_thai === 'HET_HIEU_LUC' ? 'HET_HIEU_LUC' : 'CON_HIEU_LUC',
        );
      }

      for (const fta of xuatXuFtaDist?.hiep_dinh || []) {
        const normId = `norm:${fta.id}`;
        insNorm.run(
          normId,
          fta.van_ban?.[0]?.slug || fta.id,
          PHAM_VI_AP_DUNG.HAI_QUAN_XNK,
          LOAI_MENH_DE.XUAT_XU_FTA,
          JSON.stringify({ ma_fta: fta.ma_fta, mau_co: fta.mau_co || [] }),
          JSON.stringify({ ten_hiep_dinh: fta.ten_hiep_dinh }),
          null,
          null,
          null,
          kiemNgayOrMax(fta.hieu_luc_tu, '1970-01-01'),
          kiemNgayOrMax(fta.het_hieu_luc_tu, '9999-12-31'),
          fta.tinh_trang || 'CON_HIEU_LUC',
        );
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Biên dịch toàn bộ bảng `legal_norms` + `norm_edges` sang mảng CSR trong RAM (0 BigInt).
   */
  function bienDichCsrQuyPham() {
    const norms = db.prepare('SELECT * FROM legal_norms ORDER BY norm_id ASC').all();
    const edges = db.prepare('SELECT * FROM norm_edges ORDER BY src_id ASC, dst_id ASC').all();
    const N = norms.length;
    const idToIdx = new Map();
    const domainMask = new Uint8Array(N); // 1=HAI_QUAN_XNK, 2=THUE_NOI_DIA_HOA_DON, 3=CHUNG_TOAN_QUOC
    for (let i = 0; i < N; i += 1) {
      idToIdx.set(norms[i].norm_id, i);
      const pv = norms[i].pham_vi_ap_dung;
      domainMask[i] = pv === PHAM_VI_AP_DUNG.THUE_NOI_DIA_HOA_DON
        ? 2
        : pv === PHAM_VI_AP_DUNG.CHUNG_TOAN_QUOC
          ? 3
          : 1;
    }
    const buckets = Array.from({ length: N }, () => []);
    for (const e of edges) {
      const u = idToIdx.get(e.src_id);
      const v = idToIdx.get(e.dst_id);
      if (u === undefined || v === undefined) continue;
      const eCode = LOAI_CANH_MENH_DE[e.edge_type] || 5;
      buckets[u].push({ to: v, w: Number(e.weight || 1.0), type: eCode });
    }
    const rowPtr = new Int32Array(N + 1);
    let totalEdges = 0;
    for (let i = 0; i < N; i += 1) {
      rowPtr[i] = totalEdges;
      totalEdges += buckets[i].length;
    }
    rowPtr[N] = totalEdges;
    const colIdx = new Int32Array(totalEdges);
    const weights = new Float64Array(totalEdges);
    const edgeTypes = new Uint8Array(totalEdges);
    let cursor = 0;
    for (let i = 0; i < N; i += 1) {
      for (const item of buckets[i]) {
        colIdx[cursor] = item.to;
        weights[cursor] = item.w;
        edgeTypes[cursor] = item.type;
        cursor += 1;
      }
    }
    return {
      schema: NORM_GRAPH_SCHEMA,
      so_menh_de: N,
      so_canh: totalEdges,
      norms,
      idToIdx,
      domainMask,
      rowPtr,
      colIdx,
      weights,
      edgeTypes,
    };
  }

  const qTaiNgay = db.prepare(`
    SELECT n.*, GROUP_CONCAT(a.unit_eid || '|' || a.vai_tro_neo, ';') AS anchors
    FROM legal_norms n
    LEFT JOIN norm_unit_anchors a ON a.norm_id = n.norm_id
    WHERE n.valid_from <= ? AND ? < n.valid_to
    GROUP BY n.norm_id
    ORDER BY n.valid_from DESC, n.norm_id ASC
  `);

  function truyVanTaiNgay(taiNgay, { loaiMenhDe = null, phamViApDung = null } = {}) {
    const ngay = kiemNgayOrMax(taiNgay);
    const rows = qTaiNgay.all(ngay, ngay);
    return rows.filter((r) => {
      if (loaiMenhDe && r.loai_menh_de !== loaiMenhDe) return false;
      if (phamViApDung && r.pham_vi_ap_dung !== phamViApDung) return false;
      return true;
    });
  }

  function layNgoaiLeVaKhacPhuc(normId, taiNgay = null) {
    const rows = db.prepare(`
      SELECT e.edge_type, e.weight, n.*, u.verbatim_nfc, u.trang_dau, u.trang_cuoi, u.van_sha256, u.sha256_pdf, u.unit_eid
      FROM norm_edges e
      JOIN legal_norms n ON n.norm_id = e.src_id
      LEFT JOIN norm_unit_anchors a ON a.norm_id = n.norm_id
      LEFT JOIN legal_units u ON u.unit_eid = a.unit_eid
      WHERE e.dst_id = ? AND e.edge_type IN ('NGOAI_LE_CUA', 'KHAC_PHUC_CHO')
      ORDER BY e.weight DESC, n.norm_id ASC
    `).all(normId);
    if (!taiNgay) return rows;
    const ngay = kiemNgayOrMax(taiNgay);
    return rows.filter((r) => r.valid_from <= ngay && ngay < r.valid_to);
  }

  function layNgoaiLeVaKhacPhucTheoDieuKhoan(slug, dieu, khoan = null, taiNgay = null) {
    const candidates = khoan != null
      ? [`norm:${slug}:d${dieu}:k${khoan}`, `norm:${slug}:d${dieu}`]
      : [];
    const seen = new Map();
    for (const nid of candidates) {
      for (const r of layNgoaiLeVaKhacPhuc(nid, taiNgay)) {
        if (!seen.has(r.norm_id)) seen.set(r.norm_id, r);
      }
    }
    if (seen.size === 0) {
      const prefix = `norm:${slug}:d${dieu}%`;
      const matchedIds = db.prepare('SELECT norm_id FROM legal_norms WHERE norm_id LIKE ? LIMIT 8').all(prefix);
      for (const row of matchedIds) {
        for (const r of layNgoaiLeVaKhacPhuc(row.norm_id, taiNgay)) {
          if (!seen.has(r.norm_id)) seen.set(r.norm_id, r);
        }
      }
    }
    return [...seen.values()];
  }

  function thongKe() {
    return {
      schema: NORM_GRAPH_SCHEMA,
      so_units: Number(db.prepare('SELECT COUNT(*) AS c FROM legal_units').get().c || 0),
      so_norms: Number(db.prepare('SELECT COUNT(*) AS c FROM legal_norms').get().c || 0),
      so_anchors: Number(db.prepare('SELECT COUNT(*) AS c FROM norm_unit_anchors').get().c || 0),
      so_edges: Number(db.prepare('SELECT COUNT(*) AS c FROM norm_edges').get().c || 0),
    };
  }

  return {
    schema: NORM_GRAPH_SCHEMA,
    db,
    napTuKho,
    bienDichCsrQuyPham,
    truyVanTaiNgay,
    layNgoaiLeVaKhacPhuc,
    layNgoaiLeVaKhacPhucTheoDieuKhoan,
    thongKe,
    close() { db.close(); },
  };
}

export async function taoKhoDoThiMenhDeSqlite(opts = {}) {
  const { DatabaseSync } = await import('node:sqlite');
  return taoInstanceTuDatabaseSync(DatabaseSync, opts);
}

export function taoBoChiMucDoThiQuyPham(opts = {}) {
  const { DatabaseSync } = requireNode('node:sqlite');
  return taoInstanceTuDatabaseSync(DatabaseSync, opts);
}

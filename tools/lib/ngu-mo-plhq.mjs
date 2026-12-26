// Quy trình "Dream Data" — Ngủ mơ an toàn có cổng kiểm khớp từng ký tự (`ngu-mo-plhq@1`):
//   - Pha 1 (Tất định, 0 token LLM): Quét trôi vân tay SHA-256 (`Fingerprint Drift`) trên toàn bộ trích dẫn điều khoản,
//     phát hiện văn bản nguồn A có quan hệ sửa đổi/bãi bỏ nhưng thiếu cạnh `sua-doi-dieu`, và gom cụm văn bản mồ côi
//     chưa có hồ sơ Wiki theo nhánh `cay-xnk` để xếp lịch tổng hợp ban đêm.
//   - Pha 2 (Cách ly `data/dream-de-xuat/*.dream.json`): Lưu trữ và kiểm định nghiêm ngặt các đề xuất tổng hợp ngữ nghĩa
//     bằng chuẩn truy vết nguồn gốc `W3C PROV-O` + Cổng kiểm khớp từng ký tự (`luatdo`: `slice(start, end) === trich_nguyen_van`)
//     + Cổng phản biện chéo khác dòng mô hình (`dong_mo_hinh_viet !== dong_mo_hinh_soat_cheo`).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { chuanCanh, homNay, khoa, LUOC_DO_PHIEN_BAN, napSo, ROOT } from './registry.mjs';
import { docDieuKhoanDayDu, dungDieuKhoan } from './dieu-khoan-dist.mjs';
import { napSuaDoiDieu } from './sua-doi-dieu.mjs';
import { dungThuTucChuyenNganh } from './thu-tuc-chuyen-nganh.mjs';
import { dungXuatXuFta } from './xuat-xu-fta.mjs';
import { dungPhongVeThuongMai } from './phong-ve-thuong-mai.mjs';
import { dungWikiDist } from './wiki-dist.mjs';
import { idDieuKhoan, LOP_DU_LIEU, tinhVanTay } from './van-tay.mjs';
import { laTbTchq } from '../trich-dieu-khoan.mjs';

export const CHUAN_NGU_MO = 'ngu-mo-plhq@1';
export const CHUAN_NGU_MO_V2 = 'ngu-mo-plhq@2';
export const TRANG_THAI_DREAM = Object.freeze(['DE_XUAT', 'DA_SOAT_CHEO', 'DA_DUYET', 'TU_CHOI']);
export const LOAI_DE_XUAT_DREAM = Object.freeze([
  'HO_SO_WIKI_MOI',
  'CAP_NHAT_WIKI_DO_LUAT_DOI',
  'CANH_QUAN_HE_UNG_VIEN',
  'TOM_TAT_DIEM_MU_KHACH_HOI',
]);

const RE_TU_CAM_HS_API = /(?<![\p{L}\p{N}])(?:áp\s+mã\s+hs\s+cho\s+mặt\s+hàng|quy\s+tắc\s+gir\s*[1-6]|thuế\s+suất\s+mfn\s+\d+\s*%)(?![\p{L}\p{N}])/iu;
const RE_HEX64 = /^[0-9a-f]{64}$/;

function xayBanDoDieuNguonA(dieuKhoanDist, root = null) {
  const byId = new Map();
  const byCapDieu = new Map();
  for (const vb of dieuKhoanDist?.nguyen_van_nguon_a || []) {
    for (const dk of vb.dieu_khoan || []) {
      const id = dk.id || idDieuKhoan(vb.slug, dk.dieu, dk.khoan, dk.diem, dk.phan);
      const rec = { ...dk, id, so_hieu: vb.so_hieu, slug: vb.slug, tinh_trang_vb: vb.tinh_trang };
      byId.set(id, rec);
      const capDieu = idDieuKhoan(vb.slug, dk.dieu, null, null, dk.phan);
      let arr = byCapDieu.get(capDieu);
      if (!arr) {
        arr = [];
        byCapDieu.set(capDieu, arr);
      }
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
          trang_thai_dieu: existing?.trang_thai_dieu || 'NGUYEN_BAN',
        });
      }
    }
  }
  return { byId, byCapDieu };
}

/**
 * 1A. Quét trôi vân tay SHA-256 (`Fingerprint Drift`) & cảnh báo điều khoản bị sửa đổi/bãi bỏ/tạm ngưng
 * trên toàn bộ trích dẫn trong `thu-tuc`, `xuat-xu-fta`, `pvtm` và `sua-doi-dieu`.
 */
export function quetLechVanTayDieuKhoan(so, root = ROOT, today = homNay(), bundles = {}) {
  const dieuKhoan = bundles.dieuKhoan || dungDieuKhoan(so, root, today);
  const thuTuc = bundles.thuTuc || dungThuTucChuyenNganh(so, root, today);
  const fta = bundles.xuatXuFta || dungXuatXuFta(so, root, today);
  const pvtm = bundles.pvtm || dungPhongVeThuongMai(so, root, today);
  const sdd = bundles.suaDoiDieu || napSuaDoiDieu(root);

  const { byId, byCapDieu } = xayBanDoDieuNguonA(dieuKhoan, root);
  const lechVanTay = [];
  const canhBaoBienDongDieu = [];
  let tongDiemKiem = 0;

  const kiemMotThamChieu = (nguonHoSo, maHoSo, idDieu, vanDaLuu) => {
    if (!idDieu) return;
    tongDiemKiem += 1;
    const hit = byId.get(idDieu) || (byCapDieu.get(idDieu)?.[0] ?? null);
    if (!hit) {
      lechVanTay.push({
        nguon_ho_so: nguonHoSo,
        ma_ho_so: maHoSo,
        id_dieu: idDieu,
        loai_loi: 'MAT_DIEU_KHOAN_NGUON_A',
      });
      return;
    }
    const actualVan = hit.van || tinhVanTay(hit.noi_dung || '');
    if (vanDaLuu && RE_HEX64.test(vanDaLuu) && vanDaLuu !== actualVan) {
      lechVanTay.push({
        nguon_ho_so: nguonHoSo,
        ma_ho_so: maHoSo,
        id_dieu: idDieu,
        loai_loi: 'LECH_SHA256_VAN_DIEU',
        van_da_luu: vanDaLuu,
        van_hien_tai: actualVan,
      });
    }
    if (hit.trang_thai_dieu === 'DA_BAI_BO' || hit.trang_thai_dieu === 'TAM_NGUNG' || hit.tinh_trang_vb === 'TAM_NGUNG_HIEU_LUC') {
      canhBaoBienDongDieu.push({
        nguon_ho_so: nguonHoSo,
        ma_ho_so: maHoSo,
        id_dieu: idDieu,
        so_hieu: hit.so_hieu,
        trang_thai_dieu: hit.trang_thai_dieu || 'NGUYEN_BAN',
        tinh_trang_vb: hit.tinh_trang_vb,
      });
    }
  };

  for (const tt of thuTuc?.thu_tuc || []) {
    for (const hs of tt.ho_so_bat_buoc || []) {
      kiemMotThamChieu('thu-tuc:ho-so', tt.id || tt.ma_thu_tuc, hs.id_dieu, hs.van_dieu);
    }
    if (tt.thoi_han_giai_quyet?.id_dieu) {
      kiemMotThamChieu('thu-tuc:sla', tt.id || tt.ma_thu_tuc, tt.thoi_han_giai_quyet.id_dieu, tt.thoi_han_giai_quyet.van_dieu);
    }
    for (const mg of tt.truong_hop_mien_giam || []) {
      if (mg.id_dieu) kiemMotThamChieu('thu-tuc:mien-giam', tt.id || tt.ma_thu_tuc, mg.id_dieu, mg.van_dieu);
    }
  }

  for (const qt of fta?.quy_tac_tham_dinh_co || []) {
    for (const cc of qt.can_cu_dieu_khoan || []) {
      kiemMotThamChieu('xuat-xu-fta:quy-tac-co', qt.id || qt.ma_quy_tac, cc.id_dieu, cc.van_dieu);
    }
  }

  for (const vv of pvtm?.vu_viec || []) {
    for (const qd of vv.quyet_dinh_hien_hanh || []) {
      if (qd.id_dieu) kiemMotThamChieu('pvtm', vv.id || vv.ma_vu_viec, qd.id_dieu, qd.van_dieu);
    }
  }

  for (const rec of sdd?.banGhi || []) {
    for (const td of rec.tac_dong || []) {
      if (td.id_dieu_nguon && td.van_dieu_nguon) {
        kiemMotThamChieu('sua-doi-dieu', rec.van_ban_nguon, td.id_dieu_nguon, td.van_dieu_nguon);
      }
    }
  }

  return {
    tong_diem_kiem: tongDiemKiem,
    so_lech_van_tay: lechVanTay.length,
    lech_van_tay: lechVanTay,
    so_canh_bao_bien_dong: canhBaoBienDongDieu.length,
    canh_bao_bien_dong: canhBaoBienDongDieu,
  };
}

/**
 * 1B & 1C. Pha Ngủ Mơ Tất Định (`0 token LLM`):
 *   - Quét trôi vân tay SHA-256.
 *   - Tìm văn bản nguồn A đã có điều khoản nhưng có quan hệ `sua_doi`/`bai_bo`/`tam_ngung` chưa bóc được cạnh cấp điều.
 *   - Gom cụm văn bản còn hiệu lực mồ côi (chưa có trang Wiki tổng hợp) theo nhánh `cay-xnk` và xếp hạng độ ưu tiên.
 */
export function kiemTraTrangConceptDirty(root = ROOT, dieuKhoanDist = null, so = null) {
  const conceptsDir = join(root, 'wiki', 'concepts');
  if (!existsSync(conceptsDir)) {
    return {
      chuan: CHUAN_NGU_MO_V2,
      tong_trang_co_dep_units: 0,
      tong_diem_neo_dep_units: 0,
      so_trang_dirty: 0,
      trang_dirty: [],
    };
  }
  const dk = dieuKhoanDist || dungDieuKhoan(so || napSo(root), root, homNay());
  const { byId } = xayBanDoDieuNguonA(dk, root);
  const files = readdirSync(conceptsDir).filter((f) => f.endsWith('.md')).sort();
  let tongTrang = 0;
  let tongDiem = 0;
  const trangDirty = [];

  for (const f of files) {
    const raw = readFileSync(join(conceptsDir, f), 'utf8');
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fmMatch) continue;
    let fm;
    try {
      fm = yaml.load(fmMatch[1]);
    } catch {
      continue;
    }
    const deps = Array.isArray(fm?.dep_units) ? fm.dep_units : [];
    if (deps.length === 0) continue;
    tongTrang += 1;
    const lechMuc = [];
    for (const dep of deps) {
      const unitEid = String(dep?.unit_eid || '').trim();
      const shaSaved = String(dep?.sha256 || '').trim().toLowerCase();
      if (!unitEid) continue;
      tongDiem += 1;
      const hit = byId.get(unitEid);
      if (!hit) {
        lechMuc.push({ unit_eid: unitEid, ly_do: 'THIEU_UNIT_EID', sha_da_luu: shaSaved, sha_hien_tai: null });
        continue;
      }
      const actualSha = hit.van_sha256 || tinhVanTay(hit.noi_dung || '');
      if (actualSha !== shaSaved) {
        lechMuc.push({ unit_eid: unitEid, ly_do: 'LECH_SHA256_DEP_UNIT', sha_da_luu: shaSaved, sha_hien_tai: actualSha });
      }
    }
    if (lechMuc.length > 0) {
      trangDirty.push({
        file: `wiki/concepts/${f}`,
        id: fm.id || f.replace(/\.md$/, ''),
        so_muc_lech: lechMuc.length,
        chi_tiet: lechMuc,
      });
    }
  }

  return {
    chuan: CHUAN_NGU_MO_V2,
    tong_trang_co_dep_units: tongTrang,
    tong_diem_neo_dep_units: tongDiem,
    so_trang_dirty: trangDirty.length,
    trang_dirty: trangDirty,
  };
}

export function chayNguMoTatDinh(so, root = ROOT, today = homNay(), bundles = {}) {
  const t0 = performance.now();
  const dieuKhoan = bundles.dieuKhoan || dungDieuKhoan(so, root, today);
  const wiki = bundles.wiki || dungWikiDist(so, root, today);
  const sdd = bundles.suaDoiDieu || napSuaDoiDieu(root);

  const vanTayRes = quetLechVanTayDieuKhoan(so, root, today, { ...bundles, dieuKhoan, suaDoiDieu: sdd });
  const kiemDepUnitsWiki = kiemTraTrangConceptDirty(root, dieuKhoan, so);

  const dkSlugs = new Set((dieuKhoan?.nguyen_van_nguon_a || []).map((v) => v.slug));
  const dkClauseCountBySlug = new Map((dieuKhoan?.nguyen_van_nguon_a || []).map((v) => [v.slug, (v.dieu_khoan || []).length]));
  const sddNguonKhoa = new Set((sdd?.banGhi || []).map((r) => khoa(r.van_ban_nguon)));

  const wikiMentionedKhoa = new Set();
  for (const ch of wiki?.chunks?.chunks || []) {
    for (const ref of ch.van_ban_lien_quan || []) {
      const sh = typeof ref === 'string' ? ref : ref?.so_hieu;
      if (sh) wikiMentionedKhoa.add(khoa(sh));
    }
  }

  const dreamDir = join(root, 'data', 'dream-de-xuat');
  const dreamSlugs = new Set(
    existsSync(dreamDir)
      ? readdirSync(dreamDir).filter((f) => f.endsWith('.dream.json')).map((f) => f.replace(/\.dream\.json$/, ''))
      : [],
  );

  const thieuSuaDoiDieu = [];
  const cumMoCoiTheoNhanh = new Map();
  let tongVanBanMoCoiConHl = 0;
  let tongTbTchqMoCoiConHl = 0;
  let tongQuyPhamMoCoiConHl = 0;
  let tongQuyPhamCoNguonA = 0;
  let daCoDreamPha2 = 0;

  for (const d of so.vanBan || []) {
    const k = khoa(d.so_hieu);
    const hasSuaDoi = ['sua_doi', 'bai_bo', 'tam_ngung'].some((nhom) => (d.quan_he?.[nhom] || []).some((x) => chuanCanh(x)));
    if (hasSuaDoi && dkSlugs.has(d._slug) && !sddNguonKhoa.has(k)) {
      thieuSuaDoiDieu.push({
        so_hieu: d.so_hieu,
        slug: d._slug,
        tinh_trang: d.tinh_trang,
        so_dieu_nguon_a: dkClauseCountBySlug.get(d._slug) || 0,
      });
    }

    if (d.tinh_trang === 'CON_HIEU_LUC' && !wikiMentionedKhoa.has(k)) {
      tongVanBanMoCoiConHl += 1;
      const isTb = laTbTchq(d) || (d.loai === 'THONG_BAO' && /TB-(?:TCHQ|CHQ)/i.test(String(d.so_hieu || '')));
      const coDieuNguonA = dkSlugs.has(d._slug);
      if (isTb) {
        tongTbTchqMoCoiConHl += 1;
      } else {
        tongQuyPhamMoCoiConHl += 1;
        if (coDieuNguonA) {
          tongQuyPhamCoNguonA += 1;
          if (dreamSlugs.has(d._slug)) daCoDreamPha2 += 1;
        }
      }
      // Ưu tiên cao cho văn bản nguồn A đã có điều khoản nguyên văn hoặc có bảng danh_muc_hs
      const coDanhMucHs = Boolean(d.danh_muc_hs);
      if (coDieuNguonA || coDanhMucHs) {
        const nhanhChinh = (d.nhanh && d.nhanh[0]) ? d.nhanh[0] : 'chua-phan-loai';
        let bucket = cumMoCoiTheoNhanh.get(nhanhChinh);
        if (!bucket) {
          bucket = { nhanh: nhanhChinh, so_van_ban_uu_tien: 0, van_ban_mau: [] };
          cumMoCoiTheoNhanh.set(nhanhChinh, bucket);
        }
        bucket.so_van_ban_uu_tien += 1;
        if (bucket.van_ban_mau.length < 8) {
          bucket.van_ban_mau.push({
            so_hieu: d.so_hieu,
            slug: d._slug,
            ngay_ban_hanh: d.ngay_ban_hanh || null,
            so_dieu_nguon_a: dkClauseCountBySlug.get(d._slug) || 0,
            co_danh_muc_hs: coDanhMucHs,
          });
        }
      }
    }
  }

  const goiViecTongHop = [...cumMoCoiTheoNhanh.values()]
    .sort((a, b) => b.so_van_ban_uu_tien - a.so_van_ban_uu_tien || a.nhanh.localeCompare(b.nhanh));

  return {
    chuan: CHUAN_NGU_MO,
    chuan_v2: CHUAN_NGU_MO_V2,
    phien_ban: today,
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    lop_du_lieu: LOP_DU_LIEU.KY_THUAT,
    kiem_van_tay: vanTayRes,
    kiem_dep_units_wiki: kiemDepUnitsWiki,
    thieu_sua_doi_dieu: {
      tong: thieuSuaDoiDieu.length,
      danh_sach: thieuSuaDoiDieu.slice(0, 30),
    },
    van_ban_mo_coi: {
      tong_con_hieu_luc_chua_co_wiki: tongVanBanMoCoiConHl,
      tong_tb_tchq_chua_co_wiki: tongTbTchqMoCoiConHl,
      tong_quy_pham_chua_co_wiki: tongQuyPhamMoCoiConHl,
      tong_quy_pham_co_nguon_a: tongQuyPhamCoNguonA,
      da_co_dream_pha_2: daCoDreamPha2,
      con_lai_pha_2: Math.max(0, tongQuyPhamCoNguonA - daCoDreamPha2),
      so_nhanh_uu_tien_co_nguon_a: goiViecTongHop.length,
      goi_viec_tong_hop: goiViecTongHop.slice(0, 20),
    },
    thoi_gian_ms: Number((performance.now() - t0).toFixed(3)),
  };
}

export function chuanHoaHoMoHinh(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (/(?:^|[\s/_.:-])(?:gemini|gemma|palm)/.test(s)) return 'google-gemini';
  if (/(?:^|[\s/_.:-])(?:claude|anthropic|sonnet|opus|haiku)/.test(s)) return 'anthropic-claude';
  if (/(?:^|[\s/_.:-])(?:gpt|openai|chatgpt|o1|o3|o4)/.test(s)) return 'openai-gpt';
  if (/(?:^|[\s/_.:-])(?:qwen|tongyi|alibaba)/.test(s)) return 'alibaba-qwen';
  if (/(?:^|[\s/_.:-])(?:deepseek)/.test(s)) return 'deepseek';
  if (/(?:^|[\s/_.:-])(?:llama|meta)/.test(s)) return 'meta-llama';
  if (/(?:^|[\s/_.:-])(?:mistral|mixtral|codestral)/.test(s)) return 'mistral';
  if (/(?:^|[\s/_.:-])(?:grok|xai)/.test(s)) return 'xai-grok';
  return s.split(/[-_/:.\s]+/)[0] || s;
}

/**
 * Cổng Kép kiểm định một Đề xuất Ngủ mơ cách ly (`data/dream-de-xuat/*.dream.json`):
 *   - Cổng 1 (Bắt buộc mọi trạng thái): Khớp 100% `noi_dung.slice(start, end) === trich_nguyen_van`, khớp `SHA-256`,
 *     tồn tại văn bản trong `registry/`, không vi phạm ranh giới `0%` chồng lấn `hs-code-api`, đủ thẻ `prov` chuẩn `W3C PROV-O`.
 *   - Cổng 2 (Khi `yeuCauDuyetCheo = true` hoặc `trang_thai === 'DA_DUYET'`): Bắt buộc `dong_mo_hinh_soat_cheo` khác `dong_mo_hinh_viet`
 *     và `ket_qua_soat_cheo === 'DAT'`.
 */
export function kiemTraDeXuatDream(so, root = ROOT, proposal, {
  dieuKhoanDist = null,
  yeuCauDuyetCheo = false,
} = {}) {
  const loi = [];
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) {
    return { hopLe: false, loi: ['Đề xuất Dream phải là JSON object hợp lệ.'] };
  }

  if (proposal.chuan_dream !== CHUAN_NGU_MO) {
    loi.push(`chuan_dream "${proposal.chuan_dream}" phải là "${CHUAN_NGU_MO}".`);
  }
  if (!proposal.id || !/^dream:[a-z0-9-]+$/.test(String(proposal.id))) {
    loi.push(`id "${proposal.id}" phải theo mẫu "dream:<slug>".`);
  }
  if (!TRANG_THAI_DREAM.includes(proposal.trang_thai)) {
    loi.push(`trang_thai "${proposal.trang_thai}" không hợp lệ (${TRANG_THAI_DREAM.join(', ')}).`);
  }
  if (!LOAI_DE_XUAT_DREAM.includes(proposal.loai_de_xuat)) {
    loi.push(`loai_de_xuat "${proposal.loai_de_xuat}" không hợp lệ.`);
  }
  if (typeof proposal.tom_tat_de_xuat !== 'string' || !proposal.tom_tat_de_xuat.trim()) {
    loi.push('tom_tat_de_xuat phải là chuỗi không rỗng.');
  } else if (RE_TU_CAM_HS_API.test(proposal.tom_tat_de_xuat)) {
    loi.push('Vi phạm ranh giới 0% chồng lấn hs-code-api trong tom_tat_de_xuat.');
  }

  // Kiểm thẻ nguồn gốc W3C PROV-O (`prov`)
  const prov = proposal.prov;
  if (!prov || typeof prov !== 'object') {
    loi.push('Thiếu thẻ truy vết nguồn gốc prov (chuẩn W3C PROV-O).');
  } else {
    if (typeof prov.sinh_boi !== 'string' || !prov.sinh_boi.trim()) {
      loi.push('prov.sinh_boi phải là chuỗi không rỗng.');
    }
    if (typeof prov.dong_mo_hinh_viet !== 'string' || !prov.dong_mo_hinh_viet.trim()) {
      loi.push('prov.dong_mo_hinh_viet phải ghi rõ họ mô hình sinh bản nháp.');
    }
    if (typeof prov.thoi_diem_tao !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(prov.thoi_diem_tao)) {
      loi.push('prov.thoi_diem_tao phải bắt đầu bằng ngày ISO YYYY-MM-DD.');
    }
    const needCrossReview = yeuCauDuyetCheo || proposal.trang_thai === 'DA_DUYET' || proposal.trang_thai === 'DA_SOAT_CHEO';
    if (needCrossReview) {
      if (typeof prov.dong_mo_hinh_soat_cheo !== 'string' || !prov.dong_mo_hinh_soat_cheo.trim()) {
        loi.push('Cổng phản biện chéo: thiếu prov.dong_mo_hinh_soat_cheo.');
      } else {
        const hoViet = chuanHoaHoMoHinh(prov.dong_mo_hinh_viet);
        const hoSoat = chuanHoaHoMoHinh(prov.dong_mo_hinh_soat_cheo);
        if (!hoViet || !hoSoat || hoSoat === hoViet) {
          loi.push(`Vi phạm Người viết ≠ Người chấm khác họ mô hình: "${prov.dong_mo_hinh_soat_cheo}" (${hoSoat}) trùng họ với "${prov.dong_mo_hinh_viet}" (${hoViet}).`);
        }
      }
      if (proposal.trang_thai === 'DA_DUYET' && prov.ket_qua_soat_cheo !== 'DAT') {
        loi.push('Đề xuất ở trạng thái DA_DUYET bắt buộc có prov.ket_qua_soat_cheo === "DAT".');
      }
    }
  }

  // Cổng máy cứng `luatdo`: 100% bằng chứng phải khớp từng ký tự trên điều khoản nguồn A
  const bangChung = proposal.bang_chung;
  if (!Array.isArray(bangChung) || bangChung.length === 0) {
    loi.push('bang_chung phải là mảng có ít nhất 1 trích dẫn điều khoản nguồn bậc A.');
  } else {
    const dk = dieuKhoanDist || dungDieuKhoan(so, root, homNay());
    const { byId, byCapDieu } = xayBanDoDieuNguonA(dk, root);

    bangChung.forEach((bc, idx) => {
      const pfx = `bang_chung[${idx}]`;
      if (!bc || typeof bc !== 'object') {
        loi.push(`${pfx}: không phải object.`);
        return;
      }
      const kVb = khoa(bc.so_hieu);
      const doc = kVb ? so.theoKhoa.get(kVb)?.[0] : null;
      if (!doc) {
        loi.push(`${pfx}: văn bản "${bc.so_hieu}" không tồn tại trong registry/.`);
        return;
      }
      if (
        (doc.tinh_trang === 'HET_HIEU_LUC' || doc.tinh_trang === 'TAM_NGUNG_HIEU_LUC' || doc.tinh_trang === 'CHUA_CO_HIEU_LUC')
        && bc.cho_phep_lich_su !== true
      ) {
        loi.push(`${pfx}: văn bản "${bc.so_hieu}" đang ${doc.tinh_trang} mà không gắn cờ cho_phep_lich_su: true.`);
      }
      const clause = byId.get(bc.id_dieu) || (byCapDieu.get(bc.id_dieu)?.[0] ?? null);
      if (!clause) {
        loi.push(`${pfx}: không tìm thấy điều khoản nguồn A "${bc.id_dieu}".`);
        return;
      }
      const idDieuStr = String(bc.id_dieu || '').trim();
      const expectedPrefix = `vb:${doc._slug}:d:`;
      if (clause.slug !== doc._slug || !idDieuStr.startsWith(expectedPrefix)) {
        loi.push(`${pfx}: id_dieu "${bc.id_dieu}" (slug "${clause.slug}") không thuộc văn bản "${bc.so_hieu}" (slug "${doc._slug}").`);
        return;
      }
      if ((clause.trang_thai_dieu === 'DA_BAI_BO' || clause.trang_thai_dieu === 'TAM_NGUNG') && bc.cho_phep_lich_su !== true) {
        loi.push(`${pfx}: điều khoản "${bc.id_dieu}" đang ở trạng thái ${clause.trang_thai_dieu} mà không gắn cờ cho_phep_lich_su: true.`);
      }
      const [start, end] = Array.isArray(bc.vi_tri) ? bc.vi_tri : [-1, -1];
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) {
        loi.push(`${pfx}: vi_tri [${start}, ${end}] không hợp lệ.`);
        return;
      }
      const actualSlice = String(clause.noi_dung || '').slice(start, end);
      if (actualSlice !== bc.trich_nguyen_van) {
        loi.push(`${pfx}: lệch trích dẫn từng ký tự (luatdo gate) tại ${bc.id_dieu}[${start}:${end}].`);
      }
      const expectedSha = tinhVanTay(bc.trich_nguyen_van || '');
      if (!RE_HEX64.test(String(bc.van_tay || '')) || bc.van_tay !== expectedSha) {
        loi.push(`${pfx}: van_tay SHA-256 không khớp nội dung trích dẫn.`);
      }
    });
  }

  return { hopLe: loi.length === 0, loi };
}

/**
 * Lưu một bản nháp Dream vào khu cách ly `data/dream-de-xuat/<slug>.dream.json` (chỉ ghi khi qua Cổng 1 ghim byte!).
 */
export function luuDeXuatDream(so, root = ROOT, proposal, opts = {}) {
  const kq = kiemTraDeXuatDream(so, root, proposal, opts);
  if (!kq.hopLe) {
    throw new Error(`Từ chối ghi đề xuất Dream vi phạm cổng kiểm định:\n- ${kq.loi.join('\n- ')}`);
  }
  const slug = String(proposal.id).replace(/^dream:/, '');
  const dir = join(root, 'data', 'dream-de-xuat');
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, `${slug}.dream.json`);
  writeFileSync(filePath, `${JSON.stringify(proposal, null, 2)}\n`, 'utf8');
  return filePath;
}

/**
 * Kiểm tra toàn bộ khu cách ly `data/dream-de-xuat/*.dream.json` (nếu có).
 */
export function kiemTraKhoDreamDeXuat(so, root = ROOT, opts = {}) {
  const dir = join(root, 'data', 'dream-de-xuat');
  if (!existsSync(dir)) {
    return { soTep: 0, hopLe: true, loi: [] };
  }
  const files = readdirSync(dir).filter((f) => f.endsWith('.dream.json')).sort();
  if (files.length === 0) {
    return { soTep: 0, hopLe: true, loi: [] };
  }
  const dk = opts.dieuKhoanDist || dungDieuKhoan(so, root, homNay());
  const loi = [];
  for (const f of files) {
    const rel = `data/dream-de-xuat/${f}`;
    let obj;
    try {
      obj = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    } catch (e) {
      loi.push({ file: rel, msg: `JSON hỏng: ${e.message}` });
      continue;
    }
    const res = kiemTraDeXuatDream(so, root, obj, { ...opts, dieuKhoanDist: dk });
    for (const m of res.loi) {
      loi.push({ file: rel, msg: m });
    }
  }
  return { soTep: files.length, hopLe: loi.length === 0, loi };
}

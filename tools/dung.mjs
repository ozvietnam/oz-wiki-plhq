#!/usr/bin/env node
// Dựng sản phẩm từ sổ đăng ký (không sửa registry/):
//   dist/registry.json      — toàn bộ văn bản + cạnh ngược tính sẵn, cho máy khác dùng (vd hs-code-api)
//   bao-cao/cay-van-ban.md  — cây dữ liệu XNK kèm văn bản và tình trạng
//   bao-cao/quan-he.md      — đồ thị cũ–mới (thay thế, sửa đổi, bãi bỏ, tạm ngưng) theo nhánh, dạng Mermaid
//   dist/hs-index.json        — bảng mã HS ↔ văn bản từ danh-muc/*.csv (docs/luoc-do-danh-muc-hs.md)
//   dist/hs-index-theo-ma.json — bản đảo chiều mã HS → văn bản áp
//   dist/wiki-index.json      — chỉ mục trang wiki/ (summary, concepts, sources)
//   dist/wiki-chunks.json     — các đoạn nội dung wiki/ gắn hiệu lực văn bản liên quan
//   dist/dieu-khoan.json      — điều khoản nguyên văn nguồn A + tóm tắt nháp doc-hieu
//   dist/cas-index.json       — chỉ mục hóa chất theo mã CAS từ danh-muc/*-cas.csv
//   dist/chinh-sach-mo-ta.json — tầng 2 gợi ý chính sách theo mô tả (VUA_SUY_RA) + 25 viết tắt PLHQ
//   dist/xuat-xu-fta.json     — sổ đăng ký pháp lý xuất xứ & FTA (fta-psr@1, LUAT)
//   dist/pvtm.json            — sổ đăng ký lá chắn phòng vệ thương mại (pvtm@1, LUAT)
//   dist/thu-tuc.json         — đồ thị thủ tục chuyên ngành, cổng NSW, SLA & miễn giảm (thu-tuc@1, LUAT)
//   dist/bien-gioi-van-chuyen.json — cửa khẩu nhập 31/2026, biên giới & vận chuyển hải quan (bien-gioi-van-chuyen@1, LUAT)
//   dist/shtt-bien-gioi.json  — bảo hộ SHTT biên giới & ghi nhãn hàng hóa NĐ 37/2026 (shtt-bien-gioi@1, LUAT)
//   dist/ktstq-aeo.json       — KTSTQ 5 năm, lưu giữ hồ sơ, tự khai bổ sung & Doanh nghiệp ưu tiên AEO (ktstq-aeo@1, LUAT)
import { writeFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { napSo, khoa, chuanCanh, dungDoThi, homNay, bacNguon, ROOT, QUAN_HE, LUOC_DO_PHIEN_BAN } from './lib/registry.mjs';
import { dungChiMuc, dungChiMucTheoMa, docBieuThue, docAnhXaAhtn } from './lib/danh-muc.mjs';
import { dungWikiDist } from './lib/wiki-dist.mjs';
import { dungDieuKhoan, dungCasIndex } from './lib/dieu-khoan-dist.mjs';
import { dungChinhSachMoTa } from './lib/chinh-sach-mo-ta.mjs';
import { dungXuatXuFta } from './lib/xuat-xu-fta.mjs';
import { dungPhongVeThuongMai } from './lib/phong-ve-thuong-mai.mjs';
import { dungThuTucChuyenNganh } from './lib/thu-tuc-chuyen-nganh.mjs';
import { dungBienGioiVanChuyen } from './lib/bien-gioi-van-chuyen.mjs';
import { dungShttBienGioi } from './lib/shtt-bien-gioi.mjs';
import { dungKtstqAeo } from './lib/ktstq-aeo.mjs';
import { dungThucThePlhq } from './lib/thuc-the-plhq.mjs';
import { dungDoThiPlhq } from './lib/do-thi-plhq.mjs';
import { LOP_DU_LIEU, tinhVanTay, dungManifest } from './lib/van-tay.mjs';
import { docBanChupDist, dungBangThayDoi } from './lib/bang-thay-doi.mjs';

const BIEU_TUONG = {
  CON_HIEU_LUC: '🟢', HET_HIEU_LUC: '⚫', HET_HIEU_LUC_MOT_PHAN: '🟡', TAM_NGUNG_HIEU_LUC: '⏸️',
  CHUA_CO_HIEU_LUC: '🔵', CHUA_XAC_MINH: '❔',
};
const TEN_TT = {
  CON_HIEU_LUC: 'còn hiệu lực', HET_HIEU_LUC: 'hết hiệu lực', HET_HIEU_LUC_MOT_PHAN: 'hết hiệu lực một phần',
  TAM_NGUNG_HIEU_LUC: 'tạm ngưng', CHUA_CO_HIEU_LUC: 'chưa có hiệu lực', CHUA_XAC_MINH: 'chưa xác minh',
};

export function dungJson(so, today = homNay()) {
  const { nguoc } = dungDoThi(so);
  const strip = (d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith('_')));
  return {
    phien_ban: today,
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    giay_phep: 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/',
    tong: so.vanBan.length,
    van_ban: so.vanBan.map((d) => ({
      id: `vb:${d._slug}`,
      ...strip(d),
      slug: d._slug,
      van: tinhVanTay({
        so_hieu: d.so_hieu,
        ten: d.ten,
        tinh_trang: d.tinh_trang,
        hieu_luc_tu: d.hieu_luc_tu || null,
        het_hieu_luc_tu: d.het_hieu_luc_tu || null,
        quan_he: d.quan_he || null,
      }),
      bac_nguon_cao_nhat: (d.nguon || []).map((n) => bacNguon(n.url, so.nguon)).sort()[0] || null,
      quan_he_nguoc: nguoc.get(khoa(d.so_hieu)) || {},
    })),
  };
}

function link(d) {
  return `[${d.so_hieu}](../${d._file})`;
}

export function veCay(so, today = homNay()) {
  const theoNut = new Map();
  for (const d of so.vanBan) for (const n of d.nhanh || []) {
    if (!theoNut.has(n)) theoNut.set(n, []);
    theoNut.get(n).push(d);
  }
  const lines = [
    `# Cây văn bản pháp luật XNK — ${today}`,
    '',
    `${so.vanBan.length} văn bản. ${Object.entries(BIEU_TUONG).map(([k, v]) => `${v} ${TEN_TT[k]}`).join(' · ')}`,
    '',
    'Sinh tự động từ `registry/` bằng `node tools/dung.mjs`. Đừng sửa tay file này — sửa `registry/` rồi chạy lại.',
    '',
  ];
  const ve = (nodes, depth, cha) => {
    for (const n of nodes || []) {
      const path = cha ? `${cha}/${n.id}` : n.id;
      const docs = (theoNut.get(path) || []).sort((a, b) => String(b.ngay_ban_hanh || '').localeCompare(String(a.ngay_ban_hanh || '')));
      const con = docs.filter((d) => d.tinh_trang !== 'HET_HIEU_LUC').length;
      lines.push(`${'#'.repeat(Math.min(depth + 2, 6))} ${n.ten} \`${path}\``, '');
      if (n.mo_ta) lines.push(`_${n.mo_ta}_`, '');
      if (docs.length) {
        lines.push(`${docs.length} văn bản, ${con} chưa hết hiệu lực.`, '');
        for (const d of docs) lines.push(`- ${BIEU_TUONG[d.tinh_trang] || '❔'} ${link(d)} — ${d.ten}${d.het_hieu_luc_tu ? ` _(hết hiệu lực ${d.het_hieu_luc_tu})_` : ''}`);
        lines.push('');
      } else if (!(n.con || []).length) {
        lines.push('_Chưa có văn bản — điểm mù, xem bao-cao/diem-mu.md._', '');
      }
      ve(n.con, depth + 1, path);
    }
  };
  ve(so.cay, 0, '');
  return lines.join('\n');
}

function idMermaid(s) {
  return `n_${String(s).replace(/[^A-Za-z0-9]/g, '_')}`;
}

export function veQuanHe(so, today = homNay()) {
  const TEN_CANH = { thay_the: 'thay thế', sua_doi: 'sửa đổi', bai_bo: 'bãi bỏ', tam_ngung: 'tạm ngưng', huong_dan: 'hướng dẫn', hop_nhat: 'hợp nhất' };
  const theoGoc = new Map();
  for (const d of so.vanBan) {
    const goc = (d.nhanh || ['chua-phan-loai'])[0].split('/')[0];
    for (const [qh] of Object.entries(QUAN_HE)) {
      if (qh === 'huong_dan') continue; // đồ thị cũ–mới: chỉ quan hệ làm đổi hiệu lực
      for (const raw of d.quan_he?.[qh] || []) {
        const c = chuanCanh(raw);
        if (!c) continue;
        if (!theoGoc.has(goc)) theoGoc.set(goc, []);
        theoGoc.get(goc).push({ tu: d.so_hieu, den: c.so_hieu, qh, pham_vi: c.pham_vi, tu_ngay: c.tu_ngay });
      }
    }
  }
  const ttCua = (s) => so.theoKhoa.get(khoa(s))?.[0]?.tinh_trang;
  const lines = [`# Quan hệ cũ – mới giữa các văn bản — ${today}`, '',
    'Mũi tên đi từ văn bản MỚI tới văn bản bị tác động. Sinh tự động bằng `node tools/dung.mjs`.', ''];
  const tenNhanh = Object.fromEntries(so.cay.map((n) => [n.id, n.ten]));
  for (const [goc, edges] of [...theoGoc.entries()].sort()) {
    lines.push(`## ${tenNhanh[goc] || goc}`, '', '```mermaid', 'flowchart LR');
    const nodes = new Set();
    for (const e of edges) { nodes.add(e.tu); nodes.add(e.den); }
    for (const n of nodes) lines.push(`  ${idMermaid(n)}["${n}<br/>${TEN_TT[ttCua(n)] || 'chưa có trong sổ'}"]`);
    for (const e of edges) lines.push(`  ${idMermaid(e.tu)} -->|${TEN_CANH[e.qh]}${e.pham_vi ? ` ${e.pham_vi}` : ''}${e.tu_ngay ? ` từ ${e.tu_ngay}` : ''}| ${idMermaid(e.den)}`);
    lines.push('```', '');
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const argVal = (flag) => {
    const i = process.argv.indexOf(flag);
    return i !== -1 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : null;
  };
  const inRoot = argVal('--root') || ROOT;
  const outRoot = argVal('--out') || inRoot;
  const prevDistDir = argVal('--prev-dist') || join(inRoot, 'dist');
  const chiDist = process.argv.includes('--chi-dist');
  const prevSnapshot = docBanChupDist(prevDistDir);
  const today = homNay();
  const so = napSo(inRoot);
  mkdirSync(join(outRoot, 'dist'), { recursive: true });
  const regJsonObj = dungJson(so, today);
  writeFileSync(join(outRoot, 'dist', 'registry.json'), JSON.stringify(regJsonObj, null, 2) + '\n');
  if (!chiDist) {
    mkdirSync(join(outRoot, 'bao-cao'), { recursive: true });
    writeFileSync(join(outRoot, 'bao-cao', 'cay-van-ban.md'), veCay(so, today) + '\n');
    writeFileSync(join(outRoot, 'bao-cao', 'quan-he.md'), veQuanHe(so, today) + '\n');
  }
  const cm = dungChiMuc(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'hs-index.json'), JSON.stringify(cm, null, 1) + '\n');
  console.log(`dist/hs-index.json (${cm.van_ban.length} bảng, ${cm.van_ban.reduce((n, v) => n + v.dong.length, 0)} dòng)`);
  // v2: đối chiếu nhóm mã với biểu thuế + mật độ tiền lệ TB-TCHQ (hai nguồn tiền lệ vắng thì bỏ qua phần đó).
  const tienLe8 = (() => {
    try {
      const dong = readFileSync(join(inRoot, 'danh-muc', 'tb-tchq-hs-lookup.csv'), 'utf8').trim().split('\n');
      const m = {};
      for (let i = 1; i < dong.length; i++) {
        const [hs, dem, mau, ngay] = dong[i].split(',');
        if (!hs) continue;
        m[hs.replace(/\./g, '')] = { so_luong: Number(dem) || 0, mau: mau || null, ngay: ngay || null };
      }
      return Object.keys(m).length ? m : null;
    } catch { return null; }
  })();
  const tienLe4 = (() => {
    try {
      const f = readdirSync(join(inRoot, 'data', 'customs', 'processed')).filter((x) => /^tracuuhs-ket-qua-phan-loai-.*\.json$/.test(x)).sort().pop();
      const ds = JSON.parse(readFileSync(join(inRoot, 'data', 'customs', 'processed', f), 'utf8'));
      const m = {};
      for (const x of ds) { const k = String(x.nhom_hs || '').replace(/\./g, ''); if (k.length === 4) m[k] = (m[k] || 0) + 1; }
      return Object.keys(m).length ? m : null;
    } catch { return null; }
  })();
  const cmMa = dungChiMucTheoMa(cm, { bt: docBieuThue(inRoot), tienLe8, tienLe4, anhXaAhtn: docAnhXaAhtn(inRoot) });
  writeFileSync(join(outRoot, 'dist', 'hs-index-theo-ma.json'), JSON.stringify(cmMa, null, 1) + '\n');
  console.log(`dist/hs-index-theo-ma.json (${cmMa.tong_nhom_ma} nhóm mã, ${cmMa.tong_canh} cạnh mã↔văn bản${cmMa.bieu_thue_doi_chieu ? `, ${cmMa.bieu_thue_doi_chieu.nhom_ngoai_bieu_thue} nhóm ngoài biểu thuế` : ''}${cmMa.anh_xa_ahtn_cu ? `, ${cmMa.anh_xa_ahtn_cu.tong_duoc_anh_xa} ánh xạ AHTN cũ` : ''})`);
  const { index: wikiIndex, chunks: wikiChunks } = dungWikiDist(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'wiki-index.json'), JSON.stringify(wikiIndex, null, 1) + '\n');
  writeFileSync(join(outRoot, 'dist', 'wiki-chunks.json'), JSON.stringify(wikiChunks, null, 1) + '\n');
  console.log(`dist/wiki-index.json (${wikiIndex.tong} trang) · dist/wiki-chunks.json (${wikiChunks.tong} đoạn)`);
  const dieuKhoan = dungDieuKhoan(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'dieu-khoan.json'), JSON.stringify(dieuKhoan, null, 1) + '\n');
  console.log(`dist/dieu-khoan.json (${dieuKhoan.thong_ke.so_van_ban_nguon_a} VB nguồn A / ${dieuKhoan.thong_ke.so_dieu_khoan_nguon_a} điều khoản, ${dieuKhoan.thong_ke.so_van_ban_tom_tat_nhap} VB tóm tắt nháp / ${dieuKhoan.thong_ke.so_dieu_khoan_tom_tat_nhap} mục, lọc ${dieuKhoan.thong_ke.so_dong_rac_da_loc} dòng rác)`);
  const casIndex = dungCasIndex(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'cas-index.json'), JSON.stringify(casIndex, null, 1) + '\n');
  console.log(`dist/cas-index.json (${casIndex.thong_ke.so_ma_cas_duy_nhat} mã CAS, ${casIndex.thong_ke.so_dong_khong_co_cas} dòng không CAS)`);
  const chinhSachMoTa = dungChinhSachMoTa(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'chinh-sach-mo-ta.json'), JSON.stringify(chinhSachMoTa, null, 1) + '\n');
  console.log(`dist/chinh-sach-mo-ta.json (${chinhSachMoTa.tong_quy_tac} quy tắc, ${Object.keys(chinhSachMoTa.tu_dien_viet_tat || {}).length} viết tắt)`);
  const xuatXuFta = dungXuatXuFta(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'xuat-xu-fta.json'), JSON.stringify(xuatXuFta, null, 2) + '\n');
  console.log(`dist/xuat-xu-fta.json (${xuatXuFta.tong} hiệp định, chuẩn ${xuatXuFta.chuan_fta})`);
  const pvtm = dungPhongVeThuongMai(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'pvtm.json'), JSON.stringify(pvtm, null, 2) + '\n');
  console.log(`dist/pvtm.json (${pvtm.tong_vu_viec} vụ việc, chuẩn ${pvtm.chuan_pvtm})`);
  const thuTuc = dungThuTucChuyenNganh(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'thu-tuc.json'), JSON.stringify(thuTuc, null, 2) + '\n');
  console.log(`dist/thu-tuc.json (${thuTuc.tong_thu_tuc} thủ tục, chuẩn ${thuTuc.chuan_thu_tuc})`);
  const bienGioi = dungBienGioiVanChuyen(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'bien-gioi-van-chuyen.json'), JSON.stringify(bienGioi, null, 2) + '\n');
  console.log(`dist/bien-gioi-van-chuyen.json (${bienGioi.thong_ke.so_dong_hs_31_2026} mã cửa khẩu, ${bienGioi.thong_ke.so_che_do_van_chuyen} chế độ, chuẩn ${bienGioi.chuan_bien_gioi})`);
  const shtt = dungShttBienGioi(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'shtt-bien-gioi.json'), JSON.stringify(shtt, null, 2) + '\n');
  console.log(`dist/shtt-bien-gioi.json (${shtt.thong_ke.so_quy_trinh_shtt} quy trình SHTT, chuẩn ${shtt.chuan_shtt_bien_gioi})`);
  const ktstqAeo = dungKtstqAeo(so, inRoot, today);
  writeFileSync(join(outRoot, 'dist', 'ktstq-aeo.json'), JSON.stringify(ktstqAeo, null, 2) + '\n');
  console.log(`dist/ktstq-aeo.json (${ktstqAeo.thong_ke.so_van_ban_ktstq} VB KTSTQ, ${ktstqAeo.thong_ke.so_nhom_chung_tu_5_nam} nhóm hồ sơ 5 năm, ${ktstqAeo.thong_ke.so_van_ban_aeo} VB AEO, chuẩn ${ktstqAeo.chuan_ktstq_aeo})`);
  const thucThe = dungThucThePlhq(so, inRoot, today, {
    dieuKhoanDist: dieuKhoan,
    thuTucDist: thuTuc,
    pvtmDist: pvtm,
    casDist: casIndex,
  });
  writeFileSync(join(outRoot, 'dist', 'thuc-the.json'), JSON.stringify(thucThe, null, 1) + '\n');
  console.log(`dist/thuc-the.json (${thucThe.thong_ke.tong_thuc_the} thực thể, ${thucThe.thong_ke.tong_diem_neo_dieu_khoan} điểm neo byte, chuẩn ${thucThe.chuan_thuc_the})`);
  const doThi = dungDoThiPlhq(so, inRoot, today, { dieuKhoan, thuTuc, xuatXuFta, pvtm, wikiIndex, cmMa });
  writeFileSync(join(outRoot, 'dist', 'do-thi-plhq.json'), JSON.stringify(doThi, null, 1) + '\n');
  console.log(`dist/do-thi-plhq.json (${doThi.thong_ke.tong_dinh} đỉnh, ${doThi.thong_ke.tong_canh} cạnh, chuẩn ${doThi.chuan_do_thi})`);
  const bangThayDoi = dungBangThayDoi({
    prevSnapshot,
    curSnapshot: {
      registry: regJsonObj,
      dieuKhoan,
      hsIndexTheoMa: cmMa,
      thuTuc,
      pvtm,
      xuatXuFta,
    },
    today,
  });
  writeFileSync(join(outRoot, 'dist', 'bang-thay-doi.json'), JSON.stringify(bangThayDoi, null, 2) + '\n');
  console.log(`dist/bang-thay-doi.json (${bangThayDoi.che_do_so_sanh}, HS ảnh hưởng: ${bangThayDoi.thong_ke.ma_hs_anh_huong}, chuẩn ${bangThayDoi.chuan_thay_doi})`);
  const manifest = dungManifest({
    distDir: join(outRoot, 'dist'),
    phienBan: today,
    luocDoPhienBan: LUOC_DO_PHIEN_BAN,
    bieuThueDoiChieu: cmMa.bieu_thue_doi_chieu || cm.bieu_thue_doi_chieu || null,
    giayPhep: 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/',
    files: [
      { ten: 'registry.json', lop_du_lieu: LOP_DU_LIEU.LUAT },
      { ten: 'hs-index.json', lop_du_lieu: LOP_DU_LIEU.LUAT },
      {
        ten: 'hs-index-theo-ma.json',
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        truong_lan: {
          ma: LOP_DU_LIEU.LUAT,
          canh_bao_ma: LOP_DU_LIEU.KY_THUAT,
          anh_xa_ahtn_cu: LOP_DU_LIEU.BO_TRO,
          chuyen_tiep_hs_2028: LOP_DU_LIEU.BO_TRO,
          tien_le_tb_tchq: LOP_DU_LIEU.TIEN_LE,
        },
      },
      { ten: 'wiki-index.json', lop_du_lieu: LOP_DU_LIEU.BO_TRO },
      { ten: 'wiki-chunks.json', lop_du_lieu: LOP_DU_LIEU.BO_TRO },
      {
        ten: 'dieu-khoan.json',
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        truong_lan: {
          nguyen_van_nguon_a: LOP_DU_LIEU.LUAT,
          tom_tat_nhap: LOP_DU_LIEU.BO_TRO,
        },
      },
      { ten: 'cas-index.json', lop_du_lieu: LOP_DU_LIEU.LUAT },
      { ten: 'chinh-sach-mo-ta.json', lop_du_lieu: LOP_DU_LIEU.BO_TRO },
      { ten: 'xuat-xu-fta.json', lop_du_lieu: LOP_DU_LIEU.LUAT },
      { ten: 'pvtm.json', lop_du_lieu: LOP_DU_LIEU.LUAT },
      { ten: 'thu-tuc.json', lop_du_lieu: LOP_DU_LIEU.LUAT },
      { ten: 'bien-gioi-van-chuyen.json', lop_du_lieu: LOP_DU_LIEU.LUAT },
      {
        ten: 'shtt-bien-gioi.json',
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        truong_lan: {
          giam_sat_va_tam_dung_thong_quan_shtt: LOP_DU_LIEU.LUAT,
          ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu: LOP_DU_LIEU.LUAT,
          tham_chieu_doi_ung_dau_xuat_khau: LOP_DU_LIEU.BO_TRO,
        },
      },
      {
        ten: 'ktstq-aeo.json',
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        truong_lan: {
          kiem_tra_sau_thong_quan_va_luu_ho_so: LOP_DU_LIEU.LUAT,
          doanh_nghiep_uu_tien_aeo: LOP_DU_LIEU.LUAT,
          quy_trinh_nghiep_vu_tham_khao: LOP_DU_LIEU.BO_TRO,
        },
      },
      { ten: 'thuc-the.json', lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT },
      {
        ten: 'do-thi-plhq.json',
        lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
        truong_lan: {
          BAC_1_CONG_BO: LOP_DU_LIEU.LUAT,
          BAC_2_TAT_DINH: LOP_DU_LIEU.RUT_TU_LUAT,
          BAC_3_BO_TRO: LOP_DU_LIEU.BO_TRO,
        },
      },
      { ten: 'bang-thay-doi.json', lop_du_lieu: LOP_DU_LIEU.LUAT },
    ],
  });
  writeFileSync(join(outRoot, 'dist', 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`dist/manifest.json (${manifest.tong_tep} tệp · ${manifest.chuan_lop_du_lieu})`);
  console.log(
    chiDist
      ? `dist/registry.json (${so.vanBan.length} văn bản · --chi-dist)`
      : `dist/registry.json · bao-cao/cay-van-ban.md · bao-cao/quan-he.md (${so.vanBan.length} văn bản)`,
  );
}

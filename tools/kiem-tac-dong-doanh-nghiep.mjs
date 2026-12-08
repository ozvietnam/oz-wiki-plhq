#!/usr/bin/env node
// Công cụ rà soát Thực thể DOANH_NGHIEP (AP_DUNG_CHO) & Kiểm 2 Trụ Tác động Túi tiền + Danh dự pháp lý.
// Cách dùng:
//   node tools/kiem-tac-dong-doanh-nghiep.mjs [--slug <slug>] [--chu-the DOANH_NGHIEP] [--tai-ngay YYYY-MM-DD] [--json]
import { pathToFileURL } from 'node:url';
import { napSo, ROOT } from './lib/registry.mjs';
import { dungDieuKhoan } from './lib/dieu-khoan-dist.mjs';
import {
  kiemChungTrichXuatTacDong,
  taoBoChiMucDoThiQuyPham,
} from './lib/adapters/norm-graph-sqlite-adapter.mjs';

function phanTichArgs(argv) {
  const args = Array.isArray(argv) ? argv : [];
  const flags = { slug: null, chuThe: 'DOANH_NGHIEP', taiNgay: null, json: false, help: false };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '-h' || a === '--help') { flags.help = true; continue; }
    if (a === '--json') { flags.json = true; continue; }
    if (a === '--slug' && args[i + 1]) { flags.slug = args[++i]; continue; }
    if (a === '--chu-the' && args[i + 1]) { flags.chuThe = args[++i].toUpperCase(); continue; }
    if (a === '--tai-ngay' && args[i + 1]) { flags.taiNgay = args[++i]; continue; }
  }
  return flags;
}

export function chayKiemTacDongDoanhNghiep({
  root = ROOT,
  slug = null,
  chuThe = 'DOANH_NGHIEP',
  taiNgay = null,
} = {}) {
  const so = napSo(root);
  const dk = dungDieuKhoan(so, root);
  const ng = taoBoChiMucDoThiQuyPham();
  try {
    ng.napTuKho({ so, dieuKhoanDist: dk });
    const csr = ng.bienDichCsrQuyPham();
    const toanKho = ng.thongKeTacDongToanKho({ taiNgay });
    const thongKeKho = ng.thongKe();

    // Kiểm chứng 100% điểm neo trích nguyên văn trên tất cả điều khoản có impact_flags > 0
    const unitById = new Map();
    for (const r of ng.db.prepare('SELECT unit_eid, verbatim_nfc, van_sha256 FROM legal_units').all()) {
      unitById.set(r.unit_eid, r);
    }
    let daKiemChung = 0;
    let loiAoGiac = 0;
    const rows = ng.db.prepare(`
      SELECT n.norm_id, n.doc_slug, a.unit_eid, n.tui_tien_json
      FROM legal_norms n
      JOIN norm_unit_anchors a ON a.norm_id = n.norm_id
      WHERE n.impact_flags > 0
    `).all();
    for (const r of rows) {
      const u = unitById.get(r.unit_eid);
      if (!u) continue;
      const tt = r.tui_tien_json ? JSON.parse(r.tui_tien_json) : {};
      const quote = String(u.verbatim_nfc || '').trim();
      const claimedNums = [...(tt.ty_le_phan_tram || []), ...(tt.khung_tien_vnd || [])].slice(0, 4);
      const ver = kiemChungTrichXuatTacDong({ exact_quote: quote, claimed_numbers: claimedNums }, u, null);
      daKiemChung += 1;
      if (!ver.ok) loiAoGiac += 1;
    }

    const hoSoVanBan = slug
      ? ng.layHoSoTacDongDoanhNghiepTheoVanBan(slug, { taiNgay, chuThe, limit: 25 })
      : null;

    return {
      schema: ng.schema,
      phien_ban_luoc_do: ng.phien_ban_luoc_do,
      chu_the: chuThe,
      tai_ngay: taiNgay,
      thong_ke_csdl: thongKeKho,
      csr_bytes: csr.actorMask.byteLength + csr.impactFlags.byteLength,
      tac_dong_toan_kho: toanKho,
      kiem_chung_nguyen_van: {
        da_kiem: daKiemChung,
        loi_ao_giac: loiAoGiac,
      },
      ho_so_van_ban: hoSoVanBan,
    };
  } finally {
    ng.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const flags = phanTichArgs(process.argv.slice(2));
  if (flags.help) {
    console.log('Cách dùng: node tools/kiem-tac-dong-doanh-nghiep.mjs [--slug <slug>] [--chu-the DOANH_NGHIEP] [--tai-ngay YYYY-MM-DD] [--json]');
    process.exit(0);
  }
  const out = chayKiemTacDongDoanhNghiep({
    slug: flags.slug,
    chuThe: flags.chuThe,
    taiNgay: flags.taiNgay,
  });
  if (flags.json) {
    console.log(JSON.stringify(out, null, 2));
  } else {
    const tk = out.tac_dong_toan_kho;
    console.log(`=== KIỂM TÁC ĐỘNG DOANH NGHIỆP (${out.schema} v${out.phien_ban_luoc_do}) · Chủ thể: ${out.chu_the} ===`);
    console.log(`Văn bản có tác động DN: ${tk.so_van_ban_co_tac_dong_doanh_nghiep} · Mệnh đề áp dụng DN: ${tk.tong_menh_de_ap_dung_doanh_nghiep}/${tk.tong_menh_de_co_tac_dong}`);
    console.log(`Kiểm chứng nguyên văn SHA-256: ${out.kiem_chung_nguyen_van.da_kiem} neo, ${out.kiem_chung_nguyen_van.loi_ao_giac} lỗi`);
    console.log('Phân bổ 11 cờ Túi tiền (TT) & Danh dự (DD):', tk.theo_co);
    if (out.ho_so_van_ban) {
      const hs = out.ho_so_van_ban;
      console.log(`\nHồ sơ văn bản [${hs.doc_slug}] (hệ số: ${hs.quy_tac_he_so?.status || 'CHUA_CO'} · DN x${hs.quy_tac_he_so?.org_multiplier ?? '?'}):`);
      console.log(`  - Trụ Túi tiền (${hs.tru_tui_tien.length} mục):`);
      for (const x of hs.tru_tui_tien.slice(0, 8)) {
        console.log(`    • Điều ${x.dieu}${x.khoan != null ? ` K${x.khoan}` : ''}: ${x.ma_tac_dong.join(', ')} (${x.unit_eid})`);
      }
      console.log(`  - Trụ Danh dự & Sinh mạng (${hs.tru_danh_du_sinh_mang.length} mục):`);
      for (const x of hs.tru_danh_du_sinh_mang.slice(0, 8)) {
        console.log(`    • Điều ${x.dieu}${x.khoan != null ? ` K${x.khoan}` : ''} [mức ${x.muc_nghiem_trong}]: ${x.ma_tac_dong.join(', ')} (${x.unit_eid})`);
      }
    }
  }
}

// Kiểm thử Quý 4/2027 (1.10.0 · ktstq-aeo@1 · hs-2028-migration@1 · che_do_hau_kiem) & 24 kịch bản chuẩn Q4.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, LUOC_DO_PHIEN_BAN } from '../lib/registry.mjs';
import { kiemAnhXaAhtn } from '../lib/danh-muc.mjs';
import { docKtstqAeo, kiemTraKtstqAeo, dungKtstqAeo, traQuyDinhKtstqVaAeo } from '../lib/ktstq-aeo.mjs';
import { taoKhoTraCuu, hoiPhapLuat, traChinhSachTheoMaHs } from '../lib/tra-cuu-plhq.mjs';
import { lapHoSoTuanThu } from '../lib/ho-so-tuan-thu.mjs';
import { taoMayChuMcp } from '../mcp-server.mjs';
import { napSo } from '../lib/registry.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name} ${extra}`);
  }
};

const HEX64 = /^[0-9a-f]{64}$/;

const so = napSo(ROOT);
const ktstqRaw = docKtstqAeo(ROOT);
const loiYaml = kiemTraKtstqAeo(ktstqRaw, so, ROOT);
t('Q4-Đ2.0: registry/ktstq-aeo.yaml đạt 0 lỗi kiemTraKtstqAeo trước sổ thật', loiYaml.length === 0, JSON.stringify(loiYaml));

const ktstqBuilt = dungKtstqAeo(so, ROOT, '2026-12-14');
const aeoTt07 = (ktstqBuilt.doanh_nghiep_uu_tien_aeo?.van_ban_khung || []).find((x) => x.so_hieu === '07/2019/TT-BTC');
const aeoTt121 = (ktstqBuilt.doanh_nghiep_uu_tien_aeo?.van_ban_khung || []).find((x) => x.so_hieu === '121/2025/TT-BTC');
const aeoMidJuly = traQuyDinhKtstqVaAeo({ tai_ngay: '2025-07-15', la_doanh_nghiep_aeo: true }, ktstqBuilt);
const midJulyIds = new Set((aeoMidJuly.can_cu_phap_ly_tai_ngay?.van_ban_aeo || []).map((x) => x.id_dieu));
t('Q4-Đ2.1: dungKtstqAeo sinh gói hợp lệ 1.10.0 kèm vân tay SHA-256 & 2 lớp LUAT/BO_TRO',
  ktstqBuilt.luoc_do_phien_ban === '1.10.0'
  && LUOC_DO_PHIEN_BAN === '1.10.0'
  && HEX64.test(ktstqBuilt.van || '')
  && ktstqBuilt.lop_du_lieu_khoi?.kiem_tra_sau_thong_quan_va_luu_ho_so === 'LUAT'
  && ktstqBuilt.lop_du_lieu_khoi?.quy_trinh_nghiep_vu_tham_khao === 'BO_TRO'
  && aeoTt07?.hieu_luc_tu === '2019-03-28'
  && aeoTt121?.id_dieu === 'vb:121-2025-tt-btc:d:2');

t('Q4-Đ2.2: Lưỡng thời biên 2025-07-15 — 167/2025 Đ.1 k.5, k.6 đã hiệu lực từ 01/07/2025 (bỏ 08/2015 Đ.11), k.7 chờ 15/08/2025',
  midJulyIds.has('vb:167-2025-nd-cp:d:1:k:5')
  && midJulyIds.has('vb:167-2025-nd-cp:d:1:k:6')
  && !midJulyIds.has('vb:08-2015-nd-cp:d:11')
  && !midJulyIds.has('vb:167-2025-nd-cp:d:1:k:7'));

const store = await taoKhoTraCuu({ root: ROOT });
const server = taoMayChuMcp({ store });

const kichBanDoc = yaml.load(
  readFileSync(join(ROOT, 'eval', 'kich-ban-ktstq-hs2028-q4.yaml'), 'utf8'),
  { schema: yaml.CORE_SCHEMA },
);
const kichBan = kichBanDoc?.kich_ban || [];
t('Q4-Đ5.0: eval/kich-ban-ktstq-hs2028-q4.yaml có >= 20 kịch bản chuẩn', kichBan.length >= 20, `tong=${kichBan.length}`);

for (const kb of kichBan) {
  const id = kb.id;
  const kv = kb.ky_vong || {};
  const inp = kb.dau_vao || {};

  if (kb.loai_test === 'ktstq_aeo') {
    const res = traQuyDinhKtstqVaAeo(inp, ktstqBuilt);
    const nhomMa = (res.checklist_chung_tu_luu_5_nam || []).map((x) => x.ma_nhom);
    const vbKtstq = (res.can_cu_phap_ly_tai_ngay?.van_ban_ktstq || []).map((x) => x.so_hieu);
    const vbAeo = (res.can_cu_phap_ly_tai_ngay?.van_ban_aeo || []).map((x) => x.so_hieu);
    const checks = [];
    if (kv.thoi_hieu_luu_ho_so_nam != null) checks.push(res.thoi_hieu_luu_ho_so_nam === kv.thoi_hieu_luu_ho_so_nam);
    if (kv.het_han_luu_ho_so_5_nam) checks.push(res.het_han_luu_ho_so_5_nam === kv.het_han_luu_ho_so_5_nam);
    if (typeof kv.con_trong_thoi_hieu_ktstq_5_nam === 'boolean') checks.push(res.con_trong_thoi_hieu_ktstq_5_nam === kv.con_trong_thoi_hieu_ktstq_5_nam);
    if (kv.trang_thai_thoi_hieu_chua) checks.push((res.trang_thai_thoi_hieu || '').includes(kv.trang_thai_thoi_hieu_chua));
    for (const n of kv.nhom_chung_tu_phai_co || []) checks.push(nhomMa.includes(n));
    for (const s of kv.vb_ktstq_phai_co || []) checks.push(vbKtstq.includes(s));
    for (const s of kv.vb_ktstq_cam_co || []) checks.push(!vbKtstq.includes(s));
    for (const s of kv.vb_aeo_phai_co || []) checks.push(vbAeo.includes(s));
    for (const s of kv.vb_aeo_cam_co || []) checks.push(!vbAeo.includes(s));
    if (kv.can_cu_khai_bo_sung) checks.push(res.tu_khai_bo_sung_va_an_dinh_thue?.can_cu_khai_bo_sung === kv.can_cu_khai_bo_sung);
    if (kv.can_cu_an_dinh_thue) checks.push(res.tu_khai_bo_sung_va_an_dinh_thue?.can_cu_an_dinh_thue === kv.can_cu_an_dinh_thue);
    if (kv.van_ban_xu_phat) checks.push(res.tu_khai_bo_sung_va_an_dinh_thue?.thang_che_tai_tai_ngay?.van_ban === kv.van_ban_xu_phat);
    if (typeof kv.cua_so_khong_phat_ngay === 'number') checks.push(res.tu_khai_bo_sung_va_an_dinh_thue?.cua_so_khai_bo_sung_khong_phat_ngay === kv.cua_so_khong_phat_ngay);
    if (kv.khong_xuat_trinh_id) checks.push(res.tu_khai_bo_sung_va_an_dinh_thue?.thang_che_tai_tai_ngay?.khong_xuat_trinh_hang_luu_giu_ktstq_id === kv.khong_xuat_trinh_id);
    if (typeof kv.co_quy_trinh_2123_chq === 'boolean') checks.push(Boolean(res.quy_trinh_tham_khao_bo_tro) === kv.co_quy_trinh_2123_chq);
    if (typeof kv.la_doanh_nghiep_aeo === 'boolean') checks.push(res.che_do_doanh_nghiep_uu_tien_aeo?.la_doanh_nghiep_aeo === kv.la_doanh_nghiep_aeo);
    if (typeof kv.co_uu_tien_ban_dan_ai_tu_90_2025 === 'boolean') checks.push(res.che_do_doanh_nghiep_uu_tien_aeo?.co_uu_tien_ban_dan_ai_tu_90_2025 === kv.co_uu_tien_ban_dan_ai_tu_90_2025);
    if (typeof kv.thoi_han_cong_nhan_nam === 'number') checks.push(res.che_do_doanh_nghiep_uu_tien_aeo?.thoi_han_cong_nhan_nam === kv.thoi_han_cong_nhan_nam);
    if (kv.dac_quyen_chua) checks.push((res.che_do_doanh_nghiep_uu_tien_aeo?.dac_quyen || []).join(' ').includes(kv.dac_quyen_chua));
    if (!kb.dau_vao.la_doanh_nghiep_aeo && kv.co_uu_tien_ban_dan_ai_tu_90_2025 === false) {
      checks.push(!(res.che_do_doanh_nghiep_uu_tien_aeo?.dac_quyen || []).some((d) => /90\/2025\/QH15/.test(d)));
    } else if (kb.dau_vao.la_doanh_nghiep_aeo && kv.co_uu_tien_ban_dan_ai_tu_90_2025 === false) {
      checks.push(!(res.che_do_doanh_nghiep_uu_tien_aeo?.dac_quyen || []).some((d) => /90\/2025\/QH15/.test(d)));
    }
    t(`${id}: ${kb.mo_ta}`, checks.every(Boolean), JSON.stringify({
      hetHan: res.het_han_luu_ho_so_5_nam,
      con: res.con_trong_thoi_hieu_ktstq_5_nam,
      vbKtstq,
      vbAeo,
      xuPhat: res.tu_khai_bo_sung_va_an_dinh_thue?.thang_che_tai_tai_ngay?.van_ban,
    }));
  } else if (kb.loai_test === 'hoi_phap_luat') {
    const res = hoiPhapLuat(store, inp.cau_hoi, { tai_ngay: inp.tai_ngay });
    const ok = Boolean(res.khung_ktstq_aeo) === kv.co_khung_ktstq_aeo
      && res.khung_ktstq_aeo?.tu_khai_bo_sung_va_an_dinh_thue?.thang_che_tai_tai_ngay?.van_ban === kv.van_ban_xu_phat;
    t(`${id}: ${kb.mo_ta}`, ok, JSON.stringify(res.khung_ktstq_aeo?.tu_khai_bo_sung_va_an_dinh_thue?.thang_che_tai_tai_ngay));
  } else if (kb.loai_test === 'ho_so_tuan_thu') {
    const res = lapHoSoTuanThu(inp, { store, distDir: store.dist_dir });
    const hk = res.bo_ho_so?.hau_kiem_sau_thong_quan_va_luu_ho_so;
    const checks = [res.trang_thai === kv.trang_thai, HEX64.test(res.van || '')];
    if (kv.co_phan_hau_kiem === false) checks.push(!hk && !Object.hasOwn(res.thong_tin_lo_hang || {}, 'che_do_hau_kiem'));
    if (kv.co_phan_hau_kiem === true) {
      checks.push(Boolean(hk));
      checks.push(res.thong_tin_lo_hang?.che_do_hau_kiem === true);
      if (typeof kv.con_trong_thoi_hieu_ktstq_5_nam === 'boolean') {
        checks.push(res.bo_ho_so?.tom_tat_quyet_dinh?.con_trong_thoi_hieu_ktstq_5_nam === kv.con_trong_thoi_hieu_ktstq_5_nam);
      }
      if (kv.co_vb_doi_trang_thai_sau_tk) {
        checks.push((hk?.van_ban_chinh_sach_doi_trang_thai_sau_to_khai || []).length > 0);
      }
      if (typeof kv.la_doanh_nghiep_aeo === 'boolean') {
        checks.push(hk?.che_do_doanh_nghiep_uu_tien_aeo?.la_doanh_nghiep_aeo === kv.la_doanh_nghiep_aeo);
      }
      const maNhoms = (hk?.checklist_chung_tu_luu_5_nam || []).map((x) => x.ma_nhom);
      for (const m of kv.nhom_chung_tu_phai_co || []) checks.push(maNhoms.includes(m));
    }
    t(`${id}: ${kb.mo_ta}`, checks.every(Boolean));
  } else if (kb.loai_test === 'cli_ho_so_hau_kiem') {
    const out = execFileSync(
      'node',
      [join(ROOT, 'tools', 'tra-cuu.mjs'), 'ho-so', inp.ma_hs, '--nuoc', inp.nuoc_xuat_xu, '--tai-ngay', inp.tai_ngay, '--ngay-kiem-tra', inp.ngay_kiem_tra, '--hau-kiem', '--aeo', '--json'],
      { cwd: ROOT, encoding: 'utf8' },
    );
    const parsed = JSON.parse(out);
    t(`${id}: ${kb.mo_ta}`,
      parsed.trang_thai === kv.trang_thai
      && Boolean(parsed.bo_ho_so?.hau_kiem_sau_thong_quan_va_luu_ho_so) === kv.co_phan_hau_kiem
      && parsed.bo_ho_so?.hau_kiem_sau_thong_quan_va_luu_ho_so?.che_do_doanh_nghiep_uu_tien_aeo?.la_doanh_nghiep_aeo === kv.la_doanh_nghiep_aeo);
  } else if (kb.loai_test === 'mcp_ktstq_aeo') {
    const toolRes = await server.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 401,
      method: 'tools/call',
      params: { name: 'plhq_lap_ho_so_tuan_thu', arguments: inp },
    });
    const rRes = await server.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 402,
      method: 'resources/read',
      params: { uri: 'plhq://danh-muc/ktstq-aeo' },
    });
    const sc = toolRes?.result?.structuredContent;
    const rJson = JSON.parse(rRes?.result?.contents?.[0]?.text || '{}');
    t(`${id}: ${kb.mo_ta}`,
      !toolRes?.result?.isError
      && Boolean(sc?.bo_ho_so?.hau_kiem_sau_thong_quan_va_luu_ho_so)
      && rJson.chuan_ktstq_aeo === kv.chuan_ktstq_aeo
      && rJson.luoc_do_phien_ban === kv.luoc_do_phien_ban);
  } else if (kb.loai_test === 'hs_2028_migration') {
    const res = traChinhSachTheoMaHs(store, inp.ma_hs, { tai_ngay: inp.tai_ngay });
    const ct = res.canh_bao_chuyen_tiep_hs_2028;
    const ok = ct?.chuan_anh_xa === kv.chuan_anh_xa
      && ct?.da_den_moc_2028 === kv.da_den_moc_2028
      && (kv.canh_bao_2028_phai_co ? (res.canh_bao || []).some((c) => c.includes('AHTN 2028')) : true);
    t(`${id}: ${kb.mo_ta}`, ok, JSON.stringify(ct));
  } else if (kb.loai_test === 'hs_2028_tach_1_n') {
    const mockAnhXa = {
      mapping: {},
      chuyen_tiep_hs_2028: {
        chuan_anh_xa: 'hs-2028-migration@1',
        trang_thai: 'THU_NGHIEM',
        ngay_ap_dung_du_kien: '2028-01-01',
        mapping_2022_2028: {
          '85176299': { hs_2028: ['85176291', '85176292'], loai: 'tach_1_n' },
        },
      },
    };
    const loiMock = kiemAnhXaAhtn(mockAnhXa, null);
    const clonedStore = {
      ...store,
      hsIndexTheoMa: {
        ...store.hsIndexTheoMa,
        chuyen_tiep_hs_2028: mockAnhXa.chuyen_tiep_hs_2028,
      },
    };
    const res = traChinhSachTheoMaHs(clonedStore, inp.ma_hs, { tai_ngay: inp.tai_ngay });
    t(`${id}: ${kb.mo_ta}`,
      loiMock.length === 0
      && res.canh_bao_chuyen_tiep_hs_2028?.chuan_anh_xa === kv.chuan_anh_xa
      && (res.canh_bao_chuyen_tiep_hs_2028?.anh_xa_2028_khop?.length || 0) >= kv.so_anh_xa_khop_toi_thieu);
  } else if (kb.loai_test === 'pii_guard') {
    let errCode = null;
    try {
      lapHoSoTuanThu(inp, { store, distDir: store.dist_dir });
    } catch (e) {
      errCode = e?.code || null;
    }
    t(`${id}: ${kb.mo_ta}`, errCode === kv.ma_loi, `err=${errCode}`);
  } else if (kb.loai_test === 'ranh_gioi_hs_api') {
    const hoiRes = hoiPhapLuat(store, inp.cau_hoi);
    const hsRes = lapHoSoTuanThu({ che_do_hau_kiem: true }, { store, distDir: store.dist_dir });
    t(`${id}: ${kb.mo_ta}`,
      hoiRes.chuyen_huong?.he_thong === kv.chuyen_huong_he_thong
      && hsRes.chuyen_huong?.he_thong === kv.chuyen_huong_he_thong);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

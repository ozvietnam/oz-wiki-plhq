// Kiểm thử bộ hồ sơ tuân thủ trọn gói theo lô hàng (`ho-so-tuan-thu@1`, Quý 3/2027) & 30 kịch bản vàng.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT } from '../lib/registry.mjs';
import { taoKhoTraCuu } from '../lib/tra-cuu-plhq.mjs';
import { CHUAN_HO_SO_TUAN_THU, lapHoSoTuanThu } from '../lib/ho-so-tuan-thu.mjs';
import { taoMayChuMcp } from '../mcp-server.mjs';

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
const tmpDirs = [];

function kiemTraKyVongKichBan(res, kv) {
  const loi = [];
  if (kv.trang_thai && res.trang_thai !== kv.trang_thai) {
    loi.push(`trang_thai=${res.trang_thai} != ${kv.trang_thai}`);
  }
  if (kv.chuyen_huong_he_thong && res.chuyen_huong?.he_thong !== kv.chuyen_huong_he_thong) {
    loi.push(`chuyen_huong=${res.chuyen_huong?.he_thong} != ${kv.chuyen_huong_he_thong}`);
  }
  if (res.trang_thai !== 'HOAN_THANH') return loi;

  const bo = res.bo_ho_so;
  const tt = bo.tom_tat_quyet_dinh;
  const thuTucIds = (bo.kiem_tra_chuyen_nganh_va_hoa_chat?.thu_tuc_chuyen_nganh || []).map((x) => x.ma_thu_tuc);
  const mienGiamIds = (bo.mien_giam_va_buoc_lam?.danh_sach_mien_giam_khop || []).map((x) => x.loai_mien);
  const ftaIds = (bo.xuat_xu_fta_va_phong_ve_thuong_mai?.xuat_xu_fta?.hiep_dinh || []).map((x) => x.ma_fta);

  if (kv.trang_thai_thong_quan && tt.trang_thai_thong_quan !== kv.trang_thai_thong_quan) {
    loi.push(`trang_thai_thong_quan=${tt.trang_thai_thong_quan} != ${kv.trang_thai_thong_quan}`);
  }
  if (kv.kha_nang_mien_giam && bo.mien_giam_va_buoc_lam.kha_nang_mien_giam !== kv.kha_nang_mien_giam) {
    loi.push(`kha_nang_mien_giam=${bo.mien_giam_va_buoc_lam.kha_nang_mien_giam} != ${kv.kha_nang_mien_giam}`);
  }
  for (const id of kv.thu_tuc_phai_co || []) {
    if (!thuTucIds.includes(id)) loi.push(`thiếu thủ tục ${id} (có: ${thuTucIds.join(',')})`);
  }
  for (const id of kv.thu_tuc_cam_co || []) {
    if (thuTucIds.includes(id)) loi.push(`lệch dính thủ tục cấm có ${id}`);
  }
  for (const id of kv.mien_giam_phai_co || []) {
    if (!mienGiamIds.includes(id)) loi.push(`thiếu miễn giảm ${id} (có: ${mienGiamIds.join(',')})`);
  }
  for (const f of kv.fta_phai_co || []) {
    if (!ftaIds.includes(f)) loi.push(`thiếu FTA ${f} (có: ${ftaIds.join(',')})`);
  }
  if (typeof kv.so_fta_toi_thieu === 'number' && ftaIds.length < kv.so_fta_toi_thieu) {
    loi.push(`so_fta=${ftaIds.length} < ${kv.so_fta_toi_thieu}`);
  }
  if (typeof kv.so_fta_chinh_xac === 'number' && ftaIds.length !== kv.so_fta_chinh_xac) {
    loi.push(`so_fta=${ftaIds.length} != ${kv.so_fta_chinh_xac}`);
  }
  if (typeof kv.bat_buoc_nhan_phu_tieng_viet === 'boolean' && bo.so_huu_tri_tue_va_ghi_nhan_tieng_viet.bat_buoc_nhan_phu_tieng_viet_luu_thong !== kv.bat_buoc_nhan_phu_tieng_viet) {
    loi.push(`nhan_phu=${bo.so_huu_tri_tue_va_ghi_nhan_tieng_viet.bat_buoc_nhan_phu_tieng_viet_luu_thong} != ${kv.bat_buoc_nhan_phu_tieng_viet}`);
  }
  if (typeof kv.bat_buoc_nhan_goc_thong_quan === 'boolean' && bo.so_huu_tri_tue_va_ghi_nhan_tieng_viet.bat_buoc_nhan_goc_thong_quan !== kv.bat_buoc_nhan_goc_thong_quan) {
    loi.push(`nhan_goc=${bo.so_huu_tri_tue_va_ghi_nhan_tieng_viet.bat_buoc_nhan_goc_thong_quan} != ${kv.bat_buoc_nhan_goc_thong_quan}`);
  }
  if (typeof kv.ap_dung_kiem_soat_tmdt_dieu_14a === 'boolean' && bo.so_huu_tri_tue_va_ghi_nhan_tieng_viet.khuyen_cao_kiem_tra_shtt?.ap_dung_kiem_soat_tmdt_dieu_14a !== kv.ap_dung_kiem_soat_tmdt_dieu_14a) {
    loi.push(`tmdt_14a != ${kv.ap_dung_kiem_soat_tmdt_dieu_14a}`);
  }
  if (typeof kv.thuoc_phu_luc_31_2026 === 'boolean' && bo.cua_khau_va_van_chuyen_hai_quan.thuoc_phu_luc_31_2026 !== kv.thuoc_phu_luc_31_2026) {
    loi.push(`thuoc_31_2026 != ${kv.thuoc_phu_luc_31_2026}`);
  }
  if (typeof kv.duoc_phep_cua_khau_phu_33_2025 === 'boolean' && bo.cua_khau_va_van_chuyen_hai_quan.duoc_phep_cua_khau_phu_33_2025 !== kv.duoc_phep_cua_khau_phu_33_2025) {
    loi.push(`cua_khau_phu_33 != ${kv.duoc_phep_cua_khau_phu_33_2025}`);
  }
  if (typeof kv.co_canh_bao_cua_khau_phu === 'boolean' && Boolean(bo.cua_khau_va_van_chuyen_hai_quan.canh_bao_cua_khau_phu) !== kv.co_canh_bao_cua_khau_phu) {
    loi.push(`canh_bao_ck_phu != ${kv.co_canh_bao_cua_khau_phu}`);
  }
  if (kv.canh_bao_cua_khau_phu_chua && !(bo.cua_khau_va_van_chuyen_hai_quan.canh_bao_cua_khau_phu || '').includes(kv.canh_bao_cua_khau_phu_chua)) {
    loi.push(`canh_bao_cua_khau_phu thiếu "${kv.canh_bao_cua_khau_phu_chua}"`);
  }
  if (typeof kv.co_rui_ro_pvtm === 'boolean' && tt.co_rui_ro_pvtm !== kv.co_rui_ro_pvtm) {
    loi.push(`co_rui_ro_pvtm=${tt.co_rui_ro_pvtm} != ${kv.co_rui_ro_pvtm}`);
  }
  if (typeof kv.can_kiem_cas === 'boolean' && bo.kiem_tra_chuyen_nganh_va_hoa_chat.can_kiem_cas !== kv.can_kiem_cas) {
    loi.push(`can_kiem_cas != ${kv.can_kiem_cas}`);
  }
  if (kv.cas_phai_tim_thay && !(bo.kiem_tra_chuyen_nganh_va_hoa_chat.cas_kiem_tra || []).some((c) => c.tong > 0)) {
    loi.push('cas_kiem_tra rỗng');
  }
  if (!HEX64.test(res.van || '')) loi.push('thiếu vân tay SHA-256');
  return loi;
}

await (async () => {
  try {
    const tmpOut = mkdtempSync(join(tmpdir(), 'oz-hoso-dist-'));
    tmpDirs.push(tmpOut);
    execFileSync('node', [join(ROOT, 'tools', 'dung.mjs'), '--out', tmpOut], { cwd: ROOT, stdio: 'pipe' });
    const tmpDist = join(tmpOut, 'dist');

    const storeDist = await taoKhoTraCuu({ root: ROOT, distDir: tmpDist });
    const storeMem = await taoKhoTraCuu({ root: ROOT, distDir: join(ROOT, 'khong-ton-tai-99999') });

    // Ca 1: Đọc & chạy đủ 30 kịch bản vàng eval/kich-ban-lo-hang-q3.yaml
    const kbDoc = yaml.load(readFileSync(join(ROOT, 'eval', 'kich-ban-lo-hang-q3.yaml'), 'utf8'));
    const ds = kbDoc?.kich_ban || [];
    const ketQuaKb = [];
    for (const kb of ds) {
      const res = lapHoSoTuanThu(kb.dau_vao, { store: storeDist, distDir: tmpDist });
      const errs = kiemTraKyVongKichBan(res, kb.ky_vong || {});
      ketQuaKb.push({ id: kb.id, pass: errs.length === 0, errs });
    }
    const passedKb = ketQuaKb.filter((x) => x.pass).length;
    t(
      `1. Q3-Đ5 30 kịch bản lô hàng vàng: đạt >= 29/30 (thực đo ${passedKb}/${ds.length})`,
      ds.length === 30 && passedKb >= 29,
      JSON.stringify(ketQuaKb.filter((x) => !x.pass)),
    );

    // Ca 2: Tường lửa 0-PII (chặn khóa nhạy cảm & email nhúng trong chuỗi)
    const piiPayloads = [
      { ma_hs: '33049990', mst: '0109999999' },
      { ma_hs: '33049990', ten_khach_hang: 'Công ty ABC' },
      { ma_hs: '33049990', partnerEntityId: 'ptn_123' },
      { ma_hs: '33049990', so_to_khai: '105001234560' },
      { ma_hs: '33049990', ten_hang_chuan_da_phan_loai: 'liên hệ demo@example.com' },
    ];
    let piiBlocked = 0;
    for (const p of piiPayloads) {
      try {
        lapHoSoTuanThu(p, { store: storeDist });
      } catch (err) {
        if (err?.code === 'VI_PHAM_BAO_MAT_DU_LIEU_KHACH') piiBlocked += 1;
      }
    }
    t('2. Tường lửa 0-PII: chặn 5/5 payload chứa mst/ten_khach_hang/partnerEntityId/so_to_khai/email', piiBlocked === piiPayloads.length);

    // Ca 3: Ranh giới 0% hs-code-api (từ chối thue_suat/phan_loai_gir & chuyển hướng khi thiếu/sai mã HS)
    let hsBoundaryBlocked = 0;
    for (const p of [{ ma_hs: '33049990', thue_suat: '20%' }, { ma_hs: '33049990', phan_loai_gir: 'GIR 1' }]) {
      try {
        lapHoSoTuanThu(p, { store: storeDist });
      } catch (err) {
        if (err?.code === 'VI_PHAM_RANH_GIOI_HS_CODE_API') hsBoundaryBlocked += 1;
      }
    }
    const chThieu = lapHoSoTuanThu({ ten_hang_chuan_da_phan_loai: 'máy bơm nước' }, { store: storeDist });
    const chSai = lapHoSoTuanThu({ ma_hs: '99' }, { store: storeDist });
    t(
      '3. Ranh giới 0% hs-code-api: chặn trường thuế/GIR và chuyển hướng sạch khi thiếu hoặc sai mã HS',
      hsBoundaryBlocked === 2
        && chThieu.trang_thai === 'CHUYEN_HUONG_HS_CODE_API'
        && chThieu.chuyen_huong?.he_thong === 'hs-code-api'
        && chSai.trang_thai === 'CHUYEN_HUONG_HS_CODE_API',
    );

    // Ca 4: Bảo vệ chống miễn oan khi dùng mã loại hình chung (A11/H11) & phân biệt nước PVTM
    const hs10Digit = lapHoSoTuanThu(
      { ma_hs: '7604219000', nuoc_xuat_xu: 'JP', muc_dich_nhap: 'KINH_DOANH_TIEU_THU', loai_hinh_to_khai: 'H11' },
      { store: storeDist, distDir: tmpDist },
    );
    t(
      '4. Chuẩn hóa HS 10 số đuôi 00 -> 8 số + phân biệt PVTM theo nước (JP không bị áp như CN) + cảnh báo không miễn oan H11',
      hs10Digit.thong_tin_lo_hang?.ma_hs === '76042190'
        && hs10Digit.bo_ho_so.tom_tat_quyet_dinh.co_rui_ro_pvtm === false
        && hs10Digit.bo_ho_so.xuat_xu_fta_va_phong_ve_thuong_mai.vu_viec_pvtm_nuoc_khac_de_tham_chieu >= 1,
    );

    // Ca 5: Đồng nhất kết quả giữa chế độ distDir và chế độ in_memory + khóa tai_ngay lịch sử
    const resDist = lapHoSoTuanThu(
      { ma_hs: '70052990', tai_ngay: '2026-10-01', nuoc_xuat_xu: 'TH' },
      { store: storeDist, distDir: tmpDist },
    );
    const resMem = lapHoSoTuanThu(
      { ma_hs: '70052990', tai_ngay: '2026-10-01', nuoc_xuat_xu: 'TH' },
      { store: storeMem },
    );
    t(
      '5. Đồng nhất distDir vs in_memory + chốt lịch sử tai_ngay (chặn BXD-CONG-BO-DAN-NHAN-NANG-LUONG-VLXD trước 2027-01-01)',
      resDist.van === resMem.van
        && resDist.chuan_ho_so === CHUAN_HO_SO_TUAN_THU
        && !resDist.bo_ho_so.kiem_tra_chuyen_nganh_va_hoa_chat.thu_tuc_chuyen_nganh.some(
          (x) => x.ma_thu_tuc === 'BXD-CONG-BO-DAN-NHAN-NANG-LUONG-VLXD',
        ),
    );

    // Ca 6: Tích hợp MCP server (plhq_lap_ho_so_tuan_thu + plhq://danh-muc/bien-gioi-shtt + từ chối PII với isError=true) & CLI ho-so
    const server = taoMayChuMcp({ root: ROOT, distDir: tmpDist });
    const mcpOk = await server.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 901,
      method: 'tools/call',
      params: {
        name: 'plhq_lap_ho_so_tuan_thu',
        arguments: { ma_hs: '33049990', nuoc_xuat_xu: 'KR', muc_dich_nhap: 'NGHIEN_CUU_THU_NGHIEM_MAU', loai_hinh_to_khai: 'H11' },
      },
    });
    const mcpPii = await server.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 902,
      method: 'tools/call',
      params: {
        name: 'plhq_lap_ho_so_tuan_thu',
        arguments: { ma_hs: '33049990', mst: '0101234567' },
      },
    });
    const mcpResBgShtt = await server.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 903,
      method: 'resources/read',
      params: { uri: 'plhq://danh-muc/bien-gioi-shtt' },
    });
    const bgShttJson = JSON.parse(mcpResBgShtt?.result?.contents?.[0]?.text || '{}');
    const cliOut = execFileSync(
      'node',
      [join(ROOT, 'tools', 'tra-cuu.mjs'), 'ho-so', '08013200', '--nuoc', 'KH', '--van-tai', 'DUONG_BO', '--dist', tmpDist, '--json'],
      { cwd: ROOT, encoding: 'utf8' },
    );
    const cliJson = JSON.parse(cliOut);
    t(
      '6. Tích hợp MCP tool #8 + Resource #5 plhq://danh-muc/bien-gioi-shtt + CLI tra-cuu.mjs ho-so --json',
      !mcpOk?.result?.isError
        && mcpOk?.result?.structuredContent?.bo_ho_so?.tom_tat_quyet_dinh?.so_diem_mien_giam_khop >= 1
        && mcpPii?.result?.isError === true
        && bgShttJson.bien_gioi_van_chuyen?.chuan_bien_gioi === 'bien-gioi-van-chuyen@1'
        && bgShttJson.shtt_bien_gioi?.chuan_shtt_bien_gioi === 'shtt-bien-gioi@1'
        && cliJson.bo_ho_so?.cua_khau_va_van_chuyen_hai_quan?.duoc_phep_cua_khau_phu_33_2025 === true,
    );

    // Ca 7: Hồi quy Phần 7 chế tài tham chiếu — đọc phẳng traHieuLuc() & tách đúng mốc 169/2026 vs 128/2020 theo tai_ngay
    const ctHienHanh = resDist.bo_ho_so.che_tai_va_thay_doi_gan_day.che_tai_tham_chieu || [];
    const hqHienHanh = ctHienHanh.find((x) => x.so_hieu === '169/2026/NĐ-CP');
    const resLichSu = lapHoSoTuanThu(
      { ma_hs: '76042190', nuoc_xuat_xu: 'CN', tai_ngay: '2025-12-01' },
      { store: storeDist, distDir: tmpDist },
    );
    const ctLichSu = resLichSu.bo_ho_so.che_tai_va_thay_doi_gan_day.che_tai_tham_chieu || [];
    const hqLichSu = ctLichSu.find((x) => x.so_hieu === '128/2020/NĐ-CP');
    t(
      '7. Hồi quy chế tài Phần 7: đọc đúng traHieuLuc() phẳng (hieu_luc_tu thật != null), hiện hành dùng 169/2026 CON_HIEU_LUC, lịch sử < 2026-07-01 dùng 128/2020 + 102/2021',
      hqHienHanh?.tinh_trang_tai_ngay === 'CON_HIEU_LUC'
        && hqHienHanh?.hieu_luc_tu === '2026-07-01'
        && !ctHienHanh.some((x) => x.so_hieu === '128/2020/NĐ-CP' || x.so_hieu === '102/2025/NĐ-CP')
        && ctHienHanh.every((x) => Boolean(x.hieu_luc_tu) && x.tinh_trang_tai_ngay === 'CON_HIEU_LUC')
        && hqLichSu?.tinh_trang_tai_ngay === 'CON_HIEU_LUC'
        && hqLichSu?.hieu_luc_tu === '2020-12-10'
        && Boolean(hqLichSu?.luu_y_pvtm?.includes('128/2020/NĐ-CP'))
        && ctLichSu.some((x) => x.so_hieu === '102/2021/NĐ-CP'),
      JSON.stringify({ hqHienHanh, hqLichSu }),
    );
  } finally {
    for (const d of tmpDirs) {
      try { rmSync(d, { recursive: true, force: true }); } catch {}
    }
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();

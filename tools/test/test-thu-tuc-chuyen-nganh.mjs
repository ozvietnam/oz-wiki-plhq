// Kiểm thử đơn vị, biên lỗi & tích hợp toàn diện cho Wave 38 — Đồ thị Thủ tục Chuyên ngành (thu-tuc@1).
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, napSo, LUOC_DO_PHIEN_BAN } from '../lib/registry.mjs';
import { LOP_DU_LIEU, tinhVanTay, idDieuKhoan } from '../lib/van-tay.mjs';
import { docDieuKhoanDayDu } from '../lib/dieu-khoan-dist.mjs';
import { dungChiMuc } from '../lib/danh-muc.mjs';
import { kiemTra } from '../kiem-tra.mjs';
import { taoMayChuMcp } from '../mcp-server.mjs';
import {
  CHUAN_THU_TUC,
  BO_QUAN_LY,
  LOAI_NGHIA_VU,
  THOI_DIEM_KIEM_TRA,
  VAI_TRO_VAN_BAN_THU_TUC,
  DON_VI_THOI_HAN,
  MUC_DICH_NHAP_KHAU,
  docThuTucChuyenNganh,
  kiemTraThuTucChuyenNganh,
  dungThuTucChuyenNganh,
  locThuTucTheoSoHieuVaNgay,
} from '../lib/thu-tuc-chuyen-nganh.mjs';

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

await (async () => {
  try {
    const so = napSo(ROOT);
    const doc = docThuTucChuyenNganh(ROOT);
    const { fullBySlug } = docDieuKhoanDayDu(ROOT);
    const clauseVanMap = new Map();
    for (const [slug, arr] of fullBySlug.entries()) {
      for (const c of arr) {
        clauseVanMap.set(idDieuKhoan(slug, c.dieu, c.khoan, c.diem), tinhVanTay(c.noi_dung || ''));
      }
    }

    // Ca 1: Đọc sổ thật & kiểm enum đóng băng + phủ đủ 6 Bộ (>= 24 thủ tục)
    const boSet = new Set((doc?.thu_tuc || []).map((x) => x.bo_quan_ly));
    t('1. docThuTucChuyenNganh: đọc registry/thu-tuc-chuyen-nganh.yaml hợp lệ (>= 24 thủ tục, phủ đủ 6 Bộ, enum đóng băng)',
      Boolean(doc)
      && doc.chuan_thu_tuc === CHUAN_THU_TUC
      && Array.isArray(doc.thu_tuc)
      && doc.thu_tuc.length >= 24
      && BO_QUAN_LY.every((b) => boSet.has(b))
      && Object.isFrozen(BO_QUAN_LY)
      && Object.isFrozen(LOAI_NGHIA_VU)
      && Object.isFrozen(THOI_DIEM_KIEM_TRA)
      && Object.isFrozen(VAI_TRO_VAN_BAN_THU_TUC)
      && Object.isFrozen(DON_VI_THOI_HAN));

    // Ca 2: Kiểm chuẩn dữ liệu thật trên đĩa đạt 0 lỗi tuyệt đối
    const realErrs = kiemTraThuTucChuyenNganh(doc, so, ROOT);
    t('2. kiemTraThuTucChuyenNganh: dữ liệu thật đạt 0 lỗi (so_hieu, id_dieu, danh-muc/*.csv khớp 100% trên đĩa)',
      realErrs.length === 0,
      JSON.stringify(realErrs));

    // Ca 3: Đối chiếu độc lập 100% đường dẫn danh_muc_ap_dung tồn tại thật & id_dieu nằm trong .dieu.jsonl
    const allCsv = doc.thu_tuc.flatMap((x) => x.danh_muc_ap_dung);
    const missingCsv = allCsv.filter((p) => !existsSync(join(ROOT, p)));
    const allClauseRefs = doc.thu_tuc.flatMap((x) => [
      ...x.ho_so_bat_buoc.map((h) => h.id_dieu),
      ...(x.thoi_han_giai_quyet?.id_dieu ? [x.thoi_han_giai_quyet.id_dieu] : []),
      ...x.truong_hop_mien_giam.filter((m) => m.id_dieu).map((m) => m.id_dieu),
    ]);
    const missingClauseIds = allClauseRefs.filter((cid) => !clauseVanMap.has(cid));
    t('3. Đối chiếu vật lý: 100% tệp CSV danh_muc_ap_dung và 100% id_dieu tồn tại thật trong data/dieu-khoan-day-du/*.dieu.jsonl',
      allCsv.length >= 20
      && missingCsv.length === 0
      && allClauseRefs.length >= 80
      && missingClauseIds.length === 0,
      JSON.stringify({ missingCsv, missingClauseIds }));

    // Mẫu hợp lệ cơ sở dùng cho các ca kiểm lỗi biên
    const baseValid = {
      chuan_thu_tuc: 'thu-tuc@1',
      thu_tuc: [
        {
          ma_thu_tuc: 'BYT-TEST-MAU-1',
          ten_thu_tuc: 'Thủ tục kiểm thử mẫu',
          bo_quan_ly: 'BYT',
          co_quan_thuc_hien: 'Cục Quản lý Dược — Bộ Y tế',
          loai_nghia_vu: 'CONG_BO',
          thoi_diem_kiem_tra: 'TRUOC_THONG_QUAN',
          cong_nsw: { co_tren_nsw: true, ma_tthc: null, ghi_chu: 'Nộp qua NSW' },
          hieu_luc_tu: '2011-04-01',
          het_hieu_luc_tu: null,
          van_ban_chu_dao: [{ so_hieu: '06/2011/TT-BYT', vai_tro: 'QUY_DINH_CHINH' }],
          ho_so_bat_buoc: [
            {
              id_dieu: 'vb:06-2011-tt-byt:d:4',
              so_hieu: '06/2011/TT-BYT',
              dieu: '4',
              tom_tat_thanh_phan: 'Phiếu công bố mỹ phẩm, giấy ủy quyền và CFS.',
            },
          ],
          thoi_han_giai_quyet: {
            so_ngay_lam_viec: 3,
            don_vi: 'NGAY_LAM_VIEC',
            mo_ta: '03 ngày làm việc kể từ khi nhận đủ hồ sơ hợp lệ.',
            id_dieu: 'vb:06-2011-tt-byt:d:7',
            so_hieu: '06/2011/TT-BYT',
            dieu: '7',
          },
          truong_hop_mien_giam: [
            {
              loai_mien: 'QUA_BIEU_DINH_MUC',
              dieu_kien: 'Quà biếu trong định mức miễn thuế nhập khẩu.',
              id_dieu: 'vb:06-2011-tt-byt:d:35',
              so_hieu: '06/2011/TT-BYT',
              dieu: '35',
            },
          ],
          danh_muc_ap_dung: ['danh-muc/09-2024-tt-byt.csv'],
          so_hieu_danh_muc: ['09/2024/TT-BYT'],
          ma_chuong_hs_goi_y: ['33', '34'],
        },
      ],
    };

    // Ca 4: Chặn cứng ranh giới hs-code-api (thue_suat, muc_thue, phan_loai_gir ở cả cấp gốc lẫn lồng sâu)
    t('4. Biên ranh giới hs-code-api: chặn thue_suat, muc_thue, phan_loai_gir ở mọi cấp lồng nhau',
      kiemTraThuTucChuyenNganh(baseValid, so, ROOT).length === 0
      && kiemTraThuTucChuyenNganh({ ...baseValid, thue_suat: 10 }, so, ROOT).some((e) => e.includes('ranh giới hs-code-api'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{ ...baseValid.thu_tuc[0], muc_thue: '5%' }],
      }, so, ROOT).some((e) => e.includes('muc_thue'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          truong_hop_mien_giam: [{ ...baseValid.thu_tuc[0].truong_hop_mien_giam[0], phan_loai_gir: 'GIR 3b' }],
        }],
      }, so, ROOT).some((e) => e.includes('phan_loai_gir')));

    // Ca 5: Kiểm lỗi biên định danh, trùng ma_thu_tuc, sai enum Bộ/Nghĩa vụ/Thời điểm/Đơn vị SLA
    t('5. Biên enum & định danh: bắt sai chuan_thu_tuc, ma_thu_tuc chữ thường, trùng ma_thu_tuc, sai bo_quan_ly/loai_nghia_vu/thoi_diem/don_vi',
      kiemTraThuTucChuyenNganh({ ...baseValid, chuan_thu_tuc: 'thu-tuc@99' }, so, ROOT).some((e) => e.includes('chuan_thu_tuc'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{ ...baseValid.thu_tuc[0], ma_thu_tuc: 'byt_chu_thuong' }],
      }, so, ROOT).some((e) => e.includes('ma_thu_tuc'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [baseValid.thu_tuc[0], baseValid.thu_tuc[0]],
      }, so, ROOT).some((e) => e.includes('trùng ma_thu_tuc'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{ ...baseValid.thu_tuc[0], bo_quan_ly: 'BTC' }],
      }, so, ROOT).some((e) => e.includes('bo_quan_ly'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{ ...baseValid.thu_tuc[0], loai_nghia_vu: 'THUE_NHAP_KHAU' }],
      }, so, ROOT).some((e) => e.includes('loai_nghia_vu'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{ ...baseValid.thu_tuc[0], thoi_diem_kiem_tra: 'BAT_KY' }],
      }, so, ROOT).some((e) => e.includes('thoi_diem_kiem_tra'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          thoi_han_giai_quyet: { ...baseValid.thu_tuc[0].thoi_han_giai_quyet, don_vi: 'TUAN' },
        }],
      }, so, ROOT).some((e) => e.includes('don_vi')));

    // Ca 6: Kiểm lỗi biên neo điều khoản id_dieu (không tồn tại trong .dieu.jsonl, lệch so_hieu, lệch số điều)
    t('6. Biên neo điều khoản: bắt id_dieu không tồn tại trong .dieu.jsonl, lệch so_hieu hoặc lệch số điều',
      kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          ho_so_bat_buoc: [{
            id_dieu: 'vb:06-2011-tt-byt:d:999',
            so_hieu: '06/2011/TT-BYT',
            dieu: '999',
            tom_tat_thanh_phan: 'Điều không tồn tại',
          }],
        }],
      }, so, ROOT).some((e) => e.includes('không tồn tại trong data/dieu-khoan-day-du'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          ho_so_bat_buoc: [{
            id_dieu: 'vb:06-2011-tt-byt:d:4',
            so_hieu: '15/2018/NĐ-CP',
            dieu: '4',
            tom_tat_thanh_phan: 'Gắn nhầm số hiệu văn bản khác',
          }],
        }],
      }, so, ROOT).some((e) => e.includes('không khớp văn bản'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          thoi_han_giai_quyet: {
            ...baseValid.thu_tuc[0].thoi_han_giai_quyet,
            id_dieu: 'vb:06-2011-tt-byt:d:7',
            dieu: '8',
          },
        }],
      }, so, ROOT).some((e) => e.includes('không khớp Điều 7')));

    // Ca 7: Kiểm lỗi biên so_hieu lạ, tệp CSV không tồn tại, ngày ngược & mã chương HS sai
    t('7. Biên tham chiếu đĩa & ngày: bắt so_hieu lạ, danh-muc CSV thiếu trên đĩa, het_hieu_luc_tu < hieu_luc_tu, ma_chuong_hs sai',
      kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          van_ban_chu_dao: [{ so_hieu: '9999/2099/TT-BYT', vai_tro: 'QUY_DINH_CHINH' }],
        }],
      }, so, ROOT).some((e) => e.includes('không tồn tại trong so.theoKhoa'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          danh_muc_ap_dung: ['danh-muc/khong-ton-tai-tren-dia.csv'],
        }],
      }, so, ROOT).some((e) => e.includes('không tồn tại trên đĩa'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          hieu_luc_tu: '2026-05-01',
          het_hieu_luc_tu: '2025-01-01',
        }],
      }, so, ROOT).some((e) => e.includes('trước hieu_luc_tu'))
      && kiemTraThuTucChuyenNganh({
        ...baseValid,
        thu_tuc: [{
          ...baseValid.thu_tuc[0],
          ma_chuong_hs_goi_y: ['3304'],
        }],
      }, so, ROOT).some((e) => e.includes('ma_chuong_hs_goi_y')));

    // Ca 8: Tích hợp kiemTra(mockSo, {}) vs kiemTra(so, { root: ROOT, kiemThuTuc: true })
    const mockSo = {
      vanBan: [], loiDoc: [], cay: [], nutCay: [], coQuan: [], nguon: {}, theoKhoa: new Map(),
    };
    const mockKt = kiemTra(mockSo, {});
    const realKt = kiemTra(so, {
      root: ROOT,
      kiemThuTuc: true,
      kiemFta: true,
      kiemPvtm: true,
      kiemChinhSachMoTa: false,
      kiemAnhXaAhtn: false,
      kiemSuaDoiDieu: false,
    });
    t('8. Tích hợp kiemTra.mjs: bỏ qua mockSo không có root, đạt 0 lỗi trên ROOT (gồm cả kiemTraXuatXuFta(ftaDoc, so, root))',
      mockKt.loi.length === 0 && realKt.loi.length === 0,
      JSON.stringify(realKt.loi));

    // Ca 9: Hợp đồng đầu ra dungThuTucChuyenNganh & đối chiếu vân tay van_dieu === tinhVanTay(noi_dung)
    const built = dungThuTucChuyenNganh(so, ROOT, '2026-12-01');
    const builtAgain = dungThuTucChuyenNganh(so, ROOT, '2026-12-01');
    const itemsContractOk = built.thu_tuc.every((tt, i) =>
      tt.id === `tt:${tt.ma_thu_tuc.toLowerCase()}`
      && HEX64.test(tt.van)
      && tt.van === builtAgain.thu_tuc[i].van
      && BO_QUAN_LY.includes(tt.bo_quan_ly)
      && LOAI_NGHIA_VU.includes(tt.loai_nghia_vu)
      && THOI_DIEM_KIEM_TRA.includes(tt.thoi_diem_kiem_tra)
      && typeof tt.cong_nsw?.co_tren_nsw === 'boolean'
      && Array.isArray(tt.van_ban_chu_dao) && tt.van_ban_chu_dao.length >= 1
      && tt.van_ban_chu_dao.every((v) => v.id === `vb:${v.slug}` && Boolean(v.nguon_a))
      && Array.isArray(tt.ho_so_bat_buoc) && tt.ho_so_bat_buoc.length >= 1
      && tt.ho_so_bat_buoc.every((h) => HEX64.test(h.van_dieu) && h.van_dieu === clauseVanMap.get(h.id_dieu)));
    t('9. dungThuTucChuyenNganh: đúng hợp đồng thu-tuc@1, lop_du_lieu LUAT, van tất định & 100% van_dieu khớp SHA-256 nguyên văn',
      built.phien_ban === '2026-12-01'
      && built.luoc_do_phien_ban === LUOC_DO_PHIEN_BAN
      && built.chuan_thu_tuc === 'thu-tuc@1'
      && built.lop_du_lieu === LOP_DU_LIEU.LUAT
      && built.tong_thu_tuc === built.thu_tuc.length
      && built.tong_thu_tuc >= 24
      && Boolean(built.giay_phep)
      && Boolean(built.ghi_nguon_chuan)
      && Boolean(built.mien_tru)
      && itemsContractOk);

    // Ca 10: locThuTucTheoSoHieuVaNgay khớp so_hieu + lọc chương maHs + bỏ qua cạnh CAM_NHAP_KHAU
    const hitByDanhMuc33 = locThuTucTheoSoHieuVaNgay(built, ['09/2024/TT-BYT'], { maHs: '33049990' });
    const hitByDanhMuc12 = locThuTucTheoSoHieuVaNgay(built, ['09/2024/TT-BYT'], { maHs: '12119099' });
    const hitByChuDao = locThuTucTheoSoHieuVaNgay(built, [{ so_hieu: '06/2011/tt-byt', loai_tac_dong: 'KHAC' }], { maHs: '3304' });
    const hitCamNk = locThuTucTheoSoHieuVaNgay(
      built,
      [{ so_hieu: '48/2026/TT-BCT', loai_tac_dong: 'CAM_NHAP_KHAU' }],
      { maHs: '71171910' },
    );
    const hitRong = locThuTucTheoSoHieuVaNgay(built, []);
    t('10. locThuTucTheoSoHieuVaNgay: lọc chuẩn theo chương maHs (mỹ phẩm 33 vs dược liệu 12), bỏ qua cạnh CAM_NHAP_KHAU và trả [] khi rỗng',
      hitByDanhMuc33.some((x) => x.ma_thu_tuc === 'BYT-CONG-BO-MY-PHAM' && x.so_hieu_khop.includes('09/2024/TT-BYT'))
      && !hitByDanhMuc33.some((x) => x.ma_thu_tuc === 'BYT-NHAP-KHAU-THUOC-NGUYEN-LIEU')
      && hitByDanhMuc12.some((x) => x.ma_thu_tuc === 'BYT-NHAP-KHAU-THUOC-NGUYEN-LIEU')
      && !hitByDanhMuc12.some((x) => x.ma_thu_tuc === 'BYT-CONG-BO-MY-PHAM')
      && hitByChuDao.some((x) => x.ma_thu_tuc === 'BYT-CONG-BO-MY-PHAM')
      && hitCamNk.length === 0
      && hitRong.length === 0);

    // Ca 11: locThuTucTheoSoHieuVaNgay đối chiếu hiệu lực theo taiNgay (gồm cả 81/2026/TT-BXD hiệu lực từ 2027-01-01)
    const hitTruoc2010 = locThuTucTheoSoHieuVaNgay(built, ['09/2024/TT-BYT'], { taiNgay: '2010-01-01', maHs: '33049990' });
    const hitNam2026 = locThuTucTheoSoHieuVaNgay(built, ['09/2024/TT-BYT'], { taiNgay: '2026-06-15', maHs: '33049990' });
    const hitVlxd2026 = locThuTucTheoSoHieuVaNgay(built, ['81/2026/TT-BXD'], { taiNgay: '2026-12-15', maHs: '70052990' });
    const hitVlxd2027 = locThuTucTheoSoHieuVaNgay(built, ['81/2026/TT-BXD'], { taiNgay: '2027-01-01', maHs: '70052990' });
    const mockHetHan = {
      phien_ban: '2026-12-01',
      thu_tuc: [
        {
          ...built.thu_tuc[0],
          ma_thu_tuc: 'TEST-HET-HAN',
          hieu_luc_tu: '2020-01-01',
          het_hieu_luc_tu: '2025-01-01',
        },
      ],
    };
    const hitQuaKhuCon = locThuTucTheoSoHieuVaNgay(mockHetHan, ['09/2024/TT-BYT'], { taiNgay: '2023-05-01', maHs: '33049990' });
    const hitSauHetHan = locThuTucTheoSoHieuVaNgay(mockHetHan, ['09/2024/TT-BYT'], { taiNgay: '2025-01-01', maHs: '33049990' });
    let badTaiNgayThrew = false;
    try {
      locThuTucTheoSoHieuVaNgay(built, ['09/2024/TT-BYT'], { taiNgay: '2026-02-30' });
    } catch {
      badTaiNgayThrew = true;
    }
    t('11. locThuTucTheoSoHieuVaNgay theo taiNgay: lọc đúng [hieu_luc_tu, het_hieu_luc_tu), chặn TT 81/2026/TT-BXD trước 2027-01-01 & bắt lỗi ngày sai',
      hitTruoc2010.length === 0
      && hitNam2026.some((x) => x.ma_thu_tuc === 'BYT-CONG-BO-MY-PHAM' && x.tai_ngay === '2026-06-15')
      && hitVlxd2026.length === 0
      && hitVlxd2027.some((x) => x.ma_thu_tuc === 'BXD-CONG-BO-DAN-NHAN-NANG-LUONG-VLXD')
      && hitQuaKhuCon.length === 1 && hitQuaKhuCon[0].ma_thu_tuc === 'TEST-HET-HAN'
      && hitSauHetHan.length === 0
      && badTaiNgayThrew);

    // Ca 12: Tích hợp CLI node tools/dung.mjs --out <tmp> + kiểm manifest.json (tong_tep >= 11, SHA-256 khớp đĩa)
    const tmpOut = mkdtempSync(join(tmpdir(), 'kb-w38-thu-tuc-'));
    tmpDirs.push(tmpOut);
    const dungOut = execFileSync('node', [join(ROOT, 'tools', 'dung.mjs'), '--out', tmpOut], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    const distDir = join(tmpOut, 'dist');
    const thuTucBuf = readFileSync(join(distDir, 'thu-tuc.json'));
    const thuTucJson = JSON.parse(thuTucBuf.toString('utf8'));
    const manifest = JSON.parse(readFileSync(join(distDir, 'manifest.json'), 'utf8'));
    const thuTucSha = createHash('sha256').update(thuTucBuf).digest('hex');
    t('12. CLI tools/dung.mjs --out: sinh dist/thu-tuc.json và đăng ký vào manifest.json (tong_tep >= 11, lop_du_lieu LUAT, khớp SHA-256)',
      dungOut.includes('dist/thu-tuc.json')
      && thuTucJson.chuan_thu_tuc === 'thu-tuc@1'
      && manifest.tong_tep >= 11
      && manifest.tep['thu-tuc.json']?.lop_du_lieu === 'LUAT'
      && manifest.tep['thu-tuc.json']?.sha256 === thuTucSha
      && manifest.tep['thu-tuc.json']?.bytes === thuTucBuf.length);

    // Ca 13: Tích hợp MCP server (distDir) — mỹ phẩm 33049990 có BYT-CONG-BO-MY-PHAM & KHÔNG lẫn BYT-NHAP-KHAU-THUOC-NGUYEN-LIEU
    const mcpDist = taoMayChuMcp({ distDir, root: ROOT });
    const resMyPham = await mcpDist.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 101,
      method: 'tools/call',
      params: { name: 'plhq_chinh_sach_theo_hs', arguments: { ma_hs: '33049990', tai_ngay: '2026-11-26' } },
    });
    const scMyPham = resMyPham?.result?.structuredContent;
    const txtMyPham = resMyPham?.result?.content?.[0]?.text || '';

    const resBvtv = await mcpDist.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 102,
      method: 'tools/call',
      params: { name: 'plhq_chinh_sach_theo_hs', arguments: { ma_hs: '380891', limit: 3 } },
    });
    const scBvtv = resBvtv?.result?.structuredContent;
    t('13. MCP plhq_chinh_sach_theo_hs (distDir): mỹ phẩm 33049990 khớp BYT-CONG-BO-MY-PHAM, KHÔNG dính thuốc BYT-NHAP-KHAU-THUOC-NGUYEN-LIEU',
      !resMyPham?.result?.isError
      && Array.isArray(scMyPham?.thu_tuc_chuyen_nganh)
      && scMyPham.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BYT-CONG-BO-MY-PHAM' && x.tai_ngay === '2026-11-26')
      && !scMyPham.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BYT-NHAP-KHAU-THUOC-NGUYEN-LIEU')
      && txtMyPham.includes('Thủ tục quản lý chuyên ngành (`thu-tuc@1`')
      && txtMyPham.includes('BYT-CONG-BO-MY-PHAM')
      && !resBvtv?.result?.isError
      && Array.isArray(scBvtv?.thu_tuc_chuyen_nganh)
      && scBvtv.thu_tuc_chuyen_nganh.some((x) => x.bo_quan_ly === 'BNNMT'));

    // Ca 14: Tích hợp MCP server (fallback in_memory) — bình chữa cháy 842410 khớp PCCC & KHÔNG lẫn vũ khí / pháo hoa
    const mcpInMem = taoMayChuMcp({ distDir: join(tmpOut, 'khong-ton-tai'), root: ROOT });
    const resPccc = await mcpInMem.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 103,
      method: 'tools/call',
      params: { name: 'plhq_chinh_sach_theo_hs', arguments: { ma_hs: '842410' } },
    });
    const scPccc = resPccc?.result?.structuredContent;
    t('14. MCP plhq_chinh_sach_theo_hs (in_memory, 842410): khớp PCCC BCA, KHÔNG dính công cụ hỗ trợ/vũ khí hay pháo hoa',
      !resPccc?.result?.isError
      && Array.isArray(scPccc?.thu_tuc_chuyen_nganh)
      && scPccc.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BCA-KTCL-HOP-QUY-PHUONG-TIEN-PCCC-AN-NINH')
      && !scPccc.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BCA-GIAY-PHEP-NHAP-KHAU-CONG-CU-HO-TRO-VU-KHI')
      && !scPccc.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BCA-GIAY-PHEP-NHAP-KHAU-PHAO-HOA-THUOC-PHAO'));

    // Ca 15: Chống khớp chéo thông tư đa ngành BNNMT (bò sống 01022100 = KDĐV ≠ KDTV) & BCT hạn ngạch (gạo 10061090, kim cương thô 71021000 vs hàng tiêu dùng cũ CAM_NHAP_KHAU)
    const resBoSong = await mcpDist.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 104,
      method: 'tools/call',
      params: { name: 'plhq_chinh_sach_theo_hs', arguments: { ma_hs: '01022100' } },
    });
    const scBoSong = resBoSong?.result?.structuredContent;

    const resLuaGao = await mcpDist.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 105,
      method: 'tools/call',
      params: { name: 'plhq_chinh_sach_theo_hs', arguments: { ma_hs: '10061090' } },
    });
    const scLuaGao = resLuaGao?.result?.structuredContent;

    const resQuatDien = await mcpDist.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 106,
      method: 'tools/call',
      params: { name: 'plhq_chinh_sach_theo_hs', arguments: { ma_hs: '84145199' } },
    });
    const scQuatDien = resQuatDien?.result?.structuredContent;

    const resQuanAo = await mcpDist.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 107,
      method: 'tools/call',
      params: { name: 'plhq_chinh_sach_theo_hs', arguments: { ma_hs: '61091020' } },
    });
    const scQuanAo = resQuanAo?.result?.structuredContent;

    const resKimCuongTho = await mcpDist.xuLyYeuCau({
      jsonrpc: '2.0',
      id: 108,
      method: 'tools/call',
      params: { name: 'plhq_chinh_sach_theo_hs', arguments: { ma_hs: '71021000' } },
    });
    const scKimCuongTho = resKimCuongTho?.result?.structuredContent;

    t('15. MCP chống khớp chéo: bò sống 01022100 (KDĐV ≠ KDTV), gạo 10061090 & kim cương 71021000 có hạn ngạch/KP, quạt 84145199 & áo 61091020 (CAM_NHAP_KHAU) KHÔNG dính hạn ngạch hay phương tiện đo',
      scBoSong.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BNNMT-KIEM-DICH-DONG-VAT-TREN-CAN-NK')
      && !scBoSong.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BNNMT-KIEM-DICH-THUC-VAT-NK')
      && scLuaGao.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BNNMT-KIEM-DICH-THUC-VAT-NK')
      && scLuaGao.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BCT-HAN-NGACH-THUE-QUAN-VA-KIM-CUONG-THO-NK')
      && !scLuaGao.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BNNMT-KIEM-DICH-DONG-VAT-TREN-CAN-NK')
      && scKimCuongTho.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BCT-HAN-NGACH-THUE-QUAN-VA-KIM-CUONG-THO-NK')
      && !scQuatDien.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BCT-HAN-NGACH-THUE-QUAN-VA-KIM-CUONG-THO-NK')
      && !scQuatDien.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BKHCN-PHE-DUYET-MAU-PHUONG-TIEN-DO')
      && !scQuanAo.thu_tuc_chuyen_nganh.some((x) => x.ma_thu_tuc === 'BCT-HAN-NGACH-THUE-QUAN-VA-KIM-CUONG-THO-NK'));

    // Ca 16: Kiểm chứng trực tiếp sự thật pháp lý đã khóa từ kiểm toán (NĐ 37/2026 bãi bỏ Đ.4 NĐ 154, bỏ 1182/QĐ-BCT ATTP, TT 81 BXD 2027-01-01, Đ.48 NĐ 91/2016, Đ.25 NĐ 06/2019)
    const ttBkhcn = built.thu_tuc.find((x) => x.ma_thu_tuc === 'BKHCN-KTCL-HOP-QUY-HANG-NHOM-2');
    const ttBctAttp = built.thu_tuc.find((x) => x.ma_thu_tuc === 'BCT-KIEM-TRA-ATTP-NHAP-KHAU');
    const ttBxdNl = built.thu_tuc.find((x) => x.ma_thu_tuc === 'BXD-CONG-BO-DAN-NHAN-NANG-LUONG-VLXD');
    const ttBytChePham = built.thu_tuc.find((x) => x.ma_thu_tuc === 'BYT-LUU-HANH-NK-CHE-PHAM-DIET-CON-TRUNG-KHUAN');
    const ttCites = built.thu_tuc.find((x) => x.ma_thu_tuc === 'BNNMT-GIAY-PHEP-CITES-VA-HO-SO-GO-NK');
    t('16. Sự thật pháp lý khóa cứng: bỏ NĐ 154/2018 Đ.4 đã bãi bỏ (dẫn Đ.86 NĐ 37/2026), bỏ 1182/QĐ-BCT khỏi ATTP BCT, TT 81/2026/TT-BXD từ 2027-01-01, Đ.48 NĐ 91/2016 & Đ.25 NĐ 06/2019',
      !ttBkhcn.van_ban_chu_dao.some((v) => v.so_hieu === '154/2018/NĐ-CP')
      && !ttBkhcn.ho_so_bat_buoc.some((h) => h.so_hieu === '154/2018/NĐ-CP')
      && ttBkhcn.truong_hop_mien_giam.some((m) => m.so_hieu === '37/2026/NĐ-CP' && m.dieu === '86')
      && !ttBctAttp.van_ban_chu_dao.some((v) => v.so_hieu === '1182/QĐ-BCT')
      && !ttBctAttp.danh_muc_ap_dung.includes('danh-muc/1182-qd-bct-2021.csv')
      && ttBxdNl.hieu_luc_tu === '2027-01-01'
      && ttBxdNl.danh_muc_ap_dung.length === 0
      && ['32', '39', '68', '69', '70', '72', '73'].every((c) => ttBxdNl.ma_chuong_hs_goi_y.includes(c))
      && ttBytChePham.truong_hop_mien_giam[0].so_hieu === '91/2016/NĐ-CP'
      && ttBytChePham.truong_hop_mien_giam[0].dieu === '48'
      && ttBytChePham.truong_hop_mien_giam[0].dieu_kien.includes('khoản 2 Điều 48 Nghị định 91/2016/NĐ-CP')
      && ttCites.thoi_han_giai_quyet.id_dieu === 'vb:06-2019-nd-cp:d:25'
      && ttCites.thoi_han_giai_quyet.dieu === '25');

    // Ca 17 (Q3-Đ1): Kiểm làm giàu truong_hop_mien_giam[] (muc_dich_ap_dung, loai_hinh_goi_y, chung_tu_chung_minh) & kiểm lỗi biên
    const enrichedProcs = built.thu_tuc.filter((x) =>
      x.truong_hop_mien_giam.some((m) => Array.isArray(m.muc_dich_ap_dung) && m.muc_dich_ap_dung.length > 0));
    const enrichedMinistries = new Set(enrichedProcs.map((x) => x.bo_quan_ly));
    const invalidPurposeErrs = kiemTraThuTucChuyenNganh({
      ...baseValid,
      thu_tuc: [{
        ...baseValid.thu_tuc[0],
        truong_hop_mien_giam: [{
          ...baseValid.thu_tuc[0].truong_hop_mien_giam[0],
          muc_dich_ap_dung: ['MUC_DICH_KHONG_TON_TAI'],
        }],
      }],
    }, so, ROOT);
    const invalidLoaiHinhErrs = kiemTraThuTucChuyenNganh({
      ...baseValid,
      thu_tuc: [{
        ...baseValid.thu_tuc[0],
        truong_hop_mien_giam: [{
          ...baseValid.thu_tuc[0].truong_hop_mien_giam[0],
          loai_hinh_goi_y: ['sai-ma'],
        }],
      }],
    }, so, ROOT);
    const emptyProofErrs = kiemTraThuTucChuyenNganh({
      ...baseValid,
      thu_tuc: [{
        ...baseValid.thu_tuc[0],
        truong_hop_mien_giam: [{
          ...baseValid.thu_tuc[0].truong_hop_mien_giam[0],
          chung_tu_chung_minh: [''],
        }],
      }],
    }, so, ROOT);
    t('17. Q3-Đ1 truong_hop_mien_giam: >= 14 thủ tục phủ đủ 6 Bộ có muc_dich_ap_dung/loai_hinh_goi_y/chung_tu_chung_minh & bắt lỗi biên hợp đồng mới',
      Object.isFrozen(MUC_DICH_NHAP_KHAU)
      && enrichedProcs.length >= 14
      && BO_QUAN_LY.every((b) => enrichedMinistries.has(b))
      && ttBkhcn.truong_hop_mien_giam.some((m) => m.muc_dich_ap_dung?.includes('GIA_CONG_SXXK') && m.loai_hinh_goi_y?.includes('E21') && m.chung_tu_chung_minh?.length > 0)
      && invalidPurposeErrs.some((e) => e.includes('muc_dich_ap_dung'))
      && invalidLoaiHinhErrs.some((e) => e.includes('loai_hinh_goi_y'))
      && emptyProofErrs.some((e) => e.includes('chung_tu_chung_minh')));

    // Ca 18 (Kiểm toán chéo 2026-12-14): NĐ 24 Điều 3 (Phụ lục III), NĐ 26 Điều 6/21 đầy đủ, TT 41/2026/TT-BXD (26209990 PL II + PL III CONG_BO_HOP_QUY)
    const chiMuc = dungChiMuc(so, ROOT);
    const dmTt41 = chiMuc.van_ban.find((v) => v.so_hieu === '41/2026/TT-BXD')?.dong || [];
    const row2620 = dmTt41.find((d) => d.ma_hs === '26209990' && d.phu_luc === 'Phụ lục II');
    const row7307 = dmTt41.find((d) => d.ma_hs === '73071900' && d.phu_luc === 'Phụ lục III');
    const pl3Rows = dmTt41.filter((d) => d.phu_luc === 'Phụ lục III');
    const nd26Clauses = fullBySlug.get('26-2026-nd-cp') || [];
    const nd26D6 = nd26Clauses.find((c) => c.dieu === 6);
    const nd26D21 = nd26Clauses.find((c) => c.dieu === 21);
    const nd24Clauses = fullBySlug.get('24-2026-nd-cp') || [];
    const nd24D3 = nd24Clauses.find((c) => c.dieu === 3);
    const ttKhaiBaoHc = built.thu_tuc.find((x) => x.ma_thu_tuc === 'BCT-KHAI-BAO-HOA-CHAT-NSW');
    const ttGpHcDb = built.thu_tuc.find((x) => x.ma_thu_tuc === 'BCT-GIAY-PHEP-HOA-CHAT-DAC-BIET-TIEN-CHAT-CWC');
    t('18. Kiểm toán đối chiếu PDF NĐ 24, NĐ 26, TT 41/2026/TT-BXD: 26209990 PL II, 77 dòng PL III CONG_BO_HOP_QUY, Điều 6/21 NĐ 26 & Điều 3 NĐ 24',
      Boolean(row2620)
      && row2620.loai_tac_dong === 'KIEM_TRA_CHAT_LUONG'
      && row2620.muc_rui_ro === 'CAO'
      && pl3Rows.length === 77
      && pl3Rows.every((d) => d.loai_tac_dong === 'CONG_BO_HOP_QUY' && d.muc_rui_ro === 'TRUNG_BINH')
      && row7307?.loai_tac_dong === 'CONG_BO_HOP_QUY'
      && nd26D6?.noi_dung.includes('7. Các trường hợp miễn trừ khai báo')
      && nd26D6?.noi_dung.includes('không thuộc các chương 28 và chương 29')
      && nd26D21?.noi_dung.includes('6. Miễn trừ cấp Giấy chứng nhận sản xuất, kinh doanh')
      && nd26D21?.noi_dung.includes('sơn, mực in')
      && nd24D3?.noi_dung.includes('Danh mục hoá chất cần kiểm soát đặc biệt (Phụ lục III)')
      && ttKhaiBaoHc?.truong_hop_mien_giam.some((m) => m.loai_mien === 'MIEN_KHAI_BAO_THEO_KHOAN_7_DIEU_6')
      && ttGpHcDb?.truong_hop_mien_giam.some((m) => m.loai_mien === 'MIEN_TRU_THANH_PHAM_KHOAN_6_DIEU_21'));
  } finally {
    for (const d of tmpDirs) {
      try { rmSync(d, { recursive: true, force: true }); } catch {}
    }
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();

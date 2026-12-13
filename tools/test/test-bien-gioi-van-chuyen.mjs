// Kiểm thử gói bien-gioi-van-chuyen@1 (oz-freight-api & ho-so-tuan-thu@1).
import { ROOT, napSo, LUOC_DO_PHIEN_BAN } from '../lib/registry.mjs';
import { LOP_DU_LIEU } from '../lib/van-tay.mjs';
import {
  CHUAN_BIEN_GIOI_VAN_CHUYEN,
  docBienGioiVanChuyen,
  kiemTraBienGioiVanChuyen,
  dungBienGioiVanChuyen,
  traBienGioiTheoHsVaPhuongThuc,
} from '../lib/bien-gioi-van-chuyen.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const HEX64 = /^[0-9a-f]{64}$/;
const so = napSo(ROOT);
const raw = docBienGioiVanChuyen(ROOT);
const loi = kiemTraBienGioiVanChuyen(raw, so, ROOT);

t('1. kiemTraBienGioiVanChuyen trên kho thật đạt 0 lỗi', loi.length === 0, JSON.stringify(loi));

const bg = dungBienGioiVanChuyen(so, ROOT, '2026-12-13');
t('2. dungBienGioiVanChuyen trả đủ lược đồ 1.9.0, bien-gioi-van-chuyen@1, lop LUAT & vân SHA-256',
  bg.luoc_do_phien_ban === LUOC_DO_PHIEN_BAN
  && bg.chuan_bien_gioi === CHUAN_BIEN_GIOI_VAN_CHUYEN
  && bg.lop_du_lieu === LOP_DU_LIEU.LUAT
  && HEX64.test(bg.van)
  && bg.thong_ke.so_dong_hs_31_2026 >= 45
  && bg.thong_ke.so_che_do_van_chuyen === 3
  && bg.che_do_van_chuyen_hai_quan.find((c) => c.ma_che_do === 'QUA_CANH')?.thoi_han_toi_da_ngay === 30
  && bg.che_do_van_chuyen_hai_quan.find((c) => c.ma_che_do === 'TRUNG_CHUYEN')?.thoi_han_toi_da_ngay === 30);

const kq8415Bo = traBienGioiTheoHsVaPhuongThuc(bg, {
  ma_hs: '84151010',
  phuong_thuc_van_tai: 'DUONG_BO',
  loai_hinh_to_khai: 'A11',
  muc_dich_nhap: 'KINH_DOANH_TIEU_THU',
});
t('3. Điều hòa 84151010 (nhóm 7) đi ĐƯỜNG BỘ bật bắt buộc QĐ 31/2026 + cảnh báo cấm cửa khẩu phụ',
  kq8415Bo.thuoc_phu_luc_31_2026 === true
  && kq8415Bo.duoc_mien_cua_khau_bat_buoc === false
  && String(kq8415Bo.canh_bao_cua_khau_phu || '').includes('cửa khẩu quốc tế hoặc cửa khẩu chính'));

const kq8415E21 = traBienGioiTheoHsVaPhuongThuc(bg, {
  ma_hs: '84151010',
  phuong_thuc_van_tai: 'DUONG_BIEN',
  loai_hinh_to_khai: 'E21',
  muc_dich_nhap: 'GIA_CONG_SXXK_XUAT_KHAU',
});
t('4. Điều hòa 84151010 loại hình E21 (gia công) khớp ngoại lệ khoản 3 điểm b Điều 3 QĐ 31/2026',
  kq8415E21.thuoc_phu_luc_31_2026 === true
  && kq8415E21.duoc_mien_cua_khau_bat_buoc === true
  && kq8415E21.ngoai_le_mien_cua_khau_khop.some((x) => x.ma_ngoai_le === 'CK31_GIA_CONG_SXXK_CHE_XUAT'));

const kq8517Bo = traBienGioiTheoHsVaPhuongThuc(bg, {
  ma_hs: '85176299',
  phuong_thuc_van_tai: 'DUONG_BO',
});
t('5. Điện tử 8517 không thuộc danh mục cửa khẩu phụ TT 33/2025/TT-BCT nên cảnh báo không đi cửa khẩu phụ',
  kq8517Bo.thuoc_phu_luc_31_2026 === false
  && kq8517Bo.duoc_phep_cua_khau_phu_33_2025 === false
  && String(kq8517Bo.canh_bao_cua_khau_phu || '').includes('33/2025/TT-BCT'));

const kq0801Bo = traBienGioiTheoHsVaPhuongThuc(bg, {
  ma_hs: '08013200',
  phuong_thuc_van_tai: 'DUONG_BO',
});
const kq0808Bo = traBienGioiTheoHsVaPhuongThuc(bg, {
  ma_hs: '08081000',
  phuong_thuc_van_tai: 'DUONG_BO',
});
t('6. Phụ lục TT 33/2025/TT-BCT: hạt điều 08013200 được qua cửa khẩu phụ; táo 08081000 (ngoài 0801) bị chặn',
  kq0801Bo.thuoc_phu_luc_31_2026 === false
  && kq0801Bo.duoc_phep_cua_khau_phu_33_2025 === true
  && kq0801Bo.canh_bao_cua_khau_phu === null
  && kq0808Bo.thuoc_phu_luc_31_2026 === false
  && kq0808Bo.duoc_phep_cua_khau_phu_33_2025 === false
  && String(kq0808Bo.canh_bao_cua_khau_phu || '').includes('0801'));

const kqQuaCanhH11 = traBienGioiTheoHsVaPhuongThuc(bg, {
  ma_hs: '87032391',
  phuong_thuc_van_tai: 'DUONG_BO',
  loai_hinh_to_khai: 'H11',
  muc_dich_nhap: 'QUA_BIEU_QUA_TANG_TAI_SAN_DI_CHUYEN',
});
const kqCheDoQc = traBienGioiTheoHsVaPhuongThuc(bg, {
  ma_hs: '84151010',
  phuong_thuc_van_tai: 'DUONG_BO',
  loai_hinh_to_khai: 'C21',
  muc_dich_nhap: 'QUA_CANH',
});
const kqCheDoTc = traBienGioiTheoHsVaPhuongThuc(bg, {
  ma_hs: '85176299',
  phuong_thuc_van_tai: 'DUONG_BIEN',
  muc_dich_nhap: 'TRUNG_CHUYEN',
});
t('6b. Đủ 11 ngoại lệ 31/2026, không miễn oan H11 quà biếu, và chọn đúng chế độ QUA_CANH / TRUNG_CHUYEN',
  bg.cua_khau_nhap_bat_buoc.truong_hop_mien_cua_khau_bat_buoc.length === 11
  && kqQuaCanhH11.duoc_mien_cua_khau_bat_buoc === false
  && kqCheDoQc.che_do_van_chuyen_goi_y?.ma_che_do === 'QUA_CANH'
  && kqCheDoTc.che_do_van_chuyen_goi_y?.ma_che_do === 'TRUNG_CHUYEN');

const loiGia = kiemTraBienGioiVanChuyen({ chuan_bien_gioi: 'sai' }, so, ROOT);
t('7. kiemTraBienGioiVanChuyen từ chối dữ liệu thiếu trường hoặc sai chuẩn', loiGia.length >= 3);

console.log(`\nTổng test-bien-gioi-van-chuyen: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);

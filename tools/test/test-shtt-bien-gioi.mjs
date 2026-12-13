// Kiểm thử gói shtt-bien-gioi@1 (oz-shtt & ho-so-tuan-thu@1).
import { ROOT, napSo, LUOC_DO_PHIEN_BAN } from '../lib/registry.mjs';
import { LOP_DU_LIEU } from '../lib/van-tay.mjs';
import {
  CHUAN_SHTT_BIEN_GIOI,
  docShttBienGioi,
  kiemTraShttBienGioi,
  dungShttBienGioi,
  traQuyDinhShttVaNhan,
} from '../lib/shtt-bien-gioi.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const HEX64 = /^[0-9a-f]{64}$/;
const so = napSo(ROOT);
const raw = docShttBienGioi(ROOT);
const loi = kiemTraShttBienGioi(raw, so, ROOT);

t('1. kiemTraShttBienGioi trên kho thật đạt 0 lỗi', loi.length === 0, JSON.stringify(loi));

const shtt = dungShttBienGioi(so, ROOT, '2026-12-13');
const procTamDung = shtt.giam_sat_va_tam_dung_thong_quan_shtt.quy_trinh_nghiep_vu
  .find((p) => p.ma_quy_trinh === 'TAM_DUNG_LAM_THU_TUC_HAI_QUAN_THEO_YEU_CAU');
t('2. dungShttBienGioi chuẩn 1.9.0, shtt-bien-gioi@1, đúng con số Luật SHTT/Luật HQ (20% / 20tr, 10->20 ngày)',
  shtt.luoc_do_phien_ban === LUOC_DO_PHIEN_BAN
  && shtt.chuan_shtt_bien_gioi === CHUAN_SHTT_BIEN_GIOI
  && shtt.lop_du_lieu === LOP_DU_LIEU.LUAT
  && HEX64.test(shtt.van)
  && shtt.thong_ke.so_quy_trinh_shtt === 3
  && procTamDung?.khoan_bao_dam?.ty_le_phan_tram_gia_tri_lo_hang === 20
  && procTamDung?.khoan_bao_dam?.toi_thieu_vnd_neu_khong_xac_dinh_gia_tri === 20000000
  && procTamDung?.thoi_han_tam_dung_ban_dau_ngay_lam_viec === 10
  && procTamDung?.thoi_han_tam_dung_toi_da_sau_gia_han_ngay_lam_viec === 20
  && shtt.ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu.van_ban_hien_hanh?.so_hieu === '37/2026/NĐ-CP');

const kqKinhDoanh = traQuyDinhShttVaNhan(shtt, {
  ma_hs: '33049990',
  muc_dich_nhap: 'KINH_DOANH_TIEU_THU',
  loai_hinh_to_khai: 'A11',
  phuong_thuc_van_tai: 'DUONG_BIEN',
});
t('3. Hàng nhập kinh doanh A11 bắt buộc nhãn gốc thông quan + nhãn phụ tiếng Việt trước lưu thông',
  kqKinhDoanh.bat_buoc_nhan_goc_thong_quan === true
  && kqKinhDoanh.bat_buoc_nhan_phu_tieng_viet_luu_thong === true
  && kqKinhDoanh.khuyen_cao_kiem_tra_shtt.ap_dung_kiem_soat_tmdt_dieu_14a === false);

const kqGiaCong = traQuyDinhShttVaNhan(shtt, {
  ma_hs: '85369099',
  muc_dich_nhap: 'GIA_CONG_SXXK_XUAT_KHAU',
  loai_hinh_to_khai: 'E21',
});
t('4. Nguyên liệu/linh kiện nhập gia công E21 miễn nhãn phụ tiếng Việt theo Đ40 k4 NĐ 37/2026',
  kqGiaCong.bat_buoc_nhan_goc_thong_quan === true
  && kqGiaCong.bat_buoc_nhan_phu_tieng_viet_luu_thong === false
  && kqGiaCong.mien_nhan_phu_khop.some((m) => m.ma_mien === 'M40B_NGUYEN_LIEU_SAN_XUAT_GIA_CONG'));

const kqTmdt = traQuyDinhShttVaNhan(shtt, {
  ma_hs: '61091020',
  muc_dich_nhap: 'BUU_CHINH_TMDT',
  phuong_thuc_van_tai: 'BUU_CHINH_CHUYEN_PHAT_NHANH',
});
t('5. Hàng chuyển phát nhanh / TMĐT bật kiểm soát SHTT Điều 14a TT 06/2026/TT-BTC',
  kqTmdt.khuyen_cao_kiem_tra_shtt.ap_dung_kiem_soat_tmdt_dieu_14a === true);

const kqA12KinhDoanh = traQuyDinhShttVaNhan(shtt, {
  ma_hs: '84151010',
  muc_dich_nhap: 'KINH_DOANH_TIEU_THU',
  loai_hinh_to_khai: 'A12',
});
t('5b. Không miễn oan nhãn phụ khi loại hình A12 nhưng mục đích là KINH_DOANH_TIEU_THU',
  kqA12KinhDoanh.bat_buoc_nhan_phu_tieng_viet_luu_thong === true
  && kqA12KinhDoanh.mien_nhan_phu_khop.length === 0);

const loiGia = kiemTraShttBienGioi({ chuan_shtt_bien_gioi: 'sai' }, so, ROOT);
t('6. kiemTraShttBienGioi bắt đúng dữ liệu sai chuẩn', loiGia.length >= 3);

console.log(`\nTổng test-shtt-bien-gioi: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);

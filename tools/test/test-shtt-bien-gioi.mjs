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
import { taoKhoTraCuu, hoiPhapLuat } from '../lib/tra-cuu-plhq.mjs';
import { taoMayChuMcp } from '../mcp-server.mjs';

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

// Ca 7-10: Tích hợp shtt-bien-gioi@1 vào hoiPhapLuat & plhq_hoi_phap_luat, lọc nhiễu khác lĩnh vực & wiki CNIPA-GACC
const store = await taoKhoTraCuu({ root: ROOT });
const qShttCoSoHieu = 'Nhập khẩu laptop mang nhãn hiệu đã được bảo hộ tại Việt Nam (nhập khẩu song song hoặc hàng nhái nhãn hiệu) cần giấy tờ gì cho hải quan và nếu không có giấy ủy quyền thì hải quan xử lý tạm dừng thông quan, xử phạt thế nào theo Thông tư 06/2026/TT-BTC và Luật SHTT?';
const qShttKhongSoHieu = 'Nhập khẩu laptop mang nhãn hiệu đã được bảo hộ tại Việt Nam (nhập khẩu song song hoặc hàng nhái nhãn hiệu) cần giấy tờ gì cho hải quan và nếu không có giấy ủy quyền thì hải quan xử lý tạm dừng thông quan, xử phạt thế nào?';
const resCoSo = hoiPhapLuat(store, qShttCoSoHieu);
const resKhongSo = hoiPhapLuat(store, qShttKhongSoHieu, { nhanh: 'hai-quan/kiem-tra-giam-sat' });
const resTruocTt06 = hoiPhapLuat(store, qShttKhongSoHieu, { tai_ngay: '2025-06-01' });
const resPhiShtt = hoiPhapLuat(store, 'Kiểm tra chất lượng thép xây dựng và gắn nhãn phụ tiếng Việt hàng nhập khẩu theo Nghị định 37/2026/NĐ-CP');

const khongLotNhieu = (res) => {
  const nhieuSet = new Set(['41/2026/NĐ-CP', '80/2026/VBHN-TT-BXD', '41/2026/TT-BXD']);
  const dkaNhieu = (res.dieu_khoan_nguon_a || []).some((d) => nhieuSet.has(d.so_hieu));
  const vbNhieu = (res.van_ban_lien_quan || []).some((v) => nhieuSet.has(v.so_hieu));
  return !dkaNhieu && !vbNhieu;
};

t('7. hoiPhapLuat gắn khung_shtt_bien_gioi & lọc sạch điều khoản/VB nhiễu (41/2026/NĐ-CP, 80/2026/VBHN-TT-BXD) khi có số hiệu',
  resCoSo.khung_shtt_bien_gioi?.chuan_shtt_bien_gioi === 'shtt-bien-gioi@1'
  && resCoSo.khung_shtt_bien_gioi?.quy_trinh_nghiep_vu?.length === 3
  && resCoSo.khung_shtt_bien_gioi?.che_tai_vi_pham_shtt?.some((c) => c.so_hieu === '99/2013/NĐ-CP' && c.noi_dung.includes('500.000.000'))
  && (resCoSo.dieu_khoan_nguon_a || []).some((d) => d.so_hieu === '06/2026/TT-BTC')
  && khongLotNhieu(resCoSo)
  && (resCoSo.ket_qua || []).some((w) => w.slug === 'bao-ho-so-huu-tri-tue-tai-bien-gioi'));

t('8. Truy vấn SHTT không nêu số hiệu vẫn kích hoạt 06/2026/TT-BTC, chế tài 99/2013 Đ.12, sạch nhiễu & có phân biệt song song + CNIPA-GACC',
  resKhongSo.khung_shtt_bien_gioi?.chuan_shtt_bien_gioi === 'shtt-bien-gioi@1'
  && (resKhongSo.dieu_khoan_nguon_a || []).some((d) => d.so_hieu === '06/2026/TT-BTC' && d.dieu === 1 && Number(d.khoan) === 4)
  && (resKhongSo.dieu_khoan_nguon_a || []).some((d) => d.so_hieu === '99/2013/NĐ-CP' && d.dieu === 12)
  && khongLotNhieu(resKhongSo)
  && Boolean(resKhongSo.khung_shtt_bien_gioi?.phan_biet_nhap_khau_song_song_va_hang_gia_mao?.nhap_khau_song_song_va_thieu_uy_quyen?.noi_dung)
  && resKhongSo.khung_shtt_bien_gioi?.phan_biet_nhap_khau_song_song_va_hang_gia_mao?.nhap_khau_song_song_va_thieu_uy_quyen?.can_cu_tiep_tuc_thong_quan === 'vb:06-2026-tt-btc:d:1:k:5'
  && resKhongSo.khung_shtt_bien_gioi?.tham_chieu_doi_ung_dau_xuat_khau?.lop_du_lieu === 'BO_TRO'
  && resKhongSo.khung_shtt_bien_gioi?.tham_chieu_doi_ung_dau_xuat_khau?.danh_sach?.some((x) => x.so_van_ban_tham_chieu === '国知发保字〔2026〕30号'));

t('9. Tôn trọng tai_ngay (2025-06-01 loại 06/2026/TT-BTC & CNIPA-GACC 2026 khỏi mọi khối SHTT) & truy vấn ngoài SHTT không gắn khung',
  resTruocTt06.khung_shtt_bien_gioi?.quy_trinh_nghiep_vu?.every((p) => !String(p.id_dieu).startsWith('vb:06-2026-tt-btc:'))
  && resTruocTt06.khung_shtt_bien_gioi?.quy_trinh_nghiep_vu?.length >= 1
  && !resTruocTt06.khung_shtt_bien_gioi?.phan_biet_nhap_khau_song_song_va_hang_gia_mao?.hang_nhai_gia_mao_nhan_hieu
  && !resTruocTt06.khung_shtt_bien_gioi?.phan_biet_nhap_khau_song_song_va_hang_gia_mao?.nhap_khau_song_song_va_thieu_uy_quyen?.can_cu_tiep_tuc_thong_quan
  && !resTruocTt06.khung_shtt_bien_gioi?.tham_chieu_doi_ung_dau_xuat_khau
  && !resPhiShtt.khung_shtt_bien_gioi);

const mcp = taoMayChuMcp({ store });
const mcpRes = await mcp.xuLyYeuCau({
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: { name: 'plhq_hoi_phap_luat', arguments: { cau_hoi: qShttCoSoHieu } },
});
const mcpText = mcpRes?.result?.content?.find((c) => c.type === 'text')?.text || '';
t('10. MCP plhq_hoi_phap_luat xuất mục Khung giám sát SHTT biên giới (shtt-bien-gioi@1) + lưu ý CNIPA-GACC',
  !mcpRes?.result?.isError
  && mcpText.includes('Khung giám sát, tạm dừng thông quan & chế tài SHTT biên giới (shtt-bien-gioi@1)')
  && mcpText.includes('20% giá trị lô hàng')
  && mcpText.includes('500.000.000 VNĐ')
  && mcpText.includes('国知发保字〔2026〕30号'));

console.log(`\nTổng test-shtt-bien-gioi: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);

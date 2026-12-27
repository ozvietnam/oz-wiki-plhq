// Unit & E2E tests (100% offline) cho tools/radar-luat-moi.mjs (Radar v2: 5 trạm, lọc nhiễu, sổ bỏ qua)
// và chạy kèm bộ kiểm thử tools/test/test-nap-stub-radar.mjs.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, khoa, napSo } from '../lib/registry.mjs';
import {
  chayRadar,
  chuanHoaDaBao,
  daCoTrongSo,
  dinhDangMarkdownRadar,
  docRssCongBao,
  docTrangHaiQuan,
  docTrangMoit,
  docTrangPvtm,
  docTrangVanBanChinhPhu,
  laMocPhapLyPvtm,
  laNhieuBanTinPvtm,
  laVoSpaHaiQuan,
  phanTichMucRadar,
  soHieuTuSlug,
  soHieuTuTieuDe,
  thuocPhamVi,
} from '../radar-luat-moi.mjs';
import { chayTestNapStubRadar } from './test-nap-stub-radar.mjs';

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

const tmpDirs = [];
const makeTmp = (prefix) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tmpDirs.push(d);
  return d;
};

try {
  // 1. soHieuTuSlug
  t('soHieuTuSlug: -so-116-2026-vbhn-tt-nhnn-...htm',
    soHieuTuSlug('https://congbao.chinhphu.vn/van-ban/van-ban-hop-nhat-so-116-2026-vbhn-tt-nhnn-470863.htm') === '116/2026/VBHN-TT-NHNN');
  t('soHieuTuSlug: 82-2026-tt-bxd-...htm',
    soHieuTuSlug('https://congbao.chinhphu.vn/van-ban/82-2026-tt-bxd-470111.htm') === '82/2026/TT-BXD');
  t('soHieuTuSlug: 11-2026-qh16-...htm',
    soHieuTuSlug('https://congbao.chinhphu.vn/van-ban/luat-so-11-2026-qh16-470222.htm') === '11/2026/QH16');
  t('soHieuTuSlug: 43-2026-nq-cp-...htm',
    soHieuTuSlug('https://congbao.chinhphu.vn/van-ban/43-2026-nq-cp-470333.htm') === '43/2026/NQ-CP');
  t('soHieuTuSlug: quyet-dinh-so-2220-qd-ttg-470965.htm (không có năm trong slug)',
    soHieuTuSlug('https://congbao.chinhphu.vn/van-ban/quyet-dinh-so-2220-qd-ttg-470965.htm') === '2220/QD-TTG');
  t('soHieuTuSlug: slug cổng MOIT chứa số hiệu ở giữa (quyet-dinh-so-2991-qd-bct-...html, van-ban-so-9846-bct-tttn-...html)',
    soHieuTuSlug('https://moit.gov.vn/van-ban-phap-luat/quyet-dinh-so-2991-qd-bct-ban-hanh-ke-hoach.html') === '2991/QD-BCT'
    && soHieuTuSlug('https://moit.gov.vn/van-ban-phap-luat/van-ban-dieu-hanh/van-ban-so-9846-bct-tttn-ve-viec-thong-bao.html') === '9846/BCT-TTTN');
  t('soHieuTuSlug: URL không phải văn bản trả về null',
    soHieuTuSlug('https://congbao.chinhphu.vn/tin-tuc/thong-bao.htm') === null);

  // 2. soHieuTuTieuDe
  t('soHieuTuTieuDe: 28/2026/TT-BCT',
    soHieuTuTieuDe('Thông tư số 28/2026/TT-BCT ngày 15/10/2026 về quy tắc xuất xứ hàng hóa') === '28/2026/TT-BCT');
  t('soHieuTuTieuDe: 11/2026/QH16',
    soHieuTuTieuDe('Luật Thuế xuất khẩu số 11/2026/QH16 của Quốc hội') === '11/2026/QH16');
  t('soHieuTuTieuDe: 72/2026/NĐ-CP',
    soHieuTuTieuDe('Nghị định số 72/2026/NĐ-CP quy định chi tiết Luật Hải quan') === '72/2026/NĐ-CP');
  t('soHieuTuTieuDe: chuẩn hoá khoảng trắng 589/TB- VPCP & công văn 10094/BCT-TTTN',
    soHieuTuTieuDe('Thông báo 589/TB- VPCP kết luận cuộc họp') === '589/TB-VPCP'
    && soHieuTuTieuDe('Văn bản số 10094/BCT-TTTN về điều hành xăng dầu') === '10094/BCT-TTTN');
  t('soHieuTuTieuDe: không nhận nhầm ngày tháng 23/11/2026',
    soHieuTuTieuDe('Văn bản ban hành ngày 23/11/2026 về kế hoạch công tác') === null);

  // 3. thuocPhamVi (gồm khóa siết 'công bố' cụ thể & TU_LOAI mới)
  t('thuocPhamVi: nhận diện đúng văn bản XNK, hải quan, KTCN, công bố hợp quy/sản phẩm/mỹ phẩm, PVTM, FTA, C/O',
    thuocPhamVi('28/2026/TT-BCT', 'Quy định quy tắc xuất xứ hàng hóa và cấp C/O theo FTA thế hệ mới')
    && thuocPhamVi('72/2026/NĐ-CP', 'Sửa đổi biểu thuế xuất khẩu, thuế nhập khẩu ưu đãi và thủ tục hải quan')
    && thuocPhamVi('10/2026/TT-BCT', 'Danh mục hóa chất hạn chế sản xuất, kinh doanh và xăng dầu')
    && thuocPhamVi('12/2026/TT-BYT', 'Quản lý mỹ phẩm, thuốc, thiết bị y tế và an toàn thực phẩm nhập khẩu')
    && thuocPhamVi('15/2026/TT-BNNMT', 'Kiểm dịch thực vật, động vật, phân bón và gỗ xuất khẩu')
    && thuocPhamVi('20/2026/TT-BKHCN', 'Hướng dẫn công bố hợp quy, công bố hợp chuẩn và tự công bố sản phẩm')
    && thuocPhamVi('22/2026/TT-BYT', 'Quy định phiếu công bố mỹ phẩm và công bố lưu hành')
    && thuocPhamVi('2927/QĐ-BCT', 'Áp dụng biện pháp chống bán phá giá và chống trợ cấp')
    && thuocPhamVi('21/2026/TT-BTC', 'Quy đi\u0323nh qua\u0309n ly\u0301 ha\u0300ng ho\u0301a xu\u00e2\u0301t nh\u00e2\u0323p kh\u00e2\u0309u (chuỗi NFD)'));

  t('thuocPhamVi: chặn false-positive 2531/QĐ-BTP ("công bố" đơn lẻ / trợ giúp pháp lý / dữ liệu mở) và nhiễu mời thầu / ngân sách / quy hoạch thăm dò / kiện toàn BCĐ',
    !thuocPhamVi('2531/QĐ-BTP', 'Về việc công bố danh mục dữ liệu mở, dữ liệu giao dịch và ban hành Hướng dẫn kết nối, chia sẻ, khai thác sử dụng dữ liệu của Hệ thống thông tin trợ giúp pháp lý')
    && !thuocPhamVi('100/QĐ-BTP', 'Về việc công bố danh mục thủ tục hành chính lĩnh vực hộ tịch')
    && !thuocPhamVi('01/2026/TT-BGDDT', 'Ban hành tiêu chuẩn cơ sở vật chất trường học trong lĩnh vực giáo dục đào tạo')
    && !thuocPhamVi('02/2026/QD-TTg', 'Quyết định bổ nhiệm nhân sự nội bộ và xếp lương công chức')
    && !thuocPhamVi('03/2026/TT-BVHTTDL', 'Quy chuẩn hoạt động văn hóa thể thao quần chúng')
    && !thuocPhamVi('2220/QD-TTG', 'Về việc ban hành Quy trình vận hành liên hồ chứa trên lưu vực sông Mã')
    && !thuocPhamVi('501/QĐ-PVTM', 'Cục Phòng vệ thương mại công khai mời thầu nhằm lựa chọn nhà thầu tư vấn trong các vụ việc phòng vệ thương mại')
    && !thuocPhamVi('502/QĐ-BCT', 'Quyết định công bố công khai điều chỉnh dự toán thu, chi ngân sách nhà nước năm 2026')
    && !thuocPhamVi('2957/QĐ-BCT', 'Quyết định phê duyệt điều chỉnh Quy hoạch thăm dò, khai thác khoáng sản làm vật liệu xây dựng')
    && !thuocPhamVi('3060/QĐ-BCT', 'Quyết định về việc kiện toàn Ban Chỉ đạo chống buôn lậu, gian lận thương mại và hàng giả'));

  // 3b. Lọc nhiễu bản tin hành chính/sự kiện PVTM (#795) nhưng giữ 100% Quyết định pháp lý thật (AD25, QĐ-BCT)
  const TIEU_DE_AD25_QUYET_DINH =
    'Bộ trưởng Bộ Công Thương ban hành quyết định Điều tra áp dụng biện pháp chống bán phá giá đối với một số sản phẩm thép không gỉ cán nguội có xuất xứ từ Cộng hòa nhân dân Trung Hoa, Cộng hòa In-đô-nê-xi-a và Đài Loan (Trung Quốc) (Mã vụ việc AD25)';
  const NHIEU_PVTM_795 = [
    // (1) Bản câu hỏi điều tra cho NSX trong nước và nhà nhập khẩu (#795)
    'Bản câu hỏi điều tra cho nhà sản xuất trong nước và nhà nhập khẩu – Vụ việc điều tra áp dụng biện pháp chống bán phá giá đối với một số sản phẩm thép không gỉ cán nguội có xuất xứ từ Cộng hòa nhân dân Trung Hoa, Cộng hòa In-đô-nê-xi-a và Đài Loan (Mã vụ việc: AD25)',
    // (2) Bản câu hỏi chọn mẫu dành cho NSX/xuất khẩu nước ngoài (#795)
    'Cục Phòng vệ thương mại ban hành Bản câu hỏi chọn mẫu dành cho nhà sản xuất/xuất khẩu nước ngoài trong vụ việc điều tra chống bán phá giá đối với một số sản phẩm thép không gỉ cán nguội có xuất xứ từ Cộng hòa nhân dân Trung Hoa, Cộng hòa In-đô-nê-xi-a và Đài Loan (Trung Quốc) (mã vụ việc: AD25)',
    // (3) Ban hành bản câu hỏi điều tra rà soát phạm vi hàng hóa (#795)
    'Ban hành bản câu hỏi điều tra rà soát phạm vi hàng hóa việc áp dụng biện pháp chống bán phá giá đối với một số sản phẩm thép mạ có xuất xứ từ Cộng hòa nhân dân Trung Hoa và Đại Hàn Dân Quốc (Mã vụ việc: SR01.AD19)',
    // (4) Thông báo tiếp nhận đầy đủ, hợp lệ hồ sơ / tiếp nhận hồ sơ yêu cầu rà soát & điều tra (#795)
    'Cục Phòng vệ thương mại thông báo về việc tiếp nhận đầy đủ, hợp lệ hồ sơ yêu cầu rà soát phạm vi sản phẩm việc áp dụng biện pháp chống bán phá giá đối với sản phẩm thép mạ có xuất xứ từ Trung Quốc và Hàn Quốc',
    'Cục Phòng vệ thương mại thông báo về việc tiếp nhận hồ sơ yêu cầu rà soát biện pháp chống bán phá giá đối với một số sản phẩm cáp thép dự ứng lực có xuất xứ từ Ma-lai-xi-a, Vương quốc Thái Lan và Cộng hòa nhân dân Trung Quốc (vụ việc AD17)',
    'Cục Phòng vệ thương mại thông báo về việc tiếp nhận hồ sơ yêu cầu rà soát biện pháp chống bán phá giá đối với một số sản phẩm ván sợi gỗ có xuất xứ từ Vương quốc Thái Lan và Cộng hòa nhân dân Trung Hoa',
    'Cục Phòng vệ thương mại thông báo về việc tiếp nhận hồ sơ yêu cầu rà soát biện pháp chống bán phá giá đối với một số sản phẩm tháp điện gió có xuất xứ từ Cộng hòa nhân dân Trung Hoa',
    'Cục Phòng vệ thương mại tiếp nhận hồ sơ đầy đủ, hợp lệ yêu cầu điều tra áp dụng biện pháp chống bán phá giá đối với sản phẩm hạt nhựa PET có xuất xứ từ Cộng hòa nhân dân Trung Hoa',
    // (5) Diễn đàn Phòng vệ thương mại (#795)
    'Diễn đàn Phòng vệ thương mại năm 2026: Thúc đẩy năng lực sản xuất quốc gia - Kiến tạo động lực cho tăng trưởng',
    // (6) Thư ngỏ xây dựng báo cáo nghiên cứu (#795)
    'Thư ngỏ về việc xây dựng 01 báo cáo nghiên cứu tổng thể về năng lực phòng vệ thương mại và khả năng thích ứng với biến động kinh tế thế giới của ngành nhựa Việt Nam',
    // Gia hạn thời hạn trả lời bản câu hỏi & tham vấn công khai
    'Cục Phòng vệ thương mại thông báo gia hạn thời hạn trả lời bản câu hỏi điều tra dành cho nhà sản xuất/xuất khẩu nước ngoài trong vụ việc AD25',
    'Thông báo tổ chức phiên tham vấn công khai trong vụ việc điều tra áp dụng biện pháp chống bán phá giá (Mã vụ việc AD25)',
  ];

  t('laNhieuBanTinPvtm & laMocPhapLyPvtm: chặn đủ 6+ nhóm nhiễu PVTM (#795 + gia hạn câu hỏi + tham vấn + tin nước ngoài), giữ 100% QĐ-BCT & quyết định Bộ trưởng BCT (AD25)',
    NHIEU_PVTM_795.every((title) => laNhieuBanTinPvtm(title) && !laMocPhapLyPvtm(null, title) && !thuocPhamVi(null, title, { tram: 'pvtm' }))
    && !laMocPhapLyPvtm(null, 'Hoa Kỳ ban hành kết luận sơ bộ vụ việc điều tra chống bán phá giá đối với tôm nhập khẩu từ Việt Nam')
    && !thuocPhamVi(null, 'Hoa Kỳ ban hành kết luận sơ bộ vụ việc điều tra chống bán phá giá đối với tôm nhập khẩu từ Việt Nam', { tram: 'pvtm' })
    && laMocPhapLyPvtm(null, TIEU_DE_AD25_QUYET_DINH)
    && thuocPhamVi(null, TIEU_DE_AD25_QUYET_DINH, { tram: 'pvtm' })
    && laMocPhapLyPvtm('2927/QĐ-BCT', 'Bộ Công Thương ban hành Quyết định số 2927/QĐ-BCT về kết quả rà soát biện pháp chống bán phá giá đối với cáp thép')
    && thuocPhamVi(null, 'Bộ Công Thương ban hành quyết định miễn trừ áp dụng biện pháp chống bán phá giá đối với sản phẩm thép mạ', { tram: 'pvtm' })
    && thuocPhamVi(null, 'Bộ Công Thương ban hành quyết định gia hạn áp dụng biện pháp tự vệ đối với phôi thép và thép dài nhập khẩu', { tram: 'pvtm' })
    && thuocPhamVi(null, 'Bộ Công Thương ban hành quyết định chấm dứt áp dụng biện pháp chống bán phá giá đối với sản phẩm thép hình chữ H', { tram: 'pvtm' }));

  // 3c. Lọc nhiễu 6 văn bản thuần túy nội địa (#795 & #799) nhưng KHÔNG cắt nhầm văn bản có từ khoá XNK tường minh
  const VB_NOI_DIA_795_799 = [
    {
      soHieu: '54/2026/TT-BYT',
      moTa: 'Sửa đổi, bổ sung một số điều của Thông tư số 02/2024/TT-BYT ngày 12 tháng 3 năm 2024 của Bộ trưởng Bộ Y tế quy định cấp giấy chứng nhận lương y, giấy chứng nhận người có bài thuốc gia truyền, giấy chứng nhận người có phương pháp chữa bệnh gia truyền và kết hợp y học cổ truyền với y học hiện đại tại cơ sở khám bệnh, chữa bệnh',
      ngay: '29/11/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220413',
      tram: 'vanban_chinhphu',
    },
    {
      soHieu: '51/2026/TT-BYT',
      moTa: 'Quy định tiêu chuẩn và nhiệm vụ cộng tác viên công tác xã hội xã, phường, đặc khu thuộc tỉnh, thành phố trực thuộc Trung ương',
      ngay: '29/11/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220410',
      tram: 'vanban_chinhphu',
    },
    {
      soHieu: '33/2026/TT-BNV',
      moTa: 'Quy định về phân cấp thẩm quyền kiểm tra chuyên ngành một số lĩnh vực thuộc phạm vi quản lý nhà nước của Bộ Nội vụ',
      ngay: '29/11/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220408',
      tram: 'vanban_chinhphu',
    },
    {
      soHieu: '76/2026/TT-BCT',
      moTa: 'Quy định về thời giờ làm việc, thời giờ nghỉ ngơi đối với người lao động làm các công việc phải thường trực 24/24 giờ tại cửa hàng xăng dầu và kho xăng dầu',
      ngay: '28/11/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220415',
      tram: 'vanban_chinhphu',
    },
    {
      soHieu: '3135/QĐ-BCT',
      moTa: 'Quyết định số 3135/QĐ-BCT ban hành Kế hoạch hành động của Bộ Công Thương triển khai thực hiện Quyết định số 1954/QĐ-TTg ngày 8/10/2026 của Thủ tướng Chính phủ phê duyệt Chương trình phát triển công nghiệp hóa dược đến năm 2030, tầm nhìn đến năm 2045',
      ngay: '25/11/2026',
      url: 'https://moit.gov.vn/van-ban-phap-luat/quyet-dinh-so-3135-qd-bct-ban-hanh-ke-hoach-hanh-dong-cua-bo-cong-thuong-trien-khai-thuc-hien-quyet-dinh-so-1954-qd-ttg-.html',
      tram: 'moit_vbpl',
    },
    {
      soHieu: '3055/QĐ-BCT',
      moTa: 'Quyết định chấp thuận chủ trương điều chỉnh Quy hoạch hạ tầng dự trữ, cung ứng xăng dầu, khí đốt quốc gia thời kỳ 2021-2030, tầm nhìn đến năm 2050',
      ngay: '17/11/2026',
      url: 'https://moit.gov.vn/van-ban-phap-luat/van-ban-phap-quy/quyet-dinh-chap-thuan-chu-truong-dieu-chinh-quy-hoach-ha-tang-du-tru-cung-ung-xang-dau-khi-dot-quoc-gia-thoi-ky-2021-203.html',
      tram: 'moit_vbpl',
    },
  ];

  t('thuocPhamVi: loại chuẩn xác 6 văn bản nội địa (#795 & #799: 54/TT-BYT, 51/TT-BYT, 33/TT-BNV, 76/TT-BCT, 3135/QĐ-BCT, 3055/QĐ-BCT)',
    VB_NOI_DIA_795_799.every((v) => !thuocPhamVi(v.soHieu, v.moTa, { tram: v.tram, url: v.url })));

  t('thuocPhamVi: ưu tiên từ khoá XNK tường minh (xuất khẩu, nhập khẩu, hải quan, cửa khẩu, biểu thuế) và giữ danh mục hàng hoá KTCN của BNV (16/2026/TT-BNV)',
    thuocPhamVi('1254/QĐ-TTg', 'Về việc phê duyệt Kế hoạch hành động thúc đẩy Cơ chế một cửa quốc gia, Cơ chế một cửa ASEAN, cải cách công tác kiểm tra chuyên ngành đối với hàng hóa xuất khẩu, nhập khẩu và tạo thuận lợi thương mại')
    && thuocPhamVi('1500/QĐ-TTg', 'Quyết định phê duyệt Quy hoạch hạ tầng cửa khẩu biên giới đất liền thời kỳ 2021-2030')
    && thuocPhamVi('32/2012/NĐ-CP', 'Về quản lý xuất khẩu, nhập khẩu văn hóa phẩm không nhằm mục đích kinh doanh')
    && thuocPhamVi('80/2026/TT-BYT', 'Quy định cấp giấy phép nhập khẩu thuốc chưa có giấy đăng ký lưu hành phục vụ nhu cầu điều trị đặc biệt tại cơ sở khám bệnh, chữa bệnh')
    && thuocPhamVi('16/2026/TT-BNV', 'Quy định Danh mục sản phẩm, hàng hóa có mức độ rủi ro trung bình, mức độ rủi ro cao thuộc trách nhiệm quản lý nhà nước của Bộ Nội vụ'));

  // 3d. Hồi quy #858: chặn triệt để văn bản xét tặng/phong tặng danh hiệu vinh dự nhà nước ("Thầy thuốc nhân dân", "Thầy thuốc ưu tú", ...)
  // và chữ "thuốc" bên trong "thầy thuốc", đồng thời giữ 100% văn bản nhập khẩu thuốc/nguyên liệu làm thuốc/dược liệu thật
  const VB_2353_THAY_THUOC = {
    soHieu: '2353/QĐ-TTg',
    moTa: 'Về việc thành lập Hội đồng cấp Nhà nước xét tặng danh hiệu “Thầy thuốc nhân dân”, “Thầy thuốc ưu tú” lần thứ 15 - năm 2027',
    ngay: '01/12/2026',
    url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220444',
    tram: 'vanban_chinhphu',
  };
  const VB_NHAP_KHAU_THUOC_DUOC_LIEU = {
    soHieu: '85/2026/TT-BYT',
    moTa: 'Thông tư quy định việc xuất khẩu, nhập khẩu thuốc, nguyên liệu làm thuốc và dược liệu chưa có giấy đăng ký lưu hành tại Việt Nam',
    ngay: '01/12/2026',
    url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220499',
    tram: 'vanban_chinhphu',
  };
  const VB_78_THUOC_NO_858 = {
    soHieu: '78/2026/TT-BCT',
    moTa: 'Thông tư Quy chuẩn kỹ thuật quốc gia về an toàn sản phẩm vật liệu nổ công nghiệp - thuốc nổ hỗn hợp của các loại thuốc nổ mạnh đơn chất',
    ngay: '30/11/2026',
    url: 'https://moit.gov.vn/van-ban-phap-luat/van-ban-phap-quy/thong-tu-quy-chuan-ky-thuat-quoc-gia-ve-an-toan-san-pham-vat-lieu-no-cong-nghiep-thuoc-no-hon-hop-cua-cac-loai-thuoc-no-.html',
    tram: 'moit_vbpl',
  };

  t('thuocPhamVi hồi quy #858: chặn cứng 2353/QĐ-TTg ("Thầy thuốc nhân dân", "Thầy thuốc ưu tú", danh hiệu vinh dự, "thầy thuốc"), giữ 100% Thông tư nhập khẩu thuốc/dược liệu & 78/2026/TT-BCT',
    !thuocPhamVi(VB_2353_THAY_THUOC.soHieu, VB_2353_THAY_THUOC.moTa, { tram: VB_2353_THAY_THUOC.tram, url: VB_2353_THAY_THUOC.url })
    && !thuocPhamVi('2401/QĐ-CTN', 'Về việc phong tặng danh hiệu “Thầy thuốc ưu tú” và “Nhà giáo nhân dân” năm 2027')
    && !thuocPhamVi('2402/QĐ-TTg', 'Thành lập Hội đồng xét tặng danh hiệu “Nghệ sĩ nhân dân”, “Nghệ sĩ ưu tú” và “Anh hùng Lao động”')
    && !thuocPhamVi('2403/BGDĐT-TĐKT', 'Hướng dẫn hồ sơ xét tặng danh hiệu Nhà giáo ưu tú lần thứ 18')
    && !thuocPhamVi('2404/BYT-TCCB', 'Kế hoạch tổ chức kỷ niệm Ngày Thầy thuốc Việt Nam 27/02 tại các bệnh viện')
    && thuocPhamVi(VB_NHAP_KHAU_THUOC_DUOC_LIEU.soHieu, VB_NHAP_KHAU_THUOC_DUOC_LIEU.moTa, { tram: VB_NHAP_KHAU_THUOC_DUOC_LIEU.tram, url: VB_NHAP_KHAU_THUOC_DUOC_LIEU.url })
    && thuocPhamVi('86/2026/TT-BYT', 'Thông tư quy định quản lý chất lượng dược liệu, vị thuốc cổ truyền nhập khẩu và lưu hành trên thị trường')
    && thuocPhamVi('87/2026/TT-BYT', 'Thông tư quy định việc kê đơn của thầy thuốc đối với thuốc hiếm nhập khẩu chưa có giấy đăng ký lưu hành')
    && thuocPhamVi(VB_78_THUOC_NO_858.soHieu, VB_78_THUOC_NO_858.moTa, { tram: VB_78_THUOC_NO_858.tram, url: VB_78_THUOC_NO_858.url }));

  // 4. daCoTrongSo: khử trùng thông minh biến thể năm & VBHN
  const mockSoBienThe = {
    theoKhoa: new Map([
      [khoa('2017/2026/QĐ-BTC'), [{ so_hieu: '2017/2026/QĐ-BTC', ngay_ban_hanh: '2026-10-15' }]],
      [khoa('888/QĐ-BCT'), [{ so_hieu: '888/QĐ-BCT', ngay_ban_hanh: '2026-09-01' }]],
      [khoa('777/QĐ-BCT'), [{ so_hieu: '777/QĐ-BCT', ngay_ban_hanh: '2020-05-01' }]],
      [khoa('116/VBHN-BNNMT'), [{ so_hieu: '116/VBHN-BNNMT', ngay_ban_hanh: '2026-11-20' }]],
      [khoa('205/2026/VBHN-TT-BTC'), [{ so_hieu: '205/2026/VBHN-TT-BTC', ngay_ban_hanh: '2026-11-10' }]],
    ]),
  };
  t('daCoTrongSo: khớp hai chiều biến thể năm (2017/QĐ-BTC <-> 2017/2026/QĐ-BTC) và VBHN-TT-<BỘ> <-> VBHN-<BỘ>, không trùng nhầm khác năm',
    daCoTrongSo('2017/QĐ-BTC', '15/10/2026', mockSoBienThe) === true
    && daCoTrongSo('2017/QĐ-BTC', '15/10/2021', mockSoBienThe) === false
    && daCoTrongSo('888/2026/QĐ-BCT', '01/09/2026', mockSoBienThe) === true
    && daCoTrongSo('777/2026/QĐ-BCT', '01/05/2026', mockSoBienThe) === false
    && daCoTrongSo('116/2026/VBHN-TT-BNNMT', '20/11/2026', mockSoBienThe) === true
    && daCoTrongSo('205/VBHN-BTC', '10/11/2026', mockSoBienThe) === true);

  // 5. docRssCongBao & docTrangVanBanChinhPhu
  const sampleRss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title></title>
    <description><![CDATA[Sửa đổi thủ tục hải quan &amp; thuế xuất nhập khẩu hàng hóa biên giới]]></description>
    <pubDate>Thu, 26 Nov 2026 00:00:00 GMT</pubDate>
    <link>https://congbao.chinhphu.vn/van-ban/thong-tu-so-154-2026-tt-btc-470500.htm</link>
  </item>
  <item>
    <title>Thông tư 99/2026/TT-BCT</title>
    <description>Quy định mới về cấp giấy chứng nhận xuất xứ hàng hóa C/O mẫu D</description>
    <pubDate>Wed, 25 Nov 2026 00:00:00 GMT</pubDate>
    <link>https://congbao.chinhphu.vn/tin-tuc/bai-viet-khong-chua-slug.htm</link>
  </item>
</channel></rss>`;
  const rssItems = docRssCongBao(sampleRss);
  t('docRssCongBao: trích xuất đủ số hiệu từ slug và fallback tiêu đề, giải mã &amp;',
    rssItems.length === 2
    && rssItems[0].soHieu === '154/2026/TT-BTC'
    && rssItems[0].moTa.includes('&')
    && rssItems[0].tram === 'congbao'
    && rssItems[1].soHieu === '99/2026/TT-BCT'
    && rssItems[1].tram === 'congbao',
    JSON.stringify(rssItems));

  const sampleHtml = `
  <table>
    <tr>
      <td>
        <a href='/?pageid=27160&docid=220358'>
          <span class="code">99/2026/TT-BCT</span>
          <span class="issue-v2">25/11/2026</span>
        </a>
      </td>
      <td><span class="issued-date">25/11/2026</span></td>
      <td>
        <a href='/?pageid=27160&docid=220358'>
          <span class="substract">Quy định mới về cấp C/O và xuất xứ hàng hóa</span>
        </a>
      </td>
    </tr>
    <tr>
      <td>
        <a href='/?pageid=27160&docid=220359'>
          <span class="code">420/2026/NĐ-CP</span>
        </a>
      </td>
      <td><span class="issued-date">23/11/2026</span></td>
      <td>
        <a href='/?pageid=27160&docid=220359'>
          <span class="substract">Quy định chi tiết Luật Hải quan và kiểm tra chuyên ngành</span>
        </a>
      </td>
    </tr>
  </table>
  <div class="extra">
    <a href="/van-ban/88-2026-tt-btc-999111.htm">Hướng dẫn thuế nhập khẩu đối với xăng dầu</a>
  </div>`;
  const vbItems = docTrangVanBanChinhPhu(sampleHtml, 'https://vanban.chinhphu.vn/');
  t('docTrangVanBanChinhPhu: parse bảng HTML và liên kết .htm, khử trùng 2 thẻ a cùng docid',
    vbItems.length === 3
    && vbItems[0].soHieu === '99/2026/TT-BCT'
    && vbItems[0].ngay === '25/11/2026'
    && vbItems[0].url === 'https://vanban.chinhphu.vn/?pageid=27160&docid=220358'
    && vbItems[1].soHieu === '420/2026/NĐ-CP'
    && vbItems[2].soHieu === '88/2026/TT-BTC'
    && vbItems[2].url === 'https://vanban.chinhphu.vn/van-ban/88-2026-tt-btc-999111.htm'
    && vbItems.every((x) => x.tram === 'vanban_chinhphu'),
    JSON.stringify(vbItems));

  // 6. Trạm 3 (docTrangMoit), Trạm 4 (docTrangPvtm), Trạm 5 (docTrangHaiQuan + laVoSpaHaiQuan)
  const sampleMoitHtml = `
    <nav><a href="/van-ban-phap-luat/van-ban-phap-quy">Văn bản pháp quy</a></nav>
    <table>
      <tr><th>STT</th><th>Tên văn bản</th><th>Số hiệu</th><th>Ngày ban hành</th><th>File đính kèm</th></tr>
      <tr>
        <td>1</td>
        <td><a href="/van-ban-phap-luat/thong-tu-68-2026-tt-bct.html" title="Thông tư quy định tỷ lệ hao hụt xăng dầu trong hoạt động kinh doanh và nhập khẩu xăng dầu">Thông tư quy định tỷ lệ hao hụt xăng dầu...</a></td>
        <td>68/2026/TT-BCT</td>
        <td>30/10/2026</td>
        <td><a href="/upload/2005517/20261103/1_TT_2026_68.pdf"><span class="fa fa-download"></span></a></td>
      </tr>
      <tr>
        <td>2</td>
        <td><a href="/van-ban-phap-luat/thong-bao-gia-xang-dau.html">Văn bản số 10094/BCT-TTTN điều hành xăng dầu</a></td>
        <td>Số: 10094/BCT-TTTN</td>
        <td>26/11/2026</td>
        <td></td>
      </tr>
    </table>`;
  const moitItems = docTrangMoit(sampleMoitHtml, 'https://moit.gov.vn/van-ban-phap-luat');
  t('docTrangMoit: trích xuất bảng VBPL Bộ Công Thương (TT-BCT, BCT-*, ngày, pdfUrl, title đầy đủ) và bỏ link menu',
    moitItems.length === 2
    && moitItems[0].soHieu === '68/2026/TT-BCT'
    && moitItems[0].ngay === '30/10/2026'
    && moitItems[0].pdfUrl === 'https://moit.gov.vn/upload/2005517/20261103/1_TT_2026_68.pdf'
    && moitItems[0].moTa.includes('nhập khẩu xăng dầu')
    && moitItems[1].soHieu === '10094/BCT-TTTN'
    && moitItems.every((x) => x.tram === 'moit_vbpl'),
    JSON.stringify(moitItems));

  const samplePvtmHtml = `
    <nav>
      <a href="?page=news&do=browse&category_id=ba011a30">Quyết định miễn trừ</a>
      <a href="?page=legal&category_id=7c13fdf9">Quyết định miễn trừ</a>
    </nav>
    <div class="card">
      <div class="news__body">
        <h3 class="news__title">
          <a href="./default.aspx?page=news-detail&do=detail&id=41933671">Bộ Công Thương ban hành Quyết định số 2927/QĐ-BCT về kết quả rà soát biện pháp chống bán phá giá đối với cáp thép</a>
        </h3>
        <div class="news__info">04/11/2026</div>
      </div>
    </div>`;
  const pvtmItems = docTrangPvtm(samplePvtmHtml, 'https://pvtm.gov.vn/');
  t('docTrangPvtm: trích xuất bài chi tiết QĐ-BCT kèm ngày phát hành, bỏ qua menu danh mục do=browse',
    pvtmItems.length === 1
    && pvtmItems[0].soHieu === '2927/QĐ-BCT'
    && pvtmItems[0].ngay === '04/11/2026'
    && pvtmItems[0].url === 'https://pvtm.gov.vn/default.aspx?page=news-detail&do=detail&id=41933671'
    && pvtmItems[0].tram === 'pvtm',
    JSON.stringify(pvtmItems));

  const sampleCustomsJson = JSON.stringify({
    items: [
      {
        so_hieu: '18391/CHQ-NVTHQ',
        noi_dung_tom_tat: 'Hướng dẫn phân loại hàng hóa và thủ tục hải quan nhập khẩu linh kiện',
        ngay_ban_hanh: '2026-11-20',
        url_chi_tiet: '/index.jsp?pageId=3&id=9988',
        pdf_url_primary: 'https://files.customs.gov.vn/2026/11/18391-chq.pdf',
      },
    ],
  });
  const hqJsonItems = docTrangHaiQuan(sampleCustomsJson, 'https://www.customs.gov.vn/');
  const sampleCustomsSpa = '<!DOCTYPE html><html><head><script>var b="bridge?url=/customs";</script></head><body><div id="main"></div></body></html>';
  t('docTrangHaiQuan & laVoSpaHaiQuan: parse JSON payload Hải quan và nhận diện chính xác vỏ SPA rỗng (<div id="main"></div>)',
    hqJsonItems.length === 1
    && hqJsonItems[0].soHieu === '18391/CHQ-NVTHQ'
    && hqJsonItems[0].pdfUrl === 'https://files.customs.gov.vn/2026/11/18391-chq.pdf'
    && hqJsonItems[0].tram === 'customs'
    && docTrangHaiQuan(sampleCustomsSpa).length === 0
    && laVoSpaHaiQuan(sampleCustomsSpa) === true,
    JSON.stringify(hqJsonItems));

  // 7. chuanHoaDaBao, boQua (sổ loại trừ vĩnh viễn) & phanTichMucRadar với napSo(ROOT) thật
  const soThat = napSo(ROOT);
  const daBao = chuanHoaDaBao([
    {
      title: '[radar] VB mới 2026-11-25: 1 văn bản thuộc phạm vi',
      body: '- [ ] **88/2026/TT-BTC** — Hướng dẫn thuế nhập khẩu ([nguồn](https://vanban.chinhphu.vn/van-ban/88-2026-tt-btc-999111.htm))',
    },
    'https://congbao.chinhphu.vn/van-ban/thong-tu-so-77-2026-tt-byt-470777.htm',
  ]);
  const boQuaLedger = JSON.parse(readFileSync(join(ROOT, 'data/radar-bo-qua.json'), 'utf8'));
  const combinedItems = [
    ...rssItems,
    ...vbItems,
    {
      soHieu: '2531/QĐ-BTP',
      moTa: 'Về việc công bố danh mục dữ liệu mở của Hệ thống thông tin trợ giúp pháp lý',
      ngay: '23/11/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220345',
      tram: 'vanban_chinhphu',
    },
    {
      soHieu: '77/2026/TT-BYT',
      moTa: 'Quy định kiểm tra thiết bị y tế và mỹ phẩm nhập khẩu',
      ngay: '24/11/2026',
      url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-77-2026-tt-byt-470777.htm',
      tram: 'congbao',
    },
    {
      soHieu: '500/2026/QĐ-TTg',
      moTa: 'Quyết định bổ nhiệm nhân sự hội đồng trường đại học công lập',
      ngay: '24/11/2026',
      url: 'https://congbao.chinhphu.vn/van-ban/quyet-dinh-500-2026-qd-ttg-470888.htm',
      tram: 'congbao',
    },
  ];

  const kqPhanTich = phanTichMucRadar(combinedItems, { so: soThat, daBao, boQua: boQuaLedger });
  t('phanTichMucRadar: đối chiếu napSo(), sổ loại trừ bo_qua_loai_tru (2531/QĐ-BTP) và khử trùng liên trạm',
    kqPhanTich.bo_qua_da_co.length === 1
    && kqPhanTich.bo_qua_da_co[0].soHieu === '154/2026/TT-BTC'
    && kqPhanTich.bo_qua_loai_tru.length === 1
    && kqPhanTich.bo_qua_loai_tru[0].soHieu === '2531/QĐ-BTP'
    && kqPhanTich.bo_qua_da_bao.length === 2
    && kqPhanTich.ngoai_pham_vi.length === 1
    && kqPhanTich.ngoai_pham_vi[0].soHieu === '500/2026/QĐ-TTg'
    && kqPhanTich.moi.length === 2
    && kqPhanTich.moi.map((x) => x.soHieu).join(',') === '99/2026/TT-BCT,420/2026/NĐ-CP',
    JSON.stringify({
      moi: kqPhanTich.moi.map((x) => x.soHieu),
      daCo: kqPhanTich.bo_qua_da_co.map((x) => x.soHieu),
      loaiTru: kqPhanTich.bo_qua_loai_tru.map((x) => x.soHieu),
      daBao: kqPhanTich.bo_qua_da_bao.map((x) => x.soHieu),
      ngoai: kqPhanTich.ngoai_pham_vi.map((x) => x.soHieu),
    }));

  // 7b. Hồi quy đối kháng thực chiến từ 4 kỳ chạy #795, #798, #799, #838 qua phanTichMucRadar:
  // - 12 bản tin nhiễu PVTM + 6 văn bản nội địa đều rơi vào `ngoai_pham_vi`
  // - Quyết định điều tra AD25, 56/2026/TT-BYT, 74/2026/TT-BCT, 116/2026/VBHN-TT-BNNMT đều vào `moi` 100%
  const mucThucChien = [
    ...NHIEU_PVTM_795.map((moTa, idx) => ({
      soHieu: null,
      moTa,
      ngay: '25/11/2026',
      url: `https://pvtm.gov.vn/default.aspx?page=news-detail&do=detail&id=nhieu-pvtm-${idx + 1}`,
      tram: 'pvtm',
    })),
    ...VB_NOI_DIA_795_799,
    {
      soHieu: null,
      moTa: TIEU_DE_AD25_QUYET_DINH,
      ngay: '06/11/2026',
      url: 'https://pvtm.gov.vn/default.aspx?page=news-detail&do=detail&category_id=91b07cf1-3658-4f39-b688-73b9e8ff8a05&id=deeff8a1-89f9-4179-8100-9bcf5921ff35',
      tram: 'pvtm',
    },
    {
      soHieu: '56/2026/TT-BYT',
      moTa: 'Ban hành danh mục thuốc có ít nhất 03 hãng trong nước sản xuất trên dây chuyền sản xuất thuốc đáp ứng nguyên tắc, tiêu chuẩn EU-GMP hoặc tương đương EU-GMP và đáp ứng tiêu chí kỹ thuật theo quy định của Bộ Y tế và về chất lượng, giá, khả năng cung cấp',
      ngay: '30/11/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220433',
      tram: 'vanban_chinhphu',
    },
    {
      soHieu: '74/2026/TT-BCT',
      moTa: 'Sửa đổi, bổ sung một số điều của Thông tư số 09/2026/ТТ-ВСТ ngày 26 tháng 02 năm 2026 của Bộ trưởng Bộ Công Thương ban hành Quy chuẩn kỹ thuật Quốc gia đối với các sản phẩm sữa dạng lỏng và một số điều của Thông tư số 10/2026/TT-BCT ngày 26 tháng 02 năm 2026 của Bộ trưởng Bộ Công Thương ban hành Quy chuẩn kỹ thuật Quốc gia về dầu thực vật tinh chế',
      ngay: '26/11/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220396',
      tram: 'vanban_chinhphu',
    },
    {
      soHieu: '116/2026/VBHN-TT-BNNMT',
      moTa: 'Quy định về lưu mẫu giống cây trồng; kiểm định ruộng giống, lấy mẫu vật liệu nhân giống cây trồng; kiểm tra nhà nước về chất lượng giống cây trồng nhập khẩu',
      ngay: '23/11/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220344',
      tram: 'vanban_chinhphu',
    },
  ];
  const kqThucChien = phanTichMucRadar(mucThucChien, {
    so: { theoKhoa: new Map() },
    daBao: null,
    boQua: null,
  });
  t('phanTichMucRadar hồi quy #795/#798/#799/#838: loại sạch 18 mục nhiễu (12 PVTM + 6 nội địa) vào ngoai_pham_vi, giữ chuẩn 4 mốc thật (AD25, 56/TT-BYT, 74/TT-BCT, 116/VBHN-TT-BNNMT) vào moi',
    kqThucChien.ngoai_pham_vi.length === NHIEU_PVTM_795.length + VB_NOI_DIA_795_799.length
    && kqThucChien.moi.length === 4
    && kqThucChien.moi[0].soHieu === null
    && kqThucChien.moi[0].moTa.includes('Mã vụ việc AD25')
    && kqThucChien.moi.slice(1).map((x) => x.soHieu).join(',') === '56/2026/TT-BYT,74/2026/TT-BCT,116/2026/VBHN-TT-BNNMT',
    JSON.stringify({
      moi: kqThucChien.moi.map((x) => x.soHieu || x.moTa.slice(0, 40)),
      ngoaiCount: kqThucChien.ngoai_pham_vi.length,
    }));

  // 7c. Hồi quy #858 qua phanTichMucRadar (cả khi bật sổ data/radar-bo-qua.json lẫn khi không bật sổ):
  // - 2353/QĐ-TTg bị chặn ở cả 2 lớp (bo_qua_loai_tru khi có sổ, ngoai_pham_vi khi boQua=null)
  // - Thông tư nhập khẩu thuốc/dược liệu (85/2026/TT-BYT) và 78/2026/TT-BCT đều vào `moi`
  const kq858CoSoBoQua = phanTichMucRadar(
    [VB_2353_THAY_THUOC, VB_NHAP_KHAU_THUOC_DUOC_LIEU, VB_78_THUOC_NO_858],
    { so: { theoKhoa: new Map() }, daBao: null, boQua: boQuaLedger },
  );
  const kq858KhongSoBoQua = phanTichMucRadar(
    [VB_2353_THAY_THUOC, VB_NHAP_KHAU_THUOC_DUOC_LIEU, VB_78_THUOC_NO_858],
    { so: { theoKhoa: new Map() }, daBao: null, boQua: null },
  );
  t('phanTichMucRadar hồi quy #858: 2353/QĐ-TTg bị chặn ở cả data/radar-bo-qua.json lẫn bộ lọc thuocPhamVi; giữ nguyên Thông tư nhập khẩu thuốc/dược liệu',
    kq858CoSoBoQua.bo_qua_loai_tru.length === 1
    && kq858CoSoBoQua.bo_qua_loai_tru[0].soHieu === '2353/QĐ-TTg'
    && kq858CoSoBoQua.moi.map((x) => x.soHieu).join(',') === '85/2026/TT-BYT,78/2026/TT-BCT'
    && kq858KhongSoBoQua.ngoai_pham_vi.length === 1
    && kq858KhongSoBoQua.ngoai_pham_vi[0].soHieu === '2353/QĐ-TTg'
    && kq858KhongSoBoQua.moi.map((x) => x.soHieu).join(',') === '85/2026/TT-BYT,78/2026/TT-BCT',
    JSON.stringify({ coSo: kq858CoSoBoQua, khongSo: kq858KhongSoBoQua }));

  // 7d. Hồi quy #1191: loại thuyền viên tàu cá (69/2026/TT-BNNMT) & Quỹ bình ổn giá xăng dầu (3228/QĐ-BCT) ở cả sổ bỏ qua lẫn bộ lọc thuocPhamVi; giữ văn bản XNK xăng dầu có nhắc Quỹ BOG
  const kq1191Input = [
    {
      soHieu: '69/2026/TT-BNNMT',
      moTa: 'Quy định về thuyền viên tàu cá, tàu phục vụ nuôi trồng thủy sản, tàu công vụ thủy sản',
      ngay: '28/11/2026',
      url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-69-2026-tt-bnnmt-472061.htm',
      tram: 'congbao',
    },
    {
      soHieu: null,
      moTa: 'Thông tư hướng dẫn thi, cấp chứng chỉ thuyền viên, người lái phương tiện đường thủy',
      ngay: '01/12/2026',
      url: 'https://congbao.chinhphu.vn/van-ban/test-thuyen-vien-472999.htm',
      tram: 'congbao',
    },
    {
      soHieu: '3228/QĐ-BCT',
      moTa: 'Quyết định về áp dụng biện pháp sử dụng Quỹ bình ổn giá xăng dầu',
      ngay: '03/12/2026',
      url: 'https://moit.gov.vn/van-ban-phap-luat/van-ban-phap-quy/quyet-dinh-ve-ap-dung-bien-phap-su-dung-quy-binh-on-gia-xang-dau.html',
      tram: 'moit_vbpl',
    },
    {
      soHieu: '998/2026/NĐ-CP',
      moTa: 'Nghị định sửa đổi quy định xuất khẩu, nhập khẩu xăng dầu và hạch toán Quỹ bình ổn giá xăng dầu',
      ngay: '17/12/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=229999',
      tram: 'vanban_chinhphu',
    },
    {
      soHieu: '49/2026/NQ-CP',
      moTa: 'Về tháo gỡ khó khăn, vướng mắc về cửa khẩu đối với hàng hóa phục vụ các dự án đầu tư tại Lào',
      ngay: '16/12/2026',
      url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=220693',
      tram: 'vanban_chinhphu',
    },
  ];
  const kq1191CoSoBoQua = phanTichMucRadar(kq1191Input, { so: { theoKhoa: new Map() }, daBao: null, boQua: boQuaLedger });
  const kq1191KhongSoBoQua = phanTichMucRadar(kq1191Input, { so: { theoKhoa: new Map() }, daBao: null, boQua: null });
  t('phanTichMucRadar hồi quy #1191: chặn 69/2026/TT-BNNMT và 3228/QĐ-BCT ở cả sổ bỏ qua lẫn bộ lọc thuocPhamVi, không chặn oan XNK xăng dầu',
    kq1191CoSoBoQua.bo_qua_loai_tru.map((x) => x.soHieu).join(',') === '69/2026/TT-BNNMT,3228/QĐ-BCT'
    && kq1191CoSoBoQua.ngoai_pham_vi.length === 1
    && kq1191CoSoBoQua.moi.map((x) => x.soHieu).join(',') === '998/2026/NĐ-CP,49/2026/NQ-CP'
    && kq1191KhongSoBoQua.ngoai_pham_vi.map((x) => x.soHieu || 'nv').join(',') === '69/2026/TT-BNNMT,nv,3228/QĐ-BCT'
    && kq1191KhongSoBoQua.moi.map((x) => x.soHieu).join(',') === '998/2026/NĐ-CP,49/2026/NQ-CP',
    JSON.stringify({ coSo: kq1191CoSoBoQua, khongSo: kq1191KhongSoBoQua }));

  // 8. chayRadar 5 trạm: trạm phụ lỗi / customs trả SPA rỗng đều ghi cảnh báo mà không gãy
  const kqBestEffort = await chayRadar({
    root: ROOT,
    boQua: null,
    fetchFn: async (url) => {
      if (url.includes('congbao.chinhphu.vn')) {
        return { ok: true, status: 200, text: async () => sampleRss };
      }
      if (url.includes('customs.gov.vn')) {
        return { ok: true, status: 200, text: async () => sampleCustomsSpa };
      }
      return { ok: false, status: 403, statusText: 'Forbidden', text: async () => '' };
    },
  });
  const md = dinhDangMarkdownRadar(kqBestEffort);
  t('chayRadar 5 trạm + dinhDangMarkdownRadar: trạm 403 vào loi_tram, customs SPA rỗng vào canh_bao_tram, Markdown hiển thị đầy đủ',
    kqBestEffort.tram_thanh_cong.includes('congbao')
    && kqBestEffort.loi_tram.length === 3
    && kqBestEffort.canh_bao_tram.length === 1
    && kqBestEffort.canh_bao_tram[0].tram === 'customs'
    && kqBestEffort.moi.length === 1
    && md.includes('- **Đã loại trừ (sổ bỏ qua)**: 0')
    && md.includes('- [ ] **99/2026/TT-BCT**')
    && md.includes('Cảnh báo trạm')
    && md.includes('SPA rỗng'),
    JSON.stringify({ tram: kqBestEffort.tram_thanh_cong, loi: kqBestEffort.loi_tram, cb: kqBestEffort.canh_bao_tram }));

  // 8b. chayRadar Trạm 5 tự chuyển sang API POST lay_van_ban khi trang chủ trả vỏ SPA rỗng + lọc nhiễu biên lai/cơ cấu HQ
  const kqCustomsFallback = await chayRadar({
    root: ROOT,
    boQua: null,
    fetchFn: async (url, opts) => {
      if (url.includes('bridge?url=/customs/api/lay_van_ban') && opts?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify([
            {
              MA: '107336',
              SO_HIEU: '25810/TB-CHQ',
              NOI_DUNG_TOM_TAT: 'Thông báo kết quả xác định trước mã số',
              NGAY_BAN_HANH: '24/12/2026',
              DUONG_DAN_FILE_DINH_KEM: '/CustomsCMS/TONG_CUC/2026/12/24/VB_25810.pdf',
            },
            {
              MA: '107350',
              SO_HIEU: '2666/NVTHQ-DTTH',
              NOI_DUNG_TOM_TAT: 'Thông báo phát hành biên lai thu thuế, phí hải quan điện tử của Công ty cổ phần Y',
              NGAY_BAN_HANH: '22/12/2026',
            },
          ]),
        };
      }
      if (url.includes('customs.gov.vn')) {
        return { ok: true, status: 200, text: async () => sampleCustomsSpa };
      }
      return { ok: false, status: 403, statusText: 'Forbidden', text: async () => '' };
    },
  });
  t('chayRadar #1231: tự chuyển sang lay_van_ban khi trang chính customs trả vỏ SPA, đọc khóa chữ HOA và chặn nhiễu biên lai',
    kqCustomsFallback.tram_thanh_cong.includes('customs')
    && kqCustomsFallback.canh_bao_tram.length === 0
    && kqCustomsFallback.moi.map((x) => x.soHieu).join(',') === '25810/TB-CHQ'
    && kqCustomsFallback.moi[0].pdfUrl === 'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2026/12/24/VB_25810.pdf'
    && kqCustomsFallback.ngoai_pham_vi.length === 1,
    JSON.stringify({ tram: kqCustomsFallback.tram_thanh_cong, moi: kqCustomsFallback.moi, cb: kqCustomsFallback.canh_bao_tram }));

  // 9. E2E CLI trong tmpdir() với --offline-rss, --da-bao-json, --bo-qua-json, --markdown, --json, --root
  const workDir = makeTmp('oz-radar-e2e-');
  const tmpRepo = join(workDir, 'repo');
  cpSync(join(ROOT, 'registry'), join(tmpRepo, 'registry'), { recursive: true });
  cpSync(join(ROOT, 'data/radar-bo-qua.json'), join(tmpRepo, 'data/radar-bo-qua.json'));

  const rssFile = join(workDir, 'feed.rss');
  writeFileSync(rssFile, `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <description><![CDATA[Thông tư sửa đổi thủ tục hải quan biên giới]]></description>
    <pubDate>Thu, 26 Nov 2026 00:00:00 GMT</pubDate>
    <link>https://congbao.chinhphu.vn/van-ban/thong-tu-so-154-2026-tt-btc-470500.htm</link>
  </item>
  <item>
    <description><![CDATA[Thông tư quy định hạn ngạch thuế quan nhập khẩu thuốc lá nguyên liệu]]></description>
    <pubDate>Thu, 26 Nov 2026 00:00:00 GMT</pubDate>
    <link>https://congbao.chinhphu.vn/van-ban/thong-tu-so-25-2026-tt-bct-470901.htm</link>
  </item>
  <item>
    <description><![CDATA[Nghị định mới về mã số hàng hóa và phân loại hàng xuất nhập khẩu]]></description>
    <pubDate>Thu, 26 Nov 2026 00:00:00 GMT</pubDate>
    <link>https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-430-2026-nd-cp-470902.htm</link>
  </item>
  <item>
    <title>Quyết định 2531/QĐ-BTP</title>
    <description><![CDATA[Về việc công bố danh mục dữ liệu mở của Hệ thống thông tin trợ giúp pháp lý]]></description>
    <pubDate>Thu, 26 Nov 2026 00:00:00 GMT</pubDate>
    <link>https://vanban.chinhphu.vn/?pageid=27160&amp;docid=220345</link>
  </item>
  <item>
    <description><![CDATA[Quyết định bổ nhiệm cán bộ quản lý đào tạo]]></description>
    <pubDate>Thu, 26 Nov 2026 00:00:00 GMT</pubDate>
    <link>https://congbao.chinhphu.vn/van-ban/quyet-dinh-so-999-qd-ttg-470903.htm</link>
  </item>
</channel></rss>`, 'utf8');

  const daBaoFile = join(workDir, 'da-bao.json');
  writeFileSync(daBaoFile, JSON.stringify({ '25/2026/TT-BCT': { issue: '#100' } }), 'utf8');
  const mdFile = join(workDir, 'bao-cao', 'radar.md');

  const cli = spawnSync(
    process.execPath,
    [
      join(ROOT, 'tools/radar-luat-moi.mjs'),
      '--offline-rss',
      rssFile,
      '--da-bao-json',
      daBaoFile,
      '--bo-qua-json',
      join(tmpRepo, 'data/radar-bo-qua.json'),
      '--markdown',
      mdFile,
      '--json',
      '--root',
      tmpRepo,
    ],
    { encoding: 'utf8' }
  );

  let parsed = null;
  try { parsed = JSON.parse(cli.stdout); } catch { /* noop */ }
  const mdContent = existsSync(mdFile) ? readFileSync(mdFile, 'utf8') : '';

  t('CLI --offline-rss --da-bao-json --bo-qua-json --markdown --json --root trong tmpdir()',
    cli.status === 0
    && parsed !== null
    && parsed.che_do === 'offline_rss'
    && parsed.thong_ke.moi === 1
    && parsed.thong_ke.bo_qua_da_co === 1
    && parsed.thong_ke.bo_qua_da_bao === 1
    && parsed.thong_ke.bo_qua_loai_tru === 1
    && parsed.thong_ke.ngoai_pham_vi === 1
    && parsed.moi[0].soHieu === '430/2026/ND-CP'
    && mdContent.includes('- [ ] **430/2026/ND-CP**'),
    `status=${cli.status} stderr=${cli.stderr} stdout=${cli.stdout}`);
} finally {
  for (const d of tmpDirs) {
    rmSync(d, { recursive: true, force: true });
  }
}

// 10. Chạy tiếp toàn bộ kiểm thử của tools/test/test-nap-stub-radar.mjs để npm test tự bao phủ mà không sửa package.json
const kqNapStub = await chayTestNapStubRadar();
pass += kqNapStub.pass;
fail += kqNapStub.fail;

console.log(`TONG: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);

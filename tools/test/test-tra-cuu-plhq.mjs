#!/usr/bin/env node
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { VIET_TAT_PLHQ, boSungVbHetHanTieuDiem, gomNhomSuaDoiMotMot, hoiPhapLuat, laYeuCauMienGiamHoanThueXnk, phanLoaiChuDeDanSuNoiDia, taoKhoTraCuu, traChinhSachTheoMaHs } from '../lib/tra-cuu-plhq.mjs';
import { khoa } from '../lib/registry.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');

let pass = 0;
let fail = 0;

function t(name, ok, extra = '') {
  if (ok) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.error(`FAIL ${name}${extra ? ` -> ${extra}` : ''}`);
  }
}

function soGia({ vanBan = [], wikiSources = [], wikiConcepts = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'plhq-w15-'));
  mkdirSync(join(root, 'registry', 'van-ban'), { recursive: true });
  mkdirSync(join(root, 'wiki', 'summary'), { recursive: true });
  mkdirSync(join(root, 'wiki', 'concepts'), { recursive: true });
  mkdirSync(join(root, 'wiki', 'sources'), { recursive: true });
  mkdirSync(join(root, 'danh-muc'), { recursive: true });

  for (const f of ['cay-xnk.yaml', 'co-quan.yaml', 'nguon-uy-tin.yaml']) {
    cpSync(join(ROOT, 'registry', f), join(root, 'registry', f));
  }

  for (const doc of vanBan) {
    const fileSlug = doc.slug;
    writeFileSync(join(root, 'registry', 'van-ban', `${fileSlug}.yaml`), yaml.dump(doc, { lineWidth: 120 }), 'utf8');
  }

  for (const page of wikiSources) {
    const { body, ...fm } = page;
    const md = `---\n${yaml.dump(fm, { lineWidth: 120 })}---\n\n${body}\n`;
    writeFileSync(join(root, 'wiki', 'sources', `${page.slug}.md`), md, 'utf8');
  }

  for (const page of wikiConcepts) {
    const { body, ...fm } = page;
    const md = `---\n${yaml.dump(fm, { lineWidth: 120 })}---\n\n${body}\n`;
    writeFileSync(join(root, 'wiki', 'concepts', `${page.slug}.md`), md, 'utf8');
  }

  return root;
}

function docMau(overrides) {
  return {
    loai: 'NGHI_DINH',
    co_quan: 'Chính phủ',
    ngay_ban_hanh: '2026-01-15',
    nhanh: ['thu-tuc-hai-quan/khai-hai-quan'],
    tinh_trang: 'CON_HIEU_LUC',
    hieu_luc_tu: '2026-03-01',
    nguon: [{ url: 'https://vanban.chinhphu.vn/fake-doc', truy_cap: '2026-03-01' }],
    xac_minh: {
      muc: 'NGUON_A',
      ngay_xac_minh: '2026-03-01',
    },
    ...overrides,
  };
}

let cachedLiveStore = null;
async function layLiveStore() {
  if (!cachedLiveStore) cachedLiveStore = await taoKhoTraCuu({ root: ROOT });
  return cachedLiveStore;
}

// --- Test 1: Chuẩn hóa ngày zero-padding (d/m/yyyy, dd/mm/yyyy, yyyy-mm-dd) & không tính trùng bonus ---
{
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '10/2026/NĐ-CP',
        slug: '10-2026-nd-cp',
        ten: 'Nghị định về thủ tục khai bổ sung hồ sơ hải quan',
      }),
      docMau({
        so_hieu: '11/2026/NĐ-CP',
        slug: '11-2026-nd-cp',
        ten: 'Nghị định về thủ tục khai bổ sung hồ sơ hải quan theo năm',
      }),
      docMau({
        so_hieu: '12/2026/NĐ-CP',
        slug: '12-2026-nd-cp',
        ten: 'Nghị định về thủ tục khai bổ sung áp dụng mốc ISO',
      }),
    ],
    wikiSources: [
      {
        so_hieu: '10/2026/NĐ-CP',
        slug: '10-2026-nd-cp',
        tieu_de: '10/2026/NĐ-CP thủ tục khai bổ sung',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '10/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Hiệu lực thi hành\n\nQuy định thủ tục khai bổ sung hồ sơ hải quan có hiệu lực từ ngày 14/08/2026 trên toàn quốc.',
      },
      {
        so_hieu: '11/2026/NĐ-CP',
        slug: '11-2026-nd-cp',
        tieu_de: '11/2026/NĐ-CP thủ tục khai bổ sung',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '11/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Hiệu lực thi hành\n\nQuy định thủ tục khai bổ sung hồ sơ hải quan ban hành trong năm 2026 trên toàn quốc.',
      },
      {
        so_hieu: '12/2026/NĐ-CP',
        slug: '12-2026-nd-cp',
        tieu_de: '12/2026/NĐ-CP thủ tục khai bổ sung',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '12/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Hiệu lực thi hành\n\nQuy định thủ tục khai bổ sung hồ sơ hải quan áp dụng mốc 14/08/2026 và 2026-08-14 cùng mốc 2026-07-01.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const res1 = hoiPhapLuat(store, 'thủ tục khai bổ sung hồ sơ hải quan áp dụng ngày 14/8/2026', { limit: 5 });
    const kq10 = res1.ket_qua.find((x) => x.slug === '10-2026-nd-cp');
    const kq11 = res1.ket_qua.find((x) => x.slug === '11-2026-nd-cp');
    const kq12 = res1.ket_qua.find((x) => x.slug === '12-2026-nd-cp');
    t(
      '(1a) Ngày không đệm 14/8/2026 khớp 14/08/2026 và thắng mốc chỉ có năm 2026',
      Boolean(kq10 && kq11 && kq10.diem_phu_hop > kq11.diem_phu_hop),
      JSON.stringify({ kq10: kq10?.diem_phu_hop, kq11: kq11?.diem_phu_hop }),
    );

    const resIso = hoiPhapLuat(store, 'thủ tục khai bổ sung áp dụng mốc 1/7/2026', { limit: 5 });
    t(
      '(1b) Ngày không đệm 1/7/2026 khớp chuẩn ISO 2026-07-01 lên #1',
      resIso.ket_qua[0]?.slug === '12-2026-nd-cp',
      JSON.stringify(resIso.ket_qua.map((x) => [x.slug, x.diem_phu_hop])),
    );

    const resDup = hoiPhapLuat(store, 'thủ tục khai bổ sung hồ sơ hải quan 14/8/2026', { limit: 5 });
    const dup10 = resDup.ket_qua.find((x) => x.slug === '10-2026-nd-cp');
    const dup12 = resDup.ket_qua.find((x) => x.slug === '12-2026-nd-cp');
    t(
      '(1c) Cùng một ngày 14/8/2026 xuất hiện cả dd/mm/yyyy lẫn yyyy-mm-dd không bị cộng điểm thưởng hai lần',
      Boolean(dup10 && dup12 && kq12 && dup10.diem_phu_hop === dup12.diem_phu_hop),
      JSON.stringify({ dup10: dup10?.diem_phu_hop, dup12: dup12?.diem_phu_hop }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 2: Năm 4 chữ số thuần túy (2026) không lấn át specificTokens/accentedSpecificTokens ---
{
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '20/2026/TT-BTC',
        slug: '20-2026-tt-btc',
        loai: 'THONG_TU',
        co_quan: 'Bộ Tài chính',
        ten: 'Thông tư quy định giấy phép nhập khẩu tiền chất công nghiệp',
      }),
      docMau({
        so_hieu: '21/2026/TT-BTC',
        slug: '21-2026-tt-btc',
        loai: 'THONG_TU',
        co_quan: 'Bộ Tài chính',
        ten: 'Thông tư hướng dẫn nhập khẩu chung năm 2026',
      }),
    ],
    wikiSources: [
      {
        so_hieu: '20/2026/TT-BTC',
        slug: '20-2026-tt-btc',
        tieu_de: 'Thông tư về giấy phép nhập khẩu tiền chất công nghiệp',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '20/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Nội dung chính\n\nTổ chức xin giấy phép nhập khẩu tiền chất công nghiệp nộp bộ hồ sơ điện tử qua cổng một cửa.',
      },
      {
        so_hieu: '21/2026/TT-BTC',
        slug: '21-2026-tt-btc',
        tieu_de: 'Quy định nhập khẩu năm 2026',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '21/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Phạm vi năm 2026\n\nQuy định chung về hoạt động nhập khẩu hàng hóa áp dụng năm 2026 theo lộ trình cải cách năm 2026.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const res = hoiPhapLuat(store, 'quy định năm 2026 về giấy phép nhập khẩu tiền chất công nghiệp', { limit: 5 });
    t(
      '(2) Năm 4 chữ số 2026 không đẩy văn bản nhiễu năm 2026 vượt lên văn bản đúng chủ đề',
      res.ket_qua[0]?.slug === '20-2026-tt-btc' && res.van_ban_lien_quan[0]?.so_hieu === '20/2026/TT-BTC',
      JSON.stringify({ kq: res.ket_qua.map((x) => [x.slug, x.diem_phu_hop]), vb: res.van_ban_lien_quan.map((x) => x.so_hieu) }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 3: Hạ ưu tiên CHUA_CO_HIEU_LUC trên wiki chunks & điều khoản nguồn A trừ khi ghim số hiệu hoặc hỏi năm hiệu lực tương lai ---
{
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '31/2021/NĐ-CP',
        slug: '31-2021-nd-cp',
        ngay_ban_hanh: '2021-03-10',
        tinh_trang: 'CON_HIEU_LUC',
        hieu_luc_tu: '2021-05-01',
        nhanh: ['kiem-tra-chuyen-nganh/chat-luong-hang-hoa'],
        ten: 'Nghị định quản lý chất lượng thiết bị đo nhập khẩu',
        xac_minh: {
          muc: 'NGUON_A',
          ngay_xac_minh: '2026-03-01',
          dieu_khoan: [
            {
              dieu: 8,
              ten: 'Kiểm tra chất lượng thiết bị đo nhập khẩu',
              toan_van: 'Doanh nghiệp nhập khẩu thiết bị đo phải thực hiện kiểm tra chất lượng trước khi thông quan.',
              nghia_vu_xnk: ['Nộp kết quả kiểm tra chất lượng thiết bị đo'],
            },
          ],
        },
      }),
      docMau({
        so_hieu: '30/2026/TT-BKHCN',
        slug: '30-2026-tt-bkhcn',
        loai: 'THONG_TU',
        co_quan: 'Bộ Khoa học và Công nghệ',
        ngay_ban_hanh: '2026-06-01',
        tinh_trang: 'CHUA_CO_HIEU_LUC',
        hieu_luc_tu: '2027-01-01',
        nhanh: ['kiem-tra-chuyen-nganh/chat-luong-hang-hoa'],
        ten: 'Thông tư mới về kiểm tra chất lượng thiết bị đo hiệu lực từ 01/01/2027',
        xac_minh: {
          muc: 'NGUON_A',
          ngay_xac_minh: '2026-06-05',
          dieu_khoan: [
            {
              dieu: 5,
              ten: 'Kiểm tra chất lượng thiết bị đo từ 2027',
              toan_van: 'Quy định kiểm tra chất lượng thiết bị đo nhập khẩu có hiệu lực thi hành từ ngày 01/01/2027.',
              nghia_vu_xnk: ['Đăng ký kiểm tra chất lượng thiết bị đo theo quy định mới'],
            },
          ],
        },
      }),
    ],
    wikiSources: [
      {
        so_hieu: '31/2021/NĐ-CP',
        slug: '31-2021-nd-cp',
        tieu_de: 'Kiểm tra chất lượng thiết bị đo',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '31/2021/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Quy định hiện hành\n\nKiểm tra chất lượng thiết bị đo áp dụng cho hàng nhập khẩu thuộc diện quản lý chuyên ngành.',
      },
      {
        so_hieu: '30/2026/TT-BKHCN',
        slug: '30-2026-tt-bkhcn',
        tieu_de: 'Quy định kiểm tra chất lượng thiết bị đo năm 2027',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '30/2026/TT-BKHCN', tinh_trang: 'CHUA_CO_HIEU_LUC' }],
        body: '## Hiệu lực từ 01/01/2027\n\nQuy định kiểm tra chất lượng thiết bị đo nhập khẩu sẽ có hiệu lực từ ngày 01/01/2027.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });

    const resCurrent = hoiPhapLuat(store, 'quy định kiểm tra chất lượng thiết bị đo nhập khẩu', { limit: 5 });
    t(
      '(3a) Câu hỏi hiện hành ưu tiên CON_HIEU_LUC (31/2021/NĐ-CP) lên #1 thay vì CHUA_CO_HIEU_LUC (30/2026/TT-BKHCN)',
      resCurrent.ket_qua[0]?.slug === '31-2021-nd-cp'
        && resCurrent.dieu_khoan_nguon_a[0]?.so_hieu === '31/2021/NĐ-CP'
        && resCurrent.van_ban_lien_quan[0]?.so_hieu === '31/2021/NĐ-CP',
      JSON.stringify({
        kq: resCurrent.ket_qua.map((x) => [x.slug, x.diem_phu_hop]),
        dk: resCurrent.dieu_khoan_nguon_a.map((x) => [x.so_hieu, x.diem_phu_hop]),
        vb: resCurrent.van_ban_lien_quan.map((x) => x.so_hieu),
      }),
    );

    const resFutureYear = hoiPhapLuat(store, 'quy định kiểm tra chất lượng thiết bị đo áp dụng từ 01/01/2027', { limit: 5 });
    t(
      '(3b) Câu hỏi nêu mốc 01/01/2027 không hạ ưu tiên văn bản CHUA_CO_HIEU_LUC có hiệu lực tương ứng',
      resFutureYear.ket_qua[0]?.slug === '30-2026-tt-bkhcn'
        && resFutureYear.dieu_khoan_nguon_a[0]?.so_hieu === '30/2026/TT-BKHCN',
      JSON.stringify({
        kq: resFutureYear.ket_qua.map((x) => [x.slug, x.diem_phu_hop]),
        dk: resFutureYear.dieu_khoan_nguon_a.map((x) => [x.so_hieu, x.diem_phu_hop]),
      }),
    );

    const resFutureYearOnly = hoiPhapLuat(store, 'quy định kiểm tra chất lượng thiết bị đo năm 2027', { limit: 5 });
    t(
      '(3c) Câu hỏi nêu năm hiệu lực tương lai 2027 không hạ ưu tiên văn bản hiệu lực 2027',
      resFutureYearOnly.ket_qua[0]?.slug === '30-2026-tt-bkhcn'
        && resFutureYearOnly.dieu_khoan_nguon_a[0]?.so_hieu === '30/2026/TT-BKHCN',
      JSON.stringify({
        kq: resFutureYearOnly.ket_qua.map((x) => [x.slug, x.diem_phu_hop]),
        dk: resFutureYearOnly.dieu_khoan_nguon_a.map((x) => [x.so_hieu, x.diem_phu_hop]),
      }),
    );

    const resPinned = hoiPhapLuat(store, '30/2026/TT-BKHCN về kiểm tra chất lượng thiết bị đo', { limit: 5 });
    t(
      '(3d) Câu hỏi ghim đích danh số hiệu CHUA_CO_HIEU_LUC giữ nguyên văn bản được ghim ở #1',
      resPinned.van_ban_lien_quan[0]?.so_hieu === '30/2026/TT-BKHCN'
        && resPinned.van_ban_lien_quan[0]?.khop_so_hieu_truc_tiep === true,
      JSON.stringify(resPinned.van_ban_lien_quan.slice(0, 2)),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 4: Mở rộng VIET_TAT_PLHQ đồng nghĩa nghiệp vụ phổ quát & ranh giới từ an toàn ---
{
  const hasAllKeys = ['o to', 'cua khau nhap', 'ktstq', 'dncx', 'sxxk', 'tntx'].every((k) => VIET_TAT_PLHQ.has(k));
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '40/2026/NĐ-CP',
        slug: '40-2026-nd-cp',
        ten: 'Nghị định thủ tục nhập khẩu xe cơ giới và phương tiện giao thông qua cửa khẩu',
      }),
      docMau({
        so_hieu: '41/2026/NĐ-CP',
        slug: '41-2026-nd-cp',
        ten: 'Nghị định quy định số tờ khai và cơ tổ chức thực hiện thủ tục nhập khẩu',
      }),
      docMau({
        so_hieu: '42/2026/TT-BTC',
        slug: '42-2026-tt-btc',
        loai: 'THONG_TU',
        co_quan: 'Bộ Tài chính',
        ten: 'Thông tư về kiểm tra sau thông quan đối với doanh nghiệp chế xuất, sản xuất xuất khẩu và tạm nhập tái xuất',
      }),
    ],
    wikiSources: [
      {
        so_hieu: '40/2026/NĐ-CP',
        slug: '40-2026-nd-cp',
        tieu_de: 'Nhập khẩu xe cơ giới qua cửa khẩu',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '40/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Thủ tục\n\nNhập khẩu xe cơ giới và phương tiện giao thông thực hiện tại cửa khẩu theo quy định kiểm tra an toàn kỹ thuật.',
      },
      {
        so_hieu: '41/2026/NĐ-CP',
        slug: '41-2026-nd-cp',
        tieu_de: 'Quy định số tờ khai và cơ tổ chức nhập khẩu',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '41/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Khai báo\n\nNgười khai ghi số tờ khai và thông tin cơ tổ chức tiếp nhận hồ sơ khi làm thủ tục nhập khẩu.',
      },
      {
        so_hieu: '42/2026/TT-BTC',
        slug: '42-2026-tt-btc',
        tieu_de: 'Kiểm tra sau thông quan, doanh nghiệp chế xuất, sản xuất xuất khẩu, tạm nhập tái xuất',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '42/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Phạm vi\n\nKiểm tra sau thông quan áp dụng với doanh nghiệp chế xuất, loại hình sản xuất hàng hóa xuất khẩu và hàng tạm nhập tái xuất.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const resOto = hoiPhapLuat(store, 'thủ tục nhập khẩu ô tô qua cửa khẩu nhập', { limit: 5 });
    const d40 = resOto.ket_qua.find((x) => x.slug === '40-2026-nd-cp');
    const d41 = resOto.ket_qua.find((x) => x.slug === '41-2026-nd-cp');
    t(
      '(4a) Đồng nghĩa VIET_TAT_PLHQ mở rộng ô tô/cửa khẩu nhập và không khớp nhầm chuỗi con "số tờ khai"',
      hasAllKeys && resOto.ket_qua[0]?.slug === '40-2026-nd-cp' && (!d41 || d40.diem_phu_hop > d41.diem_phu_hop),
      JSON.stringify({ hasAllKeys, kq: resOto.ket_qua.map((x) => [x.slug, x.diem_phu_hop]) }),
    );

    const resAbbr = hoiPhapLuat(store, 'quy trình ktstq đối với dncx, sxxk và tntx', { limit: 5 });
    t(
      '(4b) Mở rộng ktstq, dncx, sxxk, tntx truy hồi trúng văn bản tương ứng ở #1',
      resAbbr.ket_qua[0]?.slug === '42-2026-tt-btc' && resAbbr.van_ban_lien_quan[0]?.so_hieu === '42/2026/TT-BTC',
      JSON.stringify({ kq: resAbbr.ket_qua.map((x) => [x.slug, x.diem_phu_hop]) }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 5: Liên kết chuỗi sửa đổi/hướng dẫn còn hiệu lực trong hoiPhapLuat ---
{
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '50/2020/NĐ-CP',
        slug: '50-2020-nd-cp',
        ngay_ban_hanh: '2020-04-01',
        tinh_trang: 'HET_HIEU_LUC_MOT_PHAN',
        hieu_luc_tu: '2020-05-15',
        nhanh: ['thu-tuc-hai-quan/gia-cong-sxxk'],
        ten: 'Nghị định về miễn thuế nguyên liệu nhập khẩu hàng gia công xuất khẩu',
      }),
      docMau({
        so_hieu: '51/2024/NĐ-CP',
        slug: '51-2024-nd-cp',
        ngay_ban_hanh: '2024-04-01',
        tinh_trang: 'CON_HIEU_LUC',
        hieu_luc_tu: '2024-05-01',
        nhanh: ['thu-tuc-hai-quan/gia-cong-sxxk'],
        ten: 'Nghị định sửa đổi, bổ sung một số điều về hàng gia công',
        quan_he: {
          sua_doi: [{ so_hieu: '50/2020/NĐ-CP', tu_ngay: '2024-05-01' }],
        },
      }),
      docMau({
        so_hieu: '52/2024/TT-BTC',
        slug: '52-2024-tt-btc',
        loai: 'THONG_TU',
        co_quan: 'Bộ Tài chính',
        ngay_ban_hanh: '2024-05-10',
        tinh_trang: 'CON_HIEU_LUC',
        hieu_luc_tu: '2024-06-01',
        nhanh: ['thu-tuc-hai-quan/gia-cong-sxxk'],
        ten: 'Thông tư hướng dẫn thủ tục hải quan đối với hàng gia công',
        quan_he: {
          huong_dan: [{ so_hieu: '50/2020/NĐ-CP', tu_ngay: '2024-06-01' }],
        },
      }),
      docMau({
        so_hieu: '53/2015/TT-BTC',
        slug: '53-2015-tt-btc',
        loai: 'THONG_TU',
        co_quan: 'Bộ Tài chính',
        ngay_ban_hanh: '2015-03-01',
        tinh_trang: 'HET_HIEU_LUC',
        hieu_luc_tu: '2015-04-01',
        het_hieu_luc_tu: '2020-05-15',
        nhanh: ['thu-tuc-hai-quan/gia-cong-sxxk'],
        ten: 'Thông tư cũ đã hết hiệu lực sửa đổi về hàng gia công',
        quan_he: {
          sua_doi: [{ so_hieu: '50/2020/NĐ-CP', tu_ngay: '2015-04-01' }],
        },
      }),
    ],
    wikiSources: [
      {
        so_hieu: '50/2020/NĐ-CP',
        slug: '50-2020-nd-cp',
        tieu_de: 'Miễn thuế nguyên liệu nhập khẩu hàng gia công xuất khẩu',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '50/2020/NĐ-CP', tinh_trang: 'HET_HIEU_LUC_MOT_PHAN' }],
        body: '## Miễn thuế gia công\n\nNguyên liệu nhập khẩu để gia công sản phẩm xuất khẩu được miễn thuế nhập khẩu nếu đáp ứng định mức thực tế và thông báo cơ sở sản xuất.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const res = hoiPhapLuat(store, 'miễn thuế nguyên liệu nhập khẩu hàng gia công xuất khẩu', { limit: 5 });
    const vbList = res.van_ban_lien_quan.map((v) => v.so_hieu);
    t(
      '(5a) Liên kết chuỗi bi_sua_doi_boi và duoc_huong_dan_boi còn hiệu lực vào van_ban_lien_quan mà không cướp #1 và không kéo HET_HIEU_LUC',
      vbList[0] === '50/2020/NĐ-CP'
        && vbList.includes('51/2024/NĐ-CP')
        && vbList.includes('52/2024/TT-BTC')
        && !vbList.includes('53/2015/TT-BTC'),
      JSON.stringify(vbList),
    );

    const resSuaDoi = hoiPhapLuat(store, '51/2024/NĐ-CP sửa đổi hàng gia công', { limit: 5 });
    const vbSuaDoi = resSuaDoi.van_ban_lien_quan.map((v) => v.so_hieu);
    t(
      '(5b) Truy vấn văn bản sửa đổi kéo kèm văn bản gốc còn hiệu lực một phần qua quan_he.sua_doi',
      vbSuaDoi[0] === '51/2024/NĐ-CP' && vbSuaDoi.includes('50/2020/NĐ-CP'),
      JSON.stringify(vbSuaDoi),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 6: Văn bản HET_HIEU_LUC trên wiki/sources không được vượt lên #1 ---
{
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '60/2012/NĐ-CP',
        slug: '60-2012-nd-cp',
        ngay_ban_hanh: '2012-06-01',
        tinh_trang: 'HET_HIEU_LUC',
        hieu_luc_tu: '2012-07-15',
        het_hieu_luc_tu: '2020-01-01',
        ten: 'Nghị định cũ hết hiệu lực về xác định trị giá hải quan hàng nhập khẩu',
      }),
      docMau({
        so_hieu: '61/2025/NĐ-CP',
        slug: '61-2025-nd-cp',
        ngay_ban_hanh: '2025-02-01',
        tinh_trang: 'CON_HIEU_LUC',
        hieu_luc_tu: '2025-03-15',
        ten: 'Nghị định hiện hành về xác định trị giá hải quan hàng nhập khẩu',
      }),
    ],
    wikiSources: [
      {
        so_hieu: '60/2012/NĐ-CP',
        slug: '60-2012-nd-cp',
        tieu_de: 'Xác định trị giá hải quan hàng nhập khẩu',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '60/2012/NĐ-CP', tinh_trang: 'HET_HIEU_LUC' }],
        body: '## Trị giá hải quan\n\nPhương pháp xác định trị giá hải quan đối với hàng hóa nhập khẩu theo trị giá giao dịch.',
      },
      {
        so_hieu: '61/2025/NĐ-CP',
        slug: '61-2025-nd-cp',
        tieu_de: 'Xác định trị giá hải quan hàng nhập khẩu hiện hành',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '61/2025/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Trị giá hải quan\n\nPhương pháp xác định trị giá hải quan đối với hàng hóa nhập khẩu hiện hành.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const res = hoiPhapLuat(store, 'xác định trị giá hải quan hàng nhập khẩu', { limit: 5 });
    t(
      '(6) Văn bản HET_HIEU_LUC trên wiki/sources bị gắn cảnh báo hiệu lực và không xếp #1',
      res.ket_qua[0]?.slug === '61-2025-nd-cp' && res.van_ban_lien_quan[0]?.so_hieu === '61/2025/NĐ-CP',
      JSON.stringify({ kq: res.ket_qua.map((x) => [x.slug, x.diem_phu_hop]), vb: res.van_ban_lien_quan.map((x) => [x.so_hieu, x.tinh_trang]) }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 7: Độ phủ specificTokens thắng trùng ngày + đồng nghĩa rời rạc và tránh khớp nhầm "ô tô" -> "tô chức" ---
{
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '70/2026/TT-BXD',
        slug: '70-2026-tt-bxd',
        loai: 'THONG_TU',
        co_quan: 'Bộ Xây dựng',
        ten: 'Thông tư ban hành danh mục kiểm tra chất lượng phương tiện giao thông',
      }),
      docMau({
        so_hieu: '71/2026/QH15',
        slug: '71-2026-qh15',
        loai: 'LUAT',
        co_quan: 'Quốc hội',
        ten: 'Luật sửa đổi thẩm quyền kiểm tra chất lượng xe cơ giới hiệu lực 01/07/2026',
      }),
      docMau({
        so_hieu: '72/2026/TT-BTC',
        slug: '72-2026-tt-btc',
        loai: 'THONG_TU',
        co_quan: 'Bộ Tài chính',
        ten: 'Thông tư về danh mục chất lượng khoáng sản tổ chức thực hiện',
        xac_minh: {
          muc: 'NGUON_A',
          ngay_xac_minh: '2026-06-01',
          dieu_khoan: [
            {
              dieu: 6,
              ten: 'Tô chức kiểm tra chất lượng danh mục khoáng sản',
              toan_van: 'Các tô chức thực hiện kiểm tra chất lượng theo danh mục khoáng sản xuất khẩu.',
              nghia_vu_xnk: ['Tô chức thực hiện kiểm tra danh mục khoáng sản'],
            },
          ],
        },
      }),
    ],
    wikiConcepts: [
      {
        slug: 'kiem-tra-o-to-nhap-khau',
        tieu_de: 'Phương tiện giao thông vận tải',
        tags: ['xe-co-gioi', 'oto'],
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '70/2026/TT-BXD', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Playbook kiểm tra\n\nÔ tô nhập khẩu phải kiểm tra chất lượng theo danh mục quy định từ ngày 01/7/2026 theo 70/2026/TT-BXD.',
      },
    ],
    wikiSources: [
      {
        so_hieu: '71/2026/QH15',
        slug: '71-2026-qh15',
        tieu_de: 'Luật 71/2026/QH15 sửa đổi kiểm tra chất lượng xe cơ giới (hiệu lực 01/07/2026)',
        tags: ['phuong-tien-giao-thong'],
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '71/2026/QH15', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Chuyển thẩm quyền kiểm tra chất lượng xe cơ giới từ 01/07/2026\n\nXe ô tô nhập khẩu chịu kiểm tra chất lượng từ ngày 01/07/2026.',
      },
      {
        so_hieu: '72/2026/TT-BTC',
        slug: '72-2026-tt-btc',
        tieu_de: 'Danh mục chất lượng khoáng sản hiệu lực 01/07/2026',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '72/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Danh mục\n\nCác tô chức kiểm tra chất lượng theo danh mục khoáng sản áp dụng từ 01/07/2026.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const res = hoiPhapLuat(store, 'Ô tô nhập khẩu phải kiểm tra chất lượng theo danh mục nào từ 01/7/2026?', { limit: 5 });
    const cConcept = res.ket_qua.find((x) => x.slug === 'kiem-tra-o-to-nhap-khau');
    const cPartial = res.ket_qua.find((x) => x.slug === '71-2026-qh15');
    const cFakeTo = res.ket_qua.find((x) => x.slug === '72-2026-tt-btc');
    t(
      '(7) Độ phủ đủ specificTokens thắng khối chỉ trùng ngày/đồng nghĩa rời rạc và không khớp nhầm "tô chức" cho "ô tô"',
      res.ket_qua[0]?.slug === 'kiem-tra-o-to-nhap-khau'
        && Boolean(cConcept && cPartial && cConcept.diem_phu_hop > cPartial.diem_phu_hop)
        && (!cFakeTo || cConcept.diem_phu_hop > cFakeTo.diem_phu_hop)
        && res.van_ban_lien_quan[0]?.so_hieu === '70/2026/TT-BXD',
      JSON.stringify({
        kq: res.ket_qua.map((x) => [x.slug, x.diem_phu_hop]),
        vb: res.van_ban_lien_quan.map((x) => x.so_hieu),
      }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 8: Top NGUYEN_VAN_NGUON_A không bị đẩy xuống bởi danh sách ref dài trong wiki chunk ---
{
  const manyRefs = Array.from({ length: 12 }, (_, idx) =>
    docMau({
      so_hieu: `${81 + idx}/2026/TT-BCT`,
      slug: `${81 + idx}-2026-tt-bct`,
      loai: 'THONG_TU',
      co_quan: 'Bộ Công Thương',
      ten: `Văn bản tham chiếu phụ số ${81 + idx}`,
    }),
  );
  const refTagsText = manyRefs.map((d) => d.so_hieu).join(', ');
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '80/2026/TT-BTC',
        slug: '80-2026-tt-btc',
        loai: 'THONG_TU',
        co_quan: 'Bộ Tài chính',
        ten: 'Thông tư quy định hoàn thuế bảo lãnh chứng từ điện tử đặc thù',
        xac_minh: {
          muc: 'NGUON_A',
          hieu_luc_da_doi_chieu: true,
          ngay_xac_minh: '2026-06-01',
          dieu_khoan: [
            {
              dieu: 15,
              ten: 'Hồ sơ hoàn thuế bảo lãnh chứng từ điện tử đặc thù',
              noi_dung: 'Điều 15. Hồ sơ hoàn thuế bảo lãnh chứng từ điện tử đặc thù gồm đơn đề nghị hoàn thuế bảo lãnh và chứng từ nộp ngân sách điện tử.',
              toan_van: 'Điều 15. Hồ sơ hoàn thuế bảo lãnh chứng từ điện tử đặc thù gồm đơn đề nghị hoàn thuế bảo lãnh và chứng từ nộp ngân sách điện tử.',
              nghia_vu_xnk: ['Nộp hồ sơ hoàn thuế bảo lãnh chứng từ điện tử đặc thù'],
            },
          ],
        },
      }),
      ...manyRefs,
    ],
    wikiConcepts: [
      {
        slug: 'tong-hop-nhieu-van-ban',
        tieu_de: 'Tổng hợp hồ sơ hoàn thuế bảo lãnh chứng từ điện tử đặc thù',
        confidence: 'high',
        van_ban_lien_quan: manyRefs.map((d) => ({ so_hieu: d.so_hieu, tinh_trang: 'CON_HIEU_LUC' })),
        body: [
          '## Bối cảnh hồ sơ hoàn thuế bảo lãnh chứng từ điện tử đặc thù',
          '',
          `Các quy định liên quan rải rác gồm ${refTagsText} áp dụng cho hồ sơ hoàn thuế bảo lãnh chứng từ điện tử đặc thù.`,
          '',
          '## Quy trình phối hợp chứng từ điện tử đặc thù',
          '',
          `Khi xử lý hoàn thuế bảo lãnh chứng từ điện tử đặc thù cần đối chiếu ${refTagsText}.`,
        ].join('\n'),
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const res = hoiPhapLuat(store, 'hồ sơ hoàn thuế bảo lãnh chứng từ điện tử đặc thù gồm những gì?', { limit: 5 });
    t(
      '(8) Top NGUYEN_VAN_NGUON_A giữ vị trí #1 trong van_ban_lien_quan dù wiki chunk có 12 ref phụ',
      res.dieu_khoan_nguon_a[0]?.so_hieu === '80/2026/TT-BTC'
        && res.van_ban_lien_quan[0]?.so_hieu === '80/2026/TT-BTC',
      JSON.stringify({
        dk0: res.dieu_khoan_nguon_a[0]?.so_hieu,
        vb: res.van_ban_lien_quan.slice(0, 5).map((v) => v.so_hieu),
      }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 9: Giữ nguyên expiredTop1 = 0 và fallback OOS (KHONG_TIM_THAY + goi_y_du_phong) ---
{
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '90/2015/NĐ-CP',
        slug: '90-2015-nd-cp',
        ngay_ban_hanh: '2015-05-01',
        tinh_trang: 'HET_HIEU_LUC',
        hieu_luc_tu: '2015-07-01',
        het_hieu_luc_tu: '2026-07-01',
        ten: 'Nghị định cũ hết hiệu lực về ký quỹ bảo đảm phế liệu nhập khẩu',
        xac_minh: {
          muc: 'NGUON_A',
          hieu_luc_da_doi_chieu: true,
          ngay_xac_minh: '2026-07-05',
          dieu_khoan: [
            {
              dieu: 9,
              noi_dung: 'Điều 9. Ký quỹ bảo đảm phế liệu nhập khẩu thực hiện trước khi thông quan lô hàng phế liệu.',
            },
          ],
        },
      }),
      docMau({
        so_hieu: '91/2026/NĐ-CP',
        slug: '91-2026-nd-cp',
        ngay_ban_hanh: '2026-06-15',
        tinh_trang: 'CON_HIEU_LUC',
        hieu_luc_tu: '2026-07-01',
        ten: 'Nghị định hiện hành về ký quỹ bảo đảm phế liệu nhập khẩu',
        quan_he: {
          thay_the: [{ so_hieu: '90/2015/NĐ-CP', tu_ngay: '2026-07-01' }],
        },
      }),
    ],
    wikiSources: [
      {
        so_hieu: '90/2015/NĐ-CP',
        slug: '90-2015-nd-cp',
        tieu_de: 'Ký quỹ bảo đảm phế liệu nhập khẩu theo 90/2015/NĐ-CP',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '90/2015/NĐ-CP', tinh_trang: 'HET_HIEU_LUC' }],
        body: '## Quy định ký quỹ\n\nKý quỹ bảo đảm phế liệu nhập khẩu trước thông quan.',
      },
      {
        so_hieu: '91/2026/NĐ-CP',
        slug: '91-2026-nd-cp',
        tieu_de: 'Quy định hiện hành ký quỹ bảo đảm phế liệu nhập khẩu',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '91/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Quy định hiện hành\n\nKý quỹ bảo đảm phế liệu nhập khẩu thay thế 90/2015/NĐ-CP từ 01/07/2026.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const resActive = hoiPhapLuat(store, 'ký quỹ bảo đảm phế liệu nhập khẩu thực hiện thế nào?', { limit: 5 });
    const resOosCode = hoiPhapLuat(store, 'Thông tư 999/2099/TT-XYZ quy định về thuế vũ trụ', { limit: 5 });
    const resOosTopic = hoiPhapLuat(store, 'Thủ tục nhập khẩu đũa thần phép thuật sao Hỏa', { limit: 5 });
    t(
      '(9) Giữ expiredTop1 = 0 và bật KHONG_TIM_THAY + goi_y_du_phong cho truy vấn OOS',
      resActive.van_ban_lien_quan[0]?.tinh_trang !== 'HET_HIEU_LUC'
        && resActive.van_ban_lien_quan[0]?.so_hieu === '91/2026/NĐ-CP'
        && resOosCode.do_tin_cay_tra_loi === 'KHONG_TIM_THAY'
        && resOosCode.goi_y_du_phong?.can_tra_nguon_truc_tiep === true
        && resOosCode.goi_y_du_phong?.can_mo_the_bo_sung_so === true
        && resOosTopic.do_tin_cay_tra_loi === 'KHONG_TIM_THAY'
        && resOosTopic.goi_y_du_phong?.can_tra_nguon_truc_tiep === true,
      JSON.stringify({
        vb0: resActive.van_ban_lien_quan[0],
        oos1: resOosCode.do_tin_cay_tra_loi,
        oos2: resOosTopic.do_tin_cay_tra_loi,
      }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 10: Phá hòa điểm điều khoản ưu tiên CON_HIEU_LUC và ngày ban hành mới hơn ---
{
  const tenChung = 'Quy định hồ sơ mẫu giấy nghiệp vụ kiểm dịch thực vật';
  const noiDungChung = 'Điều 4. Quy cách mẫu giấy nghiệp vụ kiểm dịch thực vật áp dụng thống nhất.';
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '20/2021/TT-TEST',
        slug: '20-2021-tt-test',
        loai: 'THONG_TU',
        ngay_ban_hanh: '2021-12-28',
        tinh_trang: 'HET_HIEU_LUC_MOT_PHAN',
        hieu_luc_tu: '2022-02-11',
        ten: tenChung,
        xac_minh: {
          muc: 'NGUON_A',
          ngay_xac_minh: '2026-03-01',
          dieu_khoan: [{ dieu: 4, noi_dung: noiDungChung }],
        },
      }),
      docMau({
        so_hieu: '99/2026/VBHN-TEST',
        slug: '99-2026-vbhn-test',
        loai: 'VAN_BAN_HOP_NHAT',
        ngay_ban_hanh: '2026-10-20',
        tinh_trang: 'CON_HIEU_LUC',
        hieu_luc_tu: null,
        ten: tenChung,
        quan_he: {
          hop_nhat: [{ so_hieu: '20/2021/TT-TEST' }],
        },
        xac_minh: {
          muc: 'NGUON_A',
          ngay_xac_minh: '2026-10-20',
          dieu_khoan: [{ dieu: 4, noi_dung: noiDungChung }],
        },
      }),
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const res = hoiPhapLuat(store, 'quy cách mẫu giấy nghiệp vụ kiểm dịch thực vật', { limit: 5 });
    t(
      '(10) Phá hòa điểm điều khoản ưu tiên CON_HIEU_LUC và ngày ban hành mới hơn, không rò rỉ _ngay',
      res.dieu_khoan_nguon_a[0]?.so_hieu === '99/2026/VBHN-TEST'
        && res.van_ban_lien_quan[0]?.so_hieu === '99/2026/VBHN-TEST'
        && !('_ngay' in (res.dieu_khoan_nguon_a[0] || {})),
      JSON.stringify({
        dk0: res.dieu_khoan_nguon_a[0],
        vb0: res.van_ban_lien_quan[0],
      }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 11: Wave 31 traChinhSachTheoMaHs thuần dữ liệu (nut_bieu, nhom_theo_trang_thai, can_kiem_cas, dieu_khoan_lien_quan) ---
{
  const fakeStore = {
    byKhoa: new Map(),
    nguonUyTin: { A: [] },
    canhBaoMaSet: new Set(),
    hsIndexTheoMa: {
      ma: {
        '2902': [
          {
            so_hieu: '10/2025/NĐ-CP',
            slug: '10-2025-nd-cp',
            ten: 'Kiểm tra chất lượng hóa chất',
            tinh_trang: 'CON_HIEU_LUC',
            hieu_luc_tu: '2025-01-01',
            hieu_luc_da_doi_chieu: true,
            loai_tac_dong: 'KIEM_TRA_CHAT_LUONG',
            dieu_kien: 'Thực hiện theo Điều 6 và Điều 12a.',
            phu_luc: 'Phụ lục I',
            nut_bieu: 'bieu:2902',
            van: 'a'.repeat(64),
          },
          {
            so_hieu: '11/2025/NĐ-CP',
            slug: '11-2025-nd-cp',
            ten: 'Cắt giảm kiểm tra chuyên ngành',
            tinh_trang: 'HET_HIEU_LUC_MOT_PHAN',
            hieu_luc_tu: '2025-02-01',
            hieu_luc_da_doi_chieu: true,
            loai_tac_dong: 'CAT_GIAM_KIEM_TRA',
            dieu_kien: 'Miễn kiểm tra theo Điều 3.',
            phu_luc: null,
          },
          {
            so_hieu: '12/2020/NĐ-CP',
            slug: '12-2020-nd-cp',
            ten: 'Văn bản hết hiệu lực',
            tinh_trang: 'HET_HIEU_LUC',
            hieu_luc_tu: '2020-01-01',
            het_hieu_luc_tu: '2025-01-01',
            hieu_luc_da_doi_chieu: true,
            loai_tac_dong: 'GIAY_PHEP',
            dieu_kien: 'Điều 6 không còn áp dụng.',
            phu_luc: null,
          },
          {
            so_hieu: '13/2026/NĐ-CP',
            slug: '13-2026-nd-cp',
            ten: 'Văn bản sắp có hiệu lực',
            tinh_trang: 'CHUA_CO_HIEU_LUC',
            hieu_luc_tu: '2027-01-01',
            hieu_luc_da_doi_chieu: true,
            loai_tac_dong: 'CAM_NHAP_KHAU',
            dieu_kien: null,
            phu_luc: 'Theo Điều 2 Phụ lục II',
          },
        ],
        '8517': [
          {
            so_hieu: '99/2025/TT-BTTTT',
            slug: '99-2025-tt-btttt',
            ten: 'Thiết bị viễn thông',
            tinh_trang: 'CON_HIEU_LUC',
            hieu_luc_tu: '2025-03-01',
            hieu_luc_da_doi_chieu: true,
            loai_tac_dong: 'CONG_BO_HOP_QUY',
            dieu_kien: 'Không nhắc điều luật.',
            phu_luc: null,
          },
        ],
        '7001': [
          {
            so_hieu: '24/2026/NĐ-CP',
            slug: '24-2026-nd-cp',
            ten: 'Danh mục có gắn văn bản CAS',
            tinh_trang: 'CON_HIEU_LUC',
            hieu_luc_tu: '2026-01-17',
            hieu_luc_da_doi_chieu: true,
            loai_tac_dong: 'GIAY_PHEP',
            dieu_kien: null,
            phu_luc: null,
          },
        ],
      },
    },
    dieuKhoan: {
      nguyen_van_nguon_a: [
        {
          so_hieu: '10/2025/NĐ-CP',
          slug: '10-2025-nd-cp',
          dieu_khoan: [
            { id: 'vb:10-2025-nd-cp:d:6', dieu: 6, trang_thai_dieu: 'NGUYEN_BAN', van: 'b'.repeat(64) },
            { dieu: '12a', trang_thai_dieu: 'DA_SUA_DOI', van: 'c'.repeat(64) },
          ],
        },
        {
          so_hieu: '13/2026/NĐ-CP',
          slug: '13-2026-nd-cp',
          dieu_khoan: [
            { id: 'vb:13-2026-nd-cp:d:2', dieu: 2, van: 'd'.repeat(64) },
          ],
        },
      ],
    },
    casIndex: {
      theo_cas: {
        '106-99-0': [{ id: 'cas:106-99-0:24-2026-nd-cp:0', cas: '106-99-0', so_hieu: '24/2026/NĐ-CP', slug: '24-2026-nd-cp' }],
      },
      khong_co_cas: [],
    },
  };

  const rChem = traChinhSachTheoMaHs(fakeStore, '29022000', { limit: 10 });
  const nhomChem = rChem.nhom_theo_trang_thai;
  const tongNhomChem = nhomChem.dang_ap_dung.length + nhomChem.cat_giam.length + nhomChem.het_hieu_luc_hoac_sap_co_hieu_luc.length;
  t(
    '(11a) traChinhSachTheoMaHs: nut_bieu, phân hoạch nhom_theo_trang_thai khớp 100% ket_qua & bảo toàn trường gốc',
    rChem.nut_bieu === 'bieu:29022000'
      && rChem.ket_qua.length === 4
      && tongNhomChem === rChem.ket_qua.length
      && nhomChem.dang_ap_dung.length === 1 && nhomChem.dang_ap_dung[0].so_hieu === '10/2025/NĐ-CP'
      && nhomChem.cat_giam.length === 1 && nhomChem.cat_giam[0].so_hieu === '11/2025/NĐ-CP'
      && nhomChem.het_hieu_luc_hoac_sap_co_hieu_luc.length === 2
      && rChem.ket_qua[0].nut_bieu === 'bieu:2902'
      && rChem.ket_qua[0].van === 'a'.repeat(64)
      && rChem.ket_qua[1].nut_bieu === 'bieu:2902'
      && rChem.ket_qua[1].van === null
      && rChem.ket_qua[0].dieu_kien === 'Thực hiện theo Điều 6 và Điều 12a.',
    JSON.stringify({ nut_bieu: rChem.nut_bieu, nhom: [nhomChem.dang_ap_dung.length, nhomChem.cat_giam.length, nhomChem.het_hieu_luc_hoac_sap_co_hieu_luc.length] }),
  );

  t(
    '(11b) traChinhSachTheoMaHs: liên kết tất định dieu_khoan_lien_quan[] & item.dieu_khoan_ids từ NGUYEN_VAN_NGUON_A',
    rChem.dieu_khoan_lien_quan.length === 3
      && rChem.ket_qua[0].dieu_khoan_ids.join(',') === 'vb:10-2025-nd-cp:d:6,vb:10-2025-nd-cp:d:12a'
      && rChem.ket_qua[2].dieu_khoan_ids.length === 0
      && rChem.ket_qua[3].dieu_khoan_ids.join(',') === 'vb:13-2026-nd-cp:d:2'
      && rChem.dieu_khoan_lien_quan.find((d) => d.id === 'vb:13-2026-nd-cp:d:2')?.trang_thai_dieu === 'HIEU_LUC',
    JSON.stringify({ ids0: rChem.ket_qua[0].dieu_khoan_ids, dk: rChem.dieu_khoan_lien_quan }),
  );

  const rNonChem = traChinhSachTheoMaHs(fakeStore, '8517', { limit: 10 });
  const rCasSlug = traChinhSachTheoMaHs(fakeStore, '7001', { limit: 10 });
  t(
    '(11c) traChinhSachTheoMaHs: can_kiem_cas đúng cho chương 29, slug casIndex (24-2026-nd-cp), và false cho 8517',
    rChem.can_kiem_cas === true && Boolean(rChem.ly_do_kiem_cas)
      && rCasSlug.can_kiem_cas === true && String(rCasSlug.ly_do_kiem_cas || '').includes('24/2026/NĐ-CP')
      && rNonChem.can_kiem_cas === false && rNonChem.ly_do_kiem_cas === null,
    JSON.stringify({ chem: rChem.can_kiem_cas, casSlug: rCasSlug.can_kiem_cas, nonChem: rNonChem.can_kiem_cas }),
  );

  const liveStore = await layLiveStore();
  const live2504 = traChinhSachTheoMaHs(liveStore, '2504', { limit: 10 });
  const live2804 = traChinhSachTheoMaHs(liveStore, '28041000', { limit: 10 });
  const live8517 = traChinhSachTheoMaHs(liveStore, '8517', { limit: 10 });
  t(
    '(11d) traChinhSachTheoMaHs trên kho thật: 2504 khớp Điều 5 NGUYEN_VAN_NGUON_A, 28041000 bật can_kiem_cas, 8517 đủ phân hoạch',
    live2504.nut_bieu === 'bieu:2504'
      && live2504.dieu_khoan_lien_quan.some((d) => d.id === 'vb:41-2019-tt-bct:d:5')
      && live2504.ket_qua.some((x) => Array.isArray(x.dieu_khoan_ids) && x.dieu_khoan_ids.includes('vb:41-2019-tt-bct:d:5'))
      && live2804.can_kiem_cas === true && live2804.nut_bieu === 'bieu:28041000'
      && live8517.can_kiem_cas === false
      && (live8517.nhom_theo_trang_thai.dang_ap_dung.length
        + live8517.nhom_theo_trang_thai.cat_giam.length
        + live8517.nhom_theo_trang_thai.het_hieu_luc_hoac_sap_co_hieu_luc.length) === live8517.ket_qua.length,
    JSON.stringify({ dk2504: live2504.dieu_khoan_lien_quan, cas2804: live2804.can_kiem_cas, cas8517: live8517.can_kiem_cas }),
  );

  // 11e. anh_xa_ahtn_cu (BO_TRO) hai chiều cho 03034900 -> 030349 (03034910 / 03034990) không trộn vào LUAT
  const live03034900 = traChinhSachTheoMaHs(liveStore, '03034900', { limit: 10 });
  const live03034910 = traChinhSachTheoMaHs(liveStore, '03034910', { limit: 10 });
  const live03034990 = traChinhSachTheoMaHs(liveStore, '03034990', { limit: 10 });
  t(
    '(11e) traChinhSachTheoMaHs: anh_xa_ahtn_cu (BO_TRO) nối 03034900 -> 030349 trên cả 03034900 (chiều đi) và 03034910/03034990 (chiều ngược) tách bạch khỏi LUAT',
    live03034900.canh_bao_ma.includes('03034900')
      && live03034900.anh_xa_ahtn_cu?.lop_du_lieu === 'BO_TRO'
      && live03034900.anh_xa_ahtn_cu?.chieu_di?.some((x) => x.ma_cu === '03034900' && x.hs_moi === '030349' && x.loai === 'tach_en2022_6s')
      && [live03034910, live03034990].every((r) =>
        r.ket_qua.length === 0
        && r.anh_xa_ahtn_cu?.lop_du_lieu === 'BO_TRO'
        && r.anh_xa_ahtn_cu?.chieu_nguoc?.some((x) =>
          x.ma_cu === '03034900'
          && x.hs_moi === '030349'
          && x.pham_vi_khop === 'TIEN_TO_CHA'
          && x.van_ban.some((v) => v.so_hieu === '01/2024/TT-BNNPTNT' && v.phien_ban_ahtn === 'AHTN_2022' && v.loai_tac_dong === 'KIEM_DICH_DONG_VAT'),
        )
        && r.nhom_theo_trang_thai.dang_ap_dung.length === 0
        && r.canh_bao.some((cb) => cb.includes('03034900') && cb.includes('01/2024/TT-BNNPTNT') && cb.includes('BO_TRO')),
      ),
    JSON.stringify({
      fw: live03034900.anh_xa_ahtn_cu,
      r10: live03034910.anh_xa_ahtn_cu,
      r90: live03034990.anh_xa_ahtn_cu,
    }),
  );

  // --- Test 12: Wave 36A OOS biên lao động nội địa ("trợ cấp thôi việc" != "chống trợ cấp") & suy thay thế từ ghi_chu khi thiếu quan_he_nguoc ---
  const oosLabor = hoiPhapLuat(
    liveStore,
    'Quy định chấm dứt hợp đồng lao động và tính trợ cấp thất nghiệp theo Bộ luật Lao động?',
    { limit: 5 },
  );
  const inScopeCvd = hoiPhapLuat(
    liveStore,
    'Điều kiện áp dụng biện pháp chống trợ cấp đối với hàng hóa nhập khẩu vào Việt Nam?',
    { limit: 5 },
  );
  t(
    '(12a) OOS: tranh chấp/trợ cấp lao động nội địa không khớp nhầm neo "chống trợ cấp", nhưng câu hỏi chống trợ cấp XNK vẫn trong phạm vi',
    oosLabor.ngoai_pham_vi === true
      && oosLabor.do_tin_cay_tra_loi === 'KHONG_TIM_THAY'
      && inScopeCvd.ngoai_pham_vi === false
      && inScopeCvd.do_tin_cay_tra_loi !== 'KHONG_TIM_THAY',
    JSON.stringify({ oosLabor: oosLabor.do_tin_cay_tra_loi, inScopeCvd: inScopeCvd.do_tin_cay_tra_loi }),
  );

  const rep29 = hoiPhapLuat(
    liveStore,
    'Thông tư 29/2014/TT-BTC về xác định trị giá hải quan còn áp dụng không hay đã chuyển sang văn bản nào?',
    { limit: 5 },
  );
  t(
    '(12b) Bẫy văn bản cũ: VB HET_HIEU_LUC ghi thay thế trong ghi_chu (29/2014/TT-BTC -> 39/2015/TT-BTC) tự động đẩy VB mới lên #1 & tắt báo thiếu sổ giả',
    rep29.van_ban_lien_quan[0]?.so_hieu === '39/2015/TT-BTC'
      && rep29.van_ban_lien_quan[0]?.tinh_trang === 'CON_HIEU_LUC'
      && rep29.goi_y_du_phong?.can_mo_the_bo_sung_so !== true,
    JSON.stringify({ top2: rep29.van_ban_lien_quan.slice(0, 2).map((v) => [v.so_hieu, v.tinh_trang]), goiY: rep29.goi_y_du_phong }),
  );
}

// --- Test 13: Cơ chế tổng quát rerank đa khía cạnh (tách họ omnibus, lọc bo-may/CONG_VAN, gom điều khoản phân tách, FTA/BTC, cặp sửa đổi thuế) ---
{
  const taoFiller = (count, prefix) => {
    const vanBan = [];
    const wikiSources = [];
    for (let i = 1; i <= count; i += 1) {
      const sh = `${800 + i}/2025/QĐ-CHQ`;
      const slug = `${prefix}-filler-${i}`;
      vanBan.push(docMau({
        so_hieu: sh,
        slug,
        loai: 'QUYET_DINH',
        co_quan: 'CHQ',
        nhanh: ['hai-quan/phan-loai-hs'],
        ten: `Quyết định hướng dẫn nghiệp vụ phân loại phụ lục số ${i}`,
      }));
      wikiSources.push({
        so_hieu: sh,
        slug,
        tieu_de: `${sh} nghiệp vụ phụ lục ${i}`,
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: sh, tinh_trang: 'CON_HIEU_LUC' }],
        body: `## Quy định phụ lục ${i}\n\nNội dung quản trị kho lưu trữ biểu mẫu nội bộ hải quan mã hiệu phụ trợ ${i}.`,
      });
    }
    return { vanBan, wikiSources };
  };

  // (13a) Omnibus sua_doi không ghép nhầm 2 văn bản gốc khác mảng thành cùng họ -> giữ đủ cặp gốc + sửa đổi
  {
    const fillers = taoFiller(28, 'omni');
    const root = soGia({
      vanBan: [
        ...fillers.vanBan,
        docMau({
          so_hieu: '901/2026/TT-BNNMT',
          slug: '901-2026-tt-bnnmt',
          loai: 'THONG_TU',
          co_quan: 'BNNMT',
          nhanh: ['kiem-tra-chuyen-nganh/kiem-dich'],
          ten: 'Thông tư sửa đổi nhiều thông tư kiểm dịch động vật và kiểm dịch thực vật nhập khẩu',
          quan_he: {
            sua_doi: [
              { so_hieu: '902/2026/TT-BNNMT', muc_do: 'SUA_DOI' },
              { so_hieu: '903/2026/TT-BNNMT', muc_do: 'SUA_DOI' },
            ],
          },
        }),
        docMau({
          so_hieu: '902/2026/TT-BNNMT',
          slug: '902-2026-tt-bnnmt',
          loai: 'THONG_TU',
          co_quan: 'BNNPTNT',
          nhanh: ['kiem-tra-chuyen-nganh/kiem-dich'],
          ten: 'Thông tư quy định kiểm dịch động vật sản phẩm động vật trên cạn nhập khẩu',
        }),
        docMau({
          so_hieu: '903/2026/TT-BNNMT',
          slug: '903-2026-tt-bnnmt',
          loai: 'THONG_TU',
          co_quan: 'BNNPTNT',
          nhanh: ['kiem-tra-chuyen-nganh/kiem-dich'],
          ten: 'Thông tư quy định thủ tục kiểm dịch thực vật giấy chứng nhận kiểm dịch thực vật nhập khẩu',
        }),
        docMau({
          so_hieu: '904/2026/TT-BNNMT',
          slug: '904-2026-tt-bnnmt',
          loai: 'THONG_TU',
          co_quan: 'BNNPTNT',
          nhanh: ['kiem-tra-chuyen-nganh/kiem-dich'],
          ten: 'Thông tư sửa đổi quy định hồ sơ miễn giấy chứng nhận kiểm dịch thực vật',
          quan_he: {
            sua_doi: [{ so_hieu: '903/2026/TT-BNNMT', muc_do: 'SUA_DOI' }],
          },
        }),
      ],
      wikiSources: [
        ...fillers.wikiSources,
        {
          so_hieu: '901/2026/TT-BNNMT',
          slug: '901-2026-tt-bnnmt',
          tieu_de: '901/2026/TT-BNNMT sửa đổi quy định kiểm dịch động thực vật',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '901/2026/TT-BNNMT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Quy định chung kiểm dịch thực vật động vật\n\nThủ tục đăng ký giấy chứng nhận kiểm dịch thực vật và kiểm dịch động vật đối với lô hàng nhập khẩu.',
        },
        {
          so_hieu: '902/2026/TT-BNNMT',
          slug: '902-2026-tt-bnnmt',
          tieu_de: '902/2026/TT-BNNMT kiểm dịch động vật',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '902/2026/TT-BNNMT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Kiểm dịch động vật nhập khẩu\n\nHồ sơ đăng ký kiểm dịch động vật và giấy chứng nhận kiểm dịch tại cửa khẩu nhập.',
        },
        {
          so_hieu: '903/2026/TT-BNNMT',
          slug: '903-2026-tt-bnnmt',
          tieu_de: '903/2026/TT-BNNMT kiểm dịch thực vật nhập khẩu',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '903/2026/TT-BNNMT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Giấy chứng nhận kiểm dịch thực vật\n\nLô hàng thực vật nhập khẩu phải có giấy chứng nhận kiểm dịch thực vật và thực hiện thủ tục kiểm dịch thực vật trước thông quan.',
        },
        {
          so_hieu: '904/2026/TT-BNNMT',
          slug: '904-2026-tt-bnnmt',
          tieu_de: '904/2026/TT-BNNMT sửa đổi kiểm dịch thực vật',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '904/2026/TT-BNNMT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Sửa đổi hồ sơ kiểm dịch thực vật\n\nSửa đổi quy định nộp bản sao giấy chứng nhận kiểm dịch thực vật trong thủ tục kiểm dịch thực vật nhập khẩu.',
        },
      ],
    });
    try {
      const st = await taoKhoTraCuu({ root });
      const res = hoiPhapLuat(st, 'Thủ tục kiểm dịch thực vật và giấy chứng nhận kiểm dịch thực vật nhập khẩu?', { limit: 5 });
      const top5 = res.van_ban_lien_quan.slice(0, 5).map((x) => x.so_hieu);
      t(
        '(13a) Omnibus sua_doi không ghép nhầm 2 văn bản khác nhánh thành cùng họ: cả gốc 903 và sửa đổi 904 giữ Top 5',
        top5.includes('903/2026/TT-BNNMT') && top5.includes('904/2026/TT-BNNMT'),
        JSON.stringify(top5),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  // (13b) Loại bỏ nhiễu bo-may thuần & CONG_VAN khi câu hỏi không hỏi cơ cấu tổ chức / công văn
  {
    const fillers = taoFiller(28, 'bomay');
    const root = soGia({
      vanBan: [
        ...fillers.vanBan,
        docMau({
          so_hieu: '941/2026/NĐ-CP',
          slug: '941-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['thue/mien-giam-hoan'],
          ten: 'Nghị định quy định miễn thuế nhập khẩu nguyên liệu sản xuất xuất khẩu hàng mẫu',
        }),
        docMau({
          so_hieu: '942/2026/NĐ-CP',
          slug: '942-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['hai-quan/to-khai', 'thue/mien-giam-hoan'],
          ten: 'Nghị định hướng dẫn thủ tục hải quan đối với hàng mẫu miễn thuế nhập khẩu',
          quan_he: { sua_doi: [{ so_hieu: '941/2026/NĐ-CP', muc_do: 'SUA_DOI' }] },
        }),
        docMau({
          so_hieu: '943/2026/NĐ-CP',
          slug: '943-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['bo-may'],
          ten: 'Nghị định quy định chức năng nhiệm vụ quyền hạn cơ quan thuế',
        }),
        docMau({
          so_hieu: '944/2026/CHQ-GSQL',
          slug: '944-2026-chq-gsql',
          loai: 'CONG_VAN',
          co_quan: 'CHQ',
          nhanh: ['hai-quan/to-khai'],
          ten: 'Công văn trả lời vướng mắc hàng mẫu miễn thuế nhập khẩu nguyên liệu sản xuất',
        }),
      ],
      wikiSources: [
        ...fillers.wikiSources,
        {
          so_hieu: '941/2026/NĐ-CP',
          slug: '941-2026-nd-cp',
          tieu_de: '941/2026/NĐ-CP miễn thuế nhập khẩu',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '941/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Miễn thuế nguyên liệu sản xuất xuất khẩu hàng mẫu\n\nNguyên liệu vật tư nhập khẩu để sản xuất hàng hóa xuất khẩu và hàng mẫu không trị giá thương mại được miễn thuế nhập khẩu.',
        },
        {
          so_hieu: '942/2026/NĐ-CP',
          slug: '942-2026-nd-cp',
          tieu_de: '942/2026/NĐ-CP thủ tục miễn thuế hàng mẫu',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '942/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Hồ sơ miễn thuế nhập khẩu\n\nHồ sơ thanh khoản miễn thuế nhập khẩu nguyên liệu sản xuất xuất khẩu và thủ tục khai hàng mẫu.',
        },
        {
          so_hieu: '943/2026/NĐ-CP',
          slug: '943-2026-nd-cp',
          tieu_de: '943/2026/NĐ-CP bộ máy tổ chức',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '943/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Nhiệm vụ thẩm tra miễn thuế nhập khẩu\n\nĐơn vị trực thuộc tiếp nhận hồ sơ miễn thuế nhập khẩu nguyên liệu sản xuất xuất khẩu hàng mẫu theo phân cấp bộ máy.',
        },
        {
          so_hieu: '944/2026/CHQ-GSQL',
          slug: '944-2026-chq-gsql',
          tieu_de: '944/2026/CHQ-GSQL công văn vướng mắc miễn thuế',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '944/2026/CHQ-GSQL', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Giải đáp vướng mắc\n\nHướng dẫn xử lý hàng mẫu miễn thuế nhập khẩu nguyên liệu sản xuất xuất khẩu tại chi cục hải quan.',
        },
      ],
    });
    try {
      const st = await taoKhoTraCuu({ root });
      const res = hoiPhapLuat(st, 'Điều kiện miễn thuế nhập khẩu nguyên liệu sản xuất xuất khẩu và hàng mẫu?', { limit: 5 });
      const top5 = res.van_ban_lien_quan.slice(0, 5).map((x) => x.so_hieu);
      const i941 = top5.indexOf('941/2026/NĐ-CP');
      const i942 = top5.indexOf('942/2026/NĐ-CP');
      const i943 = top5.indexOf('943/2026/NĐ-CP');
      t(
        '(13b) Loại bo-may thuần khỏi diversity bonus & hãm CONG_VAN: Nghị định nghiệp vụ xếp trên VB bo-may',
        i941 !== -1 && i942 !== -1 && (i943 === -1 || (i941 < i943 && i942 < i943)),
        JSON.stringify(top5),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  // (13c) Gom BM25 nhiều điều/mục tách rời (docClauseAgg) & nhận diện Nghị định có từ xen trước "nào"
  {
    const fillers = taoFiller(28, 'agg');
    const root = soGia({
      vanBan: [
        ...fillers.vanBan,
        docMau({
          so_hieu: '951/2026/NĐ-CP',
          slug: '951-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['kiem-tra-chuyen-nganh/khung-chat-luong'],
          ten: 'Nghị định quy định ghi nhãn hàng hóa lưu thông và nhập khẩu',
        }),
        docMau({
          so_hieu: '952/2026/TT-BYT',
          slug: '952-2026-tt-byt',
          loai: 'THONG_TU',
          co_quan: 'BYT',
          nhanh: ['kiem-tra-chuyen-nganh/an-toan-thuc-pham'],
          ten: 'Thông tư ATTP hướng dẫn kiểm tra thiết bị thực phẩm nhập khẩu và ghi nhãn tiếng Việt',
        }),
        docMau({
          so_hieu: '953/2026/CHQ-GSQL',
          slug: '953-2026-chq-gsql',
          loai: 'CONG_VAN',
          co_quan: 'CHQ',
          nhanh: ['kiem-tra-chuyen-nganh/an-toan-thuc-pham'],
          ten: 'Công văn giải đáp nhãn phụ tiếng Việt đối với thiết bị thực phẩm',
        }),
        docMau({
          so_hieu: '954/2026/TT-BYT',
          slug: '954-2026-tt-byt',
          loai: 'THONG_TU',
          co_quan: 'BYT',
          nhanh: ['kiem-tra-chuyen-nganh/an-toan-thuc-pham'],
          ten: 'Thông tư hướng dẫn danh mục thiết bị thực phẩm phải kiểm tra an toàn thực phẩm',
        }),
      ],
      wikiSources: [
        ...fillers.wikiSources,
        {
          so_hieu: '951/2026/NĐ-CP',
          slug: '951-2026-nd-cp',
          tieu_de: '951/2026/NĐ-CP ghi nhãn hàng hóa',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '951/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Điều 1 Ngôn ngữ thể hiện nhãn\n\nHàng hóa nhập khẩu lưu thông tại Việt Nam phải thể hiện nội dung bắt buộc trên nhãn bằng tiếng Việt đối với thiết bị thực phẩm.\n\n## Điều 2 Nhãn phụ hàng hóa\n\nTrường hợp nhãn gốc chưa đủ nội dung thì tổ chức nhập khẩu phải gắn nhãn phụ trước khi đưa hàng hóa ra lưu thông trên thị trường.',
        },
        {
          so_hieu: '952/2026/TT-BYT',
          slug: '952-2026-tt-byt',
          tieu_de: '952/2026/TT-BYT ATTP thiết bị thực phẩm nhập khẩu ghi nhãn tiếng Việt',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '952/2026/TT-BYT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Quy định ATTP thiết bị thực phẩm nhập khẩu\n\nTổ chức nhập khẩu thiết bị thực phẩm thực hiện hồ sơ ATTP, ghi nhãn phụ bằng tiếng Việt theo quy định an toàn thực phẩm tại cửa khẩu.',
        },
        {
          so_hieu: '953/2026/CHQ-GSQL',
          slug: '953-2026-chq-gsql',
          tieu_de: '953/2026/CHQ-GSQL công văn nhãn phụ thiết bị thực phẩm',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '953/2026/CHQ-GSQL', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Vướng mắc kiểm tra nhãn\n\nKhi làm thủ tục nhập khẩu thiết bị thực phẩm có bắt buộc dán nhãn phụ bằng tiếng Việt trước khi thông quan.',
        },
        {
          so_hieu: '954/2026/TT-BYT',
          slug: '954-2026-tt-byt',
          tieu_de: '954/2026/TT-BYT danh mục thiết bị thực phẩm',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '954/2026/TT-BYT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Danh mục hàng hóa ATTP\n\nChi tiết nhóm thiết bị thực phẩm nhập khẩu thuộc diện kiểm tra chuyên ngành an toàn thực phẩm.',
        },
      ],
    });
    try {
      const st = await taoKhoTraCuu({ root });
      const res = hoiPhapLuat(st, 'Nghị định ATTP nào quy định việc ghi nhãn phụ bằng tiếng Việt đối với thiết bị thực phẩm nhập khẩu?', { limit: 5 });
      const top5 = res.van_ban_lien_quan.slice(0, 5).map((x) => x.so_hieu);
      t(
        '(13c) Gom clause tách nhiều điều (docClauseAgg) & nhận diện Nghị định <từ đệm> nào: kéo Nghị định 951 vào Top 5 trên CONG_VAN',
        top5.includes('951/2026/NĐ-CP')
          && (top5.indexOf('953/2026/CHQ-GSQL') === -1 || top5.indexOf('951/2026/NĐ-CP') < top5.indexOf('953/2026/CHQ-GSQL')),
        JSON.stringify(top5),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  // (13d) Nhận diện RCEP qua "toan dien khu vuc", chặn thông tư lệch FTA (isOffFta), kéo thông tư kiểm tra C/O của BTC
  {
    const fillers = taoFiller(28, 'fta');
    const root = soGia({
      vanBan: [
        ...fillers.vanBan,
        docMau({
          so_hieu: '961/2026/TT-BCT',
          slug: '961-2026-tt-bct',
          loai: 'THONG_TU',
          co_quan: 'BCT',
          nhanh: ['xuat-xu-fta/quy-tac-co'],
          ten: 'Thông tư quy định Quy tắc xuất xứ hàng hóa trong Hiệp định Đối tác Kinh tế Toàn diện Khu vực',
        }),
        docMau({
          so_hieu: '962/2026/TT-BCT',
          slug: '962-2026-tt-bct',
          loai: 'THONG_TU',
          co_quan: 'BCT',
          nhanh: ['xuat-xu-fta/quy-tac-co'],
          ten: 'Thông tư quy định Quy tắc xuất xứ hàng hóa trong Hiệp định Thương mại tự do giữa Việt Nam và Liên minh châu Âu (EVFTA)',
        }),
        docMau({
          so_hieu: '963/2026/TT-BTC',
          slug: '963-2026-tt-btc',
          loai: 'THONG_TU',
          co_quan: 'BTC',
          nhanh: ['xuat-xu-fta/xac-nhan-xuat-xu'],
          ten: 'Thông tư của Bộ Tài chính quy định về xác định xuất xứ hàng hóa xuất khẩu nhập khẩu khi kiểm tra C/O',
        }),
        docMau({
          so_hieu: '964/2026/TT-BCT',
          slug: '964-2026-tt-bct',
          loai: 'THONG_TU',
          co_quan: 'BCT',
          nhanh: ['xuat-xu-fta/xac-nhan-xuat-xu'],
          ten: 'Thông tư hướng dẫn cấp chứng nhận xuất xứ theo Hiệp định Toàn diện Khu vực',
        }),
      ],
      wikiSources: [
        ...fillers.wikiSources,
        {
          so_hieu: '961/2026/TT-BCT',
          slug: '961-2026-tt-bct',
          tieu_de: '961/2026/TT-BCT xuất xứ Hiệp định Toàn diện Khu vực',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '961/2026/TT-BCT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Quy tắc xuất xứ RCEP\n\nHàng hóa áp dụng chứng từ chứng nhận xuất xứ C/O hưởng thuế nhập khẩu ưu đãi đặc biệt trong Hiệp định Đối tác Kinh tế Toàn diện Khu vực.',
        },
        {
          so_hieu: '962/2026/TT-BCT',
          slug: '962-2026-tt-bct',
          tieu_de: '962/2026/TT-BCT xuất xứ EVFTA',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '962/2026/TT-BCT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Tự chứng nhận xuất xứ EVFTA\n\nKiểm tra chứng từ chứng nhận xuất xứ C/O để hưởng thuế nhập khẩu ưu đãi đặc biệt với liên minh châu Âu.',
        },
        {
          so_hieu: '963/2026/TT-BTC',
          slug: '963-2026-tt-btc',
          tieu_de: '963/2026/TT-BTC kiểm tra xuất xứ hải quan',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '963/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Kiểm tra C/O tại cơ quan hải quan\n\nCơ quan hải quan kiểm tra tính hợp lệ chứng từ chứng nhận xuất xứ C/O nộp khi làm thủ tục hưởng thuế ưu đãi đặc biệt.',
        },
        {
          so_hieu: '964/2026/TT-BCT',
          slug: '964-2026-tt-bct',
          tieu_de: '964/2026/TT-BCT cấp C/O',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '964/2026/TT-BCT', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Quy trình cấp chứng từ xuất xứ\n\nTổ chức cấp C/O kiểm tra hồ sơ thương nhân theo quy định Hiệp định Toàn diện Khu vực.',
        },
      ],
    });
    try {
      const st = await taoKhoTraCuu({ root });
      const res = hoiPhapLuat(st, 'Kiểm tra chứng từ chứng nhận xuất xứ C/O theo Hiệp định RCEP để hưởng thuế nhập khẩu ưu đãi đặc biệt?', { limit: 5 });
      const top5 = res.van_ban_lien_quan.slice(0, 5).map((x) => x.so_hieu);
      const iRcep = top5.indexOf('961/2026/TT-BCT');
      const iEvfta = top5.indexOf('962/2026/TT-BCT');
      t(
        '(13d) FTA RCEP khớp "toan dien khu vuc" + đa cơ quan kéo TT-BTC kiểm tra C/O và đẩy lệch FTA xuống dưới',
        iRcep !== -1 && top5.includes('963/2026/TT-BTC') && (iEvfta === -1 || iRcep < iEvfta),
        JSON.stringify(top5),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  // (13e) Miễn thuế nhập khẩu không bị Quyết định cùng phân nhánh chặn coveredTaxExemptionDecree & giữ cặp Nghị định sửa đổi thuế
  {
    const fillers = taoFiller(28, 'tax');
    const root = soGia({
      vanBan: [
        ...fillers.vanBan,
        docMau({
          so_hieu: '971/2026/TT-BTC',
          slug: '971-2026-tt-btc',
          loai: 'THONG_TU',
          co_quan: 'BTC',
          nhanh: ['hai-quan/to-khai', 'thue/khai-nop'],
          ten: 'Thông tư hướng dẫn thủ tục hải quan kiểm tra thanh khoản hợp đồng gia công xuất khẩu',
        }),
        docMau({
          so_hieu: '972/2026/TT-BTC',
          slug: '972-2026-tt-btc',
          loai: 'THONG_TU',
          co_quan: 'BTC',
          nhanh: ['hai-quan/to-khai', 'thue/khai-nop'],
          ten: 'Thông tư sửa đổi quy định báo cáo quyết toán gia công xuất khẩu',
          quan_he: { sua_doi: [{ so_hieu: '971/2026/TT-BTC', muc_do: 'SUA_DOI' }] },
        }),
        docMau({
          so_hieu: '973/2026/QĐ-TTg',
          slug: '973-2026-qd-ttg',
          loai: 'QUYET_DINH',
          co_quan: 'TTg',
          nhanh: ['thue/mien-giam-hoan'],
          ten: 'Quyết định chấm dứt miễn thuế định mức trị giá thấp hàng gửi chuyển phát nhanh',
        }),
        docMau({
          so_hieu: '974/2026/NĐ-CP',
          slug: '974-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['thue/mien-giam-hoan'],
          ten: 'Nghị định quy định miễn thuế nhập khẩu hàng hóa gia công xuất khẩu',
        }),
        docMau({
          so_hieu: '975/2026/NĐ-CP',
          slug: '975-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['thue/mien-giam-hoan'],
          ten: 'Nghị định sửa đổi bổ sung điều kiện miễn thuế nhập khẩu hàng gia công giao một phần cho bên nhận gia công lại',
          quan_he: { sua_doi: [{ so_hieu: '974/2026/NĐ-CP', muc_do: 'SUA_DOI' }] },
        }),
        docMau({
          so_hieu: '976/2026/CHQ-GSQL',
          slug: '976-2026-chq-gsql',
          loai: 'CONG_VAN',
          co_quan: 'CHQ',
          nhanh: ['thue/mien-giam-hoan'],
          ten: 'Công văn giải đáp miễn thuế nhập khẩu gia công xuất khẩu',
        }),
      ],
      wikiSources: [
        ...fillers.wikiSources,
        {
          so_hieu: '971/2026/TT-BTC',
          slug: '971-2026-tt-btc',
          tieu_de: '971/2026/TT-BTC thủ tục gia công xuất khẩu',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '971/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Thanh khoản hợp đồng gia công\n\nThủ tục khai hải quan và thanh khoản hợp đồng gia công xuất khẩu đối với hàng hóa gia công nhập khẩu miễn thuế.',
        },
        {
          so_hieu: '972/2026/TT-BTC',
          slug: '972-2026-tt-btc',
          tieu_de: '972/2026/TT-BTC báo cáo quyết toán gia công',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '972/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Sửa đổi báo cáo quyết toán gia công\n\nCập nhật mẫu biểu thanh khoản hợp đồng gia công xuất khẩu miễn thuế nhập khẩu.',
        },
        {
          so_hieu: '973/2026/QĐ-TTg',
          slug: '973-2026-qd-ttg',
          tieu_de: '973/2026/QĐ-TTg miễn thuế',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '973/2026/QĐ-TTg', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Thu hồi miễn thuế trị giá thấp\n\nÁp dụng thu thuế đối với hàng hóa gia công chuyển phát nhanh khi không đáp ứng điều kiện miễn thuế nhập khẩu.',
        },
        {
          so_hieu: '974/2026/NĐ-CP',
          slug: '974-2026-nd-cp',
          tieu_de: '974/2026/NĐ-CP miễn thuế nhập khẩu gia công',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '974/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Miễn thuế hàng hóa gia công\n\nNguyên liệu vật tư nhập khẩu để gia công sản phẩm xuất khẩu được miễn thuế nhập khẩu và miễn thuế khi giao gia công lại.',
        },
        {
          so_hieu: '975/2026/NĐ-CP',
          slug: '975-2026-nd-cp',
          tieu_de: '975/2026/NĐ-CP sửa đổi miễn thuế gia công',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '975/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Điều kiện miễn thuế giao gia công lại\n\nNgười nộp thuế có cơ sở sản xuất trên lãnh thổ Việt Nam khi thuê gia công lại vẫn được miễn thuế nhập khẩu hàng gia công xuất khẩu.',
        },
        {
          so_hieu: '976/2026/CHQ-GSQL',
          slug: '976-2026-chq-gsql',
          tieu_de: '976/2026/CHQ-GSQL công văn gia công miễn thuế',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '976/2026/CHQ-GSQL', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Xử lý vướng mắc gia công\n\nTrả lời vướng mắc về miễn thuế nhập khẩu hàng hóa gia công xuất khẩu và thanh khoản hợp đồng.',
        },
      ],
    });
    try {
      const st = await taoKhoTraCuu({ root });
      const res = hoiPhapLuat(st, 'Hàng hóa gia công xuất khẩu thuê gia công lại được miễn thuế nhập khẩu và thanh khoản hợp đồng theo quy định nào?', { limit: 5 });
      const top5 = res.van_ban_lien_quan.slice(0, 5).map((x) => x.so_hieu);
      t(
        '(13e) coveredTaxExemptionDecree không bị QĐ-TTg chặn & giữ cặp Nghị định thuế gốc-sửa đổi bất chấp bão hòa nhánh thue',
        top5.includes('974/2026/NĐ-CP') && top5.includes('975/2026/NĐ-CP'),
        JSON.stringify(top5),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
}

// --- Test 14: Harden gomNhomSuaDoiMotMot (PR #874), mixed XNK+GTGT tax exemption, & không khớp nhầm "có" thành "C/O" ---
{
  // (14a) Unit test gomNhomSuaDoiMotMot: không gộp khi !sdDoc, sua_doi=[], omnibus >=2, hoặc lệch đích
  const docs14 = [
    docMau({
      so_hieu: '981/2026/NĐ-CP',
      slug: '981-2026-nd-cp',
      quan_he_nguoc: { bi_sua_doi_boi: [{ tu: '999/2026/NĐ-CP' }, { tu: '983/2026/NĐ-CP' }, { tu: '984/2026/NĐ-CP' }, { tu: '986/2026/NĐ-CP' }] },
    }),
    docMau({
      so_hieu: '982/2026/NĐ-CP',
      slug: '982-2026-nd-cp',
      quan_he_nguoc: { bi_sua_doi_boi: [{ tu: '999/2026/NĐ-CP' }, { tu: '983/2026/NĐ-CP' }, { tu: '986/2026/NĐ-CP' }] },
    }),
    docMau({
      so_hieu: '983/2026/NĐ-CP',
      slug: '983-2026-nd-cp',
      quan_he: { sua_doi: [] },
    }),
    docMau({
      so_hieu: '984/2026/NĐ-CP',
      slug: '984-2026-nd-cp',
      quan_he: { sua_doi: [{ so_hieu: '985/2026/NĐ-CP', muc_do: 'SUA_DOI' }] },
    }),
    docMau({
      so_hieu: '985/2026/NĐ-CP',
      slug: '985-2026-nd-cp',
      quan_he_nguoc: { bi_sua_doi_boi: [{ tu: '984/2026/NĐ-CP' }] },
    }),
    docMau({
      so_hieu: '986/2026/NĐ-CP',
      slug: '986-2026-nd-cp',
      quan_he: {
        sua_doi: [
          { so_hieu: '981/2026/NĐ-CP', muc_do: 'SUA_DOI' },
          { so_hieu: '982/2026/NĐ-CP', muc_do: 'SUA_DOI' },
        ],
      },
    }),
  ];
  const byKhoa14 = new Map(docs14.map((d) => [khoa(d.so_hieu), [d]]));
  const ufParent14 = new Map();
  const ufFind14 = (k) => {
    let cur = k;
    while (ufParent14.has(cur) && ufParent14.get(cur) !== cur) cur = ufParent14.get(cur);
    return cur;
  };
  const ufUnion14 = (a, b) => {
    const ra = ufFind14(a);
    const rb = ufFind14(b);
    if (ra !== rb) ufParent14.set(rb, ra);
  };
  gomNhomSuaDoiMotMot(
    [
      { so_hieu: '981/2026/NĐ-CP' },
      { so_hieu: '982/2026/NĐ-CP' },
      { so_hieu: '985/2026/NĐ-CP' },
    ],
    { byKhoa: byKhoa14 },
    ufUnion14,
  );
  t(
    '(14a) gomNhomSuaDoiMotMot chỉ gộp đúng 1-1 đối xứng hai chiều; bỏ qua !sdDoc, sua_doi=[], omnibus và lệch đích',
    ufFind14(khoa('981/2026/NĐ-CP')) !== ufFind14(khoa('982/2026/NĐ-CP'))
      && ufFind14(khoa('981/2026/NĐ-CP')) !== ufFind14(khoa('999/2026/NĐ-CP'))
      && ufFind14(khoa('981/2026/NĐ-CP')) !== ufFind14(khoa('983/2026/NĐ-CP'))
      && ufFind14(khoa('981/2026/NĐ-CP')) !== ufFind14(khoa('984/2026/NĐ-CP'))
      && ufFind14(khoa('985/2026/NĐ-CP')) === ufFind14(khoa('984/2026/NĐ-CP')),
    JSON.stringify({
      f981: ufFind14(khoa('981/2026/NĐ-CP')),
      f982: ufFind14(khoa('982/2026/NĐ-CP')),
      f983: ufFind14(khoa('983/2026/NĐ-CP')),
      f984: ufFind14(khoa('984/2026/NĐ-CP')),
      f985: ufFind14(khoa('985/2026/NĐ-CP')),
    }),
  );

  // (14b) End-to-end: hai văn bản gốc độc lập cùng trỏ bi_sua_doi_boi tới văn bản rỗng sua_doi/mất bản ghi không bị phạt famCount >= 2
  {
    const vanBanFill = [];
    const wikiFill = [];
    for (let idx = 1; idx <= 16; idx += 1) {
      const sh = `${800 + idx}/2026/TT-BTC`;
      const sl = `${800 + idx}-2026-tt-btc`;
      vanBanFill.push(docMau({
        so_hieu: sh,
        slug: sl,
        loai: 'THONG_TU',
        co_quan: 'BTC',
        nhanh: ['hai-quan/kiem-tra-giam-sat'],
        ten: `Thông tư phụ trợ ${idx} về kiểm tra giám sát hải quan`,
      }));
      wikiFill.push({
        so_hieu: sh,
        slug: sl,
        tieu_de: `${sh} kiểm tra giám sát`,
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: sh, tinh_trang: 'CON_HIEU_LUC' }],
        body: `## Quy định chung\n\nThủ tục kiểm tra hàng hóa ký gửi kho ngoại quan đợt ${idx}.`,
      });
    }
    const root = soGia({
      vanBan: [
        ...vanBanFill,
        docMau({
          so_hieu: '983/2026/NĐ-CP',
          slug: '983-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['hai-quan/thu-tuc'],
          ten: 'Nghị định tổng hợp thủ tục hải quan điện tử',
          quan_he: { sua_doi: [] },
        }),
        docMau({
          so_hieu: '981/2026/NĐ-CP',
          slug: '981-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['hai-quan/kiem-tra-giam-sat'],
          ten: 'Nghị định quản lý giám sát hải quan kho ngoại quan và trung chuyển cảng biển',
          quan_he_nguoc: { bi_sua_doi_boi: [{ tu: '983/2026/NĐ-CP' }] },
        }),
        docMau({
          so_hieu: '988/2026/NĐ-CP',
          slug: '988-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['quan-ly-ngoai-thuong/giay-phep'],
          ten: 'Nghị định cấp phép quá cảnh và trung chuyển cảng biển qua lãnh thổ Việt Nam',
          quan_he_nguoc: { bi_sua_doi_boi: [{ tu: '983/2026/NĐ-CP' }] },
        }),
        docMau({
          so_hieu: '982/2026/NĐ-CP',
          slug: '982-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['thue/luat-thue'],
          ten: 'Nghị định miễn thuế hàng hóa trung chuyển cảng biển và gửi kho ngoại quan',
          quan_he_nguoc: { bi_sua_doi_boi: [{ tu: '983/2026/NĐ-CP' }] },
        }),
      ],
      wikiSources: [
        ...wikiFill,
        {
          so_hieu: '983/2026/NĐ-CP',
          slug: '983-2026-nd-cp',
          tieu_de: '983/2026/NĐ-CP thủ tục trung chuyển kho ngoại quan',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '983/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Trung chuyển kho ngoại quan\n\nHướng dẫn khai báo hải quan điện tử cho hàng hóa trung chuyển cảng biển gửi kho ngoại quan.',
        },
        {
          so_hieu: '981/2026/NĐ-CP',
          slug: '981-2026-nd-cp',
          tieu_de: '981/2026/NĐ-CP giám sát kho ngoại quan trung chuyển',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '981/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Giám sát kho ngoại quan\n\nHàng hóa gửi kho ngoại quan và trung chuyển cảng biển chịu sự giám sát hải quan tại khu vực cửa khẩu.',
        },
        {
          so_hieu: '988/2026/NĐ-CP',
          slug: '988-2026-nd-cp',
          tieu_de: '988/2026/NĐ-CP cấp phép trung chuyển quá cảnh',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '988/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Giấy phép trung chuyển\n\nQuy định thủ tục giấy phép trung chuyển cảng biển gửi kho ngoại quan đối với hàng hóa kinh doanh đặc thù.',
        },
        {
          so_hieu: '982/2026/NĐ-CP',
          slug: '982-2026-nd-cp',
          tieu_de: '982/2026/NĐ-CP miễn thuế trung chuyển kho ngoại quan',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '982/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Miễn thuế hàng trung chuyển\n\nHàng hóa trung chuyển cảng biển đưa vào kho ngoại quan được miễn thuế nhập khẩu và thuế xuất khẩu.',
        },
      ],
    });
    try {
      const st = await taoKhoTraCuu({ root });
      const res = hoiPhapLuat(st, 'Hàng hóa trung chuyển cảng biển đưa vào kho ngoại quan chịu giám sát, giấy phép và miễn thuế thế nào?', { limit: 5 });
      const top5 = res.van_ban_lien_quan.slice(0, 5).map((x) => x.so_hieu);
      t(
        '(14b) End-to-end bi_sua_doi_boi đối xứng: giữ đủ 981, 988, 982 ở Top 5 không bị gom nhầm qua 983 (sua_doi=[])',
        top5.includes('981/2026/NĐ-CP') && top5.includes('988/2026/NĐ-CP') && top5.includes('982/2026/NĐ-CP'),
        JSON.stringify(top5),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  // (14c) laYeuCauMienGiamHoanThueXnk: giữ ý định hỗn hợp XNK + GTGT nhưng loại trừ thuần GTGT
  t(
    '(14c) laYeuCauMienGiamHoanThueXnk nhận câu hỗn hợp XNK+GTGT và loại trừ thuần GTGT/VAT',
    laYeuCauMienGiamHoanThueXnk('hoan thue nhap khau va xu ly thue gtgt hang gia cong', false) === true
      && laYeuCauMienGiamHoanThueXnk('mien thue nhap khau, mien thue gtgt hang hoa xuat nhap khau tai cho', true) === true
      && laYeuCauMienGiamHoanThueXnk('mien thue gtgt hang hoa nhap khau chiu thue', true) === false
      && laYeuCauMienGiamHoanThueXnk('hoan thue gtgt xuat khau hang nong san', false) === false
      && laYeuCauMienGiamHoanThueXnk('dieu kien mien thue nguyen lieu gia cong', true) === true,
  );

  // (14d) "có hiện diện" (norm "co") không bị nhận nhầm là C/O để mở khóa nghị quyết phê chuẩn hiệp định FTA lạc đề
  {
    const root = soGia({
      vanBan: [
        docMau({
          so_hieu: '991/2026/QH15',
          slug: '991-2026-qh15',
          loai: 'LUAT',
          co_quan: 'Quốc hội',
          nhanh: ['xuat-xu-fta/hiep-dinh/evfta'],
          ten: 'Nghị quyết phê chuẩn Hiệp định thương mại tự do EVFTA về cam kết thương nhân không có hiện diện',
        }),
        docMau({
          so_hieu: '992/2026/NĐ-CP',
          slug: '992-2026-nd-cp',
          loai: 'NGHI_DINH',
          co_quan: 'Chính phủ',
          nhanh: ['hai-quan/thu-tuc'],
          ten: 'Nghị định quy định thủ tục hải quan đối với giao dịch xuất nhập khẩu tại chỗ không có hiện diện thương mại',
        }),
      ],
      wikiSources: [
        {
          so_hieu: '991/2026/QH15',
          slug: '991-2026-qh15',
          tieu_de: '991/2026/QH15 phê chuẩn EVFTA hiện diện thương nhân',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '991/2026/QH15', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Phê chuẩn EVFTA\n\nCam kết về thương nhân nước ngoài không có hiện diện thương mại tại Việt Nam trong khuôn khổ hiệp định EVFTA.',
        },
        {
          so_hieu: '992/2026/NĐ-CP',
          slug: '992-2026-nd-cp',
          tieu_de: '992/2026/NĐ-CP xuất nhập khẩu tại chỗ không có hiện diện',
          confidence: 'high',
          van_ban_lien_quan: [{ so_hieu: '992/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' }],
          body: '## Thủ tục xuất nhập khẩu tại chỗ\n\nHàng hóa mua bán giữa doanh nghiệp Việt Nam và thương nhân nước ngoài không có hiện diện tại Việt Nam thực hiện thủ tục hải quan xuất nhập khẩu tại chỗ.',
        },
      ],
    });
    try {
      const st = await taoKhoTraCuu({ root });
      const res = hoiPhapLuat(st, 'Giao dịch xuất nhập khẩu tại chỗ của thương nhân nước ngoài không có hiện diện tại Việt Nam làm thủ tục thế nào?', { limit: 5 });
      t(
        '(14d) Từ "có" (không có hiện diện) không khớp nhầm C/O để đẩy nghị quyết phê chuẩn hiệp định EVFTA vượt lên Nghị định thủ tục',
        res.van_ban_lien_quan[0]?.so_hieu === '992/2026/NĐ-CP',
        JSON.stringify(res.van_ban_lien_quan.map((x) => x.so_hieu)),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  // (14e) Cổng OOS siết ranh giới dân sự/BHXH/thị thực kèm ngữ cảnh XNK & lọc câu ghép từ rời rạc (bigram thấp + BM25 thấp)
  {
    const root = await layLiveStore();
    const oosRes1 = hoiPhapLuat(
      root,
      'Mức đóng bảo hiểm xã hội bắt buộc và giảm trừ gia cảnh thuế thu nhập cá nhân của nhân viên khai báo hải quan làm việc tại đại lý tính theo tỷ lệ nào?',
      { limit: 5 },
    );
    const oosRes2 = hoiPhapLuat(
      root,
      'Thủ tục xin thị thực du lịch cho người nước ngoài nhập cảnh qua cửa khẩu sân bay quốc tế Tân Sơn Nhất mất bao lâu?',
      { limit: 5 },
    );
    const oosRes3 = hoiPhapLuat(
      root,
      'Chi phí nạo vét luồng hàng hải và định mức phí thuê bến bãi container nội địa giữa công ty logistics với chủ cảng biển hạch toán kế toán ra sao?',
      { limit: 5 },
    );
    t(
      '(14e) Cổng OOS chặn BHXH/TNCN nhân viên hải quan, thị thực du lịch cửa khẩu và phí thuê bến bãi kế toán',
      oosRes1.do_tin_cay_tra_loi === 'KHONG_TIM_THAY'
        && oosRes2.do_tin_cay_tra_loi === 'KHONG_TIM_THAY'
        && oosRes3.do_tin_cay_tra_loi === 'KHONG_TIM_THAY',
      JSON.stringify([oosRes1.do_tin_cay_tra_loi, oosRes2.do_tin_cay_tra_loi, oosRes3.do_tin_cay_tra_loi]),
    );

    // (14f) Nhận diện FTA song phương mới (CEPA UAE, VIFTA Israel) không lạc sang FTA khác
    const cepaRes = hoiPhapLuat(
      root,
      'Hàng hóa xuất khẩu sang UAE theo Hiệp định Đối tác kinh tế toàn diện CEPA có được cấp C/O sau ngày xuất khẩu hoặc dùng hóa đơn bên thứ ba theo thông tư nào?',
      { limit: 5 },
    );
    const cepaTop5 = cepaRes.van_ban_lien_quan.slice(0, 5).map((x) => x.so_hieu);
    t(
      '(14f) Nhận diện CEPA (Việt Nam - UAE) đưa 24/2026/TT-BCT vào Top 5',
      cepaTop5.includes('24/2026/TT-BCT'),
      JSON.stringify(cepaTop5),
    );

    // (14g) Không chặn oan OOS do đồng âm bỏ dấu ("sơ đồ" vs "sổ đỏ", "chứng cứ" vs "chung cư", "thị thực" thuyền viên/thương nhân biên giới)
    const counterQueries = [
      ['so_do_ham_hang', 'Không cung cấp sơ đồ hầm hàng khi cơ quan hải quan khám xét phương tiện vận tải bị xử phạt hành chính thế nào?'],
      ['so_do_kho_ngoai_quan', 'Sơ đồ thiết kế khu vực kho bãi kho ngoại quan và vị trí lắp đặt camera giám sát hải quan quy định ở văn bản nào?'],
      ['chung_cu_shtt', 'Thủ tục thu thập chứng cứ, cung cấp thông tin để đề nghị tạm dừng làm thủ tục hải quan bảo vệ quyền sở hữu trí tuệ?'],
      ['chung_cu_dien_tu', 'Chứng cứ điện tử, dữ liệu điện tử trong xử phạt vi phạm hành chính lĩnh vực hải quan được sử dụng thế nào?'],
      ['chung_cu_ktstq', 'Quy định về thu thập chứng cứ, kiểm tra hồ sơ trong kiểm tra sau thông quan tại trụ sở doanh nghiệp?'],
      ['thi_thuc_thuyen_vien', 'Thủ tục cấp thị thực cho thuyền viên tàu biển nước ngoài và thương nhân biên giới nhập cảnh qua cửa khẩu cảng biển thế nào?'],
      ['unaccented_so_do', 'Thu tuc kiem tra so do ham hang va kho ngoai quan hai quan?'],
      ['unaccented_chung_cu', 'Thu thap chung cu dien tu xu phat hanh chinh hai quan?'],
    ];
    const counterRes = counterQueries.map(([id, q]) => {
      const r = hoiPhapLuat(root, q, { limit: 5 });
      return { id, trust: r.do_tin_cay_tra_loi, oos: Boolean(r.ngoai_pham_vi), n: r.van_ban_lien_quan.length };
    });
    t(
      '(14g) Hồi quy phản biện: sơ đồ hầm hàng/kho ngoại quan, chứng cứ SHTT/điện tử/KTSTQ và thị thực thuyền viên không bị OOS chặn oan (cả có dấu lẫn không dấu)',
      counterRes.every((x) => !x.oos && x.trust !== 'KHONG_TIM_THAY' && x.n > 0),
      JSON.stringify(counterRes),
    );

    // (14h) Câu dân sự thật (sổ đỏ đất ở, căn hộ chung cư, xin visa du lịch, vượt đèn đỏ không dấu) vẫn bị cổng OOS chặn
    const civilOos = [
      ['so_do_dat_o', 'Thủ tục sang tên sổ đỏ quyền sử dụng đất ở tại văn phòng đăng ký đất đai mất bao lâu?'],
      ['can_ho_chung_cu', 'Mua căn hộ chung cư thương mại nội địa ký hợp đồng đặt cọc thế nào?'],
      ['visa_du_lich', 'Thủ tục xin thị thực du lịch cho khách nước ngoài qua cửa khẩu sân bay quốc tế Tân Sơn Nhất?'],
      ['unaccented_can_ho_chung_cu', 'Mua can ho chung cu noi dia ky hop dong dat coc the nao?'],
      ['unaccented_vuot_den_do', 'Dieu khien xe o to vuot den do bi phat bao nhieu tien?'],
    ].map(([id, q]) => {
      const r = hoiPhapLuat(root, q, { limit: 5 });
      return { id, trust: r.do_tin_cay_tra_loi, oos: Boolean(r.ngoai_pham_vi) };
    });
    t(
      '(14h) Câu dân sự thật (sổ đỏ đất ở, căn hộ chung cư, visa du lịch, vượt đèn đỏ) vẫn bị chặn KHONG_TIM_THAY',
      civilOos.every((x) => x.oos && x.trust === 'KHONG_TIM_THAY'),
      JSON.stringify(civilOos),
    );

    // (14i) Vòng 2 phản biện: làm/cấp sơ đồ không dấu, dự án chung cư nhập khẩu có dấu, 10 ca OOS thật & chống ReDoS O(N^2)
    const rLamSoDoKho = hoiPhapLuat(root, 'huong dan lam so do kho ngoai quan hai quan', { limit: 8 });
    const lamSoDoKhoDocs = rLamSoDoKho.van_ban_lien_quan.map((v) => v.so_hieu);
    const xnkRound2 = [
      ['lam_so_do_kho', rLamSoDoKho, lamSoDoKhoDocs.includes('08/2015/NĐ-CP') && lamSoDoKhoDocs.includes('38/2015/TT-BTC')],
      ['cap_so_do_kho', hoiPhapLuat(root, 'cap so do mat bang kho ngoai quan hai quan', { limit: 5 }), true],
      ['lam_so_do_ham_hang', hoiPhapLuat(root, 'huong dan lam so do ham hang tau bien hai quan', { limit: 5 }), true],
      ['nk_thang_may_chung_cu', hoiPhapLuat(root, 'Nhập khẩu thang máy cho dự án chung cư áp dụng thủ tục hải quan và miễn thuế thế nào?', { limit: 5 }), true],
      ['nk_vlxd_nha_o_rieng_le', hoiPhapLuat(root, 'Nhập khẩu vật liệu xây dựng phục vụ nhà ở riêng lẻ thực hiện thủ tục hải quan thế nào?', { limit: 5 }), true],
      ['ktcl_qcvn_nha_o_rieng_le', hoiPhapLuat(root, 'kiểm tra chất lượng hợp quy QCVN cửa chống cháy lắp cho nhà ở riêng lẻ', { limit: 5 }), true],
      ['co_thong_quan_thang_may_nha_o', hoiPhapLuat(root, 'cấp C/O và thông quan thang máy gia đình dùng cho nhà ở riêng lẻ', { limit: 5 }), true],
    ].map(([id, r, extraOk]) => ({
      id,
      trust: r.do_tin_cay_tra_loi,
      oos: Boolean(r.ngoai_pham_vi),
      extraOk,
    }));

    const nonOosNhaO = [
      ['ktcl_gach_op_lat_nha_o_khong_dau', hoiPhapLuat(root, 'kiem tra chat luong gach op lat vlxd dung cho nha o rieng le', { limit: 5 })],
      ['thue_nk_thang_may_nha_o_khong_dau', hoiPhapLuat(root, 'thue nhap khau thang may gia dinh lap cho nha o rieng le', { limit: 5 })],
    ].map(([id, r]) => ({
      id,
      trust: r.do_tin_cay_tra_loi,
      oos: Boolean(r.ngoai_pham_vi),
      n: r.van_ban_lien_quan.length,
    }));

    const oosRound2 = [
      'thủ tục sang tên sổ đỏ đất ở',
      'phí quản lý chung cư',
      'mua bán căn hộ chung cư',
      'giấy phép xây dựng nhà ở riêng lẻ nộp hồ sơ ở đâu',
      'giay phep xay dung nha o rieng le can ban ve gi',
      'lam so do dat o',
      'mua ban can ho chung cu',
      'phi quan ly chung cu',
      'sang ten so do dat o',
      'xin thi thuc du lich Thai Lan',
      'vuot den do phat bao nhieu',
      'xe o to vuot den do tren quoc lo bi phat bao nhieu',
    ].map((q) => {
      const r = hoiPhapLuat(root, q, { limit: 5 });
      return { q, trust: r.do_tin_cay_tra_loi, oos: Boolean(r.ngoai_pham_vi) };
    });

    const spamGiaoThong = `${'giao thong '.repeat(40000)}vuot den do`;
    const tRedos0 = performance.now();
    const redosOut = phanLoaiChuDeDanSuNoiDia({
      norm: spamGiaoThong,
      nfcLower: spamGiaoThong,
      hasDiacritics: false,
    });
    const redosMs = performance.now() - tRedos0;

    t(
      '(14i) Không dấu làm/cấp sơ đồ kho/hầm hàng & NK/KTCL VLXD/thang máy nhà ở riêng lẻ không bị OOS chặn oan; 10 ca OOS đạt 10/10; ReDoS 40.000x "giao thong" < 50ms',
      xnkRound2.every((x) => !x.oos && x.trust === 'CAO' && x.extraOk)
        && nonOosNhaO.every((x) => !x.oos && x.trust !== 'KHONG_TIM_THAY' && x.n > 0)
        && oosRound2.every((x) => x.oos && x.trust === 'KHONG_TIM_THAY')
        && redosOut.laChuDeThuanDanSuNoiDia === true
        && redosMs < 50,
      JSON.stringify({ xnkRound2, nonOosNhaO, oosFails: oosRound2.filter((x) => !x.oos), redosMs: Number(redosMs.toFixed(2)) }),
    );
  }
}

// --- Test 15: Hồi quy HET_HIEU_LUC_MOT_PHAN: bãi bỏ một phần hẹp (có pham_vi điều/khoản) không cướp #1 khi hỏi đích danh ---
{
  const root = soGia({
    vanBan: [
      docMau({
        so_hieu: '330/2014/TT-TEST',
        slug: '330-2014-tt-test',
        loai: 'THONG_TU',
        co_quan: 'BNNPTNT',
        ngay_ban_hanh: '2014-10-30',
        hieu_luc_tu: '2015-01-01',
        tinh_trang: 'HET_HIEU_LUC_MOT_PHAN',
        nhanh: ['kiem-tra-chuyen-nganh/kiem-dich'],
        ten: 'Quy định trình tự, thủ tục kiểm dịch thực vật nhập khẩu vật thể thuộc diện kiểm dịch thực vật',
      }),
      docMau({
        so_hieu: '220/2026/TT-TEST',
        slug: '220-2026-tt-test',
        loai: 'THONG_TU',
        co_quan: 'BNNMT',
        ngay_ban_hanh: '2026-05-19',
        hieu_luc_tu: '2026-05-19',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['kiem-tra-chuyen-nganh/bnnmt'],
        ten: 'Thông tư đơn giản hóa thủ tục hành chính thuộc phạm vi quản lý nhà nước',
        quan_he: {
          bai_bo: [
            {
              so_hieu: '330/2014/TT-TEST',
              pham_vi: 'khoản 2 Điều 1, Điều 7a, Phụ lục Ia và Phụ lục IIa',
              tu_ngay: '2026-09-01',
            },
          ],
        },
      }),
      docMau({
        so_hieu: '120/2018/TT-TEST',
        slug: '120-2018-tt-test',
        loai: 'THONG_TU',
        co_quan: 'BCT',
        ngay_ban_hanh: '2018-06-15',
        hieu_luc_tu: '2018-06-15',
        het_hieu_luc_tu: '2026-12-31',
        tinh_trang: 'HET_HIEU_LUC_MOT_PHAN',
        nhanh: ['quan-ly-ngoai-thuong/luat-khung'],
        ten: 'Quy định chi tiết Luật Quản lý ngoại thương về hàng hóa tạm nhập tái xuất',
      }),
      docMau({
        so_hieu: '260/2026/TT-TEST',
        slug: '260-2026-tt-test',
        loai: 'THONG_TU',
        co_quan: 'BCT',
        ngay_ban_hanh: '2026-05-20',
        hieu_luc_tu: '2026-05-29',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['quan-ly-ngoai-thuong/giay-phep'],
        ten: 'Sửa đổi thủ tục hành chính 8 lĩnh vực Bộ Công Thương',
        quan_he: {
          bai_bo: [
            {
              so_hieu: '120/2018/TT-TEST',
              pham_vi: 'Khoản 3 Điều 9',
              tu_ngay: '2026-05-29',
            },
          ],
        },
      }),
      docMau({
        so_hieu: '480/2026/TT-TEST',
        slug: '480-2026-tt-test',
        loai: 'THONG_TU',
        co_quan: 'BCT',
        ngay_ban_hanh: '2026-09-05',
        hieu_luc_tu: '2026-09-05',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['quan-ly-ngoai-thuong/luat-khung'],
        ten: 'Quy định chi tiết một số điều của Luật Quản lý ngoại thương và Nghị định hướng dẫn',
        quan_he: {
          bai_bo: [
            {
              so_hieu: '120/2018/TT-TEST',
              tu_ngay: '2026-09-05',
            },
          ],
        },
      }),
    ],
    wikiSources: [
      {
        so_hieu: '330/2014/TT-TEST',
        slug: '330-2014-tt-test',
        tieu_de: '330/2014/TT-TEST kiểm dịch thực vật nhập khẩu',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '330/2014/TT-TEST', tinh_trang: 'HET_HIEU_LUC_MOT_PHAN' }],
        body: '## Kiểm dịch thực vật\n\nQuy định trình tự, thủ tục kiểm dịch thực vật nhập khẩu vật thể thuộc diện kiểm dịch thực vật.',
      },
      {
        so_hieu: '120/2018/TT-TEST',
        slug: '120-2018-tt-test',
        tieu_de: '120/2018/TT-TEST tạm nhập tái xuất thực phẩm đông lạnh',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '120/2018/TT-TEST', tinh_trang: 'HET_HIEU_LUC_MOT_PHAN' }],
        body: '## Tạm nhập tái xuất\n\nHướng dẫn tạm nhập tái xuất thực phẩm đông lạnh theo quy định cũ.',
      },
      {
        so_hieu: '480/2026/TT-TEST',
        slug: '480-2026-tt-test',
        tieu_de: '480/2026/TT-TEST quy định mới thay thế 120/2018/TT-TEST',
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '480/2026/TT-TEST', tinh_trang: 'CON_HIEU_LUC' }],
        body: '## Quy định mới\n\nThay thế văn bản cũ quy định chi tiết Luật Quản lý ngoại thương.',
      },
    ],
  });

  try {
    const store = await taoKhoTraCuu({ root });
    const rPartial = hoiPhapLuat(store, 'Quy định kiểm dịch thực vật nhập khẩu theo 330/2014/TT-TEST?', { limit: 5 });
    const top1Partial = rPartial.van_ban_lien_quan?.[0];
    const falseRep220 = rPartial.van_ban_lien_quan?.find((v) => v.so_hieu === '220/2026/TT-TEST');

    const rBulk = hoiPhapLuat(store, 'Tạm nhập tái xuất thực phẩm đông lạnh theo 120/2018/TT-TEST chuyển sang thông tư nào?', { limit: 5 });
    const top1Bulk = rBulk.van_ban_lien_quan?.[0];

    t(
      '(15) HET_HIEU_LUC_MOT_PHAN: bãi bỏ một phần hẹp không cướp #1 khi hỏi đích danh; bãi bỏ toàn bộ (chỉ giữ chuyển tiếp) vẫn đưa VB thay thế lên #1',
      top1Partial?.so_hieu === '330/2014/TT-TEST'
        && !falseRep220?.thay_the_cho
        && top1Bulk?.so_hieu === '480/2026/TT-TEST'
        && top1Bulk?.thay_the_cho === '120/2018/TT-TEST',
      JSON.stringify({
        partialVbs: rPartial.van_ban_lien_quan.map((v) => [v.so_hieu, v.thay_the_cho]),
        bulkVbs: rBulk.van_ban_lien_quan.map((v) => [v.so_hieu, v.thay_the_cho]),
      }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// --- Test 16: Chặn VBHN hết hiệu lực thổi điểm cầu nối kế nhiệm cho nghị định khung hoặc trang tóm tắt ---
{
  const liveSt = await taoKhoTraCuu();
  const resVat8 = hoiPhapLuat(liveSt, 'Thuế GTGT 8% bao giờ hết hạn?', { limit: 5 });
  const top5Vat = (resVat8.van_ban_lien_quan || []).slice(0, 5).map((v) => v.so_hieu);
  t(
    '(16) Hồi quy 31/VBHN-BTC hết hiệu lực không thổi điểm 181/2025/NĐ-CP & trang tóm tắt đẩy 174/2025/NĐ-CP khỏi Top 5 GTGT 8%',
    top5Vat.includes('174/2025/NĐ-CP') && resVat8.ket_qua?.[0]?.slug !== 'van-ban-sap-het-hieu-luc-2026-2027',
    JSON.stringify({ top5Vat, topWiki: (resVat8.ket_qua || []).slice(0, 3).map((c) => [c.slug, c.diem_phu_hop]) }),
  );

  const resVatNoExp = hoiPhapLuat(liveSt, 'Chính sách giảm thuế GTGT 8% áp dụng cho những mặt hàng nào?', { limit: 5 });
  const top5NoExp = (resVatNoExp.van_ban_lien_quan || []).slice(0, 5).map((v) => v.so_hieu);
  const resCnttExp = hoiPhapLuat(liveSt, 'Danh mục sản phẩm công nghệ thông tin đã qua sử dụng cấm nhập khẩu bao giờ hết hạn?', { limit: 5 });
  const top5Cntt = (resCnttExp.van_ban_lien_quan || []).slice(0, 5).map((v) => v.so_hieu);
  const resVatPinned = hoiPhapLuat(liveSt, 'Nghị định 174/2025/NĐ-CP bao giờ hết hạn?', { limit: 5 });
  const resVatHist = hoiPhapLuat(liveSt, 'Thuế GTGT 8% bao giờ hết hạn?', { limit: 5, tai_ngay: '2026-12-31' });
  const vb174Hist = (resVatHist.van_ban_lien_quan || []).slice(0, 5).find((v) => v.so_hieu === '174/2025/NĐ-CP');
  const idx174Exp = top5Vat.indexOf('174/2025/NĐ-CP');
  t(
    '(16b) boSungVbHetHanTieuDiem trên kho thật: giữ #1 hiện hành, loại 11/2018 (đã bị thay thế) khỏi Top 5 CNTT, giữ ghim đích danh 174/2025, không kích hoạt khi thiếu ý định hỏi hạn & giữ tai_ngay',
    resVat8.van_ban_lien_quan?.[0]?.tinh_trang !== 'HET_HIEU_LUC'
      && idx174Exp >= 2 && idx174Exp < 5
      && top5Cntt[0] === '63/2026/TT-BKHCN'
      && !top5Cntt.includes('11/2018/TT-BTTTT')
      && resVatPinned.van_ban_lien_quan?.[0]?.so_hieu === '174/2025/NĐ-CP'
      && resVatPinned.van_ban_lien_quan?.[0]?.khop_so_hieu_truc_tiep === true
      && !top5NoExp.includes('174/2025/NĐ-CP')
      && vb174Hist?.tinh_trang_tai_ngay === 'CON_HIEU_LUC',
    JSON.stringify({
      idx174Exp,
      top5Vat,
      top5Cntt,
      pinnedTop1: resVatPinned.van_ban_lien_quan?.[0]?.so_hieu,
      top5NoExp,
      vb174HistTt: vb174Hist?.tinh_trang_tai_ngay || null,
    }),
  );

  // (16c) Kiểm cô lập mọi nhánh biên của boSungVbHetHanTieuDiem
  const mockList = [
    { so_hieu: '10/2026/QH16', loai: 'LUAT', tinh_trang: 'CON_HIEU_LUC', _rel: 300 },
    { so_hieu: '11/2026/NĐ-CP', loai: 'NGHI_DINH', tinh_trang: 'CON_HIEU_LUC', _rel: 260 },
    { so_hieu: '12/2026/TT-BTC', loai: 'THONG_TU', tinh_trang: 'CON_HIEU_LUC', _rel: 220 },
    { so_hieu: '13/2026/TT-BTC', loai: 'THONG_TU', tinh_trang: 'CON_HIEU_LUC', _rel: 180 },
    { so_hieu: '14/2025/NĐ-CP', loai: 'NGHI_DINH', tinh_trang: 'HET_HIEU_LUC', bi_thay_the_boi: ['11/2026/NĐ-CP'], _rel: 290 },
    { so_hieu: '15/2025/NĐ-CP', loai: 'NGHI_DINH', tinh_trang: 'HET_HIEU_LUC', bi_bai_bo_boi: ['12/2026/TT-BTC'], _rel: 280 },
    { so_hieu: '16/2025/CV-BTC', loai: 'CONG_VAN', tinh_trang: 'HET_HIEU_LUC', _rel: 270 },
    { so_hieu: '17/2025/NĐ-CP', loai: 'NGHI_DINH', tinh_trang: 'HET_HIEU_LUC', _rel: 210 },
    { so_hieu: '18/2025/NĐ-CP', loai: 'NGHI_DINH', tinh_trang: 'HET_HIEU_LUC', _rel: 90 },
  ];
  const mockAspect = {
    qInfo: { norm: 'thue gtgt 8% bao gio het han' },
    maxBm25Query: 100,
    docBm25Best: new Map([
      [khoa('14/2025/NĐ-CP'), { score: 90, idfCov: 0.7 }],
      [khoa('15/2025/NĐ-CP'), { score: 85, idfCov: 0.7 }],
      [khoa('16/2025/CV-BTC'), { score: 80, idfCov: 0.7 }],
      [khoa('17/2025/NĐ-CP'), { score: 55, idfCov: 0.5 }],
      [khoa('18/2025/NĐ-CP'), { score: 15, idfCov: 0.1 }],
    ]),
  };
  const unitPromoted = boSungVbHetHanTieuDiem(mockList, { taiNgay: null, pinnedSet: new Set(), aspectContext: mockAspect });
  const unitPinned = boSungVbHetHanTieuDiem(mockList, { taiNgay: null, pinnedSet: new Set([khoa('10/2026/QH16')]), aspectContext: mockAspect });
  const unitHist = boSungVbHetHanTieuDiem(mockList, { taiNgay: '2026-12-31', pinnedSet: new Set(), aspectContext: mockAspect });
  const unitNoExp = boSungVbHetHanTieuDiem(mockList, {
    taiNgay: null,
    pinnedSet: new Set(),
    aspectContext: { ...mockAspect, qInfo: { norm: 'thue gtgt hang nhap khau' } },
  });
  t(
    '(16c) Kiểm cô lập boSungVbHetHanTieuDiem: chỉ chèn 17/2025 ở #3, bỏ qua 14/2025 (bi_thay_the_boi), 15/2025 (bi_bai_bo_boi), 16/2025 (CONG_VAN), 18/2025 (_rel thấp), và giữ nguyên khi pinned/taiNgay/không hỏi hạn',
    unitPromoted[0].so_hieu === '10/2026/QH16'
      && unitPromoted[1].so_hieu === '11/2026/NĐ-CP'
      && unitPromoted[2].so_hieu === '17/2025/NĐ-CP'
      && !unitPromoted.slice(0, 5).some((x) => ['14/2025/NĐ-CP', '15/2025/NĐ-CP', '16/2025/CV-BTC', '18/2025/NĐ-CP'].includes(x.so_hieu))
      && unitPinned.map((x) => x.so_hieu).join(',') === mockList.map((x) => x.so_hieu).join(',')
      && unitHist.map((x) => x.so_hieu).join(',') === mockList.map((x) => x.so_hieu).join(',')
      && unitNoExp.map((x) => x.so_hieu).join(',') === mockList.map((x) => x.so_hieu).join(','),
    JSON.stringify({ promotedTop5: unitPromoted.slice(0, 5).map((x) => x.so_hieu) }),
  );
}

console.log(`\nKết quả test-tra-cuu-plhq: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);

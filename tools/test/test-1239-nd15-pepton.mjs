// Kiểm thử hồi quy cho Issue #1239 — Pepton 3504.00.00 dùng nội bộ (NĐ 15/2018 Điều 4.2 & 13.7, công dụng miễn, nguyên văn sạch Công báo & tom_tat_nhap Điều 13).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, napSo } from '../lib/registry.mjs';
import { docThuTucChuyenNganh, kiemTraThuTucChuyenNganh } from '../lib/thu-tuc-chuyen-nganh.mjs';
import { taoKhoTraCuu, traChinhSachTheoMaHs, traDieuKhoan } from '../lib/tra-cuu-plhq.mjs';
import { lapHoSoTuanThu } from '../lib/ho-so-tuan-thu.mjs';
import { taoMayChuMcp } from '../mcp-server.mjs';

let pass = 0;
let fail = 0;
function check(label, cond, detail = '') {
  if (cond) {
    console.log(`PASS ${label}`);
    pass += 1;
  } else {
    console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`);
    fail += 1;
  }
}

await (async () => {
  const store = await taoKhoTraCuu({ root: ROOT });
  const docTt = docThuTucChuyenNganh(ROOT);
  const ttErrs = kiemTraThuTucChuyenNganh(docTt, napSo(ROOT), ROOT);

  // 1. Thủ tục ATTP của BYT, BCT, BNNMT đều có cả Điều 4 & Điều 13 NĐ 15/2018 và khớp 35040000
  const attpByt = docTt.thu_tuc.find((x) => x.ma_thu_tuc === 'BYT-KIEM-TRA-ATTP-NHAP-KHAU');
  const attpBct = docTt.thu_tuc.find((x) => x.ma_thu_tuc === 'BCT-KIEM-TRA-ATTP-NHAP-KHAU');
  const attpBnnmt = docTt.thu_tuc.find((x) => x.ma_thu_tuc === 'BNNMT-KIEM-TRA-ATTP-NHAP-KHAU');
  const coCaDieu4Va13 = (tt) => Boolean(
    tt
    && tt.truong_hop_mien_giam.some((m) => m.id_dieu === 'vb:15-2018-nd-cp:d:4' && m.muc_dich_ap_dung?.includes('SAN_XUAT_NOI_BO'))
    && tt.truong_hop_mien_giam.some((m) => m.id_dieu === 'vb:15-2018-nd-cp:d:13' && m.muc_dich_ap_dung?.includes('SAN_XUAT_NOI_BO')),
  );
  check(
    '1. Sổ thủ tục ATTP (BYT, BCT, BNNMT) neo đủ Điều 4.2 & Điều 13.7 NĐ 15/2018 và BYT/BNNMT hỗ trợ Chương 35',
    ttErrs.length === 0
      && coCaDieu4Va13(attpByt)
      && coCaDieu4Va13(attpBct)
      && coCaDieu4Va13(attpBnnmt)
      && attpByt?.ma_chuong_hs_goi_y?.includes('35')
      && attpBnnmt?.ma_chuong_hs_goi_y?.includes('35'),
    JSON.stringify({ bytCh35: attpByt?.ma_chuong_hs_goi_y?.includes('35'), bnnmt: Boolean(attpBnnmt), errCount: ttErrs.length, ttErrs }),
  );

  // 2. traChinhSachTheoMaHs('35040000', cong_dung nội bộ): gắn Điều 4 & Điều 13 NĐ 15/2018 và đánh dấu nổi miễn
  const csNoiBo = traChinhSachTheoMaHs(store, '35040000', {
    tai_ngay: '2026-12-21',
    cong_dung: 'dùng trong nhà máy sản xuất thực phẩm, không bán lại',
    limit: 50,
  });
  const dkIds = new Set((csNoiBo.dieu_khoan_lien_quan || []).map((d) => d.id));
  const coDieu4Va13Cs = dkIds.has('vb:15-2018-nd-cp:d:4') && dkIds.has('vb:15-2018-nd-cp:d:13');
  check(
    '2a. traChinhSachTheoMaHs 35040000 + cong_dung nội bộ: dieu_khoan_lien_quan có Điều 4 & Điều 13 NĐ 15/2018 + đánh dấu nổi miễn',
    coDieu4Va13Cs
      && csNoiBo.mien_tru_theo_cong_dung?.co_dau_hieu_mien === true
      && csNoiBo.mien_tru_theo_cong_dung?.muc_dich_suy_luan === 'SAN_XUAT_NOI_BO'
      && csNoiBo.dieu_khoan_lien_quan?.[0]?.noi_bat_theo_cong_dung === true,
    JSON.stringify({ dkIds: [...dkIds], mien: csNoiBo.mien_tru_theo_cong_dung }),
  );

  const csBanLe = traChinhSachTheoMaHs(store, '35040000', {
    tai_ngay: '2026-12-21',
    cong_dung: 'đóng gói bán lẻ cho người tiêu dùng trong nước',
    limit: 50,
  });
  check(
    '2b. traChinhSachTheoMaHs 35040000 + công dụng bán lẻ nội địa: vẫn kèm Điều 4 & Điều 13 nhưng KHÔNG gắn cờ miễn sản xuất nội bộ',
    new Set((csBanLe.dieu_khoan_lien_quan || []).map((d) => d.id)).has('vb:15-2018-nd-cp:d:4')
      && new Set((csBanLe.dieu_khoan_lien_quan || []).map((d) => d.id)).has('vb:15-2018-nd-cp:d:13')
      && csBanLe.mien_tru_theo_cong_dung?.co_dau_hieu_mien !== true,
    JSON.stringify({ mien: csBanLe.mien_tru_theo_cong_dung }),
  );

  // 3. lapHoSoTuanThu('35040000', cong_dung): tự nhận diện SAN_XUAT_NOI_BO & khớp cả Điều 4 + Điều 13 + thủ tục BNNMT/BYT
  const hsNoiBo = lapHoSoTuanThu(
    {
      ma_hs: '3504.00.00',
      tai_ngay: '2026-12-21',
      cong_dung: 'dùng trong nhà máy sản xuất thực phẩm, không bán lại',
    },
    { store },
  );
  const ttIds = new Set((hsNoiBo.bo_ho_so?.kiem_tra_chuyen_nganh_va_hoa_chat?.thu_tuc_chuyen_nganh || []).map((t) => t.ma_thu_tuc));
  const mgList = hsNoiBo.bo_ho_so?.mien_giam_va_buoc_lam?.danh_sach_mien_giam_khop || [];
  const coMienD4 = mgList.some((m) => m.id_dieu === 'vb:15-2018-nd-cp:d:4' && m.noi_bat_theo_cong_dung === true);
  const coMienD13 = mgList.some((m) => m.id_dieu === 'vb:15-2018-nd-cp:d:13' && m.noi_bat_theo_cong_dung === true);
  check(
    '3. lapHoSoTuanThu 35040000 + cong_dung: khớp BNNMT-ATTP & BYT-ATTP, tự suy SAN_XUAT_NOI_BO, nổi bật miễn Đ.4.2 & Đ.13.7',
    ttIds.has('BNNMT-KIEM-TRA-ATTP-NHAP-KHAU')
      && ttIds.has('BYT-KIEM-TRA-ATTP-NHAP-KHAU')
      && hsNoiBo.thong_tin_lo_hang?.muc_dich_nhap === 'SAN_XUAT_NOI_BO'
      && coMienD4
      && coMienD13,
    JSON.stringify({ ttIds: [...ttIds], mucDich: hsNoiBo.thong_tin_lo_hang?.muc_dich_nhap, coMienD4, coMienD13 }),
  );

  // 4. Nguyên văn NĐ 15/2018 (Điều 4, 7, 13, 18, 19) sạch lỗi OCR và khớp PDF Công báo
  const forbiddenOcr = [
    'BOY té',
    'tô chức',
    ' dé ',
    'sản xuat',
    'phâm',
    'bao gói san',
    'giây chứng nhận',
    'thâm quyền',
    'xuất khâu',
    'cap (ban chính)',
    '; 14 c)',
    'nhập khâu',
  ];
  const badHits = [];
  for (const d of [4, 7, 13, 18, 19]) {
    const r = traDieuKhoan(store, { so_hieu: '15/2018/NĐ-CP', dieu: d });
    const text = (r.nguyen_van_nguon_a || []).map((x) => x.noi_dung).join('\n');
    for (const pat of forbiddenOcr) {
      if (text.includes(pat)) badHits.push(`D.${d}:${pat}`);
    }
  }
  const r7 = (traDieuKhoan(store, { so_hieu: '15/2018/NĐ-CP', dieu: 7 }).nguyen_van_nguon_a || []).map((x) => x.noi_dung).join('\n');
  const r13 = (traDieuKhoan(store, { so_hieu: '15/2018/NĐ-CP', dieu: 13 }).nguyen_van_nguon_a || []).map((x) => x.noi_dung).join('\n');
  const r18 = (traDieuKhoan(store, { so_hieu: '15/2018/NĐ-CP', dieu: 18 }).nguyen_van_nguon_a || []).map((x) => x.noi_dung).join('\n');
  check(
    '4. Nguyên văn NĐ 15/2018 Điều 4, 7, 13, 18, 19 sạch lỗi OCR ("Bộ Y tế", "tổ chức", "cấp (bản chính)")',
    badHits.length === 0
      && r7.includes('do Bộ Y tế ban hành')
      && r13.includes('phục vụ cho việc sản xuất nội bộ của tổ chức, cá nhân')
      && r18.includes('cấp (bản chính)'),
    JSON.stringify({ badHits }),
  );

  // 5. tom_tat_nhap của Điều 13 NĐ 15/2018 nhắc tới khoản 7 (sản xuất nội bộ / gia công xuất khẩu)
  const docHieuLines = readFileSync(join(ROOT, 'data', 'doc-hieu', '15-2018-nd-cp.dieu.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  const dh13 = docHieuLines.find((x) => x.dieu === 'Điều 13');
  const hasK7 = Boolean(
    dh13
    && /khoản 7/i.test(dh13.tom_tat || '')
    && /sản xuất nội bộ/i.test(dh13.tom_tat || '')
    && /gia công.*xuất khẩu/i.test(dh13.tom_tat || ''),
  );
  check(
    '5. data/doc-hieu/15-2018-nd-cp.dieu.jsonl (tomTatNhap Điều 13) nêu rõ khoản 7 (sản xuất nội bộ / gia công XK)',
    hasK7,
    JSON.stringify(dh13),
  );

  // 6. MCP server plhq_chinh_sach_theo_hs & plhq_lap_ho_so_tuan_thu nhận cong_dung & đánh dấu nổi
  const server = taoMayChuMcp({ root: ROOT });
  const mcpCs = await server.xuLyYeuCau({
    jsonrpc: '2.0',
    id: 12391,
    method: 'tools/call',
    params: {
      name: 'plhq_chinh_sach_theo_hs',
      arguments: {
        ma_hs: '35040000',
        tai_ngay: '2026-12-21',
        cong_dung: 'dùng trong nhà máy sản xuất thực phẩm, không bán lại',
      },
    },
  });
  const mcpHs = await server.xuLyYeuCau({
    jsonrpc: '2.0',
    id: 12392,
    method: 'tools/call',
    params: {
      name: 'plhq_lap_ho_so_tuan_thu',
      arguments: {
        ma_hs: '35040000',
        tai_ngay: '2026-12-21',
        cong_dung: 'dùng trong nhà máy sản xuất thực phẩm, không bán lại',
      },
    },
  });
  const scCs = mcpCs?.result?.structuredContent;
  const scHs = mcpHs?.result?.structuredContent;
  const mcpText = mcpCs?.result?.content?.[0]?.text || '';
  const banner = scCs?.mien_tru_theo_cong_dung?.thong_diep_noi_bat || '';
  const bannerCount = banner ? mcpText.split(banner).length - 1 : 0;
  check(
    '6. MCP plhq_chinh_sach_theo_hs & plhq_lap_ho_so_tuan_thu trả Điều 4/13 và đánh dấu nổi miễn không trùng dòng',
    !mcpCs?.result?.isError
      && !mcpHs?.result?.isError
      && scCs?.dieu_khoan_lien_quan?.some((d) => d.id === 'vb:15-2018-nd-cp:d:4')
      && scCs?.dieu_khoan_lien_quan?.some((d) => d.id === 'vb:15-2018-nd-cp:d:13')
      && scCs?.mien_tru_theo_cong_dung?.co_dau_hieu_mien === true
      && bannerCount === 1
      && scHs?.bo_ho_so?.mien_giam_va_buoc_lam?.danh_sach_mien_giam_khop?.some((m) => m.id_dieu === 'vb:15-2018-nd-cp:d:4')
      && scHs?.bo_ho_so?.mien_giam_va_buoc_lam?.danh_sach_mien_giam_khop?.some((m) => m.id_dieu === 'vb:15-2018-nd-cp:d:13'),
    `bannerCount=${bannerCount}`,
  );

  assert.equal(fail, 0, `Có ${fail} kiểm tra #1239 bị trượt`);
  const hsGc = lapHoSoTuanThu(
    {
      ma_hs: '35040000',
      tai_ngay: '2026-12-21',
      cong_dung: 'gia công hàng xuất khẩu, không bán tại thị trường trong nước',
    },
    { store },
  );
  check(
    '7. lapHoSoTuanThu gia công xuất khẩu (+ không bán): suy luận GIA_CONG_SXXK & nổi bật miễn Đ.4.2 + Đ.13.7',
    hsGc.thong_tin_lo_hang?.muc_dich_nhap === 'GIA_CONG_SXXK'
      && hsGc.bo_ho_so?.mien_giam_va_buoc_lam?.danh_sach_mien_giam_khop?.some((m) => m.id_dieu === 'vb:15-2018-nd-cp:d:4' && m.noi_bat_theo_cong_dung)
      && hsGc.bo_ho_so?.mien_giam_va_buoc_lam?.danh_sach_mien_giam_khop?.some((m) => m.id_dieu === 'vb:15-2018-nd-cp:d:13' && m.noi_bat_theo_cong_dung),
    JSON.stringify(hsGc.thong_tin_lo_hang),
  );
  assert.equal(fail, 0, `Có ${fail} kiểm tra #1239 bị trượt`);
  console.log(`\n${pass} passed, ${fail} failed`);
})();

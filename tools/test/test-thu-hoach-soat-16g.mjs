// Kiểm thử đơn vị & hồi quy (offline 100%) cho `tools/thu-hoach-soat-16g.mjs`:
// - Lọc sạch dòng bẫy / lỗi, giữ 100% mục thật đạt chuẩn SHA-256
// - Chuẩn hóa các chuỗi enum dính `|` từ đợt #141 về đúng giá trị đơn hợp lệ
// - Tách cạnh sửa đổi/bãi bỏ liên văn bản và đối chiếu lỗ hổng `norm-graph`
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../lib/registry.mjs';
import { chuanHoaChuThe16g, chuanHoaLoaiTacDong16g, thuHoachKetQuaSoat16g } from '../thu-hoach-soat-16g.mjs';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// 1. Chuẩn hóa enum bị ghép '|' ở lô #141
check(
  '1. chuanHoaLoaiTacDong16g & chuanHoaChuThe16g tách sạch chuỗi "|" về giá trị đơn đúng ngữ cảnh',
  chuanHoaLoaiTacDong16g('TAC_DONG|KHONG_PHAT|KHONG_HOP_LE', { co_tui_tien: true, khung_tien_vnd: [1000000] }, 'tac_dong') === 'TAC_DONG'
    && chuanHoaLoaiTacDong16g('TAC_DONG|KHONG_PHAT|KHONG_HOP_LE', { co_tui_tien: false, co_danh_du: false }, 'tac_dong') === 'KHONG_PHAT'
    && chuanHoaLoaiTacDong16g('SUA_DOI|BO_SUNG', {}, 'sua_doi', 'Điều 5 bãi bỏ thông tư cũ') === 'BAI_BO'
    && chuanHoaLoaiTacDong16g('SUA_DOI|BO_SUNG|BAI_BO|THAY_THE|KHONG_PHAT|KHONG_HOP_LE', {}, 'sua_doi', 'Sửa đổi, bổ sung Điều 5 Thông tư số 38/2015') === 'SUA_DOI'
    && chuanHoaLoaiTacDong16g('SUA_DOI|BO_SUNG|BAI_BO|THAY_THE|KHONG_PHAT|KHONG_HOP_LE', {}, 'sua_doi', 'Thay thế mẫu C/O kèm theo Thông tư cũ') === 'THAY_THE'
    && chuanHoaChuThe16g('DOANH_NGHIEP|CA_NHAN|HO_KINH_DOANH|CO_QUAN_HAI_QUAN|KHONG_XAC_DINH', 'Phạt tiền đối với tổ chức không nộp hồ sơ') === 'DOANH_NGHIEP'
    && chuanHoaChuThe16g('DOANH_NGHIEP|CA_NHAN', 'Phạt tiền đối với cá nhân xuất cảnh') === 'CA_NHAN',
);

// 2. Thu hoạch từ mock ket-qua.jsonl (chứa đủ bẫy, lỗi, trùng, chuỗi pipe, sửa đổi & lệch norm-graph) + CLI --out
const tmp = mkdtempSync(join(tmpdir(), 'test-thu-hoach-16g-'));
try {
  const kqPath = join(tmp, 'kq.jsonl');
  const outPath = join(tmp, 'out.json');
  const rows = [
    { id: 'trap:chi-ca-nhan', loai_muc: 'tac_dong', la_bay: true, bat_bay_dung: true, co_bang_chung_khop_byte: true, status: 'xong', trich_nguyen_van: 'Phạt cá nhân', ket_qua_soat: {} },
    { id: 'td:vb:03-vbhn-bct-2025:d:9', loai_muc: 'tac_dong', la_bay: false, co_bang_chung_khop_byte: false, status: 'loi', ly_do: 'QUOTE_KHONG_KHOP_BYTE', trich_nguyen_van: '' },
    {
      id: 'td:vb:169-2026-nd-cp:d:10:k:2',
      loai_muc: 'tac_dong',
      la_bay: false,
      slug: '169-2026-nd-cp',
      so_hieu: '169/2026/NĐ-CP',
      dieu: 10,
      khoan: 2,
      co_bang_chung_khop_byte: true,
      van_tay: 'a'.repeat(64),
      trich_nguyen_van: 'Phạt 10% số tiền thuế khai thiếu đối với tổ chức vi phạm.',
      status: 'xong',
      ket_qua_soat: {
        loai_tac_dong: 'TAC_DONG|KHONG_PHAT|KHONG_HOP_LE',
        chu_the_ap_dung: 'DOANH_NGHIEP|CA_NHAN|HO_KINH_DOANH|CO_QUAN_HAI_QUAN|KHONG_XAC_DINH',
        co_tui_tien: true,
        co_danh_du: false,
        ty_le_phan_tram: [10],
        khung_tien_vnd: [],
      },
    },
    {
      id: 'sd:vb:26-2025-tt-bnnmt:d:33',
      loai_muc: 'sua_doi',
      la_bay: false,
      slug: '26-2025-tt-bnnmt',
      so_hieu: '26/2025/TT-BNNMT',
      dieu: 33,
      co_bang_chung_khop_byte: true,
      van_tay: 'b'.repeat(64),
      trich_nguyen_van: 'Điều 2 và Điều 12 Thông tư số 22/2023/TT-BNNPTNT hết hiệu lực.',
      status: 'xong',
      ket_qua_soat: {
        loai_tac_dong: 'BAI_BO',
        so_hieu_muc_tieu: ['26/2025/TT-BNNMT', '22/2023/TT-BNNPTNT'],
      },
    },
    {
      id: 'td:vb:169-2026-nd-cp:d:10:k:2',
      loai_muc: 'tac_dong',
      la_bay: false,
      status: 'xong',
      co_bang_chung_khop_byte: true,
      trich_nguyen_van: 'Bản trùng phải bị loại',
      ket_qua_soat: {},
    },
  ];
  writeFileSync(kqPath, `${rows.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8');

  const res = thuHoachKetQuaSoat16g({ ketQuaPath: kqPath, root: ROOT });
  const cliTxt = execFileSync(process.execPath, [join(ROOT, 'tools', 'thu-hoach-soat-16g.mjs'), '--ket-qua', kqPath, '--out', outPath, '--chi-sua-doi'], { encoding: 'utf8' });
  const saved = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')) : null;
  check(
    '2. thuHoachKetQuaSoat16g lọc đúng 2/4 dòng, chuẩn hóa pipe "|", tách cạnh sửa đổi 22/2023 và xuất --out JSON',
    res.thong_ke.tong_dong_duy_nhat === 4
      && res.thong_ke.bo_qua_bay === 1
      && res.thong_ke.bo_qua_loi === 1
      && res.thong_ke.hop_le_thu_hoach === 2
      && res.thong_ke.da_chuan_hoa_loai === 1
      && res.thong_ke.da_chuan_hoa_chu_the === 1
      && res.ban_ghi_chuan[0].ket_qua_chuan.loai_tac_dong === 'TAC_DONG'
      && res.ban_ghi_chuan[0].ket_qua_chuan.chu_the_ap_dung === 'DOANH_NGHIEP'
      && res.canh_sua_doi.length === 1
      && res.canh_sua_doi[0].muc_tieu[0].so_hieu === '22/2023/TT-BNNPTNT'
      && res.canh_sua_doi[0].muc_tieu[0].da_dang_ky === true
      && saved?.thong_ke?.hop_le_thu_hoach === 2
      && cliTxt.includes('2 mục thật hợp lệ'),
    JSON.stringify({ tk: res.thong_ke, cs: res.canh_sua_doi, cliTxt }),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nHoàn tất test-thu-hoach-soat-16g: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);

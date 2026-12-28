#!/usr/bin/env node
// Unit test cho `tools/trich-dieu-khoan.mjs`.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { kiemTraDieuKhoan, chuanHoaKhopNguyenVan } from '../kiem-tra-dieu-khoan.mjs';
import { napSo } from '../lib/registry.mjs';
import {
  MAC_DINH_MAX_CLAUSES,
  boHeaderCongBao,
  catDoanNguyenVan,
  chayTrichDieuKhoan,
  chonLocDieuKhoan,
  docMotTep,
  layDanhSachToanVan,
  parseArgs,
  phanTichCacKhoiDieu,
  tachTrang,
  trichDieuKhoanChoVanBan,
  trichDoanTuDocxXml,
} from '../trich-dieu-khoan.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..', '..');

function makeTmp() {
  return realpathSync(mkdtempSync(join(tmpdir(), 'trich-dk-test-')));
}

function writeDocYaml(root, slug, bodyObj, headerComment = '# Tệp thử nghiệm UTF-8\n# Bảo toàn nhận xét đầu tệp\n') {
  const regDir = join(root, 'registry');
  const dir = join(regDir, 'van-ban');
  mkdirSync(dir, { recursive: true });
  if (!readFileMaybe(join(regDir, 'cay-xnk.yaml'))) {
    writeFileSync(join(regDir, 'cay-xnk.yaml'), '[]\n', 'utf8');
    writeFileSync(join(regDir, 'co-quan.yaml'), '[]\n', 'utf8');
    writeFileSync(join(regDir, 'nguon-uy-tin.yaml'), 'A: []\nB: []\n', 'utf8');
  }
  const abs = join(dir, `${slug}.yaml`);
  const dumped = yaml.dump(bodyObj, { lineWidth: -1, noRefs: true });
  writeFileSync(abs, `${headerComment}${dumped}`, 'utf8');
  return abs;
}

function readFileMaybe(p) {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

function makeZipDocx(absDocxPath, xmlContent) {
  mkdirSync(dirname(absDocxPath), { recursive: true });
  const py = `
import sys, zipfile
out_path, xml = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out_path, 'w') as zf:
    zf.writestr('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>')
    zf.writestr('word/document.xml', xml)
`;
  const r = spawnSync('python3', ['-c', py, absDocxPath, xmlContent], { encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    throw new Error(`Không tạo được docx giả lập: ${r.error?.message || r.stderr}`);
  }
}

let total = 0;
let passed = 0;
function test(name, fn) {
  total += 1;
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// 1. parseArgs
test('parseArgs phân tích đầy đủ các cờ CLI', () => {
  const p1 = parseArgs(['--slug', '134-2016-nd-cp', '--max-clauses', '8', '--force', '--dry-run', '--json']);
  assert.deepEqual(p1.slugs, ['134-2016-nd-cp']);
  assert.equal(p1.allReady, false);
  assert.equal(p1.maxClauses, 8);
  assert.equal(p1.force, true);
  assert.equal(p1.dryRun, true);
  assert.equal(p1.json, true);

  const p2 = parseArgs(['--slugs=a,b,c', '--all-ready', '--max-clauses=12']);
  assert.deepEqual(p2.slugs, ['a', 'b', 'c']);
  assert.equal(p2.allReady, true);
  assert.equal(p2.maxClauses, 12);

  const p3 = parseArgs([]);
  assert.equal(p3.maxClauses, MAC_DINH_MAX_CLAUSES);
  assert.equal(p3.force, false);
  assert.equal(p3.dryRun, false);
});

// 2. tachTrang + boHeaderCongBao + catDoanNguyenVan
test('tachTrang và boHeaderCongBao loại tiêu đề Công báo chuẩn xác', () => {
  const pages = tachTrang('Trang 1 nội dung\fCÔNG BÁO/Số 123+124/Ngày 01-02-2024\n\n12\nTrang 2 nội dung\f');
  assert.equal(pages.length, 2);
  const cleaned = boHeaderCongBao(pages[1]).trim();
  assert.equal(cleaned, 'Trang 2 nội dung');

  // Số trang chẵn đặt ngay trước dòng CÔNG BÁO/Số (VD: 101/2023/QH15 trang 30, 32, 34...)
  const evenPage = '30\n\nCÔNG BÁO/Số 839 + 840/Ngày 21-7-2023\n\nQuốc hội về chính sách tài khóa.';
  assert.equal(boHeaderCongBao(evenPage).trim(), 'Quốc hội về chính sách tài khóa.');

  // Số trang kèm khoảng trắng đầu trang + CRLF không làm sót số trang trước CÔNG BÁO
  const crlfPage = '\r\n\r\n  32 \r\n\r\nCÔNG BÁO/Số 839 + 840/Ngày 21-7-2023\r\n\r\ntrong triển khai dự án.';
  assert.equal(boHeaderCongBao(crlfPage).trim(), 'trong triển khai dự án.');

  // Số trang xếp 2 dòng liên tiếp (VD: 209/2025/NĐ-CP Công báo tr.9: "CÔNG BÁO/...\n\n9\n9") phải được xóa sạch cả 2 dòng
  const stackedPage = 'CÔNG BÁO/Số 1043 + 1044/Ngày 06-8-2025\n\n9\n9\n\nphải trở về ngay nơi thường trú.';
  assert.equal(boHeaderCongBao(stackedPage).trim(), 'phải trở về ngay nơi thường trú.');

  // Số đứng riêng không liền kề trước/sau CÔNG BÁO/Số phải được bảo toàn nguyên vẹn
  const standaloneNum = 'Khoản đóng góp năm\n2023\nvào ngân sách nhà nước.';
  assert.equal(boHeaderCongBao(standaloneNum), standaloneNum);
});

test('catDoanNguyenVan cắt cuối câu trong 100–450 ký tự, không cắt giữa Điều X.', () => {
  const text = 'Điều 14. Miễn thuế hàng hóa nhập khẩu tạo tài sản cố định của dự án ưu đãi đầu tư theo quy định tại Điều 16 Luật Thuế xuất khẩu, thuế nhập khẩu. '
    + 'Hàng hóa nhập khẩu tạo tài sản cố định được miễn thuế bao gồm máy móc, thiết bị chuyên dùng trong dây chuyền công nghệ trực tiếp phục vụ sản xuất. '
    + 'Trường hợp phương tiện vận tải chuyên dùng đưa đón công nhân viên thì căn cứ theo tiêu chuẩn của Bộ Khoa học và Công nghệ ban hành từng thời kỳ.';
  const excerpt = catDoanNguyenVan(text);
  assert.ok(excerpt.length >= 100 && excerpt.length <= 450, `độ dài hợp lệ: ${excerpt.length}`);
  assert.ok(excerpt.endsWith('.'), `phải cắt gọn cuối câu: "${excerpt}"`);
  assert.ok(chuanHoaKhopNguyenVan(text).includes(chuanHoaKhopNguyenVan(excerpt)));
});

// 3. phanTichCacKhoiDieu: bỏ mục lục, tham chiếu ngắn, Điều 31a, trích dẫn lồng, phụ lục
test('phanTichCacKhoiDieu loại mục lục, tham chiếu < 40 ký tự, Điều 31a và đoạn trích dẫn', () => {
  const page1 = [
    'MỤC LỤC',
    'Điều 1. Phạm vi điều chỉnh .... 1',
    'Điều 2. Đối tượng áp dụng… 2',
    'CÔNG BÁO/Số 99/Ngày 01-09-2016',
    '3',
    'Điều 1. Phạm vi điều chỉnh',
    'Nghị định này quy định chi tiết một số điều và biện pháp thi hành Luật Thuế xuất khẩu, thuế nhập khẩu về miễn thuế, giảm thuế, hoàn thuế.',
    'Điều 2. (Đã bãi bỏ).',
  ].join('\n');

  const page2 = [
    'CÔNG BÁO/Số 99/Ngày 01-09-2016',
    '4',
    'Điều 3. Đối tượng chịu thuế và người nộp thuế',
    'Hàng hóa xuất khẩu, nhập khẩu qua cửa khẩu, biên giới Việt Nam phải chịu thuế theo quy định của pháp luật hải quan và pháp luật về thuế hiện hành.',
    'Sửa đổi khoản 1 như sau:',
    '“Điều 14. Miễn thuế trong văn bản trích dẫn lồng ghép không phải điều gốc của nghị định sửa đổi này vì độ dài đủ tiêu chuẩn.”',
    'Điều 31a. Thông báo tình hình sử dụng hàng hóa miễn thuế nhập khẩu định kỳ hằng năm theo Mẫu số 07 ban hành kèm theo Nghị định này.',
    'Nội dung quy định tại',
    'Điều 3. Của văn bản khác chỉ là tham chiếu xuống dòng không phải tiêu đề điều mới.',
    'Điều 4. Hiệu lực thi hành',
    'Nghị định này có hiệu lực thi hành kể từ ngày 01 tháng 09 năm 2016 và thay thế các quy định trái với Nghị định này.',
    'TM. CHÍNH PHỦ',
    'Điều 99. Văn bản giả trong phần chữ ký phải dừng trước đây.',
  ].join('\n');

  const blocks = phanTichCacKhoiDieu([page1, page2]);
  assert.deepEqual(
    blocks.map((b) => b.dieu),
    [1, 3, 4],
    'Phải giữ Điều 1, 3, 4; bỏ mục lục, Điều 2 (<40 ký tự), trích dẫn Điều 14, Điều 31a, tham chiếu wrapped và chữ ký cuối',
  );
});

// 4. chonLocDieuKhoan: <= 12 giữ đủ, > 12 chọn tối đa 10 ưu tiên Điều 1–3, giữa phân bổ đều, điều hiệu lực cuối
test('chonLocDieuKhoan giữ đủ khi <= 12 và chọn lọc chuẩn xác khi > 12', () => {
  const mkItems = (count) => Array.from({ length: count }, (_, idx) => ({
    dieu: idx + 1,
    noi_dung: idx === count - 1
      ? `Điều ${idx + 1}. Hiệu lực thi hành văn bản quy phạm pháp luật kể từ ngày ký ban hành áp dụng thống nhất toàn quốc.`
      : `Điều ${idx + 1}. Quy định chi tiết nội dung quản lý nhà nước về thủ tục hải quan và chính sách thuế đối với hàng hóa xuất nhập khẩu.`,
    trang_pdf: idx + 1,
  }));

  const twelve = chonLocDieuKhoan(mkItems(12));
  assert.equal(twelve.length, 12, 'Mặc định giữ đủ khi tổng số điều <= 12');

  const twenty = chonLocDieuKhoan(mkItems(20));
  assert.equal(twenty.length, 10, 'Chọn đúng tối đa 10 điều khi > 12');
  assert.equal(twenty[0].dieu, 1);
  assert.equal(twenty[1].dieu, 2);
  assert.equal(twenty[2].dieu, 3);
  assert.equal(twenty[twenty.length - 1].dieu, 20, 'Giữ điều hiệu lực cuối');
  for (let i = 1; i < twenty.length; i += 1) {
    assert.ok(twenty[i].dieu > twenty[i - 1].dieu, 'Thứ tự điều phải tăng dần');
  }
});

// 5. Ưu tiên nguồn đọc: .ocr.txt > .txt > .md (không wiki) > .pdf > .docx + kiểm chứng chéo kiemTraDieuKhoan
test('Ưu tiên nguồn .ocr.txt trước PDF scan, không gắn sha256_pdf cho PDF scan và khớp kiemTraDieuKhoan 0 lỗi', () => {
  const tmp = makeTmp();
  try {
    const slug = '100-2024-nd-cp';
    const pdfRel = `raw/download/${slug}.pdf`;
    const ocrRel = `raw/ocr/${slug}.ocr.txt`;
    const wikiRel = `wiki/sources/${slug}.md`;
    mkdirSync(join(tmp, 'raw', 'download'), { recursive: true });
    mkdirSync(join(tmp, 'raw', 'ocr'), { recursive: true });
    mkdirSync(join(tmp, 'wiki', 'sources'), { recursive: true });

    writeFileSync(join(tmp, pdfRel), '%PDF-1.4 scan placeholder', 'utf8');
    writeFileSync(join(tmp, wikiRel), '# Stub wiki', 'utf8');
    writeFileSync(
      join(tmp, ocrRel),
      [
        'Điều 1. Phạm vi điều chỉnh của Nghị định quy định chi tiết thủ tục miễn thuế, giảm thuế, hoàn thuế xuất khẩu, thuế nhập khẩu trong thương mại điện tử.',
        '\fCÔNG BÁO/Số 50/Ngày 10-05-2024\n5\nĐiều 2. Hiệu lực thi hành Nghị định này có hiệu lực từ ngày 01 tháng 07 năm 2024 áp dụng thống nhất trên phạm vi cả nước.',
      ].join('\n'),
      'utf8',
    );

    const yamlAbs = writeDocYaml(tmp, slug, {
      so_hieu: '100/2024/NĐ-CP',
      loai: 'NGHI_DINH',
      tinh_trang: 'CON_HIEU_LUC',
      toan_van: [wikiRel, pdfRel, ocrRel],
      xac_minh: {
        pham_vi: 'Ghi chú giữ nguyên',
      },
    });

    const mockPdf = () => 'Ký bởi: Văn phòng Chính phủ\nNgày ký: 01/05/2024'; // PDF scan
    const so = napSo(tmp);
    const res = trichDieuKhoanChoVanBan(so.vanBan[0], {
      root: tmp,
      coPdftotext: true,
      docPdf: mockPdf,
    });

    assert.equal(res.status, 'DA_TRICH');
    assert.equal(res.nguon_trich, ocrRel);
    assert.equal(res.so_dieu_khoan, 2);
    assert.equal(res.dieu_khoan[0].trang_pdf, 1);
    assert.equal(res.dieu_khoan[1].trang_pdf, 2);
    assert.equal(res.dieu_khoan[0].sha256_pdf, undefined, 'Không gắn sha256_pdf của PDF scan khi trích từ .ocr.txt');

    // Giữ nguyên comment đầu tệp và trường sẵn có
    const writtenRaw = readFileSync(yamlAbs, 'utf8');
    assert.ok(writtenRaw.startsWith('# Tệp thử nghiệm UTF-8\n# Bảo toàn nhận xét đầu tệp\n'));
    const writtenObj = yaml.load(writtenRaw, { schema: yaml.CORE_SCHEMA });
    assert.equal(writtenObj.xac_minh.pham_vi, 'Ghi chú giữ nguyên');
    assert.equal(writtenObj.xac_minh.dieu_khoan.length, 2);

    // Tự đối chiếu bằng kiemTraDieuKhoan
    const kt = kiemTraDieuKhoan(napSo(tmp), { root: tmp, docPdf: mockPdf });
    assert.equal(kt.loi.length, 0, `kiemTraDieuKhoan phải 0 lỗi: ${JSON.stringify(kt.loi)}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// 6. PDF lớp chữ -> tách \f, gắn trang_pdf và sha256_pdf khớp PDF gốc
test('Đọc PDF lớp chữ qua docPdf/pdftotext và gắn đúng trang_pdf + sha256_pdf', () => {
  const tmp = makeTmp();
  try {
    const slug = '101-2024-tt-btc';
    const pdfRel = `raw/download/${slug}.pdf`;
    mkdirSync(join(tmp, 'raw', 'download'), { recursive: true });
    const pdfBytes = Buffer.from('%PDF-1.4 text layer binary test content');
    writeFileSync(join(tmp, pdfRel), pdfBytes);
    const expectedSha = createHash('sha256').update(pdfBytes).digest('hex');

    writeDocYaml(tmp, slug, {
      so_hieu: '101/2024/TT-BTC',
      loai: 'THONG_TU',
      tinh_trang: 'CON_HIEU_LUC',
      toan_van: pdfRel,
    });

    const pdfText = [
      'CÔNG BÁO/Số 12/Ngày 05-01-2024\n1\nĐiều 1. Phạm vi điều chỉnh Thông tư này hướng dẫn việc khai hải quan điện tử và kiểm tra sau thông quan tại trụ sở người khai hải quan.',
      'Điều 2. Đối tượng áp dụng bao gồm cơ quan hải quan các cấp, công chức hải quan, người khai hải quan và tổ chức cá nhân liên quan.',
    ].join('\f');
    const mockPdf = () => pdfText;

    const so = napSo(tmp);
    const tvList = layDanhSachToanVan(so.vanBan[0], tmp);
    assert.equal(tvList.length, 1);

    const res = trichDieuKhoanChoVanBan(so.vanBan[0], {
      root: tmp,
      coPdftotext: true,
      docPdf: mockPdf,
    });
    assert.equal(res.status, 'DA_TRICH');
    assert.equal(res.loai_nguon, 'pdf');
    assert.equal(res.dieu_khoan[0].trang_pdf, 1);
    assert.equal(res.dieu_khoan[1].trang_pdf, 2);
    assert.equal(res.dieu_khoan[0].sha256_pdf, expectedSha);

    const kt = kiemTraDieuKhoan(napSo(tmp), { root: tmp, docPdf: mockPdf });
    assert.equal(kt.loi.length, 0, `kiemTraDieuKhoan cho PDF phải 0 lỗi: ${JSON.stringify(kt.loi)}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// 7. DOCX qua unzip word/document.xml -> KHÔNG gắn trang_pdf và KHÔNG gắn sha256_pdf
test('Đọc DOCX thật qua unzip word/document.xml và không gắn trang_pdf/sha256_pdf', () => {
  const xmlSample = '<w:document><w:body><w:p><w:r><w:t>Điều 1. &amp; Điều chỉnh &lt;mẫu&gt;</w:t></w:r></w:p></w:body></w:document>';
  assert.equal(trichDoanTuDocxXml(xmlSample), 'Điều 1. & Điều chỉnh <mẫu>');

  const tmp = makeTmp();
  try {
    const slug = '102-2024-qd-ttg';
    const docxRel = `raw/download/${slug}.docx`;
    const xml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>',
      '<w:p><w:r><w:t>Điều 1. Phạm vi áp dụng Quyết định quy định cơ chế phối hợp kiểm tra chuyên ngành tại cửa khẩu đối với hàng hóa xuất khẩu, nhập khẩu.</w:t></w:r></w:p>',
      '<w:p><w:r><w:t>Điều 2. Hiệu lực thi hành Quyết định này có hiệu lực từ ngày ký ban hành và thay thế các quy định trước đây trái với Quyết định này.</w:t></w:r></w:p>',
      '</w:body></w:document>',
    ].join('');
    makeZipDocx(join(tmp, docxRel), xml);

    writeDocYaml(tmp, slug, {
      so_hieu: '102/2024/QĐ-TTg',
      loai: 'QUYET_DINH',
      tinh_trang: 'CON_HIEU_LUC',
      toan_van: docxRel,
    });

    const so = napSo(tmp);
    const res = trichDieuKhoanChoVanBan(so.vanBan[0], { root: tmp });
    assert.equal(res.status, 'DA_TRICH');
    assert.equal(res.loai_nguon, 'docx');
    assert.equal(res.so_dieu_khoan, 2);
    assert.equal(res.dieu_khoan[0].trang_pdf, undefined);
    assert.equal(res.dieu_khoan[0].sha256_pdf, undefined);

    const kt = kiemTraDieuKhoan(napSo(tmp), { root: tmp });
    assert.equal(kt.loi.length, 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// 8. Văn bản không có cấu trúc Điều N (QCVN/Công văn) -> KHONG_CO_CAU_TRUC_DIEU, không sửa YAML
test('QCVN hoặc Công văn không có cấu trúc Điều N trả KHONG_CO_CAU_TRUC_DIEU và không bịa dữ liệu', () => {
  const tmp = makeTmp();
  try {
    const slug = '1234-tchq-txnk';
    const txtRel = `raw/ocr/${slug}.ocr.txt`;
    mkdirSync(join(tmp, 'raw', 'ocr'), { recursive: true });
    writeFileSync(
      join(tmp, txtRel),
      'TỔNG CỤC HẢI QUAN\nSố: 1234/TCHQ-TXNK\nV/v hướng dẫn phân loại hàng hóa theo Danh mục AHTN.\nKính gửi: Cục Hải quan các tỉnh, thành phố.\n1. Về mã số HS đề nghị căn cứ Thông tư 31/2022/TT-BTC.',
      'utf8',
    );
    const yamlAbs = writeDocYaml(tmp, slug, {
      so_hieu: '1234/TCHQ-TXNK',
      loai: 'CONG_VAN',
      tinh_trang: 'CON_HIEU_LUC',
      toan_van: txtRel,
    });
    const before = readFileSync(yamlAbs, 'utf8');

    const so = napSo(tmp);
    const res = trichDieuKhoanChoVanBan(so.vanBan[0], { root: tmp });
    assert.equal(res.status, 'KHONG_CO_CAU_TRUC_DIEU');
    assert.equal(res.code, 'KHONG_CO_CAU_TRUC_DIEU');
    assert.equal(readFileSync(yamlAbs, 'utf8'), before, 'YAML không được sửa khi không có cấu trúc Điều N');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// 9. --dry-run, --force, và --all-ready lọc đúng HET_HIEU_LUC / TB_TCHQ / PDF scan
test('chayTrichDieuKhoan hỗ trợ --dry-run, --force và lọc --all-ready đúng phạm vi', () => {
  const tmp = makeTmp();
  try {
    mkdirSync(join(tmp, 'raw', 'ocr'), { recursive: true });
    mkdirSync(join(tmp, 'raw', 'download'), { recursive: true });

    writeFileSync(
      join(tmp, 'raw', 'ocr', 'ready-1.ocr.txt'),
      'Điều 1. Phạm vi điều chỉnh của văn bản pháp quy quy định trách nhiệm kiểm tra và giải quyết thủ tục thông quan điện tử hàng hóa xuất khẩu.',
      'utf8',
    );
    writeFileSync(
      join(tmp, 'raw', 'ocr', 'ready-existing.ocr.txt'),
      'Điều 1. Phạm vi mới cập nhật quy định chi tiết chế độ kiểm tra sau thông quan tại trụ sở doanh nghiệp chế xuất khu phi thuế quan.',
      'utf8',
    );
    writeFileSync(
      join(tmp, 'raw', 'ocr', 'expired-1.ocr.txt'),
      'Điều 1. Quy định hết hiệu lực đã bị thay thế.',
      'utf8',
    );
    writeFileSync(join(tmp, 'raw', 'download', 'scan-only.pdf'), '%PDF-1.4 scan only', 'utf8');

    const yamlReady1 = writeDocYaml(tmp, 'ready-1', {
      so_hieu: '01/2025/TT-BTC',
      loai: 'THONG_TU',
      tinh_trang: 'CON_HIEU_LUC',
      toan_van: 'raw/ocr/ready-1.ocr.txt',
    });
    const beforeReady1 = readFileSync(yamlReady1, 'utf8');

    writeDocYaml(tmp, 'ready-existing', {
      so_hieu: '02/2025/TT-BTC',
      loai: 'THONG_TU',
      tinh_trang: 'CON_HIEU_LUC',
      toan_van: 'raw/ocr/ready-existing.ocr.txt',
      xac_minh: {
        dieu_khoan: [{ dieu: 1, noi_dung: 'Điều cũ giữ nguyên nếu không có --force.' }],
      },
    });
    writeDocYaml(tmp, 'expired-1', {
      so_hieu: '03/2010/TT-BTC',
      loai: 'THONG_TU',
      tinh_trang: 'HET_HIEU_LUC',
      toan_van: 'raw/ocr/expired-1.ocr.txt',
    });
    writeDocYaml(tmp, 'scan-only', {
      so_hieu: '04/2025/TT-BTC',
      loai: 'THONG_TU',
      tinh_trang: 'CON_HIEU_LUC',
      toan_van: 'raw/download/scan-only.pdf',
    });

    const mockPdf = () => 'Ký bởi: Bộ Tài chính';

    const dryRes = chayTrichDieuKhoan({
      root: tmp,
      allReady: true,
      dryRun: true,
      coPdftotext: true,
      docPdf: mockPdf,
    });
    assert.equal(dryRes.tong_xet, 2, 'Chỉ xét ready-1 và scan-only (bỏ qua expired-1 và ready-existing)');
    assert.equal(dryRes.da_trich, 1);
    assert.equal(dryRes.can_ocr, 1);
    assert.equal(readFileSync(yamlReady1, 'utf8'), beforeReady1, '--dry-run không được ghi đĩa');

    const runRes = chayTrichDieuKhoan({
      root: tmp,
      slugs: ['ready-existing', 'missing-slug'],
      force: true,
      coPdftotext: true,
      docPdf: mockPdf,
    });
    assert.equal(runRes.da_trich, 1);
    assert.equal(runRes.loi, 1);
    assert.equal(runRes.ket_qua.find((r) => r.slug === 'missing-slug').status, 'KHONG_TIM_THAY_VAN_BAN');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// 10. Kiểm tra CLI --help chạy sạch
test('CLI --help trả mã 0 và hiển thị cú pháp đầy đủ', () => {
  const cli = spawnSync(process.execPath, ['tools/trich-dieu-khoan.mjs', '--help'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.equal(cli.status, 0);
  assert.ok(cli.stderr.includes('--all-ready') && cli.stderr.includes('--max-clauses'));
});

// 11. Hỗ trợ dòng mở đầu chỉ có `Điều 1`, ký tự `Ð` (U+00D0), lời mở đầu `... như sau:` và tệp `.doc` (mock docDoc)
test('phanTichCacKhoiDieu & .doc hỗ trợ Ðiều, lời mở đầu như sau: và trích không cần trang_pdf', () => {
  const tmp = makeTmp();
  try {
    const blocks = phanTichCacKhoiDieu([
      [
        'Bộ trưởng ban hành Thông tư như sau:',
        'Điều 1. Sửa đổi quy định về thủ tục khai báo hải quan điện tử đối với hàng hóa xuất khẩu.',
        'Điều 2',
        'Sửa đổi khoản 3 Điều 5 về kiểm tra thực tế hàng hóa tại cửa khẩu quốc tế.',
      ].join('\n'),
    ]);
    assert.deepEqual(blocks.map((b) => b.dieu), [1, 2]);

    const docPath = join(tmp, 'raw', 'luat-doc.doc');
    mkdirSync(join(tmp, 'raw'), { recursive: true });
    writeFileSync(docPath, Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 1, 2, 3]));
    writeDocYaml(tmp, 'luat-doc', {
      so_hieu: '99/2010/QH12',
      loai: 'LUAT',
      tinh_trang: 'CON_HIEU_LUC',
      toan_van: 'raw/luat-doc.doc',
    });
    const res = chayTrichDieuKhoan({
      root: tmp,
      slugs: ['luat-doc'],
      docDoc: () => 'Ðiều 1. Phạm vi điều chỉnh của Luật đối với tổ chức, cá nhân sản xuất kinh doanh hàng hóa.\u2028Điều 2. Đối tượng áp dụng tại Việt Nam cho doanh nghiệp xuất nhập khẩu.',
    });
    assert.equal(res.da_trich, 1);
    const kq = res.ket_qua[0];
    assert.equal(kq.loai_nguon, 'doc');
    assert.equal(kq.dieu_khoan.length, 2);
    assert.equal(kq.dieu_khoan[0].trang_pdf, undefined);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// 12. Hồi quy lỗi (a) `như sau:` không nuốt Điều N+1 khi đã đóng ngoặc ” hoặc liệt kê a), b) bình thường;
//     và lỗi (b) hỗ trợ số chú thích chân trang VBHN dính liền sau số Điều khi dieuNum === currentActiveDieu + 1.
test('phanTichCacKhoiDieu không nuốt Điều N+1 sau như sau: và hỗ trợ chú thích VBHN Điều X.Y', () => {
  // (a1) Trích dẫn ngắn sau `như sau:` đã đóng ngoặc `”`, liền kề trong 2 dòng bởi `Điều 2.`
  const closedQuoteBlocks = phanTichCacKhoiDieu([
    [
      'Điều 1. Sửa đổi, bổ sung một số điều của Nghị định về kiểm tra chuyên ngành',
      '1. Sửa đổi Điều 14 như sau:',
      '“Điều 14. Hàng hóa nhập khẩu thuộc diện kiểm tra chất lượng phải công bố hợp quy.”',
      'Điều 2. Hiệu lực thi hành',
      'Nghị định này có hiệu lực thi hành kể từ ngày 01 tháng 01 năm 2026 trên phạm vi toàn quốc.',
    ].join('\n'),
  ]);
  assert.deepEqual(closedQuoteBlocks.map((b) => b.dieu), [1, 2], 'Phải tách được Điều 2 sau khi ngoặc ” đã đóng');

  // (a2) `như sau:` dẫn vào các điểm a), b) bình thường không có ngoặc kép (như Điều 50 -> Điều 51 Luật 02/2011/QH13)
  const listBlocks = phanTichCacKhoiDieu([
    [
      'Điều 50. Thời hạn thụ lý và giải quyết khiếu nại',
      'Thời hạn thụ lý và giải quyết khiếu nại lần đầu, lần hai như sau:',
      'a) Trong thời hạn 10 ngày phải thụ lý để giải quyết và thông báo bằng văn bản cho người khiếu nại;',
      'b) Thời hạn giải quyết không quá 30 ngày kể từ ngày thụ lý, trường hợp phức tạp không quá 45 ngày.',
      'Điều 51. Thẩm quyền giải quyết khiếu nại',
      '1. Người đứng đầu cơ quan có thẩm quyền quản lý cán bộ, công chức giải quyết khiếu nại lần đầu.',
    ].join('\n'),
  ]);
  assert.deepEqual(listBlocks.map((b) => b.dieu), [50, 51], 'Không được nuốt Điều 51 sau liệt kê như sau:');

  // (a3) Dòng ngay sau `như sau:` không ngoặc kép nhưng `dieuNum !== currentActiveDieu + 1` vẫn phải bị chặn
  const unquotedNestedBlocks = phanTichCacKhoiDieu([
    [
      'Điều 1. Sửa đổi quy định tại Điều 16 của Nghị định gốc về thủ tục hải quan điện tử',
      '1. Điều 16 được sửa đổi, bổ sung như sau:',
      'Điều 16. Hồ sơ hải quan khi làm thủ tục hải quan điện tử đối với hàng hóa xuất khẩu, nhập khẩu.',
      'Điều 2. Hiệu lực thi hành và tổ chức thực hiện quy định thống nhất từ ngày 01 tháng 03 năm 2026.',
    ].join('\n'),
  ]);
  assert.deepEqual(unquotedNestedBlocks.map((b) => b.dieu), [1, 2], 'Phải chặn Điều 16 lồng và vẫn giữ Điều 2');

  // (b) Chú thích chân trang VBHN dính liền sau số Điều khi `dieuNum === currentActiveDieu + 1`
  const vbhnBlocks = phanTichCacKhoiDieu([
    [
      'Điều 8. Chính sách của Nhà nước về phát triển công nghiệp dược',
      'Nhà nước ưu tiên nghiên cứu, chuyển giao công nghệ sản xuất nguyên liệu làm thuốc trong nước.',
      'Điều 9.29 (được bãi bỏ)',
      'Điều 10. Trách nhiệm trong phát triển công nghiệp dược của Bộ Y tế',
      '1. Bộ Y tế chủ trì phối hợp với bộ, cơ quan ngang bộ xây dựng chiến lược phát triển công nghiệp dược.',
      'Điều 6.2 Thỏa thuận Paris về trao đổi kết quả giảm nhẹ phát thải khí nhà kính không phải tiêu đề điều mới.',
      'Điều 11.31 Quy định chuyển tiếp đối với chứng chỉ hành nghề dược đã cấp trước ngày Luật có hiệu lực',
      'Người đã được cấp chứng chỉ hành nghề dược trước ngày Luật có hiệu lực được tiếp tục sử dụng.',
    ].join('\n'),
  ]);
  assert.deepEqual(
    vbhnBlocks.map((b) => b.dieu),
    [8, 10, 11],
    'Phải bỏ qua Điều 9.29 (<40 ký tự) không làm bẩn Điều 8, bỏ qua Điều 6.2 không tuần tự, và giữ Điều 10, 11.31',
  );
  assert.ok(!vbhnBlocks[0].segments[0].text.includes('Điều 9.29'), 'Điều 9.29 không được dính vào cuối Điều 8');
});

test('docMotTep loại bỏ khối metadata vietlaw và INCLUDEPICTURE ở tệp .doc/.txt', () => {
  const sampleDoc = [
    'Điều 3. Luật này có hiệu lực thi hành từ ngày 01 tháng 6 năm 2006.',
    'Tên văn bản : Luật sửa đổi, bổ sung một số điều của Luật Khiếu nại, tố cáo',
    'Loại văn bản : Luật',
    'Số hiệu : 58/2005/QH11',
    'INCLUDEPICTURE "http://vietlaw.gov.vn/LAWNET/images/delete.gif" \\* MERGEFORMATINET',
  ].join('\n');
  const outDoc = docMotTep(
    { ext: '.doc', abs: '/tmp/fake-58-2005.doc', rel: 'raw/fake-58-2005.doc', isOcrTxt: false },
    { docDoc: () => sampleDoc },
  );
  assert.equal(outDoc.ok, true);
  assert.ok(outDoc.raw.includes('Điều 3. Luật này có hiệu lực'));
  assert.ok(!outDoc.raw.includes('INCLUDEPICTURE'), 'Không được còn INCLUDEPICTURE trong .doc');
  assert.ok(!outDoc.raw.includes('Tên văn bản :'), 'Không được còn metadata vietlaw trong .doc');
});

test('phanTichCacKhoiDieu chống rò quote OCR mở đầu, bắt Điều N+1 sai dấu OCR và dừng trước Nơi nhận / Phụ lục', () => {
  const blocks = phanTichCacKhoiDieu([
    [
      '“nh chuyển: Căn cứ Luật Quản lý thuế ngày 13 tháng 06 năm 2019;',
      'Chương I',
      'QUY ĐỊNH CHUNG',
      'Diéu 1. Pham vi diéu chinh quy định chi tiết về thủ tục khai thuế và hoàn thuế đối với hàng hóa xuất khẩu, nhập khẩu.',
      'Dieu 2. Đối tượng áp dụng bao gồm người nộp thuế, cơ quan hải quan và tổ chức có liên quan.',
      'Điệu 3, Hướng dẫn thời hạn nộp thuế đối với hàng hóa phải phân tích giám định trước khi thông quan.',
      '_Điều 4. Trình tự tiếp nhận hồ sơ hoàn thuế điện tử qua hệ thống xử lý dữ liệu của cơ quan hải quan.',
      'Nơi nhận:',
      '- Bộ Tài chính;',
      'Phụ lục I',
      'Mẫu số 01: Quyết định kiểm tra tại trụ sở',
      'Điều 1. Gia hạn thời hạn kiểm tra theo Quyết định số 01 không được lọt vào quy phạm chính.',
    ].join('\n'),
  ]);
  assert.deepEqual(
    blocks.map((b) => b.dieu),
    [1, 2, 3, 4],
    'Phải trích đủ Điều 1..4 dù rò dấu mở ngoặc & lỗi dấu OCR, và phải dừng trước Nơi nhận / Phụ lục',
  );
  assert.ok(!blocks.some((b) => b.segments.some((s) => s.text.includes('Gia hạn thời hạn kiểm tra'))));
});

test('phanTichCacKhoiDieu không cắt cụt khi Mục/Chương dẫn chiếu gãy dòng và dừng trước quốc hiệu QCVN đính kèm', () => {
  const blocks = phanTichCacKhoiDieu([
    [
      'Điều 1. Phạm vi điều chỉnh quy định quản lý chất lượng hàng hóa vật liệu xây dựng.',
      'Điều 2. Tổ chức đánh giá sự phù hợp thực hiện kiểm tra theo Chương IV',
      'Nghị định số 37/2026/NĐ-CP ngày 23 tháng 01 năm 2026 về quản lý chất lượng.',
      'Điều 3. Chỉ định tổ chức đánh giá sự phù hợp.',
      '1. Điều kiện, trình tự, thủ tục chỉ định thực hiện theo các Điều 73, 74, 75',
      'Mục 2 Chương VI Nghị định số 37/2026/NĐ-CP ngày 23 tháng 01 năm 2026.',
      '2. Danh sách tổ chức được đăng tải công khai theo quy định pháp luật.',
      'Điều 4. Hiệu lực thi hành và trách nhiệm của các cơ quan liên quan.',
      'Trong quá trình thực hiện nếu có vướng mắc phản ánh về Bộ.',
      'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
      'QCVN 01-112:2012/BNNPTNT',
      'Điều 1. Quy định kỹ thuật quy chuẩn kèm theo không được lọt vào Điều 4 Thông tư.',
    ].join('\n'),
  ]);
  assert.deepEqual(blocks.map((b) => b.dieu), [1, 2, 3, 4]);
  const d3Text = blocks[2].segments.map((s) => s.text).join('\n');
  assert.ok(d3Text.includes('Mục 2 Chương VI Nghị định số 37/2026/NĐ-CP'), 'Phải giữ nguyên dòng dẫn chiếu Mục 2 Chương VI');
  assert.ok(d3Text.includes('2. Danh sách tổ chức được đăng tải công khai'), 'Không được cắt cụt khoản 2 Điều 3');
  const d4Text = blocks[3].segments.map((s) => s.text).join('\n');
  assert.ok(!d4Text.includes('QCVN 01-112'), 'Phải dừng trước quốc hiệu QCVN đính kèm sau phần Điều');
});

test('phanTichCacKhoiDieu tách đủ cả Điều Quyết định và Điều Quy trình đính kèm (#1327), dừng trước Phụ lục', () => {
  const blocks = phanTichCacKhoiDieu([
    [
      'QUYẾT ĐỊNH:',
      'Điều 1. Ban hành kèm theo Quyết định này Quy trình xác định trước mã số hàng hóa XNK.',
      'Điều 2. Quyết định này có hiệu lực thi hành kể từ ngày 01 tháng 02 năm 2026.',
      'Điều 3. Thủ trưởng các đơn vị chịu trách nhiệm thi hành Quyết định này./.',
      'Nơi nhận:',
      '- Như Điều 3;',
      'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
      'QUY TRÌNH',
      '(Kèm theo Quyết định số 117/QĐ-CHQ ngày 20/01/2026)',
      'Chương I',
      'QUY ĐỊNH CHUNG',
      'Điều 1. Phạm vi điều chỉnh quy định trình tự xác định trước mã số hàng hóa xuất nhập khẩu.',
      'Điều 2. Nguyên tắc thực hiện áp dụng đúng danh mục hàng hóa và biểu thuế hiện hành.',
      'Điều 3. Tiếp nhận hồ sơ đề nghị xác định trước mã số hàng hóa theo quy định pháp luật.',
      'Điều 4. Trách nhiệm phối hợp xử lý vướng mắc theo bản chất hàng hóa tại đơn vị hải quan.',
      'Phụ lục I',
      'Mẫu số 01: Biểu mẫu kiểm tra nội bộ',
      'Điều 1. Nội dung mẫu trong Phụ lục không được lọt vào danh sách điều khoản Quy trình.',
    ].join('\n'),
  ]);
  assert.equal(blocks.length, 7);
  assert.deepEqual(
    blocks.map((b) => `${b.phan || 'qd'}:${b.dieu}`),
    ['qd:1', 'qd:2', 'qd:3', 'quy-trinh:1', 'quy-trinh:2', 'quy-trinh:3', 'quy-trinh:4'],
  );
  assert.ok(!blocks.some((b) => b.segments.some((s) => s.text.includes('Nội dung mẫu trong Phụ lục'))));

  const ocrPhuLucDamaged = phanTichCacKhoiDieu([
    [
      'QUYẾT ĐỊNH:',
      'Điều 1. Ban hành Quy trình kiểm tra xuất xứ hàng hóa.',
      'Nơi nhận:',
      'QUY TRÌNH',
      'Điều 1. Phạm vi điều chỉnh của quy trình.',
      'Điều 2. Trách nhiệm các đơn vị thực hiện đến hết quy trình.',
      '` lục I',
      'MẪU SỐ 01',
      '1. Thông báo kết quả.',
    ].join('\n'),
  ]);
  assert.deepEqual(
    ocrPhuLucDamaged.map((b) => `${b.phan || 'qd'}:${b.dieu}`),
    ['qd:1', 'quy-trinh:1', 'quy-trinh:2'],
    'Phải dừng quy trình khi gặp OCR hỏng "` lục I" / MẪU SỐ 01',
  );
  const d2Ocr = ocrPhuLucDamaged[2].segments.map((s) => s.text).join('\n');
  assert.ok(!d2Ocr.includes('lục I') && !d2Ocr.includes('MẪU SỐ 01'));
});

test('phanTichCacKhoiDieu không dừng sớm khi gặp Nơi nhận / TM. CHÍNH PHỦ nằm trong ngoặc kép của mẫu sửa đổi', () => {
  const blocks = phanTichCacKhoiDieu([
    [
      'Điều 1. Sửa đổi biểu mẫu đính kèm nghị định.',
      'Bãi bỏ Mẫu số 01 và thay bằng:',
      '“CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
      'Nơi nhận:',
      'TM. CHÍNH PHỦ',
      '- Lưu VT.”',
      'Điều 2. Hiệu lực thi hành Nghị định này có hiệu lực kể từ ngày ký ban hành áp dụng thống nhất.',
      'Điều 3. Trách nhiệm thi hành các Bộ trưởng và cơ quan có liên quan chịu trách nhiệm thi hành.',
      'Nơi nhận:',
      '- Như Điều 3;',
      'TM. CHÍNH PHỦ',
    ].join('\n'),
  ]);
  assert.deepEqual(
    blocks.map((b) => b.dieu),
    [1, 2, 3],
    'Phải trích đủ Điều 1, 2, 3 và không dừng ở Nơi nhận / TM. CHÍNH PHỦ trong dấu ngoặc kép',
  );
});

test('phanTichCacKhoiDieu không nuốt Phụ lục / Nơi nhận khi OCR sót ngoặc mở “ ở đầu Điều cuối hoặc giữa bài', () => {
  const blocks = phanTichCacKhoiDieu([
    [
      'Điều 1. Quy định chung với lỗi OCR “ sót ngoặc mở không có dấu đóng ở đoạn này.',
      'Nội dung quy định thủ tục thực hiện đầy đủ trên hệ thống.',
      'Điều 2. Hiệu lực thi hành kể từ ngày ký và các tổ chức liên quan chịu trách nhiệm.',
      '“Điều 3. Trách nhiệm thi hành của Bộ trưởng và Thủ trưởng cơ quan ngang bộ.',
      '` Nơi nhận:',
      '- Thủ tướng Chính phủ;',
      'KT. THỦ TƯỚNG',
      'PHỤ LỤC SỐ 01',
      'DANH MỤC HÀNG HÓA BÌNH ỔN GIÁ',
    ].join('\n'),
  ]);
  assert.deepEqual(blocks.map((b) => b.dieu), [1, 2, 3]);
  const d3 = blocks[2].segments.map((s) => s.text).join(' ');
  assert.ok(!d3.includes('Thủ tướng') && !d3.includes('PHỤ LỤC'), `Điều 3 bị rò đuôi: ${d3}`);

  const blocksAscii = phanTichCacKhoiDieu([
    [
      'Điều 1. Nội dung chính với lỗi OCR “ dư ngoặc mở trong thân điều luật.',
      'Các bộ ngành phối hợp triển khai thực hiện.',
      'Noi tp a TM. CHINH PHU',
      '- Lưu VT;',
      'Phu luc I',
      'CHI TIEU DANG KY THONG TIN',
    ].join('\n'),
  ]);
  assert.equal(blocksAscii.length, 1);
  const d1 = blocksAscii[0].segments.map((s) => s.text).join(' ');
  assert.ok(!d1.includes('CHINH PHU') && !d1.includes('Phu luc I'), `Rò TM/Phu luc: ${d1}`);

  const blocksSubArt = phanTichCacKhoiDieu([
    [
      'Điều 1. Sửa đổi quy định chung về khiếu nại và thẩm quyền giải quyết hành chính.',
      'Điều 2. Bổ sung Điều 3a vào sau Điều 3',
      '“Điều 3a. Vụ việc phức tạp được quy định cụ thể trong nghị định này để áp dụng thống nhất.',
      '1. Cơ quan chuyên môn có trách nhiệm phối hợp giải quyết.”',
      'Điều 3. Hiệu lực thi hành kể từ ngày ký ban hành trên phạm vi cả nước.',
    ].join('\n'),
  ]);
  assert.deepEqual(blocksSubArt.map((b) => b.dieu), [1, 2, 3], 'Không được bỏ sót Điều 2 khi “Điều 3a mở ngoặc đứng liền sau');
});

test('phanTichCacKhoiDieu không dừng nhầm khi "Phụ lục III.1 kèm theo..." xuống dòng giữa Điều', () => {
  const blocks = phanTichCacKhoiDieu([
    [
      'Điều 15. Danh mục các chất được kiểm soát',
      '1. Danh mục các chất được kiểm soát cấm sản xuất, nhập khẩu được quy định tại',
      'Phụ lục III.1 kèm theo Thông tư này.',
      '2. Danh mục chất làm suy giảm tầng ô-dôn được quy định tại',
      'Phụ lục III.2 kèm theo Thông tư này.',
      'Điều 16. Hướng dẫn sử dụng các chất được kiểm soát',
      '1. Tổ chức tuân thủ biện pháp quản lý quy định tại Điều này.',
      'Điều 17. Hiệu lực thi hành kể từ ngày 07 tháng 01 năm 2022.',
      'Nơi nhận:',
      '- Lưu VT.',
      'PHỤ LỤC III.1',
      'DANH MỤC CÁC CHẤT CẤM',
    ].join('\n'),
  ]);
  assert.deepEqual(
    blocks.map((b) => b.dieu),
    [15, 16, 17],
    'Phải đi hết tới Điều 17, chỉ dừng khi gặp Nơi nhận hoặc tiêu đề PHỤ LỤC III.1',
  );
  const d15 = blocks[0].segments.map((s) => s.text).join(' ');
  assert.ok(d15.includes('Phụ lục III.2'), 'Điều 15 phải giữ đủ khoản 1 và khoản 2');
});

test('phanTichCacKhoiDieu tách số mũ chú thích VBHN dính vào tiêu đề Điều (Điều 919. và Điều 10.20)', () => {
  const blocks = phanTichCacKhoiDieu([
    [
      'Điều 8. Đăng ký lưu hành thuốc thú y đối với trường hợp thẩm định hồ sơ lần đầu tại Cục.',
      'Điều 919. Cấp lại giấy chứng nhận lưu hành thuốc thú y',
      '1. Cơ sở nộp hồ sơ đề nghị cấp lại giấy chứng nhận lưu hành theo quy định hiện hành.',
      '2. Trong thời hạn 05 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ, cơ quan chuyên môn cấp lại.',
      'Điều 10.20 Gia hạn giấy chứng nhận lưu hành thuốc thú y',
      '1. Trước khi giấy chứng nhận lưu hành hết hạn 03 tháng, cơ sở phải nộp hồ sơ đề nghị gia hạn.',
      'Điều 11. Các trường hợp thuốc thú y miễn khảo nghiệm theo quy định của Luật Thú y.',
    ].join('\n'),
  ]);
  assert.deepEqual(
    blocks.map((b) => b.dieu),
    [8, 9, 10, 11],
    'Phải tách được Điều 919. -> Điều 9 và không làm rơi Điều 10.20 kế tiếp',
  );
  const d9 = blocks[1].segments.map((s) => s.text).join(' ');
  const d10 = blocks[2].segments.map((s) => s.text).join(' ');
  assert.ok(d9.includes('Cấp lại giấy chứng nhận lưu hành thuốc thú y') && !d9.includes('Gia hạn giấy chứng nhận'));
  assert.ok(d10.includes('Gia hạn giấy chứng nhận lưu hành thuốc thú y'));
});

console.log(`\nHoàn tất: ${passed}/${total} bài kiểm thử tools/trich-dieu-khoan.mjs PASS.`);

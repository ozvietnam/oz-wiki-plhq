// Kiểm thử đơn vị & đối chứng kho thật cho bộ bảng biểu OCR `tools/lib/bang-bieu-ocr.mjs` (Kit `oz-deep-research` PR #115)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { damBaoDistSanSang } from '../dam-bao-dist.mjs';
import { ROOT } from '../lib/registry.mjs';
import {
  BANG_BIEU_SCHEMA,
  auditLegalTableCells,
  cleanCellText,
  isValidCasMod10,
  mergeContinuedTablesAcrossPages,
  parseTableMarkupToGrid,
  scoreTableCellExtractionF1,
} from '../lib/bang-bieu-ocr.mjs';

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

// 1. OTSL (Granite Docling V2 / DocLang) & nhiều mã HS trong 1 ô
const otsl = `
  <ched/>STT<ched/>Tên hàng<lcel/><ched/>Mã HS<nl/>
  <fcel/>1<fcel/>Tro xỉ nhiệt điện<fcel/>Đốt than<fcel/>2620.99.90; 2621.90.90<nl/>
  <ucel/><fcel/>Tro bay bổ sung<ecel/><ucel/><nl/>
  <fcel/>2<fcel/>Thép ưu đãi đặc biệt<ecel/><fcel/>9811.00.10<nl/>
`;
const gridOtsl = parseTableMarkupToGrid(otsl);
const otslAudit = auditLegalTableCells(gridOtsl);
check('1. parseTableMarkupToGrid(OTSL) bung <lcel>/<ucel>/<ecel>, hỗ trợ đa mã HS & Chương 98 VN',
  BANG_BIEU_SCHEMA === 'bang-bieu-ocr@1.0.0'
  && gridOtsl.format === 'otsl'
  && gridOtsl.columnCount === 4
  && gridOtsl.headerRowCount === 1
  && gridOtsl.rows[2][0] === '1'
  && gridOtsl.rows[2][3] === '2620.99.90; 2621.90.90'
  && otslAudit.tier === 'TABLE_READY'
  && otslAudit.stats.validHsTokens === 5,
  JSON.stringify({ gridOtsl, otslAudit }));

// 2. HTML <table> (PaddleOCR-VL-1.8 / PP-StructureV3) colspan + rowspan + entity + NFD -> NFC
const nfdText = 'Bô\u0323t nhôm &amp; hợp chất';
const html = `
  <table>
    <tr><th rowspan="2">STT</th><th colspan="2">Hóa chất (NĐ 24/2026)</th><th>Mã CAS</th></tr>
    <tr><th>Tiếng Việt</th><th>Tiếng Anh</th><th>Số CAS</th></tr>
    <tr><td>21</td><td>${nfdText}</td><td>Aluminium<br/>powder</td><td>7429-90-5</td></tr>
  </table>
`;
const gridHtml = parseTableMarkupToGrid(html);
check('2. parseTableMarkupToGrid(HTML) bung colspan/rowspan & chuẩn hóa Unicode NFC',
  gridHtml.format === 'html'
  && gridHtml.headerRowCount === 2
  && gridHtml.columnCount === 4
  && gridHtml.rows[1][0] === 'STT'
  && gridHtml.rows[2][1] === 'Bột nhôm & hợp chất'
  && gridHtml.rows[2][1] === gridHtml.rows[2][1].normalize('NFC')
  && gridHtml.rows[2][2] === 'Aluminium\npowder'
  && gridHtml.rows[2][3] === '7429-90-5',
  JSON.stringify(gridHtml));

// 3. Nối bảng xuyên trang (tiêu đề lặp + không tiêu đề + không gộp nhầm bảng khác cấu trúc)
const p1 = parseTableMarkupToGrid(`
  <table>
    <tr><th>STT</th><th>Tên chất</th><th>Mã CAS</th><th>Mã HS</th></tr>
    <tr><td>134</td><td>Natri nitrat</td><td>7631-99-4</td><td>2834.21.00</td></tr>
  </table>
`);
const p2Rep = parseTableMarkupToGrid(`
  <table>
    <tr><th>STT</th><th>Tên chất</th><th>Mã CAS</th><th>Mã HS</th></tr>
    <tr><td>135</td><td>Canxi clorat</td><td>10037-74-3</td><td>2829.19.00</td></tr>
  </table>
`);
const p3NoHdr = parseTableMarkupToGrid(`
  <table>
    <tr><td>136</td><td>Kali clorat</td><td>3811-04-9</td><td>2829.19.00</td></tr>
  </table>
`);
const p4Other = parseTableMarkupToGrid(`
  <table>
    <tr><th>Nhóm</th><th>Ghi chú</th></tr>
    <tr><td>A</td><td>Bảng khác số cột</td></tr>
  </table>
`);
const merged = mergeContinuedTablesAcrossPages([
  { page: 3, ...p3NoHdr },
  { page: 1, ...p1 },
  { page: 2, ...p2Rep },
  { page: 4, ...p4Other },
]);
const mergedAudit = auditLegalTableCells(merged[0]);
check('3. mergeContinuedTablesAcrossPages nối đúng p1+p2+p3 bỏ tiêu đề lặp, giữ bảng p4 tách biệt & bắt CAS_MOD10_ERROR',
  merged.length === 2
  && merged[0].sourcePages.join(',') === '1,2,3'
  && merged[0].rows.length === 4
  && merged[1].sourcePages.join(',') === '4'
  && mergedAudit.ok === false
  && mergedAudit.tier === 'TABLE_QUARANTINE'
  && mergedAudit.stats.validCasTokens === 2
  && mergedAudit.stats.invalidCasTokens === 1
  && mergedAudit.issues[0].code === 'CAS_MOD10_ERROR'
  && mergedAudit.issues[0].value === '10037-74-3',
  JSON.stringify({ merged, mergedAudit }));

// 4. Bắt lỗi gãy cột (COLUMN_COUNT_MISMATCH) & Chương ngoài 01..98 (OUT_OF_RANGE_HS_CHAPTER)
const badStructAudit = auditLegalTableCells({
  columnCount: 3,
  headerRowCount: 1,
  rows: [
    ['STT', 'Hàng hóa', 'HS'],
    ['1', 'Hợp lệ', '9901.00.00'],
    ['2', 'Thiếu cột'],
  ],
});
check('4. auditLegalTableCells bắt gãy cột (COLUMN_COUNT_MISMATCH) và chương ngoài 01..98 (OUT_OF_RANGE_HS_CHAPTER)',
  !badStructAudit.ok
  && badStructAudit.tier === 'TABLE_QUARANTINE'
  && badStructAudit.issues.some((x) => x.code === 'OUT_OF_RANGE_HS_CHAPTER' && x.value === '9901.00.00')
  && badStructAudit.issues.some((x) => x.code === 'COLUMN_COUNT_MISMATCH' && x.row === 2),
  JSON.stringify(badStructAudit));

// 5. Chấm Cell F1 & hàm cleanCellText
const scorePerfect = scoreTableCellExtractionF1(p1.rows, parseTableMarkupToGrid(`
  <table>
    <tr><th>  STT </th><th>Tên\u00a0chất</th><th>Mã CAS</th><th>Mã HS</th></tr>
    <tr><td>134</td><td>Natri   nitrat</td><td>7631-99-4</td><td>2834.21.00</td></tr>
  </table>
`).rows);
const scoreHalf = scoreTableCellExtractionF1([['a', 'x']], [['a', 'y']]);
check('5. scoreTableCellExtractionF1 tính chính xác F1=1.0 và F1=0.5, shapeMatch chuẩn',
  scorePerfect.f1 === 1 && scorePerfect.shapeMatch === true
  && scoreHalf.f1 === 0.5 && cleanCellText('a &lt;b&gt; &#x2013; c') === 'a <b> – c',
  JSON.stringify({ scorePerfect, scoreHalf }));

// 6. Đo thật (DA_DO) trên 1.258 mã CAS trong dist/cas-index.json của kho thật
const casPath = join(ROOT, 'dist', 'cas-index.json');
if (!existsSync(casPath)) damBaoDistSanSang({ root: ROOT });
const casIdx = JSON.parse(readFileSync(casPath, 'utf8'));
const casKeys = Object.keys(casIdx.theo_cas || {});
const casInvalid = casKeys.filter((k) => !isValidCasMod10(k));
check(`6. Đo thực nghiệm trên ${casKeys.length} mã CAS thật của dist/cas-index.json (đúng=${casKeys.length - casInvalid.length}, bắt chuẩn 3 lỗi in Công báo 77)`,
  casKeys.length === 1258
  && casInvalid.length === 3
  && casInvalid.includes('10037-74-3')
  && casInvalid.includes('7746-08-4')
  && casInvalid.includes('10118-77-6'),
  JSON.stringify({ total: casKeys.length, casInvalid }));

console.log(`\nKết quả test-bang-bieu-ocr: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);

#!/usr/bin/env node
// Bộ chuẩn hóa & kiểm định phiếu đăng ký việc GPU `.131` (`#68+`) cho `oz-wiki-plhq`
// theo 10 điều kiện bắt buộc (`dieu-hanh/chuan-mau-viec-gpu-dem-va-phan-bo-nguon-luc.md`):
// - Cấm lọt tên phần cứng/mô hình/kỹ thuật vào `--mo-ta-ceo` (20–220 ký tự đời thường)
// - `--bo-thi-mat` phải nêu đúng hậu quả nghiệp vụ thật (cấm câu kỹ thuật kiểu "Không dữ liệu khách")
// - Bắt buộc có `--vao`, `--ket-qua`, cổng tự chấm `--tong-hop`, đọc `OZ_GPU_URL`/`OZ_GPU_MODEL`/`OZ_GPU_KET_QUA`
//
//   node tools/tao-phieu-gpu-viec.mjs [--kiem-tra] [--cli] [--json] [--slug <ten>]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { kiemTraVeSinhPromptSoat16g } from './soat-nghi-dinh-va-tac-dong-gpu.mjs';

export const CHU_SO_HUU = 'oz-wiki-plhq';
export const GOC_THU_MUC_GPU = `/home/oz/gpu-viec/${CHU_SO_HUU}`;
export const TRAN_KY_TU_LENH = 600;

export const MO_HINH_THEO_LAN = {
  '16g': new Set([
    'qwen3.5:9b',
    'bge-m3:latest',
    'nomic-embed-text-v2-moe:latest',
    'qwen3-embedding:0.6b',
  ]),
  '72g': new Set([
    'gemma4:31b',
    'qwen4:35b-a3b',
    'qwen3.8:27b',
    'qwen3.8:27b-q8_0',
    'granite4.2:30b',
    'glm-4.7-flash:latest',
    'phi4:14b',
  ]),
};

const RE_TU_CAM_MO_TA_CEO = /(?:\b(?:card|gb|vram|5060|rtx|16g|72g|gpu|gemma|qwen|bge|nomic|ollama|9router|jsonl|node|git|npm|cal|sha-256|adr-\d+|plhq-\d+|pr)\b|\.(?:mjs|jsonl?|md)\b|--[a-z-]+|\d+b\b)/i;
const RE_NE_TRA_LOI_BO_THI_MAT = /(?:không\s+(?:có\s+)?dữ\s+liệu\s+khách|khong\s+du\s+lieu\s+khach|zero\s*pii|chỉ\s+đọc\s+công\s+khai|không\s+chạm)/iu;
const RE_CONG_OLLAMA_THANG_VA_IP = /(?:192\.168\.\d+\.\d+|(?:localhost|127\.0\.0\.1):(?:11434|11436|1234))/;

export const LOAI_VIEC_HOP_LE = new Set(['tai-san', 'kiem', 'do']);

const CLONE_TINH_GON = '[ -d repo/.git ] || git clone --depth 1 --filter=blob:none --sparse https://github.com/ozvietnam/oz-wiki-plhq.git repo; [ -d repo/tools ] || git -C repo sparse-checkout set --no-cone "/*" "!/raw/" "!/dist/" "!/bao-cao/"; [ -d repo/node_modules ] || npm --prefix repo ci --omit=dev --ignore-scripts;';

export const RE_DAT_KHI = /^([A-Za-z_][\w.]*)>=(\d{1,3}(?:\.\d+)?)%?$/;

export function hopLeDatKhi(datKhi) {
  const m = String(datKhi || '').trim().match(RE_DAT_KHI);
  if (!m) return false;
  const nguong = Number(m[2]);
  return Number.isFinite(nguong) && nguong > 0 && nguong <= 100;
}

function taoPhieu({
  ten,
  lan,
  moHinh,
  luong = 1,
  uocPhut,
  chiDem,
  loai = null,
  taiSanVao = null,
  datKhi = null,
  scriptLenh,
  docKetQua,
  boThiMat,
  moTaCeo,
}) {
  const thuMuc = `${GOC_THU_MUC_GPU}/${ten}`;
  const vao = `${thuMuc}/vao.jsonl`;
  return {
    ten,
    chu: CHU_SO_HUU,
    lan,
    moHinh,
    luong,
    uocPhut,
    chiDem: Boolean(chiDem),
    khungGio: chiDem ? 'dem' : '',
    ...(loai ? { loai } : {}),
    ...(taiSanVao ? { taiSanVao } : {}),
    ...(datKhi ? { datKhi } : {}),
    thuMuc,
    vao,
    ketQua: 'ket-qua.jsonl',
    lenh: `${CLONE_TINH_GON} ${scriptLenh}`,
    docKetQua,
    boThiMat,
    moTaCeo,
  };
}

/** Danh sách 5 phiếu mẫu chuẩn `#68+` (0 từ kỹ thuật ở `--mo-ta-ceo`, hậu quả thật ở `--bo-thi-mat`, đủ `--vao` & `--tong-hop`). */
export const DANH_SACH_PHIEU_68_TRO_DI = [
  taoPhieu({
    ten: 'kiem-wiki-nguon-a-16g-v2',
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 60,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=90',
    scriptLenh: 'node repo/tools/kiem-wiki-nguon-a-gpu.mjs --limit 0 --resume --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/kiem-wiki-nguon-a-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/kiem-wiki-nguon-a-16g-v2/ket-qua.jsonl; đạt 6/6 ca bẫy & 0 trùng để đối chiếu với bản kiểm chéo thứ hai trước khi mở PR sửa wiki.',
    boThiMat: 'Trang tóm tắt wiki có thể giữ nhầm hiệu lực cũ, sai thời hạn hoặc sai số hiệu làm khách tra cứu hiểu nhầm quy định hải quan.',
    moTaCeo: 'Đối chiếu toàn bộ 726 bài wiki với nguyên văn luật gốc để phát hiện sớm nội dung sai lệch hoặc lỗi thời.',
  }),
  taoPhieu({
    ten: 'nhung-bit768-gia-tang-16g',
    lan: '16g',
    moHinh: 'nomic-embed-text-v2-moe:latest',
    luong: 1,
    uocPhut: 25,
    chiDem: false,
    loai: 'tai-san',
    taiSanVao: 'Cập nhật data/embed-bit768/plhq-bit768.bin và .meta.json qua PR vào kho oz-wiki-plhq',
    scriptLenh: 'node repo/tools/nhung-bit768.mjs --gia-tang --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/nhung-bit768.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq thu hoạch plhq-bit768.bin và plhq-bit768.meta.json tại /home/oz/gpu-viec/oz-wiki-plhq/nhung-bit768-gia-tang-16g/repo/data/embed-bit768/ khi --tong-hop đạt 0 lỗi; chạy recall eval:retrieval rồi mở PR.',
    boThiMat: 'Văn bản mới nạp và điều khoản sửa đổi không được lập chỉ mục nghĩa, làm câu hỏi thực tế của khách bị tìm sót.',
    moTaCeo: 'Cập nhật bộ tìm kiếm theo ý nghĩa cho các điều luật và bài viết mới vừa bổ sung vào kho tri thức.',
  }),
  taoPhieu({
    ten: 'a1-ngu-mo-pha-2-con-10vb-v2',
    lan: '72g',
    moHinh: 'gemma4:31b',
    luong: 1,
    uocPhut: 30,
    chiDem: true,
    loai: 'tai-san',
    taiSanVao: 'Nạp 10 tệp .dream.json vào data/dream-de-xuat/ qua PR trên kho oz-wiki-plhq',
    scriptLenh: 'node repo/tools/chay-ngu-mo-pha-2.mjs --limit 0 --resume --model-soat qwen4:35b-a3b --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/chay-ngu-mo-pha-2.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq thu hoạch 10 tệp .dream.json tại /home/oz/gpu-viec/oz-wiki-plhq/a1-ngu-mo-pha-2-con-10vb-v2/repo/data/dream-de-xuat/ khi đạt 0 trùng & npm test xanh rồi mở PR.',
    boThiMat: 'Mười văn bản quy phạm còn hiệu lực vẫn thiếu hồ sơ tóm tắt có trích dẫn chuẩn khiến người dùng không tra nhanh được điều khoản gốc.',
    moTaCeo: 'Hoàn thiện hồ sơ tóm tắt có dẫn chứng nguyên văn cho 10 văn bản quy phạm còn hiệu lực bị sót từ lô trước.',
  }),
  taoPhieu({
    ten: 'a1-ngu-mo-pha-2-mo-rong-72g-v2',
    lan: '72g',
    moHinh: 'gemma4:31b',
    luong: 1,
    uocPhut: 45,
    chiDem: false,
    loai: 'tai-san',
    taiSanVao: 'Nạp 19 tệp .dream.json vào data/dream-de-xuat/ qua PR trên kho oz-wiki-plhq',
    scriptLenh: 'node repo/tools/chay-ngu-mo-pha-2.mjs --limit 0 --resume --mo-rong-wiki --model-soat qwen4:35b-a3b --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/chay-ngu-mo-pha-2.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq thu hoạch ~19 tệp .dream.json tại /home/oz/gpu-viec/oz-wiki-plhq/a1-ngu-mo-pha-2-mo-rong-72g-v2/repo/data/dream-de-xuat/ khi qua cổng kiểm byte & PROV-O rồi mở PR.',
    boThiMat: 'Các văn bản sắp có hiệu lực hoặc còn hiệu lực một phần chưa có hồ sơ dẫn hướng, dễ hụt thông tin chuyển tiếp cho doanh nghiệp.',
    moTaCeo: 'Lập trước hồ sơ tóm tắt cho 19 văn bản sắp có hiệu lực và văn bản còn hiệu lực một phần để phục vụ tra cứu.',
  }),
  taoPhieu({
    ten: 'kiem-wiki-nguon-a-72g-v2',
    lan: '72g',
    moHinh: 'gemma4:31b',
    luong: 1,
    uocPhut: 55,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=90',
    scriptLenh: 'node repo/tools/kiem-wiki-nguon-a-gpu.mjs --limit 0 --resume --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/kiem-wiki-nguon-a-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq thu hoạch /home/oz/gpu-viec/oz-wiki-plhq/kiem-wiki-nguon-a-72g-v2/ket-qua.jsonl; đạt 6/6 bẫy để đối chiếu đồng thuận hai vòng độc lập trước khi mở PR sửa wiki.',
    boThiMat: 'Chỉ rà một vòng có nguy cơ bỏ lọt câu chữ lệch nghĩa hoặc nhận định sai thời điểm áp dụng quy chuẩn mới.',
    moTaCeo: 'Kiểm chéo độc lập vòng hai toàn bộ 726 bài wiki với văn bản gốc để khóa chắc độ chính xác trước khi sửa bài.',
  }),
];

export const DANH_SACH_PHIEU_16G_DEM = [
  taoPhieu({
    ten: 'nhung-bit768-gia-tang-16g-v2',
    lan: '16g',
    moHinh: 'nomic-embed-text-v2-moe:latest',
    luong: 1,
    uocPhut: 25,
    chiDem: false,
    loai: 'tai-san',
    taiSanVao: 'Cập nhật data/embed-bit768/plhq-bit768.bin và .meta.json qua PR vào kho oz-wiki-plhq',
    scriptLenh: 'node repo/tools/nhung-bit768.mjs --gia-tang --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/nhung-bit768.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq thu hoạch plhq-bit768.bin và plhq-bit768.meta.json tại /home/oz/gpu-viec/oz-wiki-plhq/nhung-bit768-gia-tang-16g-v2/repo/data/embed-bit768/ khi đạt 0 lỗi rồi mở PR.',
    boThiMat: 'Các văn bản vừa bổ sung tuần này không được lập chỉ mục nghĩa khiến câu hỏi thực tế của doanh nghiệp bị tìm sót.',
    moTaCeo: 'Cập nhật bộ tìm kiếm theo ý nghĩa cho các văn bản quy phạm và điều khoản mới vừa bổ sung vào kho.',
  }),
  taoPhieu({
    ten: 'nhung-bit768-bge-m3-16g',
    lan: '16g',
    moHinh: 'bge-m3:latest',
    luong: 1,
    uocPhut: 60,
    chiDem: false,
    loai: 'do',
    scriptLenh: 'node repo/tools/nhung-bit768.mjs --khong-tien-to --batch-size 32 --out-dir "$PWD/out" --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/nhung-bit768.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đo recall tại /home/oz/gpu-viec/oz-wiki-plhq/nhung-bit768-bge-m3-16g/out/ để đánh giá nâng hạng theo docs/RADAR.md.',
    boThiMat: 'Không có số liệu đối chứng độ chính xác tìm kiếm đa ngữ nên dễ giữ mô hình kém nhạy với từ ngữ đời thường của người khai.',
    moTaCeo: 'Thử nghiệm lập chỉ mục tìm kiếm đa ngữ bộ luật hải quan bằng phương án mới để so sánh độ chính xác.',
  }),
  taoPhieu({
    ten: 'nhung-bit768-qwen3-16g',
    lan: '16g',
    moHinh: 'qwen3-embedding:0.6b',
    luong: 1,
    uocPhut: 50,
    chiDem: false,
    loai: 'do',
    scriptLenh: 'node repo/tools/nhung-bit768.mjs --khong-tien-to --batch-size 32 --out-dir "$PWD/out" --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/nhung-bit768.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đo recall tại /home/oz/gpu-viec/oz-wiki-plhq/nhung-bit768-qwen3-16g/out/ đối chiếu cùng bộ chuẩn câu hỏi nghiệp vụ.',
    boThiMat: 'Bỏ lỡ cơ hội so sánh tốc độ và độ trúng ngữ nghĩa gọn nhẹ hơn cho bản phát hành tra cứu ngoại tuyến.',
    moTaCeo: 'Đo thử nghiệm tốc độ và độ chính xác bộ lập chỉ mục tìm kiếm gọn nhẹ trên toàn bộ kho văn bản.',
  }),
  taoPhieu({
    ten: 'soat-sua-doi-va-tac-dong-16g-v3',
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 120,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=95',
    scriptLenh: 'node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --che-do quy-pham --resume --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/soat-sua-doi-va-tac-dong-16g-v3/ket-qua.jsonl khi đạt 6/6 bẫy (>=95%) để bổ sung cạnh sửa đổi và vá lỗi cắt số tiền phạt.',
    boThiMat: 'Cảnh báo tiền phạt hoặc nghĩa vụ doanh nghiệp từ luật gốc dễ bị bóc sót hoặc cắt nhầm tỷ lệ phần trăm, gây rủi ro tư vấn sai cho khách hàng.',
    moTaCeo: 'Rà soát toàn bộ điều khoản xử phạt tiền, đình chỉ và sửa đổi luật để bắt sót nghĩa vụ đối với doanh nghiệp.',
  }),
  taoPhieu({
    ten: 'soat-tb-tchq-noi-dung-16g-v3',
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 60,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=95',
    scriptLenh: 'node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --che-do tb-noi-dung --resume --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/soat-tb-tchq-noi-dung-16g-v3/ket-qua.jsonl khi đạt 6/6 bẫy (>=95%) để lọc sạch rò rỉ tên doanh nghiệp và lỗi nhận dạng chữ trên 930 thông báo.',
    boThiMat: 'Dữ liệu thông báo phân loại cũ có nguy cơ còn sót tên công ty, mã số thuế hoặc chữ lỗi ảnh quét trước khi đưa ra phục vụ tra cứu.',
    moTaCeo: 'Kiểm tra sạch thông tin doanh nghiệp và lỗi chữ ảnh quét trên gần một nghìn thông báo kết quả phân loại cũ.',
  }),
  taoPhieu({
    ten: 'kiem-wiki-nguon-a-72g-bu-103',
    lan: '72g',
    moHinh: 'gemma4:31b',
    luong: 1,
    uocPhut: 45,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=90',
    scriptLenh: 'node repo/tools/kiem-wiki-nguon-a-gpu.mjs --limit 0 --resume --loc-theo-vao --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/kiem-wiki-nguon-a-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA" --vao "$PWD/vao.jsonl"',
    docKetQua: 'Tư lệnh oz-wiki-plhq gộp /home/oz/gpu-viec/oz-wiki-plhq/kiem-wiki-nguon-a-72g-bu-103/ket-qua.jsonl với #93 và #91 để chốt đủ 726/726 bài đối chiếu đồng thuận hai vòng rồi mở PR sửa wiki.',
    boThiMat: 'Còn 103 bài wiki bị rớt ở vòng hai chưa được đối chiếu độc lập, dễ sót lỗi hiệu lực hoặc sai số liệu quy định trước khi sửa kho tri thức.',
    moTaCeo: 'Kiểm chéo bù nốt 103 bài wiki còn thiếu từ vòng trước với văn bản gốc để đủ 100 phần trăm đồng thuận.',
  }),
];

/** Danh sách 5 phiếu mở giờ trên làn 16g (`khungGio: ""`, mô hình `qwen3.5:9b`) cho soát điều kiện XNK & kiểm wiki nguồn A theo phần. */
export const DANH_SACH_PHIEU_16G_MO_GIO = [
  taoPhieu({
    ten: 'soat-dieu-kien-xnk-p1-16g',
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 70,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=95',
    scriptLenh: 'node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --che-do dieu-kien-xnk --phan 1/2 --resume --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/soat-dieu-kien-xnk-p1-16g/ket-qua.jsonl khi đạt 6/6 bẫy (>=95%) để thu hoạch nửa đầu quy định điều kiện xuất nhập khẩu.',
    boThiMat: 'Doanh nghiệp có thể bị sót điều kiện cấp phép, hạn ngạch, kiểm tra chất lượng, kiểm dịch hoặc ưu đãi thuế khi làm thủ tục thông quan.',
    moTaCeo: 'Rà soát nửa đầu các điều khoản còn hiệu lực về điều kiện xuất nhập khẩu, hạn ngạch, kiểm dịch và thuế suất.',
  }),
  taoPhieu({
    ten: 'soat-dieu-kien-xnk-p2-16g',
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 70,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=95',
    scriptLenh: 'node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --che-do dieu-kien-xnk --phan 2/2 --resume --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/soat-dieu-kien-xnk-p2-16g/ket-qua.jsonl khi đạt 6/6 bẫy (>=95%) để gộp cùng phần một mở PR cập nhật tri thức điều kiện XNK.',
    boThiMat: 'Nửa sau các quy định điều kiện nhập khẩu, kiểm dịch, hợp quy và thuế suất đặc biệt bị bỏ lọt khiến hồ sơ tư vấn thiếu căn cứ.',
    moTaCeo: 'Rà soát nửa sau các điều khoản còn hiệu lực về điều kiện xuất nhập khẩu, hạn ngạch, kiểm dịch và thuế suất.',
  }),
  taoPhieu({
    ten: 'kiem-wiki-nguon-a-concepts-16g-1222',
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 25,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=90',
    scriptLenh: 'node repo/tools/kiem-wiki-nguon-a-gpu.mjs --pham-vi concepts --resume --loc-theo-vao --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/kiem-wiki-nguon-a-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA" --vao "$PWD/vao.jsonl"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/kiem-wiki-nguon-a-concepts-16g-1222/ket-qua.jsonl khi đạt 6/6 bẫy để rà sửa các trang khái niệm sai lệch qua PR.',
    boThiMat: 'Trang khái niệm tổng hợp có thể tóm tắt sai điều kiện, thời hạn hoặc dẫn chiếu nhầm giữa nhiều văn bản làm khách áp dụng sai quy trình.',
    moTaCeo: 'Đối chiếu toàn bộ các trang khái niệm tổng hợp với điều luật gốc bậc cao nhất để phát hiện sai lệch nội dung.',
  }),
  taoPhieu({
    ten: 'kiem-wiki-nguon-a-sources-p1-16g-1222',
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 50,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=90',
    scriptLenh: 'node repo/tools/kiem-wiki-nguon-a-gpu.mjs --pham-vi sources --phan 1/2 --resume --loc-theo-vao --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/kiem-wiki-nguon-a-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA" --vao "$PWD/vao.jsonl"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/kiem-wiki-nguon-a-sources-p1-16g-1222/ket-qua.jsonl khi đạt 6/6 bẫy để đối chiếu nửa đầu trang văn bản nguồn A.',
    boThiMat: 'Trang tóm tắt văn bản có nguy cơ giữ nhầm tình trạng hiệu lực cũ, sai mốc ngày hoặc sai số liệu khiến khách tra cứu hiểu nhầm quy định.',
    moTaCeo: 'Đối chiếu nửa đầu các trang tóm tắt văn bản với nguyên văn luật gốc để kiểm tra hiệu lực, thời hạn và số liệu.',
  }),
  taoPhieu({
    ten: 'kiem-wiki-nguon-a-sources-p2-16g-1222',
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 50,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=90',
    scriptLenh: 'node repo/tools/kiem-wiki-nguon-a-gpu.mjs --pham-vi sources --phan 2/2 --resume --loc-theo-vao --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/kiem-wiki-nguon-a-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA" --vao "$PWD/vao.jsonl"',
    docKetQua: 'Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/kiem-wiki-nguon-a-sources-p2-16g-1222/ket-qua.jsonl khi đạt 6/6 bẫy để gộp với phần một mở PR chuẩn hóa trang nguồn A.',
    boThiMat: 'Nửa sau kho trang tóm tắt văn bản chưa được kiểm chéo cập nhật dễ sót mâu thuẫn điều khoản khi văn bản sửa đổi mới có hiệu lực.',
    moTaCeo: 'Đối chiếu nửa sau các trang tóm tắt văn bản với nguyên văn luật gốc để kiểm tra hiệu lực, thời hạn và số liệu.',
  }),
];

const TEN_SO_THU_TU_TAM_PHAN = ['nhất', 'hai', 'ba', 'tư', 'năm', 'sáu', 'bảy', 'tám'];

/** Danh sách 8 phiếu mở giờ trên làn 16g (`khungGio: ""`, `qwen3.5:9b`, 75p/phần = 10,0h) cho phần điều khoản còn hiệu lực chưa quét. */
export const DANH_SACH_PHIEU_16G_CON_LAI = Array.from({ length: 8 }, (_, idx) => {
  const p = idx + 1;
  const ten = `soat-con-lai-nguon-a-p${p}-16g`;
  const thuTu = TEN_SO_THU_TU_TAM_PHAN[idx];
  return taoPhieu({
    ten,
    lan: '16g',
    moHinh: 'qwen3.5:9b',
    luong: 1,
    uocPhut: 75,
    chiDem: false,
    loai: 'kiem',
    datKhi: 'dat>=95',
    scriptLenh: `node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --che-do dieu-khoan-con-lai --phan ${p}/8 --resume --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA"`,
    docKetQua: `Tư lệnh oz-wiki-plhq đọc /home/oz/gpu-viec/oz-wiki-plhq/${ten}/ket-qua.jsonl khi đạt 6/6 bẫy (>=95%) để thu hoạch đối chiếu phần ${p}/8 các điều khoản còn hiệu lực chưa quét và mở PR cập nhật.`,
    boThiMat: `Phần ${p}/8 trong gần mười nghìn điều khoản pháp luật còn hiệu lực chưa được rà soát đối chiếu, dễ bỏ sót nghĩa vụ ngầm hoặc mức chế tài trong quy phạm chuyên ngành.`,
    moTaCeo: `Rà soát phần thứ ${thuTu} trong tám phần điều khoản pháp luật còn hiệu lực chưa kiểm để phát hiện quy định xử phạt và nghĩa vụ mới.`,
  });
});

/** Kiểm tra một phiếu đăng ký việc GPU theo đủ 10 điều kiện bắt buộc `#68+`. */
export function kiemTraPhieuGpuViec(phieu) {
  const loi = [];
  if (!phieu || typeof phieu !== 'object') {
    return { hopLe: false, loi: ['Phiếu rỗng hoặc không phải object.'] };
  }

  // 1. --ten & --chu
  const ten = String(phieu.ten || '').trim();
  if (!ten || ten.length > 120 || !/^[a-z0-9][a-z0-9-]*$/.test(ten)) {
    loi.push('1. --ten phải viết kebab-case [a-z0-9-], độ dài 1..120 ký tự.');
  }
  if (phieu.chu !== CHU_SO_HUU) {
    loi.push(`1. --chu phải bằng "${CHU_SO_HUU}".`);
  }

  // 2. --mo-ta-ceo (20..220 ký tự đời thường, cấm tên phần cứng/mô hình/kỹ thuật)
  const moTa = String(phieu.moTaCeo || '').trim();
  if (moTa.length < 20 || moTa.length > 220) {
    loi.push(`2. --mo-ta-ceo phải dài 20..220 ký tự (hiện: ${moTa.length}).`);
  }
  const hitCam = moTa.match(RE_TU_CAM_MO_TA_CEO);
  if (hitCam) {
    loi.push(`2. --mo-ta-ceo không được chứa từ kỹ thuật/mô hình/phần cứng ("${hitCam[0]}").`);
  }

  // 3 & 4 & 5. --vao, --ket-qua, --thu-muc
  const thuMuc = String(phieu.thuMuc || '').trim();
  const vao = String(phieu.vao || '').trim();
  const ketQua = String(phieu.ketQua || '').trim();
  if (thuMuc && !thuMuc.startsWith(`${GOC_THU_MUC_GPU}/`)) {
    loi.push(`5. --thu-muc phải để trống (".131 tự tạo") hoặc nằm dưới "${GOC_THU_MUC_GPU}/<ten>".`);
  }
  if (!vao || (vao !== 'vao.jsonl' && !vao.endsWith('/vao.jsonl'))) {
    loi.push('3. --vao bắt buộc là vao.jsonl (tương đối hoặc tuyệt đối).');
  }
  if (!ketQua || !ketQua.endsWith('.jsonl')) {
    loi.push('4. --ket-qua bắt buộc có đuôi .jsonl.');
  }

  // 6. --lenh: <= 600 ký tự, có --vao, --ket-qua, $OZ_GPU_KET_QUA, cổng tự chấm --tong-hop, không lộ cổng Ollama thẳng / IP nội bộ
  const lenh = String(phieu.lenh || '').trim();
  if (!lenh || lenh.length > TRAN_KY_TU_LENH) {
    loi.push(`6. --lenh dài ${lenh.length} ký tự (tối đa ${TRAN_KY_TU_LENH}).`);
  }
  if (!lenh.includes('--vao') || !lenh.includes('--ket-qua') || !lenh.includes('OZ_GPU_KET_QUA')) {
    loi.push('6. --lenh bắt buộc truyền --vao và --ket-qua "$OZ_GPU_KET_QUA".');
  }
  if (!lenh.includes('--tong-hop')) {
    loi.push('6. --lenh bắt buộc kèm bước tự chấm cuối lệnh (--tong-hop).');
  }
  if (lenh.includes('sparse-checkout') && (!lenh.includes('--no-cone') || !lenh.includes('!/raw/'))) {
    loi.push('6. --lenh dùng sparse-checkout bắt buộc có --no-cone và "!/raw/" (chống chế độ cone làm rỗng repo/tools/).');
  }
  if (RE_CONG_OLLAMA_THANG_VA_IP.test(lenh)) {
    loi.push('6. --lenh không được gắn cứng IP nội bộ hoặc gọi thẳng cổng 11434/11436/1234.');
  }
  if (lenh.includes('soat-nghi-dinh-va-tac-dong-gpu.mjs')) {
    if (lenh.includes('--khong-bay')) {
      loi.push('6. --lenh soát 16g bị cấm tắt bẫy tự chấm (--khong-bay).');
    }
    const ktPrompt = kiemTraVeSinhPromptSoat16g();
    if (!ktPrompt.hopLe) {
      loi.push(`6. Prompt soát 16g không đạt vệ sinh tĩnh (${ktPrompt.loi.join('; ')}).`);
    }
  }

  // 7. --doc-ket-qua
  const docKetQua = String(phieu.docKetQua || '').trim();
  if (docKetQua.length < 30 || !docKetQua.includes(CHU_SO_HUU) || !docKetQua.includes('/home/oz/gpu-viec/')) {
    loi.push('7. --doc-ket-qua phải nêu rõ người đọc, đường dẫn thu hoạch dưới /home/oz/gpu-viec/ và điều kiện mở PR.');
  }

  // 8. --bo-thi-mat
  const boThiMat = String(phieu.boThiMat || '').trim();
  if (boThiMat.length < 25) {
    loi.push('8. --bo-thi-mat phải dài >= 25 ký tự và nêu hậu quả nghiệp vụ thật.');
  }
  if (RE_NE_TRA_LOI_BO_THI_MAT.test(boThiMat)) {
    loi.push('8. --bo-thi-mat phải nêu hậu quả nghiệp vụ/khách hàng nếu bỏ việc, cấm câu né kỹ thuật ("Không dữ liệu khách...").');
  }

  // 9. Phân làn & --chi-dem
  const lan = String(phieu.lan || '').trim();
  const allowedModels = MO_HINH_THEO_LAN[lan];
  if (!allowedModels) {
    loi.push(`9. Làn "${lan}" không hợp lệ (chỉ 16g hoặc 72g).`);
  } else if (!allowedModels.has(phieu.moHinh)) {
    loi.push(`9. Mô hình "${phieu.moHinh}" không thuộc danh sách cho phép của làn ${lan}.`);
  }
  if (lan === '72g' && Number(phieu.uocPhut) > 60 && !phieu.chiDem) {
    loi.push('9. Việc dài (>60p) trên làn 72g bắt buộc gắn --chi-dem (23:00–06:00).');
  }
  if (!Number.isInteger(phieu.luong) || phieu.luong < 1) {
    loi.push('9. --luong phải là số nguyên >= 1.');
  }
  if (!Number.isInteger(phieu.uocPhut) || phieu.uocPhut < 5) {
    loi.push('9. --uoc-phut phải là số nguyên >= 5.');
  }
  if (phieu.loai !== undefined && phieu.loai !== null) {
    if (!LOAI_VIEC_HOP_LE.has(phieu.loai)) {
      loi.push(`10. --loai "${phieu.loai}" không hợp lệ (chỉ tai-san|kiem|do).`);
    } else if (phieu.loai === 'tai-san' && !String(phieu.taiSanVao || '').trim()) {
      loi.push('10. Việc --loai tai-san bắt buộc khai --tai-san-vao.');
    }
  }
  // ADR-0046 (27/12/2026): việc kiểm/soát tự chấm bắt buộc khai --dat-khi <trường>>=<ngưỡng %>
  const datKhi = String(phieu.datKhi || '').trim();
  const canDatKhi = lenh.includes('soat-nghi-dinh-va-tac-dong-gpu.mjs') || lenh.includes('kiem-wiki-nguon-a-gpu.mjs');
  if (datKhi && !hopLeDatKhi(datKhi)) {
    loi.push(`10. --dat-khi "${datKhi}" sai định dạng hoặc ngoài khoảng (0, 100] (chuẩn ADR-0046: <trường>>=<ngưỡng %>, ví dụ dat>=90).`);
  } else if (canDatKhi && !datKhi) {
    loi.push('10. Việc dùng soat-nghi-dinh-va-tac-dong-gpu.mjs hoặc kiem-wiki-nguon-a-gpu.mjs bắt buộc khai --dat-khi <trường>>=<ngưỡng %> (ADR-0046).');
  }

  return { hopLe: loi.length === 0, loi };
}

/** Dựng payload JSON gửi POST `/api/dang-ky` trên `.131:18620` (bỏ trống thuMuc để .131 tự tạo chỗ chuẩn, vao tương đối). */
export function taoPayloadDangKyGpu(phieu, { thuMuc = '' } = {}) {
  const dir = String(thuMuc || '').trim();
  return {
    ten: phieu.ten,
    chu: phieu.chu,
    lenh: phieu.lenh,
    thuMuc: dir,
    vao: dir ? phieu.vao : 'vao.jsonl',
    ketQua: phieu.ketQua,
    moHinh: phieu.moHinh,
    luong: phieu.luong,
    uocPhut: phieu.uocPhut,
    khungGio: phieu.chiDem ? 'dem' : '',
    ...(phieu.loai ? { loai: phieu.loai } : {}),
    ...(phieu.taiSanVao ? { taiSanVao: phieu.taiSanVao } : {}),
    ...(phieu.datKhi ? { datKhi: phieu.datKhi } : {}),
    docKetQua: phieu.docKetQua,
    boThiMat: phieu.boThiMat,
    moTaCeo: phieu.moTaCeo,
  };
}

/** Sinh câu lệnh CLI `gpu-viec dang-ky` chuẩn 10 trường (thoát `$` để không bị shell nội suy sớm). */
export function dungLenhCliGpuViec(phieu) {
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
  const lines = [
    'gpu-viec dang-ky \\',
    `  --ten "${esc(phieu.ten)}" \\`,
    `  --chu "${esc(phieu.chu)}" \\`,
    `  --lenh "${esc(phieu.lenh)}" \\`,
    `  --thu-muc "${esc(phieu.thuMuc)}" \\`,
    `  --vao "${esc(phieu.vao)}" \\`,
    `  --ket-qua "${esc(phieu.ketQua)}" \\`,
    `  --mo-hinh "${esc(phieu.moHinh)}" \\`,
    `  --luong ${phieu.luong} \\`,
    `  --uoc-phut ${phieu.uocPhut} \\`,
    ...(phieu.chiDem ? ['  --chi-dem \\'] : []),
    ...(phieu.loai ? [`  --loai "${esc(phieu.loai)}" \\`] : []),
    ...(phieu.taiSanVao ? [`  --tai-san-vao "${esc(phieu.taiSanVao)}" \\`] : []),
    ...(phieu.datKhi ? [`  --dat-khi "${esc(phieu.datKhi)}" \\`] : []),
    `  --doc-ket-qua "${esc(phieu.docKetQua)}" \\`,
    `  --bo-thi-mat "${esc(phieu.boThiMat)}" \\`,
    `  --mo-ta-ceo "${esc(phieu.moTaCeo)}"`,
  ];
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const slugIdx = args.indexOf('--slug');
  const slugFilter = slugIdx !== -1 && args[slugIdx + 1] ? args[slugIdx + 1].trim() : null;
  const sourceList = args.includes('--bo-sung-16g')
    ? DANH_SACH_PHIEU_16G_DEM
    : args.includes('--mo-gio-16g')
      ? DANH_SACH_PHIEU_16G_MO_GIO
      : args.includes('--con-lai-16g')
        ? DANH_SACH_PHIEU_16G_CON_LAI
        : args.includes('--tat-ca')
          ? [...DANH_SACH_PHIEU_68_TRO_DI, ...DANH_SACH_PHIEU_16G_DEM, ...DANH_SACH_PHIEU_16G_MO_GIO, ...DANH_SACH_PHIEU_16G_CON_LAI]
          : DANH_SACH_PHIEU_68_TRO_DI;
  const list = slugFilter
    ? sourceList.filter((p) => p.ten === slugFilter)
    : sourceList;

  const checked = list.map((p) => ({
    phieu: p,
    payload: taoPayloadDangKyGpu(p),
    kiem: kiemTraPhieuGpuViec(p),
  }));
  const failed = checked.filter((x) => !x.kiem.hopLe);

  if (args.includes('--json')) {
    console.log(JSON.stringify(checked.map((x) => ({ ...x.kiem, payload: x.payload })), null, 2));
  } else if (args.includes('--cli')) {
    for (const x of checked) {
      console.log(`# ${x.phieu.ten} (${x.phieu.lan} · ${x.phieu.moHinh} · ${x.phieu.uocPhut}p)`);
      console.log(dungLenhCliGpuViec(x.phieu));
      console.log('');
    }
  } else {
    for (const x of checked) {
      const icon = x.kiem.hopLe ? 'OK' : 'LOI';
      console.log(`[${icon}] ${x.phieu.ten} (lan=${x.phieu.lan}, lenh=${x.phieu.lenh.length}/600, moTa=${x.phieu.moTaCeo.length}c)`);
      for (const e of x.kiem.loi) console.error(`   - ${e}`);
    }
  }
  process.exit(failed.length > 0 || checked.length === 0 ? 1 : 0);
}

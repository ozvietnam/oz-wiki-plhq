// Kiểm thử đơn vị cho `tools/tao-phieu-gpu-viec.mjs` (10 điều kiện chuẩn phiếu `#68+`)
// và giới hạn kích thước `docs/roadmap.md` (`<= 80 dòng / 8 KB`) + `docs/activeContext.md` (`<= 60 dòng / 6 KB`).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../lib/registry.mjs';
import {
  DANH_SACH_PHIEU_16G_CON_LAI,
  DANH_SACH_PHIEU_16G_DEM,
  DANH_SACH_PHIEU_16G_MO_GIO,
  DANH_SACH_PHIEU_68_TRO_DI,
  dungLenhCliGpuViec,
  kiemTraPhieuGpuViec,
  taoPayloadDangKyGpu,
} from '../tao-phieu-gpu-viec.mjs';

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

// 1. Toàn bộ 5 phiếu chuẩn `#68+` đạt đủ 10/10 điều kiện, không trùng tên, CLI sinh đủ cờ
const ketQuaKiem = DANH_SACH_PHIEU_68_TRO_DI.map((p) => ({ ten: p.ten, ...kiemTraPhieuGpuViec(p) }));
const uniqueTen = new Set(DANH_SACH_PHIEU_68_TRO_DI.map((p) => p.ten));
const cli0 = dungLenhCliGpuViec(DANH_SACH_PHIEU_68_TRO_DI[0]);
const phieuDem = DANH_SACH_PHIEU_68_TRO_DI.find((p) => p.chiDem);
const payDem = taoPayloadDangKyGpu(phieuDem);
const payMoRong = taoPayloadDangKyGpu(DANH_SACH_PHIEU_68_TRO_DI.find((p) => p.ten === 'a1-ngu-mo-pha-2-mo-rong-72g-v2'));
const payKiem72 = taoPayloadDangKyGpu(DANH_SACH_PHIEU_68_TRO_DI.find((p) => p.ten === 'kiem-wiki-nguon-a-72g-v2'));
const kiemPayDem = kiemTraPhieuGpuViec({ ...phieuDem, thuMuc: payDem.thuMuc, vao: payDem.vao });
check(
  '1. 5 phiếu chuẩn #68+ đạt 10/10 điều kiện, không trùng tên và xuất đúng payload/CLI cho .131',
  DANH_SACH_PHIEU_68_TRO_DI.length === 5
    && uniqueTen.size === 5
    && ketQuaKiem.every((x) => x.hopLe)
    && cli0.includes('--mo-ta-ceo')
    && cli0.includes('\\$PWD/vao.jsonl')
    && cli0.includes('\\$OZ_GPU_KET_QUA')
    && cli0.includes('--bo-thi-mat')
    && cli0.includes('--vao')
    && payDem.khungGio === 'dem'
    && payMoRong.khungGio === ''
    && payKiem72.khungGio === ''
    && payDem.thuMuc === ''
    && payDem.vao === 'vao.jsonl'
    && payMoRong.lenh.includes('--model-soat qwen4:35b-a3b')
    && kiemPayDem.hopLe,
  JSON.stringify({ errors: ketQuaKiem.filter((x) => !x.hopLe), payDemThuMuc: payDem.thuMuc, payDemVao: payDem.vao, kiemPayDem }),
);

// 2. Âm tính: chặn mọi lỗi từng gặp ở đợt 17/12 (#49/#51/thiếu --vao/IP cứng)
const phieuMau = DANH_SACH_PHIEU_68_TRO_DI[0];
const badMoTa = kiemTraPhieuGpuViec({ ...phieuMau, moTaCeo: 'Kiểm tra 726 bài wiki (card 16 GB, qwen3.5:9b)' });
const badMoTaGpu = kiemTraPhieuGpuViec({ ...phieuMau, moTaCeo: 'Chạy 16g trên gpu để đối chiếu dữ liệu .json cho nhanh' });
const badBoThiMat = kiemTraPhieuGpuViec({ ...phieuMau, boThiMat: 'Không dữ liệu khách hàng, chỉ đọc công khai' });
const badVao = kiemTraPhieuGpuViec({ ...phieuMau, vao: '', lenh: phieuMau.lenh.replace('--vao "$PWD/vao.jsonl"', '') });
const badNoScore = kiemTraPhieuGpuViec({ ...phieuMau, lenh: phieuMau.lenh.split('&&')[0].trim() });
const badCone = kiemTraPhieuGpuViec({ ...phieuMau, lenh: phieuMau.lenh.replace('--no-cone ', '') });
const badModel = kiemTraPhieuGpuViec({ ...phieuMau, lan: '16g', moHinh: 'gemma4:31b' });
const bad72Dem = kiemTraPhieuGpuViec({ ...DANH_SACH_PHIEU_68_TRO_DI[4], uocPhut: 90, chiDem: false });
check(
  '2. Cổng kiểm chặn chuẩn xác mọi sai phạm (lộ card/mô hình/16g/gpu ở --mo-ta-ceo, --bo-thi-mat né nghiệp vụ, thiếu --vao/--tong-hop/--no-cone/sai làn)',
  !badMoTa.hopLe && badMoTa.loi.some((x) => x.includes('--mo-ta-ceo'))
    && !badMoTaGpu.hopLe && badMoTaGpu.loi.some((x) => x.includes('--mo-ta-ceo'))
    && !badBoThiMat.hopLe && badBoThiMat.loi.some((x) => x.includes('--bo-thi-mat'))
    && !badVao.hopLe && badVao.loi.some((x) => x.includes('--vao'))
    && !badNoScore.hopLe && badNoScore.loi.some((x) => x.includes('--tong-hop'))
    && !badCone.hopLe && badCone.loi.some((x) => x.includes('--no-cone'))
    && !badModel.hopLe && badModel.loi.some((x) => x.includes('làn 16g'))
    && !bad72Dem.hopLe && bad72Dem.loi.some((x) => x.includes('--chi-dem')),
  JSON.stringify({ badMoTa, badBoThiMat, badVao, badNoScore, badCone, badModel, bad72Dem }),
);

// 3. Kiểm tra CLI trực tiếp exits 0 & không rò rỉ dữ liệu nhạy cảm
const cliOut = execFileSync(process.execPath, [join(ROOT, 'tools', 'tao-phieu-gpu-viec.mjs')], { encoding: 'utf8' });
check('3. CLI node tools/tao-phieu-gpu-viec.mjs chạy thành công (exit 0)', cliOut.includes('[OK] kiem-wiki-nguon-a-16g-v2'));

const kt16g = DANH_SACH_PHIEU_16G_DEM.map((p) => ({ ten: p.ten, ...kiemTraPhieuGpuViec(p) }));
const cli16gOut = execFileSync(process.execPath, [join(ROOT, 'tools', 'tao-phieu-gpu-viec.mjs'), '--bo-sung-16g'], { encoding: 'utf8' });
const cliKiem = dungLenhCliGpuViec(DANH_SACH_PHIEU_16G_DEM.find((p) => p.ten === 'soat-tb-tchq-noi-dung-16g-v3'));
const cliTaiSan = dungLenhCliGpuViec(DANH_SACH_PHIEU_68_TRO_DI.find((p) => p.loai === 'tai-san'));
const badLoai = kiemTraPhieuGpuViec({ ...phieuMau, loai: 'khong-hop-le' });
const badTaiSan = kiemTraPhieuGpuViec({ ...phieuMau, loai: 'tai-san', taiSanVao: '' });
const badNoBay = kiemTraPhieuGpuViec({
  ...DANH_SACH_PHIEU_16G_DEM.find((p) => p.ten === 'soat-sua-doi-va-tac-dong-16g-v3'),
  lenh: 'node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --khong-bay --vao "$PWD/vao.jsonl" --ket-qua "$OZ_GPU_KET_QUA" && node repo/tools/soat-nghi-dinh-va-tac-dong-gpu.mjs --tong-hop "$OZ_GPU_KET_QUA"',
});
const badNoDatKhi = kiemTraPhieuGpuViec({ ...phieuMau, datKhi: '' });
const badFmtDatKhi = kiemTraPhieuGpuViec({ ...phieuMau, datKhi: 'dat>90' });
const badRangeDatKhi = kiemTraPhieuGpuViec({ ...phieuMau, datKhi: 'dat>=101' });
const payKiem = taoPayloadDangKyGpu(phieuMau);
const cliKiemWiki = dungLenhCliGpuViec(phieuMau);
check(
  `3b. ${kt16g.length} phiếu bổ sung đạt 10/10 điều kiện chuẩn #68+, hỗ trợ --loai/--tai-san-vao/--dat-khi, chặn thiếu hoặc sai --dat-khi & --khong-bay`,
  DANH_SACH_PHIEU_16G_DEM.length === 6
    && kt16g.every((x) => x.hopLe)
    && cli16gOut.includes('[OK] soat-sua-doi-va-tac-dong-16g-v3')
    && cli16gOut.includes('[OK] soat-tb-tchq-noi-dung-16g-v3')
    && cli16gOut.includes('[OK] kiem-wiki-nguon-a-72g-bu-103')
    && cliKiem.includes('--loai "kiem"')
    && cliKiem.includes('--dat-khi "dat>=95"')
    && cliKiemWiki.includes('--dat-khi "dat>=90"')
    && payKiem.datKhi === 'dat>=90'
    && cliTaiSan.includes('--loai "tai-san"')
    && cliTaiSan.includes('--tai-san-vao')
    && !badLoai.hopLe && !badTaiSan.hopLe && !badNoBay.hopLe
    && !badNoDatKhi.hopLe && badNoDatKhi.loi.some((x) => x.includes('--dat-khi'))
    && !badFmtDatKhi.hopLe && badFmtDatKhi.loi.some((x) => x.includes('--dat-khi'))
    && !badRangeDatKhi.hopLe && badRangeDatKhi.loi.some((x) => x.includes('--dat-khi')),
  JSON.stringify({ err: kt16g.filter((x) => !x.hopLe), badLoai, badTaiSan, badNoBay, badNoDatKhi, badFmtDatKhi, badRangeDatKhi, payKiemDatKhi: payKiem.datKhi }),
);

const ktMoGio16g = DANH_SACH_PHIEU_16G_MO_GIO.map((p) => ({ ten: p.ten, ...kiemTraPhieuGpuViec(p), payload: taoPayloadDangKyGpu(p) }));
const ktConLai16g = DANH_SACH_PHIEU_16G_CON_LAI.map((p) => ({ ten: p.ten, ...kiemTraPhieuGpuViec(p), payload: taoPayloadDangKyGpu(p) }));
const tatCaTen = new Set([
  ...DANH_SACH_PHIEU_68_TRO_DI,
  ...DANH_SACH_PHIEU_16G_DEM,
  ...DANH_SACH_PHIEU_16G_MO_GIO,
  ...DANH_SACH_PHIEU_16G_CON_LAI,
].map((p) => p.ten));
const cliConLaiOut = execFileSync(process.execPath, [join(ROOT, 'tools', 'tao-phieu-gpu-viec.mjs'), '--con-lai-16g'], { encoding: 'utf8' });
const cliTatCaOut = execFileSync(process.execPath, [join(ROOT, 'tools', 'tao-phieu-gpu-viec.mjs'), '--tat-ca'], { encoding: 'utf8' });
check(
  `3c. ${ktMoGio16g.length} phiếu mở giờ 16g + ${ktConLai16g.length} phiếu còn lại (10,0h) đạt 10/10 điều kiện, không trùng tên & --con-lai-16g/--tat-ca exit 0`,
  DANH_SACH_PHIEU_16G_MO_GIO.length === 5
    && DANH_SACH_PHIEU_16G_CON_LAI.length === 8
    && tatCaTen.size === DANH_SACH_PHIEU_68_TRO_DI.length + DANH_SACH_PHIEU_16G_DEM.length + DANH_SACH_PHIEU_16G_MO_GIO.length + DANH_SACH_PHIEU_16G_CON_LAI.length
    && ktMoGio16g.every((x) => x.hopLe && x.payload.khungGio === '' && x.payload.moHinh === 'qwen3.5:9b' && x.payload.loai === 'kiem')
    && ktConLai16g.every((x) => x.hopLe && x.payload.khungGio === '' && x.payload.moHinh === 'qwen3.5:9b' && x.payload.loai === 'kiem')
    && DANH_SACH_PHIEU_16G_CON_LAI.reduce((s, p) => s + p.uocPhut, 0) === 600
    && ktMoGio16g.filter((p) => p.ten.startsWith('kiem-wiki-nguon-a-')).every((p) => p.payload.lenh.includes('--loc-theo-vao'))
    && cliConLaiOut.includes('[OK] soat-con-lai-nguon-a-p1-16g')
    && cliConLaiOut.includes('[OK] soat-con-lai-nguon-a-p8-16g')
    && cliTatCaOut.includes('[OK] soat-con-lai-nguon-a-p1-16g')
    && cliTatCaOut.includes('[OK] soat-con-lai-nguon-a-p8-16g')
    && cliTatCaOut.includes('[OK] soat-dieu-kien-xnk-p1-16g')
    && cliTatCaOut.includes('[OK] soat-dieu-kien-xnk-p2-16g')
    && cliTatCaOut.includes('[OK] kiem-wiki-nguon-a-concepts-16g-1222')
    && cliTatCaOut.includes('[OK] kiem-wiki-nguon-a-sources-p1-16g-1222')
    && cliTatCaOut.includes('[OK] kiem-wiki-nguon-a-sources-p2-16g-1222'),
  JSON.stringify({ err: [...ktMoGio16g, ...ktConLai16g].filter((x) => !x.hopLe), uniqueCount: tatCaTen.size }),
);

// 4. Kiểm tra ngân sách dòng/byte cho docs/roadmap.md (<= 80 dòng, <= 8 KB) & docs/activeContext.md (<= 60 dòng, <= 6 KB)
const rmPath = join(ROOT, 'docs', 'roadmap.md');
const acPath = join(ROOT, 'docs', 'activeContext.md');
const rmRaw = readFileSync(rmPath, 'utf8');
const acRaw = readFileSync(acPath, 'utf8');
const rmLines = rmRaw.trimEnd().split(/\r?\n/).length;
const acLines = acRaw.trimEnd().split(/\r?\n/).length;
const has5Tiers = [1, 2, 3, 4, 5].every((n) => rmRaw.includes(`**${n}.`) || rmRaw.includes(`Tầng ${n}`) || rmRaw.includes(`| **${n}.`));
check(
  `4. docs/roadmap.md (${rmLines}d/${statSync(rmPath).size}B <= 80d/8KB) đủ 5 tầng & docs/activeContext.md (${acLines}d/${statSync(acPath).size}B <= 60d/6KB)`,
  existsSync(rmPath) && existsSync(acPath)
    && rmLines <= 80 && statSync(rmPath).size <= 8192
    && acLines <= 60 && statSync(acPath).size <= 6144
    && has5Tiers && acRaw.includes('tao-phieu-gpu-viec.mjs'),
  JSON.stringify({ rmLines, rmBytes: statSync(rmPath).size, acLines, acBytes: statSync(acPath).size, has5Tiers }),
);

// 5. Mô phỏng thật sparse-checkout từ bản cone lỗi -> tự sửa bằng --no-cone giữ tools/ & bỏ raw/dist/bao-cao
const tmpGit = mkdtempSync(join(tmpdir(), 'sparse-nocone-'));
try {
  const srcRepo = join(tmpGit, 'src');
  const dstRepo = join(tmpGit, 'dst');
  mkdirSync(join(srcRepo, 'tools'), { recursive: true });
  mkdirSync(join(srcRepo, 'raw'), { recursive: true });
  mkdirSync(join(srcRepo, 'dist'), { recursive: true });
  mkdirSync(join(srcRepo, 'bao-cao'), { recursive: true });
  writeFileSync(join(srcRepo, 'package.json'), '{"name":"t"}\n', 'utf8');
  writeFileSync(join(srcRepo, 'tools', 'kiem-wiki-nguon-a-gpu.mjs'), '// ok\n', 'utf8');
  writeFileSync(join(srcRepo, 'raw', 'x.bin'), 'x', 'utf8');
  writeFileSync(join(srcRepo, 'dist', 'd.json'), '{}', 'utf8');
  writeFileSync(join(srcRepo, 'bao-cao', 'b.md'), '# b\n', 'utf8');
  execFileSync('git', ['-C', srcRepo, 'init', '-q']);
  execFileSync('git', ['-C', srcRepo, 'config', 'user.email', 'test@oz.local']);
  execFileSync('git', ['-C', srcRepo, 'config', 'user.name', 'Test']);
  execFileSync('git', ['-C', srcRepo, 'add', '.']);
  execFileSync('git', ['-C', srcRepo, 'commit', '-q', '-m', 'init']);
  execFileSync('git', ['clone', '--depth', '1', '--no-local', '--sparse', srcRepo, dstRepo], { stdio: 'pipe' });
  try {
    execFileSync('git', ['-C', dstRepo, 'sparse-checkout', 'set', '/*', '!raw/', '!dist/', '!bao-cao/'], { stdio: 'pipe' });
  } catch {
    // Git phiên bản mới từ chối !... ở chế độ cone
  }
  const missingBefore = !existsSync(join(dstRepo, 'tools', 'kiem-wiki-nguon-a-gpu.mjs'));
  execFileSync('git', ['-C', dstRepo, 'sparse-checkout', 'set', '--no-cone', '/*', '!/raw/', '!/dist/', '!/bao-cao/'], { stdio: 'pipe' });
  check(
    '5. sparse-checkout --no-cone tự phục hồi tools/ và loại sạch raw/, dist/, bao-cao/',
    missingBefore
      && existsSync(join(dstRepo, 'package.json'))
      && existsSync(join(dstRepo, 'tools', 'kiem-wiki-nguon-a-gpu.mjs'))
      && !existsSync(join(dstRepo, 'raw'))
      && !existsSync(join(dstRepo, 'dist'))
      && !existsSync(join(dstRepo, 'bao-cao')),
    JSON.stringify({
      missingBefore,
      hasTools: existsSync(join(dstRepo, 'tools', 'kiem-wiki-nguon-a-gpu.mjs')),
      hasRaw: existsSync(join(dstRepo, 'raw')),
    }),
  );
} finally {
  rmSync(tmpGit, { recursive: true, force: true });
}

console.log(`\nKết quả test-tao-phieu-gpu-viec: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);

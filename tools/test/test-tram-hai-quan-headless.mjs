// Unit & E2E tests (100% offline, 0 cần cài binary Playwright) cho tools/tram-hai-quan-headless.mjs.
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { kiemTra } from '../kiem-tra.mjs';
import { ROOT, napSo } from '../lib/registry.mjs';
import { chayNapStubRadar } from '../nap-stub-radar.mjs';
import {
  MIN_DELAY_GIUA_TRANG_MS,
  NGUON_HAI_QUAN_VB_MOI,
  chayTramHaiQuanHeadless,
  dinhDangMarkdownTramHaiQuan,
  docThamSoCli,
  gopMucHaiQuanHeadless,
  phatHienChanCaptcha,
  taoDongCanhBaoTram,
  trichMucTuDomHaiQuan,
  trichMucTuJsonHaiQuan,
} from '../tram-hai-quan-headless.mjs';

export async function chayTestTramHaiQuanHeadless() {
  let pass = 0;
  let fail = 0;
  const t = (name, cond, extra = '') => {
    if (cond) {
      pass += 1;
      console.log(`PASS [tram-hai-quan-headless] ${name}`);
    } else {
      fail += 1;
      console.log(`FAIL [tram-hai-quan-headless] ${name} ${extra}`);
    }
  };

  const tmpDirs = [];
  const makeTmp = (prefix) => {
    const d = mkdtempSync(join(tmpdir(), prefix));
    tmpDirs.push(d);
    return d;
  };

  const taoRepoTam = () => {
    const workDir = makeTmp('oz-hq-headless-');
    const tmpRepo = join(workDir, 'repo');
    mkdirSync(join(tmpRepo, 'registry', 'van-ban'), { recursive: true });
    mkdirSync(join(tmpRepo, 'data'), { recursive: true });
    for (const cfg of ['cay-xnk.yaml', 'co-quan.yaml', 'nguon-uy-tin.yaml']) {
      cpSync(join(ROOT, 'registry', cfg), join(tmpRepo, 'registry', cfg));
    }
    cpSync(join(ROOT, 'data', 'radar-bo-qua.json'), join(tmpRepo, 'data', 'radar-bo-qua.json'));
    for (const f of ['154-2026-tt-btc.yaml']) {
      const src = join(ROOT, 'registry', 'van-ban', f);
      if (existsSync(src)) {
        cpSync(src, join(tmpRepo, 'registry', 'van-ban', f));
      }
    }
    return { workDir, tmpRepo };
  };

  try {
    // 1. phatHienChanCaptcha: nhận diện Turnstile / reCAPTCHA / hCaptcha / Verify human, không báo giả văn bản thường
    const chanTurnstile = phatHienChanCaptcha({
      html: '<html><body><div class="cf-turnstile" data-sitekey="0x4AAA"></div></body></html>',
      title: 'Hải Quan Việt Nam',
      url: NGUON_HAI_QUAN_VB_MOI,
    });
    const chanTitle = phatHienChanCaptcha({
      html: '<html><body>Checking your browser...</body></html>',
      title: 'Just a moment...',
      url: NGUON_HAI_QUAN_VB_MOI,
      status: 403,
    });
    const chanHuman = phatHienChanCaptcha({
      html: '<html><body><h1>Verify you are human</h1></body></html>',
      title: 'Security Check',
      url: NGUON_HAI_QUAN_VB_MOI,
    });
    const trangBinhThuong = phatHienChanCaptcha({
      html: '<html><body><div id="main"><table><tr><td>24500/CHQ-NVTHQ</td><td>Hướng dẫn thủ tục hải quan</td></tr></table></div></body></html>',
      title: 'Hải Quan Việt Nam',
      url: NGUON_HAI_QUAN_VB_MOI,
    });

    t(
      'phatHienChanCaptcha: phát hiện chuẩn xác Turnstile / Cloudflare / Verify human và không báo giả trang thường',
      chanTurnstile.biChan &&
        chanTurnstile.ma === 'BI_CHAN_CAPTCHA' &&
        chanTitle.biChan &&
        chanTitle.ma === 'BI_CHAN_CAPTCHA' &&
        chanHuman.biChan &&
        chanHuman.ma === 'BI_CHAN_CAPTCHA' &&
        trangBinhThuong.biChan === false
    );

    // 2. trichMucTuJsonHaiQuan & trichMucTuDomHaiQuan & gopMucHaiQuanHeadless
    const sampleXhrJson = JSON.stringify({
      data: {
        Data: [
          {
            id: 107101,
            so_hieu: '24500/CHQ-NVTHQ',
            ngay_ban_hanh: '25/11/2026',
            trich_yeu: 'V/v hướng dẫn thủ tục hải quan và thuế giá trị gia tăng hàng nhập khẩu tại chỗ',
            file_dinh_kem: '["CustomsCMS/TONG_CUC/2026/11/25/VB_24500.pdf"]',
          },
          {
            id: 105900,
            so_hieu: '154/2026/TT-BTC',
            ngay_ban_hanh: '10/10/2026',
            trich_yeu: 'Thông tư hướng dẫn biểu thuế xuất nhập khẩu đã có trong sổ',
            pdf_url_primary: 'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2026/10/10/154_TT_BTC.pdf',
          },
        ],
      },
    });

    const sampleRenderedDom = `
      <div id="main">
        <table class="dataTable">
          <thead><tr><th>STT</th><th>Số ký hiệu</th><th>Ngày ban hành</th><th>Trích yếu</th><th>Tệp</th></tr></thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>24500/CHQ-NVTHQ</td>
              <td>25/11/2026</td>
              <td><a href="/index.jsp?pageId=3&amp;id=107101&amp;cid=1294">V/v hướng dẫn thủ tục hải quan và thuế giá trị gia tăng hàng nhập khẩu tại chỗ</a></td>
              <td></td>
            </tr>
            <tr>
              <td>2</td>
              <td>3120/QĐ-CHQ</td>
              <td>24/11/2026</td>
              <td><a href="/index.jsp?pageId=3&amp;id=107099&amp;cid=1294">Ban hành quy trình kiểm tra, giám sát hải quan đối với hàng hóa quá cảnh</a></td>
              <td><a href="/CustomsCMS/TONG_CUC/2026/11/24/QD_3120.pdf">Tải về</a></td>
            </tr>
            <tr>
              <td>3</td>
              <td>901/QĐ-CHQ</td>
              <td>20/11/2026</td>
              <td><a href="/index.jsp?pageId=3&amp;id=107050&amp;cid=1294">Quyết định về việc bổ nhiệm nhân sự nội bộ và thi đua khen thưởng</a></td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    const tuJson = trichMucTuJsonHaiQuan(sampleXhrJson);
    const tuDom = trichMucTuDomHaiQuan(sampleRenderedDom);
    const daGop = gopMucHaiQuanHeadless({
      jsonPayloads: [sampleXhrJson],
      domHtml: sampleRenderedDom,
    });

    t(
      'trichMucTuJsonHaiQuan & trichMucTuDomHaiQuan: giải quyết đúng CustomsCMS -> files.customs.gov.vn, ghép id -> pageId=3 và gộp khử trùng',
      tuJson.length === 2 &&
        tuJson[0].soHieu === '24500/CHQ-NVTHQ' &&
        tuJson[0].url === 'https://www.customs.gov.vn/index.jsp?pageId=3&id=107101&cid=1294' &&
        tuJson[0].pdfUrl === 'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2026/11/25/VB_24500.pdf' &&
        tuJson[0].tram === 'customs_headless' &&
        tuDom.length === 3 &&
        tuDom[1].soHieu === '3120/QĐ-CHQ' &&
        tuDom[1].pdfUrl === 'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2026/11/24/QD_3120.pdf' &&
        daGop.length === 4 &&
        daGop.find((x) => x.soHieu === '24500/CHQ-NVTHQ')?.pdfUrl ===
          'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2026/11/25/VB_24500.pdf',
      JSON.stringify({ tuJson, tuDom, daGop })
    );

    // 3. chayTramHaiQuanHeadless: dừng tức thì khi gặp CAPTCHA + đảm bảo độ trễ lịch sự >= 1500ms
    const { workDir, tmpRepo } = taoRepoTam();
    const lichSuGoi = [];
    const lichSuSleep = [];
    const kqCaptcha = await chayTramHaiQuanHeadless({
      urls: [
        'https://www.customs.gov.vn/index.jsp?pageId=8&cid=1294',
        'https://www.customs.gov.vn/index.jsp?pageId=8&cid=30',
      ],
      root: tmpRepo,
      delayMs: 200, // cố tình truyền nhỏ hơn 1500 để kiểm chứng kẹp trần dưới >= 1500ms
      sleepFn: async (ms) => {
        lichSuSleep.push(ms);
      },
      thuThapTrangFn: async (url) => {
        lichSuGoi.push(url);
        return {
          status: 403,
          url,
          title: 'Just a moment...',
          html: '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script>',
          jsonPayloads: [],
        };
      },
    });

    t(
      'chayTramHaiQuanHeadless: gặp CAPTCHA dừng ngay lập tức ở trang 1 (không đi tiếp trang 2) và kẹp delay >= 1500ms',
      kqCaptcha.trang_thai === 'BI_CHAN_CAPTCHA' &&
        kqCaptcha.delay_ms === MIN_DELAY_GIUA_TRANG_MS &&
        lichSuGoi.length === 1 &&
        kqCaptcha.loi_tram.length === 1 &&
        kqCaptcha.loi_tram[0].ma === 'BI_CHAN_CAPTCHA' &&
        kqCaptcha.moi.length === 0,
      JSON.stringify(kqCaptcha)
    );

    // 4. chayTramHaiQuanHeadless với mock Playwright (1 browser, 1 context, 1 page, hứng XHR + DOM) + nối sang chayNapStubRadar
    let browserClosed = false;
    let contextClosed = false;
    let contextsCreated = 0;
    let pagesCreated = 0;

    const mockPlaywrightLoader = async () => ({
      chromium: {
        launch: async () => ({
          newContext: async () => {
            contextsCreated += 1;
            return {
              newPage: async () => {
                pagesCreated += 1;
                let responseHandler = null;
                return {
                  on: (evt, fn) => {
                    if (evt === 'response') responseHandler = fn;
                  },
                  goto: async (u) => {
                    if (responseHandler && u.includes('cid=1294')) {
                      await responseHandler({
                        url: () => 'https://www.customs.gov.vn/bridge?url=/customs/api/lay_van_ban',
                        status: () => 200,
                        headers: () => ({ 'content-type': 'application/json; charset=utf-8' }),
                        text: async () => sampleXhrJson,
                      });
                    }
                    return { status: () => 200 };
                  },
                  url: () => NGUON_HAI_QUAN_VB_MOI,
                  title: async () => 'Hải Quan Việt Nam',
                  content: async () => sampleRenderedDom,
                };
              },
              close: async () => {
                contextClosed = true;
              },
            };
          },
          close: async () => {
            browserClosed = true;
          },
        }),
      },
    });

    const sleeps2Url = [];
    const kqHeadless = await chayTramHaiQuanHeadless({
      urls: [
        NGUON_HAI_QUAN_VB_MOI,
        'https://www.customs.gov.vn/index.jsp?pageId=8&cid=30',
      ],
      root: tmpRepo,
      delayMs: 500,
      sleepFn: async (ms) => {
        sleeps2Url.push(ms);
      },
      playwrightLoader: mockPlaywrightLoader,
    });

    const mdHq = dinhDangMarkdownTramHaiQuan(kqHeadless);

    t(
      'chayTramHaiQuanHeadless (mock Playwright): dùng đúng 1 context/1 page, nghỉ >= 1500ms giữa 2 trang, lọc trùng sổ + nhân sự nội bộ',
      kqHeadless.trang_thai === 'OK' &&
        contextsCreated === 1 &&
        pagesCreated === 1 &&
        contextClosed === true &&
        browserClosed === true &&
        sleeps2Url.length === 1 &&
        sleeps2Url[0] === MIN_DELAY_GIUA_TRANG_MS &&
        kqHeadless.thong_ke.moi === 2 &&
        kqHeadless.thong_ke.bo_qua_da_co === 1 &&
        kqHeadless.thong_ke.ngoai_pham_vi === 1 &&
        kqHeadless.moi.some((x) => x.soHieu === '24500/CHQ-NVTHQ' && x.pdfUrl?.includes('VB_24500.pdf')) &&
        kqHeadless.moi.some((x) => x.soHieu === '3120/QĐ-CHQ' && x.pdfUrl?.includes('QD_3120.pdf')) &&
        mdHq.includes('## Trạm Hải quan Headless'),
      JSON.stringify(kqHeadless)
    );

    // Chạy cầu nối sang chayNapStubRadar như workflow tram-hai-quan-tuan.yml
    const radarHqFile = join(workDir, 'tram-hai-quan.json');
    writeFileSync(radarHqFile, JSON.stringify(kqHeadless, null, 2), 'utf8');
    const kqStubHq = await chayNapStubRadar({
      tuRadarPath: radarHqFile,
      root: tmpRepo,
      khongLayPdfUrl: true,
      today: '2026-11-26',
    });

    t(
      'Cầu nối tram-hai-quan-headless -> nap-stub-radar: tạo đủ 2 stub Hải quan kèm PDF bậc A files.customs.gov.vn và pass kiemTra 0 lỗi',
      kqStubHq.thong_ke.da_tao === 2 &&
        kqStubHq.thong_ke.co_pdf_bac_a === 2 &&
        existsSync(join(tmpRepo, 'registry', 'van-ban', '24500-chq-nvthq-2026.yaml')) &&
        existsSync(join(tmpRepo, 'registry', 'van-ban', '3120-qd-chq-2026.yaml')) &&
        kiemTra(napSo(tmpRepo), { root: tmpRepo }).loi.length === 0,
      JSON.stringify(kqStubHq)
    );

    // 5. Thiếu gói playwright cục bộ -> trả THIEU_PLAYWRIGHT êm ái + docThamSoCli
    const kqThieuPw = await chayTramHaiQuanHeadless({
      root: tmpRepo,
      playwrightLoader: async () => {
        const err = new Error("Cannot find package 'playwright'");
        err.code = 'ERR_MODULE_NOT_FOUND';
        throw err;
      },
    });
    const parsedCli = docThamSoCli([
      '--url',
      'https://www.customs.gov.vn/index.jsp?pageId=8&cid=1294',
      '--delay-ms=2000',
      '--bo-qua-json',
      'data/radar-bo-qua.json',
      '--bat-buoc-playwright',
      '--json',
      '--markdown',
      '/tmp/hq.md',
    ]);

    t(
      'Thiếu playwright cục bộ trả THIEU_PLAYWRIGHT không văng stack trace & docThamSoCli phân tích đúng cờ CLI',
      kqThieuPw.trang_thai === 'THIEU_PLAYWRIGHT' &&
        kqThieuPw.canh_bao_tram[0]?.ma === 'THIEU_PLAYWRIGHT' &&
        parsedCli.urls.length === 1 &&
        parsedCli.delayMs === 2000 &&
        parsedCli.batBuocPlaywright === true &&
        parsedCli.json === true &&
        parsedCli.markdown === '/tmp/hq.md'
    );

    // 6. Test V1: LOI_TRAM và KHONG_CO_DU_LIEU dù chạy kèm --khong-chan-mang vẫn để lại tín hiệu cảnh báo rõ
    const cbLoi = taoDongCanhBaoTram({
      trang_thai: 'LOI_TRAM',
      loi_tram: [{ ma: 'LOI_DIEU_HUONG', loi: 'net::ERR_CONNECTION_TIMED_OUT' }],
      canh_bao_tram: [],
    });
    const cbEmpty = taoDongCanhBaoTram({
      trang_thai: 'KHONG_CO_DU_LIEU',
      loi_tram: [],
      canh_bao_tram: [{ ma: 'KHONG_CO_MUC_VAN_BAN', loi: '0 mục XHR/DOM' }],
    });
    const cbOk = taoDongCanhBaoTram({ trang_thai: 'OK', loi_tram: [], canh_bao_tram: [] });
    t(
      'V1: taoDongCanhBaoTram lộ rõ trạng thái & phát ::warning:: cho LOI_TRAM và KHONG_CO_DU_LIEU, im khi OK',
      cbLoi?.trang_thai === 'LOI_TRAM'
      && cbLoi.log.includes('trang_thai=LOI_TRAM')
      && cbLoi.actionsWarning.startsWith('::warning::')
      && cbEmpty?.trang_thai === 'KHONG_CO_DU_LIEU'
      && cbEmpty.log.includes('trang_thai=KHONG_CO_DU_LIEU')
      && cbEmpty.actionsWarning.startsWith('::warning::')
      && cbOk === null,
    );

    // 7. #1125: page.content() ném lỗi navigating and changing the content lần đầu -> chờ ổn định + thử lại -> OK
    const { tmpRepo: tmpRepoNav } = taoRepoTam();
    let contentCalls = 0;
    const waitLoadCalls = [];
    const navRetrySleeps = [];
    const kqNavRetry = await chayTramHaiQuanHeadless({
      urls: [NGUON_HAI_QUAN_VB_MOI],
      root: tmpRepoNav,
      sleepFn: async (ms) => {
        navRetrySleeps.push(ms);
      },
      playwrightLoader: async () => ({
        chromium: {
          launch: async () => ({
            newContext: async () => ({
              newPage: async () => ({
                on: () => {},
                goto: async () => ({ status: () => 200 }),
                url: () => NGUON_HAI_QUAN_VB_MOI,
                title: async () => 'Hải Quan Việt Nam',
                waitForLoadState: async (state, opts) => {
                  waitLoadCalls.push({ state, opts });
                },
                content: async () => {
                  contentCalls += 1;
                  if (contentCalls === 1) {
                    throw new Error(
                      'page.content: Unable to retrieve content because the page is navigating and changing the content.'
                    );
                  }
                  return sampleRenderedDom;
                },
              }),
              close: async () => {},
            }),
            close: async () => {},
          }),
        },
      }),
    });

    t(
      '#1125: page.content() lỗi đang điều hướng lần 1 -> chờ + đọc lại lần 2 -> trang_thai OK, trích đủ văn bản (0 LOI_DIEU_HUONG)',
      kqNavRetry.trang_thai === 'OK' &&
        kqNavRetry.loi_tram.length === 0 &&
        contentCalls === 2 &&
        waitLoadCalls.length === 1 &&
        waitLoadCalls[0].state === 'domcontentloaded' &&
        navRetrySleeps.includes(600) &&
        kqNavRetry.thong_ke.moi === 2 &&
        kqNavRetry.moi.some((x) => x.soHieu === '24500/CHQ-NVTHQ') &&
        kqNavRetry.moi.some((x) => x.soHieu === '3120/QĐ-CHQ'),
      JSON.stringify({ kqNavRetry, contentCalls, waitLoadCalls, navRetrySleeps })
    );

    // 8. #1125 biên an toàn: mock không có waitForLoadState vẫn chịu lỗi Execution context was destroyed ở title(), và dừng sau tối đa 3 lần thử
    let titleCalls = 0;
    const noWaitSleeps = [];
    const kqNoWaitHelper = await chayTramHaiQuanHeadless({
      urls: [NGUON_HAI_QUAN_VB_MOI],
      root: tmpRepo,
      sleepFn: async (ms) => {
        noWaitSleeps.push(ms);
      },
      playwrightLoader: async () => ({
        chromium: {
          launch: async () => ({
            newContext: async () => ({
              newPage: async () => ({
                on: () => {},
                goto: async () => ({ status: () => 200 }),
                url: () => NGUON_HAI_QUAN_VB_MOI,
                title: async () => {
                  titleCalls += 1;
                  if (titleCalls === 1) {
                    throw new Error('Execution context was destroyed, most likely because of a navigation.');
                  }
                  return 'Hải Quan Việt Nam';
                },
                content: async () => sampleRenderedDom,
              }),
              close: async () => {},
            }),
            close: async () => {},
          }),
        },
      }),
    });

    let fail3Calls = 0;
    const fail3Sleeps = [];
    const kqFail3 = await chayTramHaiQuanHeadless({
      urls: [NGUON_HAI_QUAN_VB_MOI],
      root: tmpRepo,
      sleepFn: async (ms) => {
        fail3Sleeps.push(ms);
      },
      playwrightLoader: async () => ({
        chromium: {
          launch: async () => ({
            newContext: async () => ({
              newPage: async () => ({
                on: () => {},
                goto: async () => ({ status: () => 200 }),
                url: () => NGUON_HAI_QUAN_VB_MOI,
                title: async () => 'Hải Quan Việt Nam',
                content: async () => {
                  fail3Calls += 1;
                  throw new Error(
                    'page.content: Unable to retrieve content because the page is navigating and changing the content.'
                  );
                },
              }),
              close: async () => {},
            }),
            close: async () => {},
          }),
        },
      }),
    });

    t(
      '#1125 biên an toàn: mock thiếu waitForLoadState vẫn hồi phục ở page.title() và dừng đúng sau 3 lần thử khi lỗi kéo dài',
      kqNoWaitHelper.trang_thai === 'OK' &&
        titleCalls === 2 &&
        noWaitSleeps.length === 1 &&
        noWaitSleeps[0] === 600 &&
        kqFail3.trang_thai === 'LOI_TRAM' &&
        fail3Calls === 3 &&
        fail3Sleeps.length === 2 &&
        kqFail3.loi_tram[0]?.ma === 'LOI_DIEU_HUONG',
      JSON.stringify({ kqNoWaitHelper, titleCalls, kqFail3, fail3Calls, fail3Sleeps })
    );

    // 9. #1231: XHR chữ HOA thực tế từ customs.gov.vn + URL tiếng Việt có dấu + ô tìm kiếm #mainCaptcha không chặn sai
    const liveUppercasePayload = JSON.stringify([
      {
        MA: '107268',
        SO_HIEU: '25616/TB-CHQ',
        NOI_DUNG_TOM_TAT: 'Thông báo phát hành ấn chỉ bán thu tiền',
        NGAY_BAN_HANH: '17/12/2026',
        NGUOI_KY: 'null',
        DUONG_DAN_FILE_DINH_KEM: '/CustomsCMS/TONG_CUC/2026/12/18/VB_25616.pdf,/CustomsCMS/TONG_CUC/2026/12/18/phụ lục 01.pdf',
      },
      {
        MA: '107269',
        SO_HIEU: '2029/QĐ-CHQ',
        NOI_DUNG_TOM_TAT: 'Quyết định kiểm tra sau thông quan hàng hóa xuất nhập khẩu',
        NGAY_BAN_HANH: 'null',
        DUONG_DAN_FILE_DINH_KEM: 'null',
      },
    ]);
    const liveJsonParsed = trichMucTuJsonHaiQuan(liveUppercasePayload);
    const loadedFormWithTable = phatHienChanCaptcha({
      status: 200,
      title: 'Hải Quan Việt Nam',
      url: NGUON_HAI_QUAN_VB_MOI,
      html: '<div id="main"><div class="col-xs-2" id="mainCaptcha2"></div><input id="check-input2" placeholder="Captcha"><div id="mainCaptcha"><img src="x"></div><input id="check-input" placeholder="Captcha"><table id="tbl-lich"><tbody><tr><td>2029/QĐ-CHQ</td></tr></tbody></table></div>',
    });
    const blockedCaptchaWithoutTable = phatHienChanCaptcha({
      status: 200,
      title: 'Hải Quan Việt Nam',
      url: NGUON_HAI_QUAN_VB_MOI,
      html: '<div id="main"><div id="mainCaptcha"><img src="x"></div><input id="check-input" placeholder="Captcha"></div>',
    });
    const blockedEmptyTableWithOtherTable = phatHienChanCaptcha({
      status: 200,
      title: 'Hải Quan Việt Nam',
      url: NGUON_HAI_QUAN_VB_MOI,
      html: '<div id="main"><div id="mainCaptcha2"></div><table id="tbl-lich"><tbody></tbody></table><footer><table><tr><td>footer</td></tr></table></footer></div>',
    });
    const blockedNestedTurnstile = phatHienChanCaptcha({
      status: 200,
      title: 'Hải Quan Việt Nam',
      url: NGUON_HAI_QUAN_VB_MOI,
      html: '<div id="main"><div id="mainCaptcha"><div class="cf-turnstile"></div></div><table id="tbl-lich"><tbody><tr><td>2029/QĐ-CHQ</td></tr></tbody></table></div>',
    });
    let usedWaitUntilDomContentLoaded = false;
    let calledWaitForSelector = false;
    const kqLiveSchema = await chayTramHaiQuanHeadless({
      urls: [NGUON_HAI_QUAN_VB_MOI],
      root: tmpRepo,
      playwrightLoader: async () => ({
        chromium: {
          launch: async () => ({
            newContext: async () => ({
              newPage: async () => {
                let onRes = null;
                return {
                  on: (evt, fn) => { if (evt === 'response') onRes = fn; },
                  goto: async (_u, opts) => {
                    usedWaitUntilDomContentLoaded = opts?.waitUntil === 'domcontentloaded';
                    return { status: () => 200 };
                  },
                  waitForSelector: async (sel) => {
                    calledWaitForSelector = sel.includes('#tbl-lich');
                    if (onRes) {
                      await onRes({
                        url: () => 'https://www.customs.gov.vn/bridge?url=/customs/api/lay_van_ban',
                        status: () => 200,
                        headers: () => ({ 'content-type': 'application/json' }),
                        text: async () => liveUppercasePayload,
                      });
                    }
                  },
                  url: () => NGUON_HAI_QUAN_VB_MOI,
                  title: async () => 'Hải Quan Việt Nam',
                  content: async () => '<div id="main"><div id="mainCaptcha"></div><table id="tbl-lich"><tbody><tr><td>2029/QĐ-CHQ</td></tr></tbody></table></div>',
                };
              },
              close: async () => {},
            }),
            close: async () => {},
          }),
        },
      }),
    });
    t(
      '#1231: trichMucTuJsonHaiQuan đọc chuẩn SO_HIEU/MA/DUONG_DAN_FILE_DINH_KEM chữ HOA, bỏ "null", chờ #tbl-lich và không báo giả #mainCaptcha khi bảng đã tải',
      liveJsonParsed.length === 2
        && liveJsonParsed[0].soHieu === '25616/TB-CHQ'
        && liveJsonParsed[0].url === 'https://www.customs.gov.vn/index.jsp?pageId=3&id=107268&cid=1294'
        && liveJsonParsed[0].pdfUrl === 'https://files.customs.gov.vn/CustomsCMS/TONG_CUC/2026/12/18/VB_25616.pdf'
        && liveJsonParsed[1].ngay === ''
        && !('pdfUrl' in liveJsonParsed[1])
        && loadedFormWithTable.biChan === false
        && blockedCaptchaWithoutTable.biChan === true
        && blockedEmptyTableWithOtherTable.biChan === true
        && blockedNestedTurnstile.biChan === true
        && usedWaitUntilDomContentLoaded === true
        && calledWaitForSelector === true
        && kqLiveSchema.trang_thai === 'OK'
        && kqLiveSchema.moi.some((x) => x.soHieu === '2029/QĐ-CHQ'),
      JSON.stringify({ liveJsonParsed, loadedFormWithTable, blockedCaptchaWithoutTable, blockedEmptyTableWithOtherTable, blockedNestedTurnstile, kqLiveSchema }),
    );

    // 10. Chặn nhiễu nội bộ / PII cá biệt (không cắt nhầm VBQPPL NĐ-CP/TT-BTC/TK thu NSNN), chặn polyfill.io và chuẩn hoá "3558 . / QĐ-BTC" -> "3558/QĐ-BTC"
    let calledRouteAbort = false;
    const noiseAndDotPayload = JSON.stringify([
      { MA: '1', SO_HIEU: '3558 . / QĐ-BTC', NOI_DUNG_TOM_TAT: 'Về việc công bố thủ tục hành chính trong lĩnh vực hải quan', NGAY_BAN_HANH: '10/12/2026' },
      { MA: '2', SO_HIEU: '25657/TB-CHQ', NOI_DUNG_TOM_TAT: 'Thông báo kết quả xác định trước mã số', NGAY_BAN_HANH: '21/12/2026' },
      { MA: '3', SO_HIEU: '6110/TB-CKKV2', NOI_DUNG_TOM_TAT: 'TB tạm hoãn xuất cảnh đối với cá nhân chủ sở hữu hưởng lợi', NGAY_BAN_HANH: '18/12/2026' },
      { MA: '4', SO_HIEU: '127/QĐ-HQGADĐ', NOI_DUNG_TOM_TAT: 'Cưỡng chế thi hành quyết định hành chính về quản lý thuế bằng biện pháp dừng làm thủ tục hải quan', NGAY_BAN_HANH: '15/12/2026' },
      { MA: '5', SO_HIEU: '1973/QĐ-CHQ', NOI_DUNG_TOM_TAT: 'Về việc công bố công khai điều chỉnh dự toán chi ngân sách nhà nước năm 2026 của Cục Hải quan', NGAY_BAN_HANH: '09/12/2026' },
      { MA: '6', SO_HIEU: '34549/HQKV2-VP', NOI_DUNG_TOM_TAT: 'V/v mời báo giá cung cấp dịch vụ sửa chữa thiết bị', NGAY_BAN_HANH: '17/12/2026' },
      { MA: '7', SO_HIEU: '275/TB-HQKV18', NOI_DUNG_TOM_TAT: 'V/v Giới thiệu chức danh và chữ ký cán bộ Lãnh đạo', NGAY_BAN_HANH: '16/12/2026' },
      { MA: '8', SO_HIEU: '127/2013/NĐ-CP', NOI_DUNG_TOM_TAT: 'Quy định xử phạt vi phạm hành chính và cưỡng chế thi hành quyết định hành chính trong lĩnh vực hải quan', NGAY_BAN_HANH: '15/10/2013' },
      { MA: '9', SO_HIEU: '49/2025/NĐ-CP', NOI_DUNG_TOM_TAT: 'Quy định về ngưỡng áp dụng tạm hoãn xuất cảnh đối với người nộp thuế xuất nhập khẩu', NGAY_BAN_HANH: '28/02/2025' },
      { MA: '10', SO_HIEU: '25336/TB-CHQ', NOI_DUNG_TOM_TAT: 'Về thông tin tài khoản thu NSNN (HQKV XV)', NGAY_BAN_HANH: '11/12/2026' },
    ]);
    const kqClean = await chayTramHaiQuanHeadless({
      urls: [NGUON_HAI_QUAN_VB_MOI],
      root: tmpRepo,
      playwrightLoader: async () => ({
        chromium: {
          launch: async () => ({
            newContext: async () => ({
              newPage: async () => {
                let onRes = null;
                return {
                  route: async (re, handler) => {
                    if (re instanceof RegExp && re.test('https://cdn.polyfill.io/v2/polyfill.min.js')) {
                      await handler({ abort: async () => { calledRouteAbort = true; } });
                    }
                  },
                  on: (evt, fn) => { if (evt === 'response') onRes = fn; },
                  goto: async () => ({ status: () => 200 }),
                  waitForSelector: async () => {
                    if (onRes) {
                      await onRes({
                        url: () => 'https://www.customs.gov.vn/bridge?url=/customs/api/lay_van_ban',
                        status: () => 200,
                        headers: () => ({ 'content-type': 'application/json' }),
                        text: async () => noiseAndDotPayload,
                      });
                    }
                  },
                  url: () => NGUON_HAI_QUAN_VB_MOI,
                  title: async () => 'Hải Quan Việt Nam',
                  content: async () => '<div id="main"><table id="tbl-lich"><tbody><tr><td>3558 . / QĐ-BTC</td></tr></tbody></table></div>',
                };
              },
              close: async () => {},
            }),
            close: async () => {},
          }),
        },
      }),
    });
    const cleanSoHieu = kqClean.moi.map((x) => x.soHieu);
    t(
      '#1231 lọc đúng PII/nội bộ cá biệt (0 cắt VBQPPL NĐ-CP/TK thu NSNN), chặn polyfill.io và chuẩn hoá "3558 . / QĐ-BTC" -> 3558/QĐ-BTC',
      calledRouteAbort === true
        && kqClean.trang_thai === 'OK'
        && cleanSoHieu.length === 5
        && cleanSoHieu.includes('3558/QĐ-BTC')
        && cleanSoHieu.includes('25657/TB-CHQ')
        && cleanSoHieu.includes('127/2013/NĐ-CP')
        && cleanSoHieu.includes('49/2025/NĐ-CP')
        && cleanSoHieu.includes('25336/TB-CHQ')
        && kqClean.ngoai_pham_vi.length === 5,
      JSON.stringify({ calledRouteAbort, cleanSoHieu, ngoai: kqClean.ngoai_pham_vi.map((x) => x.soHieu) }),
    );

    // 11. #1231 API-first: lay_van_ban chạy trực tiếp bằng fetchFn KHÔNG cần Playwright + lọc nhiễu biên lai/cơ cấu đội HQ khu vực + nhận diện DOM ul.vanban-list-relate
    let pwCalledOnApiOk = false;
    const apiNoisePayload = JSON.stringify([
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
        NOI_DUNG_TOM_TAT: 'Thông báo phát hành biên lai thu thuế, phí hải quan điện tử của Công ty cổ phần X',
        NGAY_BAN_HANH: '22/12/2026',
      },
      {
        MA: '107351',
        SO_HIEU: '2054/QĐ-CHQ',
        NOI_DUNG_TOM_TAT: 'Quy định Văn phòng, Phòng, Đội và Hải quan cửa khẩu/ngoài cửa khẩu thuộc Hải quan khu vực',
        NGAY_BAN_HANH: '22/12/2026',
      },
      {
        MA: '107361',
        SO_HIEU: '2060/QĐ-CHQ',
        NOI_DUNG_TOM_TAT: 'Quy định chức năng, nhiệm vụ, quyền hạn của Hải quan cửa khẩu/ngoài cửa khẩu thuộc Hải quan khu vực',
        NGAY_BAN_HANH: '22/12/2026',
      },
    ]);
    const kqApiFirst = await chayTramHaiQuanHeadless({
      root: tmpRepo,
      fetchFn: async (url, opts) => {
        if (url.includes('lay_van_ban') && opts?.method === 'POST') {
          return { ok: true, status: 200, text: async () => apiNoisePayload };
        }
        return { ok: false, status: 404, text: async () => '' };
      },
      playwrightLoader: async () => {
        pwCalledOnApiOk = true;
        throw new Error('Không được phép gọi Playwright khi API lay_van_ban đã thành công');
      },
    });
    const domListItems = trichMucTuDomHaiQuan(
      '<ul class="vanban-list-relate"><li><a class="doc-title" href="/index.jsp?pageId=3&aid=107336">25810/TB-CHQ: Thông báo kết quả xác định trước mã số (24/12/2026)</a></li></ul>'
    );
    t(
      '#1231 API-first: ưu tiên POST lay_van_ban không cần Playwright, chặn nhiễu biên lai/cơ cấu Hải quan khu vực và đọc DOM ul.vanban-list-relate',
      pwCalledOnApiOk === false
        && kqApiFirst.trang_thai === 'OK'
        && kqApiFirst.moi.map((x) => x.soHieu).join(',') === '25810/TB-CHQ'
        && kqApiFirst.ngoai_pham_vi.length === 3
        && domListItems.length === 1
        && domListItems[0].soHieu === '25810/TB-CHQ',
      JSON.stringify({ pwCalledOnApiOk, kqApiFirst: kqApiFirst.moi, ngoai: kqApiFirst.ngoai_pham_vi, domListItems }),
    );
  } finally {
    for (const d of tmpDirs) {
      rmSync(d, { recursive: true, force: true });
    }
  }

  return { pass, fail };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { pass, fail } = await chayTestTramHaiQuanHeadless();
  console.log(`TONG (tram-hai-quan-headless): ${pass} PASS, ${fail} FAIL`);
  process.exit(fail > 0 ? 1 : 0);
}

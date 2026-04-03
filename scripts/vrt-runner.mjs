import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { loadConfig } from './load-config.mjs';

const mode = process.argv[2] || 'after';
const cliArgs = process.argv.slice(3);
const config = loadConfig();

const beforeDir = path.join(config.outputDir, 'before');
const afterRootDir = path.join(config.outputDir, 'after');
const diffRootDir = path.join(config.outputDir, 'diff');
const reportDir = path.join(config.outputDir, 'reports');

function ensureDir(targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
}

function nowRunId() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}-${hh}${mi}${ss}`;
}

function getLatestAfterRunId() {
  if (!fs.existsSync(afterRootDir)) return null;
  const runs = fs
    .readdirSync(afterRootDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  return runs.at(-1) || null;
}

function resolveUrl(baseUrl, pagePath) {
  if (/^https?:\/\//.test(pagePath)) return pagePath;
  return new URL(pagePath, baseUrl).toString();
}

function buildImageName(pageId, viewportId) {
  return `${pageId}__${viewportId}.png`;
}

function parseCliOptions(args) {
  let runId = null;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith('--runId=')) {
      runId = arg.slice('--runId='.length).trim() || null;
      continue;
    }
    if (arg.startsWith('--run-id=')) {
      runId = arg.slice('--run-id='.length).trim() || null;
      continue;
    }
    if ((arg === '--runId' || arg === '--run-id') && args[i + 1]) {
      runId = String(args[i + 1]).trim() || null;
      i += 1;
    }
  }

  return { runId };
}

async function hideSelectors(page, selectors) {
  if (!Array.isArray(selectors) || selectors.length === 0) return;
  await page.evaluate((items) => {
    for (const selector of items) {
      document.querySelectorAll(selector).forEach((el) => {
        el.style.visibility = 'hidden';
      });
    }
  }, selectors);
}

async function stabilizePage(page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        caret-color: transparent !important;
      }
    `
  });
}

function normalizeWaitCondition(condition) {
  if (typeof condition === 'string') {
    return {
      selector: condition,
      state: 'visible'
    };
  }

  if (condition && typeof condition === 'object' && typeof condition.selector === 'string') {
    return {
      selector: condition.selector,
      state: condition.state || 'visible',
      timeoutMs: typeof condition.timeoutMs === 'number' ? condition.timeoutMs : undefined
    };
  }

  return null;
}

async function waitForPageReady(page, item) {
  const defaultTimeoutMs =
    typeof item.waitTimeoutMs === 'number'
      ? item.waitTimeoutMs
      : typeof config.waitTimeoutMs === 'number'
        ? config.waitTimeoutMs
        : 15000;

  if (typeof item.waitForSelector === 'string' && item.waitForSelector.trim() !== '') {
    await page.waitForSelector(item.waitForSelector, { timeout: defaultTimeoutMs, state: 'visible' });
  }

  if (Array.isArray(item.waitForSelectors) && item.waitForSelectors.length > 0) {
    for (const rawCondition of item.waitForSelectors) {
      const condition = normalizeWaitCondition(rawCondition);
      if (!condition) {
        continue;
      }

      await page.waitForSelector(condition.selector, {
        timeout: condition.timeoutMs ?? defaultTimeoutMs,
        state: condition.state
      });
    }
  }
}

async function capture(targetDir) {
  ensureDir(targetDir);

  const browser = await chromium.launch({ headless: true });
  const records = [];

  for (const viewport of config.viewports) {
    const context = await browser.newContext({
      viewport: {
        width: viewport.width,
        height: viewport.height
      }
    });
    const page = await context.newPage();

    for (const item of config.pages) {
      const id = item.id || item.name;
      if (!id) {
        throw new Error('各ページには id または name を設定してください。');
      }

      const targetUrl = resolveUrl(config.baseUrl, item.path || item.url || '/');
      await page.goto(targetUrl, { waitUntil: config.waitUntil });
      await waitForPageReady(page, item);

      const delayMs = typeof item.delayMs === 'number' ? item.delayMs : config.delayMs;
      if (delayMs > 0) {
        await page.waitForTimeout(delayMs);
      }

      await stabilizePage(page);

      const hideList = [
        ...(Array.isArray(config.hideSelectors) ? config.hideSelectors : []),
        ...(Array.isArray(item.hideSelectors) ? item.hideSelectors : [])
      ];
      await hideSelectors(page, hideList);

      const outputPath = path.join(targetDir, buildImageName(id, viewport.id));
      if (typeof item.screenshotSelector === 'string' && item.screenshotSelector.trim() !== '') {
        const targetElement = page.locator(item.screenshotSelector).first();
        await targetElement.waitFor({ state: 'visible', timeout: 15000 });
        await targetElement.screenshot({ path: outputPath });
      } else {
        await page.screenshot({
          path: outputPath,
          fullPage: typeof item.fullPage === 'boolean' ? item.fullPage : config.fullPage
        });
      }

      records.push({
        id,
        viewportId: viewport.id,
        viewport,
        url: targetUrl,
        image: outputPath
      });
    }

    await context.close();
  }

  await browser.close();

  return records;
}

function compareImages(beforePath, afterPath, diffPath) {
  const beforePng = PNG.sync.read(fs.readFileSync(beforePath));
  const afterPng = PNG.sync.read(fs.readFileSync(afterPath));

  if (beforePng.width !== afterPng.width || beforePng.height !== afterPng.height) {
    return {
      ok: false,
      reason: 'image_size_mismatch',
      beforeSize: `${beforePng.width}x${beforePng.height}`,
      afterSize: `${afterPng.width}x${afterPng.height}`
    };
  }

  const { width, height } = beforePng;
  const diffPng = new PNG({ width, height });

  const diffPixels = pixelmatch(beforePng.data, afterPng.data, diffPng.data, width, height, {
    threshold: config.pixelmatchThreshold
  });

  ensureDir(path.dirname(diffPath));
  fs.writeFileSync(diffPath, PNG.sync.write(diffPng));

  const totalPixels = width * height;
  const diffRatio = totalPixels === 0 ? 0 : diffPixels / totalPixels;

  return {
    ok: true,
    diffPixels,
    totalPixels,
    diffRatio
  };
}

function writeReport(runId, summary) {
  ensureDir(reportDir);

  const jsonPath = path.join(reportDir, `${runId}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(summary, null, 2), 'utf8');

  const lines = [];
  lines.push(`# VRT Report (${runId})`);
  lines.push('');
  lines.push(`- mode: ${summary.mode}`);
  lines.push(`- baseUrl: ${summary.baseUrl}`);
  lines.push(`- threshold: ${summary.threshold}`);
  lines.push(`- total: ${summary.total}`);
  lines.push(`- failed: ${summary.failed}`);
  lines.push('');
  lines.push('| viewport | page | diff ratio | result | note |');
  lines.push('|---|---|---:|---|---|');

  for (const item of summary.items) {
    lines.push(
      `| ${item.viewportId} (${item.viewport.width}x${item.viewport.height}) | ${item.id} | ${item.diffRatio ?? '-'} | ${item.result} | ${item.note || ''} |`
    );
  }

  const mdPath = path.join(reportDir, `${runId}.md`);
  fs.writeFileSync(mdPath, `${lines.join('\n')}\n`, 'utf8');

  return { jsonPath, mdPath };
}

async function runBefore() {
  ensureDir(beforeDir);
  const records = await capture(beforeDir);
  console.log(
    `before capture completed: ${records.length} images (${config.pages.length} pages x ${config.viewports.length} viewports)`
  );
}

async function runAfter() {
  const runId = nowRunId();
  const afterDir = path.join(afterRootDir, runId);
  const records = await capture(afterDir);
  console.log(
    `after capture completed: ${records.length} images (${config.pages.length} pages x ${config.viewports.length} viewports)`
  );
  console.log(`runId: ${runId}`);
  console.log('diff を作成するには npm run vrt:compare を実行してください。');
}

async function runCompare() {
  const options = parseCliOptions(cliArgs);
  const runId = options.runId || getLatestAfterRunId();
  if (!runId) {
    throw new Error('after run が存在しません。まず npm run vrt:after を実行してください。');
  }

  const afterDir = path.join(afterRootDir, runId);
  if (!fs.existsSync(afterDir)) {
    throw new Error(`指定した runId が見つかりません: ${runId}`);
  }
  const diffDir = path.join(diffRootDir, runId);
  const items = [];
  let failed = 0;

  for (const viewport of config.viewports) {
    for (const pageConfig of config.pages) {
      const id = pageConfig.id || pageConfig.name;
      if (!id) {
        throw new Error('各ページには id または name を設定してください。');
      }

      const imageName = buildImageName(id, viewport.id);
      const beforePath = path.join(beforeDir, imageName);
      const afterPath = path.join(afterDir, imageName);
      const diffPath = path.join(diffDir, imageName);

      if (!fs.existsSync(beforePath) || !fs.existsSync(afterPath)) {
        failed += 1;
        items.push({
          id,
          viewportId: viewport.id,
          viewport,
          result: 'FAILED',
          note: 'before or after image not found'
        });
        continue;
      }

      const compared = compareImages(beforePath, afterPath, diffPath);
      if (!compared.ok) {
        failed += 1;
        items.push({
          id,
          viewportId: viewport.id,
          viewport,
          result: 'FAILED',
          note: compared.reason
        });
        continue;
      }

      const isFail = compared.diffRatio > config.diffRatioThreshold;
      if (isFail) failed += 1;

      items.push({
        id,
        viewportId: viewport.id,
        viewport,
        result: isFail ? 'FAILED' : 'PASSED',
        diffRatio: Number(compared.diffRatio.toFixed(6)),
        note: `${compared.diffPixels}/${compared.totalPixels}`
      });
    }
  }

  const summary = {
    runId,
    mode: 'compare',
    baseUrl: config.baseUrl,
    threshold: config.diffRatioThreshold,
    total: items.length,
    failed,
    items
  };

  const report = writeReport(runId, summary);
  console.log(`compare completed: ${runId}`);
  console.log(`report: ${report.mdPath}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

function listRuns() {
  if (!fs.existsSync(afterRootDir)) {
    console.log('after runs: 0');
    return;
  }
  const runs = fs
    .readdirSync(afterRootDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  console.log(`after runs: ${runs.length}`);
  for (const run of runs) {
    console.log(`- ${run}`);
  }
}

(async () => {
  if (mode === 'before') {
    await runBefore();
    return;
  }
  if (mode === 'after') {
    await runAfter();
    return;
  }
  if (mode === 'compare') {
    await runCompare();
    return;
  }
  if (mode === 'list-runs') {
    listRuns();
    return;
  }

  throw new Error(`unknown mode: ${mode}`);
})().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

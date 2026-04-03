import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const rootDir = path.resolve(path.join(import.meta.dirname, '..'));
const envPath = path.join(rootDir, '.env');

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

function parseBool(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

function parseNumber(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseList(value, fallback = []) {
  if (!value) return fallback;
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function mergePages(basePages, overridePages) {
  if (!Array.isArray(basePages) && !Array.isArray(overridePages)) return [];
  if (!Array.isArray(overridePages) || overridePages.length === 0) {
    return Array.isArray(basePages) ? basePages : [];
  }
  return overridePages;
}

function normalizeViewportId(rawId, fallbackId) {
  const source = String(rawId || fallbackId || '')
    .trim()
    .toLowerCase();
  const normalized = source.replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return normalized || String(fallbackId);
}

function normalizeViewportItem(item, fallbackId) {
  if (!item || typeof item !== 'object') return null;

  const width = Number(item.width);
  const height = Number(item.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }

  return {
    id: normalizeViewportId(item.id, fallbackId),
    width,
    height
  };
}

function parseViewportEnvList(value) {
  const tokens = parseList(value, []);
  const viewports = [];

  for (const token of tokens) {
    const matched = token.match(/^([a-zA-Z0-9_-]+):(\d+)x(\d+)$/);
    if (!matched) continue;

    const [, rawId, rawWidth, rawHeight] = matched;
    const width = Number(rawWidth);
    const height = Number(rawHeight);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      continue;
    }

    viewports.push({
      id: normalizeViewportId(rawId, `viewport-${viewports.length + 1}`),
      width,
      height
    });
  }

  return viewports;
}

function resolveViewports(jsonConfig) {
  const envViewports = parseViewportEnvList(process.env.WPVRT_VIEWPORTS);
  if (envViewports.length > 0) {
    return envViewports;
  }

  if (Array.isArray(jsonConfig.viewports) && jsonConfig.viewports.length > 0) {
    const normalized = jsonConfig.viewports
      .map((item, index) => normalizeViewportItem(item, `viewport-${index + 1}`))
      .filter(Boolean);

    if (normalized.length > 0) {
      return normalized;
    }
  }

  return [
    {
      id: 'desktop',
      width: parseNumber(process.env.WPVRT_VIEWPORT_WIDTH, jsonConfig.viewport?.width ?? 1440),
      height: parseNumber(process.env.WPVRT_VIEWPORT_HEIGHT, jsonConfig.viewport?.height ?? 900)
    }
  ];
}

function getPageId(page) {
  if (!page || typeof page !== 'object') return '';
  const source =
    typeof page.id === 'string' && page.id.trim() !== ''
      ? page.id
      : typeof page.name === 'string' && page.name.trim() !== ''
        ? page.name
        : '';
  return source.trim();
}

function ensureUniqueIds(items, kind) {
  const seen = new Set();
  for (const id of items) {
    if (seen.has(id)) {
      throw new Error(`${kind} の id が重複しています: ${id}`);
    }
    seen.add(id);
  }
}

export function loadConfig() {
  const configDir = path.join(rootDir, 'config');
  const siteJsonPath = path.join(configDir, 'site.json');
  const siteLocalJsonPath = path.join(configDir, 'site.local.json');

  const siteConfig = readJsonIfExists(siteJsonPath);
  const siteLocalConfig = readJsonIfExists(siteLocalJsonPath);

  const jsonConfig = {
    ...siteConfig,
    ...siteLocalConfig,
    pages: mergePages(siteConfig.pages, siteLocalConfig.pages)
  };

  const baseUrl = process.env.WPVRT_BASE_URL || jsonConfig.baseUrl || '';

  if (!baseUrl) {
    throw new Error(
      'baseUrl が未設定です。.env の WPVRT_BASE_URL または config/site.json の baseUrl を設定してください。'
    );
  }

  const viewports = resolveViewports(jsonConfig);

  const config = {
    rootDir,
    outputDir: path.join(rootDir, 'artifacts'),
    baseUrl,
    viewport: {
      width: viewports[0].width,
      height: viewports[0].height
    },
    viewports,
    fullPage: parseBool(process.env.WPVRT_FULL_PAGE, jsonConfig.fullPage ?? true),
    waitUntil: process.env.WPVRT_WAIT_UNTIL || jsonConfig.waitUntil || 'networkidle',
    waitTimeoutMs: parseNumber(process.env.WPVRT_WAIT_TIMEOUT_MS, jsonConfig.waitTimeoutMs ?? 15000),
    delayMs: parseNumber(process.env.WPVRT_DELAY_MS, jsonConfig.delayMs ?? 300),
    hideSelectors: [
      ...(Array.isArray(jsonConfig.hideSelectors) ? jsonConfig.hideSelectors : []),
      ...parseList(process.env.WPVRT_HIDE_SELECTORS)
    ],
    diffRatioThreshold: parseNumber(
      process.env.WPVRT_DIFF_RATIO_THRESHOLD,
      jsonConfig.diffRatioThreshold ?? 0.001
    ),
    pixelmatchThreshold: parseNumber(
      process.env.WPVRT_PIXELMATCH_THRESHOLD,
      jsonConfig.pixelmatchThreshold ?? 0.1
    ),
    pages: Array.isArray(jsonConfig.pages) ? jsonConfig.pages : []
  };

  if (config.pages.length === 0) {
    throw new Error('pages が未設定です。config/site.json または config/site.local.json に pages を定義してください。');
  }

  if (config.pixelmatchThreshold < 0 || config.pixelmatchThreshold > 1) {
    throw new Error('pixelmatchThreshold は 0 以上 1 以下で設定してください。');
  }

  const viewportIds = config.viewports.map((viewport) => viewport.id);
  ensureUniqueIds(viewportIds, 'viewports');

  config.pages = config.pages.map((page, index) => {
    const id = getPageId(page);
    if (!id) {
      throw new Error(`pages[${index}] の id または name が未設定です。`);
    }
    return {
      ...page,
      id
    };
  });

  ensureUniqueIds(
    config.pages.map((page) => page.id),
    'pages'
  );

  return config;
}

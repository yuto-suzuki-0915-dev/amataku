import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { escapeHtml } from './pages.mjs';

const defaultSource = new URL('../../../../尼崎市卓球協会_営業検討/outputs/site-prototype/', import.meta.url);
const assetPattern = /^assets\/source\/[a-z0-9_-]+\.(?:jpe?g|gif|png|pdf)$/i;
const assetTypes = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.png': 'image/png', '.pdf': 'application/pdf',
};

export function originalAssetType(file) {
  if (!assetPattern.test(file)) return undefined;
  return assetTypes[path.extname(file).toLowerCase()];
}

async function loadJson(file) {
  return JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
}

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return undefined;
  return date;
}

// Work on the in-memory copy so the source prototype and its original rows stay intact.
function applyUpdates(data, updates) {
  if (!Array.isArray(updates)) throw new Error('original-updates.json は配列で記述してください。');
  const edited = new Set();
  for (const edit of updates) {
    if (!edit || typeof edit !== 'object' || Array.isArray(edit) ||
        !Object.keys(edit).every(key => ['id', 'date', 'venue'].includes(key)) ||
        (!Object.hasOwn(edit, 'date') && !Object.hasOwn(edit, 'venue'))) {
      throw new Error('更新項目は id と date または venue です。');
    }

    const event = data.events.find(item => item.id === edit.id);
    if (!event || edited.has(edit.id)) throw new Error('更新する大会IDが不明または重複しています。');
    edited.add(edit.id);

    if (Object.hasOwn(edit, 'date')) {
      const date = parseDate(edit.date);
      if (!date) throw new Error('date には実在する YYYY-MM-DD の日付を指定してください。');
      if (event.startDate !== event.endDate || edit.date < event.fiscalYear + '-04-01' ||
          edit.date >= (event.fiscalYear + 1) + '-04-01') {
        throw new Error('更新できる日付は同一年度内の単日開催に限ります。');
      }
      event.startDate = edit.date;
      event.endDate = edit.date;
      event.dateLabel = (date.getUTCMonth() + 1) + '月' + date.getUTCDate() + '日';
      event.weekday = '日月火水木金土'[date.getUTCDay()];
      event.rawCells[0].text = event.dateLabel;
      event.rawCells[1].text = event.weekday;
    }

    if (Object.hasOwn(edit, 'venue')) {
      if (typeof edit.venue !== 'string' || !edit.venue.trim() || edit.venue.length > 100) {
        throw new Error('venue は1〜100文字の会場名を指定してください。');
      }
      event.venue = edit.venue;
      const venueColumn = { general: 7, junior: 4, senior: 4, related: 3 }[event.category];
      event.rawCells[venueColumn].text = edit.venue;
    }
  }
}

function pageDocument(page, name, content) {
  const title = page.id === 'home' ? name : page.label + ' - ' + name;
  return '<!doctype html>\n<html lang="ja">\n<head>\n' +
    '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<meta name="robots" content="noindex,nofollow">\n<meta name="color-scheme" content="light">\n' +
    '<title>' + escapeHtml(title) + '</title>\n<link rel="stylesheet" href="/site.css">\n' +
    '</head>\n<body class="page-' + page.id + '">' +
    '<a class="skip-link" href="#main">本文へ移動</a><div id="app">' + content +
    '</div></body>\n</html>\n';
}

export async function loadOriginalSite(routes, {
  sourceDirectory = process.env.ORIGINAL_SITE_PATH
    ? pathToFileURL(path.resolve(process.env.ORIGINAL_SITE_PATH) + path.sep)
    : defaultSource,
  updatesFile,
}) {
  const [data, copy, css, { renderPage }] = await Promise.all([
    loadJson(new URL('data/content.json', sourceDirectory)),
    loadJson(new URL('data/source-text.json', sourceDirectory)),
    readFile(new URL('styles/site.css', sourceDirectory), 'utf8'),
    import(new URL('src/components.js', sourceDirectory).href),
  ]);

  if (updatesFile) {
    try {
      applyUpdates(data, await loadJson(updatesFile));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  const files = new Map();
  const assets = new Set();
  for (const { page, file } of routes) {
    const body = renderPage(data, copy, page.id);
    files.set(file, pageDocument(page, data.association.name, body));
    for (const match of body.matchAll(/\b(?:href|src)="\/(assets\/source\/[^"]+)"/g)) {
      if (!originalAssetType(match[1])) throw new Error('元の試作に未対応の素材参照があります。');
      assets.add(match[1]);
    }
  }

  files.set('site.css', css.replace(/\r\n/g, '\n'));
  for (const name of [...assets].sort()) {
    files.set(name, await readFile(new URL(name, sourceDirectory)));
  }
  return files;
}

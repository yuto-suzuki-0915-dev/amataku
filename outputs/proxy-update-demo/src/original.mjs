import { access, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { escapeHtml } from './pages.mjs';
import { renderDesignPage, renderHomeDesign } from './home-design.mjs';
import { innerDesignPages } from './inner-design.mjs';
import { nestedPageFiles } from './inner-routes.mjs';

const defaultSource = new URL('../../../../尼崎市卓球協会_営業検討/outputs/site-prototype/', import.meta.url);
export const sourcePage = { id: 'references', label: '掲載元・関連団体', path: '/references/' };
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

function pageDocument(page, name, content, stylesheet = '/site.css', extraStyle) {
  const title = page.id === 'home' ? name : page.label + ' - ' + name;
  const links = [stylesheet, extraStyle].filter(Boolean).map(href => '<link rel="stylesheet" href="' + href + '">\n').join('');
  return '<!doctype html>\n<html lang="ja">\n<head>\n' +
    '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<meta name="robots" content="noindex,nofollow">\n<meta name="color-scheme" content="light">\n' +
    '<title>' + escapeHtml(title) + '</title>\n' + links +
    '</head>\n<body class="page-' + page.id + '">' +
    '<a class="skip-link" href="#main">本文へ移動</a><div id="app">' + content +
    '</div></body>\n</html>\n';
}

function localizeSourceLinks(data) {
  const references = {
    site: data.meta.sourceBase,
    related: data.externalLinks.map((link, index) => ({
      ...link, id: 'related-' + (index + 1),
    })),
    results: data.results.index.slice().reverse().map(item => ({ ...item })),
  };

  const referencePath = id => sourcePage.path + '#' + encodeURIComponent(id);
  data.meta.sourceBase = referencePath('original-site');
  data.externalLinks.forEach((link, index) => {
    link.url = referencePath(references.related[index].id);
  });
  for (const item of data.results.index) item.url = referencePath(item.id);
  for (const group of data.results.groups) group.source.url = referencePath(group.id);
  return references;
}

function referencesContent({ site, related, results }) {
  const urlText = url => '<p class="reference-url">' + escapeHtml(url) + '</p>';
  const relatedItems = related.map(item =>
    '<li id="' + escapeHtml(item.id) + '"><strong>' + escapeHtml(item.label) + '</strong>' +
    urlText(item.url) + '</li>');
  const resultItems = results.map(item => {
    const details = item.status === 'structured'
      ? '<a href="/results#' + encodeURIComponent(item.id) + '">この大会の結果表を見る</a>'
      : '<p>このデモには大会名と掲載日を収録しています。結果表の本文は未収録です。</p>';
    return '<li id="' + escapeHtml(item.id) + '"><strong>' + escapeHtml(item.title) +
      '</strong><p>日付 ' + escapeHtml(item.date) + '</p>' + details + urlText(item.url) + '</li>';
  });

  return '<main id="main" tabindex="-1"><div class="page-heading"><h1>掲載元・関連団体</h1></div>' +
    '<section class="reading-section" id="original-site"><h2>尼崎市卓球協会の掲載元</h2>' +
    urlText(site) + '</section>' +
    '<section class="reading-section"><h2>関連団体</h2><ul class="history-list">' +
    relatedItems.join('') + '</ul></section>' +
    '<section class="reading-section"><h2>大会結果の掲載元</h2><p><a href="/results#archive">大会結果の索引へ戻る</a></p>' +
    '<ul class="history-list">' + resultItems.join('') + '</ul></section></main>';
}

function checkLocalLinks(files) {
  const outputs = new Map();
  for (const [file, contents] of files) {
    const url = '/' + file.replace(/(^|\/)index\.html$/, '$1');
    outputs.set(url, contents);
    if (url !== '/' && url.endsWith('/')) outputs.set(url.slice(0, -1), contents);
  }
  for (const [file, html] of files) {
    if (!file.endsWith('.html')) continue;
    const pageUrl = 'https://demo.invalid/' + file;
    for (const [, target] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      if (!(target.startsWith('#') || (target.startsWith('/') && !target.startsWith('//')))) {
        throw new Error(file + ' にデモ外のリンクがあります。');
      }
      const url = new URL(target, pageUrl);
      const contents = url.pathname === '/' + file ? html : outputs.get(url.pathname);
      if (url.origin !== 'https://demo.invalid' || !contents ||
          (url.hash && !String(contents).includes('id="' + escapeHtml(decodeURIComponent(url.hash.slice(1))) + '"'))) {
        throw new Error(file + ' に存在しないデモ内リンクがあります。' + target);
      }
    }
  }
}

function sourceDirectory() {
  return process.env.ORIGINAL_SITE_PATH
    ? pathToFileURL(path.resolve(process.env.ORIGINAL_SITE_PATH) + path.sep)
    : defaultSource;
}

export async function snapshotOriginalSource(routes, root, source = sourceDirectory()) {
  const destination = path.join(root, 'original-source');
  try {
    await access(destination);
    throw new Error('.demo/original-source は取り込み済みです。npm run build:original を実行してください。');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await mkdir(root, { recursive: true });
  const site = await loadOriginalSite(routes, { sourceDirectory: source });
  const staging = await mkdtemp(path.join(root, 'source-import-'));
  try {
    const copyFiles = [
      'data/content.json', 'data/source-text.json', 'styles/site.css', 'src/components.js', 'src/lib.js',
      ...[...site.keys()].filter(originalAssetType),
    ];
    for (const name of copyFiles) {
      const file = path.join(staging, name);
      await mkdir(path.dirname(file), { recursive: true });
      const bytes = originalAssetType(name) ? site.get(name) : await readFile(new URL(name, source));
      await writeFile(file, bytes);
    }
    await writeFile(path.join(staging, 'package.json'), '{"type":"module"}\n');
    await rename(staging, destination);
    return copyFiles.filter(originalAssetType).length;
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
}

export async function loadOriginalSite(routes, { sourceDirectory, updatesFile, homeDate, innerPages = false }) {
  if (homeDate !== undefined && !parseDate(homeDate)) {
    throw new Error('ホーム試作の基準日は実在する YYYY-MM-DD の日付を指定してください。');
  }
  const [data, copy, css, { renderPage, Header, Footer, registrationSections }] = await Promise.all([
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

  const references = localizeSourceLinks(data);
  const redesigned = innerPages ? innerDesignPages(data, copy, references, registrationSections, homeDate) : undefined;
  const files = new Map();
  function writeInner(file) {
    const { page, content } = redesigned.output.get(file);
    const body = renderDesignPage(data, copy, routes, page.id, content);
    files.set(file, pageDocument(page, data.association.name, body, '/home-design.css', '/inner-design.css'));
  }
  for (const { page, file } of routes) {
    if (redesigned?.output.has(file)) {
      writeInner(file);
      continue;
    }
    const isHomeDesign = homeDate !== undefined && page.id === 'home';
    const body = isHomeDesign
      ? renderHomeDesign(data, copy, routes, homeDate, redesigned)
      : renderPage(data, copy, page.id)
        .replace(/(<a href="\/references\/[^"]*") target="_blank" rel="noopener noreferrer"/g, '$1')
        .replace('>元サイト</a>', '>掲載元・関連団体</a>')
        .replaceAll('>元の大会結果</a>', '>この結果の掲載元</a>');
    files.set(file, pageDocument(page, data.association.name, body, isHomeDesign ? '/home-design.css' : undefined));
  }

  files.set('site.css', css.replace(/\r\n/g, '\n') + '\n.reference-url { overflow-wrap: anywhere; }\n');
  if (redesigned) {
    writeInner('references/index.html');
  } else {
    const referencesBody = Header(data, 'about') + referencesContent(references) + Footer(data, copy);
    files.set('references/index.html', pageDocument(sourcePage, data.association.name, referencesBody)
      .replace(/(<a href="\/references\/[^"]*") target="_blank" rel="noopener noreferrer"/g, '$1')
      .replace('>元サイト</a>', '>掲載元・関連団体</a>'));
  }
  if (homeDate !== undefined) {
    const designCss = await readFile(new URL('../styles/home-design.css', import.meta.url), 'utf8');
    files.set('home-design.css', designCss.replace(/\r\n/g, '\n'));
  }
  if (redesigned) {
    const innerCss = await readFile(new URL('../styles/inner-design.css', import.meta.url), 'utf8');
    files.set('inner-design.css', innerCss.replace(/\r\n/g, '\n'));
    for (const file of nestedPageFiles(redesigned.output.keys())) writeInner(file);
  }
  const assets = new Set();
  for (const [file, contents] of files) {
    if (!file.endsWith('.html')) continue;
    for (const match of contents.matchAll(/\b(?:href|src)="\/(assets\/source\/[^"]+)"/g)) {
      if (!originalAssetType(match[1])) throw new Error('元の試作に未対応の素材参照があります。');
      assets.add(match[1]);
    }
  }
  for (const name of [...assets].sort()) {
    files.set(name, await readFile(new URL(name, sourceDirectory)));
  }
  checkLocalLinks(files);
  return files;
}

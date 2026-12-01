import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadData } from './data.mjs';
import { pages, renderPage } from './pages.mjs';
import { loadOriginalSite, originalAssetType, snapshotOriginalSource, sourcePage } from './original.mjs';
import { nestedPageFiles } from './inner-routes.mjs';

export const appDirectory = new URL('../', import.meta.url);
export const defaultReleaseRoot = fileURLToPath(new URL('.demo/', appDirectory));

const routes = pages.map(page => ({
  page, file: page.path.slice(1) + 'index.html',
  contentType: 'text/html; charset=utf-8',
}));
const stylesheet = { file: 'site.css', contentType: 'text/css; charset=utf-8' };
const references = { page: sourcePage, file: 'references/index.html', contentType: 'text/html; charset=utf-8', optional: true };
const homeDesign = { file: 'home-design.css', contentType: stylesheet.contentType, optional: true };
const innerDesign = { file: 'inner-design.css', contentType: stylesheet.contentType, optional: true };
export const publicFiles = [...routes, stylesheet, references, homeDesign, innerDesign];
const releaseIdPattern = /^[a-f0-9]{16}$/;

export function assertReleaseId(id) {
  if (typeof id !== 'string' || !releaseIdPattern.test(id)) {
    throw new Error('ビルド時に表示された16文字の版IDを指定してください。');
  }
}

function releaseHash(files) {
  const hash = createHash('sha256');
  for (const [name, contents] of files) {
    hash.update(name).update('\0').update(contents).update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

export function releaseFile(root, id, file) {
  assertReleaseId(id);
  return path.join(root, 'releases', id, file);
}

async function writePointer(root, name, id) {
  const tempFile = path.join(root, name + '-' + randomUUID() + '.tmp');
  await writeFile(tempFile, id + '\n', { flag: 'wx' });
  await rename(tempFile, path.join(root, name + '.txt'));
}

export async function readRelease(root, id) {
  assertReleaseId(id);
  const files = [];
  for (const { file, optional } of publicFiles) {
    if (optional) {
      try {
        await access(releaseFile(root, id, file));
      } catch (error) {
        if (error.code === 'ENOENT') continue;
        throw error;
      }
    }
    files.push(file);
  }
  const releaseNames = await readdir(releaseFile(root, id, ''), { recursive: true });
  files.push(...nestedPageFiles(releaseNames.map(name => name.split(path.sep).join('/'))));
  try {
    const assets = await readdir(releaseFile(root, id, 'assets/source'));
    for (const name of assets.sort()) {
      const file = 'assets/source/' + name;
      if (!originalAssetType(file)) throw new Error('公開用素材のファイル名が不正です。');
      files.push(file);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const entries = await Promise.all(files.map(async file =>
    [file, await readFile(releaseFile(root, id, file))]));
  if (releaseHash(entries) !== id) throw new Error('公開用ファイルの内容がビルド時と一致しません。');
  return entries;
}

export async function buildRelease({
  root = defaultReleaseRoot,
  dataDirectory = new URL('data/', appDirectory),
  original,
} = {}) {
  const files = original ? await loadOriginalSite(routes, original) : await loadSampleSite(dataDirectory);
  const id = releaseHash(files);

  const releaseDirectory = path.join(root, 'releases');
  await mkdir(releaseDirectory, { recursive: true });
  try {
    await readRelease(root, id);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const staging = path.join(root, 'build-' + randomUUID());
    for (const [file, contents] of files) {
      const target = path.join(staging, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, contents, { flag: 'wx' });
    }
    try {
      await rename(staging, path.join(releaseDirectory, id));
    } catch (error) {
      // A simultaneous build of the same content can already have written this release.
      if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes(error.code)) throw error;
      await readRelease(root, id);
    }
  }
  await writePointer(root, 'preview', id);
  return id;
}

async function loadSampleSite(dataDirectory) {
  const { events, results } = await loadData(dataDirectory);
  const files = new Map(routes.map(({ page, file }) => [file, renderPage(page, events, results)]));
  const css = await readFile(new URL('styles/site.css', appDirectory), 'utf8');
  // Git can change line endings during Windows checkouts. Keep identical builds reproducible.
  files.set(stylesheet.file, css.replace(/\r\n/g, '\n'));
  return files;
}

export async function publishRelease(root, id) {
  await readRelease(root, id);
  await writePointer(root, 'published', id);
}

export async function getActiveRelease(root, mode) {
  const id = (await readFile(path.join(root, mode + '.txt'), 'utf8')).trim();
  assertReleaseId(id);
  return id;
}

async function cli() {
  const [command, id] = process.argv.slice(2);
  if (command === 'import-original') {
    const count = await snapshotOriginalSource(routes, defaultReleaseRoot);
    console.log('元試作のソースと素材 ' + count + ' 件を .demo/original-source に取り込みました。');
    return;
  }
  if (command === 'validate') {
    const { events, results } = await loadData(new URL('data/', appDirectory));
    console.log('入力検査に合格しました。日程 ' + events.length + ' 件、結果 ' + results.length + ' 部門。');
    return;
  }
  if (['build', 'build-original', 'build-design', 'build-pages'].includes(command)) {
    const designBuild = command === 'build-design' || command === 'build-pages';
    const original = command !== 'build'
      ? {
          sourceDirectory: new URL('.demo/original-source/', appDirectory),
          updatesFile: new URL('.demo/original-updates.json', appDirectory),
          homeDate: designBuild
            ? (id ?? new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10))
            : undefined,
          innerPages: command === 'build-pages',
        }
      : undefined;
    const builtId = await buildRelease({ original });
    console.log('確認用の版を生成しました。版ID ' + builtId);
    if (designBuild) {
      console.log('試作の基準日（日本時間） ' + original.homeDate + '。npm run preview で確認できます。');
    } else {
      console.log('確認後の反映コマンド: npm run publish -- ' + builtId);
    }
    return;
  }
  if (command === 'publish') {
    await publishRelease(defaultReleaseRoot, id);
    console.log('ローカルの反映済みサイトを版 ' + id + ' に切り替えました。');
    return;
  }
  throw new Error('validate、build、import-original、build-original、build-design、build-pages、publish のいずれかを指定してください。');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await cli();
  } catch (error) {
    console.error('処理を中止しました。' + error.message);
    process.exitCode = 1;
  }
}

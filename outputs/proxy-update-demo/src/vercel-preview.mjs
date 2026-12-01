import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defaultReleaseRoot, getActiveRelease, readRelease } from './release.mjs';

const previewHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'",
};

function previewConfig(files) {
  const pages = files.filter(([file]) => file.endsWith('index.html')).map(([file]) => {
    const prefix = file.slice(0, -'index.html'.length);
    return { src: prefix ? '^/' + prefix.slice(0, -1) + '/?$' : '^/$', dest: '/' + file };
  });
  return {
    version: 3,
    routes: [
      { src: '^/.*$', headers: previewHeaders, continue: true },
      ...pages,
      { handle: 'filesystem' },
    ],
  };
}

export async function prepareVercelPreview(root, releaseId) {
  const id = releaseId ?? await getActiveRelease(root, 'preview');
  const files = await readRelease(root, id);
  if (!files.some(([file]) => file === 'home-design.css')) {
    throw new Error('協会のホーム試作が対象です。先に npm run build:design を実行してください。');
  }

  const exportRoot = path.join(root, 'vercel-preview');
  await mkdir(exportRoot, { recursive: true });
  const project = await mkdtemp(path.join(exportRoot, id + '-'));
  const output = path.join(project, '.vercel', 'output');
  for (const [file, contents] of files) {
    const destination = path.join(output, 'static', file);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, contents, { flag: 'wx' });
  }
  await writeFile(path.join(output, 'config.json'), JSON.stringify(previewConfig(files), null, 2) + '\n', { flag: 'wx' });
  return { id, project, fileCount: files.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const preview = await prepareVercelPreview(defaultReleaseRoot, process.argv[2]);
    console.log('Vercel Preview 用の版 ' + preview.id + ' を生成しました。配信ファイル ' + preview.fileCount + ' 件。');
    console.log('次のフォルダーで実物のアップロードを行えます。');
    console.log(preview.project);
  } catch (error) {
    console.error('配信用ファイルの生成を中止しました。' + error.message);
    process.exitCode = 1;
  }
}

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { defaultReleaseRoot, getActiveRelease, publicFiles, releaseFile } from './release.mjs';
import { originalAssetType } from './original.mjs';
import { nestedPageResource } from './inner-routes.mjs';

const routes = new Map();
for (const resource of publicFiles) {
  if (!resource.page) {
    routes.set('/' + resource.file, resource);
    continue;
  }
  const { path } = resource.page;
  routes.set(path, resource);
  if (path !== '/') routes.set(path.slice(0, -1), resource);
}

const commonHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

function reply(res, status, message, extra = {}) {
  res.writeHead(status, { ...commonHeaders, 'Content-Type': 'text/plain; charset=utf-8', ...extra });
  res.end(message);
}

export function createServer({ root = defaultReleaseRoot, mode = 'published' } = {}) {
  if (!['published', 'preview'].includes(mode)) throw new Error('配信モードが無効です。');
  return http.createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      reply(res, 405, 'このサイトは閲覧専用です。', { Allow: 'GET, HEAD' });
      return;
    }

    let pathname;
    try {
      pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    } catch {
      reply(res, 400, 'URLの形式が正しくありません。');
      return;
    }
    const asset = pathname.slice(1);
    const assetType = originalAssetType(asset);
    const resource = routes.get(pathname) ?? nestedPageResource(pathname) ??
      (assetType ? { file: asset, contentType: assetType } : undefined);
    if (!resource) {
      reply(res, 404, 'ページが見つかりません。');
      return;
    }

    try {
      const id = await getActiveRelease(root, mode);
      const body = await readFile(releaseFile(root, id, resource.file));
      res.writeHead(200, {
        ...commonHeaders,
        'Content-Type': resource.contentType,
        'Content-Length': body.length,
        'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'",
        'X-Demo-Release': id,
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) {
      if ((assetType || resource.optional) && error.code === 'ENOENT') {
        reply(res, 404, 'この版には指定されたページまたは素材がありません。');
        return;
      }
      const message = mode === 'preview'
        ? '確認用の版を取得できません。npm run build で生成してください。'
        : '反映済みの版を取得できません。ビルド後に npm run publish を実行してください。';
      reply(res, 503, message);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? 'published';
  const port = Number(process.env.PORT ?? (mode === 'preview' ? 4175 : 4174));
  const server = createServer({ mode });
  server.on('error', error => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    const label = mode === 'preview' ? '確認用' : '反映済み';
    console.log(label + 'サイト http://localhost:' + server.address().port + '/');
  });
}

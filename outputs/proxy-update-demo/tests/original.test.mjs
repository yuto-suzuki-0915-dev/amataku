import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { buildRelease, publicFiles, publishRelease, releaseFile } from '../src/release.mjs';
import { snapshotOriginalSource } from '../src/original.mjs';
import { createServer } from '../src/serve.mjs';

test('元の表示素材を版に含め、日程の変更と切り戻しで元データを保つ', async t => {
  const scratch = await mkdtemp(path.join(tmpdir(), 'proxy-original-'));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const source = pathToFileURL(path.join(scratch, 'source') + path.sep);
  const root = path.join(scratch, 'releases-data');
  const updatesFile = path.join(scratch, 'updates.json');
  const image = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  const files = {
    'package.json': '{"type":"module"}',
    'data/content.json': JSON.stringify({
      association: { name: 'テスト卓球協会' },
      meta: { sourceBase: 'https://original.invalid/' },
      externalLinks: [{ label: 'テスト関連団体', url: 'https://partner.invalid/' }],
      results: {
        groups: [],
        index: [{ id: 'old-result', status: 'index-only', title: '過去の大会', date: '2026-01-01', url: 'https://original.invalid/results/1' }],
      },
      events: [{
        id: 'test-event', category: 'related', fiscalYear: 2026,
        startDate: '2026-12-13', endDate: '2026-12-13',
        rawCells: [{ text: '12月13日' }, { text: '日' }, { text: 'テスト大会' }, { text: '会場A' }],
      }],
    }),
    'data/source-text.json': '{}',
    'src/lib.js': 'export {};\n',
    'src/components.js': `
      export const Header = () => '<a href="/">ホーム</a>';
      export const Footer = data => '<a href="' + data.meta.sourceBase + '" target="_blank" rel="noopener noreferrer">元サイト</a>' +
        '<a href="' + data.externalLinks[0].url + '">関連団体</a>';
      export const renderPage = data => '<main id="main"><h1>' + data.events[0].rawCells.map(cell => cell.text).join(' ') +
        '</h1><img src="/assets/source/test.gif" alt=""><section id="archive"><a href="' + data.results.index[0].url + '" target="_blank" rel="noopener noreferrer">過去の大会</a></section></main>' + Footer(data);
    `,
    'styles/site.css': 'body { color: green; }\n',
    'assets/source/test.gif': image,
  };
  for (const [file, contents] of Object.entries(files)) {
    const url = new URL(file, source);
    await mkdir(new URL('.', url), { recursive: true });
    await writeFile(url, contents);
  }

  const routes = publicFiles.filter(resource => resource.page && !resource.optional);
  assert.equal(await snapshotOriginalSource(routes, root, source), 1);
  await rename(source, path.join(scratch, 'unavailable-source'));
  const storedSource = pathToFileURL(path.join(root, 'original-source') + path.sep);
  const options = { root, original: { sourceDirectory: storedSource, updatesFile } };
  const first = await buildRelease(options);
  await publishRelease(root, first);
  assert.deepEqual(await readFile(releaseFile(root, first, 'assets/source/test.gif')), image);

  const server = createServer({ root });
  t.after(() => new Promise(resolve => server.close(resolve)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const asset = await fetch(base + '/assets/source/test.gif');
  assert.equal(asset.headers.get('content-type'), 'image/gif');
  assert.deepEqual(Buffer.from(await asset.arrayBuffer()), image);
  assert.equal((await fetch(base + '/assets/source/not-linked.gif')).status, 404);
  assert.equal((await fetch(base + '/data/content.json')).status, 404);
  const originalPage = await (await fetch(base + '/')).text();
  assert.match(originalPage, /href="\/references\/#old-result">過去の大会/);
  assert.doesNotMatch(originalPage, /href="https?:/);
  const refs = await (await fetch(base + '/references/')).text();
  assert.match(refs, /id="old-result"/);
  assert.match(refs, /結果表の本文は未収録/);
  assert.match(refs, /https:\/\/original\.invalid\/results\/1/);
  assert.doesNotMatch(refs, /href="https?:/);

  await writeFile(updatesFile, JSON.stringify([{ id: 'test-event', date: '2026-12-14', venue: '会場B' }]));
  const second = await buildRelease(options);
  assert.notEqual(first, second);
  assert.match(await (await fetch(base + '/events/')).text(), /12月13日 日 テスト大会 会場A/);
  await publishRelease(root, second);
  assert.match(await (await fetch(base + '/events/')).text(), /12月14日 月 テスト大会 会場B/);
  assert.equal(await readFile(new URL('data/content.json', storedSource), 'utf8'), files['data/content.json']);

  await writeFile(updatesFile, JSON.stringify([{ id: 'test-event', date: '2026-12-32' }]));
  await assert.rejects(buildRelease(options), /実在する/);
  await publishRelease(root, first);
  assert.match(await (await fetch(base + '/events/')).text(), /12月13日 日 テスト大会 会場A/);
});

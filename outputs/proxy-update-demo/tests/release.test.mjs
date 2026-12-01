import assert from 'node:assert/strict';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { appDirectory, buildRelease, getActiveRelease, publishRelease } from '../src/release.mjs';
import { createServer } from '../src/serve.mjs';
import { prepareVercelPreview } from '../src/vercel-preview.mjs';

async function fixture(test) {
  const root = await mkdtemp(path.join(tmpdir(), 'proxy-update-test-'));
  test.after(() => rm(root, { recursive: true, force: true }));
  const data = path.join(root, 'data');
  await mkdir(data);
  for (const file of ['events.json', 'results.json']) {
    await cp(new URL('data/' + file, appDirectory), path.join(data, file));
  }
  return {
    root: path.join(root, 'output'),
    dataDirectory: pathToFileURL(data + path.sep),
  };
}

async function response(base, pathname) {
  const result = await fetch(base + pathname);
  return {
    status: result.status,
    id: result.headers.get('x-demo-release'),
    text: await result.text(),
  };
}

test('Vercel Preview用の出力には協会のホーム試作を指定する', async t => {
  const options = await fixture(t);
  const id = await buildRelease(options);
  await assert.rejects(prepareVercelPreview(options.root, id), /npm run build:design/);
});

test('日程・結果の変更を確認用だけに出し、版を選んで公開・切り戻しできる', async t => {
  const options = await fixture(t);
  const { root, dataDirectory } = options;
  const originalId = await buildRelease(options);
  await publishRelease(root, originalId);
  const servers = ['published', 'preview'].map(mode => createServer({ root, mode }));
  const urls = await Promise.all(servers.map(async server => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
  }));
  t.after(async () => {
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
  });

  const [published, preview] = urls;
  for (const [route, heading] of [
    ['/', 'ホーム'], ['/events/', '大会・年間事業'], ['/results/', '大会結果'],
    ['/registration/', '登録・加盟'], ['/about/', '協会について'],
  ]) {
    const page = await response(published, route);
    assert.equal(page.status, 200);
    assert.ok(page.text.includes('<h1>' + heading + '</h1>'));
  }
  const before = await response(published, '/events/');
  assert.match(before.text, /datetime="2026-12-13"/);
  const eventsFile = new URL('events.json', dataDirectory);
  const events = JSON.parse(await readFile(eventsFile, 'utf8'));
  events.find(event => event.id === 'winter-cup').date = '2026-12-20';
  events.push({
    id: 'sample-extra', category: 'general', name: '追加大会', date: '2026-12-14',
    venue: '会場A', start: '09:00', end: '12:00', format: '団体戦',
  });
  await writeFile(eventsFile, JSON.stringify(events));
  const resultsFile = new URL('results.json', dataDirectory);
  const results = JSON.parse(await readFile(resultsFile, 'utf8'));
  results.push({ eventId: 'sample-extra', division: '一般', rows: [{ rank: 1, team: '追加チーム' }] });
  await writeFile(resultsFile, JSON.stringify(results));
  const changedId = await buildRelease(options);
  assert.notEqual(changedId, originalId);

  const candidate = await response(preview, '/events/');
  assert.equal(candidate.id, changedId);
  assert.match(candidate.text, /datetime="2026-12-20">2026年12月20日（日）/);
  assert.ok(candidate.text.indexOf('追加大会') < candidate.text.indexOf('冬季卓球大会'));
  assert.equal((await response(published, '/events/')).text, before.text);
  assert.doesNotMatch((await response(published, '/results/')).text, /追加チーム/);

  await publishRelease(root, changedId);
  assert.equal((await response(published, '/events/')).text, candidate.text);
  assert.match((await response(published, '/results/')).text, /追加チーム/);
  assert.equal((await response(published, '/data/events.json')).status, 404);
  assert.equal((await response(published, '/README.md')).status, 404);
  assert.equal((await fetch(published + '/events/', { method: 'POST' })).status, 405);

  await publishRelease(root, originalId);
  assert.equal((await response(published, '/events/')).text, before.text);
});

test('実在しない日付・不正な結果・壊れたJSONを止め、反映済みの版を保つ', async t => {
  const options = await fixture(t);
  const { root, dataDirectory } = options;
  const initial = await buildRelease(options);
  await publishRelease(root, initial);
  const eventsFile = new URL('events.json', dataDirectory);
  const resultsFile = new URL('results.json', dataDirectory);
  const originalEvents = await readFile(eventsFile, 'utf8');

  const invalidEvents = JSON.parse(originalEvents);
  invalidEvents[0].date = '2026-02-30';
  await writeFile(eventsFile, JSON.stringify(invalidEvents));
  await assert.rejects(buildRelease(options), /実在する YYYY-MM-DD/);
  await writeFile(eventsFile, originalEvents);

  await writeFile(resultsFile, JSON.stringify([{ eventId: 'unknown', division: '一般', rows: [] }]));
  await assert.rejects(buildRelease(options), /大会ID・部門・結果行/);
  await writeFile(resultsFile, '[,');
  await assert.rejects(buildRelease(options), /JSONとして読み込めません/);
  await assert.rejects(publishRelease(root, '0000000000000000'), { code: 'ENOENT' });
  assert.equal(await getActiveRelease(root, 'published'), initial);
  assert.equal(await getActiveRelease(root, 'preview'), initial);
});

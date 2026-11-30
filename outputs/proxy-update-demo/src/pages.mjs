// The routes, section navigation, table layout and escaping follow the existing prototype.
export const pages = [
  { id: 'home', label: 'ホーム', path: '/' },
  { id: 'events', label: '大会・年間事業', path: '/events/' },
  { id: 'results', label: '大会結果', path: '/results/' },
  { id: 'registration', label: '登録・加盟', path: '/registration/' },
  { id: 'about', label: '協会について', path: '/about/' },
];

export const categories = [
  { id: 'general', label: '一般の部' },
  { id: 'junior', label: '中学校の部' },
  { id: 'senior', label: '高校の部' },
  { id: 'related', label: '関連事業' },
];

const association = 'サンプル市卓球協会';

export function escapeHtml(value) {
  const characters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, character => characters[character]);
}

function navigation(active) {
  return pages.map(page => {
    const current = page.id === active ? ' aria-current="page"' : '';
    return '<a href="' + page.path + '"' + current + '>' + page.label + '</a>';
  }).join('');
}

function pageIndex(items, prefix = '') {
  const links = items.map(item => '<li><a href="' + prefix + '#' + item.id + '">' + escapeHtml(item.label) + '</a></li>');
  return '<ul class="page-index">' + links.join('') + '</ul>';
}

function dateLabel(date) {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = '日月火水木金土'[new Date(date + 'T00:00:00Z').getUTCDay()];
  return year + '年' + month + '月' + day + '日（' + weekday + '）';
}

function eventRow(event) {
  const date = '<time datetime="' + event.date + '">' + dateLabel(event.date) + '</time>';
  return '<tr id="event-' + event.id + '">' +
    '<td data-label="開催日">' + date + '</td>' +
    '<td class="event-name" data-label="大会名">' + escapeHtml(event.name) + '</td>' +
    '<td data-label="会場">' + escapeHtml(event.venue) + '</td>' +
    '<td data-label="時間">' + event.start + '〜' + event.end + '</td>' +
    '<td data-label="種目">' + escapeHtml(event.format) + '</td></tr>';
}

function schedule(events) {
  const sections = categories.map(category => {
    const rows = events.filter(event => event.category === category.id).map(eventRow);
    const table = rows.length
      ? '<table class="schedule-table"><thead><tr><th scope="col">開催日</th><th scope="col">大会名</th><th scope="col">会場</th><th scope="col">時間</th><th scope="col">種目</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>'
      : '<p>掲載されている日程はありません。</p>';
    return '<section id="' + category.id + '"><h2>' + category.label + '</h2>' + table + '</section>';
  });
  return '<h1>大会・年間事業</h1><nav aria-label="大会の区分">' + pageIndex(categories) + '</nav>' + sections.join('');
}

function showResults(results) {
  const sections = results.map(result => {
    const title = escapeHtml(result.event.name);
    const rows = result.rows.map(row => '<tr><td>' + row.rank + '</td><td>' + escapeHtml(row.team) + '</td></tr>');
    return '<section><h2>' + title + '</h2><p class="result-meta">' + dateLabel(result.event.date) +
      '　' + escapeHtml(result.division) + '</p><table class="result-table"><thead><tr><th scope="col">順位</th><th scope="col">チーム名</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></section>';
  });
  return '<h1>大会結果</h1>' + (sections.join('') || '<p>掲載されている結果はありません。</p>');
}

function home(events, results) {
  const eventLinks = events.map(event =>
    '<li><time datetime="' + event.date + '">' + dateLabel(event.date) + '</time>' +
    '<a href="/events/#event-' + event.id + '">' + escapeHtml(event.name) + '</a></li>');
  const resultLinks = results.map(result => '<li>' + escapeHtml(result.event.name) + '　' + escapeHtml(result.division) + '</li>');
  return '<h1>ホーム</h1><div class="home-grid">' +
    '<section><h2><a href="/events/">大会・年間事業</a></h2><nav aria-label="大会の区分">' + pageIndex(categories, '/events/') + '</nav><ul class="event-links">' + eventLinks.join('') + '</ul></section>' +
    '<div class="home-links"><section><h2><a href="/results/">大会結果</a></h2><ul class="plain-list">' + resultLinks.join('') + '</ul></section>' +
    '<section><h2><a href="/registration/">登録・加盟</a></h2><p>大会に参加する際の登録・加盟の案内です。</p></section>' +
    '<section><h2><a href="/about/">協会について</a></h2><p>協会の概要と活動を案内します。</p></section></div></div>';
}

const registration = '<h1>登録・加盟</h1><section><h2>大会への参加</h2><p>大会ごとの参加条件は、大会・年間事業のページでご確認ください。</p><a href="/events/">大会・年間事業を見る</a></section><section><h2>申し込み方法</h2><p>このデモでは参加申込を受け付けていません。</p></section>';
const about = '<h1>協会について</h1><section><h2>協会概要</h2><p>サンプル市卓球協会は、地域の卓球大会と講習会を案内する架空の団体です。</p></section><section><h2>主な事業</h2><ul class="plain-list"><li>一般・中学校・高校の卓球大会</li><li>地域の卓球技術講習会</li></ul></section>';

export function renderPage(page, events, results) {
  const content = {
    home: () => home(events, results),
    events: () => schedule(events),
    results: () => showResults(results),
    registration: () => registration,
    about: () => about,
  }[page.id]();

  return '<!doctype html>\n<html lang="ja">\n<head>\n' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<meta name="robots" content="noindex, nofollow"><link rel="stylesheet" href="/site.css">\n' +
    '<title>' + page.label + ' | ' + association + '</title>\n</head>\n<body>' +
    '<a class="skip-link" href="#main">本文へ移動</a>' +
    '<header class="site-header"><div class="masthead"><a class="association" href="/">' + association + '</a>' +
    '<p>代理更新デモ · 架空データ</p></div><nav class="site-nav" aria-label="メインナビゲーション">' +
    navigation(page.id) + '</nav></header>' +
    '<main id="main" tabindex="-1">' + content + '</main>' +
    '<footer class="site-footer"><nav aria-label="フッターナビゲーション">' + navigation() +
    '</nav><small>' + association + ' / ローカル検証用</small></footer>\n</body>\n</html>\n';
}

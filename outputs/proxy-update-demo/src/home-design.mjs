import { escapeHtml as escape } from './pages.mjs';

const labels = {
  events: '大会日程・年間予定',
  registration: '登録・加盟案内',
};
const visibleCount = 3;
const arrow = '<span class="link-arrow" aria-hidden="true">→</span>';
const localAsset = path => '/' + escape(path);

function navigation(routes, activePage) {
  return '<nav class="primary-nav" aria-label="メインナビゲーション"><ul>' +
    routes.map(({ page }) =>
      '<li><a href="' + escape(page.path) + '"' + (page.id === activePage ? ' aria-current="page"' : '') + '>' +
      escape(labels[page.id] ?? page.label) + arrow + '</a></li>').join('') +
    '</ul></nav>';
}

function header(name, routes, activePage) {
  const menu = navigation(routes, activePage);
  return '<header class="design-header">' +
    '<a class="design-brand" href="/" aria-label="' + escape(name) + ' ホーム">' +
    '<img src="/assets/source/index_title2.jpg" alt="" width="185" height="309">' +
    '<span>' + escape(name) + '</span></a>' +
    '<div class="side-menu">' + menu + '</div>' +
    '<details class="mobile-menu"><summary><span class="menu-icon" aria-hidden="true"></span>メニュー</summary>' +
    menu + '</details></header>';
}

function footer(data, copy) {
  const related = data.externalLinks.map(link =>
    '<li><a href="' + escape(link.url) + '">' + escape(link.label) + '</a></li>').join('');
  return '<footer class="design-footer"><div class="design-inner">' +
    '<div class="footer-content"><div><a class="footer-name" href="/">' + escape(data.association.name) + '</a>' +
    '<p>' + escape(data.association.description) + '</p></div>' +
    '<div><h2>関連団体・リンク</h2><ul>' + related +
    '<li><a href="/references/">掲載元・関連団体</a></li></ul></div></div>' +
    '<div class="footer-meta"><small>' + escape(copy.copyright) + '</small>' +
    '<a href="#app">ページの先頭へ</a></div></div></footer>';
}

function hero(data) {
  const photo = data.assets[0];
  const document = data.documents[0];
  const feature = document
    ? '<section class="hero-feature" aria-labelledby="hero-feature-title"><span class="hero-year">' +
      escape(data.association.fiscalYearLabel) + '</span><h2 id="hero-feature-title">大会要項・登録資料</h2>' +
      '<p>' + escape(document.title) + '</p><a class="pdf-link" href="' + localAsset(document.localPath) +
      '">PDFを開く ' + arrow + '</a></section>'
    : '';
  return '<section class="design-hero' + (feature ? '' : ' hero-without-feature') + '"><div class="design-inner">' +
    '<h1>' + escape(data.association.name) + '</h1><div class="hero-grid">' +
    '<a class="hero-image" href="' + localAsset(photo.localPath) + '" aria-label="卓球の試合風景の写真を開く">' +
    '<img src="' + localAsset(photo.localPath) + '" alt="卓球の試合風景" width="765" height="589" fetchpriority="high"></a>' +
    feature + '</div></div></section>';
}

function labelAndLink(id, label, href, linkLabel) {
  return '<div class="section-heading"><h2 id="' + id + '">' + label + '</h2>' +
    '<a class="section-link" href="' + href + '">' + linkLabel + arrow + '</a></div>';
}

function upcomingEvents(data, asOf, eventPath) {
  const upcoming = data.events.filter(event => event.endDate >= asOf)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, visibleCount);
  const cards = upcoming.map(event => {
    const category = data.categories.find(item => item.id === event.category);
    const date = event.startDate.slice(0, 4) + '年' + event.dateLabel +
      (event.startDate === event.endDate && event.weekday ? '（' + event.weekday + '）' : '');
    return '<li><a class="event-card" href="' + escape(eventPath(event)) + '">' +
      '<div class="event-meta"><time datetime="' + escape(event.startDate) + '">' + escape(date) +
      '</time><span class="event-category">' + escape(category.label) + '</span></div>' +
      '<h3>' + escape(event.name) + '</h3><div class="event-venue"><span>' + escape(event.venue) +
      '</span>' + arrow + '</div></a></li>';
  }).join('');
  return '<section class="design-events" aria-labelledby="events-title"><div class="design-inner">' +
    labelAndLink('events-title', '直近の大会予定', '/events', '年間予定を見る') +
    (cards ? '<ul class="design-cards">' + cards + '</ul>' : '<p>掲載日程に今後の大会予定はありません。</p>') +
    '</div></section>';
}

function latestResults(data, resultPath) {
  const groups = data.results.groups.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, visibleCount);
  // In the restored data the rows are competition divisions of the same tournament.
  // Share its heading only when both the recorded date and original title match.
  const titles = groups.map(group => {
    const suffix = '（' + group.division + '）';
    return group.name.endsWith(suffix) ? group.name.slice(0, -suffix.length) : undefined;
  });
  const hasSharedTitle = titles[0] && groups.length > 1 &&
    groups.every((group, index) => group.date === groups[0].date && titles[index] === titles[0]);
  const tournament = hasSharedTitle ? '<p class="result-tournament">' + escape(titles[0]) + '</p>' : '';
  const cards = groups.map(group =>
    '<li><a class="result-card" href="' + escape(resultPath(group.id)) + '">' +
    '<span>' + escape(hasSharedTitle ? group.division : group.name) + '</span>' + arrow + '</a></li>').join('');
  return '<section class="design-results" aria-labelledby="results-title"><div class="design-inner">' +
    labelAndLink('results-title', '最新の大会結果', '/results', '結果一覧を見る') + tournament +
    (cards ? '<ul class="design-cards">' + cards + '</ul>' : '<p>このデモに収録済みの結果表はありません。</p>') +
    '</div></section>';
}

function notices(items) {
  if (!items.length) return '';
  const important = new Set(['中止', '延期', '変更']);
  const ordered = items.slice().sort((a, b) => Number(important.has(b.status)) - Number(important.has(a.status)) ||
    String(b.date).localeCompare(String(a.date))).slice(0, visibleCount);
  return '<section class="design-notices" aria-labelledby="notices-title"><div class="design-inner">' +
    '<h2 id="notices-title">お知らせ</h2><ul>' + ordered.map(item =>
      '<li><time>' + escape(item.date) + '</time><div>' +
      (important.has(item.status) ? '<strong class="notice-status">' + escape(item.status) + '</strong>' : '') +
      '<p>' + escape(item.content).replaceAll('\n', '<br>') + '</p></div></li>').join('') + '</ul></div></section>';
}

function photoGallery(photos) {
  if (photos.length < 2) return '';
  return '<div class="design-gallery"><div class="design-inner"><details><summary>掲載写真</summary><ul>' +
    photos.slice(1).map((photo, index) =>
      '<li><a href="' + localAsset(photo.localPath) + '" aria-label="掲載写真' + (index + 2) + 'を開く">' +
      '<img src="' + localAsset(photo.localPath) + '" alt="" width="765" height="589" loading="lazy"></a></li>').join('') +
    '</ul></details></div></div>';
}

export function renderDesignPage(data, copy, routes, activePage, content) {
  return header(data.association.name, routes, activePage) + '<div class="design-page">' +
    '<main id="main" tabindex="-1">' + content + '</main>' + footer(data, copy) + '</div>';
}

export function renderHomeDesign(data, copy, routes, asOf, {
  eventPath = event => '/events#' + encodeURIComponent(event.id),
  resultPath = id => '/results#' + encodeURIComponent(id),
} = {}) {
  return renderDesignPage(data, copy, routes, 'home', hero(data) + upcomingEvents(data, asOf, eventPath) +
    latestResults(data, resultPath) + notices(data.notices.items) + photoGallery(data.assets));
}

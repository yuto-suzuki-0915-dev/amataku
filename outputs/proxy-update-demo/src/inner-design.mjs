import { escapeHtml as escape } from './pages.mjs';
import { eventCategories } from './inner-routes.mjs';

const tableHeaders = {
  general: ['月日', '曜日', '大会名', '使用球', '男女', '種目', '内容', '会場', '開始帯'],
  junior: ['月日', '曜日', '大会名', '男女', '会場', '時間帯'],
  senior: ['月日', '曜日', '大会名', '男女', '会場', '時間帯'],
  related: ['月日', '曜日', '大会名', '会場', '備考'],
};
const scheduleName = '大会日程・年間予定';
const eventPath = event => '/events/' + event.category + '/#' + encodeURIComponent(event.id);
const yearsPath = year => '/results/' + year + '/';
const arrow = '<span class="link-arrow" aria-hidden="true">→</span>';
const assetPath = file => '/' + escape(file);
const anchor = (href, label) => '<a href="' + escape(href) + '">' + escape(label) + '</a>';
const paragraphs = items => items.map(text => '<p>' + escape(text).replaceAll('\n', '<br>') + '</p>').join('');

function dateLabel(date) {
  const [year, month, day] = date.split('-');
  return year + '年' + Number(month) + '月' + Number(day) + '日';
}

function dateMarkup(date) {
  return '<time datetime="' + escape(date) + '">' + escape(dateLabel(date)) + '</time>';
}

function innerPage(title, content, parent, meta = '') {
  const trail = '<nav class="inner-breadcrumb" aria-label="パンくずリスト"><ol><li>' + anchor('/', 'ホーム') + '</li>' +
    (parent ? '<li>' + anchor(parent.href, parent.label) + '</li>' : '') +
    '<li aria-current="page">' + escape(title) + '</li></ol></nav>';
  return '<div class="inner-page"><div class="inner-heading"><div class="design-inner">' + trail +
    (meta ? '<p class="inner-meta">' + escape(meta) + '</p>' : '') +
    '<h1 id="inner-page-title">' + escape(title) + '</h1></div></div><div class="design-inner inner-content">' + content + '</div></div>';
}

function sectionLinks(label, items, current) {
  return '<nav class="inner-tabs" aria-label="' + escape(label) + '"><ul>' +
    items.map(item => '<li><a href="' + escape(item.href) + '"' +
      (item.href === current ? ' aria-current="page"' : '') + '>' + escape(item.label) + '</a></li>').join('') +
    '</ul></nav>';
}

function pdfLink(doc, label) {
  return '<a class="inner-pdf" href="' + assetPath(doc.localPath) + '">' + escape(label) +
    '<span class="inner-pdf-type">PDF</span></a>';
}

function photos(images) {
  return '<details class="inner-photos"><summary>掲載写真</summary><ul>' + images.map(({ file, label }) =>
    '<li><a href="' + assetPath(file) + '"><img src="' + assetPath(file) +
    '" alt="' + escape(label) + '" loading="lazy"></a></li>').join('') + '</ul></details>';
}

function resultTournaments(data) {
  const tournaments = new Map();
  const groupToTournament = new Map();
  const groups = data.results.groups;
  // The imported source marks these divisions with a shared tournament name and date.
  const sameTournament = groups.length > 0 && groups.every(group => group.date === data.results.structuredDate &&
    group.name.includes(data.results.eventName));
  const scheduleMatch = sameTournament && data.events.find(event => event.id === 'general-06' &&
    event.startDate === data.results.structuredDate && event.name === data.results.eventName);
  for (const batch of sameTournament ? [groups] : groups.map(group => [group])) {
    const first = batch[0];
    const tournament = {
      href: '/results/tournament/' + first.id + '/',
      name: sameTournament ? data.results.eventName : first.name,
      date: first.date,
      groups: batch,
      event: scheduleMatch || undefined,
    };
    tournaments.set(tournament.href, tournament);
    for (const group of batch) groupToTournament.set(group.id, tournament);
  }
  return { tournaments: [...tournaments.values()], groupToTournament };
}

function scheduleTable(rows, category, asOf, doc, matched) {
  const headers = tableHeaders[category.id];
  const next = rows.find(event => event.endDate >= asOf);
  const body = rows.map(event => {
    const linked = matched?.event?.id === event.id;
    const cells = event.rawCells.map((cell, index) => {
      if (index === 0) {
        return '<time datetime="' + escape(event.startDate) + '">' + escape(cell.text) + '</time>' +
          (event === next ? '<span class="next-event-label">次の開催</span>' : '');
      }
      if (index === 2) return '<strong>' + escape(cell.text) + '</strong>';
      if (cell.sourceImage) {
        const source = cell.sourceImage.split('/').at(-1);
        return '<img class="inner-gender-symbol" src="/assets/source/' + escape(source) +
          '" alt="男女区分の原表記">';
      }
      return escape(cell.text);
    });
    if (linked) {
      cells[2] += '<div class="schedule-links">' + anchor(matched.href, '大会結果を見る') +
        (doc ? pdfLink(doc, '大会要項') : '') + '</div>';
    }
    return '<tr role="row" id="' + escape(event.id) + '"' + (event === next ? ' class="next-event"' : '') + '>' +
      cells.map((cell, index) => '<td role="cell" data-label="' + escape(headers[index]) + '">' + cell + '</td>').join('') +
      '</tr>';
  });
  return '<table class="inner-schedule" role="table"><caption class="visually-hidden">' + escape(category.label) +
    'の年間予定</caption><thead role="rowgroup"><tr role="row">' +
    headers.map(header => '<th role="columnheader" scope="col">' + escape(header) + '</th>').join('') +
    '</tr></thead><tbody role="rowgroup">' + body.join('') + '</tbody></table>';
}

function schedule(data, category, selection, asOf, matched) {
  const tabs = eventCategories.map(id => ({
    href: '/events/' + id + '/',
    label: data.categories.find(item => item.id === id).label,
  }));
  const events = data.events.filter(event => event.category === category.id)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.source.rowIndex - b.source.rowIndex);
  const schoolNote = data.schoolNotes.find(note => note.category === category.id);
  const doc = data.documents[0];
  const details = category.id === 'general'
    ? '<p class="inner-meta">会場（一般の部） 尼崎市ベイコム総合体育館</p>'
    : schoolNote ? '<p>' + escape(schoolNote.original) + '</p>' : '';
  const notes = category.id === 'general'
    ? '<aside class="inner-notes">' + paragraphs(data.scheduleNotes.map(note => '※' + note)) + '</aside>' : '';
  const document = doc
    ? '<div class="inner-document-line">' + pdfLink(doc, '年度の大会要項・登録資料') + '</div>' : '';
  const table = events.length ? scheduleTable(events, category, asOf, doc, matched) : '<p>掲載日程はありません。</p>';
  const gallery = category.id === 'general' ? photos([
    {file:'assets/source/plan.jpg', label:'大会・年間事業の掲載写真'},
    {file:'assets/source/plan_main_image1.jpg', label:'大会・年間事業の掲載写真1'},
    {file:'assets/source/plan_main_image2.jpg', label:'大会・年間事業の掲載写真2'},
  ]) : '';
  return innerPage(selection ? category.label : scheduleName, sectionLinks('大会の区分', tabs, '/events/' + category.id + '/') +
    '<section id="' + escape(category.id) + '" aria-labelledby="schedule-heading">' +
    '<div class="inner-section-head"><h2 id="schedule-heading">' + escape(selection ? '年間予定表' : category.label) +
    '</h2>' + document + '</div>' + details + table + notes + gallery + '</section>',
  selection ? {href:'/events/', label:scheduleName} : undefined, data.association.fiscalYearLabel);
}

function tournamentLink(tournament) {
  return '<a class="inner-list-link" href="' + escape(tournament.href) + '">' +
    '<span><strong>' + escape(tournament.name) + '</strong><small>' + tournament.groups.length + '部門の結果</small></span>' +
    arrow + '</a>';
}

function resultIndexRow(row) {
  const date = dateLabel(row.date);
  const prefix = row.title.match(new RegExp('^' + date + '(?:（[^）]+）)?\\s*'));
  const title = prefix ? row.title.slice(prefix[0].length) : row.title;
  return '<li><time datetime="' + escape(row.date) + '">' + escape(prefix?.[0].trim() ?? date) +
    '</time><div><strong>' + escape(title) + '</strong><div class="result-availability">' +
    '<span>結果表は未収録</span>' + anchor(row.url, '掲載元を確認') + '</div></div></li>';
}

function resultIndex(data, year, years, isLanding, resultData) {
  const options = years.map(item => ({href:yearsPath(item), label:item + '年'}));
  const latest = resultData.tournaments.toSorted((a,b) => b.date.localeCompare(a.date))[0];
  const seen = new Set();
  const entries = data.results.index.filter(row => row.date.startsWith(year)).toReversed().flatMap(row => {
    const tournament = resultData.groupToTournament.get(row.id);
    if (tournament && (seen.has(tournament.href) || (isLanding && tournament === latest))) return [];
    if (tournament) seen.add(tournament.href);
    const entry = tournament ? '<li>' + dateMarkup(tournament.date) + tournamentLink(tournament) + '</li>' : resultIndexRow(row);
    return [entry];
  });
  const featured = isLanding && latest
    ? '<section class="result-feature" aria-labelledby="result-latest"><h2 id="result-latest">最新の収録結果</h2>' +
      dateMarkup(latest.date) + tournamentLink(latest) + '</section>' : '';
  const yearHeading = isLanding ? '<h2 id="results-year">' + escape(year) + '年の大会結果</h2>' : '';
  const list = entries.length ? '<ul class="inner-list">' + entries.join('') + '</ul>' :
    (isLanding && featured ? '' : '<p>収録された結果一覧はありません。</p>');
  const archive = '<section id="archive" aria-labelledby="' + (isLanding ? 'results-year' : 'inner-page-title') + '">' +
    yearHeading + sectionLinks('開催年', options, yearsPath(year)) + list + '</section>';
  return innerPage(isLanding ? '大会結果' : year + '年の大会結果', featured + archive + (isLanding ?
    photos([{file:'assets/source/score.jpg',label:'大会結果の掲載写真'}]) : ''),
  isLanding ? undefined : {href:'/results/',label:'大会結果'});
}

function resultDetail(tournament) {
  const divisions = tournament.groups.map(group => ({href:'#' + group.id, label:group.division}));
  const tables = tournament.groups.map(group =>
    '<section class="inner-result-section" id="' + escape(group.id) + '"><h2>' + escape(group.division) + '</h2>' +
    '<p class="table-hint">表が画面に収まらないときは、横にスクロールできます。</p>' +
    '<div class="inner-table-scroll" role="region" tabindex="0" aria-label="' + escape(group.division) + 'の結果表">' +
    '<table class="inner-data-table"><caption class="visually-hidden">' + escape(group.name) +
    '</caption><thead><tr><th scope="col">種別番号</th><th scope="col">順位</th><th scope="col">チーム名</th>' +
    '<th scope="col">選手名</th></tr></thead><tbody>' + group.rows.map(row =>
      '<tr><td>' + escape(row.groupRaw) + '</td><td>' + escape(row.rank) + '</td><td>' + escape(row.team) +
      '</td><td>' + row.players.map(player => '<span class="result-player">' + escape(player) + '</span>').join(' ') +
      '</td></tr>').join('') + '</tbody></table></div><p class="inner-source">' +
    anchor(group.source.url, 'この部門の掲載元を確認') + '</p></section>');
  const backToYear = anchor(yearsPath(tournament.date.slice(0,4)), '開催年の一覧へ戻る');
  const backToSchedule = tournament.event ? anchor(eventPath(tournament.event), '大会日程を確認') : '';
  return innerPage(tournament.name, '<div class="inner-actions">' + backToYear + backToSchedule + '</div>' +
    sectionLinks('競技部門', divisions) + tables.join(''), {href:'/results/', label:'大会結果'}, dateLabel(tournament.date));
}

function registration(data, sections) {
  const sectionOrder = ['rules','individual','fees','application','deadline','payment','period'];
  const indexed = sectionOrder.map(id => sections.find(section => section.id === id)).filter(Boolean);
  const contactImages = new Map();
  for (const { originalImage, label } of data.registration.contacts) {
    const categories = contactImages.get(originalImage) ?? [];
    categories.push(label);
    contactImages.set(originalImage, categories);
  }
  const images = names => '<div class="inner-contact-images">' + names.map(([file, label]) =>
    '<a href="' + assetPath(file) + '"><img src="' + assetPath(file) + '" alt="' + escape(label) +
    '" loading="lazy"></a>').join('') + '</div>';
  const details = indexed.map(section => {
    let attachments = '';
    if (section.id === 'application') {
      attachments = images([...contactImages].map(([file, categories]) =>
        [file, '問い合わせ・申込先（' + categories.join('・') + '）']));
    } else if (section.id === 'payment') {
      attachments = images([[data.registration.paymentImage.localPath, '加盟費等の振込先']]);
    }
    return '<section class="inner-reading" id="' + escape(section.id) + '"><h2>' + escape(section.label) +
      '</h2>' + paragraphs(section.paragraphs) + attachments + '</section>';
  });
  const doc = data.documents[0];
  return innerPage('登録・加盟案内', '<p class="inner-scope">営業用デモ。実際の申込・支払いは協会の最新案内をご確認ください。</p>' +
    sectionLinks('登録と加盟の案内', indexed.map(section => ({href:'#'+section.id, label:section.label}))) +
    details.join('') + (doc ? '<section class="inner-reading" id="documents"><h2>大会要項・登録資料</h2>' +
      pdfLink(doc, doc.title) + '</section>' : ''), undefined, data.registration.fiscalYearLabel);
}

function associationPage(data, copy, section) {
  const association = data.association;
  const options = [{href:'/about/',label:'会長挨拶'},{href:'/about/history/',label:'協会の沿革'},
    {href:'/about/officers/',label:'役員情報'}];
  const selected = options.find(item => item.href === section);
  let content;
  if (section === '/about/') {
    content = '<section class="inner-reading" id="greeting"><h2>会長挨拶</h2>' + paragraphs(association.greeting.paragraphs) +
      '<p class="inner-signature">' + escape(association.greeting.signature) + '</p></section>' +
      photos([{file:'assets/source/about.jpg',label:'協会紹介の掲載写真'}]);
  } else if (section === '/about/history/') {
    content = '<section class="inner-reading" id="history"><ul class="inner-history">' +
      association.history.map(item => '<li>' + escape(item.original) + '</li>').join('') +
      '</ul><p>' + escape(copy.membershipOriginal) + '</p></section>';
  } else {
    content = '<section class="inner-reading" id="officers"><h2>役員名簿</h2><div class="inner-table-scroll" role="region" ' +
      'tabindex="0" aria-label="役員名簿"><table class="inner-data-table officer-table"><thead><tr><th scope="col">役職名</th>' +
      '<th scope="col">氏名</th><th scope="col">勤務先</th></tr></thead><tbody>' + association.officers.map(officer =>
        '<tr><td>' + escape(officer.role) + '</td><td>' + escape(officer.name) + '</td><td>' +
        escape(officer.workplace) + '</td></tr>').join('') + '</tbody></table></div></section>' +
      '<section class="inner-reading" id="former"><h2>歴代役員の推移</h2><div class="inner-columns">' +
      association.formerOfficers.map(group => '<section><h3>' + escape(group.title) + '</h3><ul class="inner-history">' +
        group.entries.map(entry => '<li>' + escape(entry) + '</li>').join('') + '</ul></section>').join('') +
      '</div></section>';
  }
  return innerPage(section === '/about/' ? '協会について' : selected.label,
    sectionLinks('協会についての案内', options, section) + content,
    section === '/about/' ? undefined : {href:'/about/', label:'協会について'}, section.endsWith('/officers/') ?
      association.fiscalYearLabel : '');
}

function referencePage(references, resultPath) {
  const related = references.related.map(item => '<li id="' + escape(item.id) + '"><strong>' + escape(item.label) +
    '</strong><p class="reference-address">' + escape(item.url) + '</p></li>').join('');
  const records = references.results.map(item => '<li id="' + escape(item.id) + '"><strong>' + escape(item.title) +
    '</strong><div class="result-availability">' + (item.status === 'structured' ?
      anchor(resultPath(item.id), 'この大会の結果表を見る') : '<span>結果表は未収録</span>') +
    '</div><p class="reference-address">' + escape(item.url) + '</p></li>').join('');
  return innerPage('掲載元・関連団体', '<section class="inner-reading"><h2>関連団体</h2>' +
    '<ul class="inner-reference-list">' + related + '</ul></section>' +
    '<section class="inner-reading" id="original-site"><h2>尼崎市卓球協会の掲載元</h2><p class="reference-address">' +
    escape(references.site) + '</p></section><section class="inner-reading"><div class="inner-section-head">' +
    '<h2>大会結果の掲載元</h2>' + anchor('/results/#archive', '大会結果の索引へ戻る') +
    '</div><ul class="inner-reference-list">' + records + '</ul></section>');
}

export function innerDesignPages(data, copy, references, registrationSections, asOf) {
  const output = new Map();
  const add = (id, path, label, content) =>
    output.set(path.slice(1) + 'index.html', {page:{id,path,label}, content});
  const results = resultTournaments(data);
  const resultPath = id => {
    const entry = results.groupToTournament.get(id);
    return entry ? entry.href + '#' + encodeURIComponent(id) : '/references/#' + encodeURIComponent(id);
  };
  const matched = results.tournaments.find(tournament => tournament.event);
  const general = data.categories.find(category => category.id === 'general');
  add('events','/events/',scheduleName,schedule(data, general, false, asOf, matched));
  for (const category of data.categories) {
    add('events','/events/'+category.id+'/',category.label,schedule(data, category, true, asOf, matched));
  }
  const years = [...new Set(data.results.index.map(row => row.date.slice(0,4)))].sort().reverse();
  add('results','/results/','大会結果',resultIndex(data, years[0] ?? asOf.slice(0,4), years, true, results));
  for (const year of years) {
    add('results',yearsPath(year),year+'年の大会結果',resultIndex(data, year, years, false, results));
  }
  for (const tournament of results.tournaments) {
    add('results',tournament.href,tournament.name,resultDetail(tournament));
  }
  add('registration','/registration/','登録・加盟案内',registration(data, registrationSections(data)));
  add('about','/about/','協会について',associationPage(data, copy, '/about/'));
  add('about','/about/history/','協会の沿革',associationPage(data, copy, '/about/history/'));
  add('about','/about/officers/','役員情報',associationPage(data, copy, '/about/officers/'));
  add('references','/references/','掲載元・関連団体',referencePage(references, resultPath));
  return {output, eventPath, resultPath};
}

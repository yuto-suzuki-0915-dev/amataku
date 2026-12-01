export const eventCategories = ['general', 'junior', 'senior', 'related'];

const sectionPath = new RegExp('^/(events/(' + eventCategories.join('|') +
  ')|results/([0-9]{4}|tournament/[a-z0-9-]+)|about/(history|officers))/?$');

export function nestedPageResource(pathname) {
  const match = sectionPath.exec(pathname);
  if (!match) return undefined;
  return { file: match[1] + '/index.html', contentType: 'text/html; charset=utf-8', optional: true };
}

export function nestedPageFiles(files) {
  const suffix = '/index.html';
  return Array.from(files).filter(file =>
    file.endsWith(suffix) && nestedPageResource('/' + file.slice(0, -suffix.length))).sort();
}

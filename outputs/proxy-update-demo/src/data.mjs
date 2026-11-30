import { readFile } from 'node:fs/promises';
import { categories } from './pages.mjs';

const eventFields = ['id', 'category', 'name', 'date', 'venue', 'start', 'end', 'format'];
const resultFields = ['eventId', 'division', 'rows'];
const rankFields = ['rank', 'team'];
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isLabel = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 100;

function hasFields(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateEvents(events) {
  if (!Array.isArray(events)) throw new Error('events.json は配列で記述してください。');
  const ids = new Set();
  for (const [index, event] of events.entries()) {
    const item = 'events.json の ' + (index + 1) + ' 件目';
    if (!hasFields(event, eventFields)) throw new Error(item + ' に不足または未定義の項目があります。');
    if (typeof event.id !== 'string' || !idPattern.test(event.id) || ids.has(event.id)) {
      throw new Error(item + ' の id が無効または重複しています。');
    }
    if (!categories.some(category => category.id === event.category)) {
      throw new Error(item + ' の category が無効です。');
    }
    if (!isDate(event.date)) throw new Error(item + ' の date は実在する YYYY-MM-DD の日付にしてください。');
    if (typeof event.start !== 'string' || typeof event.end !== 'string' ||
        !timePattern.test(event.start) || !timePattern.test(event.end) || event.start >= event.end) {
      throw new Error(item + ' の時刻は HH:MM 形式で、開始を終了より前にしてください。');
    }
    if (!['name', 'venue', 'format'].every(field => isLabel(event[field]))) {
      throw new Error(item + ' の大会名・会場・種目を入力してください（各100文字以内）。');
    }
    ids.add(event.id);
  }
}

function validateResults(results, byId) {
  if (!Array.isArray(results)) throw new Error('results.json は配列で記述してください。');
  const divisions = new Map();
  for (const [index, result] of results.entries()) {
    const item = 'results.json の ' + (index + 1) + ' 件目';
    if (!hasFields(result, resultFields) || !byId.has(result.eventId) || !isLabel(result.division) ||
        !Array.isArray(result.rows) || result.rows.length === 0) {
      throw new Error(item + ' の大会ID・部門・結果行を確認してください。');
    }
    const existing = divisions.get(result.eventId) ?? new Set();
    if (existing.has(result.division)) throw new Error(item + ' の大会と部門が重複しています。');
    existing.add(result.division);
    divisions.set(result.eventId, existing);

    if (!result.rows.every(row => hasFields(row, rankFields) &&
        Number.isSafeInteger(row.rank) && row.rank >= 1 && isLabel(row.team))) {
      throw new Error(item + ' の各結果行に正の整数の順位とチーム名が必要です。');
    }
  }
}

async function loadJson(dataDirectory, name) {
  const text = await readFile(new URL(name, dataDirectory), 'utf8');
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error(name + ' をJSONとして読み込めません。括弧・引用符・カンマを確認してください。');
  }
}

export async function loadData(dataDirectory) {
  const [events, results] = await Promise.all([
    loadJson(dataDirectory, 'events.json'),
    loadJson(dataDirectory, 'results.json'),
  ]);
  validateEvents(events);
  const byId = new Map(events.map(event => [event.id, event]));
  validateResults(results, byId);
  return {
    events: [...events].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)),
    results: results.map(result => ({
      ...result,
      event: byId.get(result.eventId),
      rows: [...result.rows].sort((a, b) => a.rank - b.rank),
    })).sort((a, b) => b.event.date.localeCompare(a.event.date)),
  };
}

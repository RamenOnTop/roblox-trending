import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readSnapshotArchive, snapshotArchivePattern } from './lib/historyArchive.mjs';
import { averageWindow, daysBefore, groupThemes, rankThemes } from '../src/app/lib/themeSignals.mjs';

const [archiveDir, dashboardPath] = process.argv.slice(2);
if (!archiveDir || !dashboardPath) throw new Error('Pass the archive folder and dashboard JSON.');
const dashboard = JSON.parse(await readFile(dashboardPath, 'utf8'));
const daily = new Map();
const firstSeen = new Map();
let observations = 0;
for (const name of (await readdir(archiveDir)).sort()) {
  if (!snapshotArchivePattern.test(name)) continue;
  const manifest = JSON.parse(await readFile(join(archiveDir, name + '.manifest.json'), 'utf8'));
  if (daily.has(manifest.archiveDay)) throw new Error('Multiple archive versions for ' + manifest.archiveDay);
  const rows = readSnapshotArchive(name, await readFile(join(archiveDir, name)), manifest);
  const hourly = new Map();
  for (const row of rows) {
    if (!firstSeen.has(row.gameId)) firstSeen.set(row.gameId, manifest.archiveDay);
    const key = row.gameId + ':' + row.capturedAt.slice(11, 13);
    if (!hourly.has(key) || hourly.get(key).capturedAt < row.capturedAt) hourly.set(key, row);
  }
  const totals = new Map();
  for (const { gameId, activePlayers } of hourly.values()) {
    const tally = totals.get(gameId) ?? { sum: 0, hours: 0 };
    tally.sum += activePlayers;
    tally.hours++;
    totals.set(gameId, tally);
  }
  daily.set(manifest.archiveDay, new Map([...totals].filter(([, tally]) => tally.hours >= 12)
    .map(([id, tally]) => [id, tally.sum / tally.hours])));
  observations += rows.length;
}
const days = [...daily.keys()];
const dayMs = 86400000;
if (days.length < 21 || days.some((day, index) => index && Date.parse(day) - Date.parse(days[index - 1]) !== dayMs)) {
  throw new Error('Need at least 21 consecutive verified UTC days.');
}

const excluded = new Set('the and for with from your this that game games new update roblox beta alpha official free simulator sim'.split(' '));
const themes = new Map();
for (const game of dashboard.games) {
  const title = game.name.normalize('NFKC').toLowerCase().replace(/\[[^\]]*\]/gu, ' ').replace(/\brag[\s-]+doll\b/gu, 'ragdoll');
  const labels = new Set((title.match(/\p{L}{3,}/gu) ?? []).filter(word => !excluded.has(word)));
  if (game.genreL1) labels.add('Genre: ' + game.genreL1);
  if (game.genreL1 && game.genreL2) labels.add('Genre: ' + game.genreL1 + ' / ' + game.genreL2);
  for (const label of labels) {
    if (!themes.has(label)) themes.set(label, new Set());
    themes.get(label).add(String(game.id));
  }
}

function week(start) {
  const totals = new Map();
  for (const day of days.slice(start, start + 7)) {
    for (const [id, players] of daily.get(day)) {
      const tally = totals.get(id) ?? { sum: 0, days: 0 };
      tally.sum += players;
      tally.days++;
      totals.set(id, tally);
    }
  }
  return new Map([...totals].filter(([, tally]) => tally.days === 7).map(([id, tally]) => [id, tally.sum / 7]));
}

function rank(entries, field, count) {
  return [...entries].sort((a, b) => b[field] - a[field] || a.id.localeCompare(b.id)).slice(0, count);
}

const rounds = [];
const newGameRounds = [];
for (let start = 14; start + 7 <= days.length; start += 7) {
  const older = week(start - 14);
  const current = week(start - 7);
  const future = week(start);
  const newGames = [];
  for (const [id, firstDay] of firstSeen) {
    if (firstDay < days[start - 7] || firstDay > days[start - 3]) continue;
    const recent = days.slice(start - 3, start).map(day => daily.get(day).get(id));
    if (recent.some(value => value === undefined)) continue;
    const now = recent.reduce((sum, value) => sum + value, 0) / recent.length;
    if (now < 100) continue;
    const next = future.get(id);
    const momentum = (recent[2] - recent[0]) / Math.max(recent[0], 100);
    newGames.push({ id, now, next, momentum, score: momentum * Math.log1p(Math.max(0, recent[2] - recent[0])),
      hit: next === undefined ? null : next - now >= Math.max(100, now * 0.25) });
  }
  newGameRounds.push({ outcomeStart: days[start], outcomeEnd: days[start + 6], eligibleGames: newGames.length,
    audience: rank(newGames, 'now', 10), momentum: rank(newGames, 'momentum', 10), candidate: rank(newGames, 'score', 10) });
  const games = new Map();
  for (const [id, now] of current) {
    if (!older.has(id) || now < 100) continue;
    const previous = older.get(id);
    const next = future.get(id);
    const momentum = (now - previous) / Math.max(previous, 100);
    games.set(id, { id, now, next, momentum, score: momentum * Math.log1p(Math.max(0, now - previous)),
      hit: next === undefined ? null : next - now >= Math.max(100, now * 0.25) });
  }
  const topicEntries = [];
  for (const [id, members] of themes) {
    const group = [...members].map(member => games.get(member)).filter(Boolean);
    if (group.length < 3) continue;
    const audience = group.reduce((sum, game) => sum + game.now, 0);
    const previousAudience = group.reduce((sum, game) => sum + older.get(game.id), 0);
    const momentum = (audience - previousAudience) / Math.max(previousAudience, 100);
    const breadth = group.filter(game => game.momentum > 0).length / group.length;
    const concentration = Math.max(...group.map(game => game.now)) / audience;
    const observed = group.filter(game => game.next !== undefined);
    const observedNow = observed.reduce((sum, game) => sum + game.now, 0);
    const gain = observed.reduce((sum, game) => sum + game.next - game.now, 0);
    topicEntries.push({ id, games: group.length, momentum, score: Math.max(0, momentum) * breadth * (1 - concentration),
      hit: observed.length < Math.max(3, Math.ceil(group.length * 0.8)) ? null :
        gain >= Math.max(300, observedNow * 0.15) && observed.filter(game => game.hit).length >= 2 });
  }
  rounds.push({ outcomeStart: days[start], outcomeEnd: days[start + 6], eligibleGames: games.size,
    gameMomentum: rank(games.values(), 'momentum', 10), gameCandidate: rank(games.values(), 'score', 10),
    themeMomentum: rank(topicEntries, 'momentum', 5), themeCandidate: rank(topicEntries, 'score', 5),
    ragdoll: topicEntries.find(topic => topic.id === 'ragdoll') ?? null });
}
const totals = Object.fromEntries(['gameMomentum', 'gameCandidate', 'themeMomentum', 'themeCandidate'].map(key => {
  const picks = rounds.flatMap(round => round[key]);
  return [key, { picks: picks.length, hits: picks.filter(pick => pick.hit === true).length,
    unscored: picks.filter(pick => pick.hit === null).length }];
}));
const newGameTotals = Object.fromEntries(['audience', 'momentum', 'candidate'].map(key => {
  const picks = newGameRounds.flatMap(round => round[key]);
  return [key, { picks: picks.length, hits: picks.filter(pick => pick.hit === true).length,
    unscored: picks.filter(pick => pick.hit === null).length }];
}));
const groups = groupThemes(dashboard.games);
const lookup = (day, id) => daily.get(day)?.get(id);
const alerts = [];
for (const [index, cutoff] of days.entries()) {
  for (const period of [3, 7]) {
    if (index < period * 2) continue;
    for (const theme of rankThemes(groups, cutoff, period, lookup, game => firstSeen.get(game.id)).filter(theme => theme.qualifies).slice(0, 5)) {
      const outcomes = [3, 7].map(horizon => {
        const upcoming = days.slice(index, index + horizon);
        if (upcoming.length < horizon) return { horizon, held: null, daysToPeak: null };
        const prior = daysBefore(cutoff, horizon);
        const comparable = theme.members.flatMap(game => {
          const after = averageWindow(upcoming, day => lookup(day, game.id));
          const before = averageWindow(prior, day => lookup(day, game.id));
          return after === null || before === null ? [] : [{ ...game, now: after, before }];
        });
        if (comparable.length < Math.max(3, Math.ceil(theme.members.length * 0.8))) return { horizon, held: null, daysToPeak: null };
        const baseline = comparable.reduce((sum, game) => sum + game.before, 0);
        const audience = upcoming.map(day => comparable.reduce((sum, game) => sum + lookup(day, game.id), 0));
        return { horizon, held: audience.reduce((sum, value) => sum + value, 0) / horizon >= baseline * 1.1,
          daysToPeak: audience.indexOf(Math.max(...audience)) + 1 };
      });
      alerts.push({ cutoff, period, label: theme.label, games: theme.members.length, entrants: theme.entrants, outcomes });
    }
  }
}
console.log(JSON.stringify({ firstDay: days[0], lastDay: days.at(-1), archiveDays: days.length, observations,
  metadataAsOf: dashboard.meta.generatedAt, themeEvaluation: 'Retrospective current-title and genre cohort',
  totals, rounds, newGameTotals, newGameRounds, alerts }, null, 2));

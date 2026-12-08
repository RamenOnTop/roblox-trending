import { appendFile, readFile, stat } from 'node:fs/promises';

const data = new URL('../public/data/', import.meta.url);
const dashboard = JSON.parse(await readFile(new URL('dashboard.json', data), 'utf8'));
const capturedAt = dashboard.meta?.generatedAt;
if (!Number.isFinite(Date.parse(capturedAt)) || !Array.isArray(dashboard.games) || !dashboard.games.length) {
  throw new Error('Published dashboard is missing a valid collection timestamp or games.');
}
for (const {id} of dashboard.games) {
  if (typeof id !== 'string' || !/^\d+$/.test(id)) throw new Error('Invalid published game ID.');
  if (!(await stat(new URL(`games/${id}.json`, data))).isFile()) throw new Error(`Missing history for game ${id}.`);
}
JSON.parse(await readFile(new URL('mlLab.json', data), 'utf8'));
if (process.env.GITHUB_OUTPUT) {
  await appendFile(process.env.GITHUB_OUTPUT, `capturedAt=${new Date(capturedAt).toISOString()}\n`);
}
console.log(`Reusing ${dashboard.games.length} games from ${capturedAt}.`);

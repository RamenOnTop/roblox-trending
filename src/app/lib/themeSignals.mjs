const ignored = new Set('the and for with from your this that game games new update roblox beta alpha official free simulator sim'.split(' '));

export function themeLabels(game) {
  const title = game.name.normalize('NFKC').toLowerCase()
    .replace(/\[[^\]]*\]/gu, ' ').replace(/\brag[\s-]+doll\b/gu, 'ragdoll');
  const labels = new Set((title.match(/\p{L}{3,}/gu) ?? []).filter(word => !ignored.has(word)));
  if (game.genreL1) labels.add('Genre: ' + game.genreL1);
  if (game.genreL1 && game.genreL2) labels.add('Genre: ' + game.genreL1 + ' / ' + game.genreL2);
  return labels;
}

export function themeSignal(members) {
  const ordered = [...members].sort((a, b) => b.now - a.now);
  const audience = ordered.reduce((sum, game) => sum + game.now, 0);
  const before = ordered.reduce((sum, game) => sum + game.before, 0);
  const gain = audience - before;
  const withoutLeader = ordered.slice(1).reduce((sum, game) => sum + game.now - game.before, 0);
  const gaining = ordered.filter(game => game.now >= game.before * 1.1 && game.now - game.before >= 25);
  const creators = new Set(gaining.map(game => game.creator).filter(Boolean)).size;
  const growth = before > 0 ? gain / before : 0;
  return { audience, growth, withoutLeader, gaining: gaining.length, creators,
    qualifies: ordered.length >= 3 && growth >= 0.1 && withoutLeader >= 100 && creators >= 2,
    score: Math.max(0, growth) * Math.log1p(Math.max(0, withoutLeader)) * creators };
}

export function averageWindow(days, lookup) {
  const values = days.map(lookup).filter(value => Number.isFinite(value));
  return values.length === days.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function daysBefore(cutoff, count, offset = 0) {
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.parse(cutoff) - (offset + index + 1) * 86400000).toISOString().slice(0, 10));
}

export function rankThemes(groups, cutoff, count, lookup, firstSeen) {
  const recent = daysBefore(cutoff, count);
  const earlier = daysBefore(cutoff, count, count);
  return [...groups].flatMap(([label, games]) => {
    const members = games.flatMap(game => {
      const now = averageWindow(recent, day => lookup(day, game.id));
      const before = averageWindow(earlier, day => lookup(day, game.id));
      return now === null || before === null ? [] : [{ ...game, now, before }];
    });
    if (members.length < 3) return [];
    const entrants = games.filter(game => {
      const day = firstSeen(game)?.slice(0, 10);
      return day && recent.includes(day);
    }).length;
    return [{ label, members, entrants, ...themeSignal(members) }];
  }).sort((a, b) => Number(b.qualifies) - Number(a.qualifies) || b.score - a.score || a.label.localeCompare(b.label));
}

export function groupThemes(games) {
  const groups = new Map();
  for (const game of games) for (const label of themeLabels(game)) {
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(game);
  }
  return groups;
}

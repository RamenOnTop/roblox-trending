'use client';
import {useMemo,useState} from 'react';
import {gameHref,type Dataset,type Game} from '../lib/dashboardData';
import {groupThemes,rankThemes} from '../lib/themeSignals.mjs';
import {PageLink} from './TrendsUi';
import replay from '../lib/themeReplay.json';

export default function ThemeWatchlist({dataset}:{dataset:Dataset}) {
  const [period,setPeriod] = useState(3);
  const [query,setQuery] = useState('');
  const [alertsOnly,setAlertsOnly] = useState(false);
  const groups = useMemo(() => groupThemes(dataset.games), [dataset.games]);
  const games = useMemo(() => new Map(dataset.games.map(game => [game.id,game])), [dataset.games]);
  const cutoff = dataset.meta.generatedAt?.slice(0,10);
  const themes = useMemo(() => cutoff ? rankThemes(groups, cutoff, period,
    (day:string,id:string) => games.get(id)?.dailyPlayers?.[day], (game:Game) => game.firstSeenAt) : [],
  [groups,games,cutoff,period]);
  const visible = themes.filter(theme => (!alertsOnly || theme.qualifies) && theme.label.toLowerCase().includes(query.trim().toLowerCase())).slice(0,15);

  return <section aria-label="Theme watchlist" className="breakoutsSpace">
    <div className="breakoutToolbar">
      <div className="segmented" aria-label="Trend window">{[3,7].map(days =>
        <button key={days} aria-pressed={period===days} className={period===days?'active':''} onClick={()=>setPeriod(days)}>{days} days</button>)}</div>
      <label>Search themes <input type="search" value={query} placeholder="e.g. ragdoll" onChange={event=>setQuery(event.target.value)}/></label>
      <label><input type="checkbox" checked={alertsOnly} onChange={event=>setAlertsOnly(event.target.checked)}/> Only alerts</label>
    </div>
    <p className="chartNote">Compares the last {period} completed UTC days with the previous {period}. An alert needs 10% group growth, gains from two creators, and 100 extra average players after removing the largest game.</p>
    {!visible.length && <p className="panel breakoutEmpty">{themes.length ? 'No themes match these filters.' : 'Waiting for enough daily player history.'}</p>}
    {visible.map(theme => <details key={theme.label} className="panel methodCard">
      <summary><strong>{theme.label}</strong> · {theme.qualifies ? 'Rising across creators' : 'Watching'} · {Math.round(theme.growth*100)}% audience change</summary>
      <p>{theme.members.length} comparable games · {theme.gaining} gaining across {theme.creators} creators · {theme.entrants} newly tracked</p>
      <p>Change without the largest game: {Math.round(theme.withoutLeader).toLocaleString()} average players</p>
      <ul>{[...theme.members].sort((a,b)=>b.now-a.now).slice(0,8).map(game =>
        <li key={game.id}><PageLink href={gameHref(game.id)}>{game.name}</PageLink> · {game.creator} · {Math.round(game.now-game.before).toLocaleString()} average player change</li>)}</ul>
    </details>)}
    <p className="chartNote">Themes use title words and Roblox genres in our tracked sample. Newly tracked games may have been live for longer.</p>
    <details className="panel methodCard">
      <summary><strong>How alerts held up in the archive</strong></summary>
      <p>{replay.firstDay} to {replay.lastDay} · {replay.observations.toLocaleString()} observations. This replay uses current titles and genres, and counts repeat daily alerts.</p>
      <ul>{replay.outcomes.map(result => <li key={result.horizon}>
        {result.horizon} days · {result.held} of {result.scored} scored alerts gained at least 10% more average players.
        Among those, the median peak was on day {result.medianDaysToPeak} of the outcome window.
      </li>)}</ul>
    </details>
  </section>;
}

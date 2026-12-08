'use client';
import {useMemo,useState} from 'react';
import {gameHref,type Dataset,type Game} from '../lib/dashboardData';
import {groupThemes,rankThemes} from '../lib/themeSignals.mjs';
import {GameIcon,Icon,PageLink} from './TrendsUi';
import replay from '../lib/themeReplay.json';

export default function ThemeWatchlist({dataset}:{dataset:Dataset}) {
  const [period,setPeriod] = useState(3);
  const [kind,setKind] = useState('topics');
  const [query,setQuery] = useState('');
  const [alertsOnly,setAlertsOnly] = useState(false);
  const groups = useMemo(() => groupThemes(dataset.games), [dataset.games]);
  const games = useMemo(() => new Map(dataset.games.map(game => [game.id,game])), [dataset.games]);
  const cutoff = dataset.meta.generatedAt?.slice(0,10);
  const themes = useMemo(() => cutoff ? rankThemes(groups, cutoff, period,
    (day:string,id:string) => games.get(id)?.dailyPlayers?.[day], (game:Game) => game.firstSeenAt) : [],
  [groups,games,cutoff,period]);
  const category = themes.filter(theme => theme.label.startsWith('Genre: ') === (kind === 'genres'));
  const matching = category.filter(theme => (!alertsOnly || theme.qualifies) && theme.label.toLowerCase().includes(query.trim().toLowerCase()));

  return <section aria-label="Theme watchlist" className="breakoutsSpace">
    <div className="breakoutToolbar themeToolbar">
      <div className="segmented" aria-label="Theme type">{['topics','genres'].map(type =>
        <button key={type} aria-pressed={kind===type} className={kind===type?'active':''} onClick={()=>setKind(type)}>{type==='topics'?'Title themes':'Roblox genres'}</button>)}</div>
      <div className="segmented" aria-label="Trend window">{[3,7].map(days =>
        <button key={days} aria-pressed={period===days} className={period===days?'active':''} onClick={()=>setPeriod(days)}>{days} days</button>)}</div>
      <label className="themeSearch"><Icon name="discover" size={16}/><input aria-label="Search themes" type="search" value={query} placeholder={kind==='topics'?'Search title themes…':'Search genres…'} onChange={event=>setQuery(event.target.value)}/></label>
      <button className="softButton" aria-pressed={alertsOnly} onClick={()=>setAlertsOnly(!alertsOnly)}>{alertsOnly?'Alerts only':'All signals'}</button>
    </div>
    <div className="breakoutSummary">
      <div><strong>{category.filter(theme=>theme.qualifies).length}</strong><span>rising across creators</span></div>
      <div><strong>{category.length}</strong><span>{kind==='topics'?'title themes':'genres'} with usable history</span></div>
      <div><strong>{matching.length}</strong><span>matching your filters</span></div>
    </div>
    <div className="breakoutLayout">
      <div className="breakoutMain">
        <div className="sectionHeading"><h2>{kind==='topics'?'Title themes':'Roblox genres'}</h2><span className="resultCount">Showing {Math.min(matching.length,15)} of {matching.length}</span></div>
        <p className="sectionDescription">The last {period} completed UTC days compared with the previous {period}. Open a card to see which games are driving the change.</p>
        {!matching.length && <p className="panel breakoutEmpty">{themes.length?'No themes match these filters.':'Waiting for enough daily player history.'}</p>}
        <div className="breakoutCards">{matching.slice(0,15).map(theme=><article key={theme.label} className="panel breakoutCard">
          <div className="breakoutCardHead">
            <div className="breakoutIdentity"><span className="themeGlyph"><Icon name="chart" size={20}/></span><span><strong className="themeTitle">{theme.label.replace(/^Genre: /,'')}</strong><small>{theme.members.length} comparable games · {theme.entrants} newly tracked</small></span></div>
            <span className={theme.qualifies?'breakoutHeld':'quietLabel'}>{theme.qualifies?'Rising across creators':'Watching'}</span>
          </div>
          <div className="breakoutNumbers themeNumbers">
            <div><strong className={theme.growth>=0?'positive':'negative'}>{theme.growth>0?'+':''}{Math.round(theme.growth*100)}%</strong><small>audience change</small></div>
            <div><strong>{theme.gaining}</strong><small>growing games · {theme.creators} creators</small></div>
            <div><strong>{Math.round(theme.withoutLeader).toLocaleString()}</strong><small>player change without the largest game</small></div>
          </div>
          <details className="themeGames"><summary>See games behind this theme</summary>
            {[...theme.members].sort((a,b)=>b.now-a.now).slice(0,8).map(member=>{
              const game=games.get(member.id);
              return <PageLink className="developingRow themeGameRow" key={member.id} href={gameHref(member.id)}>
                {game&&<GameIcon game={game} size="small"/>}<span className="developingName"><strong>{member.name}</strong><small>{member.creator}</small></span>
                <span>{member.now>member.before?'+':''}{Math.round(member.now-member.before).toLocaleString()}</span><Icon name="arrow" size={14}/>
              </PageLink>;
            })}
          </details>
        </article>)}</div>
      </div>
      <aside className="breakoutAside">
        <section className="panel breakoutMethod"><Icon name="info" size={20}/><h2>What triggers an alert?</h2><p>Audience rises at least 10%, games from two or more creators gain players, and the group gains at least 100 average players after removing its largest game.</p><p className="breakoutCaveat">Newly tracked means first seen by this dashboard. Title themes group games by words in their names.</p></section>
        <section className="panel breakoutGenres"><h2>Archive replay</h2><p className="sectionDescription">{replay.firstDay} to {replay.lastDay} · {replay.observations.toLocaleString()} observations</p>
          {replay.outcomes.map(result=><div className="themeReplayRow" key={result.horizon}><strong>{Math.round(result.held/result.scored*100)}%</strong><span>gained another 10% over {result.horizon} days<small>{result.held} of {result.scored} scored alerts · median peak on day {result.medianDaysToPeak} among gains</small></span></div>)}
          <p className="chartNote">Uses current titles and genres and counts repeat daily alerts.</p>
        </section>
      </aside>
    </div>
  </section>;
}

'use client';
import {useEffect, useState, useRef} from 'react';
import css from './Compact.module.css';

const names={open:'Neu',accepted:'Angenommen',played:'Gespielt',rejected:'Abgelehnt'};
const shapes={
  screen:'M2 3h20v14H2z M12 17v4 M7 21h10',
  guest:'M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2 M12 3a4 4 0 1 0 .01 0',
  clock:'M12 2a10 10 0 1 0 .01 0 M12 6v6l4 2',
  full:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
  tick:'M3 13l6 6L21 5', cross:'M4 4l16 16M20 4L4 20',
  wave:'M1 12h3l2-7 3 15 3-18 3 19 3-13 2 4h3',
  gear:'M10 2h4l1 3 3-1 3 4-2 2v4l2 2-3 4-3-1-1 3h-4l-1-3-3 1-3-4 2-2v-4L3 8l3-4 3 1z M12 9a3 3 0 1 0 .01 0'
};
function Icon({id}){
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {id==='music'?<><circle cx="12" cy="12" r="11" fill="currentColor" stroke="none"/><path d="M5 8Q12 6 19 10M6 12Q12 10 18 13.5M7 16Q12 14 16.5 17" stroke="#101316"/></>:<path d={shapes[id]}/>}
  </svg>
}
function Cover({item}){
  const [failed,setFailed]=useState(false);
  const hue=Array.from(item.song_title||'').reduce((n,c)=>n+c.charCodeAt(0),0)%360;
  return item.spotify_image&&!failed ? <img alt="" src={item.spotify_image} onError={()=>setFailed(true)}/> :
    <span className={css.art} style={{'--tone':hue}}><Icon id="wave"/></span>
}
export default function Compact(p){
  const [panel,setPanel]=useState('');
  const [row,setRow]=useState(null);
  const [clock,setClock]=useState('');
  const [full,setFull]=useState(false);
  const [touch,setTouch]=useState(false);
  function toggleTouch(){
    const next=!touch;
    setTouch(next);
    try { localStorage.setItem('tanz_compact_touch',next?'on':'off') } catch {}
  }
  const [blink,setBlink]=useState(true);
  const list=useRef(null);
  useEffect(()=>{
    const tick=()=>setClock(new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}));
    const sync=()=>setFull(Boolean(document.fullscreenElement));
    const esc=e=>{if(e.key==='Escape'){setPanel('');setRow(null)}};
    tick();sync();
    try { setTouch(localStorage.getItem('tanz_compact_touch')==='on') } catch {}
    try{setBlink(localStorage.getItem('tanz_pulse')!=='off')}catch{}
    const timer=setInterval(tick,10000);
    document.addEventListener('fullscreenchange',sync);
    document.addEventListener('keydown',esc);
    return ()=>{clearInterval(timer);document.removeEventListener('fullscreenchange',sync);document.removeEventListener('keydown',esc)};
  },[]);
  useEffect(()=>{list.current.scrollTop=0},[p.filter,p.search]);
  async function fullscreen(){
    try{if(document.fullscreenElement) await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{p.flash('Vollbild ist hier nicht verfügbar. Am Laptop F11 drücken.')}
  }
  function select(key){
    if(['played','rejected'].includes(key))p.setHideDone(false);
    p.setFilter(key);p.setSearch('');setPanel('');setRow(null);
  }
  const go=key=>p.setActivePage(key);
  const toggle=key=>setPanel(panel===key?'':key);
  const exit=()=>p.setCompactMode(false);
  const options=[['all','Alle',p.stats.total],...Object.entries(names).map(([k,v])=>[k,v,p.stats[k]]),['spotify','Spotify',p.stats.spotify]];
  return <main className={css.root} data-touch={touch?"on":"off"} data-pulse={blink?'on':'off'}>
    <header>
      <strong title={p.eventName}><Icon id="wave"/><span>{p.eventName}</span></strong>
      <button className={css.primary} onClick={exit} title="Zum normalen Dashboard">Dashboard</button>
      <button onClick={()=>go('spotify')}><Icon id="music"/>Spotify</button>
      <button onClick={()=>toggle('screen')} aria-expanded={panel==='screen'}><Icon id="screen"/>Monitore</button>
      <button className={css.touchSwitch} onClick={toggleTouch} role="switch" aria-label="Touch-Modus" aria-checked={touch}>Touch <b>{touch?'EIN':'AUS'}</b></button>
      <button aria-label="Kompakt-Menü"  onClick={()=>toggle('menu')} aria-expanded={panel==='menu'}><Icon id="gear"/></button>
      <b className={css.live} data-ok={!!p.online}>{p.online===null?'…':p.online?'Live':'Offline'}</b>
      <time>{clock}</time>
    </header>
    <section className={css.heading}>
      <h1>Musikwünsche <small className={css.narrow}>{p.stats.total}</small></h1>
      <button onClick={()=>go('spotify')}><Icon id="music"/>Spotify</button>
      {p.spotifyConnected&&p.playlists.length?
        <div className={css.picker}><span className={css.narrow}><Icon id="music"/></span><select aria-label="Aktive Playlist" value={p.selectedPlaylistId} disabled={p.spotifyBusy} onChange={e=>p.onPlaylistSelect(e.target.value)}>
          <option value="" disabled>Playlist wählen</option>
          {p.playlists.map(pl=><option key={pl.id} value={pl.id}>{pl.name}</option>)}
        </select></div>:<button className={css.line} onClick={()=>go('spotify')}>{p.spotifyConnected?'Playlists laden':'Verbinden'} ▾</button>}
    </section>
    <nav>{options.map(([k,label,n])=>(
      (k==='spotify'||k==='rejected')&&p.filter!==k?null:
      <button key={k} data-filter={k} aria-pressed={p.filter===k} onClick={()=>select(k)}>{label}<b className={k==='open'&&n?css.alert:''}>{n}</b></button>
    ))}{p.search&&<button onClick={()=>p.setSearch('')}>Suche löschen ×</button>}
    {p.hideDone&&<button onClick={()=>p.setHideDone(false)}>Alle einblenden</button>}
    </nav>
    {panel&&<aside>
      <button onClick={()=>setPanel('')} className={css.close}>Schließen ×</button>
      {panel==='screen'?<>
        <button onClick={fullscreen}>{full?'Vollbild beenden':'Vollbild'}</button>
        <button onClick={()=>window.open('/dashboard?kompakt=neu','_blank','noopener')}>Neue Wünsche im zweiten Fenster</button>
        <button onClick={()=>window.open('/dashboard?kompakt=alle','_blank','noopener')}>Kompakt im zweiten Fenster</button>
        <small>Ziehe das zweite Fenster auf den gewünschten Monitor.</small>
      </>:<>
        <input type="search" placeholder="Titel, Interpret, Gast" aria-label="Suche" value={p.search} onChange={e=>p.setSearch(e.target.value)}/>
        <div className={css.narrow}>
          <button onClick={()=>go('spotify')}>Spotify</button>
          <button onClick={()=>toggle('screen')}>Monitore</button>
          <button role="switch" aria-label="Touch-Modus" aria-checked={touch} onClick={toggleTouch}>Touch {touch?'EIN':'AUS'}</button>
          <button onClick={()=>select('played')}>Gespielt ({p.stats.played})</button>
        </div>
        <button onClick={exit}>Kompakt ausschalten</button>
        <button onClick={()=>p.setAutoPlaylist(v=>!v)}>Auto-Playlist {p.autoPlaylist?'EIN':'AUS'}</button>
        <button onClick={p.toggleSound}>Signalton {p.soundEnabled?'EIN':'AUS'}</button>
        <button onClick={()=>{setBlink(!blink);try{localStorage.setItem('tanz_pulse',blink?'off':'on')}catch{}}}>Blinken {blink?'EIN':'AUS'}</button>
        <button onClick={p.toggleGuestPage}>Gäste-Seite {p.guestPageStatus}</button>
        <button onClick={()=>select('rejected')}>Abgelehnt ({p.stats.rejected})</button>
        <button onClick={()=>select('spotify')}>Spotify-Treffer ({p.stats.spotify})</button>
        <button disabled={!p.selectedPlaylistId} onClick={p.openSelectedPlaylist}>Spotify öffnen</button>
        <button disabled={!p.selectedPlaylistId||!p.spotifyConnected} onClick={()=>p.loadSpotifyPlaylistItems(true)}>Playlist laden</button>
        <button onClick={()=>go('settings')}>Einstellungen</button>
        <button onClick={()=>go('errors')}>Fehler-Log</button>
      </>}
    </aside>}
    <section ref={list} className={css.list} aria-label="Musikwünsche">
      {p.filtered.map(item=>{
        const state=item.status;
        const change=status=>{setRow(null);p.onStatusChange(item.id,status)};
        return <article key={item.id} data-kind={state}>
          <div className={css.track}><Cover item={item}/><div>
            <strong title={item.song_title}>{item.song_title}</strong>
            <span title={item.artist}>{item.artist}</span>
          </div></div>
          <div className={css.guest}><Icon id="guest"/><span title={item.guest_name}>{item.guest_name}</span></div>
          <time><Icon id="clock"/>{item.created_at}</time>
          <div className={css.state}><b data-status={state}>{names[state]}</b></div>
          <div className={css.actions}>
            {state==='open'?<>
              <button className={css.primary} disabled={p.autoPlaylist&&p.spotifyBusy} onClick={()=>change('accepted')}><Icon id="tick"/>Annehmen</button>
              <button className={css.reject} title="Ablehnen" aria-label="Ablehnen" onClick={()=>change('rejected')}><Icon id="cross"/></button>
            </>:state==='rejected'?<button onClick={()=>change('open')}>Wieder öffnen</button>:
              <button disabled={state==='played'} onClick={()=>change('played')}>▶ Gespielt</button>}
            <button className={css.add} disabled={p.spotifyBusy} onClick={()=>p.addToSpotifyPlaylist(item)}>+ Playlist</button>
            <button aria-label="Weitere Aktionen" aria-expanded={row===item.id} onClick={()=>setRow(row===item.id?null:item.id)}>⋯</button>
          </div>
          {row===item.id&&<div className={css.more}>
            {state!=='open'&&<button onClick={()=>change('open')}>Zurück auf Neu</button>}
            {state!=='played'&&<button onClick={()=>change('played')}>Gespielt</button>}
            {state==='accepted'&&<button onClick={()=>change('rejected')}>Ablehnen</button>}
            <button className={css.narrow} disabled={p.spotifyBusy} onClick={()=>p.addToSpotifyPlaylist(item)}>+ Playlist</button>
            <button onClick={()=>p.openInSpotify(item)}>In Spotify öffnen</button>
            <button onClick={()=>{if(window.confirm('Wunsch wirklich entfernen?'))p.onDelete(item.id)}}>Entfernen</button>
          </div>}
        </article>
      })}
      {!p.filtered.length&&<p>{p.stats.total?'Keine Wünsche in diesem Filter.':'Noch keine Musikwünsche.'}</p>}
    </section>
    {p.notice&&<output role="status">{p.notice}</output>}
    <footer>
      <span data-ok={!!p.online}>{p.online===null?'Verbinde…':p.online?'Server online':'Server offline'}</span>
      <button onClick={()=>go('spotify')}><Icon id="music"/>Spotify {p.spotifyConnected?'verbunden':'getrennt'}</button>
      <button onClick={p.toggleGuestPage}>Gäste-Seite <b>{p.guestPageStatus}</b></button>
      <button onClick={()=>p.setAutoPlaylist(v=>!v)}>Auto-Playlist <b>{p.autoPlaylist?'EIN':'AUS'}</b></button>
      <button onClick={fullscreen}><Icon id="full"/>{full?'Vollbild beenden':'Vollbild'}</button>
    </footer>
  </main>
}

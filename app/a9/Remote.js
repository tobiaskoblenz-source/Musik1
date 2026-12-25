'use client';
import {useEffect,useRef,useState} from 'react';
import {api,pages,init,login,logout,mayEdit} from './spotify';
import {cached,forget} from '../../lib/playlistCache';
import Install from './Install';
import s from './remote.module.css';

const icons={
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 wave:'M2 10v4m5-9v14m5-17v20m5-16v12m5-8v4',
 pc:'M3 4h18v13H3z M1 20h22',
 search:'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
 down:'M5 9l7 7 7-7',prev:'M5 5v14M19 5L8 12l11 7z',
 next:'M19 5v14M5 5l11 7-11 7z',play:'M7 4v16l13-8z',pause:'M7 5h3v14H7zM14 5h3v14h-3z',
 sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
 bars:'M4 13v7m5-13v13m5-17v17m5-10v10',close:'M5 5l14 14M19 5L5 19',
 sync:'M21 11a9 9 0 1 0-2 7M21 4v7h-7'
};
function I({id}){return <svg viewBox="0 0 24 24" aria-hidden="true" fill={['prev','next','play','pause'].includes(id)?'currentColor':'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icons[id]}/></svg>}
function time(ms){const n=Math.max(0,Math.floor(ms/1000));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
const artist=t=>t?.artists?.map(a=>a.name).join(', ')||'';
function Cover({track,big}){
 const url=track?.album?.images?.[big?0:1]?.url||track?.album?.images?.[0]?.url;
 return <span className={s.cover}>{url?<img alt="" src={url}/>:<I id="wave"/>}</span>
}
function Slider({label,value,max,disabled,commit}){
 const [draft,setDraft]=useState(null);
 const val=draft??value;
 function send(v){setDraft(null);if(!disabled)commit(Number(v))}
 return <input aria-label={label} type="range" min="0" max={max||1} disabled={disabled} value={val}
 style={{'--progress':100*val/(max||1)+'%'}} onChange={e=>setDraft(+e.target.value)}
 onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
 onPointerUp={e=>send(e.currentTarget.value)} onPointerCancel={()=>setDraft(null)}
 onKeyUp={e=>{if(draft!==null)send(e.currentTarget.value)}} onBlur={()=>setDraft(null)}/>
}
const swipeThreshold=88;
function TrackRow({track,index,hit,busy,expanded,onReveal,play,count,remove}){
 const start=useRef(null),skip=useRef(false);
 const [drag,setDrag]=useState(null);
 function move(e){
   if(!start.current||!e.isPrimary)return;
   const dx=start.current.x-e.clientX,dy=start.current.y-e.clientY;
   if(Math.abs(dx)>10||Math.abs(dy)>10)skip.current=true;
   const distance=Math.abs(dx);
   setDrag(distance>8&&distance>Math.abs(dy)*1.6?-dx:null);
 }
 function down(e){
   if(!e.isPrimary||e.button!==0)return;
   start.current={x:e.clientX,y:e.clientY};skip.current=false;
   e.currentTarget.setPointerCapture(e.pointerId);
 }
 function up(e){
   if(!start.current||!e.isPrimary)return;
   const dx=e.clientX-start.current.x,dy=e.clientY-start.current.y;
   start.current=null;
   setDrag(null);
   skip.current ||= Math.abs(dx)>10||Math.abs(dy)>10;
   if(!busy&&Math.abs(dx)>=swipeThreshold&&Math.abs(dx)>Math.abs(dy)*1.6)remove();
 }
 const active=drag===null?expanded:Math.abs(drag)>=swipeThreshold;
 const progress=Math.min(1,Math.abs(drag)/swipeThreshold);
 return <div className={s.slide} data-swipe={active?'ready':drag!==null?'moving':undefined}
   data-direction={drag>0?'right':drag<0?'left':undefined}
   style={drag!==null?{'--pull':progress}:undefined}>
   <button className={s.row} aria-current={hit} disabled={busy}
     onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{setDrag(null);start.current=null;skip.current=true}}
     onClick={e=>{
       if(skip.current&&e.detail){skip.current=false;return}
       if(expanded){onReveal(false);return}
       if(!track.is_local&&track.is_playable!==false)play(index);
     }}>
     <Cover track={track}/>{hit&&<I id="bars"/>}<span><strong>{track.name}</strong><small>{artist(track)}</small></span><time>{time(track.duration_ms)}</time>
   </button>
   {drag!==null?<span aria-hidden="true" className={s.preview}><I id="trash"/>{active&&count>1&&<b>×{count}</b>}</span>:
    expanded?<button className={s.remove} disabled={busy} onClick={remove}><I id="trash"/>{!mayEdit()?'Verbinden':count>1?'Alle '+count+' entfernen':'Entfernen'}</button>:
    <button className={s.more} disabled={busy} aria-label={'Optionen für '+track.name} onClick={()=>onReveal(true)}>⋯</button>}
 </div>
}
export default function Remote(){
 const [revealed,reveal]=useState(null);
 const [listHint,setListHint]=useState(''),[itemHint,setItemHint]=useState('');
 const cacheHint=[listHint,itemHint].filter(Boolean).join(' · ');
 function session(){return JSON.parse(sessionStorage.getItem('tanz.a9.auth')||'null')?.session}
 const removing=useRef(false),manualLists=useRef(false),manualTracks=useRef(false);
 const [ready,setReady]=useState(null), [error,setError]=useState(''), [status,setStatus]=useState('');
 const [devices,setDevices]=useState([]),[device,setDevice]=useState(''),[player,setPlayer]=useState(null);
 const [lists,setLists]=useState([]),[id,setId]=useState(''),[items,setItems]=useState([]);
 const [query,setQuery]=useState(''),[search,setSearch]=useState(false),[busy,setBusy]=useState(false);
 const [tick,setTick]=useState(0),[revision,setRevision]=useState(0);
 const menu=useRef(), boot=useRef(),active=useRef(0),polling=useRef(false),running=useRef(false),scroll=useRef();
 const selected=lists.find(l=>l.id===id);
 const connected=!!device&&player?.device?.id===device&&!player.device.is_restricted;
 const current=connected?player.item:null,playing=connected&&player.is_playing;
 const duration=current?.duration_ms||0;
 const elapsed=Math.min(duration,(player?.progress_ms||0)+(playing?Math.max(0,tick-player.at):0));
 const volume=connected&&player.device.supports_volume!==false&&player.device.volume_percent!=null;
 function fail(e){
   setError(e.message||'Verbindung fehlgeschlagen.');
   if(!sessionStorage.getItem('tanz.a9.auth'))setReady(false);
 }
 useEffect(()=>{
   boot.current ||= init();
   boot.current.then(setReady).catch(e=>{setReady(false);setError(e.message)});
 },[]);
 async function poll(manual=false){
   if(polling.current||running.current||document.hidden)return;
   polling.current=true;
   const version=active.current;
   try{
     const now=await api('me/player','GET',undefined,false,manual);
     if(version!==active.current)return;
     setPlayer(now?{...now,at:Date.now()}:null);setTick(Date.now());
     if(now?.device?.id&&now.device.type?.toLowerCase()==='computer'&&!now.device.is_restricted){
       setDevice(d=>d||now.device.id);
       setDevices(old=>old.some(d=>d.id===now.device.id)?old:[now.device,...old]);
     }
   }catch(e){if(version===active.current){setPlayer(null);fail(e)}}
   finally{polling.current=false}
 }
 async function refreshDevices(manual=false){
   try{
    const found=(await api('me/player/devices','GET',undefined,false,manual))?.devices?.filter(d=>d.id&&!d.is_restricted&&d.type?.toLowerCase()==='computer')||[];
    setDevices(found);
    setDevice(old=>old||found.find(d=>d.is_active)?.id||'');
   }catch(e){fail(e)}
 }
 useEffect(()=>{
   if(!ready)return;
   poll();refreshDevices();
   const t=setInterval(poll,10000), clock=setInterval(()=>setTick(Date.now()),500);
   const wake=()=>{if(!document.hidden)poll()};
   document.addEventListener('visibilitychange',wake);
   return ()=>{clearInterval(t);clearInterval(clock);document.removeEventListener('visibilitychange',wake)};
 },[ready]);
 useEffect(()=>{
   if(!ready)return;
   let here=true,fetching=false;
   async function load(manual=false){
     if(fetching||document.hidden)return;
     fetching=true;
     try{
       const all=await cached('a9','lists',session(),'index',manual,async()=>{
         const rows=await pages('me/playlists',()=>here,manual);
         if(!here)throw Error('Ansicht gewechselt');
         return rows.filter(p=>p?.id).map(({id,name,snapshot_id,external_urls})=>({id,name,snapshot_id,external_urls}));
       },(hint,error)=>{if(here){setListHint(hint);if(error)fail(error)}});
       if(!here)return;
       setLists(all);
       const last=localStorage.getItem('tanz.a9.list');
       setId(old=>[old,last,all[0]?.id].find(key=>all.some(l=>l.id===key))||'');
       if(!all.length)setStatus('Keine Playlists gefunden.');
     }catch(e){if(here)fail(e)}finally{fetching=false}
   }
   load(manualLists.current);manualLists.current=false;const timer=setInterval(load,180000);
   return ()=>{here=false;clearInterval(timer)};
 },[ready,revision]);
 useEffect(()=>{
   setItemHint('');setItems([]);setQuery('');setSearch(false);if(scroll.current)scroll.current.scrollTop=0;
 },[id]);
 useEffect(()=>{
   if(!ready||!id)return;
   const manual=manualTracks.current;manualTracks.current=false;
   let here=true;
   async function tracks(){
     setStatus('Playlist wird geladen …');
     try{
       const songs=await cached('a9','items',session(),id,manual,async()=>{
         const rows=await pages('playlists/'+encodeURIComponent(id)+'/items',()=>here,manual);
         if(!here)throw Error('Ansicht gewechselt');
         return rows.map((entry,index)=>{
           const t=entry?.item||entry?.track;
           if(t?.type!=='track'||!t.uri)return null;
           const {uri,name,duration_ms,is_local,is_playable}=t;
           return {index,track:{uri,name,duration_ms,is_local,is_playable,artists:t.artists?.map(({name})=>({name})),album:{images:t.album?.images?.slice(0,2)}}};
         }).filter(Boolean);
       },(hint,error)=>{if(here){setItemHint(hint);if(error)fail(error)}},selected?.snapshot_id);
       if(!here)return;
       setItems(songs);setStatus(songs.length?'':'Diese Playlist enthält keine verfügbaren Titel.');
     }catch(e){if(here){if(e.spotifyLimit){setStatus('');fail(e);return}setItems([]);setStatus(e.message);if(!sessionStorage.getItem('tanz.a9.auth'))setReady(false)}}
   }
   tracks();return ()=>{here=false};
 },[ready,id,selected?.snapshot_id,revision]);
 async function command(action,params={},body,other){
   if(running.current)return;
   if(!other&&!connected){menu.current.showModal();return}
   running.current=true;active.current++;setBusy(true);setError('');
   try{
     if(other){
       await api('me/player','PUT',{device_ids:[other],play:false});setDevice(other);setPlayer(null);menu.current.close();
     }else{
       await api('me/player/'+action+'?'+new URLSearchParams({device_id:device,...params}),
         ['next','previous'].includes(action)?'POST':'PUT',body);
     }
     await new Promise(resolve=>setTimeout(resolve,450));
   }catch(e){fail(e)}
   finally{running.current=false;setBusy(false);poll()}
 }
 useEffect(()=>{reveal(null)},[id,query,items]);
 async function removeTrack(track,count){
   if(removing.current||busy||!count||!id)return;
   if(!mayEdit()){
     try{await login()}catch(e){fail(e)}
     return;
   }
   const path='playlists/'+encodeURIComponent(id)+'/items';
   removing.current=true;setBusy(true);setError('');
   try{
     const fresh=await pages(path,()=>true,true);
     if(fresh.filter(x=>(x?.item||x?.track)?.uri===track.uri).length!==count)
       throw Error('Die Playlist hat sich geändert. Bitte nochmals auswählen.');
     await api(path,'DELETE',{items:[{uri:track.uri}]});
     forget('a9','items');setItemHint('');setItems([]);setStatus('Playlist wird aktualisiert …');
   }catch(e){fail(e)}
   finally{
     removing.current=false;setBusy(false);reveal(null);setRevision(n=>n+1);
   }
 }
 const counts=new Map();
 for(const {track} of items)counts.set(track.uri,(counts.get(track.uri)||0)+1);
 const visible=items.filter(({track:t})=>(t.name+' '+artist(t)).toLowerCase().includes(query.trim().toLowerCase()));
 const target=devices.find(d=>d.id===device);
 function choose(){menu.current.showModal();refreshDevices(true)}
 function reload(){manualLists.current=true;manualTracks.current=true;setError('');setRevision(n=>n+1);poll(true);refreshDevices(true)}
 function disconnect(){logout();location.replace('/a9')}
 if(!ready)return <main className={s.root}><div className={s.login}>
   <div className={s.brand}><I id="wave"/>TANZ</div><h1>Spotify auf dem Lenovo steuern</h1>
   <p>Starte einen Titel auf deinem Laptop. Melde dich hier mit demselben Spotify-Premium-Konto an.</p>
   {error&&<p role="alert">{error}</p>}
   {ready===null?'Verbindung wird geprüft …':<button onClick={()=>login().catch(fail)}>Mit Spotify verbinden</button>}
   <Install/>
   <small>Private Fernbedienung · Die Musik bleibt auf dem Laptop.</small>
 </div></main>;
 return <main className={s.root}>
   <header><span className={s.brand}><I id="wave"/>TANZ</span>
   <button className={s.device} onClick={choose}><I id="pc"/><i data-live={connected}/><span>{target?.name||'Gerät wählen'}</span></button></header>
   <section className={s.now}><Cover track={current} big/>
     <div><b><I id="bars"/>{playing?'LÄUFT JETZT':connected?'PAUSE':'WIEDERGABE'}</b>
     {current?<a href={current.external_urls?.spotify} target="_blank" rel="noreferrer"><strong>{current.name}</strong><span>{artist(current)}</span></a>:
       <button onClick={choose}>Spotify am Lenovo starten und Gerät wählen</button>}</div>
   </section>
   <nav>
     <a aria-label="Playlist auf Spotify öffnen" href={selected?.external_urls?.spotify||'https://open.spotify.com/'} target="_blank" rel="noreferrer"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#1ed760"/><path d="M5 8Q12 6 19 10M6 12Q12 10 18 13.5M7 16Q12 14 16.5 17" stroke="black" strokeWidth="1.8" fill="none" strokeLinecap="round"/></svg></a>
     {search?<input autoFocus aria-label="Playlist durchsuchen" type="search" value={query} placeholder="Titel oder Interpret" onChange={e=>setQuery(e.target.value)}/>:
     <label><strong>{selected?.name||'Playlist wählen'}</strong><I id="down"/>
      <select disabled={busy} aria-label="Playlist wählen" value={id} onChange={e=>{manualTracks.current=true;setId(e.target.value);localStorage.setItem('tanz.a9.list',e.target.value)}}>
      {lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
     <button aria-label="Playlist aktualisieren" onClick={reload}><I id="sync"/></button>
     <button aria-label={search?'Suche schließen':'Suchen'} onClick={()=>{setSearch(!search);setQuery('')}}><I id={search?'close':'search'}/></button>
   </nav>
   {cacheHint&&<small style={{color:'#ffd892',fontSize:'.76em',padding:'4px 0'}}>{cacheHint}</small>}
   {error&&<button className={s.error} role="alert" onClick={reload}>{error} · Erneut prüfen</button>}
   <div className={s.list} ref={scroll}>
    {(status||!visible.length)&&<p>{status||(query?'Keine Treffer.':'Wähle eine Playlist.')}</p>}
    {visible.map(({track:t,index})=>{
      const hit=t.uri===current?.uri;
      const key=id+'-'+index+'-'+t.uri;
      const count=counts.get(t.uri);
      return <TrackRow count={count} key={key} index={index} track={t} hit={hit} busy={busy||!!status}
        expanded={revealed===key} onReveal={open=>reveal(open?key:null)}
        play={position=>command('play',{}, {context_uri:'spotify:playlist:'+id,offset:itemHint?{uri:t.uri}:{position},position_ms:0})}
        remove={()=>removeTrack(t,count)}/>
    })}
   </div>
   <footer>
    <div><time>{time(elapsed)}</time><Slider label="Position" max={duration} value={elapsed} disabled={!connected||!duration||busy||player?.actions?.disallows?.seeking} commit={ms=>command('seek',{position_ms:Math.min(ms,duration-1)})}/><time>−{time(duration-elapsed)}</time></div>
    <div className={s.controls}>
      <button disabled={!connected||busy} aria-label="Zurück" onClick={()=>command('previous')}><I id="prev"/></button>
      <button disabled={!connected||busy} aria-label={playing?'Pause':'Abspielen'} onClick={()=>command(playing?'pause':'play')}><I id={playing?'pause':'play'}/></button>
      <button disabled={!connected||busy} aria-label="Weiter" onClick={()=>command('next')}><I id="next"/></button>
    </div>
    <div><I id="sound"/><Slider label="Lautstärke" max={100} value={volume?player.device.volume_percent:0} disabled={!volume||busy} commit={n=>command('volume',{volume_percent:n})}/><time>{volume?player.device.volume_percent+' %':'Am PC'}</time></div>
   </footer>
   <dialog ref={menu}><button aria-label="Schließen" onClick={()=>menu.current.close()}><I id="close"/></button>
     <h2>Wiedergabe auf dem PC</h2>
     <p>Öffne Spotify auf dem Lenovo mit demselben Konto. Tippe auf den Computer, um die Wiedergabe dorthin zu übertragen.</p>
     {devices.map(d=><button key={d.id} disabled={busy} onClick={()=>command('',{},null,d.id)}><I id="pc"/>{d.name}{d.is_active?' · Aktiv':''}</button>)}
     {!devices.length&&<p>Kein Computer gefunden.</p>}
     <Install/>
     <button onClick={refreshDevices}>Geräte neu laden</button>
     {error&&<p>{error}</p>}<button onClick={disconnect}>Auf dem Tablet abmelden</button>
   </dialog>
 </main>
}

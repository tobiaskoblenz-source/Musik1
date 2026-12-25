// Shared by the dashboard and the remote in the same browser. Store only timing data.
const fallback = new Map();
function keyFor(url, method) {
  const path = new URL(url).pathname.replace(/^\/v1\//,'')
    .replace(/^playlists\/[^/]+/, 'playlists/:id').replace(/\/tracks$/, '/items');
  return 'tanz.limit.' + method + '.' + path;
}
function read(key) {
  try {return fallback.get(key) || JSON.parse(localStorage.getItem(key))}
  catch {return fallback.get(key)}
}
function save(key, value) {
  if(value) fallback.set(key,value); else fallback.delete(key);
  try {
    if(value) localStorage.setItem(key,JSON.stringify(value));
    else localStorage.removeItem(key);
    fallback.delete(key);
  } catch {}
}
function blocked(key, limit, saved=false) {
  const feature=key==='tanz.limit.POST.me/playlists'?'Playlist erstellen':key.endsWith('.me/playlists')?'Playlist-Auswahl':key.includes('playlists/')?'Playlist':key.includes('me/player')?'Player':'Anfrage';
  const reason=limit.quota?'Spotify-Kontingent aufgebraucht':'Spotify begrenzt Anfragen';
  const source=saved?'Gespeicherte Meldung. Keine neue Anfrage gesendet.':'Spotify hat die Anfrage abgelehnt (429).';
  const next=limit.until>Date.now()?'Frühestens am '+new Date(limit.until).toLocaleString('de-DE')+' erneut versuchen.':limit.unknown?'Keine Wartezeit verfügbar. Später manuell prüfen.':'Wartezeit vorbei. Jetzt manuell prüfen.';
  return Object.assign(new Error(feature+': '+reason+'. '+source+' '+next),{spotifyLimit:true});
}
export async function spotifyRequest(url, options, manual=false) {
  const key=keyFor(url,options.method||'GET');
  const previous=read(key);
  if(previous){
    if(previous.until>Date.now() || (previous.quota&&!manual))throw blocked(key,previous,true);
    save(key,null);
  }
  const response=await fetch(url,options);
  if(response.status!==429)return response;
  const seconds=Number(response.headers.get('Retry-After'));
  const body=await response.json().catch(()=>null);
  const quota=body?.error?.reason==='QUOTA_EXCEEDED';
  const delay=Number.isFinite(seconds)&&seconds>0?seconds:(quota?0:30);
  const old=read(key);
  const limit={unknown:!delay,quota:quota||!!old?.quota,until:Math.max(old?.until||0,Date.now()+1000*delay)};
  save(key,limit);
  throw blocked(key,limit);
}

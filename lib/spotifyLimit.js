// Shared by the dashboard and the remote in the same browser. Store only timing data.
const fallback = new Map();
function keyFor(url, method) {
  const path = new URL(url).pathname.replace(/^\/v1\//,'')
    .replace(/^playlists\/[^/]+/, 'playlists/:id').replace(/\/tracks$/, '/items');
  return 'tanz.limit.' + method + '.' + path;
}
function read(key) {
  try {return JSON.parse(localStorage.getItem(key)) || fallback.get(key)}
  catch {return fallback.get(key)}
}
function save(key, value) {
  if(value) fallback.set(key,value); else fallback.delete(key);
  try {
    if(value) localStorage.setItem(key,JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {}
}
function blocked(key, limit) {
  const feature=key.endsWith('.me/playlists')?'Playlist-Auswahl':key.includes('playlists/')?'Playlist':key.includes('me/player')?'Player':'Anfrage';
  const reason=limit.quota?'Spotify-Kontingent aufgebraucht':'Spotify begrenzt Anfragen';
  const next=limit.until>Date.now()?'Frühestens am '+new Date(limit.until).toLocaleString('de-DE')+' erneut versuchen.':'Bitte manuell erneut versuchen.';
  return Object.assign(new Error(feature+': '+reason+'. '+next),{spotifyLimit:true});
}
export async function spotifyRequest(url, options, manual=false) {
  const key=keyFor(url,options.method||'GET');
  const previous=read(key);
  if(previous){
    if(previous.until>Date.now() || (previous.quota&&!manual))throw blocked(key,previous);
    save(key,null);
  }
  const response=await fetch(url,options);
  if(response.status!==429)return response;
  const seconds=Number(response.headers.get('Retry-After'));
  const body=await response.json().catch(()=>null);
  const quota=body?.error?.reason==='QUOTA_EXCEEDED';
  const delay=Number.isFinite(seconds)&&seconds>0?seconds:(quota?0:30);
  const old=read(key);
  const limit={quota:quota||!!old?.quota,until:Math.max(old?.until||0,Date.now()+1000*delay)};
  save(key,limit);
  throw blocked(key,limit);
}

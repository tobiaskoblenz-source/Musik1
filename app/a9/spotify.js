import {clearView} from '../../lib/playlistCache';
import {spotifyRequest} from '../../lib/spotifyLimit';
const client=process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID;
const callback='https://musik1-production.up.railway.app/api/spotify/callback';
const permissions='user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private';
const key='tanz.a9.auth', pending='tanz.a9.pending';
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>encode(crypto.getRandomValues(new Uint8Array(48)));
let renewing;
export function logout(){clearView("a9");sessionStorage.removeItem(key);sessionStorage.removeItem(pending)}
export function mayEdit(){
  const granted=(JSON.parse(sessionStorage.getItem(key)||'null')?.scope||'').split(' ');
  return granted.includes('playlist-modify-public')&&granted.includes('playlist-modify-private');
}
export async function login(){
  if(!client) throw Error('Spotify ist noch nicht eingerichtet.');
  const state='a9-'+random(),verifier=random();
  const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  sessionStorage.setItem(pending,JSON.stringify({state,verifier,time:Date.now()}));
  location.assign('https://accounts.spotify.com/authorize?'+new URLSearchParams({
    client_id:client,redirect_uri:callback,response_type:'code',scope:permissions,state,
    code_challenge_method:'S256',code_challenge:challenge
  }));
}
async function token(params){
  const res=await fetch('https://accounts.spotify.com/api/token',{method:'POST',
    body:new URLSearchParams({client_id:client,...params}),cache:'no-store'});
  if(!res.ok){
    if(res.status===400||res.status===401)logout();
    throw Error('Spotify-Anmeldung fehlgeschlagen. Bitte erneut verbinden.');
  }
  const data=await res.json();
  if(!data.access_token)throw Error('Spotify hat keine Anmeldung bestätigt.');
  if(params.grant_type==='authorization_code')clearView('a9');
  const auth={session:params.grant_type==='authorization_code'?random():JSON.parse(sessionStorage.getItem(key)||'null')?.session,scope:data.scope||JSON.parse(sessionStorage.getItem(key)||'null')?.scope,access:data.access_token,refresh:data.refresh_token||params.refresh_token,
    expires:Date.now()+data.expires_in*1000};
  sessionStorage.setItem(key,JSON.stringify(auth));
  return auth;
}
export async function init(){
  const q=new URLSearchParams(location.hash.slice(1));
  if(q.has('state')){
    history.replaceState(null,'',location.pathname);
    const saved=JSON.parse(sessionStorage.getItem(pending)||'null');
    sessionStorage.removeItem(pending);
    if(!saved||saved.state!==q.get('state')||Date.now()-saved.time>900000)
      throw Error('Die Anmeldung ist abgelaufen. Bitte im selben Tab erneut starten.');
    if(q.get('error')||!q.get('code')) throw Error('Spotify-Anmeldung abgebrochen.');
    await token({grant_type:'authorization_code',code:q.get('code'),code_verifier:saved.verifier,redirect_uri:callback});
  }
  const current=JSON.parse(sessionStorage.getItem(key)||'null');
  if(current&&!current.session)sessionStorage.setItem(key,JSON.stringify({...current,session:random()}));
  return !!current;
}
async function access(force){
  const auth=JSON.parse(sessionStorage.getItem(key)||'null');
  if(!auth)throw Error('Bitte Spotify neu verbinden.');
  if(!force&&auth.expires>Date.now()+60000)return auth.access;
  if(!auth.refresh){logout();throw Error('Bitte Spotify neu verbinden.')}
  renewing ||= token({grant_type:'refresh_token',refresh_token:auth.refresh}).finally(()=>{renewing=null});
  return (await renewing).access;
}
export async function api(path,method='GET',body,retry=false,manual=method!=='GET'){
  const bearer=await access(retry);
  const res=await spotifyRequest('https://api.spotify.com/v1/'+path,{
    method,cache:'no-store',headers:{Authorization:'Bearer '+bearer,...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(14000)
  },manual);
  if(res.status===401&&!retry)return api(path,method,body,true,manual);
  if(res.status===401){logout();throw Error('Bitte Spotify neu verbinden.')}
  if(!res.ok){
    const playlist=path.startsWith('playlists/');
    if(method==='DELETE'&&res.status===403)throw Error('Keine Schreibrechte für diese Playlist. Prüfe dein Spotify-Konto.');
    if(playlist&&[403,404].includes(res.status))throw Error('Spotify gibt diese Liste nicht frei. Wähle eine eigene Playlist.');
    if(res.status===403)throw Error('Spotify verweigert den Zugriff. Premium, Konto und Freigabe prüfen.');
    if(res.status===404)throw Error('Starte auf dem Lenovo einen Song und wähle ihn oben als Gerät.');
    throw Error('Spotify meldet Fehler '+res.status+'. Bitte erneut versuchen.');
  }
  // Player commands only need the HTTP status. Some devices return a plain-text acknowledgement.
  if(method!=='GET'||res.status===204)return null;
  const text=(await res.text()).trim();
  if(!text)return null;
  try{
    const data=JSON.parse(text);
    if(data && typeof data==='object')return data;
  }catch{}
  throw Error('Spotify hat keine lesbaren Daten geliefert. Bitte erneut versuchen.');
}
export async function pages(path,valid,manual=false){
  const all=[];
  while(valid()){
    const data=await api(path+'?limit=50&offset='+all.length,'GET',undefined,false,manual);
    if(!data?.items?.length)break;
    all.push(...data.items);
    if(!data.next)break;
  }
  return all;
}

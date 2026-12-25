// One playlist index and one track list per view in this browser session.
const lifetime = 6 * 60 * 60 * 1000;
export function forget(view, part) {
  try {sessionStorage.removeItem('tanz.cache.'+view+'.'+part)} catch {}
}
export function clearView(view) {
  forget(view,'lists');
  forget(view,'items');
}
export async function cached(view,part,owner,id,manual,load,report,version=''){
  const key='tanz.cache.'+view+'.'+part;
  let entry;
  try {entry=JSON.parse(sessionStorage.getItem(key))} catch {}
  if(!owner || entry?.owner!==owner || entry.id!==id || Date.now()-entry.at>=lifetime){
    entry=null;
    forget(view,part);
  }
  function useSaved(error){
    const time=new Date(entry.at).toLocaleTimeString('de-DE');
    report((part==='lists'?'Auswahl':'Titel')+' · gespeichert um '+time,error);
    return entry.value;
  }
  if(entry&&!manual&&entry.version===version&&Date.now()-entry.at<180000)return useSaved();
  let value;
  try {value=await load()}
  catch(error){
    if(entry&&error.spotifyLimit)return useSaved(error);
    throw error;
  }
  report('');
  if(owner){
    try {sessionStorage.setItem(key,JSON.stringify({owner,id,at:Date.now(),version,value}))}
    catch {forget(view,part)}
  }
  return value;
}

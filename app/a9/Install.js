'use client';
import {useEffect,useState} from 'react';
export default function Install(){
  const [prompt,setPrompt]=useState(null);
  useEffect(()=>{
    if('serviceWorker' in navigator){
      navigator.serviceWorker.register('/a9-worker.js',{scope:'/a9',updateViaCache:'none'})
        .catch(()=>console.warn('TANZ: Offline-Hinweis nicht verfügbar.'));
    }
    const capture=e=>{
      if(matchMedia('(display-mode: standalone)').matches)return;
      e.preventDefault();
      setPrompt(e);
    };
    const installed=()=>setPrompt(null);
    window.addEventListener('beforeinstallprompt',capture);
    window.addEventListener('appinstalled',installed);
    return ()=>{
      window.removeEventListener('beforeinstallprompt',capture);
      window.removeEventListener('appinstalled',installed);
    };
  },[]);
  if(!prompt)return null;
  return <button type="button" onClick={async()=>{
    setPrompt(null);
    try{await prompt.prompt()}catch{ /* The browser menu remains available. */ }
  }} style={{background:'transparent',color:'#63ffca',border:'1px solid #63ffca'}}>TANZ installieren</button>
}

import Remote from './Remote';
export const metadata={title:'TANZ · Spotify Fernbedienung',applicationName:'TANZ',manifest:'/tanz/a9.webmanifest',icons:{icon:'/tanz/wave-192.png',apple:'/tanz/wave-192.png'},appleWebApp:{capable:true,title:'TANZ',statusBarStyle:'black'},robots:{index:false,follow:false},referrer:'no-referrer'};
export const viewport={themeColor:'#0b0d10',width:'device-width',initialScale:1};
export default function Page(){return <Remote/>}

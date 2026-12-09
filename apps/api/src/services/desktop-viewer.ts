import { chinese, english } from '@multi-agent/shared';

// Served by the API so a mobile client can connect directly to port 3000,
// without requiring the separate Web frontend or a third-party CDN.
export function desktopViewerHtml(locale: string): string {
  const t = locale === 'zh-CN' ? chinese : english;
  const labels = JSON.stringify({
    connecting: t['desktop.connecting'], unavailable: t['desktop.unavailable'], busy: t['desktop.busy'],
    view: t['desktop.viewOnly'], control: t['desktop.controlling'], take: t['desktop.takeControl'],
    release: t['desktop.release'], reconnect: t['desktop.reconnect'], message: t['chat.message'],
  }).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="${locale === 'zh-CN' ? 'zh-CN' : 'en'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<title>Agent desktop</title><style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;background:#181818;color:#eee;font:14px system-ui}
body{display:flex;flex-direction:column}#stage{flex:1;min-height:0;position:relative}#screen{position:absolute;inset:0}
#status{position:absolute;inset:0;display:grid;place-content:center;padding:24px;text-align:center;pointer-events:none}
#toolbar{display:flex;align-items:center;gap:8px;padding:10px;flex-wrap:wrap}button,input{font:inherit;color:inherit;border:1px solid #444;background:#242424;border-radius:12px;padding:10px;min-height:44px}
button{cursor:pointer}button:disabled,input:disabled{opacity:.5}#mode{flex:1}#keys{width:100%;display:none}#keys.enabled{display:block}
</style></head><body><div id="stage"><div id="screen"></div><div id="status" role="status"></div></div>
<div id="toolbar"><span id="mode" role="status"></span><button id="control"></button><button id="reconnect"></button><input id="keys" autocomplete="off" autocapitalize="off" aria-label="Keyboard"></div>
<script type="module">
import RFB from './client/core/rfb.js';
const labels=${labels};
const screen=document.getElementById('screen'),status=document.getElementById('status'),mode=document.getElementById('mode'),toggle=document.getElementById('control'),retry=document.getElementById('reconnect'),keys=document.getElementById('keys');
let client,controller,timer,generation=0,controlling=false;
retry.textContent=labels.reconnect;keys.placeholder=labels.message;
function disconnect(){generation++;clearTimeout(timer);controller?.abort();client?.disconnect();client=undefined;controlling=false;keys.className='';keys.value='';screen.replaceChildren();}
function disconnected(message){disconnect();status.textContent=message;mode.textContent=labels.view;toggle.textContent=labels.take;toggle.disabled=true;}
async function connect(control=false){
 disconnect();const version=generation;controller=new AbortController();
 status.textContent=labels.connecting;mode.textContent=labels.view;toggle.textContent=labels.take;toggle.disabled=true;
 timer=setTimeout(()=>{if(version===generation)disconnected(labels.unavailable)},15000);
 try{
  const response=await fetch('./sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({control}),signal:controller.signal});
  if(!response.ok){if(version===generation)disconnected(response.status===409?labels.busy:labels.unavailable);return}
  const ticket=await response.json();if(version!==generation)return;
  const url=new URL(ticket.path,location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const rfb=new RFB(screen,url.href);client=rfb;rfb.viewOnly=!control;rfb.scaleViewport=true;rfb.resizeSession=false;rfb.background='#181818';
  rfb.addEventListener('connect',()=>{if(version!==generation)return;clearTimeout(timer);controlling=control;status.textContent='';mode.textContent=control?labels.control:labels.view;toggle.textContent=control?labels.release:labels.take;toggle.disabled=false;keys.className=control?'enabled':'';});
  rfb.addEventListener('disconnect',()=>{if(version===generation)disconnected(labels.unavailable)});
 }catch{if(version===generation)disconnected(labels.unavailable)}
}
toggle.onclick=()=>connect(!controlling);retry.onclick=()=>connect(false);
function sendText(value){for(const char of value){const point=char.codePointAt(0);client?.sendKey(point<=255?point:0x01000000|point)}}
keys.addEventListener('input',event=>{if(controlling&&!event.isComposing){sendText(keys.value);keys.value=''}});
keys.addEventListener('compositionend',()=>{if(controlling){sendText(keys.value);keys.value=''}});
keys.addEventListener('keydown',event=>{if(!controlling)return;if(event.key==='Enter'||event.key==='Backspace'){event.preventDefault();client?.sendKey(event.key==='Enter'?0xff0d:0xff08)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)disconnect();else connect(false)});
window.addEventListener('pagehide',disconnect);connect(false);
</script></body></html>`;
}

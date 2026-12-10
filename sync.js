/* Sincronização com o OneDrive.
   Formato da pasta: biblioteca.json + pdfs/<id>_<carimbo>.pdf
   Dois acessos à mesma pasta:
     - "pasta": pasta do OneDrive no computador (Edge/Chrome no Windows)
     - "graph": OneDrive pela internet (celular e PC), via Microsoft Graph */

const LIB='biblioteca.json';

/* ---------- Mesclagem: vence a alteração mais recente ---------- */
const stamp=x=>x.updated||x.added||0;
function mergeLib(a,b){
  const deleted={...(a.deleted||{})};
  for(const[k,v]of Object.entries(b.deleted||{}))deleted[k]=Math.max(v,deleted[k]||0);
  const join=(x=[],y=[])=>{const m=new Map();
    for(const it of[...x,...y]){const old=m.get(it.id);if(!old||stamp(it)>stamp(old))m.set(it.id,it)}
    return[...m.values()].filter(it=>!(deleted[it.id]>=stamp(it)))};
  return{refs:join(a.refs,b.refs),cols:join(a.cols,b.cols),deleted}}

/* ---------- Backend: pasta local ---------- */
const folderBackend=root=>{
  const pdfDir=()=>root.getDirectoryHandle('pdfs',{create:true});
  const write=async(dir,name,data)=>{const w=await(await dir.getFileHandle(name,{create:true})).createWritable();await w.write(data);await w.close()};
  return{
    async readLib(){
      let h;try{h=await root.getFileHandle(LIB)}catch(e){if(e.name==='NotFoundError')return{data:null};throw e}
      return{data:JSON.parse(await(await h.getFile()).text())}},
    writeLib:data=>write(root,LIB,JSON.stringify(data)),
    async listPdfs(){const l=[];for await(const n of(await pdfDir()).keys())l.push(n);return l},
    async putPdf(n,blob){await write(await pdfDir(),n,blob)},
    async getPdf(n){return(await(await pdfDir()).getFileHandle(n)).getFile()},
    async delPdf(n){await(await pdfDir()).removeEntry(n)}}};

/* ---------- Backend: Microsoft Graph ---------- */
const GRAPH='https://graph.microsoft.com/v1.0/me/drive/special/approot';
const AUTH='https://login.microsoftonline.com/common/oauth2/v2.0';
const SCOPE='Files.ReadWrite.AppFolder offline_access';
const redirectUri=()=>location.origin+location.pathname;
const b64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

async function msLogin(clientId){
  const verifier=b64url(crypto.getRandomValues(new Uint8Array(48))),state=b64url(crypto.getRandomValues(new Uint8Array(12)));
  const challenge=b64url(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
  localStorage.msClient=clientId;sessionStorage.pkce=JSON.stringify({verifier,state});
  location.href=AUTH+'/authorize?'+new URLSearchParams({client_id:clientId,response_type:'code',redirect_uri:redirectUri(),scope:SCOPE,state,code_challenge:challenge,code_challenge_method:'S256'})}

async function msToken(params){
  const res=await fetch(AUTH+'/token',{method:'POST',body:new URLSearchParams({client_id:localStorage.msClient,scope:SCOPE,...params})});
  const j=await res.json();
  if(!res.ok){if(j.error==='invalid_grant'){localStorage.removeItem('msToken');throw new Error('Sessão expirada: entre de novo com a Microsoft')}throw new Error(j.error_description||'Falha no login')}
  localStorage.msToken=JSON.stringify({access:j.access_token,refresh:j.refresh_token,exp:Date.now()+(j.expires_in-60)*1000});
  return j.access_token}

async function msFinishLogin(){
  const p=new URLSearchParams(location.search),s=JSON.parse(sessionStorage.pkce||'null');
  if(!p.get('code')||!s||p.get('state')!==s.state)return false;
  history.replaceState(null,'',location.pathname);sessionStorage.removeItem('pkce');
  await msToken({grant_type:'authorization_code',code:p.get('code'),redirect_uri:redirectUri(),code_verifier:s.verifier});
  localStorage.syncMode='graph';return true}

async function graph(url,opt={}){
  const t=JSON.parse(localStorage.msToken||'null');if(!t)throw new Error('Entre com a Microsoft para sincronizar');
  const access=Date.now()<t.exp?t.access:await msToken({grant_type:'refresh_token',refresh_token:t.refresh});
  return fetch(url,{...opt,headers:{...opt.headers,Authorization:'Bearer '+access}})}
const ok=res=>{if(!res.ok)throw new Error('OneDrive respondeu '+res.status);return res};

const graphBackend=()=>{
  let etag=null;
  const item=p=>`${GRAPH}:/${p}`;
  return{
    async readLib(){
      const meta=await graph(item(LIB));
      if(meta.status===404){etag=null;return{data:null}}
      etag=(await ok(meta).json()).eTag;
      return{data:await ok(await graph(item(LIB)+':/content',{cache:'no-store'})).json()}},
    async writeLib(data){
      // If-Match evita sobrescrever o que outro aparelho gravou nesse meio-tempo
      const url=item(LIB)+':/content'+(etag?'':'?@microsoft.graph.conflictBehavior=fail');
      const res=await graph(url,{method:'PUT',headers:{'Content-Type':'application/json',...(etag?{'If-Match':etag}:{})},body:JSON.stringify(data)});
      if(res.status===412||res.status===409)throw Object.assign(new Error('conflito'),{conflict:true});
      ok(res)},
    async listPdfs(){
      let url=item('pdfs')+':/children?$select=name&$top=200';const l=[];
      while(url){const res=await graph(url);if(res.status===404)break;const j=await ok(res).json();l.push(...j.value.map(x=>x.name));url=j['@odata.nextLink']}
      return l},
    async putPdf(n,blob){ok(await graph(item('pdfs/'+n)+':/content',{method:'PUT',headers:{'Content-Type':'application/pdf'},body:blob}))},
    async getPdf(n){return ok(await graph(item('pdfs/'+n)+':/content')).blob()},
    async delPdf(n){const res=await graph(item('pdfs/'+n),{method:'DELETE'});if(res.status!==404)ok(res)}}};

/* ---------- Ciclo de sincronização ---------- */
const pdfName=r=>`${r.id}_${r.pdfStamp||0}.pdf`;

async function backend(interactive){
  if(localStorage.syncMode==='graph')return graphBackend();
  if(localStorage.syncMode==='folder'){
    const h=(await dbGet('meta','folder'))?.handle;if(!h)return null;
    const opt={mode:'readwrite'};
    if(await h.queryPermission(opt)!=='granted'){
      // o navegador só deixa pedir permissão a partir de um clique
      if(!interactive||await h.requestPermission(opt)!=='granted')throw new Error('Clique em “Sincronizar” para liberar a pasta')}
    return folderBackend(h)}
  return null}

async function syncWith(be){
  for(let attempt=0;;attempt++){
    const{data}=await be.readLib();
    const merged=mergeLib({refs,cols,deleted},data||{});
    // aplica no estado local antes de qualquer outra espera, para não perder edições
    const goneRefs=refs.filter(r=>!merged.refs.some(m=>m.id===r.id)),goneCols=cols.filter(c=>!merged.cols.some(m=>m.id===c.id));
    refs=merged.refs;cols=merged.cols;deleted=merged.deleted;
    for(const r of goneRefs){await dbDel('refs',r.id);await dbDel('files',r.id)}
    for(const c of goneCols)await dbDel('cols',c.id);
    for(const r of refs)await dbPut('refs',r);
    for(const c of cols)await dbPut('cols',c);
    await dbPut('meta',{id:'deleted',map:deleted});
    try{await be.writeLib({version:1,...merged});break}
    catch(e){if(!e.conflict||attempt>=3)throw e}}
  const remote=new Set(await be.listPdfs());
  for(const r of refs){
    if(!r.pdf||remote.has(pdfName(r)))continue;
    const f=await dbGet('files',r.id);
    if(f&&(f.stamp||0)===(r.pdfStamp||0))await be.putPdf(pdfName(r),f.blob)}
  // apaga só PDFs de referências excluídas ou substituídos por versão mais nova
  for(const n of remote){
    const m=n.match(/^(.+)_(\d+)\.pdf$/);if(!m)continue;
    const r=refs.find(x=>x.id===m[1]);
    if(deleted[m[1]]&&!r||r&&(r.pdfStamp||0)>+m[2])await be.delPdf(n)}}

let syncing=false,again=false,syncT;
function setStatus(t){$('syncStatus').textContent=t}
async function syncNow(interactive){
  if(syncing){again=true;return}
  syncing=true;
  try{
    const be=await backend(interactive);
    if(!be){if(interactive)dlg('dSync');return}
    setStatus('Sincronizando…');await syncWith(be);
    setStatus('✓ Sincronizado '+new Date().toLocaleTimeString().slice(0,5));
    renderSide();renderList();
    // não redesenha o painel enquanto se digita nele
    if(!$('detail').contains(document.activeElement))renderDetail()
  }catch(e){setStatus('⚠ Não sincronizado');if(interactive)toast(e.message)}
  finally{syncing=false;if(again){again=false;scheduleSync()}}}
function scheduleSync(){if(!localStorage.syncMode)return;clearTimeout(syncT);syncT=setTimeout(()=>syncNow(false),3000)}

async function chooseFolder(){
  if(!window.showDirectoryPicker)return toast('Este navegador não abre pastas. No celular use “Entrar com Microsoft”.');
  try{const handle=await showDirectoryPicker({mode:'readwrite'});
    await dbPut('meta',{id:'folder',handle});localStorage.syncMode='folder';$('dSync').close();await syncNow(true)
  }catch(e){if(e.name!=='AbortError')toast(e.message)}}
function connectMicrosoft(){
  const id=$('clientId').value.trim();
  if(!/^[0-9a-f-]{36}$/i.test(id))return toast('Cole o ID do aplicativo (veja LEIAME.md)');
  if(!location.protocol.startsWith('http'))return toast('O login só funciona com o app publicado em um endereço https');
  msLogin(id)}
function disconnect(){localStorage.removeItem('syncMode');localStorage.removeItem('msToken');setStatus('');$('dSync').close();toast('Sincronização desligada; os dados deste aparelho foram mantidos')}

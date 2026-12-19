"use strict";
const $=id=>document.getElementById(id); const api=window.BOARDROOM_API;
const state={key:localStorage.getItem("br_key")||"",who:null,members:[],channel:"board",targets:new Set(["dot"]),messages:[],loading:false,pairId:null,signature:"",epoch:0,files:[],drafts:new Map(),sending:false};
const agentIds=["dot","muse"];
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;}
const initial=m=>m?.id==="owner"?"J":m?.id==="muse"?"M":"狐";
function avatar(m,small=false){const el=node("div","avatar "+(small?"small":""),initial(m));el.style.setProperty("--agent",m?.color||"#a3a3a3");return el;}
function member(id){return state.members.find(m=>m.id===id)||{id,name:id,job:"",color:"#aaa"};}
async function request(path,method="GET",data){
 if(!api||!api.startsWith("https://"))throw new Error("请先配置服务端 API 地址（config.js）。");
 const res=await fetch(api+path,{method,headers:{...(data instanceof FormData?{}:{"Content-Type":"application/json"}),"X-Boardroom-Key":state.key},body:data===undefined?undefined:data instanceof FormData?data:JSON.stringify(data),cache:"no-store"});
 let obj;try{obj=await res.json()}catch{throw new Error("服务器响应异常。")}
 if(!res.ok){const e=new Error(obj.error||"请求失败");e.status=res.status;throw e;}return obj;
}

const MB=1024*1024,MEDIA_TYPES=new Set(["image/jpeg","image/png","image/webp","image/gif","image/heic","image/heif","video/mp4","video/webm","video/quicktime"]);
const typesByExt={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",heic:"image/heic",heif:"image/heif",mp4:"video/mp4",webm:"video/webm",mov:"video/quicktime"};
const formatSize=n=>n>=MB?(n/MB).toFixed(1)+" MB":Math.max(1,Math.round(n/1024))+" KB";
const safeMediaUrl=s=>typeof s==="string"&&s.startsWith(new URL(api).origin+"/storage/v1/object/sign/boardroom-media/")?s:null;
function addFiles(files){
 if(state.sending)return;
 let error="";
 for(let file of files){
  const type=MEDIA_TYPES.has(file.type)?file.type:typesByExt[file.name.split(".").pop()?.toLowerCase()];
  if(!type){error="仅支持常见图片或 MP4、MOV、WebM 视频。";continue;}
  if(file.type!==type)file=new File([file],file.name,{type,lastModified:file.lastModified});
  if(file.size<=0||file.size>(type.startsWith("image/")?10*MB:20*MB)){error="图片最多 10 MB，视频最多 20 MB。";continue;}
  if(state.files.length>=4){error="每条消息最多 4 个附件。";break;}
  if(state.files.reduce((sum,x)=>sum+x.file.size,0)+file.size>24*MB){error="每条消息原始附件总计最多 24 MB。";break;}
  state.files.push({file,local:URL.createObjectURL(file)});
 }
 renderQueue();if(error)banner(error);
}
function renderQueue(){
 const queue=$("attachment-queue");queue.replaceChildren();queue.classList.toggle("hidden",!state.files.length);
 state.files.forEach((item,i)=>{
  const card=node("div","queued-file");const thumb=node(item.file.type.startsWith("image/")?"img":"video","queued-thumb");
  thumb.src=item.local;if(thumb.tagName==="VIDEO"){thumb.muted=true;thumb.preload="metadata";thumb.playsInline=true;}else thumb.alt="";
  const meta=node("div","queued-meta");meta.append(node("strong","",item.file.name),node("small","",formatSize(item.file.size)));
  const remove=node("button","remove-file","×");remove.type="button";remove.disabled=state.sending;remove.setAttribute("aria-label","移除 "+item.file.name);remove.onclick=()=>{URL.revokeObjectURL(item.local);state.files.splice(i,1);renderQueue();};
  card.append(thumb,meta,remove);queue.append(card);
 });
}
function dropFiles(){for(const item of state.files)URL.revokeObjectURL(item.local);state.files=[];renderQueue();$("attachment-input").value="";}
function setSending(on,label){
 state.sending=on;$("send").disabled=on;$("attach-button").disabled=on;$("message-input").readOnly=on;
 $("send").textContent=on?label||"上传中…":"发送 ↑";renderQueue();
}
function mediaEvent(el,event,timeout=3000){return new Promise((resolve,reject)=>{let timer;const done=()=>{cleanup();resolve();},fail=()=>{cleanup();reject(new Error("无法生成预览"));},cleanup=()=>{clearTimeout(timer);el.removeEventListener(event,done);el.removeEventListener("error",fail)};el.addEventListener(event,done,{once:true});el.addEventListener("error",fail,{once:true});timer=setTimeout(fail,timeout);});}
async function makePreview(item){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
 try{
  if(item.file.type.startsWith("image/")){
   const img=new Image();const ready=mediaEvent(img,"load");img.src=item.local;await ready;
   const scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  }else{
   const video=document.createElement("video");video.muted=true;video.playsInline=true;video.preload="auto";
   try{
    const ready=mediaEvent(video,"loadeddata",4500);video.src=item.local;await ready;
    if(!Number.isFinite(video.duration)||video.duration<=0||!video.videoWidth)throw new Error("video metadata");
    canvas.width=960;canvas.height=600;ctx.fillStyle="#101414";ctx.fillRect(0,0,960,600);ctx.font="16px sans-serif";ctx.fillStyle="#fff";
    for(let i=0;i<4;i++){const t=Math.min(Math.max(0,video.duration-.05),video.duration*[.08,.35,.65,.9][i]);if(Math.abs(video.currentTime-t)>.025){const seek=mediaEvent(video,"seeked",2500);video.currentTime=t;await seek;}
     const x=(i%2)*480,y=Math.floor(i/2)*300,scale=Math.min(460/video.videoWidth,262/video.videoHeight),w=video.videoWidth*scale,h=video.videoHeight*scale;ctx.drawImage(video,x+(480-w)/2,y+(270-h)/2,w,h);ctx.fillText(t.toFixed(1)+" s",x+12,y+290);
    }
   }finally{video.removeAttribute("src");video.load();}
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.76));return blob&&blob.size<=512*1024?blob:null;
 }catch{return null;}
}
function attachmentUI(m){
 const grid=node("div","message-media");
 for(const a of m.attachments||[]){
  const card=node("div","media-card"),video=a.type.startsWith("video/"),media=node(video?"video":"img","media-view");
  const link=node("a","media-open","原文件 ↗");link.target="_blank";link.rel="noopener noreferrer";link.referrerPolicy="no-referrer";
  let src=safeMediaUrl(a.url),preview=safeMediaUrl(a.preview_url);
  function assign(url,thumb){src=safeMediaUrl(url);preview=safeMediaUrl(thumb);if(src)link.href=src;else link.removeAttribute("href");
   if(video){media.src=src||"";if(preview)media.poster=preview;else media.removeAttribute("poster");}else media.src=preview||src||"";}
  if(video){media.controls=true;media.playsInline=true;media.preload="none";}else{media.alt=a.name;media.loading="lazy";media.referrerPolicy="no-referrer";}
  assign(src,preview);const meta=node("div","media-meta");const title=node("div","media-title");title.append(node("strong","",a.name),node("small","",formatSize(a.size)));const action=node("div","media-actions");const renew=node("button","media-refresh","刷新链接");renew.type="button";
  renew.onclick=async()=>{renew.disabled=true;try{const result=await request("/attachment?message_id="+m.id+"&index="+a.index);assign(result.attachment.url,result.attachment.preview_url);renew.textContent="已刷新";}catch(e){banner(e.message)}finally{renew.disabled=false;}};
  media.onerror=()=>{renew.textContent="加载失败 · 刷新链接";};
  action.append(renew,link);meta.append(title,action);card.append(media,meta);grid.append(card);
 }
 return grid;
}
$("attach-button").onclick=()=>$("attachment-input").click();
$("attachment-input").onchange=e=>{addFiles(Array.from(e.target.files||[]));e.target.value="";};
$("message-input").addEventListener("paste",e=>{const files=Array.from(e.clipboardData?.files||[]);if(files.length){e.preventDefault();addFiles(files);}});
const compose=$("message-form");
compose.addEventListener("dragover",e=>{if(Array.from(e.dataTransfer?.types||[]).includes("Files")){e.preventDefault();compose.classList.add("dragover");}});
compose.addEventListener("dragleave",e=>{if(!compose.contains(e.relatedTarget))compose.classList.remove("dragover");});
compose.addEventListener("drop",e=>{e.preventDefault();compose.classList.remove("dragover");addFiles(Array.from(e.dataTransfer?.files||[]));});

function banner(text){$("alert").textContent=text||"";$("alert").classList.toggle("hidden",!text);}
function statusOf(m){if(m.last_seen&&Date.now()-Date.parse(m.last_seen)<300000)return ["近期在线",true];if(m.last_seen)return ["已连接 · 最近离线",false];if(m.paired)return ["已配对 · 等待首次连接",false];return ["尚未连接",false];}
function renderMembers(){
 const nav=$("agent-nav");nav.replaceChildren();
 const team=$("team-list");team.replaceChildren();
 agentIds.forEach(id=>{
  const m=member(id), [status,live]=statusOf(m);
  const btn=node("button","nav"+(state.channel==="dm:"+id?" active":""));btn.dataset.channel="dm:"+id;btn.append(avatar(m,true));const info=node("div");info.append(node("div","",m.name),node("small","",m.job));btn.append(info);nav.append(btn);
  const card=node("div","agent-card");const head=node("div","agent-head");head.append(avatar(m));const headline=node("div");headline.append(node("strong","",m.name),node("small","",m.job));head.append(headline);card.append(head);
  const stat=node("div","agent-status");stat.append(node("span","status-dot"+(live?" live":"")),node("span","",status));card.append(stat);
  const actions=node("div","agent-actions");const edit=node("button","","岗位与人格");edit.onclick=()=>editProfile(id);const pair=node("button","",m.paired?"重新配对":"连接 Agent");pair.onclick=()=>pairAgent(id);actions.append(edit,pair);card.append(actions);team.append(card);
 });
 $("connection-state").textContent="云数据库已连接";
 $("owner-name").textContent=state.who?.name||"CEO";
 renderTargets();
}
function renderTargets(){
 const list=$("target-list");list.replaceChildren();const direct=state.channel!=="board";$("select-all").classList.toggle("hidden",direct);
 const selected=direct?[state.channel.slice(3)]:agentIds;
 selected.forEach(id=>{const m=member(id);const el=node("button","chip"+(direct||state.targets.has(id)?" selected":""));el.type="button";const dot=node("i");dot.style.setProperty("--agent",m.color);el.append(dot,node("span","",m.name));el.setAttribute("aria-pressed",String(direct||state.targets.has(id)));el.onclick=()=>{if(direct)return;if(state.targets.has(id))state.targets.delete(id);else state.targets.add(id);renderTargets();};list.append(el);});
 $("send-note").textContent=direct?"仅 CEO 与该成员可读取":state.targets.size?"指派给 "+Array.from(state.targets).map(x=>member(x).name).join("、"):"未选择成员时，仅记录消息";
}
function channelUI(){
 document.querySelectorAll("[data-channel]").forEach(b=>b.classList.toggle("active",b.dataset.channel===state.channel));
 const board=state.channel==="board",m=board?null:member(state.channel.slice(3));
 $("channel-mark").textContent=board?"#":initial(m);
 $("channel-name").textContent=board?"董事会":m.name;
 $("channel-subtitle").textContent=board?"共享工作空间 · CEO 最终授权":m.job+" · 私人对话";
 $("message-input").placeholder=board?"向团队下达指令，或输入 @Dot / @Muse …":"给 "+m.name+" 的私人指令…";
 renderTargets();
}
function messageUI(force=false){
 const signature=JSON.stringify([state.channel,state.messages.map(m=>m.id)]);
 if(!force&&signature===state.signature)return;
 state.signature=signature;
 const area=$("messages"),keepBottom=area.scrollHeight-area.scrollTop-area.clientHeight<100;area.replaceChildren();
 if(!state.messages.length){
  const empty=node("div","empty");const board=state.channel==="board";empty.append(node("div","eyebrow",board?"BOARDROOM":"PRIVATE THREAD"),node("h2","",board?"会议尚未开始。":"开始私人对话。"),node("p","",board?"在这里发布工作任务、听取独立分析与行政汇报。选择需要回复的成员，然后发送你的第一条指令。":"向该成员下达任务。其他 AI 无法通过接口读取这个私人线程。"));
  const button=node("button","",board?"拟定首次会议议程 →":"起草工作指令 →");button.onclick=()=>{$("message-input").value=board?"请根据各自岗位汇报本周工作计划、需要我批准的事项以及潜在风险。":"请根据你的岗位，向我汇报目前能够处理的任务和需要我确认的信息。";$("message-input").focus();if(board){state.targets=new Set(agentIds);renderTargets()}};empty.append(button);area.append(empty);
 }else{
  for(const m of state.messages){const p=member(m.author);const row=node("article","msg"+(m.author==="owner"?" owner":""));row.append(avatar(p));const content=node("div","msg-content"),head=node("div","msg-head");head.append(node("strong","",p.name),node("span","job","· "+p.job),node("time","time",new Date(m.created_at).toLocaleString("zh-CN",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})));content.append(head);
   if(m.reply_to)content.append(node("div","reply-tag","回复任务 #"+m.reply_to));
   if(m.body!=="[图片 / 视频附件]"||!m.attachments?.length)content.append(node("div","msg-body",m.body));
   if(m.attachments?.length)content.append(attachmentUI(m));
   if(m.targets?.length){
    const missing=m.targets.filter(id=>!state.messages.some(n=>n.reply_to===m.id&&n.author===id));
    content.append(node("div","target-tag","指派："+m.targets.map(id=>member(id).name).join(" / ")+(missing.length?" · 待回复 "+missing.length:" · 已回复")));
   }row.append(content);area.append(row);
  }
  if(keepBottom||force)area.scrollTop=area.scrollHeight;
 }
}
async function refresh(force=false){
 if(state.loading||!state.who)return;state.loading=true;const at=state.epoch,channel=state.channel;
 try{const [a,b]=await Promise.all([request("/members"),request("/messages?channel="+encodeURIComponent(channel))]);if(at!==state.epoch)return;state.members=a.members;state.messages=b.messages;renderMembers();messageUI(force);banner("");}catch(e){if(e.status===401){logout();$("login-error").textContent="访问密钥已失效。"}else banner(e.message);}finally{state.loading=false;if(at!==state.epoch)refresh(true);}
}
async function login(key){
 const old=state.key;state.key=key.trim();try{const {member:m}=await request("/me");if(m.id!=="owner")throw new Error("网页端只允许 CEO 账号登录。");state.who=m;localStorage.setItem("br_key",state.key);$("key").value="";$("login").classList.add("hidden");$("app").classList.remove("hidden");channelUI();await refresh(true);}catch(e){state.key=old;throw e;}
}
function logout(){for(const d of state.drafts.values())for(const item of d.files)URL.revokeObjectURL(item.local);state.drafts.clear();dropFiles();$("message-input").value="";state.who=null;state.key="";state.members=[];state.messages=[];state.epoch++;state.signature="";localStorage.removeItem("br_key");$("app").classList.add("hidden");$("login").classList.remove("hidden");$("key").value="";}
$("login-form").addEventListener("submit",async e=>{e.preventDefault();const b=e.target.querySelector("button");b.disabled=true;$("login-error").textContent="";try{await login($("key").value)}catch(e){$("login-error").textContent=e.message}finally{b.disabled=false}});
$("logout").onclick=logout;
$("sidebar").addEventListener("click",e=>{const btn=e.target.closest("[data-channel]");if(!btn||state.sending)return;const next=btn.dataset.channel;if(next!==state.channel){state.drafts.set(state.channel,{text:$("message-input").value,files:state.files});const draft=state.drafts.get(next);state.drafts.delete(next);$("message-input").value=draft?.text||"";state.files=draft?.files||[];renderQueue();}state.channel=next;state.messages=[];state.epoch++;state.signature="";$("sidebar").classList.remove("open");channelUI();messageUI(true);refresh(true);});
$("select-all").onclick=()=>{state.targets=new Set(state.targets.size===2?[]:agentIds);renderTargets()};
$("refresh").onclick=()=>refresh(true);
$("nav-toggle").onclick=()=>$("sidebar").classList.toggle("open");
$("team-toggle").onclick=()=>{if(matchMedia("(max-width:1050px)").matches){$("team").classList.toggle("open");return}$("team").classList.toggle("closed");$("app").classList.toggle("no-team");};
$("team-close").onclick=()=>{if(matchMedia("(max-width:1050px)").matches){$("team").classList.remove("open");return}$("team").classList.add("closed");$("app").classList.add("no-team");};
$("message-form").addEventListener("submit",async e=>{
 e.preventDefault();if(state.sending)return;const input=$("message-input"),value=input.value.trim();if(!value&&!state.files.length)return;
 const channel=state.channel;let targets=Array.from(state.targets);const mentions=agentIds.filter(id=>[id,member(id).name].some(n=>value.toLowerCase().includes("@"+n.toLowerCase())));if(mentions.length)targets=mentions;
 const task={channel,body:value,targets,client_id:crypto.randomUUID()};setSending(true,state.files.length?"准备附件…":"发送中…");
 try{if(state.files.length){const form=new FormData();form.append("message",JSON.stringify(task));for(let i=0;i<state.files.length;i++){const item=state.files[i];form.append("file",item.file,item.file.name);const preview=await makePreview(item);if(preview)form.append("preview"+i,preview,"preview.jpg");}setSending(true,"上传中…");await request("/send-media","POST",form);}
 else await request("/send","POST",task);
 input.value="";dropFiles();await refresh(true);
 }catch(e){banner(e.message)}finally{setSending(false);input.focus()}
});
$("message-input").addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key==="Enter")$("message-form").requestSubmit()});
document.querySelectorAll("[data-close]").forEach(x=>x.onclick=()=>$(x.dataset.close).close());
function editProfile(id){const m=member(id);$("profile-id").value=id;$("profile-name").value=m.name;$("profile-job").value=m.job;$("profile-personality").value=m.personality;$("profile-heading").textContent=m.name+" · 岗位设定";$("profile-error").textContent="";$("profile-dialog").showModal();}
$("profile-form").onsubmit=async e=>{e.preventDefault();try{await request("/profile","POST",{id:$("profile-id").value,name:$("profile-name").value,job:$("profile-job").value,personality:$("profile-personality").value});$("profile-dialog").close();refresh(true);}catch(e){$("profile-error").textContent=e.message}};
function pairAgent(id){state.pairId=id;$("pair-text").textContent="为 "+member(id).name+" 创建独立的接口授权。只有该 Agent 可以使用此密钥读取被允许的会话和提交自己的回复。";$("pair-output").classList.add("hidden");$("agent-key").value="";$("pair-error").textContent="";$("generate-key").disabled=false;$("pair-dialog").showModal();}
$("generate-key").onclick=async()=>{try{$("generate-key").disabled=true;const data=await request("/pair","POST",{id:state.pairId});$("agent-key").value=data.access_key;$("rest-url").value=api;$("mcp-url").value=api+"/mcp";$("pair-guidance").textContent=state.pairId==="dot"?"在 ChatGPT Plugins 添加自定义 MCP 服务器，选择无平台认证（工具本身要求专属 access_key）。仅把狐尼克专属密钥交给狐尼克，不得使用 CEO 密钥。自动唤醒尚待验证。":"请在 Muse 建立自定义 Connector，通过 X-Boardroom-Key 请求头使用此密钥。接口支持 /me、/inbox、/messages 和 /reply。首次连接与自动唤醒待验证。";$("pair-output").classList.remove("hidden");refresh(true);}catch(e){$("pair-error").textContent=e.message;$("generate-key").disabled=false}};
$("copy-key").onclick=async()=>{try{await navigator.clipboard.writeText($("agent-key").value);$("copy-key").textContent="已复制";setTimeout(()=>$("copy-key").textContent="复制密钥",1500)}catch{$("agent-key").select()}};
$("pair-dialog").addEventListener("close",()=>{$("agent-key").value="";$("pair-output").classList.add("hidden")});
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
if(state.key)login(state.key).catch(()=>{logout();$("login-error").textContent="请重新登录。"});
setInterval(()=>{if(!document.hidden&&state.who)refresh()},20000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&state.who)refresh()});

document.addEventListener("gesturestart",e=>e.preventDefault());

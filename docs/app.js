"use strict";
const $=id=>document.getElementById(id); const api=window.BOARDROOM_API;
const state={key:sessionStorage.getItem("br_key")||"",who:null,members:[],channel:"board",targets:new Set(["dot"]),messages:[],loading:false,pairId:null,signature:"",epoch:0};
const agentIds=["dot","muse"];
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;}
const initial=m=>m?.id==="owner"?"J":m?.id==="muse"?"M":"狐";
function avatar(m,small=false){const el=node("div","avatar "+(small?"small":""),initial(m));el.style.setProperty("--agent",m?.color||"#a3a3a3");return el;}
function member(id){return state.members.find(m=>m.id===id)||{id,name:id,job:"",color:"#aaa"};}
async function request(path,method="GET",data){
 if(!api||!api.startsWith("https://"))throw new Error("请先配置服务端 API 地址（config.js）。");
 const res=await fetch(api+path,{method,headers:{"Content-Type":"application/json","X-Boardroom-Key":state.key},body:data===undefined?undefined:JSON.stringify(data),cache:"no-store"});
 let obj;try{obj=await res.json()}catch{throw new Error("服务器响应异常。")}
 if(!res.ok){const e=new Error(obj.error||"请求失败");e.status=res.status;throw e;}return obj;
}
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
   content.append(node("div","msg-body",m.body));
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
 const old=state.key;state.key=key.trim();try{const {member:m}=await request("/me");if(m.id!=="owner")throw new Error("网页端只允许 CEO 账号登录。");state.who=m;sessionStorage.setItem("br_key",state.key);$("key").value="";$("login").classList.add("hidden");$("app").classList.remove("hidden");channelUI();await refresh(true);}catch(e){state.key=old;throw e;}
}
function logout(){state.who=null;state.key="";state.members=[];state.messages=[];state.epoch++;state.signature="";sessionStorage.removeItem("br_key");$("app").classList.add("hidden");$("login").classList.remove("hidden");$("key").value="";}
$("login-form").addEventListener("submit",async e=>{e.preventDefault();const b=e.target.querySelector("button");b.disabled=true;$("login-error").textContent="";try{await login($("key").value)}catch(e){$("login-error").textContent=e.message}finally{b.disabled=false}});
$("logout").onclick=logout;
$("sidebar").addEventListener("click",e=>{const btn=e.target.closest("[data-channel]");if(!btn)return;state.channel=btn.dataset.channel;state.messages=[];state.epoch++;state.signature="";$("sidebar").classList.remove("open");channelUI();messageUI(true);refresh(true);});
$("select-all").onclick=()=>{state.targets=new Set(state.targets.size===2?[]:agentIds);renderTargets()};
$("refresh").onclick=()=>refresh(true);
$("nav-toggle").onclick=()=>$("sidebar").classList.toggle("open");
$("team-toggle").onclick=()=>{if(matchMedia("(max-width:1050px)").matches){$("team").classList.toggle("open");return}$("team").classList.toggle("closed");$("app").classList.toggle("no-team");};
$("team-close").onclick=()=>{if(matchMedia("(max-width:1050px)").matches){$("team").classList.remove("open");return}$("team").classList.add("closed");$("app").classList.add("no-team");};
$("message-form").addEventListener("submit",async e=>{e.preventDefault();const input=$("message-input"),value=input.value.trim();if(!value)return;$("send").disabled=true;try{let targets=Array.from(state.targets);const mentions=agentIds.filter(id=>[id,member(id).name].some(n=>value.toLowerCase().includes("@"+n.toLowerCase())));if(mentions.length)targets=mentions;await request("/send","POST",{channel:state.channel,body:value,targets,client_id:crypto.randomUUID()});input.value="";await refresh(true);}catch(e){banner(e.message)}finally{$("send").disabled=false;input.focus()}});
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

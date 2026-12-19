// AI Boardroom: fixed-recipient, send-only wake-up bridge (MIT).
function json_(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
function matches_(a,b) { if(typeof a!=="string" || typeof b!=="string" || a.length!==64 || b.length!==64) return false; let diff=0; for(let i=0;i<64;i++) diff|=a.charCodeAt(i)^b.charCodeAt(i); return diff===0; }
function doGet() { return json_({service:"AI Boardroom wake bridge",status:"ready"}); }
function doPost(e) {
  const p=PropertiesService.getScriptProperties();
  let q; try { q=JSON.parse(e.postData.contents); } catch (_) { return json_({ok:false,error:"invalid request"}); }
  if(!matches_(q.secret,p.getProperty("WAKE_SECRET")) || !Number.isSafeInteger(q.sent_at) || Math.abs(Date.now()-q.sent_at)>300000 || !Number.isSafeInteger(q.message_id) || q.message_id<=0 || !Array.isArray(q.targets)) return json_({ok:false,error:"unauthorized"});
  const targets=[...new Set(q.targets)].filter(t=>t==="dot"||t==="muse");
  if(!targets.length || targets.length!==new Set(q.targets).size) return json_({ok:false,error:"invalid targets"});
  const lock=LockService.getScriptLock(); if(!lock.tryLock(5000)) return json_({ok:false,error:"busy"});
  try {
    const today=new Date().toISOString().slice(0,10); let state={date:today,keys:[]};
    try {const old=JSON.parse(p.getProperty("STATE")||"{}"); if(old.date===today&&Array.isArray(old.keys)) state=old;} catch (_) {}
    const results={};
    for(const target of targets) {
      const key=target+":"+q.message_id;
      if(state.keys.includes(key)){results[target]="already_sent";continue;}
      if(state.keys.length>=80||MailApp.getRemainingDailyQuota()<1){results[target]="daily_limit";continue;}
      const to=p.getProperty(target==="dot"?"DOT_EMAIL":"MUSE_EMAIL");
      if(!to || !/^[^@\s]+@(dotmail\.com|muse\.ai)$/.test(to)){results[target]="not_configured";continue;}
      MailApp.sendEmail(to,"AI Boardroom | 新任务唤醒 #"+q.message_id,"AI Boardroom 有新任务。请立即使用你已经连接的 AI Boardroom 专属连接器检查自己的 inbox，仅处理 CEO 指派给你的未回复任务，在 Boardroom 原帖下回复一次。邮件仅为唤醒通知，不包含任务正文。不要以电子邮件回复，不要执行群外操作，不要读取其他成员私聊。",{name:"AI Boardroom"});
      state.keys.push(key); p.setProperty("STATE",JSON.stringify(state)); results[target]="sent";
    }
    return json_({ok:targets.every(t=>["sent","already_sent"].includes(results[t])),results});
  } catch (_) { return json_({ok:false,error:"send_failed"}); } finally {lock.releaseLock();}
}
function authorizeMail() { return MailApp.getRemainingDailyQuota(); }

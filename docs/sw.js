self.addEventListener("install",()=>self.skipWaiting());self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
// Never cache private messages, tokens, or API responses. The shell is network-first.
self.addEventListener("fetch",()=>{});
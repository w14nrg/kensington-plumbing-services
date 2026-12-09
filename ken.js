
(function(){
"use strict";
if(document.getElementById("ken-page-app"))return;

const STORAGE="kps_ken_final_live_v10";
let state={sessionId:`session_${Date.now()}_${Math.random().toString(36).slice(2)}`,conversation:[],serverState:{},estimate:null,leadId:null,reservation:null};
try{const s=JSON.parse(localStorage.getItem(STORAGE)||"null");if(s)state={...state,...s}}catch{}
const save=()=>localStorage.setItem(STORAGE,JSON.stringify(state));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
async function api(path,opts={}){const r=await fetch(path,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||"Something went wrong.");e.data=d;throw e}return d}


const widget=document.createElement("div");
widget.className="ken-widget";
widget.innerHTML=`<div class="ken-greeting"><button class="ken-greeting-close" type="button" aria-label="Close">×</button><strong>KPS Estimator</strong><span>Your plumbing assistant. Tell me what’s gone wrong, get a live estimate and book online. <b>Book online & save £10 on your first visit & diagnosis.</b></span><div class="ken-greeting-price"><del>£85</del><strong>£75</strong></div></div>
<button class="ken-launcher" type="button" aria-label="Get an estimate">
<img class="ken-launcher-avatar" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='335' viewBox='0 0 400 335'%3E %3Crect x='76' y='43' width='248' height='248' rx='34' fill='%23fffdf8' stroke='%23b8753e' stroke-width='10'/%3E %3Ctext x='200' y='196' text-anchor='middle' font-family='Georgia,serif' font-size='88' font-weight='700' letter-spacing='2' fill='%23b8753e'%3EKPS%3C/text%3E %3C/svg%3E" alt="KPS Estimator">
<span class="ken-launcher-copy"><b>Get an estimate</b><small>Live estimate & booking</small></span><span class="ken-live-dot"></span></button>
<section class="ken-panel" aria-label="KPS Estimator">
<header class="ken-head"><div class="ken-head-copy"><strong>KPS Estimator</strong><span>Plumbing assistant · Estimates · Booking</span><a href="/ken">Open the full estimator →</a></div><div class="ken-online">Online</div><button class="ken-close" type="button">×</button></header>
<div class="ken-progress"><span></span></div><div class="ken-confidence-line"><span>Estimate confidence</span><strong>Tell us what’s happening</strong></div>
<div class="ken-live-estimate" hidden></div><div class="ken-messages" aria-live="polite"></div><div class="ken-quick"></div>
<div class="ken-inputbar"><input maxlength="700" autocomplete="off" placeholder="Describe your plumbing problem…"><button class="ken-send" type="button">➜</button></div>
<div class="ken-footnote">* Estimates are not fixed quotations. <button type="button" data-ken-disclaimer>How estimates work</button><span class="ken-foot-direct"> · <a href="tel:+442073713333">Call</a> · <a href="https://wa.me/442073713333?text=Hi%20Kensington%20Plumbing%20Services%2C%20I%20need%20help%20with%20a%20plumbing%20job.">WhatsApp</a></span></div></section>`;
document.body.appendChild(widget);
(function(){
  // Greeting card: × closes it for the rest of the visit; on phones it also goes as soon as the visitor scrolls.
  const greeting=widget.querySelector(".ken-greeting");if(!greeting)return;
  const KEY="kps_greeting_closed";
  const hide=remember=>{greeting.classList.add("hide");if(remember){try{sessionStorage.setItem(KEY,"1")}catch{}}};
  try{if(sessionStorage.getItem(KEY)==="1")greeting.classList.add("hide")}catch{}
  greeting.querySelector(".ken-greeting-close")?.addEventListener("click",ev=>{ev.stopPropagation();hide(true)});
  const phone=window.matchMedia?window.matchMedia("(max-width:760px)"):{matches:false};
  const startY=window.scrollY||0;
  const onScroll=()=>{if(!phone.matches)return;if(Math.abs((window.scrollY||0)-startY)>30){hide(true);window.removeEventListener("scroll",onScroll)}};
  window.addEventListener("scroll",onScroll,{passive:true});
})();

const disclaimer=document.createElement("div");disclaimer.className="ken-disclaimer-modal";disclaimer.hidden=true;
disclaimer.innerHTML=`<div class="ken-disclaimer-card"><button class="ken-disclaimer-close" type="button">×</button><h3>About these estimates</h3>
<p><strong>These prices are estimates only, not quotations or fixed prices.</strong> They are based on the information you provide and the likely work identified from it.</p>
<p>The actual cost may be higher or lower after an on-site inspection. Giving more useful information will generally allow a narrower range.</p>
<p>Hidden or unidentified leaks and other diagnosis-first faults cannot responsibly be given an eventual repair price before the cause is found. In these cases the estimator shows the £75 attendance and diagnosis instead.</p>
<p>Larger or project-type work may show only a broad budget guide and will require a full quotation after assessment.</p>
<p>Your plumber will confirm the price before additional chargeable work. If the repair cannot reasonably be completed during the initial attendance, a full quotation can be provided.</p>
<p>The £75 booking payment covers attendance and diagnosis and is deducted from the final repair price where Kensington Plumbing Services subsequently carries out the repair.</p></div>`;
document.body.appendChild(disclaimer);

const panel=widget.querySelector(".ken-panel"),messages=widget.querySelector(".ken-messages"),quick=widget.querySelector(".ken-quick"),input=widget.querySelector(".ken-inputbar input"),estimateBox=widget.querySelector(".ken-live-estimate"),confidenceText=widget.querySelector(".ken-confidence-line strong");

function progress(n){const v=Math.max(10,Math.min(100,Number(n)||10));widget.querySelector(".ken-progress span").style.width=v+"%";confidenceText.textContent=v<35?`Low · ${v}%`:v<70?`Building · ${v}%`:v<85?`Good · ${v}%`:`High · ${v}%`}
function add(text,role="bot",persist=true){const row=document.createElement("div");row.className=`ken-row ${role}`;row.innerHTML=role==="bot"?`<div class="ken-bot-dot">K</div><div class="ken-bubble">${esc(text).replace(/\n/g,"<br>")}</div>`:`<div class="ken-bubble">${esc(text).replace(/\n/g,"<br>")}</div>`;messages.appendChild(row);messages.scrollTop=messages.scrollHeight;if(persist){state.conversation.push({role:role==="user"?"user":"assistant",content:text});state.conversation=state.conversation.slice(-30);save()}}
function setQuick(items=[]){quick.innerHTML="";items.forEach(t=>{const b=document.createElement("button");b.type="button";b.textContent=t;b.onclick=()=>send(t);quick.appendChild(b)})}
function typing(on){widget.querySelector("[data-typing]")?.remove();if(on){const t=document.createElement("div");t.className="ken-typing";t.dataset.typing="1";t.textContent="Thinking…";messages.appendChild(t);void 0}else void 0}
function clearEstimateForNewIssue(){state.estimate=null;state.contactPending=false;state.leadId=null;state.reservation=null;estimateBox.hidden=true;estimateBox.innerHTML="";progress(15);messages.querySelectorAll(".ken-booking-card").forEach(x=>x.remove())}

function bookingChoiceHtml(){
  return `<div class="ken-popup-offer"><span><del>£85</del><strong>£75</strong></span><p><b>Book online & save £10</b><small>First visit & diagnosis</small></p></div>
  <div class="ken-direct-choice">Or book directly: <a href="tel:+442073713333">Call</a> · <a href="https://wa.me/442073713333?text=Hi%20Kensington%20Plumbing%20Services%2C%20I%20need%20help%20with%20a%20plumbing%20job.">WhatsApp</a></div>`;
}
function setEstimateCollapsed(collapsed){
  if(!state.estimate||estimateBox.hidden)return;
  estimateBox.classList.toggle("ken-estimate-collapsed",Boolean(collapsed));
  const b=estimateBox.querySelector("[data-estimate-toggle]");
  if(b)b.textContent=collapsed?"View estimate":"Minimise";
}

function renderEstimate(e,expand=false){
  state.estimate=e;save();progress(e.confidenceScore||30);estimateBox.hidden=false;
  if(e.mode==="diagnosis"){
    estimateBox.innerHTML=`<div class="live-estimate-top"><span>DIAGNOSIS REQUIRED*</span><div><strong>${esc(e.confidence||"Building")}</strong><button type="button" class="ken-estimate-toggle" data-estimate-toggle>Minimise</button></div></div><div class="live-estimate-main"><div><small>Likely attendance</small><b>${esc(e.jobName)}</b></div><div><small>Attendance & diagnosis</small><b class="live-price">£75</b></div></div><div class="confidence-meter"><span style="width:${Math.max(8,Math.min(100,e.confidenceScore||20))}%"></span></div><p>${esc(e.summary||"The eventual repair price will be confirmed once the cause is identified.")}</p>${bookingChoiceHtml()}<button class="ken-action-btn" type="button" data-book>Continue to booking</button>`;
  }else if(e.mode==="budget"){
    estimateBox.innerHTML=`<div class="live-estimate-top"><span>BUDGET GUIDE*</span><div><strong>Site quote required</strong><button type="button" class="ken-estimate-toggle" data-estimate-toggle>Minimise</button></div></div><div class="live-estimate-main"><div><small>Likely work</small><b>${esc(e.jobName)}</b></div><div><small>Broad guide</small><b class="live-price">£${esc(e.min)}–£${esc(e.max)}</b></div></div><div class="confidence-meter"><span style="width:${Math.max(8,Math.min(72,e.confidenceScore||20))}%"></span></div><p>Larger/project work needs an on-site assessment before a full quotation is confirmed.</p>${bookingChoiceHtml()}<button class="ken-action-btn" type="button" data-book>Continue to booking</button>`;
  }else{
    estimateBox.innerHTML=`<div class="live-estimate-top"><span>LIVE ESTIMATE*</span><div><strong>${esc(e.confidence||"Low")} confidence</strong><button type="button" class="ken-estimate-toggle" data-estimate-toggle>Minimise</button></div></div><div class="live-estimate-main"><div><small>Likely job</small><b>${esc(e.jobName)}</b></div><div><small>Current range</small><b class="live-price">£${esc(e.min)}–£${esc(e.max)}</b></div></div><div class="confidence-meter"><span style="width:${Math.max(8,Math.min(100,e.confidenceScore||20))}%"></span></div><p>Book now, or keep chatting. Useful extra information can narrow the range where it genuinely helps.</p>${bookingChoiceHtml()}<button class="ken-action-btn" type="button" data-book>Continue to booking</button>`;
  }
  estimateBox.querySelector("[data-book]")?.addEventListener("click",()=>location.href="/ken");
  estimateBox.querySelector("[data-estimate-toggle]")?.addEventListener("click",e=>{
    e.stopPropagation();
    setEstimateCollapsed(!estimateBox.classList.contains("ken-estimate-collapsed"));
  });
  setEstimateCollapsed(!expand);
}
function contactCss(){if(document.getElementById("ken-contact-css"))return;const s=document.createElement("style");s.id="ken-contact-css";s.textContent=`.ken-contact-gate{display:grid;gap:8px;padding:12px;background:#fff8ef;border:1px solid #e2d4c3;border-radius:14px;margin:0}.ken-contact-gate strong{font-size:15px;color:#071f31}.ken-contact-gate p{margin:0;font-size:12.5px;line-height:1.4;color:#4c5b57}.ken-contact-gate input{display:block;width:100%;box-sizing:border-box;font-size:16px;padding:10px 12px;border:1px solid #cfd8d5;border-radius:10px;background:#fff;color:#102631}.ken-contact-gate input[aria-invalid=true]{border-color:#c0392b;background:#fff6f5}.ken-contact-err{color:#b0281a;font-size:12.5px;line-height:1.35}.ken-contact-err:empty{display:none}.ken-contact-gate .ken-action-btn{display:block!important;width:100%}.ken-contact-gate small{font-size:11px;color:#84938f}.ken-contact-gate small a{color:inherit}.ken-live-estimate.ken-contact-open{max-height:none!important;overflow:visible!important}`;document.head.appendChild(s)}
function renderContactForm(){
  contactCss();state.contactPending=true;save();progress(state.serverState?.confidenceScore||60);
  estimateBox.hidden=false;estimateBox.classList.remove("ken-estimate-collapsed","diagnosis-estimate","budget-estimate");estimateBox.classList.add("ken-contact-open");
  if(estimateBox.querySelector(".ken-contact-gate"))return;
  estimateBox.innerHTML=`<form class="ken-contact-gate" novalidate><strong>Your estimate is ready</strong><p>Enter your name, phone number and postcode to see it. We only use these to contact you about this job.</p><input name="name" autocomplete="name" placeholder="Your name" maxlength="80" required><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="Phone number" maxlength="20" required><input name="postcode" autocomplete="postal-code" autocapitalize="characters" placeholder="Postcode, e.g. W14 9JH" maxlength="10" required><div class="ken-contact-err" role="alert"></div><button class="ken-action-btn" type="submit">Show my estimate</button><small><a href="/privacy.html" target="_blank" rel="noopener">Privacy policy</a></small></form>`;
  estimateBox.querySelector(".ken-contact-gate").addEventListener("submit",submitContact);
}
async function submitContact(ev){
  ev.preventDefault();const form=ev.currentTarget,btn=form.querySelector("button"),err=form.querySelector(".ken-contact-err");
  const v=Object.fromEntries(new FormData(form).entries());
  form.querySelectorAll("input").forEach(i=>i.removeAttribute("aria-invalid"));err.textContent="";btn.disabled=true;btn.textContent="Checking…";
  try{
    const d=await api("/api/ken-contact",{method:"POST",body:JSON.stringify({...v,sessionId:state.sessionId,page:location.pathname,conversation:state.conversation.slice(-12)})});
    state.contact=d.contact;state.contactPending=false;save();estimateBox.classList.remove("ken-contact-open");
    const first=String(d.contact?.name||"").split(" ")[0];
    if(d.estimate){renderEstimate(d.estimate,true);add(`Thanks${first?" "+first:""}. Here’s your estimate. The exact fault, access and parts are confirmed on arrival.`,"bot")}
    else{estimateBox.hidden=true;estimateBox.innerHTML="";add(`Thanks${first?" "+first:""}, your details are saved. Send me one more message about the job and I’ll show your estimate.`,"bot")}
  }catch(e){
    btn.disabled=false;btn.textContent="Show my estimate";
    const errs=e.data?.errors||{};Object.keys(errs).forEach(k=>form.querySelector(`[name="${k}"]`)?.setAttribute("aria-invalid","true"));
    err.textContent=Object.values(errs).join(" ")||e.message||"Please check your details and try again.";
  }
}
function open(){panel.classList.add("open");widget.querySelector(".ken-greeting").classList.add("hide");setTimeout(()=>input.focus(),100)}
function close(){panel.classList.remove("open")}
async function send(text){const message=String(text||"").trim();if(!message)return;open();if(state.estimate)setEstimateCollapsed(true);add(message,"user");setQuick([]);typing(true);try{const data=await api("/api/ken",{method:"POST",body:JSON.stringify({sessionId:state.sessionId,message,history:state.conversation.slice(0,-1),state:state.serverState,page:location.pathname})});typing(false);if(data.resetIssue)clearEstimateForNewIssue();state.sessionId=data.sessionId||state.sessionId;state.serverState=data.state||state.serverState;if(data.reply)add(data.reply,"bot");if(data.quickReplies)setQuick(data.quickReplies);if(data.estimate)renderEstimate(data.estimate,Boolean(data.showEstimateNow));else if(data.contactRequired)renderContactForm();else if(!data.topicLocked&&!state.contactPending)progress(data.progress||20);save()}catch(e){typing(false);add("I’m having trouble connecting right now. Please try again in a moment, or call 020 7371 3333.","bot")}}

widget.querySelector(".ken-launcher").addEventListener("click",open);widget.querySelector(".ken-close").addEventListener("click",close);
widget.querySelector(".ken-send").addEventListener("click",()=>{const t=input.value.trim();if(t){input.value="";send(t)}});input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();widget.querySelector(".ken-send").click()}});
disclaimer.addEventListener("click",e=>{if(e.target===disclaimer||e.target.closest(".ken-disclaimer-close"))disclaimer.hidden=true});document.addEventListener("click",e=>{if(e.target.closest("[data-ken-disclaimer]"))disclaimer.hidden=false});

if(state.conversation.length)state.conversation.forEach(m=>add(m.content,m.role==="user"?"user":"bot",false));
else add("Hi — tell me what’s gone wrong with your plumbing. I’ll ask a couple of useful questions, build a live estimate where possible, and help you book in.","bot");
if(state.estimate)renderEstimate(state.estimate,false);else if(state.contactPending)renderContactForm();else progress(state.serverState?.confidenceScore||15);
setQuick(["I have a leak","My toilet has a problem","I have a tap or shower problem","I have a radiator or heating problem","I have a blocked sink or drain"]);
})();


(function(){
"use strict";
const root=document.getElementById("ken-page-app");if(!root)return;
const STORAGE="kps_ken_final_live_v10";
let state={sessionId:`session_${Date.now()}_${Math.random().toString(36).slice(2)}`,conversation:[],serverState:{},estimate:null,leadId:null,reservation:null};
try{const s=JSON.parse(localStorage.getItem(STORAGE)||"null");if(s)state={...state,...s}}catch{}
const save=()=>localStorage.setItem(STORAGE,JSON.stringify(state));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));

root.innerHTML=`<header class="ken-chat-head">
<div class="ken-mini-avatar"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='335' viewBox='0 0 400 335'%3E %3Crect x='76' y='43' width='248' height='248' rx='34' fill='%23fffdf8' stroke='%23b8753e' stroke-width='10'/%3E %3Ctext x='200' y='196' text-anchor='middle' font-family='Georgia,serif' font-size='88' font-weight='700' letter-spacing='2' fill='%23b8753e'%3EKPS%3C/text%3E %3C/svg%3E" alt="KPS Estimator"></div>
<div class="ken-chat-title"><strong>KPS Estimator</strong><span>Plumbing assistant · Estimates · Booking</span></div><div class="online-pill">Online</div></header>
<div class="ken-progress"><span></span></div>
<div class="ken-confidence-line"><span>Estimate confidence</span><strong>Tell us what’s happening</strong></div>
<div id="ken-live-estimate" class="ken-live-estimate" hidden></div>
<div class="ken-messages" aria-live="polite"></div><div class="ken-quick"></div>
<div class="ken-inputbar"><input type="text" maxlength="700" autocomplete="off" placeholder="Describe your plumbing problem…"><button class="ken-send" type="button">➜</button></div>
<div class="ken-footnote">* These repair prices are estimates, not fixed quotations. <button type="button" data-ken-disclaimer>How these estimates work</button></div>`;

const messages=root.querySelector(".ken-messages"),quick=root.querySelector(".ken-quick"),input=root.querySelector(".ken-inputbar input"),estimateBox=root.querySelector("#ken-live-estimate"),confidenceText=root.querySelector(".ken-confidence-line strong");

function progress(n){const v=Math.max(10,Math.min(100,Number(n)||10));root.querySelector(".ken-progress span").style.width=v+"%";confidenceText.textContent=v<35?`Low · ${v}%`:v<70?`Building · ${v}%`:v<85?`Good · ${v}%`:`High · ${v}%`}
function add(text,role="bot",persist=true){const row=document.createElement("div");row.className=`ken-row ${role}`;row.innerHTML=role==="bot"?`<div class="ken-bot-dot">K</div><div class="ken-bubble">${esc(text).replace(/\n/g,"<br>")}</div>`:`<div class="ken-bubble">${esc(text).replace(/\n/g,"<br>")}</div>`;messages.appendChild(row);messages.scrollTop=messages.scrollHeight;if(persist){state.conversation.push({role:role==="user"?"user":"assistant",content:text});state.conversation=state.conversation.slice(-30);save()}}
function html(x){const w=document.createElement("div");w.innerHTML=x;while(w.firstChild)messages.appendChild(w.firstChild);messages.scrollTop=messages.scrollHeight}
function setQuick(items=[]){quick.innerHTML="";items.forEach(t=>{const b=document.createElement("button");b.type="button";b.textContent=t;b.onclick=()=>send(t);quick.appendChild(b)})}
function typing(on){root.querySelector("[data-typing]")?.remove();if(on){const t=document.createElement("div");t.className="ken-typing";t.dataset.typing="1";t.textContent="Thinking…";messages.appendChild(t);void 0}else void 0}
async function api(path,opts={}){const r=await fetch(path,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||"Something went wrong.");e.data=d;throw e}return d}

function clearEstimateForNewIssue(){
  state.estimate=null;state.contactPending=false;state.leadId=null;state.reservation=null;
  estimateBox.hidden=true;estimateBox.innerHTML="";progress(15);
  messages.querySelectorAll(".ken-booking-card").forEach(x=>x.remove());
}


function bookingOffer(){
  return `<div class="ken-book-offer">
    <span class="ken-offer-price"><del>£85</del><strong>£75</strong></span>
    <span class="ken-offer-copy"><b>Book online & save £10</b><small>First visit & diagnosis</small></span>
  </div>
  <div class="ken-direct-choice">Prefer to book directly? <a href="tel:+442073713333">Call us</a> or <a href="https://wa.me/442073713333?text=Hi%20Kensington%20Plumbing%20Services%2C%20I%20need%20help%20with%20a%20plumbing%20job.">WhatsApp us</a>.</div>`;
}

function renderEstimate(e){
  state.estimate=e;save();progress(e.confidenceScore||30);estimateBox.hidden=false;
  estimateBox.classList.toggle("diagnosis-estimate",e.mode==="diagnosis");
  estimateBox.classList.toggle("budget-estimate",e.mode==="budget");
  if(e.mode==="diagnosis"){
    estimateBox.innerHTML=`<div class="live-estimate-top"><span>DIAGNOSIS REQUIRED*</span><strong>${esc(e.confidence||"Building")}</strong></div>
    <div class="live-estimate-main"><div><small>Likely attendance</small><b>${esc(e.jobName)}</b></div><div><small>Attendance & diagnosis</small><b class="live-price">£75</b></div></div>
    <div class="confidence-meter"><span style="width:${Math.max(8,Math.min(100,e.confidenceScore||20))}%"></span></div>
    <p>${esc(e.summary||"The eventual repair price cannot be responsibly confirmed until the cause has been identified on site.")}</p>
    <button class="ken-action-btn" type="button" data-continue-booking>Continue to booking</button>`;
  }else if(e.mode==="budget"){
    estimateBox.innerHTML=`<div class="live-estimate-top"><span>BUDGET GUIDE*</span><strong>Site quote required</strong></div>
    <div class="live-estimate-main"><div><small>Likely work</small><b>${esc(e.jobName)}</b></div><div><small>Broad guide</small><b class="live-price">£${esc(e.min)}–£${esc(e.max)}</b></div></div>
    <div class="confidence-meter"><span style="width:${Math.max(8,Math.min(72,e.confidenceScore||20))}%"></span></div>
    <p>Larger/project work needs an on-site assessment before a full quotation is confirmed.</p>
    <button class="ken-action-btn" type="button" data-continue-booking>Continue to booking</button>`;
  }else{
    estimateBox.innerHTML=`<div class="live-estimate-top"><span>LIVE ESTIMATE*</span><strong>${esc(e.confidence||"Low")} confidence</strong></div>
    <div class="live-estimate-main"><div><small>Likely job</small><b>${esc(e.jobName)}</b></div><div><small>Current range</small><b class="live-price">£${esc(e.min)}–£${esc(e.max)}</b></div></div>
    <div class="confidence-meter"><span style="width:${Math.max(8,Math.min(100,e.confidenceScore||20))}%"></span></div>
    <p>You can book now, or keep chatting. Useful extra information can narrow the range where it genuinely helps.</p>
    <button class="ken-action-btn" type="button" data-continue-booking>Continue to booking</button>`;
  }
  estimateBox.querySelector("[data-continue-booking]")?.addEventListener("click",showDetailsForm);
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
    if(d.estimate){renderEstimate(d.estimate);add(`Thanks${first?" "+first:""}. Here’s your estimate. The exact fault, access and parts are confirmed on arrival.`,"bot")}
    else{estimateBox.hidden=true;estimateBox.innerHTML="";add(`Thanks${first?" "+first:""}, your details are saved. Send me one more message about the job and I’ll show your estimate.`,"bot")}
  }catch(e){
    btn.disabled=false;btn.textContent="Show my estimate";
    const errs=e.data?.errors||{};Object.keys(errs).forEach(k=>form.querySelector(`[name="${k}"]`)?.setAttribute("aria-invalid","true"));
    err.textContent=Object.values(errs).join(" ")||e.message||"Please check your details and try again.";
  }
}
async function send(text){
  const message=String(text||"").trim();if(!message)return;
  add(message,"user");setQuick([]);typing(true);
  try{
    const data=await api("/api/ken",{method:"POST",body:JSON.stringify({sessionId:state.sessionId,message,history:state.conversation.slice(0,-1),state:state.serverState,page:location.pathname})});
    typing(false);
    if(data.resetIssue)clearEstimateForNewIssue();
    state.sessionId=data.sessionId||state.sessionId;
    state.serverState=data.state||state.serverState;
    if(data.reply)add(data.reply,"bot");
    if(data.quickReplies)setQuick(data.quickReplies);
    if(data.estimate)renderEstimate(data.estimate);
    else if(data.contactRequired)renderContactForm();
    else if(!data.topicLocked&&!state.contactPending)progress(data.progress||20);
    save();
  }catch(e){
    typing(false);add("I’m having trouble connecting right now. Please try again in a moment, or call 020 7371 3333.","bot");
  }
}

function showDetailsForm(){
  if(messages.querySelector("[data-customer-details]"))return;
  add("Great. I’ll take your details first, then show you the available 3-hour appointment windows.","bot");
  html(`<div class="ken-booking-card">${bookingOffer()}<div class="ken-estimate-label">YOUR DETAILS</div><form class="ken-details-form" data-customer-details>
  <input name="name" autocomplete="name" placeholder="Your name" value="${esc(state.contact?.name||"")}" required>
  <input name="phone" autocomplete="tel" placeholder="Mobile number" value="${esc(state.contact?.phone||"")}" required>
  <textarea name="address" autocomplete="street-address" placeholder="Full address" required></textarea>
  <input name="postcode" autocomplete="postal-code" placeholder="Postcode" value="${esc(state.contact?.postcode||"")}" required>
  <input name="email" type="email" autocomplete="email" placeholder="Email (optional)">
  <button class="ken-action-btn" type="submit">Show 3-hour appointments</button></form></div>`);
  messages.querySelector("[data-customer-details]")?.addEventListener("submit",saveDetails);
}
async function saveDetails(ev){ev.preventDefault();const form=ev.currentTarget,btn=form.querySelector("button"),v=Object.fromEntries(new FormData(form).entries());btn.disabled=true;btn.textContent="Saving details…";try{const d=await api("/api/lead",{method:"POST",body:JSON.stringify({...v,sessionId:state.sessionId,estimateId:state.estimate?.estimateId})});state.leadId=d.leadId;save();form.closest(".ken-booking-card").remove();add("Thanks. Here are the next available 3-hour appointment windows.","bot");await loadSlots()}catch(e){btn.disabled=false;btn.textContent="Show 3-hour appointments";add(e.message,"bot")}}
async function loadSlots(){try{const d=await api("/api/slots");if(!d.slots?.length){add("There are no online slots showing at the moment. Please call 020 7371 3333 and we’ll arrange the quickest visit.","bot");return}html(`<div class="ken-booking-card"><div class="ken-estimate-label">AVAILABLE 3-HOUR APPOINTMENTS</div><div class="ken-slots">${d.slots.slice(0,9).map(s=>`<button type="button" class="ken-slot" data-slot="${esc(s.slotKey)}"><strong>${esc(s.dayLabel)}</strong><small>${esc(s.timeLabel)}</small></button>`).join("")}</div><div class="ken-slot-offer"><del>£85</del><strong>£75 online</strong><span>Save £10 on your first visit & diagnosis</span></div><p class="slot-note">Choose a slot. We’ll hold it while you complete the secure £75 SumUp payment.</p><div class="ken-direct-choice">Prefer to arrange it directly? <a href="tel:+442073713333">Call</a> or <a href="https://wa.me/442073713333?text=Hi%20Kensington%20Plumbing%20Services%2C%20I%20need%20help%20with%20a%20plumbing%20job.">WhatsApp</a>.</div></div>`);messages.querySelectorAll("[data-slot]").forEach(b=>b.addEventListener("click",()=>chooseSlot(b)))}catch(e){add(e.message,"bot")}}
async function chooseSlot(btn){const all=[...messages.querySelectorAll("[data-slot]")];all.forEach(b=>b.disabled=true);btn.textContent="Holding this slot…";try{const r=await api("/api/reserve-slot",{method:"POST",body:JSON.stringify({slotKey:btn.dataset.slot,sessionId:state.sessionId,estimateId:state.estimate?.estimateId,leadId:state.leadId})});state.reservation=r.reservation;save();add(`I’ve held ${r.reservation.displayLabel} for you. I’m taking you to SumUp now to pay the £75 attendance and diagnosis fee and confirm the booking.`,"bot");const c=await api("/api/checkout",{method:"POST",body:JSON.stringify({leadId:state.leadId,estimateId:state.estimate?.estimateId,reservationId:r.reservation.reservationId})});location.href=c.checkoutUrl}catch(e){all.forEach(b=>b.disabled=false);if(e.data?.setupRequired)add("The booking flow is ready, but SumUp still needs to be connected before I can take the £75 payment.","bot");else add(e.message,"bot")}}

const disclaimer=document.createElement("div");
disclaimer.className="ken-disclaimer-modal";disclaimer.hidden=true;
disclaimer.innerHTML=`<div class="ken-disclaimer-card"><button class="ken-disclaimer-close" type="button">×</button>
<h3>About these estimates</h3>
<p><strong>These prices are estimates only, not quotations or fixed prices.</strong> They are based on the information supplied in the conversation and the likely work identified from it.</p>
<p>The actual cost may be higher or lower after on-site inspection. Giving more accurate information will generally allow a narrower, more useful estimated range.</p>
<p>Some faults — particularly hidden or unidentified leaks, fault tracing, concealed pipework and similar diagnosis-first problems — cannot responsibly be given an eventual repair price before inspection. The estimator will show the £75 attendance and diagnosis instead.</p>
<p>Larger or project-type work may show a broad budget guide only. A full quotation will be provided after assessment.</p>
<p>Your plumber will assess the job and confirm the price before additional chargeable work is carried out. If the repair cannot reasonably be completed during the initial attendance, a full quotation can be provided.</p>
<p>The £75 booking payment covers attendance and diagnosis and is deducted from the final repair price where Kensington Plumbing Services subsequently carries out the repair.</p></div>`;
document.body.appendChild(disclaimer);
disclaimer.addEventListener("click",e=>{if(e.target===disclaimer||e.target.closest(".ken-disclaimer-close"))disclaimer.hidden=true});
document.addEventListener("click",e=>{if(e.target.closest("[data-ken-disclaimer]"))disclaimer.hidden=false});

function boot(){
  if(state.conversation.length)state.conversation.forEach(m=>add(m.content,m.role==="user"?"user":"bot",false));
  else add("Hi — tell me what’s gone wrong in your own words. I’ll ask a couple of useful questions, build a live estimate where the job can be estimated responsibly, and help you book a plumber.","bot");
  if(state.estimate)renderEstimate(state.estimate);
  else if(state.contactPending)renderContactForm();
  setQuick(["I have a leak","My toilet has a problem","I have a tap or shower problem","I have a radiator or heating problem","I have a blocked sink or drain"]);
  if(!state.estimate)progress(state.serverState?.confidenceScore||15);
}
root.querySelector(".ken-send").onclick=()=>{const t=input.value.trim();if(t){input.value="";send(t)}};
input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();root.querySelector(".ken-send").click()}});
document.querySelectorAll("[data-ken-prompt]").forEach(b=>b.addEventListener("click",()=>{send(b.dataset.kenPrompt);root.scrollIntoView({behavior:"smooth",block:"center"})}));
boot();
})();

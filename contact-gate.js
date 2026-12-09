// Contact gate for the KPS Estimator (Ken).
// The price is only shown once the customer has given their name, a valid UK phone
// number and a real UK postcode. Every completed contact is sent to Live Hub (and
// emailed to the owner when email alerts are set up), so every lead can be called back.

export const CONTACT_GATE_VERSION = "contact-gate-v1";

const KPS_OUTWARD = /^(W\d{1,2}[A-Z]?|SW3|SW5|SW7|SW10)$/;

const JUNK_NAMES = new Set([
  "test", "testing", "asdf", "qwerty", "na", "n/a", "none", "no", "nope", "name", "anon",
  "anonymous", "unknown", "xxx", "abc", "aaa", "me", "customer", "user", "hello", "hi"
]);

export function validateName(raw) {
  const name = String(raw || "").replace(/\s+/g, " ").trim().slice(0, 80);
  const letters = name.replace(/[^A-Za-zÀ-ɏ]/g, "");
  if (letters.length < 2) return { ok: false, error: "Please enter your name." };
  if (!/^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ .'\-]*$/.test(name)) return { ok: false, error: "Please enter your name using letters only." };
  if (JUNK_NAMES.has(name.toLowerCase())) return { ok: false, error: "Please enter your real name so we know who to ask for." };
  if (/^(.)\1+$/i.test(letters)) return { ok: false, error: "Please enter your real name so we know who to ask for." };
  return { ok: true, value: name.replace(/\b([a-z])/g, (m) => m.toUpperCase()) };
}

export function validatePhone(raw) {
  let digits = String(raw || "").replace(/[\s\-().]/g, "");
  if (digits.startsWith("+44")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("0044")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("44") && digits.length === 12) digits = "0" + digits.slice(2);
  digits = digits.replace(/^0\(0\)/, "0");
  const bad = { ok: false, error: "Please enter a real UK mobile or landline number, e.g. 07712 345678." };
  if (!/^0\d{10}$/.test(digits)) return bad;
  // Mobiles (07, not 070 personal numbers or 076 pagers except Isle of Man 07624),
  // geographic landlines (01, 02) and 03 numbers.
  const mobile = /^07[1-57-9]\d{8}$/.test(digits) || /^07624\d{6}$/.test(digits);
  const landline = /^0[123]\d{9}$/.test(digits);
  if (!mobile && !landline) return bad;
  const rest = digits.slice(1);
  if (/^(\d)\1+$/.test(rest.slice(1))) return bad;               // 07777777777, 07000000000
  if (/(0123456789|1234567890|9876543210|123456789|987654321)/.test(digits)) return bad;
  if (/(\d)\1{6,}/.test(rest)) return bad;                        // seven or more of the same digit in a row
  // Ofcom numbers reserved for TV/drama (never real).
  if (/^07700900\d{3}$/.test(digits) || /^02079460\d{3}$/.test(digits) || /^01914980\d{3}$/.test(digits)
    || /^01134960\d{3}$/.test(digits) || /^01144960\d{3}$/.test(digits) || /^01154960\d{3}$/.test(digits)
    || /^01164960\d{3}$/.test(digits) || /^01174960\d{3}$/.test(digits) || /^01184960\d{3}$/.test(digits)
    || /^01214960\d{3}$/.test(digits) || /^01314960\d{3}$/.test(digits) || /^01414960\d{3}$/.test(digits)
    || /^01514960\d{3}$/.test(digits) || /^01614960\d{3}$/.test(digits) || /^02890180\d{3}$/.test(digits)
    || /^02920180\d{3}$/.test(digits) || /^01632960\d{3}$/.test(digits)) return bad;
  const pretty = digits.startsWith("02")
    ? `${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`
    : `${digits.slice(0, 5)} ${digits.slice(5)}`;
  return { ok: true, value: digits, pretty, type: mobile ? "mobile" : "landline" };
}

export function normalisePostcode(raw) {
  const compact = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(compact)) return null;
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

export function isKpsArea(postcode) {
  const outward = String(postcode || "").split(" ")[0];
  return KPS_OUTWARD.test(outward);
}

// Checks the postcode exists using the free postcodes.io service (Royal Mail / ONS data).
// If that service is down or slow, a correctly formatted postcode is accepted so that
// real customers are never locked out.
export async function postcodeExists(postcode, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetchImpl(`https://api.postcodes.io/postcodes/${encodeURIComponent(postcode.replace(" ", ""))}/validate`, { signal: controller.signal });
    if (!res.ok) return { checked: false, exists: true };
    const data = await res.json().catch(() => null);
    if (!data || typeof data.result !== "boolean") return { checked: false, exists: true };
    if (data.result) return { checked: true, exists: true };
    // Not a current postcode — check it isn't a recently terminated one before rejecting.
    const t = await fetchImpl(`https://api.postcodes.io/terminated_postcodes/${encodeURIComponent(postcode.replace(" ", ""))}`, { signal: controller.signal }).catch(() => null);
    if (t && t.ok) return { checked: true, exists: true };
    return { checked: true, exists: false };
  } catch {
    return { checked: false, exists: true };
  } finally {
    clearTimeout(timer);
  }
}

export async function validateContact(body, fetchImpl = fetch) {
  const errors = {};
  const name = validateName(body?.name);
  if (!name.ok) errors.name = name.error;
  const phone = validatePhone(body?.phone);
  if (!phone.ok) errors.phone = phone.error;
  const postcode = normalisePostcode(body?.postcode);
  let postcodeCheck = { checked: false, exists: true };
  if (!postcode) errors.postcode = "Please enter your full postcode, e.g. W14 9JH.";
  else {
    postcodeCheck = await postcodeExists(postcode, fetchImpl);
    if (!postcodeCheck.exists) errors.postcode = "That postcode doesn’t exist. Please check it and try again.";
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    name: name.value,
    phone: phone.value,
    phonePretty: phone.pretty,
    phoneType: phone.type,
    postcode,
    postcodeChecked: postcodeCheck.checked,
    inArea: isKpsArea(postcode)
  };
}

// ---- storage ----

let tablesReady = false;
async function ensureTables(env) {
  if (!env?.DB) return false;
  if (tablesReady) return true;
  try {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS ken_contacts (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        postcode TEXT NOT NULL,
        in_area INTEGER NOT NULL DEFAULT 0,
        postcode_checked INTEGER NOT NULL DEFAULT 0,
        job TEXT,
        estimate_text TEXT,
        page TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_ken_contacts_session ON ken_contacts(session_id)"),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS ken_pending_estimates (
        session_id TEXT PRIMARY KEY,
        estimate_json TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`)
    ]);
    tablesReady = true;
    return true;
  } catch (error) {
    console.error("Contact gate table setup failed", error);
    return false;
  }
}

export async function findContact(env, sessionId) {
  if (!sessionId || !(await ensureTables(env))) return null;
  try {
    return await env.DB.prepare("SELECT id,name,phone,postcode FROM ken_contacts WHERE session_id=? ORDER BY created_at DESC LIMIT 1").bind(sessionId).first();
  } catch (error) {
    console.error("Contact lookup failed", error);
    return null;
  }
}

async function savePendingEstimate(env, sessionId, estimate) {
  if (!sessionId || !(await ensureTables(env))) return false;
  try {
    await env.DB.prepare(`INSERT INTO ken_pending_estimates (session_id,estimate_json,updated_at) VALUES (?,?,CURRENT_TIMESTAMP)
      ON CONFLICT(session_id) DO UPDATE SET estimate_json=excluded.estimate_json, updated_at=CURRENT_TIMESTAMP`)
      .bind(sessionId, JSON.stringify(estimate)).run();
    return true;
  } catch (error) {
    console.error("Pending estimate save failed", error);
    return false;
  }
}

async function loadPendingEstimate(env, sessionId) {
  if (!sessionId || !(await ensureTables(env))) return null;
  try {
    const row = await env.DB.prepare("SELECT estimate_json FROM ken_pending_estimates WHERE session_id=?").bind(sessionId).first();
    return row ? JSON.parse(row.estimate_json) : null;
  } catch {
    return null;
  }
}

// ---- reply text ----

const PRICE = /£\s?\d/;
export const GATE_PROMPT = "Your estimate is ready. Enter your name, phone number and postcode below to see it.";

export function maskPrices(reply) {
  const text = String(reply || "");
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const kept = sentences.filter((s) => !PRICE.test(s) && !/confirmed on arrival/i.test(s));
  const base = kept.join("").trim();
  return base ? `${base} ${GATE_PROMPT}` : GATE_PROMPT;
}

export function estimateText(estimate) {
  if (!estimate) return "";
  if (estimate.mode === "diagnosis") return `${estimate.jobName || "Diagnosis"} — £75 attendance & diagnosis`;
  return `${estimate.jobName || "Estimate"} — £${estimate.min}–£${estimate.max}`;
}

// Applied to every /api/ken response. If the reply carries a price and this chat
// has not given contact details yet, the price is held back and the form is requested.
export async function applyContactGate(payload, env, sessionId) {
  if (!payload || typeof payload !== "object") return payload;
  if (!env?.DB || !sessionId) return payload; // no database (smoke tests): leave untouched
  const hasEstimate = Boolean(payload.estimate);
  const mentionsPrice = PRICE.test(String(payload.reply || ""));
  if (!hasEstimate && !mentionsPrice) return payload;

  const contact = await findContact(env, sessionId);
  if (contact) {
    payload.contactGiven = true;
    return payload;
  }

  if (hasEstimate) {
    const saved = await savePendingEstimate(env, sessionId, payload.estimate);
    if (!saved) return payload; // never lose the price because of a database fault
  }
  payload.reply = maskPrices(payload.reply);
  if (hasEstimate) {
    payload.estimate = null;
    payload.showEstimateNow = false;
    payload.contactRequired = true;
  }
  payload.contactGate = CONTACT_GATE_VERSION;
  return payload;
}

// ---- /api/ken-contact ----

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" }
  });
}

function uid() {
  return `contact_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function jobSummary(body, estimate) {
  const fromEstimate = estimate?.summary || estimate?.jobName || "";
  const said = Array.isArray(body?.conversation)
    ? body.conversation.filter((m) => m && m.role === "user").map((m) => String(m.content || "").trim()).filter(Boolean).slice(0, 6).join(" / ")
    : "";
  return [fromEstimate, said ? `Customer said: ${said}` : ""].filter(Boolean).join(" — ").slice(0, 1500);
}

async function emailOwner(env, lead) {
  if (!env.RESEND_API_KEY || !env.OWNER_EMAIL) return;
  const rows = [
    ["Name", lead.name], ["Phone", lead.phonePretty], ["Postcode", `${lead.postcode}${lead.inArea ? "" : " (outside KPS area)"}`],
    ["Estimate shown", lead.estimateText || "—"], ["Job", lead.job || "—"], ["Page", lead.page || "—"]
  ];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: env.NOTIFICATION_FROM_EMAIL || "Ken Alerts <onboarding@resend.dev>",
      to: [env.OWNER_EMAIL],
      subject: `New estimator lead: ${lead.name}, ${lead.phonePretty}, ${lead.postcode}`,
      text: rows.map(([k, v]) => `${k}: ${v}`).join("\n"),
      html: `<table style="font-family:Arial,sans-serif;border-collapse:collapse">${rows.map(([k, v]) => `<tr><th style="text-align:left;padding:8px;background:#f6f1e9">${esc(k)}</th><td style="padding:8px">${esc(v)}</td></tr>`).join("")}</table>`
    })
  }).catch((error) => console.error("Lead email failed", error));
}

export async function handleContact(request, env, context, { report } = {}) {
  const body = await request.json().catch(() => null);
  const sessionId = String(body?.sessionId || "").slice(0, 100);
  if (!sessionId) return json({ error: "Please refresh the page and try again." }, 400);

  const result = await validateContact(body);
  if (!result.ok) return json({ error: Object.values(result.errors)[0], errors: result.errors }, 400);

  const estimate = (await loadPendingEstimate(env, sessionId)) || null;
  const lead = {
    id: uid(),
    sessionId,
    name: result.name,
    phone: result.phone,
    phonePretty: result.phonePretty,
    postcode: result.postcode,
    inArea: result.inArea,
    job: jobSummary(body, estimate),
    estimateText: estimateText(estimate),
    page: String(body?.page || "").slice(0, 200)
  };

  if (await ensureTables(env)) {
    try {
      await env.DB.prepare(`INSERT INTO ken_contacts (id,session_id,name,phone,postcode,in_area,postcode_checked,job,estimate_text,page)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(lead.id, sessionId, lead.name, lead.phone, lead.postcode, lead.inArea ? 1 : 0,
        result.postcodeChecked ? 1 : 0, lead.job || null, lead.estimateText || null, lead.page || null).run();
    } catch (error) {
      console.error("Contact save failed", error);
    }
  }

  const background = Promise.allSettled([
    report ? report({
      type: "lead",
      leadId: lead.id,
      sessionId,
      name: lead.name,
      phone: lead.phonePretty,
      postcode: lead.inArea ? lead.postcode : `${lead.postcode} (outside KPS area)`,
      source: "estimator",
      job: lead.job,
      estimate: lead.estimateText
    }) : null,
    emailOwner(env, lead)
  ]);
  if (context && typeof context.waitUntil === "function") context.waitUntil(background);

  return json({
    ok: true,
    contactId: lead.id,
    contact: { name: lead.name, phone: lead.phonePretty, postcode: lead.postcode },
    estimate
  });
}

import test from "node:test";
import assert from "node:assert/strict";

import {
  validateName, validatePhone, normalisePostcode, isKpsArea, maskPrices,
  validateContact, applyContactGate, handleContact, GATE_PROMPT
} from "../contact-gate.js";

// Minimal in-memory stand-in for Cloudflare D1.
function fakeDB() {
  const contacts = [];
  const pending = new Map();
  const stmt = (sql) => ({
    _args: [],
    bind(...args) { this._args = args; return this; },
    async run() {
      if (sql.startsWith("INSERT INTO ken_contacts")) {
        const [id, session_id, name, phone, postcode] = this._args;
        contacts.push({ id, session_id, name, phone, postcode });
      } else if (sql.startsWith("INSERT INTO ken_pending_estimates")) {
        pending.set(this._args[0], this._args[1]);
      }
      return {};
    },
    async first() {
      if (sql.startsWith("SELECT id,name,phone,postcode FROM ken_contacts")) {
        return contacts.filter((c) => c.session_id === this._args[0]).at(-1) || null;
      }
      if (sql.startsWith("SELECT estimate_json")) {
        const v = pending.get(this._args[0]);
        return v ? { estimate_json: v } : null;
      }
      return null;
    }
  });
  return { contacts, pending, prepare: stmt, async batch() { return []; } };
}

const postcodesOk = async (url) => String(url).includes("terminated")
  ? { ok: false, json: async () => ({}) }
  : { ok: true, json: async () => ({ result: !String(url).includes("ZZ") }) };
const postcodesDown = async () => { throw new Error("offline"); };

test("phone numbers: real UK numbers pass, fakes fail", () => {
  for (const good of ["07712 345678", "+44 7712 345678", "0044 7712 345678", "020 7371 3333", "(020) 7603 1234", "01895 123456", "0333 123 4567"]) {
    assert.equal(validatePhone(good).ok, true, good);
  }
  for (const bad of ["", "12345", "07000000000", "07777777777", "07123456789", "0712345678", "07700 900123",
    "020 7946 0123", "07012 345678", "0800 123 4567", "077123456789", "abc"]) {
    assert.equal(validatePhone(bad).ok, false, bad);
  }
  assert.equal(validatePhone("+447712345678").value, "07712345678");
  assert.equal(validatePhone("02073713333").pretty, "020 7371 3333");
});

test("names: real names pass, junk fails", () => {
  for (const good of ["John", "Mary-Jane O'Neil", "jo smith", "Zoë"]) assert.equal(validateName(good).ok, true, good);
  for (const bad of ["", "a", "test", "asdf", "xxx", "123", "aaaa", "na"]) assert.equal(validateName(bad).ok, false, bad);
  assert.equal(validateName("jo smith").value, "Jo Smith");
});

test("postcodes: format and KPS area", () => {
  assert.equal(normalisePostcode("w149jh"), "W14 9JH");
  assert.equal(normalisePostcode("sw10 0aa"), "SW10 0AA");
  assert.equal(normalisePostcode("W14"), null);
  assert.equal(normalisePostcode("abc"), null);
  assert.equal(isKpsArea("W14 9JH"), true);
  assert.equal(isKpsArea("SW5 9QJ"), true);
  assert.equal(isKpsArea("SW6 1AA"), false);
});

test("postcode must exist when the lookup works, and is accepted on format when it is down", async () => {
  const fake = await validateContact({ name: "John", phone: "07712345678", postcode: "ZZ1 1ZZ" }, postcodesOk);
  assert.equal(fake.ok, false);
  assert.ok(fake.errors.postcode);
  const real = await validateContact({ name: "John", phone: "07712345678", postcode: "w14 9jh" }, postcodesOk);
  assert.equal(real.ok, true);
  assert.equal(real.inArea, true);
  const offline = await validateContact({ name: "John", phone: "07712345678", postcode: "W14 9JH" }, postcodesDown);
  assert.equal(offline.ok, true);
});

test("price sentences are removed from the reply until contact is given", () => {
  const masked = maskPrices("Your current estimate is £110–£300. The exact fault, access and required parts are confirmed on arrival.");
  assert.equal(masked, GATE_PROMPT);
  assert.ok(!/£/.test(masked));
  const kept = maskPrices("That points to a leaking bath waste. Your current estimate is £145–£320; the exact fitting and any hidden damage are confirmed on arrival.");
  assert.ok(kept.startsWith("That points to a leaking bath waste."));
  assert.ok(!/£/.test(kept));
});

test("gate hides the estimate, then the contact form releases it", async () => {
  const env = { DB: fakeDB() };
  const estimate = { estimateId: "est_1", jobName: "Leak around bath / under bath", min: 110, max: 300, mode: "estimate" };
  const gated = await applyContactGate({ sessionId: "session_1", reply: "Your current estimate is £110–£300. The exact fault, access and required parts are confirmed on arrival.", estimate, showEstimateNow: true }, env, "session_1");
  assert.equal(gated.estimate, null);
  assert.equal(gated.contactRequired, true);
  assert.ok(!/£/.test(gated.reply));

  const reported = [];
  const bad = await handleContact(new Request("https://x/api/ken-contact", { method: "POST", body: JSON.stringify({ sessionId: "session_1", name: "test", phone: "07000000000", postcode: "W14" }) }), env, null, { report: async (p) => reported.push(p) });
  assert.equal(bad.status, 400);
  const badBody = await bad.json();
  assert.ok(badBody.errors.name && badBody.errors.phone && badBody.errors.postcode);
  assert.equal(reported.length, 0);

  const realFetch = globalThis.fetch;
  globalThis.fetch = postcodesOk;
  try {
    const good = await handleContact(new Request("https://x/api/ken-contact", { method: "POST", body: JSON.stringify({ sessionId: "session_1", name: "jane doe", phone: "07712 345678", postcode: "w14 9jh", conversation: [{ role: "user", content: "suspected leak under the bath" }] }) }), env, null, { report: async (p) => reported.push(p) });
    assert.equal(good.status, 200);
    const body = await good.json();
    assert.equal(body.estimate.min, 110);
    assert.equal(body.contact.name, "Jane Doe");
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(reported.length, 1);
  assert.equal(reported[0].type, "lead");
  assert.equal(reported[0].phone, "07712 345678");
  assert.match(reported[0].job, /leak under the bath/);

  // Once contact is given, later estimates show straight away.
  const after = await applyContactGate({ sessionId: "session_1", reply: "Your current estimate is £110–£300.", estimate, showEstimateNow: true }, env, "session_1");
  assert.equal(after.estimate.min, 110);
  assert.equal(after.contactGiven, true);
});

test("no database (smoke test) leaves the reply untouched", async () => {
  const payload = { reply: "Your current estimate is £95–£190.", estimate: { min: 95, max: 190 } };
  const out = await applyContactGate({ ...payload }, {}, "session_x");
  assert.equal(out.estimate.min, 95);
});

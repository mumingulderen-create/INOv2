// Tests voor het Telegram-klussenbord. Telegram, Brevo, Turnstile en de Durable
// Object-opslag worden nagebootst; er gaat niets het internet op.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { Klussenbord, pasToe, buitenNacht, herinnerTijden } from "../src/klussenbord.js";
import { kaartTekst, samenstellen, lichaamUit, telE164 } from "../src/telegram.js";
import { naamVan, tekst } from "../src/tg.js";

const CHAT = -1001234567890;
const GEHEIM = "webhook-geheim_123";
const ALI = { id: 111, is_bot: false, first_name: "Ali", last_name: "Yilmaz" };
const MO = { id: 222, is_bot: false, first_name: "Mo" };
const SAM = { id: 333, is_bot: false, first_name: "Sam" };
const BAAS = { id: 999, is_bot: false, first_name: "Mumin" };     // maker van de groep
const ADMIN = { id: 444, is_bot: false, first_name: "Admin" };    // beheerder, geen eigenaar

// ---- nagebootste Durable Object-opslag (zoals ctx.storage) ----
class Opslag {
  constructor() { this.m = new Map(); this.alarmOp = null; }
  async get(k) { await null; return this.m.has(k) ? structuredClone(this.m.get(k)) : undefined; }
  async put(k, v) { await null; this.m.set(k, structuredClone(v)); }
  async delete(k) { await null; return this.m.delete(k); }
  async list({ prefix = "" } = {}) {
    await null;
    return new Map([...this.m].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, structuredClone(v)]));
  }
  async setAlarm(t) { this.alarmOp = t; }
  async getAlarm() { return this.alarmOp; }
  async deleteAlarm() { this.alarmOp = null; }
}

let tgCalls, brevo, bord, opslag, berichtNr, tgFout, env;

function maakEnv(extra = {}) {
  return {
    ALLOWED_ORIGINS: "https://ino-elektra.nl",
    TURNSTILE_HOSTNAMES: "ino-elektra.nl",
    TURNSTILE_SECRET_KEY: "geheim",
    BREVO_API_KEY: "sleutel",
    MAIL_TO: "info@ino-elektra.nl",
    MAIL_FROM: "formulier@ino-elektra.nl",
    BEVESTIGING_KLANT: "false",
    TELEGRAM_BOT_TOKEN: "123:ABC",
    TELEGRAM_CHAT_ID: String(CHAT),
    TELEGRAM_WEBHOOK_SECRET: GEHEIM,
    // Zoals Cloudflare: get() geeft een "stub"; RPC kopieert argumenten en antwoorden.
    KLUSSEN: {
      idFromName: (n) => n,
      get: () => new Proxy(bord, {
        get: (t, p) => (typeof t[p] === "function" ? async (...a) => structuredClone(await t[p](...structuredClone(a))) : t[p]),
      }),
    },
    ...extra,
  };
}

beforeEach(() => {
  tgCalls = []; brevo = []; berichtNr = 500; tgFout = null;
  opslag = new Opslag();
  env = maakEnv();
  bord = new Klussenbord({ storage: opslag }, env);
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("siteverify")) return Response.json({ success: true, hostname: "ino-elektra.nl", action: init.body.get("response") });
    if (u.includes("brevo")) { brevo.push(JSON.parse(init.body)); return new Response("{}", { status: 201 }); }
    if (u.startsWith("https://api.telegram.org/bot123:ABC/")) {
      const methode = u.split("/").pop();
      const data = init.body instanceof FormData ? init.body : JSON.parse(init.body);
      tgCalls.push({ methode, data });
      if (tgFout && tgFout(methode)) return Response.json({ ok: false, error_code: 500, description: "Internal" }, { status: 500 });
      if (methode === "sendMessage") return Response.json({ ok: true, result: { message_id: ++berichtNr, chat: { id: Number(data.chat_id) } } });
      if (methode === "getChatMember") {
        const status = data.user_id === BAAS.id ? "creator" : data.user_id === ADMIN.id ? "administrator" : "member";
        return Response.json({ ok: true, result: { status } });
      }
      return Response.json({ ok: true, result: true });
    }
    throw new Error("onverwachte fetch " + u);
  };
});

const calls = (m) => tgCalls.filter((c) => c.methode === m);
const ctx = () => { const p = []; return { waitUntil: (x) => p.push(x), klaar: () => Promise.all(p) }; };

async function stuurFormulier(type, velden, extra = {}) {
  const fd = new FormData();
  fd.set("formulier", type);
  fd.set("cf-turnstile-response", type);
  for (const [k, v] of Object.entries(velden)) fd.set(k, v);
  for (const [k, v] of Object.entries(extra)) for (const x of [].concat(v)) fd.append(k, x);
  const req = new Request("https://api.ino-elektra.nl/api/form", { method: "POST", body: fd, headers: { Origin: "https://ino-elektra.nl", "CF-Connecting-IP": "203.0.113.9" } });
  const c = ctx();
  const r = await worker.fetch(req, env, c);
  await c.klaar();
  return r;
}

const OFFERTE = { name: "Jan de Vries", phone: "06 12345678", email: "jan@example.nl", message: "Groepenkast vervangen,\nnu nog stoppen.", akkoord: "ja", service: "Meterkast vernieuwen", termijn: "Binnen 2 weken", postcode: "3561 AB", number: "12" };
const SPOED = { name: "Piet", phone: "+31612345678", message: "Aardlek springt eruit" };
const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9]);

// De laatst verstuurde of bewerkte kaart, zoals Telegram hem teruggeeft bij een knop.
function kaartBericht() {
  const laatste = [...tgCalls].reverse().find((c) => (c.methode === "sendMessage" && c.data.reply_markup) || c.methode === "editMessageText");
  return { message_id: laatste.data.message_id || 501, chat: { id: CHAT, type: "supergroup" }, text: laatste.data.text, entities: laatste.data.entities };
}
const kaartKnoppen = () => [...tgCalls].reverse().find((c) => c.data.reply_markup).data.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);

let cqNr = 0;
function druk(van, data, bericht = kaartBericht()) {
  return webhook({ update_id: 1, callback_query: { id: String(++cqNr), from: van, data, message: bericht, chat_instance: "x" } });
}
function webhook(update, geheim = GEHEIM) {
  return worker.fetch(new Request("https://api.ino-elektra.nl/api/telegram", {
    method: "POST", body: JSON.stringify(update),
    headers: { "content-type": "application/json", ...(geheim ? { "X-Telegram-Bot-Api-Secret-Token": geheim } : {}) },
  }), env, ctx());
}
const laatsteAntwoord = () => calls("answerCallbackQuery").at(-1).data;
const klus = (id) => opslag.get(`klus:${String(id).padStart(6, "0")}`);
const groepsberichten = () => calls("sendMessage").filter((c) => !c.data.reply_markup);

// ---------------------------------------------------------------- nieuwe aanvraag
test("offerte -> mail én korte kaart met alle gegevens, één knop, foto zonder onderschrift", async () => {
  const r = await stuurFormulier("offerte", OFFERTE, { photos: new File([jpeg()], "a.jpg", { type: "image/jpeg" }) });
  assert.equal(r.status, 200);
  assert.equal(brevo.length, 1, "mail blijft gewoon gaan");
  const [kaart] = calls("sendMessage");
  assert.equal(kaart.data.chat_id, String(CHAT));
  assert.equal(kaart.data.text, [
    "📝 OFFERTE #1 · Jan de Vries",
    "📞 +31612345678 · jan@example.nl",
    "📍 3561 AB 12 · 🔧 Meterkast vernieuwen · Binnen 2 weken",
    "Groepenkast vervangen,\nnu nog stoppen.",
    "",
    "🟢 Nog vrij",
  ].join("\n"));
  assert.ok(!("parse_mode" in kaart.data), "geen HTML/Markdown: klantinvoer kan geen opmaak worden");
  assert.deepEqual(kaart.data.entities, [{ type: "bold", offset: 0, length: "📝 OFFERTE #1 · Jan de Vries".length }]);
  assert.deepEqual(kaartKnoppen(), ["pak:1"]);
  const [foto] = calls("sendPhoto");
  assert.equal(JSON.parse(foto.data.get("reply_parameters")).message_id, 501);
  assert.equal(foto.data.get("caption"), null, "geen extra tekst bij de foto");
  const k = await klus(1);
  assert.equal(k.bericht, 501); assert.equal(k.chat, CHAT); assert.equal(k.status, "open");
  assert.ok(!JSON.stringify(k).includes("Jan"), "bord bewaart geen klantgegevens");
  assert.equal(calls("sendMessage").length, 1, "één bericht per aanvraag");
});

test("meerdere foto's -> één album zonder onderschrift", async () => {
  const f = () => new File([jpeg()], "x.jpg", { type: "image/jpeg" });
  await stuurFormulier("offerte", OFFERTE, { photos: [f(), f()] });
  const [album] = calls("sendMediaGroup");
  assert.deepEqual(JSON.parse(album.data.get("media")), [{ type: "photo", media: "attach://f0" }, { type: "photo", media: "attach://f1" }]);
  assert.ok(album.data.get("f1") instanceof Blob);
});

test("spoed en afspraak: korte kaart; Engelse aanvraag krijgt 🇬🇧", async () => {
  await stuurFormulier("spoed", { ...SPOED, taal: "en" });
  assert.equal(calls("sendMessage")[0].data.text, "🚨 SPOED #1 · Piet · 🇬🇧 Engels\n📞 +31612345678\nAardlek springt eruit\n\n🟢 Nog vrij");
  const t = kaartTekst("afspraak", { naam: "Sara", telefoon: "0612345678", datum: "2026-12-03", tijd: "10:00 – 12:00" }, "nl", 2);
  assert.equal(t, "📆 AFSPRAAK #2 · do 3 dec, 10:00 – 12:00 · Sara\n📞 +31612345678");
});

test("lang bericht wordt in de groep ingekort (rest staat in de mail)", () => {
  const t = kaartTekst("offerte", { naam: "Jan", telefoon: "0612345678", email: "j@x.nl", bericht: "a".repeat(3000) }, "nl", 1);
  assert.ok(t.length < 1200);
  assert.ok(t.endsWith("… (rest in de mail)"));
});

test("zonder Telegram-instellingen gebeurt er niets met Telegram", async () => {
  env = maakEnv({ TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "" });
  const r = await stuurFormulier("spoed", SPOED);
  assert.equal(r.status, 200); assert.equal(brevo.length, 1); assert.equal(tgCalls.length, 0);
});

test("Telegram stuk -> klant krijgt gewoon 200, mail is verstuurd, geen half klusnummer", async () => {
  tgFout = (m) => m === "sendMessage";
  const r = await stuurFormulier("spoed", SPOED);
  assert.equal(r.status, 200); assert.equal(brevo.length, 1);
  assert.equal(await klus(1), undefined, "mislukte kaart wordt van het bord gehaald");
});

test("bord niet bereikbaar -> kaart komt toch (zonder knop); knop geeft nette melding", async () => {
  const kapot = { idFromName: (n) => n, get: () => ({ nieuw: async () => { throw new Error("weg"); }, actie: async () => { throw new Error("weg"); } }) };
  env = maakEnv({ KLUSSEN: kapot });
  await stuurFormulier("spoed", SPOED);
  const [kaart] = calls("sendMessage");
  assert.equal(kaart.data.text, "🚨 SPOED · Piet\n📞 +31612345678\nAardlek springt eruit");
  assert.ok(!kaart.data.reply_markup);
  await druk(ALI, "pak:1", { message_id: 501, chat: { id: CHAT, type: "supergroup" }, text: kaart.data.text });
  assert.match(laatsteAntwoord().text, /Er ging iets mis/);
});

test("mail mislukt -> geen kaart in de groep (geen dubbele bij opnieuw proberen)", async () => {
  globalThis.fetch = ((orig) => async (url, init) => (String(url).includes("brevo") ? new Response("{}", { status: 500 }) : orig(url, init)))(globalThis.fetch);
  const r = await stuurFormulier("spoed", SPOED);
  assert.equal(r.status, 502); assert.equal(tgCalls.length, 0);
});

// ---------------------------------------------------------------- webhook-beveiliging
test("webhook: zonder of met verkeerd geheim -> 401, GET -> 405", async () => {
  assert.equal((await webhook({ update_id: 1 }, null)).status, 401);
  assert.equal((await webhook({ update_id: 1 }, "fout")).status, 401);
  assert.equal((await worker.fetch(new Request("https://api.ino-elektra.nl/api/telegram"), env, ctx())).status, 405);
  env = maakEnv({ TELEGRAM_WEBHOOK_SECRET: "" });
  assert.equal((await webhook({ update_id: 1 }, "")).status, 401, "geen geheim ingesteld = alles weigeren");
});

test("knop uit een andere chat, oude knoppen of rare data -> geweigerd, niets veranderd", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1", { ...kaartBericht(), chat: { id: -100999, type: "supergroup" } });
  assert.match(laatsteAntwoord().text, /werkt hier niet/);
  for (const data of ["pak:1;drop", "help:1", "aan:1:222"]) {
    await druk(ALI, data);
    assert.match(laatsteAntwoord().text, /werkt hier niet/, data);
  }
  assert.equal((await klus(1)).status, "open");
  assert.equal(calls("editMessageText").length, 0);
});

// ---------------------------------------------------------------- wie het eerst pakt
test("wie het eerst drukt heeft de klus; de tweede krijgt 'Te laat'", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  assert.match(laatsteAntwoord().text, /van jou/);
  const edit = calls("editMessageText").at(-1).data;
  assert.equal(edit.message_id, 501);
  assert.equal(edit.text, "🚨 SPOED #1 · Piet\n📞 +31612345678\nAardlek springt eruit\n\n🙋 Opgepakt door Ali Y.");
  assert.deepEqual(kaartKnoppen(), ["heropen:1"]);
  await druk(MO, "pak:1");
  assert.match(laatsteAntwoord().text, /Te laat: Ali Y\. heeft deze klus al/);
  assert.equal(laatsteAntwoord().show_alert, true);
  assert.equal((await klus(1)).uitvoerder.id, ALI.id);
  assert.equal(groepsberichten().length, 0, "oppakken zet geen extra bericht in de groep");
});

test("tegelijk drukken: precies één persoon krijgt de klus", async () => {
  await stuurFormulier("spoed", SPOED);
  const b = kaartBericht();
  await Promise.all([druk(ALI, "pak:1", b), druk(MO, "pak:1", b), druk(SAM, "pak:1", b)]);
  const antwoorden = calls("answerCallbackQuery").map((c) => c.data.text);
  assert.equal(antwoorden.filter((t) => /van jou/.test(t)).length, 1);
  assert.equal(antwoorden.filter((t) => /Te laat/.test(t)).length, 2);
});

test("heropenen: anderen en groepsbeheerders mogen niet, wie de klus heeft wel", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  await druk(MO, "heropen:1");
  assert.match(laatsteAntwoord().text, /Alleen Ali Y\. of de eigenaar kan deze klus heropenen/);
  await druk(ADMIN, "heropen:1");
  assert.match(laatsteAntwoord().text, /Alleen Ali Y\. of de eigenaar/, "beheerder is geen eigenaar");
  assert.equal((await klus(1)).uitvoerder.id, ALI.id);
  await druk(ALI, "heropen:1");
  const k = await klus(1);
  assert.equal(k.status, "open"); assert.equal(k.uitvoerder, null);
  assert.ok(kaartBericht().text.endsWith("\n\n🟢 Nog vrij"));
  assert.deepEqual(kaartKnoppen(), ["pak:1"]);
  const [melding] = groepsberichten();
  assert.equal(melding.data.text, "↩️ Spoed #1 is weer vrij.");
  assert.equal(melding.data.reply_parameters.message_id, 501);
  assert.equal(k.herinner.length, 1, "spoed: herinnering staat weer aan");
});

test("de eigenaar (maker van de groep) mag heropenen", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  await druk(BAAS, "heropen:1");
  assert.equal((await klus(1)).status, "open");
  await druk(MO, "pak:1");
  assert.equal((await klus(1)).uitvoerder.id, MO.id);
});

test("TELEGRAM_EIGENAAR: eigenaar die de groep niet zelf maakte", async () => {
  env = maakEnv({ TELEGRAM_EIGENAAR: String(ADMIN.id) });
  bord.env = env;
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  await druk(ADMIN, "heropen:1");
  assert.equal((await klus(1)).status, "open");
});

test("oude kaart zonder tekst: alleen knop bijwerken + één regel status", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1", { message_id: 501, chat: { id: CHAT, type: "supergroup" }, date: 0 });
  assert.equal(calls("editMessageText").length, 0);
  assert.equal(calls("editMessageReplyMarkup").length, 1);
  assert.equal(groepsberichten().at(-1).data.text, "#1 · 🙋 Opgepakt door Ali Y.");
});

// ---------------------------------------------------------------- herinneringen
test("spoed die niemand pakt -> één korte herinnering na 10 minuten", async () => {
  const t0 = Date.UTC(2026, 11, 2, 13, 0);
  bord.nu = () => t0;
  await stuurFormulier("spoed", SPOED);
  assert.equal(opslag.alarmOp, t0 + 10 * 6e4);
  bord.nu = () => t0 + 11 * 6e4;
  await bord.alarm();
  const h = groepsberichten().at(-1).data;
  assert.equal(h.text, "⏰ Spoed #1 is nog niet opgepakt.");
  assert.equal(h.reply_parameters.message_id, 501);
  bord.nu = () => t0 + 90 * 6e4;
  await bord.alarm();
  assert.equal(groepsberichten().length, 1, "daarna geen herinneringen meer");
});

test("klus gepakt vóór de herinnering -> geen herinnering", async () => {
  const t0 = Date.UTC(2026, 11, 2, 13, 0);
  bord.nu = () => t0;
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  bord.nu = () => t0 + 40 * 6e4;
  await bord.alarm();
  assert.equal(groepsberichten().length, 0);
});

test("offerte en afspraak: standaard geen herinnering; instelbaar, niet 's nachts", async () => {
  await stuurFormulier("offerte", OFFERTE);
  assert.deepEqual((await klus(1)).herinner, []);
  const avond = Date.UTC(2026, 11, 2, 22, 0); // 23:00 in Nederland (wintertijd)
  const [t] = herinnerTijden({ TELEGRAM_HERINNERING_OVERIG: "240" }, "offerte", avond);
  const uur = new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" }).format(t);
  assert.equal(uur, "08:00");
  const middag = Date.UTC(2026, 11, 2, 11, 0);
  assert.equal(buitenNacht(middag + 4 * 36e5), middag + 4 * 36e5);
  assert.deepEqual(herinnerTijden({ TELEGRAM_HERINNERING_SPOED: "" }, "spoed", 0), [], "leeg = geen herinnering");
});

test("opruimen: klussen na 35 dagen van het bord (groep verwijdert na een maand)", async () => {
  const t0 = Date.UTC(2026, 0, 1);
  bord.nu = () => t0;
  await stuurFormulier("spoed", SPOED);
  bord.nu = () => t0 + 36 * 864e5;
  await bord.alarm();
  assert.equal(await klus(1), undefined);
  assert.equal(opslag.alarmOp, null);
});

// ---------------------------------------------------------------- opdrachten
test("/open toont klussen die nog vrij zijn, /mijn jouw klussen", async () => {
  await stuurFormulier("spoed", SPOED);
  await stuurFormulier("offerte", OFFERTE);
  await druk(ALI, "pak:1", { ...kaartBericht(), message_id: 501, text: calls("sendMessage")[0].data.text });
  await webhook({ update_id: 3, message: { message_id: 8, chat: { id: CHAT, type: "supergroup" }, from: MO, text: "/open@InoKlussenBot" } });
  const lijst = groepsberichten().at(-1).data;
  assert.match(lijst.text, /^Nog vrij \(1\)\n#2 📝 Offerte · /);
  assert.equal(lijst.entities.find((e) => e.type === "text_link").url, "https://t.me/c/1234567890/502");
  await webhook({ update_id: 4, message: { message_id: 9, chat: { id: CHAT, type: "supergroup" }, from: ALI, text: "/mijn" } });
  assert.match(groepsberichten().at(-1).data.text, /^Jouw klussen \(1\)\n#1 🚨 Spoed/);
  await webhook({ update_id: 5, message: { message_id: 10, chat: { id: CHAT, type: "supergroup" }, from: SAM, text: "/mijn" } });
  assert.equal(groepsberichten().at(-1).data.text, "Je hebt nu geen klussen.");
  await webhook({ update_id: 6, message: { message_id: 11, chat: { id: CHAT, type: "supergroup" }, from: SAM, text: "hallo allemaal" } });
  assert.equal(groepsberichten().at(-1).data.text, "Je hebt nu geen klussen.", "gewone berichten: bot zegt niets");
});

test("/id werkt ook vóór het instellen (om het chat-ID te vinden)", async () => {
  env = maakEnv({ TELEGRAM_CHAT_ID: "" });
  await webhook({ update_id: 6, message: { message_id: 1, chat: { id: -1005550001, type: "supergroup" }, from: BAAS, text: "/id" } });
  assert.equal(calls("sendMessage").at(-1).data.text, "Chat-ID: -1005550001 · jouw ID: 999");
});

test("bot in een andere groep gezet -> vertrekt meteen", async () => {
  await webhook({ update_id: 7, my_chat_member: { chat: { id: -100777, type: "supergroup" }, from: MO, new_chat_member: { status: "member", user: { id: 1, is_bot: true } } } });
  assert.deepEqual(calls("leaveChat").at(-1).data, { chat_id: -100777 });
  tgCalls = [];
  await webhook({ update_id: 8, message: { message_id: 1, chat: { id: -100777, type: "group" }, from: MO, text: "/open" } });
  assert.equal(calls("leaveChat").length, 1); assert.equal(calls("sendMessage").length, 0);
});

// ---------------------------------------------------------------- losse functies
test("kaart: na bewerken komt dezelfde tekst en opmaak terug", () => {
  const body = kaartTekst("offerte", { naam: "Jan", telefoon: "030 1234567", email: "j@x.nl", bericht: "regel 1\n\n🟢 klant typt dit zelf", klus: "Laadpaal", wijk: "Overvecht" }, "nl", 4);
  const k = { id: 4, status: "genomen", uitvoerder: { id: 1, naam: "Ali" } };
  const een = samenstellen(body, k);
  assert.equal(lichaamUit(een.text), body);
  assert.deepEqual(samenstellen(lichaamUit(een.text), { ...k, uitvoerder: null }).text, `${body}\n\n🟢 Nog vrij`);
  assert.ok(body.includes("📍 Overvecht · 🔧 Laadpaal"));
  assert.equal(lichaamUit("tekst zonder status"), null);
});

test("hulpjes: telefoon, naam en entity-posities met emoji", () => {
  assert.equal(telE164("06 12345678"), "+31612345678");
  assert.equal(telE164("0031 6 1234 5678"), "+31612345678");
  assert.equal(telE164("+44 7700 900123"), "+447700900123");
  assert.equal(telE164("12"), null);
  assert.equal(naamVan({ first_name: "Ali", last_name: "Yilmaz" }), "Ali Y.");
  assert.equal(naamVan({ first_name: "", username: "mo_elektra" }), "mo_elektra");
  assert.equal(naamVan({ first_name: "x".repeat(50) }).length, 32);
  assert.deepEqual(tekst(["🚨 ", { t: "vet", b: true }]).entities, [{ type: "bold", offset: 3, length: 3 }]);
});

test("pasToe: alleen pakken en heropenen", () => {
  const vrij = { id: 1, status: "open", uitvoerder: null };
  const a = pasToe(vrij, "pak", { id: 1, naam: "A" }).klus;
  assert.equal(pasToe(a, "pak", { id: 1, naam: "A" }).melding, "Deze klus heb je al.");
  assert.equal(pasToe(a, "heropen", { id: 2, naam: "B" }).eigenaarNodig, true);
  assert.equal(pasToe(a, "heropen", { id: 2, naam: "B" }, { eigenaar: true }).klus.status, "open");
  assert.equal(pasToe(vrij, "heropen", { id: 9, naam: "E" }, { eigenaar: true }).melding, "Deze klus is al vrij.");
  assert.equal(pasToe(a, "klaar", { id: 1, naam: "A" }).ok, false);
});

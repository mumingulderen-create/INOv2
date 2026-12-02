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
const BAAS = { id: 999, is_bot: false, first_name: "Mumin" };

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

let tgCalls, brevo, bord, opslag, berichtNr, tgFout;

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
let env;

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
      if (methode === "getChatMember") return Response.json({ ok: true, result: { status: data.user_id === BAAS.id ? "creator" : "member" } });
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

function jpeg() {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9]);
}

// Het laatst verstuurde of bewerkte kaartbericht, zoals Telegram het teruggeeft bij een knop.
function kaartBericht() {
  const laatste = [...tgCalls].reverse().find((c) => (c.methode === "sendMessage" && c.data.reply_markup) || c.methode === "editMessageText");
  return { message_id: laatste.data.message_id || 501, chat: { id: CHAT, type: "supergroup" }, text: laatste.data.text, entities: laatste.data.entities };
}

let cqNr = 0;
async function druk(van, data, bericht = kaartBericht()) {
  return webhook({ update_id: 1, callback_query: { id: String(++cqNr), from: van, data, message: bericht, chat_instance: "x" } });
}
async function webhook(update, geheim = GEHEIM) {
  const r = await worker.fetch(new Request("https://api.ino-elektra.nl/api/telegram", {
    method: "POST", body: JSON.stringify(update),
    headers: { "content-type": "application/json", ...(geheim ? { "X-Telegram-Bot-Api-Secret-Token": geheim } : {}) },
  }), env, ctx());
  return r;
}
const laatsteAntwoord = () => calls("answerCallbackQuery").at(-1).data;
const klus = async (id) => (await opslag.get(`klus:${String(id).padStart(6, "0")}`));

// ---------------------------------------------------------------- nieuwe aanvraag
test("offerte -> mail én kaart in de groep met alle gegevens, knoppen en foto's als antwoord", async () => {
  const r = await stuurFormulier("offerte", OFFERTE, { photos: new File([jpeg()], "a.jpg", { type: "image/jpeg" }) });
  assert.equal(r.status, 200);
  assert.equal(brevo.length, 1, "mail blijft gewoon gaan");
  const [kaart] = calls("sendMessage");
  assert.equal(kaart.data.chat_id, String(CHAT));
  const t = kaart.data.text;
  for (const stuk of ["📝 OFFERTE #1 – Meterkast vernieuwen", "Naam: Jan de Vries", "Telefoon: +31612345678", "WhatsApp: https://wa.me/31612345678",
    "E-mail: jan@example.nl", "Termijn: Binnen 2 weken", "Adres: 3561 AB 12", "Kaart: https://www.google.com/maps/search/?api=1&query=3561%20AB%2012%2C%20Nederland",
    "Foto's: 1 (hieronder)", "Bericht van de klant:\nGroepenkast vervangen,\nnu nog stoppen.", "Status: 🟢 Open – wie pakt 'm?"]) {
    assert.ok(t.includes(stuk), `kaart bevat: ${stuk}`);
  }
  assert.ok(!("parse_mode" in kaart.data), "geen HTML/Markdown: klantinvoer kan geen opmaak worden");
  const vet = kaart.data.entities.filter((e) => e.type === "bold").map((e) => t.slice(e.offset, e.offset + e.length));
  assert.ok(vet.includes("Naam") && vet.includes("Telefoon") && vet.includes("Status:"));
  assert.deepEqual(kaart.data.reply_markup.inline_keyboard.flat().map((b) => b.callback_data), ["pak:1", "wijs:1", "weg:1"]);
  const [foto] = calls("sendPhoto");
  assert.ok(foto, "foto als antwoord op de kaart");
  assert.equal(JSON.parse(foto.data.get("reply_parameters")).message_id, 501);
  assert.equal(foto.data.get("caption"), "Foto bij #1");
  const k = await klus(1);
  assert.equal(k.bericht, 501); assert.equal(k.chat, CHAT); assert.equal(k.status, "open");
  assert.ok(!JSON.stringify(k).includes("Jan"), "bord bewaart geen klantgegevens");
});

test("meerdere foto's -> één album (sendMediaGroup)", async () => {
  const f = () => new File([jpeg()], "x.jpg", { type: "image/jpeg" });
  await stuurFormulier("offerte", OFFERTE, { photos: [f(), f()] });
  const [album] = calls("sendMediaGroup");
  const media = JSON.parse(album.data.get("media"));
  assert.equal(media.length, 2);
  assert.equal(media[0].media, "attach://f0");
  assert.equal(media[0].caption, "Foto's bij #1");
  assert.ok(album.data.get("f1") instanceof Blob);
  assert.equal(JSON.parse(album.data.get("reply_parameters")).message_id, 501);
});

test("spoed -> kaart met SPOED en nummer; EN-aanvraag krijgt taalregel", async () => {
  await stuurFormulier("spoed", { ...SPOED, taal: "en" });
  const t = calls("sendMessage")[0].data.text;
  assert.match(t, /^🚨 SPOED #1 – bel de klant terug/);
  assert.ok(t.includes("🇬🇧 Klant spreekt Engels"));
  assert.ok(t.includes("Bericht van de klant:\nAardlek springt eruit"));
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

test("bord niet bereikbaar -> kaart komt toch in de groep (zonder knoppen); knop geeft nette melding", async () => {
  const kapot = { idFromName: (n) => n, get: () => ({ nieuw: async () => { throw new Error("weg"); }, actie: async () => { throw new Error("weg"); } }) };
  env = maakEnv({ KLUSSEN: kapot });
  await stuurFormulier("spoed", SPOED);
  const [kaart] = calls("sendMessage");
  assert.match(kaart.data.text, /^🚨 SPOED – bel de klant terug/);
  assert.ok(!kaart.data.reply_markup && !kaart.data.text.includes("Status:"));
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
  const r = await worker.fetch(new Request("https://api.ino-elektra.nl/api/telegram"), env, ctx());
  assert.equal(r.status, 405);
  env = maakEnv({ TELEGRAM_WEBHOOK_SECRET: "" });
  assert.equal((await webhook({ update_id: 1 }, "")).status, 401, "geen geheim ingesteld = alles weigeren");
});

test("knop uit een andere chat of met rare data -> geweigerd, niets veranderd", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1", { ...kaartBericht(), chat: { id: -100999, type: "supergroup" } });
  assert.match(laatsteAntwoord().text, /werkt hier niet/);
  await druk(ALI, "pak:1;drop");
  assert.match(laatsteAntwoord().text, /werkt hier niet/);
  assert.equal((await klus(1)).status, "open");
  assert.equal(calls("editMessageText").length, 0);
});

// ---------------------------------------------------------------- klussen verdelen
test("wie het eerst drukt krijgt de klus; de tweede krijgt 'Te laat'", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  assert.match(laatsteAntwoord().text, /van jou/);
  const edit = calls("editMessageText").at(-1).data;
  assert.equal(edit.message_id, 501);
  assert.ok(edit.text.includes("Status: 🙋 Genomen door Ali Y."));
  assert.ok(edit.text.startsWith("🚨 SPOED #1"), "klantgegevens blijven op de kaart staan");
  assert.ok(edit.text.includes("Naam: Piet"));
  assert.deepEqual(edit.reply_markup.inline_keyboard.flat().map((b) => b.callback_data), ["help:1", "plan:1", "klaar:1", "vrij:1", "wijs:1", "weg:1"]);
  await druk(MO, "pak:1");
  assert.match(laatsteAntwoord().text, /Te laat: Ali Y\. heeft deze klus al/);
  assert.equal(laatsteAntwoord().show_alert, true);
  assert.equal((await klus(1)).uitvoerder.id, ALI.id);
});

test("tegelijk drukken: precies één persoon krijgt de klus", async () => {
  await stuurFormulier("spoed", SPOED);
  const b = kaartBericht();
  await Promise.all([druk(ALI, "pak:1", b), druk(MO, "pak:1", b), druk(SAM, "pak:1", b)]);
  const antwoorden = calls("answerCallbackQuery").map((c) => c.data.text);
  assert.equal(antwoorden.filter((t) => /van jou/.test(t)).length, 1);
  assert.equal(antwoorden.filter((t) => /Te laat/.test(t)).length, 2);
});

test("samen oppakken: meehelpen en weer afmelden", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(MO, "help:1");
  assert.match(laatsteAntwoord().text, /Nog niemand/);
  await druk(ALI, "pak:1");
  await druk(MO, "help:1");
  await druk(SAM, "help:1");
  assert.match(laatsteAntwoord().text, /Je helpt mee met Ali Y\./);
  assert.ok(kaartBericht().text.includes("Helpt mee: Mo, Sam"));
  await druk(MO, "help:1");
  assert.match(laatsteAntwoord().text, /niet meer mee/);
  assert.ok(kaartBericht().text.includes("Helpt mee: Sam"));
  await druk(ALI, "help:1");
  assert.match(laatsteAntwoord().text, /Jij hebt deze klus al/);
});

test("status: ingepland en klaar door wie de klus heeft; anderen mogen dat niet", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  await druk(MO, "klaar:1");
  assert.match(laatsteAntwoord().text, /Alleen Ali Y\. of de beheerder/);
  assert.equal(calls("getChatMember").length, 1, "beheerder alleen opgezocht als het nodig is");
  await druk(ALI, "plan:1");
  assert.ok(kaartBericht().text.includes("📅 Ingepland – Ali Y."));
  await druk(ALI, "klaar:1");
  assert.ok(kaartBericht().text.includes("✅ Klaar – Ali Y."));
  assert.deepEqual(kaartBericht().text && calls("editMessageText").at(-1).data.reply_markup.inline_keyboard.flat().map((b) => b.callback_data), ["heropen:1"]);
  await druk(MO, "heropen:1");
  assert.equal((await klus(1)).status, "klaar");
  await druk(ALI, "heropen:1");
  assert.equal((await klus(1)).status, "genomen");
});

test("beheerder (groepseigenaar) mag alles: klaar zetten, toewijzen, laten vervallen", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  await druk(BAAS, "klaar:1");
  assert.equal((await klus(1)).status, "klaar");
  await druk(MO, "weg:1");
  assert.match(laatsteAntwoord().text, /Alleen de beheerder/);
  await druk(BAAS, "weg:1");
  assert.equal((await klus(1)).status, "vervallen");
  assert.ok(kaartBericht().text.includes("❌ Vervallen (Mumin)"));
});

test("toewijzen: beheerder kiest iemand uit de groep; die krijgt een melding", async () => {
  await stuurFormulier("spoed", SPOED);
  await webhook({ update_id: 2, message: { message_id: 7, chat: { id: CHAT, type: "supergroup" }, from: MO, text: "/id" } });
  await druk(ALI, "wijs:1");
  assert.match(laatsteAntwoord().text, /Alleen de beheerder/);
  await druk(BAAS, "wijs:1");
  const menu = calls("editMessageReplyMarkup").at(-1).data.reply_markup.inline_keyboard.flat();
  assert.deepEqual(menu.map((b) => b.text).sort(), ["Ali Y.", "Mo", "Mumin", "⬅️ Terug"].sort());
  await druk(BAAS, `aan:1:${MO.id}`);
  const k = await klus(1);
  assert.equal(k.uitvoerder.id, MO.id); assert.equal(k.status, "genomen");
  const melding = calls("sendMessage").at(-1).data;
  assert.match(melding.text, /Spoed #1 is toegewezen aan Mo\./);
  assert.deepEqual(melding.entities.find((e) => e.type === "text_mention").user.id, MO.id);
  assert.equal(melding.reply_parameters.message_id, 501);
  await druk(BAAS, "aan:1:424242");
  assert.match(laatsteAntwoord().text, /ken ik niet/);
});

test("geef vrij: klus weer open + bericht in de groep + nieuwe herinnering", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  assert.deepEqual((await klus(1)).herinner, []);
  await druk(ALI, "vrij:1");
  const k = await klus(1);
  assert.equal(k.status, "open"); assert.equal(k.uitvoerder, null);
  assert.equal(k.herinner.length, 2);
  assert.match(calls("sendMessage").at(-1).data.text, /Spoed #1 is weer vrij\. Wie pakt 'm\?/);
  assert.ok(kaartBericht().text.includes("🟢 Open"));
});

test("oude kaart zonder tekst: alleen knoppen bijwerken + status eronder", async () => {
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1", { message_id: 501, chat: { id: CHAT, type: "supergroup" }, date: 0 });
  assert.equal(calls("editMessageText").length, 0);
  assert.equal(calls("editMessageReplyMarkup").length, 1);
  assert.match(calls("sendMessage").at(-1).data.text, /^#1 · Status: 🙋 Genomen door Ali Y\./);
});

// ---------------------------------------------------------------- herinneringen
test("spoed die niemand pakt -> herinnering na 10 en 30 minuten; daarna niet meer", async () => {
  const t0 = Date.UTC(2026, 11, 2, 13, 0);
  bord.nu = () => t0;
  await stuurFormulier("spoed", SPOED);
  assert.equal(opslag.alarmOp, t0 + 10 * 6e4);
  bord.nu = () => t0 + 11 * 6e4;
  await bord.alarm();
  const h = calls("sendMessage").at(-1).data;
  assert.match(h.text, /⏰ Spoed #1 wacht al 11 min\. Wie pakt 'm\?/);
  assert.equal(h.reply_parameters.message_id, 501);
  assert.equal(opslag.alarmOp, t0 + 30 * 6e4);
  bord.nu = () => t0 + 31 * 6e4;
  await bord.alarm();
  assert.equal(calls("sendMessage").filter((c) => /⏰/.test(c.data.text)).length, 2);
  bord.nu = () => t0 + 90 * 6e4;
  await bord.alarm();
  assert.equal(calls("sendMessage").filter((c) => /⏰/.test(c.data.text)).length, 2);
});

test("klus gepakt vóór de herinnering -> geen herinnering", async () => {
  const t0 = Date.UTC(2026, 11, 2, 13, 0);
  bord.nu = () => t0;
  await stuurFormulier("spoed", SPOED);
  await druk(ALI, "pak:1");
  bord.nu = () => t0 + 40 * 6e4;
  await bord.alarm();
  assert.equal(calls("sendMessage").filter((c) => /⏰/.test(c.data.text)).length, 0);
});

test("offerte: herinnering na 4 uur, maar 's nachts pas om 8 uur", () => {
  const avond = Date.UTC(2026, 11, 2, 22, 0); // 23:00 in Nederland (wintertijd)
  const [t] = herinnerTijden({}, "offerte", avond);
  const uur = new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" }).format(t);
  assert.equal(uur, "08:00");
  const middag = Date.UTC(2026, 11, 2, 11, 0);
  assert.equal(buitenNacht(middag + 4 * 36e5), middag + 4 * 36e5);
  assert.deepEqual(herinnerTijden({ TELEGRAM_HERINNERING_SPOED: "" }, "spoed", 0), [], "leeg = geen herinneringen");
  assert.deepEqual(herinnerTijden({ TELEGRAM_HERINNERING_SPOED: "5" }, "spoed", 0), [5 * 6e4]);
});

test("opruimen: afgeronde klussen na 90 dagen van het bord", async () => {
  const t0 = Date.UTC(2026, 0, 1);
  bord.nu = () => t0;
  await stuurFormulier("spoed", SPOED);
  await druk(BAAS, "weg:1");
  bord.nu = () => t0 + 91 * 864e5;
  await bord.alarm();
  assert.equal(await klus(1), undefined);
  assert.equal(opslag.alarmOp, null);
});

// ---------------------------------------------------------------- opdrachten en leden
test("/open en /mijn tonen lopende klussen met link naar de kaart", async () => {
  await stuurFormulier("spoed", SPOED);
  await stuurFormulier("offerte", OFFERTE);
  await druk(ALI, "pak:1", { ...kaartBericht(), message_id: 501 });
  await webhook({ update_id: 3, message: { message_id: 8, chat: { id: CHAT, type: "supergroup" }, from: MO, text: "/open@InoKlussenBot" } });
  const lijst = calls("sendMessage").at(-1).data;
  assert.match(lijst.text, /^Lopende klussen \(2\)/);
  assert.match(lijst.text, /#1 🚨 Spoed · .* · 🙋 Ali Y\./);
  assert.match(lijst.text, /#2 📝 Offerte · .* · 🟢 open/);
  assert.equal(lijst.entities.find((e) => e.type === "text_link").url, "https://t.me/c/1234567890/501");
  await webhook({ update_id: 4, message: { message_id: 9, chat: { id: CHAT, type: "supergroup" }, from: ALI, text: "/mijn" } });
  assert.match(calls("sendMessage").at(-1).data.text, /^Jouw klussen \(1\)\n#1/);
  await webhook({ update_id: 5, message: { message_id: 10, chat: { id: CHAT, type: "supergroup" }, from: SAM, text: "/mijn" } });
  assert.equal(calls("sendMessage").at(-1).data.text, "Je hebt nu geen klussen.");
});

test("/id werkt ook vóór het instellen (om het chat-ID te vinden)", async () => {
  env = maakEnv({ TELEGRAM_CHAT_ID: "" });
  await webhook({ update_id: 6, message: { message_id: 1, chat: { id: -1005550001, type: "supergroup" }, from: BAAS, text: "/id" } });
  const t = calls("sendMessage").at(-1).data.text;
  assert.equal(t, "Chat-ID van deze chat: -1005550001\nJouw Telegram-ID: 999");
});

test("bot in een andere groep gezet -> vertrekt meteen", async () => {
  await webhook({ update_id: 7, my_chat_member: { chat: { id: -100777, type: "supergroup" }, from: MO, new_chat_member: { status: "member", user: { id: 1, is_bot: true } } } });
  assert.deepEqual(calls("leaveChat").at(-1).data, { chat_id: -100777 });
  tgCalls = [];
  await webhook({ update_id: 8, message: { message_id: 1, chat: { id: -100777, type: "group" }, from: MO, text: "/open" } });
  assert.equal(calls("leaveChat").length, 1); assert.equal(calls("sendMessage").length, 0);
});

test("leden: nieuw lid komt op de lijst, wie vertrekt gaat eraf", async () => {
  await webhook({ update_id: 9, message: { message_id: 2, chat: { id: CHAT, type: "supergroup" }, from: BAAS, new_chat_members: [SAM, { id: 5, is_bot: true, first_name: "Bot" }] } });
  assert.deepEqual((await bord.leden()).map((l) => l.naam), ["Sam"]);
  await webhook({ update_id: 10, message: { message_id: 3, chat: { id: CHAT, type: "supergroup" }, from: BAAS, left_chat_member: SAM } });
  assert.deepEqual(await bord.leden(), []);
});

// ---------------------------------------------------------------- losse functies
test("kaart: opmaak komt na bewerken precies terug (lichaamUit + samenstellen)", () => {
  const body = kaartTekst("offerte", { naam: "Jan", telefoon: "030 1234567", email: "j@x.nl", bericht: "Naam: geen label\nregel 2", klus: "Laadpaal" }, 0, "nl", Date.UTC(2026, 11, 2, 13), 4);
  const k = { id: 4, status: "genomen", sinds: Date.UTC(2026, 11, 2, 14), uitvoerder: { id: 1, naam: "Ali" }, helpers: [{ id: 2, naam: "Mo 🔧" }] };
  const een = samenstellen(body, k);
  assert.equal(lichaamUit(een.text), body);
  const twee = samenstellen(lichaamUit(een.text), k);
  assert.deepEqual(twee, een);
  assert.ok(!een.text.includes("WhatsApp"), "vast nummer: geen WhatsApp-link");
  const vet = een.entities.filter((e) => e.type === "bold").map((e) => een.text.slice(e.offset, e.offset + e.length));
  assert.ok(!vet.includes("Naam: geen label") && vet.filter((v) => v === "Naam").length === 1, "tekst van de klant wordt niet opgemaakt");
  assert.ok(vet.includes("Helpt mee:"));
});

test("kaart: heel lang bericht wordt ingekort zodat het in Telegram past", () => {
  const body = kaartTekst("offerte", { naam: "n".repeat(80), telefoon: "0612345678", email: "e".repeat(240) + "@example.nl", klus: "k".repeat(300), termijn: "t".repeat(100), postcode: "3561 AB", huisnummer: "1234567890", wijk: "w".repeat(60), bericht: "a".repeat(3000) }, 5, "nl", Date.now(), 1);
  assert.ok(samenstellen(body, { id: 1, status: "open", sinds: 0, helpers: [] }).text.length <= 4096);
  assert.ok(body.endsWith("… (volledige tekst in de mail)"));
});

test("hulpjes: telefoon, naam en entity-posities met emoji", () => {
  assert.equal(telE164("06 12345678"), "+31612345678");
  assert.equal(telE164("0031 6 1234 5678"), "+31612345678");
  assert.equal(telE164("+44 7700 900123"), "+447700900123");
  assert.equal(telE164("12"), null);
  assert.equal(naamVan({ first_name: "Ali", last_name: "Yilmaz" }), "Ali Y.");
  assert.equal(naamVan({ first_name: "", username: "mo_elektra" }), "mo_elektra");
  assert.equal(naamVan({ first_name: "x".repeat(50) }).length, 32);
  const t = tekst(["🚨 ", { t: "vet", b: true }]);
  assert.deepEqual(t.entities, [{ type: "bold", offset: 3, length: 3 }]);
});

test("pasToe: geen dubbele helpers, max. 4 helpers, heropen van vervallen alleen beheerder", () => {
  let k = { id: 1, status: "genomen", uitvoerder: { id: 1, naam: "A" }, helpers: [] };
  for (const id of [2, 3, 4, 5]) k = pasToe(k, "help", { id, naam: `L${id}` }).klus;
  assert.equal(k.helpers.length, 4);
  assert.match(pasToe(k, "help", { id: 6, naam: "L6" }).melding, /genoeg/);
  const weg = pasToe(k, "weg", { id: 9, naam: "B" }, { beheerder: true }).klus;
  assert.equal(pasToe(weg, "heropen", { id: 1, naam: "A" }).beheerderNodig, true);
  assert.equal(pasToe(weg, "heropen", { id: 9, naam: "B" }, { beheerder: true }).klus.status, "genomen");
  assert.equal(pasToe(k, "bestaatniet", { id: 1 }).ok, false);
});

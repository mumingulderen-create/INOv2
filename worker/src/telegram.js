// Telegram-klussenbord: elke aanvraag van de website komt als kaart in de vaste
// Telegram-groep van INO, met knoppen om de klus te pakken, mee te helpen en de
// status bij te houden. Zie worker/README.md (Telegram) voor het instellen.
//
//   formulier → Worker → Brevo (mail, blijft altijd de basis)
//                      └→ Telegram-groep: kaart + foto's + knoppen
//   knop in de groep → Telegram → POST /api/telegram → Klussenbord (Durable Object)
//                                                    → kaart bijwerken
//
// Is TELEGRAM_BOT_TOKEN of TELEGRAM_CHAT_ID niet ingesteld, dan gebeurt er niets
// met Telegram en werken de formulieren precies zoals eerst.

import { tg, tekst, log, lijst, gebruiker, tijdKort, SOORTEN } from "./tg.js";

const LIJN = "━━━━━━━━━━━━";
const MAX_TEKST = 3900;                       // Telegram: max. 4096 tekens per bericht
const GEEN_VOORBEELD = { is_disabled: true };

export function telegramAan(env) {
  return !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
}

function inGroep(env, chatId) {
  return !!env.TELEGRAM_CHAT_ID && chatId != null && String(chatId) === String(env.TELEGRAM_CHAT_ID).trim();
}

export function bordVan(env) {
  const ns = env.KLUSSEN;
  return ns.get(ns.idFromName("ino-klussen"), { locationHint: "weur" });
}

// ------------------------------------------------------------------ de kaart

export function telE164(t) {
  let s = String(t || "").replace(/[^\d+]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  else if (/^0\d{9}$/.test(s)) s = "+31" + s.slice(1);
  return /^\+\d{8,15}$/.test(s) ? s : null;
}

function whatsapp(e164) {
  // Nederlandse vaste nummers hebben geen WhatsApp; mobiel en buitenland wel (meestal).
  if (!e164 || (e164.startsWith("+31") && !e164.startsWith("+316"))) return null;
  return `https://wa.me/${e164.slice(1)}`;
}

const DAG = new Intl.DateTimeFormat("nl-NL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const datumKort = (iso) => DAG.format(new Date(iso + "T12:00:00Z"));
const kortAf = (s, n) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join("") + "…" : s);

/** Platte tekst van de kaart (zonder status). Alle klantgegevens, net als in de mail. */
export function kaartTekst(formulier, d, aantalFotos, taal, nu, id) {
  const s = SOORTEN[formulier];
  const nr = id ? ` #${id}` : "";
  let kop;
  if (formulier === "spoed") kop = `${s.emoji} SPOED${nr} – bel de klant terug`;
  else if (formulier === "afspraak") kop = `${s.emoji} AFSPRAAK${nr} – ${datumKort(d.datum)}, ${d.tijd}`;
  else kop = `${s.emoji} OFFERTE${nr}${d.klus ? ` – ${kortAf(d.klus, 60)}` : ""}`;

  const regels = [kop, `Ontvangen: ${tijdKort(nu)}`];
  if (taal === "en") regels.push("🇬🇧 Klant spreekt Engels (aanvraag via de Engelse site)");
  regels.push("");
  const rij = (l, w) => { if (w) regels.push(`${l}: ${w}`); };
  const tel = telE164(d.telefoon);
  rij("Naam", d.naam);
  rij("Telefoon", tel || d.telefoon);
  rij("WhatsApp", whatsapp(tel));
  rij("E-mail", d.email);
  rij("Klus(sen)", d.klus);
  rij("Termijn", d.termijn);
  if (d.datum) rij("Datum", datumKort(d.datum));
  rij("Tijd", d.tijd);
  const adres = [d.postcode, d.huisnummer].filter(Boolean).join(" ");
  rij("Adres", adres);
  if (d.postcode) rij("Kaart", `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adres + ", Nederland")}`);
  rij("Wijk (via pagina)", d.wijk);
  if (aantalFotos) rij("Foto's", `${aantalFotos} (hieronder)`);

  let body = regels.join("\n");
  if (d.bericht) {
    const ruimte = MAX_TEKST - body.length - 60;
    const b = d.bericht.length > ruimte ? d.bericht.slice(0, ruimte) + "… (volledige tekst in de mail)" : d.bericht;
    body += `\n\nBericht van de klant:\n${b}`;
  }
  return body;
}

// Opmaak afleiden uit de platte tekst. Zo kunnen we de kaart later bijwerken met
// alleen de tekst die Telegram ons teruggeeft, zonder klantgegevens op te slaan.
function opmaak(body) {
  const ent = [];
  let pos = 0;
  let inBericht = false;
  body.split("\n").forEach((r, i) => {
    if (i === 0) { if (r) ent.push({ type: "bold", offset: pos, length: r.length }); }
    else if (!inBericht) {
      if (r === "Bericht van de klant:") { inBericht = true; ent.push({ type: "bold", offset: pos, length: r.length }); }
      else { const m = /^([^:\n]{1,30}):\s/.exec(r); if (m) ent.push({ type: "bold", offset: pos, length: m[1].length }); }
    }
    pos += r.length + 1;
  });
  return ent;
}

export function statusDelen(k) {
  const u = k.uitvoerder ? k.uitvoerder.naam : "";
  const t = tijdKort(k.sinds);
  const regel = {
    open: "🟢 Open – wie pakt 'm?",
    genomen: `🙋 Genomen door ${u} · ${t}`,
    ingepland: `📅 Ingepland – ${u} · ${t}`,
    klaar: `✅ Klaar – ${u} · ${t}`,
    vervallen: `❌ Vervallen${k.door ? ` (${k.door.naam})` : ""} · ${t}`,
  }[k.status] || k.status;
  const delen = [{ t: "Status:", b: true }, ` ${regel}`];
  if (k.helpers && k.helpers.length) delen.push("\n", { t: "Helpt mee:", b: true }, ` ${k.helpers.map((h) => h.naam).join(", ")}`);
  return delen;
}

/** Kaart = klantgegevens + streep + status. */
export function samenstellen(body, k) {
  const ent = opmaak(body);
  if (!k) return { text: body, entities: ent };
  const st = tekst([`\n\n${LIJN}\n`, ...statusDelen(k)]);
  return { text: body + st.text, entities: [...ent, ...st.entities.map((e) => ({ ...e, offset: e.offset + body.length }))] };
}

/** Haalt het klantgedeelte terug uit de tekst van een bestaande kaart. */
export function lichaamUit(text) {
  if (typeof text !== "string") return null;
  const i = text.lastIndexOf(LIJN);
  return i > 0 ? text.slice(0, i).replace(/\s+$/, "") : null;
}

export function knoppen(k) {
  const b = (t, actie) => ({ text: t, callback_data: `${actie}:${k.id}` });
  switch (k.status) {
    case "open":
      return { inline_keyboard: [[b("🙋 Ik pak 'm", "pak")], [b("👤 Toewijzen", "wijs"), b("❌ Vervalt", "weg")]] };
    case "genomen":
      return { inline_keyboard: [[b("🤝 Help mee", "help"), b("📅 Ingepland", "plan")], [b("✅ Klaar", "klaar"), b("↩️ Geef vrij", "vrij")], [b("👤 Toewijzen", "wijs"), b("❌ Vervalt", "weg")]] };
    case "ingepland":
      return { inline_keyboard: [[b("🤝 Help mee", "help"), b("✅ Klaar", "klaar")], [b("↩️ Geef vrij", "vrij"), b("👤 Toewijzen", "wijs")], [b("❌ Vervalt", "weg")]] };
    default:
      return { inline_keyboard: [[b("♻️ Heropen", "heropen")]] };
  }
}

function menuKnoppen(k, leden) {
  const rijen = [];
  const lijstje = leden.slice(0, 10).map((l) => ({ text: l.naam, callback_data: `aan:${k.id}:${l.id}` }));
  for (let i = 0; i < lijstje.length; i += 2) rijen.push(lijstje.slice(i, i + 2));
  rijen.push([{ text: "⬅️ Terug", callback_data: `terug:${k.id}` }]);
  return { inline_keyboard: rijen };
}

// ------------------------------------------------------------ nieuwe aanvraag

/**
 * Zet een aanvraag als kaart in de groep. Wordt pas aangeroepen nadat de mail bij
 * info@ is afgeleverd; een fout hier heeft dus geen gevolgen voor de klant.
 * @param fotos [{name, type, bytes}] (alleen offerte)
 */
export async function meldKlus(env, formulier, d, fotos, taal, nu = Date.now()) {
  if (!telegramAan(env)) return;
  let klus = null;
  let gekoppeld = false;
  let bord = null;
  try {
    if (env.KLUSSEN) {
      // Bord even niet bereikbaar? Dan toch de kaart in de groep, alleen zonder knoppen.
      try { bord = bordVan(env); klus = await bord.nieuw({ soort: formulier, taal }); }
      catch (e) { bord = null; klus = null; log("fout_telegram", { formulier, reden: "bord_" + String(e.message || e).slice(0, 40) }); }
    }
    const body = kaartTekst(formulier, d, fotos.length, taal, nu, klus && klus.id);
    const msg = await tg(env, "sendMessage", {
      chat_id: String(env.TELEGRAM_CHAT_ID).trim(),
      ...samenstellen(body, klus),
      link_preview_options: GEEN_VOORBEELD,
      ...(klus ? { reply_markup: knoppen(klus) } : {}),
    });
    if (bord) { await bord.koppel({ id: klus.id, bericht: msg.message_id, chat: msg.chat.id }); gekoppeld = true; }
    log("telegram", { formulier, klus: klus ? klus.id : null });
    if (fotos.length) await stuurFotos(env, msg.chat.id, msg.message_id, fotos, klus && klus.id);
  } catch (e) {
    log("fout_telegram", { formulier, reden: String(e.message || e).slice(0, 60), status: e.status || 0 });
    if (bord && klus && !gekoppeld) await bord.verwijder({ id: klus.id }).catch(() => {});
  }
}

async function stuurFotos(env, chat, kaart, fotos, id) {
  const maak = (soort) => {
    const fd = new FormData();
    fd.set("chat_id", String(chat));
    fd.set("reply_parameters", JSON.stringify({ message_id: kaart, allow_sending_without_reply: true }));
    const onderschrift = id ? `Foto${fotos.length > 1 ? "'s" : ""} bij #${id}` : "";
    if (fotos.length === 1) {
      const f = fotos[0];
      fd.set(soort, new Blob([f.bytes], { type: f.type }), f.name);
      if (onderschrift) fd.set("caption", onderschrift);
      return [soort === "photo" ? "sendPhoto" : "sendDocument", fd];
    }
    fd.set("media", JSON.stringify(fotos.map((f, i) => ({ type: soort, media: `attach://f${i}`, ...(i === 0 && onderschrift ? { caption: onderschrift } : {}) }))));
    fotos.forEach((f, i) => fd.set(`f${i}`, new Blob([f.bytes], { type: f.type }), f.name));
    return ["sendMediaGroup", fd];
  };
  try {
    await tg(env, ...maak("photo"));
  } catch (e) {
    // Bijv. een heel lange of brede PNG: dan als bestand sturen.
    log("fout_telegram", { reden: String(e.message || e).slice(0, 60), status: e.status || 0 });
    try { await tg(env, ...maak("document")); }
    catch (e2) { log("fout_telegram", { reden: String(e2.message || e2).slice(0, 60), status: e2.status || 0 }); }
  }
}

// ------------------------------------------------------------------ webhook

function zelfde(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let v = 0;
  for (let i = 0; i < a.length; i++) v |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return v === 0;
}

/** POST /api/telegram: updates van Telegram (knoppen, opdrachten, leden). */
export async function telegramWebhook(request, env) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const geheim = env.TELEGRAM_WEBHOOK_SECRET || "";
  if (!geheim || !env.TELEGRAM_BOT_TOKEN || !zelfde(request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "", geheim)) {
    log("geweigerd", { reden: "telegram_geheim" });
    return new Response(null, { status: 401 });
  }
  if (Number(request.headers.get("content-length") || 0) > 1024 * 1024) return new Response(null, { status: 413 });
  let update;
  try { update = await request.json(); } catch { return new Response(null, { status: 400 }); }
  try {
    if (update.callback_query) await opKnop(env, update.callback_query);
    else if (update.message) await opBericht(env, update.message);
    else if (update.my_chat_member) await opLidmaatschap(env, update.my_chat_member);
  } catch (e) {
    // Altijd 200 teruggeven: anders blijft Telegram dezelfde update opnieuw sturen.
    log("fout_telegram", { reden: String(e.message || e).slice(0, 60), status: e.status || 0 });
  }
  return new Response("ok");
}

async function isBeheerder(env, chatId, userId) {
  if (lijst(env.TELEGRAM_BEHEERDERS).includes(String(userId))) return true;
  try {
    const lid = await tg(env, "getChatMember", { chat_id: chatId, user_id: userId });
    return lid.status === "creator" || lid.status === "administrator";
  } catch {
    return false;
  }
}

async function opKnop(env, cq) {
  const antwoord = (t = "", alert = false) =>
    tg(env, "answerCallbackQuery", { callback_query_id: cq.id, ...(t ? { text: t.slice(0, 200), show_alert: alert } : {}) }).catch(() => {});
  const m = /^([a-z]+):(\d{1,9})(?::(\d{1,15}))?$/.exec(String(cq.data || ""));
  const msg = cq.message;
  if (!m || !msg || !msg.chat || !inGroep(env, msg.chat.id) || !env.KLUSSEN || !cq.from || cq.from.is_bot) {
    return antwoord("Deze knop werkt hier niet.", true);
  }
  const [, actie, id, doel] = m;
  const opdracht = { id: Number(id), actie, wie: gebruiker(cq.from), doelId: doel ? Number(doel) : null };
  let r;
  try {
    const bord = bordVan(env);
    r = await bord.actie(opdracht);
    if (!r.ok && r.beheerderNodig && (await isBeheerder(env, msg.chat.id, cq.from.id))) r = await bord.actie({ ...opdracht, beheerder: true });
  } catch (e) {
    log("fout_telegram", { reden: "bord_" + String(e.message || e).slice(0, 40) });
    return antwoord("Er ging iets mis. Probeer het zo nog een keer.", true);
  }
  if (!r.ok) return antwoord(r.melding, true);

  const plek = { chat_id: msg.chat.id, message_id: msg.message_id };
  try {
    if (r.menu) {
      if (!r.leden.length) return antwoord("Ik ken nog niemand. Laat iedereen één keer /id in de groep typen.", true);
      await tg(env, "editMessageReplyMarkup", { ...plek, reply_markup: menuKnoppen(r.klus, r.leden) });
      return antwoord("Kies aan wie je de klus geeft.");
    }
    if (actie === "terug") {
      await tg(env, "editMessageReplyMarkup", { ...plek, reply_markup: knoppen(r.klus) });
      return antwoord();
    }
    await werkKaartBij(env, msg, r.klus);
    if (r.bericht) await meldInGroep(env, r);
  } catch (e) {
    if (!/not modified/i.test(e.beschrijving || "")) log("fout_telegram", { reden: String(e.message || e).slice(0, 60), status: e.status || 0 });
  }
  return antwoord(r.melding);
}

async function werkKaartBij(env, msg, k) {
  const body = lichaamUit(msg.text);
  const plek = { chat_id: msg.chat.id, message_id: msg.message_id };
  if (body) {
    await tg(env, "editMessageText", { ...plek, ...samenstellen(body, k), link_preview_options: GEEN_VOORBEELD, reply_markup: knoppen(k) });
    return;
  }
  // Tekst van het bericht niet beschikbaar (heel oud bericht): alleen de knoppen
  // bijwerken en de nieuwe status eronder zetten.
  await tg(env, "editMessageReplyMarkup", { ...plek, reply_markup: knoppen(k) });
  await tg(env, "sendMessage", {
    chat_id: msg.chat.id,
    ...tekst([`#${k.id} · `, ...statusDelen(k)]),
    reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
  });
}

async function meldInGroep(env, r) {
  const k = r.klus;
  const s = SOORTEN[k.soort] || { naam: "Klus" };
  let delen;
  if (r.bericht === "aan") delen = [`👤 ${s.naam} #${k.id} is toegewezen aan `, { t: k.uitvoerder.naam, mention: k.uitvoerder.id }, "."];
  else if (r.bericht === "vrij") delen = [`↩️ ${s.naam} #${k.id} is weer vrij. `, { t: "Wie pakt 'm?", b: true }];
  else return;
  await tg(env, "sendMessage", { chat_id: k.chat, ...tekst(delen), reply_parameters: { message_id: k.bericht, allow_sending_without_reply: true } });
}

function berichtLink(chat, id) {
  const c = String(chat || "");
  return c.startsWith("-100") && id ? `https://t.me/c/${c.slice(4)}/${id}` : null;
}

export function lijstTekst(klussen, titel, leeg) {
  if (!klussen.length) return tekst([leeg]);
  const delen = [{ t: `${titel} (${klussen.length})`, b: true }];
  for (const k of klussen.slice(0, 40)) {
    const s = SOORTEN[k.soort] || { emoji: "•", naam: "Klus" };
    const st = k.status === "open" ? "🟢 open" : `${k.status === "ingepland" ? "📅" : "🙋"} ${k.uitvoerder ? k.uitvoerder.naam : "?"}`;
    const link = berichtLink(k.chat, k.bericht);
    delen.push("\n", link ? { t: `#${k.id}`, link } : `#${k.id}`, ` ${s.emoji} ${s.naam} · ${tijdKort(k.aangemaakt)} · ${st}`);
    if (k.helpers && k.helpers.length) delen.push(` + ${k.helpers.map((h) => h.naam).join(", ")}`);
  }
  if (klussen.length > 40) delen.push(`\n… en nog ${klussen.length - 40}`);
  return tekst(delen);
}

const HULP = tekst([
  { t: "Zo werkt het klussenbord van INO", b: true }, "\n",
  "Elke aanvraag van de website komt hier als kaart binnen.\n\n",
  "🙋 Ik pak 'm – de klus is van jou (wie het eerst drukt).\n",
  "🤝 Help mee – je doet mee met wie de klus heeft. Nog een keer drukken = niet meer.\n",
  "📅 Ingepland – de afspraak met de klant staat.\n",
  "✅ Klaar – de klus is af.\n",
  "↩️ Geef vrij – je kunt toch niet; de klus komt weer open.\n",
  "👤 Toewijzen, ❌ Vervalt – alleen voor de beheerder.\n\n",
  "Opdrachten: /open (alles wat nog loopt), /mijn (jouw klussen), /id.",
]);

const PRIVE = tekst(["Dit is de klussenbot van INO Techniek en Installatie. Hij werkt alleen in de vaste groep van INO."]);

async function opBericht(env, m) {
  const chat = m.chat || {};
  const groep = inGroep(env, chat.id);

  if (m.migrate_from_chat_id && inGroep(env, m.migrate_from_chat_id)) {
    log("telegram_migratie", { chat: String(chat.id) });
    await tg(env, "sendMessage", { chat_id: chat.id, ...tekst(["⚠️ Deze groep heeft een nieuw chat-ID: ", { t: String(chat.id), code: true }, ". Zet TELEGRAM_CHAT_ID opnieuw (zie worker/README.md)."]) });
    return;
  }
  if (groep && env.KLUSSEN) {
    const bord = bordVan(env);
    for (const u of m.new_chat_members || []) if (!u.is_bot) await bord.lid({ wie: gebruiker(u) });
    if (m.left_chat_member && !m.left_chat_member.is_bot) await bord.lidWeg({ id: Number(m.left_chat_member.id) });
  }

  const c = /^\/([a-z]+)(?:@\w+)?(?:\s|$)/i.exec(m.text || "");
  if (!c || !m.from || m.from.is_bot) return;
  const opdracht = c[1].toLowerCase();
  const prive = chat.type === "private";
  if (!groep && !prive) {
    // Een andere groep: is de vaste groep al ingesteld, dan vertrekt de bot.
    // Anders mag alleen /id, om het chat-ID van de nieuwe groep op te zoeken.
    if (env.TELEGRAM_CHAT_ID) { await tg(env, "leaveChat", { chat_id: chat.id }).catch(() => {}); return; }
    if (opdracht !== "id") return;
  }
  const wie = gebruiker(m.from);
  const antwoord = (t) => tg(env, "sendMessage", {
    chat_id: chat.id, ...t, link_preview_options: GEEN_VOORBEELD,
    reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true },
  });
  const bord = groep && env.KLUSSEN ? bordVan(env) : null;
  if (bord) await bord.lid({ wie });

  switch (opdracht) {
    case "id":
      return antwoord(tekst(["Chat-ID van deze chat: ", { t: String(chat.id), code: true }, "\nJouw Telegram-ID: ", { t: String(m.from.id), code: true }]));
    case "start":
    case "help":
      return antwoord(groep ? HULP : PRIVE);
    case "open":
    case "klussen":
      if (!bord) return;
      return antwoord(lijstTekst(await bord.lijst(), "Lopende klussen", "Er lopen geen klussen. 👍"));
    case "mijn": {
      if (!bord) return;
      const mijn = (await bord.lijst()).filter((k) => (k.uitvoerder && k.uitvoerder.id === wie.id) || (k.helpers || []).some((h) => h.id === wie.id));
      return antwoord(lijstTekst(mijn, "Jouw klussen", "Je hebt nu geen klussen."));
    }
  }
}

async function opLidmaatschap(env, u) {
  const chat = u.chat || {};
  const status = u.new_chat_member && u.new_chat_member.status;
  if (chat.type === "private" || !env.TELEGRAM_CHAT_ID || inGroep(env, chat.id)) return;
  if (status === "member" || status === "administrator") {
    log("telegram_andere_groep", {});
    await tg(env, "leaveChat", { chat_id: chat.id }).catch(() => {});
  }
}

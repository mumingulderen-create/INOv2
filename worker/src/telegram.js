// Telegram-klussenbord: elke aanvraag van de website komt als korte kaart in de
// vaste Telegram-groep van INO. Wie als eerste op "Ik pak 'm" drukt, heeft de klus.
// Alleen die persoon of de eigenaar kan de klus heropenen. Zie worker/README.md.
//
//   formulier → Worker → Brevo (mail, blijft altijd de basis)
//                      └→ Telegram-groep: kaart + foto's + knop
//   knop in de groep → Telegram → POST /api/telegram → Klussenbord (Durable Object)
//                                                    → kaart bijwerken
//
// Weinig tekst in de groep: één kaart per aanvraag (wordt bijgewerkt, niet
// herhaald), foto's eronder zonder onderschrift, en alleen een extra regel bij
// heropenen en bij een spoedklus die na 10 minuten nog vrij is.
//
// Is TELEGRAM_BOT_TOKEN of TELEGRAM_CHAT_ID niet ingesteld, dan gebeurt er niets
// met Telegram en werken de formulieren precies zoals eerst.

import { tg, tekst, log, lijst, gebruiker, tijdKort, SOORTEN } from "./tg.js";

const MAX_BERICHT = 1000;                     // langer: rest staat in de mail
const GEEN_VOORBEELD = { is_disabled: true };
const STATUS_RE = /\n\n(?:🟢|🙋) [^\n]*$/;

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

const DAG = new Intl.DateTimeFormat("nl-NL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const datumKort = (iso) => DAG.format(new Date(iso + "T12:00:00Z"));
const kortAf = (s, n, rest = "…") => (Array.from(s).length > n ? Array.from(s).slice(0, n).join("").trimEnd() + rest : s);

/**
 * Korte kaart (zonder status), bijvoorbeeld:
 *   📝 OFFERTE #13 · Jan de Vries
 *   📞 +31612345678 · jan@example.nl
 *   📍 3561 AB 12 · 🔧 Meterkast vernieuwen · Binnen 2 weken
 *   Groepenkast vervangen, nu nog stoppen.
 */
export function kaartTekst(formulier, d, taal, id) {
  const s = SOORTEN[formulier];
  const kop = [`${s.emoji} ${s.naam.toUpperCase()}${id ? ` #${id}` : ""}`];
  if (formulier === "afspraak" && d.datum) kop.push(`${datumKort(d.datum)}, ${d.tijd}`);
  kop.push(d.naam);
  if (taal === "en") kop.push("🇬🇧 Engels");

  const regels = [kop.join(" · ")];
  regels.push([`📞 ${telE164(d.telefoon) || d.telefoon}`, d.email].filter(Boolean).join(" · "));
  const adres = [d.postcode, d.huisnummer].filter(Boolean).join(" ");
  const plek = adres ? (d.wijk ? `${adres} (${d.wijk})` : adres) : d.wijk;
  const wat = [d.klus, d.termijn].filter(Boolean).join(" · ");
  const regel3 = [plek && `📍 ${plek}`, wat && `🔧 ${wat}`].filter(Boolean).join(" · ");
  if (regel3) regels.push(regel3);
  if (d.bericht) regels.push(kortAf(d.bericht, MAX_BERICHT, "… (rest in de mail)"));
  return regels.join("\n");
}

export function statusRegel(k) {
  return k.uitvoerder ? `🙋 Opgepakt door ${k.uitvoerder.naam}` : "🟢 Nog vrij";
}

/** Kaart = klantgegevens + lege regel + status. Alleen de eerste regel is vet. */
export function samenstellen(body, k) {
  const eerste = body.indexOf("\n");
  const len = eerste < 0 ? body.length : eerste;
  const entities = len ? [{ type: "bold", offset: 0, length: len }] : [];
  return { text: k ? `${body}\n\n${statusRegel(k)}` : body, entities };
}

/** Haalt het klantgedeelte terug uit de tekst van een bestaande kaart. */
export function lichaamUit(text) {
  if (typeof text !== "string" || !STATUS_RE.test(text)) return null;
  return text.replace(STATUS_RE, "");
}

export function knoppen(k) {
  return k.uitvoerder
    ? { inline_keyboard: [[{ text: "↩️ Heropen", callback_data: `heropen:${k.id}` }]] }
    : { inline_keyboard: [[{ text: "🙋 Ik pak 'm", callback_data: `pak:${k.id}` }]] };
}

// ------------------------------------------------------------ nieuwe aanvraag

/**
 * Zet een aanvraag als kaart in de groep. Wordt pas aangeroepen nadat de mail bij
 * info@ is afgeleverd; een fout hier heeft dus geen gevolgen voor de klant.
 * @param fotos [{name, type, bytes}] (alleen offerte)
 */
export async function meldKlus(env, formulier, d, fotos, taal) {
  if (!telegramAan(env)) return;
  let klus = null;
  let gekoppeld = false;
  let bord = null;
  try {
    if (env.KLUSSEN) {
      // Bord even niet bereikbaar? Dan toch de kaart in de groep, alleen zonder knop.
      try { bord = bordVan(env); klus = await bord.nieuw({ soort: formulier, taal }); }
      catch (e) { bord = null; klus = null; log("fout_telegram", { formulier, reden: "bord_" + String(e.message || e).slice(0, 40) }); }
    }
    const body = kaartTekst(formulier, d, taal, klus && klus.id);
    const msg = await tg(env, "sendMessage", {
      chat_id: String(env.TELEGRAM_CHAT_ID).trim(),
      ...samenstellen(body, klus),
      link_preview_options: GEEN_VOORBEELD,
      ...(klus ? { reply_markup: knoppen(klus) } : {}),
    });
    if (bord) { await bord.koppel({ id: klus.id, bericht: msg.message_id, chat: msg.chat.id }); gekoppeld = true; }
    log("telegram", { formulier, klus: klus ? klus.id : null });
    if (fotos.length) await stuurFotos(env, msg.chat.id, msg.message_id, fotos);
  } catch (e) {
    log("fout_telegram", { formulier, reden: String(e.message || e).slice(0, 60), status: e.status || 0 });
    if (bord && klus && !gekoppeld) await bord.verwijder({ id: klus.id }).catch(() => {});
  }
}

// Foto's als antwoord op de kaart, zonder onderschrift (minder tekst in de groep).
async function stuurFotos(env, chat, kaart, fotos) {
  const maak = (soort) => {
    const fd = new FormData();
    fd.set("chat_id", String(chat));
    fd.set("reply_parameters", JSON.stringify({ message_id: kaart, allow_sending_without_reply: true }));
    if (fotos.length === 1) {
      const f = fotos[0];
      fd.set(soort, new Blob([f.bytes], { type: f.type }), f.name);
      return [soort === "photo" ? "sendPhoto" : "sendDocument", fd];
    }
    fd.set("media", JSON.stringify(fotos.map((f, i) => ({ type: soort, media: `attach://f${i}` }))));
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

/** POST /api/telegram: updates van Telegram (knoppen en opdrachten). */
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

// De eigenaar is wie de Telegram-groep heeft gemaakt. Beheerders van de groep tellen
// niet mee. Is de groep door iemand anders gemaakt, zet dan het Telegram-ID van de
// eigenaar in TELEGRAM_EIGENAAR.
async function isEigenaar(env, chatId, userId) {
  if (lijst(env.TELEGRAM_EIGENAAR).includes(String(userId))) return true;
  try {
    const lid = await tg(env, "getChatMember", { chat_id: chatId, user_id: userId });
    return lid.status === "creator";
  } catch {
    return false;
  }
}

async function opKnop(env, cq) {
  const antwoord = (t = "", alert = false) =>
    tg(env, "answerCallbackQuery", { callback_query_id: cq.id, ...(t ? { text: t.slice(0, 200), show_alert: alert } : {}) }).catch(() => {});
  const m = /^(pak|heropen):(\d{1,9})$/.exec(String(cq.data || ""));
  const msg = cq.message;
  if (!m || !msg || !msg.chat || !inGroep(env, msg.chat.id) || !env.KLUSSEN || !cq.from || cq.from.is_bot) {
    return antwoord("Deze knop werkt hier niet.", true);
  }
  const [, actie, id] = m;
  const opdracht = { id: Number(id), actie, wie: gebruiker(cq.from) };
  let r;
  try {
    const bord = bordVan(env);
    r = await bord.actie(opdracht);
    if (!r.ok && r.eigenaarNodig && (await isEigenaar(env, msg.chat.id, cq.from.id))) r = await bord.actie({ ...opdracht, eigenaar: true });
  } catch (e) {
    log("fout_telegram", { reden: "bord_" + String(e.message || e).slice(0, 40) });
    return antwoord("Er ging iets mis. Probeer het zo nog een keer.", true);
  }
  if (!r.ok) return antwoord(r.melding, true);

  try {
    await werkKaartBij(env, msg, r.klus);
    if (r.heropend) {
      const s = SOORTEN[r.klus.soort] || { naam: "Klus" };
      await tg(env, "sendMessage", {
        chat_id: msg.chat.id,
        text: `↩️ ${s.naam} #${r.klus.id} is weer vrij.`,
        reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
      });
    }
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
  // Tekst van het bericht niet beschikbaar (heel oud bericht): alleen de knop
  // bijwerken en de status in één regel eronder zetten.
  await tg(env, "editMessageReplyMarkup", { ...plek, reply_markup: knoppen(k) });
  await tg(env, "sendMessage", {
    chat_id: msg.chat.id,
    text: `#${k.id} · ${statusRegel(k)}`,
    reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
  });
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
    const link = berichtLink(k.chat, k.bericht);
    delen.push("\n", link ? { t: `#${k.id}`, link } : `#${k.id}`, ` ${s.emoji} ${s.naam} · ${tijdKort(k.aangemaakt)}`);
  }
  if (klussen.length > 40) delen.push(`\n… en nog ${klussen.length - 40}`);
  return tekst(delen);
}

const HULP = tekst([
  "🙋 Ik pak 'm: wie als eerste drukt, heeft de klus.\n",
  "↩️ Heropen: alleen wie de klus heeft of de eigenaar.\n",
  "/open: klussen die nog vrij zijn · /mijn: jouw klussen",
]);

const PRIVE = tekst(["Dit is de klussenbot van INO Techniek en Installatie. Hij werkt alleen in de vaste groep van INO."]);

async function opBericht(env, m) {
  const chat = m.chat || {};
  const groep = inGroep(env, chat.id);

  if (m.migrate_from_chat_id && inGroep(env, m.migrate_from_chat_id)) {
    log("telegram_migratie", { chat: String(chat.id) });
    await tg(env, "sendMessage", { chat_id: chat.id, ...tekst(["⚠️ Nieuw chat-ID: ", { t: String(chat.id), code: true }, ". Zet TELEGRAM_CHAT_ID opnieuw."]) });
    return;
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
  const antwoord = (t) => tg(env, "sendMessage", {
    chat_id: chat.id, ...t, link_preview_options: GEEN_VOORBEELD,
    reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true },
  });
  const bord = groep && env.KLUSSEN ? bordVan(env) : null;

  switch (opdracht) {
    case "id":
      return antwoord(tekst(["Chat-ID: ", { t: String(chat.id), code: true }, " · jouw ID: ", { t: String(m.from.id), code: true }]));
    case "start":
    case "help":
      return antwoord(groep ? HULP : PRIVE);
    case "open":
    case "klussen":
      if (!bord) return;
      return antwoord(lijstTekst((await bord.lijst()).filter((k) => !k.uitvoerder), "Nog vrij", "Alles is opgepakt. 👍"));
    case "mijn": {
      if (!bord) return;
      const mijn = (await bord.lijst()).filter((k) => k.uitvoerder && k.uitvoerder.id === Number(m.from.id));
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

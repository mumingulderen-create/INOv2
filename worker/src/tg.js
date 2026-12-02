// Kleine Telegram Bot API-client en hulpjes, gedeeld door telegram.js en klussenbord.js.
// Het bot-token staat alleen als secret in Cloudflare (TELEGRAM_BOT_TOKEN) en komt
// nooit in een log: we loggen alleen de methode en de statuscode.

const API = "https://api.telegram.org";

export function log(evt, extra = {}) {
  console.log(JSON.stringify({ evt, ...extra }));
}

export const SOORTEN = {
  spoed: { emoji: "🚨", naam: "Spoed" },
  offerte: { emoji: "📝", naam: "Offerte" },
  afspraak: { emoji: "📆", naam: "Afspraak" },
};

export function lijst(v) {
  return String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
}

/** Roept een Bot API-methode aan. data is een object (JSON) of FormData (foto's). */
export async function tg(env, methode, data, poging = 0) {
  const url = `${env.TELEGRAM_API_URL || API}/bot${env.TELEGRAM_BOT_TOKEN}/${methode}`;
  const multipart = data instanceof FormData;
  const r = await fetch(url, multipart
    ? { method: "POST", body: data }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  let j = null;
  try { j = await r.json(); } catch { /* geen JSON */ }
  if (r.ok && j && j.ok) return j.result;
  const p = (j && j.parameters) || {};
  if (poging === 0 && p.migrate_to_chat_id) {
    // De groep is omgezet naar een supergroep en heeft een nieuw ID gekregen:
    // één keer opnieuw proberen en het nieuwe ID loggen (zet TELEGRAM_CHAT_ID dan opnieuw).
    log("telegram_migratie", { methode, chat: String(p.migrate_to_chat_id) });
    if (multipart) data.set("chat_id", String(p.migrate_to_chat_id));
    else data = { ...data, chat_id: p.migrate_to_chat_id };
    return tg(env, methode, data, 1);
  }
  if (poging === 0 && r.status === 429 && p.retry_after > 0 && p.retry_after <= 5) {
    await new Promise((ok) => setTimeout(ok, p.retry_after * 1000));
    return tg(env, methode, data, 1);
  }
  const e = new Error(`telegram_${methode}_${r.status}`);
  e.status = r.status;
  e.beschrijving = String((j && j.description) || "").slice(0, 100);
  throw e;
}

/**
 * Bouwt een bericht uit stukken tekst. Opmaak gaat via "entities" (geen HTML of
 * Markdown), zodat klantinvoer nooit als opmaak gelezen wordt.
 * Een stuk is een string of { t, b (vet), code, link, mention (Telegram-ID) }.
 * Posities tellen in UTF-16-tekens, net als String.length in JavaScript.
 */
export function tekst(delen) {
  let text = "";
  const entities = [];
  for (const d of delen) {
    if (typeof d === "string") { text += d; continue; }
    const offset = text.length;
    const length = d.t.length;
    text += d.t;
    if (!length) continue;
    if (d.b) entities.push({ type: "bold", offset, length });
    if (d.code) entities.push({ type: "code", offset, length });
    if (d.link) entities.push({ type: "text_link", offset, length, url: d.link });
    if (d.mention) entities.push({ type: "text_mention", offset, length, user: { id: d.mention, is_bot: false, first_name: d.t } });
  }
  return { text, entities };
}

const ONZICHTBAAR = /[\u0000-\u001F\u007F\u200B-\u200F\u2028-\u202E\u2066-\u2069]/g;

/** Korte weergavenaam van een Telegram-gebruiker: voornaam + eerste letter achternaam. */
export function naamVan(u) {
  const schoon = (s) => String(s || "").replace(ONZICHTBAAR, "").trim();
  const voor = schoon(u.first_name) || schoon(u.username) || "Onbekend";
  const achter = Array.from(schoon(u.last_name));
  const naam = achter.length ? `${voor} ${achter[0]}.` : voor;
  return Array.from(naam).slice(0, 32).join("");
}

export function gebruiker(u) {
  return { id: Number(u.id), naam: naamVan(u) };
}

const KORT = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "Europe/Amsterdam", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

/** "wo 2 dec, 14:32" in Nederlandse tijd. */
export function tijdKort(ts) {
  return KORT.format(new Date(ts));
}

export function duur(ms) {
  const min = Math.max(1, Math.round(ms / 6e4));
  if (min < 120) return `${min} min`;
  const uur = Math.round(min / 60);
  return uur < 48 ? `${uur} uur` : `${Math.round(uur / 24)} dagen`;
}

/** Herinnering in de groep als een klus nog door niemand is opgepakt (antwoord op de kaart). */
export async function stuurHerinnering(env, k, nu) {
  const s = SOORTEN[k.soort] || { emoji: "•", naam: "Klus" };
  return tg(env, "sendMessage", {
    chat_id: k.chat,
    ...tekst([`⏰ ${s.naam} #${k.id} wacht al ${duur(nu - k.aangemaakt)}. `, { t: "Wie pakt 'm?", b: true }]),
    reply_parameters: { message_id: k.bericht, allow_sending_without_reply: true },
  });
}

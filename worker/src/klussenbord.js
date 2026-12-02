// Klussenbord: een Durable Object dat bijhoudt wie welke klus heeft.
//
// Regel van de eigenaar (2 dec 2026): wie als eerste op "Ik pak 'm" drukt, heeft
// de klus. Alleen die persoon of de eigenaar kan de klus heropenen.
//
// Er is één bord voor heel INO (idFromName("ino-klussen")). Alle acties lopen via
// een rij achter elkaar, dus als twee mensen tegelijk drukken, krijgt er precies
// één de klus. (Workers KV kan dat niet: dat is pas na ~60 s overal gelijk.)
//
// Op het bord staan GEEN klantgegevens: alleen nummer, soort, status, wie de klus
// heeft (Telegram-naam en -ID), tijden en het bericht-ID in Telegram. Naam,
// telefoon, adres en foto's van de klant staan alleen in Telegram en in de mail.

import { DurableObject } from "cloudflare:workers";
import { log, stuurHerinnering } from "./tg.js";

const BEWAAR = 35 * 864e5; // de groep verwijdert berichten na een maand; het bord na 35 dagen

const sleutel = (id) => `klus:${String(id).padStart(6, "0")}`;

function minuten(v, standaard) {
  return String(v ?? standaard).split(",").map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0 && n <= 10080);
}

const UUR = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", hour: "numeric", hourCycle: "h23" });
const isNacht = (ts) => { const h = Number(UUR.format(new Date(ts))); return h >= 22 || h < 8; };

/** Offerte en afspraak: geen herinnering tussen 22:00 en 08:00, schuif door naar de ochtend. */
export function buitenNacht(ts) {
  let t = ts;
  for (let i = 0; i < 48 && isNacht(t); i++) t += 15 * 6e4;
  return t;
}

/** Tijdstippen waarop het bord herinnert als niemand de klus heeft gepakt. */
export function herinnerTijden(env, soort, vanaf) {
  if (soort === "spoed") return minuten(env.TELEGRAM_HERINNERING_SPOED, "10").map((m) => vanaf + m * 6e4);
  return minuten(env.TELEGRAM_HERINNERING_OVERIG, "").map((m) => buitenNacht(vanaf + m * 6e4));
}

/**
 * Pure statuslogica: wat gebeurt er als `wie` op een knop drukt?
 * @returns {{ok:boolean, klus?:object, melding?:string, eigenaarNodig?:boolean, heropend?:boolean}}
 */
export function pasToe(k, actie, wie, { eigenaar = false, nu = Date.now() } = {}) {
  const nee = (melding) => ({ ok: false, melding });
  const isUitvoerder = !!k.uitvoerder && k.uitvoerder.id === wie.id;
  switch (actie) {
    case "pak":
      if (isUitvoerder) return nee("Deze klus heb je al.");
      if (k.uitvoerder) return nee(`Te laat: ${k.uitvoerder.naam} heeft deze klus al.`);
      return { ok: true, klus: { ...k, status: "genomen", uitvoerder: wie, sinds: nu, herinner: [] }, melding: "De klus is van jou. Neem contact op met de klant." };
    case "heropen":
      if (!k.uitvoerder) return nee("Deze klus is al vrij.");
      if (!isUitvoerder && !eigenaar) return { ok: false, eigenaarNodig: true, melding: `Alleen ${k.uitvoerder.naam} of de eigenaar kan deze klus heropenen.` };
      return { ok: true, klus: { ...k, status: "open", uitvoerder: null, sinds: nu }, melding: "De klus is weer vrij.", heropend: true };
    default:
      return nee("Onbekende knop.");
  }
}

export class Klussenbord extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.rij = Promise.resolve();
    this.nu = () => Date.now();
  }

  // Alles wat de opslag leest en daarna schrijft, gaat hier doorheen: één tegelijk.
  achterElkaar(fn) {
    const p = this.rij.then(fn);
    this.rij = p.catch(() => {});
    return p;
  }

  async nieuw({ soort, taal }) {
    return this.achterElkaar(async () => {
      const s = this.ctx.storage;
      const id = ((await s.get("teller")) || 0) + 1;
      await s.put("teller", id);
      const nu = this.nu();
      const k = { id, soort, taal, aangemaakt: nu, status: "open", sinds: nu, uitvoerder: null, bericht: null, chat: null, herinner: [] };
      await s.put(sleutel(id), k);
      return k;
    });
  }

  async koppel({ id, bericht, chat }) {
    return this.achterElkaar(async () => {
      const k = await this.ctx.storage.get(sleutel(id));
      if (!k) return null;
      k.bericht = bericht;
      k.chat = chat;
      if (k.status === "open") k.herinner = herinnerTijden(this.env, k.soort, k.aangemaakt);
      await this.ctx.storage.put(sleutel(id), k);
      await this.planAlarm();
      return k;
    });
  }

  async verwijder({ id }) {
    return this.achterElkaar(() => this.ctx.storage.delete(sleutel(id)));
  }

  async actie({ id, actie, wie, eigenaar = false }) {
    return this.achterElkaar(async () => {
      const s = this.ctx.storage;
      const k = await s.get(sleutel(id));
      if (!k) return { ok: false, melding: "Deze klus staat niet (meer) op het bord." };
      const r = pasToe(k, actie, wie, { eigenaar, nu: this.nu() });
      if (r.ok) {
        if (r.heropend) r.klus.herinner = herinnerTijden(this.env, k.soort, this.nu());
        await s.put(sleutel(id), r.klus);
        await this.planAlarm();
      }
      return r;
    });
  }

  /** Alle klussen met een kaart in de groep, oudste eerst. */
  async lijst() {
    const m = await this.ctx.storage.list({ prefix: "klus:" });
    return [...m.values()].filter((k) => k.bericht).sort((a, b) => a.id - b.id);
  }

  // Ruimt oude klussen op en zet het alarm op de eerstvolgende herinnering (of over een dag).
  async planAlarm() {
    const s = this.ctx.storage;
    const nu = this.nu();
    const tijden = [];
    let over = 0;
    for (const [key, k] of await s.list({ prefix: "klus:" })) {
      if (nu - k.aangemaakt > BEWAAR) { await s.delete(key); continue; }
      over++;
      if (k.status === "open" && k.bericht) tijden.push(...(k.herinner || []));
    }
    if (over) tijden.push(nu + 864e5);
    if (tijden.length) await s.setAlarm(Math.max(nu, Math.min(...tijden)));
    else await s.deleteAlarm();
  }

  async alarm() {
    const teSturen = await this.achterElkaar(async () => {
      const s = this.ctx.storage;
      const nu = this.nu();
      const uit = [];
      for (const k of (await s.list({ prefix: "klus:" })).values()) {
        if (k.status !== "open" || !k.bericht || !(k.herinner || []).length) continue;
        const later = k.herinner.filter((t) => t > nu);
        if (later.length === k.herinner.length) continue;
        k.herinner = later;
        await s.put(sleutel(k.id), k);
        uit.push(k);
      }
      await this.planAlarm();
      return uit;
    });
    if (!this.env.TELEGRAM_BOT_TOKEN) return;
    for (const k of teSturen) {
      try { await stuurHerinnering(this.env, k); log("telegram_herinnering", { klus: k.id }); }
      catch (e) { log("fout_telegram", { reden: String(e.message || e).slice(0, 60) }); }
    }
  }
}

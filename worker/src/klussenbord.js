// Klussenbord: een Durable Object dat bijhoudt wie welke klus heeft.
//
// Er is één bord voor heel INO (idFromName("ino-klussen")). Alle acties lopen via
// een rij achter elkaar, dus als twee mensen tegelijk op "Ik pak 'm" drukken,
// krijgt er precies één de klus. (Workers KV kan dat niet: dat is pas na ~60 s
// overal gelijk.)
//
// Op het bord staan GEEN klantgegevens: alleen nummer, soort, status, wie de klus
// heeft of meehelpt, tijden en het bericht-ID in Telegram. Naam, telefoon, adres
// en foto's van de klant staan alleen in het Telegram-bericht en in de mail.

import { DurableObject } from "cloudflare:workers";
import { log, stuurHerinnering } from "./tg.js";

const MAX_HELPERS = 4;
const BEWAAR_AFGEROND = 90 * 864e5;   // klaar of vervallen: 90 dagen
const BEWAAR_MAX = 400 * 864e5;       // alles: hooguit ruim een jaar
const AFGEROND = new Set(["klaar", "vervallen"]);
const LOPEND = new Set(["genomen", "ingepland"]);

const sleutel = (id) => `klus:${String(id).padStart(6, "0")}`;
const lidSleutel = (id) => `lid:${id}`;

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
  if (soort === "spoed") return minuten(env.TELEGRAM_HERINNERING_SPOED, "10,30").map((m) => vanaf + m * 6e4);
  return minuten(env.TELEGRAM_HERINNERING_OVERIG, "240").map((m) => buitenNacht(vanaf + m * 6e4));
}

/**
 * Pure statuslogica: wat gebeurt er als `wie` op een knop drukt?
 * @returns {{ok:boolean, klus?:object, melding?:string, beheerderNodig?:boolean, menu?:boolean, bericht?:string, opnieuwHerinneren?:boolean}}
 */
export function pasToe(k, actie, wie, { beheerder = false, doel = null, nu = Date.now() } = {}) {
  const nee = (melding) => ({ ok: false, melding });
  const isUitvoerder = !!k.uitvoerder && k.uitvoerder.id === wie.id;
  const magBeheren = beheerder || isUitvoerder;
  const alleenBeheerder = () => ({ ok: false, beheerderNodig: !beheerder, melding: "Alleen de beheerder van de groep kan dit." });
  const alleenUitvoerder = () => ({ ok: false, beheerderNodig: !beheerder, melding: `Alleen ${k.uitvoerder ? k.uitvoerder.naam : "wie de klus heeft"} of de beheerder kan dit.` });
  const zet = (status, extra = {}) => ({ ...k, ...extra, status, sinds: nu, door: wie });
  const afgerond = AFGEROND.has(k.status);
  const helpers = k.helpers || [];

  switch (actie) {
    case "pak":
      if (afgerond) return nee("Deze klus is al afgerond.");
      if (isUitvoerder) return nee("Deze klus heb je al.");
      if (k.uitvoerder) return nee(`Te laat: ${k.uitvoerder.naam} heeft deze klus al. Wil je meehelpen? Druk op 🤝 Help mee.`);
      return { ok: true, klus: zet("genomen", { uitvoerder: wie, helpers: helpers.filter((h) => h.id !== wie.id), herinner: [] }), melding: "Top, de klus is van jou! Neem contact op met de klant." };

    case "help":
      if (afgerond) return nee("Deze klus is al afgerond.");
      if (!k.uitvoerder) return nee("Nog niemand heeft deze klus. Pak 'm eerst met 🙋 Ik pak 'm.");
      if (isUitvoerder) return nee("Jij hebt deze klus al.");
      if (helpers.some((h) => h.id === wie.id)) return { ok: true, klus: { ...k, helpers: helpers.filter((h) => h.id !== wie.id) }, melding: "Je helpt niet meer mee." };
      if (helpers.length >= MAX_HELPERS) return nee("Er helpen al genoeg mensen mee.");
      return { ok: true, klus: { ...k, helpers: [...helpers, wie] }, melding: `Je helpt mee met ${k.uitvoerder.naam}.` };

    case "plan":
      if (k.status === "ingepland") return nee("Deze klus staat al ingepland.");
      if (k.status !== "genomen") return nee(afgerond ? "Deze klus is al afgerond." : "Pak de klus eerst.");
      if (!magBeheren) return alleenUitvoerder();
      return { ok: true, klus: zet("ingepland"), melding: "Staat ingepland." };

    case "klaar":
      if (!LOPEND.has(k.status)) return nee(afgerond ? "Deze klus is al afgerond." : "Pak de klus eerst.");
      if (!magBeheren) return alleenUitvoerder();
      return { ok: true, klus: zet("klaar", { herinner: [] }), melding: "Mooi werk! De klus staat op klaar." };

    case "vrij":
      if (!LOPEND.has(k.status)) return nee(afgerond ? "Deze klus is al afgerond." : "Deze klus is al vrij.");
      if (!magBeheren) return alleenUitvoerder();
      return { ok: true, klus: zet("open", { uitvoerder: null }), melding: "De klus is weer vrij.", bericht: "vrij", opnieuwHerinneren: true };

    case "wijs":
      if (afgerond) return nee("Deze klus is al afgerond.");
      if (!beheerder) return alleenBeheerder();
      return { ok: true, klus: k, menu: true };

    case "aan":
      if (afgerond) return nee("Deze klus is al afgerond.");
      if (!beheerder) return alleenBeheerder();
      if (!doel) return nee("Die persoon ken ik niet (meer).");
      if (k.uitvoerder && k.uitvoerder.id === doel.id) return nee(`${doel.naam} heeft deze klus al.`);
      return { ok: true, klus: zet("genomen", { uitvoerder: doel, helpers: helpers.filter((h) => h.id !== doel.id), herinner: [] }), melding: `Toegewezen aan ${doel.naam}.`, bericht: "aan" };

    case "terug":
      return { ok: true, klus: k };

    case "weg":
      if (k.status === "vervallen") return nee("Deze klus is al vervallen.");
      if (!beheerder) return alleenBeheerder();
      return { ok: true, klus: zet("vervallen", { herinner: [] }), melding: "De klus staat op vervallen." };

    case "heropen":
      if (!afgerond) return nee("Deze klus loopt nog.");
      if (k.status === "vervallen" && !beheerder) return alleenBeheerder();
      if (k.status === "klaar" && !magBeheren) return alleenUitvoerder();
      return { ok: true, klus: zet(k.uitvoerder ? "genomen" : "open"), melding: "De klus is weer geopend." };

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
      const k = { id, soort, taal, aangemaakt: nu, status: "open", sinds: nu, door: null, uitvoerder: null, helpers: [], bericht: null, chat: null, herinner: [] };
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

  async actie({ id, actie, wie, beheerder = false, doelId = null }) {
    return this.achterElkaar(async () => {
      const s = this.ctx.storage;
      await this.registreer(wie);
      const k = await s.get(sleutel(id));
      if (!k) return { ok: false, melding: "Deze klus staat niet (meer) op het bord." };
      const doel = doelId ? (await s.get(lidSleutel(doelId))) || null : null;
      const r = pasToe(k, actie, wie, { beheerder, doel, nu: this.nu() });
      if (r.ok && r.klus !== k) {
        if (r.opnieuwHerinneren) r.klus.herinner = herinnerTijden(this.env, k.soort, this.nu());
        await s.put(sleutel(id), r.klus);
        await this.planAlarm();
      }
      if (r.menu) r.leden = await this.leden();
      return r;
    });
  }

  async lid({ wie }) {
    return this.achterElkaar(() => this.registreer(wie));
  }

  async lidWeg({ id }) {
    return this.achterElkaar(() => this.ctx.storage.delete(lidSleutel(id)));
  }

  async leden() {
    const m = await this.ctx.storage.list({ prefix: "lid:" });
    return [...m.values()].sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
  }

  /** Klussen die nog lopen (open, genomen, ingepland), oudste eerst. */
  async lijst() {
    const m = await this.ctx.storage.list({ prefix: "klus:" });
    return [...m.values()].filter((k) => !AFGEROND.has(k.status) && k.bericht).sort((a, b) => a.id - b.id);
  }

  async registreer(wie) {
    if (!wie || !wie.id) return;
    const oud = await this.ctx.storage.get(lidSleutel(wie.id));
    if (!oud || oud.naam !== wie.naam) await this.ctx.storage.put(lidSleutel(wie.id), { id: wie.id, naam: wie.naam });
  }

  // Ruimt oude klussen op en zet het alarm op de eerstvolgende herinnering (of over een dag).
  async planAlarm() {
    const s = this.ctx.storage;
    const nu = this.nu();
    const tijden = [];
    let over = 0;
    for (const [key, k] of await s.list({ prefix: "klus:" })) {
      const oud = nu - k.aangemaakt > BEWAAR_MAX || (AFGEROND.has(k.status) && nu - k.sinds > BEWAAR_AFGEROND);
      if (oud) { await s.delete(key); continue; }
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
      try { await stuurHerinnering(this.env, k, this.nu()); log("telegram_herinnering", { klus: k.id }); }
      catch (e) { log("fout_telegram", { reden: String(e.message || e).slice(0, 60) }); }
    }
  }
}

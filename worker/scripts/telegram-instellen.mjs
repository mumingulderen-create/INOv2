// Eenmalig: koppelt de Telegram-bot aan de Worker (webhook) en zet de opdrachten
// in het menu van de bot. Draai in de map worker:
//
//   node scripts/telegram-instellen.mjs
//
// Het script vraagt om het bot-token van @BotFather en maakt zelf een nieuw
// webhook-geheim. Dat geheim zet je daarna met `npx wrangler secret put
// TELEGRAM_WEBHOOK_SECRET` in Cloudflare. Er wordt niets opgeslagen of gelogd.
// Ander adres dan api.ino-elektra.nl? Geef het mee: --url https://…/api/telegram

import { createInterface } from "node:readline/promises";
import { randomBytes } from "node:crypto";

const arg = (naam) => { const i = process.argv.indexOf(naam); return i > 0 ? process.argv[i + 1] : ""; };
const url = arg("--url") || "https://api.ino-elektra.nl/api/telegram";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const token = (process.env.TELEGRAM_BOT_TOKEN || (await rl.question("Bot-token van @BotFather: "))).trim();
rl.close();
if (!/^\d+:[A-Za-z0-9_-]{30,}$/.test(token)) {
  console.error("Dat lijkt geen bot-token (vorm: 123456789:ABC…). Niets gewijzigd.");
  process.exit(1);
}

async function api(methode, data = {}) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${methode}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`${methode}: ${j.description || r.status}`);
  return j.result;
}

const geheim = randomBytes(32).toString("base64url"); // alleen A-Z a-z 0-9 _ -
try {
  const bot = await api("getMe");
  await api("setWebhook", {
    url,
    secret_token: geheim,
    allowed_updates: ["message", "callback_query", "my_chat_member"],
    drop_pending_updates: true,
    max_connections: 5,
  });
  await api("setMyCommands", {
    commands: [
      { command: "open", description: "Alle klussen die nog lopen" },
      { command: "mijn", description: "Jouw klussen" },
      { command: "id", description: "Chat-ID en jouw Telegram-ID" },
      { command: "help", description: "Uitleg van de knoppen" },
    ],
  });
  console.log(`\nKlaar: @${bot.username} stuurt updates naar ${url}\n`);
  console.log("Zet nu dit webhook-geheim in Cloudflare (plakken als erom gevraagd wordt):\n");
  console.log(`  ${geheim}\n`);
  console.log("  npx wrangler secret put TELEGRAM_WEBHOOK_SECRET\n");
  console.log("Tot je dat gedaan hebt, weigert de Worker de updates (401). Dat is normaal.");
} catch (e) {
  console.error("Mislukt:", e.message);
  process.exit(1);
}

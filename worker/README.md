# Formulier-API (Cloudflare Worker `ino-form-api`)

De website blijft op GitHub Pages; alleen formulieren, live reviews en het Telegram-klussenbord lopen via deze Worker. Formulieren zijn **actief** (bevestigd eigenaar 24 okt 2026).

```
quoteForm / spoedForm / appointmentForm  + Turnstile (onzichtbaar)
  → POST https://api.ino-elektra.nl/api/form   (multipart, veld "formulier")
  → Worker: CORS → grootte → rate limit → honeypot → validatie → foto's → Turnstile
  → Brevo: mail naar info@ino-elektra.nl (Reply-To = klant)
           + bevestiging klant (vaste tekst, alleen als e-mail is ingevuld)
  → daarna, als ingesteld: kaart + foto's + knop in de Telegram-groep (klussenbord)
```

## Keuzes
- **Eén endpoint `POST /api/form`**. Het veld `formulier` (`offerte`, `spoed`, `afspraak`) bepaalt validatie en e-mail. Geen FormSubmit.
- **`multipart/form-data`, geen JSON**, vanwege de foto's bij offerte.
- **Nieuw formulier:** `src/validatie.js` en `src/mail.js`. **Nieuw veld:** ook in de witte lijst in `src/validatie.js` (en zo nodig op de kaart in `src/telegram.js`).
- **E-mailtemplates in de code, niet in Brevo**; alle klantinvoer wordt ge-escaped:
  - offerte (groen, `[Offerte] …`)
  - spoed (rood, `[SPOED] Terugbelverzoek – naam – telefoon`)
  - afspraak (blauw, `[Afspraak] datum tijd – naam`)
  - klantbevestiging
- **Spoed** vraagt alleen naam, telefoon en omschrijving: geen Reply-To en geen bevestigingsmail, je belt de klant terug.

## Wat de Worker controleert

| Controle | Bij fout |
|---|---|
| Alleen HTTPS, alleen `POST` en `OPTIONS` op `/api/form` | 403 / 405 / 404 |
| Origin moet `https://ino-elektra.nl` of `www.` zijn (CORS, geen `*`) | 403 |
| Content-type `multipart/form-data` of `x-www-form-urlencoded`; ander type of JSON geweigerd | 415 |
| Verzoek maximaal 12 MB | 413 |
| Rate limit: 5 per minuut per IP (IP wordt niet opgeslagen of gelogd) | 429 |
| Honeypot `_honey` gevuld | 200, maar er wordt niets verstuurd |
| Validatie per formulier: verplichte velden, e-mail, telefoon, postcode, datum, tijdslot, maximale lengtes, geen regeleinden in naam of e-mail; onbekende velden genegeerd | 422 + velden |
| Foto's: max. 5, 4 MB per stuk, 10 MB totaal, alleen echte JPG of PNG; EXIF/GPS verwijderd; niets opgeslagen | 422 |
| Turnstile op de server (siteverify): token eenmalig geldig, hostname en formuliertype moeten kloppen | 403 |
| Brevo niet bereikbaar of fout | 502 |

Logs bevatten alleen formuliertype, uitkomst en foutcode. Nooit naam, telefoon, e-mail, IP of bericht.

### Engelse site (`/en/`)
Engelse formulieren sturen `taal=en` mee (gezet door `script-en.js`); elke andere waarde of geen veld = Nederlands. Dan:
- foutmeldingen in het Engels (`src/taal.js`);
- Engelse bevestigingsmail met link naar `ino-elektra.nl/en/`;
- de mail aan info@ krijgt `[EN]` voor het onderwerp en een regel "Taal: Engels". Antwoord de klant dan in het Engels.

Na een wijziging hieraan: `npm test` en `npx wrangler deploy`. Zonder nieuwe deploy werken de Engelse formulieren, maar met Nederlandse meldingen en bevestiging.

## Secrets en instellingen

| | Naam | Waar |
|---|---|---|
| **OPENBAAR** | `TURNSTILE_SITEKEY` en `FORM_ENDPOINT` | `bouw/config.py` (komen in de website) |
| **GEHEIM** | `TURNSTILE_SECRET_KEY`, `BREVO_API_KEY`, `GOOGLE_PLACES_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_CHAT_ID`, optioneel `TELEGRAM_EIGENAAR` | alleen in Cloudflare: `npx wrangler secret put <NAAM>` |
| instelling | `ALLOWED_ORIGINS`, `TURNSTILE_HOSTNAMES`, `MAIL_TO`, `MAIL_FROM`, `MAIL_FROM_NAME`, `BEVESTIGING_KLANT`, `BEDRIJF_*` | `wrangler.toml` (niet geheim) |

Geheimen komen **nooit** in git, HTML of JavaScript:
- lokaal testen met `worker/.dev.vars` (staat in `.gitignore`);
- `_config.yml` zorgt dat `worker/` niet op de website komt.

## Deployment: stap voor stap
In deze volgorde; de live site blijft de hele tijd werken.

### 1. Brevo (e-mail)
1. Account op **brevo.com** (adres zelf intypen, niet via een advertentie), plan **Free**.
2. **Senders, Domains & Dedicated IPs → Domains → Add a domain**: `ino-elektra.nl`, "Authenticate the domain yourself". Brevo toont een `brevo-code` TXT, DKIM-records en een DMARC-advies; die zet je in stap 4.
3. **Senders → Add a sender**: `formulier@ino-elektra.nl`, naam `Website INO`. Hoeft geen echte mailbox te zijn, zodra het domein geauthenticeerd is.
4. **SMTP & API → API Keys → Generate a new API key**, naam `ino-form-api`. Je ziet de sleutel maar één keer.
5. **Transactional → Settings**: open- en kliktracking uit, zodat klanten niet gevolgd worden.

### 2. Cloudflare-account en Turnstile
1. Gratis account op **dash.cloudflare.com**.
2. **Turnstile → Add widget**: naam `INO formulieren`; hostnames `ino-elektra.nl` en `www.ino-elektra.nl`; **Widget mode: Managed** (hooguit een vinkje, geen puzzels).
3. Noteer de **Site Key** (openbaar) en de **Secret Key** (geheim).

### 3. Worker deployen (Wrangler, vanaf je pc)
Eenmalig Node.js (LTS) van nodejs.org. Daarna in `INOv2\worker`:
```bash
npm install
npx wrangler login                          # opent de browser, log in bij Cloudflare
npx wrangler secret put TURNSTILE_SECRET_KEY   # plak de Turnstile Secret Key
npx wrangler secret put BREVO_API_KEY          # plak de Brevo API-key
npx wrangler deploy
```
`deploy` toont het adres. Test het; verwacht `405`, want alleen POST mag:
```bash
curl -i https://ino-form-api.<jouw-account>.workers.dev/api/form
```

### 4. Domein naar Cloudflare DNS (voor `api.ino-elektra.nl`)
Alleen het DNS-beheer verhuist; website (GitHub Pages) en mail (Mijndomein) blijven.
1. Cloudflare → **Add a domain** → `ino-elektra.nl` → plan **Free**. Cloudflare leest je huidige records in.
2. **Vergelijk die lijst met Mijndomein** (Domeinen → DNS beheren). Neem over wat er staat, verzin niets. Vooral:
   - **MX-records** en de **SPF-TXT** (`v=spf1 …`), precies zoals bij Mijndomein;
   - GitHub Pages: `A` voor `@` naar `185.199.108.153`, `.109.153`, `.110.153` en `.111.153`, en `CNAME` voor `www` naar `mumingulderen-create.github.io`. **Proxy status "DNS only"** (grijze wolk), dan regelt GitHub zelf het HTTPS-certificaat.
3. Voeg de Brevo-records uit stap 1.2 toe (TXT en DKIM, eventueel DMARC). Vraagt Brevo om SPF en is er al een SPF-record? Voeg `include:spf.brevo.com` toe aan dat **ene** record; maak geen tweede.
4. Mijndomein → je domein → **Nameservers wijzigen** naar de twee van Cloudflare. "Active" duurt een paar minuten tot 24 uur.
5. Brevo → **Authenticate**. Alles moet groen worden.
6. De regel `routes = [...]` in `worker/wrangler.toml` moet aan staan (zonder `#`; staat nu aan). Draai opnieuw `npx wrangler deploy`. Cloudflare maakt `api.ino-elektra.nl` en het certificaat zelf aan; maak dit DNS-record dus niet zelf.

### 5. Website koppelen
In `bouw/config.py`:
```python
FORM_ENDPOINT = "https://api.ino-elektra.nl/api/form"
TURNSTILE_SITEKEY = "0x4AAAA..."   # Site Key uit stap 2
```
Draai `python3 build.py --test`, commit en push naar INOv2.

### 6. Productiecontrole
- [ ] Offerte met foto: mail in info@ met `[Offerte] …` en bijlage `foto-1.jpg`. "Beantwoorden" gaat naar de klant. De klant krijgt een bevestiging.
- [ ] Spoed: mail `[SPOED] Terugbelverzoek – naam – telefoon`.
- [ ] Afspraak met en zonder e-mail: met e-mail volgt een bevestiging, zonder niet.
- [ ] Mail niet in spam; mailheaders ("Origineel weergeven") tonen `dkim=pass` voor `ino-elektra.nl`.
- [ ] Verplicht veld leeg: de browser houdt het tegen. E-mailadres `a@b`: melding "Controleer de ingevulde gegevens…".
- [ ] Zes keer binnen een minuut versturen: melding "wacht een minuut".
- [ ] https://ino-elektra.nl en https://www.ino-elektra.nl werken nog, met slotje. GitHub → Settings → Pages: "Enforce HTTPS" aan.
- [ ] Cloudflare → Workers → ino-form-api → **Logs**: alleen regels als `{"evt":"verstuurd","formulier":"offerte"}`, zonder persoonsgegevens.
- [ ] Mail aan info@ komt gewoon binnen (MX goed overgenomen).

## Lokaal testen
```bash
cd worker && npm test          # validatie, foto's, CORS, Turnstile, rate limit, Brevo-fout, logs, Telegram-klussenbord
```
Met de echte Workers-runtime (gebruikt de test-secret van Cloudflare, die altijd slaagt):
```bash
printf 'TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA\nBREVO_API_KEY=test\n' > .dev.vars
npx wrangler dev --var ALLOW_HTTP:true
```
`ALLOW_HTTP`, `TURNSTILE_VERIFY_URL`, `BREVO_API_URL` en `TELEGRAM_API_URL` zijn alleen voor lokaal testen; zet ze nooit in productie.

Telegram zonder echte bot: `npx wrangler dev` met `--var TELEGRAM_API_URL:http://127.0.0.1:<poort>` stuurt alles naar een eigen testserver; `--var TELEGRAM_HERINNERING_SPOED:1` geeft de herinnering na één minuut.

## Automatisch deployen (optioneel)
`.github/workflows/formulieren-worker.yml` test bij elke wijziging in `worker/`. Deployen doet hij alleen als in GitHub → Settings → Secrets → Actions `CLOUDFLARE_API_TOKEN` (sjabloon "Edit Cloudflare Workers") en `CLOUDFLARE_ACCOUNT_ID` staan.

## Live Google-reviews (GET /api/reviews)
De site toont eerst de vaste score uit `bouw/config.py` en werkt die bij met de actuele score, het aantal en (op /reviews/) de nieuwste reviews (`src/reviews.js`; in HTML `data-g="score"` en `data-g="aantal"`). Werkt de Worker niet, dan blijft de vaste score staan. Cache: 6 uur (`REVIEWS_CACHE_SECONDS`).

1. **Google Cloud Console** → project → *APIs & Services* → *Library* → **Places API (New)** inschakelen. Een betaalaccount is verplicht; met de cache blijft het gebruik ruim binnen het gratis maandvolume.
2. *Credentials* → **Create credentials → API key**. *API restrictions* → alleen **Places API (New)**. Geen website-beperking: de Worker roept Google aan, niet de browser.
3. **Place ID** staat al in `wrangler.toml` (`GOOGLE_PLACE_ID`, begint met `ChIJ`). Servicegebied-bedrijf: alleen vindbaar met `includePureServiceAreaBusinesses`. Opzoeken: https://developers.google.com/maps/documentation/places/web-service/place-id, "INO Techniek en Installatie".
4. Secret zetten en deployen:
   ```
   npx wrangler secret put GOOGLE_PLACES_API_KEY
   npx wrangler deploy
   ```
5. Testen: https://api.ino-elektra.nl/api/reviews toont `"ok":true` met score en aantal.

## Telegram-klussenbord (POST /api/telegram)
Elke aanvraag komt ook als **korte kaart** in een besloten Telegram-groep met INO en hooguit vijf vaste, betrouwbare vakmensen. De mail naar info@ blijft altijd de basis; Telegram komt daarna en een fout daar heeft geen gevolg voor de klant.

```
📝 OFFERTE #13 · Jan de Vries
📞 +31612345678 · jan@example.nl
📍 3561 AB 12 · 🔧 Meterkast vernieuwen · Binnen 2 weken
Groepenkast vervangen, nu nog stoppen.

🟢 Nog vrij                                  [ 🙋 Ik pak 'm ]
```

### Regels (eigenaar, 2 dec 2026)
- **Wie als eerste op 🙋 Ik pak 'm drukt, heeft de klus.** De kaart wordt "🙋 Opgepakt door Ali Y."; wie daarna drukt, ziet alleen zelf "Te laat: Ali Y. heeft deze klus al". Drukken twee mensen tegelijk, dan krijgt er precies één de klus.
- **↩️ Heropen** kan alleen wie de klus heeft, of de **eigenaar**. De klus wordt weer "🟢 Nog vrij" en de groep krijgt één regel: "↩️ Spoed #12 is weer vrij."
- **Eigenaar** = wie de Telegram-groep heeft gemaakt; groepsbeheerders tellen niet mee. Heeft iemand anders de groep gemaakt, zet dan je eigen Telegram-ID in `TELEGRAM_EIGENAAR` (`npx wrangler secret put TELEGRAM_EIGENAAR`).
- **Zo weinig mogelijk tekst in de groep:** één kaart per aanvraag, die wordt bijgewerkt. Foto's als album eronder, zonder onderschrift. Berichten boven 1000 tekens worden ingekort ("… (rest in de mail)"). Extra regel alleen bij heropenen en één keer als een spoedklus na 10 minuten nog vrij is ("⏰ Spoed #12 is nog niet opgepakt.").
- Geen extra knoppen of meldingen toevoegen zonder akkoord.
- Op het bord **geen klantgegevens** opslaan: alleen klusnummer, soort, status, wie de klus heeft (Telegram-naam en -ID), tijden en bericht-ID; na 35 dagen weg. Klantgegevens staan alleen in het Telegram-bericht en de mail.
- Opmaak via entities, nooit `parse_mode`.
- Logs bevatten alleen klusnummer, soort en foutcodes, nooit klantgegevens of het token.
- De privacyverklaring (NL en EN) noemt de groep en "automatisch verwijderen na een maand". Verandert dat, pas de tekst aan.

Opdrachten in de groep: `/open` (vrije klussen, met link naar de kaart), `/mijn` (jouw klussen), `/id`, `/help`.

Herinneringen in `wrangler.toml`, in minuten, meerdere met komma's: `TELEGRAM_HERINNERING_SPOED` (standaard `10`) en `TELEGRAM_HERINNERING_OVERIG` (offerte en afspraak, standaard leeg = geen; bijvoorbeeld `240`; nooit tussen 22:00 en 08:00).

### Hoe het werkt
- Kaart en foto's gaan via de Bot API (`src/telegram.js`, `src/tg.js`).
- Een druk op een knop komt binnen op `POST /api/telegram`. Zonder of met een verkeerd geheim in de header `X-Telegram-Bot-Api-Secret-Token`: 401.
- Het **klussenbord** (`src/klussenbord.js`) is een Durable Object (`Klussenbord`, SQLite, ook in het gratis Workers-plan) dat knoppen één voor één verwerkt. Cloudflare maakt het aan bij de eerste `npx wrangler deploy` (`[[migrations]]` in `wrangler.toml`).
- De bot werkt alleen in de groep van `TELEGRAM_CHAT_ID`; uit een andere groep vertrekt hij meteen.

### Instellen (eenmalig)
1. **Bot maken.** Telegram → **@BotFather** (blauw vinkje) → `/newbot` → naam `INO Klussen` → gebruikersnaam, bijvoorbeeld `InoKlussenBot`. Je krijgt een **token** (`123456789:AA…`). Dat is geheim: niet in de chat, mail of git zetten.
2. **Groep maken (zelf, dan ben jij de eigenaar)**, bijvoorbeeld "INO klussen". Voeg de bot en je vakmensen toe; nodig alleen vakmensen uit die je kent. Groepsinstellingen:
   - **Chatgeschiedenis voor nieuwe leden: Zichtbaar.** Dan wordt het een supergroep (ID begint met `-100`) en werken de links in `/open`. Doe dit vóór stap 5, want het chat-ID verandert dan.
   - **Automatisch verwijderen: 1 maand**, zodat klantgegevens niet onbeperkt in Telegram staan. De mail in info@ blijft het archief.
3. **Bot afschermen.** @BotFather: `/setjoingroups` → je bot → **Disable**, zodat niemand de bot in een andere groep zet. Laat `/setprivacy` op Enable: de bot hoeft gewone berichten niet te lezen.
4. **Koppelen en secrets zetten.** In `INOv2\worker`:
   ```bash
   node scripts/telegram-instellen.mjs            # vraagt het token, zet de webhook, toont een webhook-geheim
   npx wrangler secret put TELEGRAM_BOT_TOKEN      # plak het token
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET # plak het geheim dat het script toonde
   npx wrangler deploy
   ```
5. **Chat-ID ophalen.** Typ in de groep `/id`; de bot antwoordt met `Chat-ID: -100…`.
   ```bash
   npx wrangler secret put TELEGRAM_CHAT_ID         # plak -100…
   ```
6. **Testen:** verstuur een spoedformulier op de site. In de groep komt `🚨 SPOED #1 · …`. Druk op 🙋 Ik pak 'm: de kaart wordt "🙋 Opgepakt door …".

Iemand stopt met samenwerken? Haal hem direct uit de Telegram-groep.

### Productiecontrole Telegram
- [ ] Offerte met foto: korte kaart `📝 OFFERTE #…` en de foto eronder. Mail in info@ komt nog steeds.
- [ ] Twee mensen drukken tegelijk op 🙋: één krijgt de klus, de ander "Te laat".
- [ ] Iemand anders dan wie de klus heeft (en niet de eigenaar) drukt op ↩️ Heropen: "Alleen … of de eigenaar kan deze klus heropenen."
- [ ] Spoed die niemand pakt: na 10 minuten "⏰ Spoed #… is nog niet opgepakt."
- [ ] Cloudflare → Workers → ino-form-api → Logs: regels als `{"evt":"telegram","formulier":"spoed","klus":3}`, zonder namen of nummers.

### Groep-ID veranderd?
Wordt de groep later een supergroep, dan zet de bot "⚠️ Nieuw chat-ID: -100…" in de groep en stuurt de kaarten zolang naar het nieuwe ID. Zet het opnieuw met `npx wrangler secret put TELEGRAM_CHAT_ID`.

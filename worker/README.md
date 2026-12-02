# Formulier-API (Cloudflare Worker `ino-form-api`)

```
ino-elektra.nl (GitHub Pages, statisch)
  quoteForm / spoedForm / appointmentForm  + Turnstile (onzichtbaar)
        │  POST https://api.ino-elektra.nl/api/form   (multipart, veld "formulier")
        ▼
Worker ino-form-api:  CORS → grootte → rate limit → honeypot → validatie → foto's → Turnstile
        │  BREVO_API_KEY (secret)
        ▼
Brevo transactional API ──► info@ino-elektra.nl  (Reply-To = klant)
                        └─► klant: bevestiging (vaste tekst, alleen als e-mail is ingevuld)
        │  daarna (als ingesteld)
        ▼
Telegram-groep van INO: kaart met de aanvraag + foto's + knoppen (klussenbord, zie onder)
```

De website blijft op GitHub Pages. Alleen het versturen van formulieren gaat via de Worker.

## Keuzes

- **Eén endpoint `POST /api/form`**. Het veld `formulier` (`offerte`, `spoed` of `afspraak`) bepaalt de validatie en de e-mail. Nieuwe formulieren voeg je toe in `src/validatie.js` en `src/mail.js`.
- **`multipart/form-data`, geen JSON**, omdat de offerte foto's kan meesturen. Hetzelfde formaat voor alle formulieren houdt de frontend eenvoudig.
- **`api.ino-elektra.nl` als eigen subdomein**. Het is net zo veilig als het gratis `…workers.dev`-adres, maar professioneler. Je domein moet dan wel via Cloudflare DNS lopen. Tot dat actief is, werkt het `workers.dev`-adres.
- **E-mailtemplates in de code, niet in Brevo**. Er zijn vier aparte templates:
  - offerte (groen, `[Offerte] …`);
  - spoed (rood, `[SPOED] Terugbelverzoek – naam – telefoon`);
  - afspraak (blauw, `[Afspraak] datum tijd – naam`);
  - klantbevestiging.

  Alle klantinvoer wordt ge-escaped. De templates staan in git, worden getest en werken meteen. In Brevo hoef je dus geen templates te maken.
- **Spoed** houdt dezelfde velden als nu (naam, telefoon, omschrijving). De klant vult geen e-mailadres in, dus er komt geen Reply-To en geen bevestigingsmail. Je belt de klant terug.

## Wat de Worker controleert

| Controle | Bij fout |
|---|---|
| Alleen HTTPS, alleen `POST` en `OPTIONS` op `/api/form` | 403 / 405 / 404 |
| Origin moet `https://ino-elektra.nl` of `www.` zijn (CORS, geen `*`) | 403 |
| Content-type `multipart/form-data` of `x-www-form-urlencoded`; ander type of JSON wordt geweigerd | 415 |
| Verzoek maximaal 12 MB | 413 |
| Rate limit: 5 per minuut per IP (IP wordt niet opgeslagen of gelogd) | 429 |
| Honeypot `_honey` gevuld | 200, maar er wordt niets verstuurd |
| Validatie per formulier: verplichte velden, e-mail, telefoon, postcode, datum, tijdslot, maximale lengtes, geen regeleinden in naam of e-mail; onbekende velden worden genegeerd | 422 + velden |
| Foto's: max. 5, 4 MB per stuk, 10 MB totaal, alleen echte JPG of PNG; EXIF/GPS wordt verwijderd; niets opgeslagen | 422 |
| Turnstile op de server (siteverify): token eenmalig geldig, hostname en formuliertype moeten kloppen | 403 |
| Brevo niet bereikbaar of fout | 502 |

Logs bevatten alleen formuliertype, uitkomst en foutcode. Nooit naam, telefoon, e-mail, IP of bericht.

### Engelse site (`/en/`)

De Engelse formulieren sturen een extra veld `taal=en` mee (gezet door `script-en.js`). Dan:
- komen foutmeldingen in het Engels terug (`src/taal.js`);
- krijgt de klant een Engelse bevestigingsmail met een link naar `ino-elektra.nl/en/`;
- staat in de mail aan info@ `[EN]` voor het onderwerp en een regel "Taal: Engels". Antwoord de klant dan in het Engels.

Elke andere waarde (of geen veld) betekent Nederlands. Na een wijziging hieraan: `npm test` en `npx wrangler deploy`.
Is de Worker nog niet opnieuw gedeployed, dan werken de Engelse formulieren gewoon, maar zijn meldingen en bevestiging nog Nederlands.

## Secrets en instellingen

| | Naam | Waar |
|---|---|---|
| **OPENBAAR** | `TURNSTILE_SITEKEY` en `FORM_ENDPOINT` | `bouw/config.py` (komen in de website) |
| **GEHEIM** | `TURNSTILE_SECRET_KEY` | `npx wrangler secret put TURNSTILE_SECRET_KEY` |
| **GEHEIM** | `BREVO_API_KEY` | `npx wrangler secret put BREVO_API_KEY` |
| instelling | `ALLOWED_ORIGINS`, `TURNSTILE_HOSTNAMES`, `MAIL_TO`, `MAIL_FROM`, `MAIL_FROM_NAME`, `BEVESTIGING_KLANT`, `BEDRIJF_*` | `wrangler.toml` (niet geheim) |

Geheimen komen **nooit** in git, HTML of JavaScript:
- lokaal testen gebeurt met `worker/.dev.vars`, dat door `.gitignore` buiten git blijft;
- `_config.yml` zorgt dat `worker/` niet op de website komt.

## Deployment: stap voor stap

Doe het in deze volgorde. De live site blijft de hele tijd werken.

### 1. Brevo (e-mail)
1. Maak een account op **brevo.com**. Typ het adres zelf in, niet via een advertentie. Kies het plan **Free**.
2. **Senders, Domains & Dedicated IPs → Domains → Add a domain**: `ino-elektra.nl`. Kies "Authenticate the domain yourself". Brevo toont nu de DNS-records: een `brevo-code` TXT, DKIM-records en een DMARC-advies. Laat dit scherm open; de records zet je in stap 4.
3. **Senders → Add a sender**: e-mail `formulier@ino-elektra.nl`, naam `Website INO`. Dit hoeft geen echte mailbox te zijn, zodra het domein geauthenticeerd is.
4. **SMTP & API → API Keys → Generate a new API key**, naam `ino-form-api`. Kopieer de sleutel; je ziet hem maar één keer.
5. Zet open- en kliktracking voor transactionele mails uit (**Transactional → Settings**), zodat je klanten niet gevolgd worden.

### 2. Cloudflare-account en Turnstile
1. Maak een gratis account op **dash.cloudflare.com**.
2. **Turnstile → Add widget**:
   - naam `INO formulieren`;
   - hostnames `ino-elektra.nl` en `www.ino-elektra.nl`;
   - **Widget mode: Managed**. Bezoekers zien meestal niets; alleen bij twijfel een vinkje, geen puzzels.
3. Noteer de **Site Key** (openbaar) en de **Secret Key** (geheim).

### 3. Worker deployen (Wrangler, vanaf je pc)
Eenmalig Node.js installeren van nodejs.org (LTS). Daarna in de map `INOv2\worker`:
```bash
npm install
npx wrangler login                          # opent de browser, log in bij Cloudflare
npx wrangler secret put TURNSTILE_SECRET_KEY   # plak de Turnstile Secret Key
npx wrangler secret put BREVO_API_KEY          # plak de Brevo API-key
npx wrangler deploy
```
`deploy` toont het adres, bijvoorbeeld `https://ino-form-api.<jouw-account>.workers.dev`. Test het met:
```bash
curl -i https://ino-form-api.<jouw-account>.workers.dev/api/form
```
Verwacht `405`, want alleen POST mag.

### 4. Domein naar Cloudflare DNS (voor `api.ino-elektra.nl`)
Je website blijft op GitHub Pages en je mail blijft bij Mijndomein. Alleen het beheer van de DNS-records verhuist.
1. Cloudflare → **Add a domain** → `ino-elektra.nl` → plan **Free**. Cloudflare leest je huidige records in.
2. **Vergelijk die lijst met de DNS-records in Mijndomein** (Mijndomein → Domeinen → DNS beheren). Alles moet er zijn, vooral:
   - **MX-records** (je mailbox) en de **SPF-TXT** (`v=spf1 …`), precies zoals bij Mijndomein;
   - de records van GitHub Pages: `A` voor `@` naar `185.199.108.153`, `.109.153`, `.110.153` en `.111.153`, en `CNAME` voor `www` naar `mumingulderen-create.github.io`. Neem over wat er nu staat; verzin niets.
   - Zet bij de GitHub Pages-records de **Proxy status op "DNS only"** (grijze wolk). Dan blijft GitHub zelf het HTTPS-certificaat regelen.
3. Voeg de Brevo-records uit stap 1.2 toe (TXT en DKIM, eventueel DMARC). Is er al een SPF-record en vraagt Brevo om SPF? Voeg dan `include:spf.brevo.com` toe aan dat **ene** record en maak geen tweede SPF-record.
4. Mijndomein → je domein → **Nameservers wijzigen** naar de twee nameservers die Cloudflare toont. Het duurt een paar minuten tot 24 uur voordat het domein in Cloudflare "Active" is.
5. Klik in Brevo op **Authenticate**. Alles moet groen worden.
6. Haal in `worker/wrangler.toml` het `#` weg voor de regel `routes = [...]` en draai opnieuw `npx wrangler deploy`. Cloudflare maakt `api.ino-elektra.nl` en het certificaat zelf aan. Maak dit DNS-record dus niet zelf.

### 5. Website koppelen
In `bouw/config.py`:
```python
FORM_ENDPOINT = "https://api.ino-elektra.nl/api/form"
TURNSTILE_SITEKEY = "0x4AAAA..."   # Site Key uit stap 2
```
Draai `python3 build.py --test`, commit en push naar INOv2.

### 6. Productiecontrole
- [ ] Offerte met foto: mail in info@ met onderwerp `[Offerte] …` en bijlage `foto-1.jpg`. "Beantwoorden" gaat naar de klant. De klant krijgt een bevestiging.
- [ ] Spoed: mail `[SPOED] Terugbelverzoek – naam – telefoon`.
- [ ] Afspraak met en zonder e-mail: met e-mail volgt een bevestiging, zonder niet.
- [ ] Mail zit niet in spam. Kijk in de mailheaders ("Origineel weergeven") naar `dkim=pass` voor `ino-elektra.nl`.
- [ ] Verplicht veld leeg: de browser houdt het tegen. Ongeldig e-mailadres zoals `a@b`: melding "Controleer de ingevulde gegevens…".
- [ ] Zes keer binnen een minuut versturen: melding "wacht een minuut".
- [ ] https://ino-elektra.nl en https://www.ino-elektra.nl werken nog, met slotje. GitHub → Settings → Pages: "Enforce HTTPS" aan.
- [ ] Cloudflare → Workers → ino-form-api → **Logs**: alleen regels als `{"evt":"verstuurd","formulier":"offerte"}`, zonder persoonsgegevens.
- [ ] Mail aan info@ komt gewoon binnen (MX goed overgenomen).

## Lokaal testen
```bash
cd worker && npm test          # validatie, foto's, CORS, Turnstile, rate limit, Brevo-fout, logs, Telegram-klussenbord
```
Met de echte Workers-runtime:
```bash
printf 'TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA\nBREVO_API_KEY=test\n' > .dev.vars
npx wrangler dev --var ALLOW_HTTP:true
```
Dit gebruikt de test-secret van Cloudflare, die altijd slaagt. `ALLOW_HTTP`, `TURNSTILE_VERIFY_URL`, `BREVO_API_URL` en `TELEGRAM_API_URL` zijn alleen voor lokaal testen; zet ze nooit in productie.

## Automatisch deployen (optioneel)
`.github/workflows/formulieren-worker.yml` draait de tests bij elke wijziging in `worker/`. Deployen doet hij alleen als je in GitHub → Settings → Secrets → Actions `CLOUDFLARE_API_TOKEN` (sjabloon "Edit Cloudflare Workers") en `CLOUDFLARE_ACCOUNT_ID` zet.

## Live Google-reviews (GET /api/reviews)

De site toont eerst de vaste score uit `bouw/config.py` en werkt die daarna bij met de actuele score, het aantal reviews en (op /reviews/) de nieuwste reviews van Google. De API-key staat alleen in Cloudflare.

1. **Google Cloud Console** → project kiezen of maken → *APIs & Services* → *Library* → **Places API (New)** inschakelen. Een betaalaccount koppelen is verplicht; met de cache blijft het gebruik ruim binnen het gratis maandvolume.
2. *Credentials* → **Create credentials → API key**. Beperk de key: *API restrictions* → alleen **Places API (New)**. (Geen website-beperking: de Worker roept Google aan, niet de browser.)
3. **Place ID** opzoeken: open https://developers.google.com/maps/documentation/places/web-service/place-id, zoek "INO Techniek en Installatie" en kopieer de ID (begint met `ChIJ`). Zet die in `wrangler.toml` bij `GOOGLE_PLACE_ID`.
4. Key als secret zetten en opnieuw deployen:
   ```
   npx wrangler secret put GOOGLE_PLACES_API_KEY
   npx wrangler deploy
   ```
5. Testen: open https://api.ino-elektra.nl/api/reviews — je ziet `"ok":true` met score en aantal.

Cache: standaard 6 uur (`REVIEWS_CACHE_SECONDS`). Werkt de Worker niet, dan blijft gewoon de vaste score uit `config.py` staan.

## Telegram-klussenbord (POST /api/telegram)

Elke aanvraag (offerte, spoed, afspraak) komt ook als **kaart** in een besloten Telegram-groep met INO en een paar vaste, betrouwbare vakmensen. Op de kaart staan alle gegevens uit het formulier (naam, telefoon, e-mail, adres, bericht), een WhatsApp-link naar de klant, een kaartlink bij een postcode en de foto's eronder. De mail naar info@ blijft altijd gaan; Telegram komt daarna. Gaat er bij Telegram iets mis, dan merkt de klant niets en staat de aanvraag gewoon in de mailbox.

### Knoppen

| Knop | Wat | Wie |
|---|---|---|
| 🙋 Ik pak 'm | De klus is van jou. Wie het eerst drukt, wint; de rest krijgt "Te laat: … heeft deze klus al". | iedereen in de groep |
| 🤝 Help mee | Je doet mee met wie de klus heeft (samen oppakken, max. 4 helpers). Nog een keer drukken = niet meer. | iedereen |
| 📅 Ingepland | De afspraak met de klant staat. | wie de klus heeft, of beheerder |
| ✅ Klaar | De klus is af. Daarna alleen nog ♻️ Heropen. | wie de klus heeft, of beheerder |
| ↩️ Geef vrij | Toch niet; de klus komt weer open en de groep krijgt een melding. | wie de klus heeft, of beheerder |
| 👤 Toewijzen | Kies iemand uit de groep; die krijgt een melding met zijn naam. | beheerder |
| ❌ Vervalt | Klant haakt af, dubbele aanvraag, enz. | beheerder |

**Beheerder** = de eigenaar en de beheerders van de Telegram-groep (Telegram-instelling, de bot vraagt het zelf na). Wil je iemand beheerder maken zonder Telegram-beheerdersrechten, zet dan zijn Telegram-ID in `TELEGRAM_BEHEERDERS` (komma's ertussen).

Opdrachten in de groep: `/open` (alles wat nog loopt, met link naar de kaart), `/mijn` (jouw klussen), `/id`, `/help`.

**Herinneringen:** pakt niemand een spoedklus, dan meldt de bot dat na 10 en na 30 minuten in de groep. Offerte en afspraak: na 4 uur, maar niet tussen 22:00 en 08:00 (dan om 8 uur). Aanpassen in `wrangler.toml` (`TELEGRAM_HERINNERING_SPOED`, `TELEGRAM_HERINNERING_OVERIG`, minuten; leeg = uit).

### Hoe het werkt
- De Worker zet de kaart met de Bot API in de groep (`sendMessage` met knoppen, foto's als antwoord eronder).
- Een druk op een knop stuurt Telegram naar `POST /api/telegram`. De Worker controleert het geheim in de header `X-Telegram-Bot-Api-Secret-Token`; zonder of met een verkeerd geheim: 401.
- Wie welke klus heeft, staat in het **klussenbord**: een Durable Object (`Klussenbord`, SQLite-opslag, ook in het gratis Workers-plan). Alle knoppen lopen daar één voor één doorheen, dus twee mensen kunnen nooit tegelijk dezelfde klus krijgen. Cloudflare maakt het bord zelf aan bij de eerste `npx wrangler deploy` (staat in `wrangler.toml` onder `[[migrations]]`).
- Op het bord staan **geen klantgegevens**: alleen klusnummer, soort, status, wie (Telegram-naam en -ID van de vakmensen), tijden en het bericht-ID. Afgeronde klussen gaan na 90 dagen van het bord. De klantgegevens staan alleen in het Telegram-bericht en in de mail.
- De bot werkt alleen in de groep van `TELEGRAM_CHAT_ID`. Zet iemand hem in een andere groep, dan vertrekt hij meteen.
- Logs bevatten alleen klusnummer, soort en foutcodes, nooit klantgegevens of het token.

### Instellen (eenmalig)
1. **Bot maken.** Open in Telegram **@BotFather** (blauw vinkje) → `/newbot` → naam `INO Klussen` → gebruikersnaam, bijvoorbeeld `InoKlussenBot`. Je krijgt een **token** (`123456789:AA…`). Dat is geheim: niet in de chat, mail of git zetten.
2. **Groep maken.** Nieuwe groep, bijvoorbeeld "INO klussen". Voeg de bot en je vakmensen toe. In de groepsinstellingen:
   - **Chatgeschiedenis voor nieuwe leden: Zichtbaar.** Dan wordt het een supergroep (ID begint met `-100`) en werken de links in `/open`. Doe dit vóór stap 5, want het chat-ID verandert dan.
   - **Automatisch verwijderen: 1 maand.** Zo blijven klantgegevens niet onbeperkt in Telegram staan (staat ook zo in de privacyverklaring). De mail in info@ blijft het archief.
   - Alleen jij (en wie je vertrouwt) is beheerder. Nodig alleen vakmensen uit die je kent.
3. **Bot afschermen.** Bij @BotFather: `/setjoingroups` → kies je bot → **Disable**. Nu kan niemand de bot meer in een andere groep zetten. (`/setprivacy` laat je op Enable staan: de bot hoeft gewone berichten niet te lezen.)
4. **Koppelen en secrets zetten.** In de map `INOv2\worker`:
   ```bash
   node scripts/telegram-instellen.mjs            # vraagt het token, zet de webhook, toont een webhook-geheim
   npx wrangler secret put TELEGRAM_BOT_TOKEN      # plak het token
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET # plak het geheim dat het script toonde
   npx wrangler deploy
   ```
5. **Chat-ID ophalen.** Typ in de groep `/id`. De bot antwoordt met `Chat-ID van deze chat: -100…`. Zet dat ID:
   ```bash
   npx wrangler secret put TELEGRAM_CHAT_ID         # plak -100…
   ```
6. **Iedereen één keer `/id` laten typen** in de groep. Dan kent de bot hun naam voor 👤 Toewijzen. (Wie later een knop gebruikt of lid wordt, komt er vanzelf bij.)
7. **Testen:** verstuur een spoedformulier op de site. In de groep komt `🚨 SPOED #1 …`. Druk op 🙋 Ik pak 'm: de status wordt "Genomen door …".

Iemand stopt met samenwerken? Haal hem direct uit de Telegram-groep. Hij gaat dan ook van de lijst voor Toewijzen.

### Productiecontrole Telegram
- [ ] Offerte met foto: kaart `📝 OFFERTE #…` met alle gegevens en de foto als antwoord eronder. Mail in info@ komt nog steeds.
- [ ] Twee mensen drukken tegelijk op 🙋: één krijgt de klus, de ander "Te laat".
- [ ] Iemand die de klus niet heeft, drukt op ✅ Klaar: "Alleen … of de beheerder kan dit."
- [ ] Spoed die niemand pakt: na 10 minuten "⏰ Spoed #… wacht al 10 min".
- [ ] Cloudflare → Workers → ino-form-api → Logs: regels als `{"evt":"telegram","formulier":"spoed","klus":3}`, zonder namen of nummers.

### Groep-ID veranderd?
Wordt de groep later alsnog een supergroep, dan krijgt hij een nieuw ID. De bot zet dan "⚠️ Deze groep heeft een nieuw chat-ID: -100…" in de groep en stuurt de kaarten zolang naar het nieuwe ID. Zet `TELEGRAM_CHAT_ID` opnieuw met `npx wrangler secret put TELEGRAM_CHAT_ID`.

### Lokaal proberen
`npx wrangler dev` met `--var TELEGRAM_API_URL:http://127.0.0.1:<poort>` laat alle Telegram-verzoeken naar een eigen testserver gaan, zodat je zonder echte bot kunt testen. Gebruik `--var TELEGRAM_HERINNERING_SPOED:1` om de herinnering na één minuut te zien.

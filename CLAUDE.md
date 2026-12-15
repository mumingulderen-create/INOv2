# Regels voor AI-assistenten (Claude, Google AI Studio) — ino-elektra.nl

Dit is het enige regelbestand. Geef het mee aan elke AI die aan de site werkt. Uitleg voor mensen (wat staat waar, hoe bouwen): `README.md`. Formulier-backend: `worker/README.md`.

## Taakverdeling
- Claude werkt alleen in **INOv2**. Google AI Studio werkt alleen in **v1** (Ino-elektra). Niet door elkaar heen, anders overschrijven we elkaars werk.
- Eerst een voorstel aan de eigenaar, pas uitvoeren na akkoord. Niets live zetten zonder dat de eigenaar letterlijk "zet live" zegt.

## Werkwijze
- Bewerk alleen de bron: `content/`, `bouw/`, `assets/`, `worker/`. Alles in de root (`*.html`, `*/index.html`, `style.css`, `script.js`, `wizard.*`, `reviews.*`, `rekenhulp.*`, `formulier.js`, `sitemap.xml`, `robots.txt`, `img/`, `qr/`, `fonts/`) is gegenereerd.
- Bedrijfsgegevens, prijzen, aanrijtijden, Google-score en reviews staan **alleen** in `bouw/config.py`. In teksten altijd placeholders (`{{uur_dag}}`, `{{groepenkast_1f}}`, `{{aanrijtijd_utrecht}}`, `{{google_score}}` …); in `bouw/wijken.py` en `bouw/storingen.py` met enkele accolades (`{uur_dag}`).
- Na elke wijziging `python3 build.py --test` (zonder playwright: `python3 build.py`) en alle aandachtspunten oplossen vóór je commit. Na wijzigingen in `worker/`: `cd worker && npm test`.

## Bevestigd door de eigenaar
- Prijzen van de live site kloppen. Groepenkast all-in: 1-fase € 695, 3-fase € 815 (de calculator rekent met dezelfde bedragen).
- Perilex-stekker aansluiten € 120 (`perilex_aansluiten`), nieuwe kookgroep € 150 (`perilex_kookgroep`). Er bestaat geen € 275.
- Zaterdag, zondag, feestdagen en 22:00–08:00: nachttarief.
- Aanrijtijd vanuit Overvecht: gemeente Utrecht 5–30 min, daarbuiten 15–40 min (`AANRIJTIJD`). Geen andere tijden noemen.
- **Niet** NEN 1010-gecertificeerd, wel werken **volgens** NEN 1010. **Wel** NEN 3140-gecertificeerd.
- Ruim 85% van de storingen is binnen het eerste uur opgelost.
- Engels spreken: bevestigd (6 nov 2026). Prijzen op de homepage volgen `config.py` (geen losse bedragen meer); thuisbatterij aansluiten richtprijs `thuisbatterij_min`/`thuisbatterij_max` (€ 350–750); fabrieksgarantie materialen 2 jaar.
- Vakmanschap (bevestigd 26 sept 2026): MBO Monteur Laagspanningsdistributie (Crebo 25769, Techniek College Rotterdam), STIPEL VP LS-netten (BEI BLS), 2,5 jaar monteur bij Stedin, VP bij Heijmans en Liander, 4 jaar zelfstandig. LinkedIn: `BEDRIJF["linkedin"]`.
- Google: 5,0 uit 46 reviews (23 okt 2026), `google_score`/`google_aantal`. KvK 86669346.
- Werkgebied: Utrecht met alle wijken, Maarssen, Nieuwegein, Vianen, Breukelen, Houten, Zeist, IJsselstein, De Bilt, Woerden, Amersfoort, Veenendaal. Niets daarbuiten zonder akkoord.
- Klussen verdelen (2 dec 2026): elke aanvraag gaat ook naar een besloten Telegram-groep met INO en hooguit vijf betrouwbare vakmensen, met alle gegevens direct in de groep. Wie als eerste oppakt, heeft de klus; heropenen kan alleen wie de klus heeft of de eigenaar (maker van de groep). Zo weinig mogelijk tekst in de groep. Zie "Telegram-klussenbord" hieronder.
- INO IT (https://ino-it.nl/, bevestigd 15 dec 2026) is onderdeel van hetzelfde bedrijf (KvK 86669346): wifi, netwerk, camera's, mail en AI. URL in `BEDRIJF["ino_it"]`. Link alleen als kaart op /contact/ en /en/contact/, niet in header of footer. Geen prijzen of claims van ino-it.nl overnemen.
- Voltfix Elektrotechniek (Amsterdam, eigenaar Hassan) is een bevriende elektricien. Link alleen op /werkgebied/ (#collega-netwerk) en /contact/, nooit in header of footer. Geen claims over hun diensten.

## Nooit doen
- Reviews, namen, cijfers, certificaten, claims of aanrijtijden verzinnen. Bij twijfel: vragen.
- `AggregateRating`- of `Review`-schema over het eigen bedrijf. Score alleen zichtbaar tonen.
- Microdata (`itemprop`). Structured data komt alleen uit `bouw/layout.py` (JSON-LD; FAQ-schema automatisch uit `.faq-q`/`.faq-a`).
- Uitleg hoe klanten zelf aan de groepenkast of leidingen werken (de bestaande veilige eerste stappen op storingspagina's niet uitbreiden).
- Wijkpagina's maken door alleen de plaatsnaam te wisselen (doorway pages). Elke wijk: eigen woningtypes, buurten, klussen en FAQ; `"praktijk"` alleen met echte klussen.
- Sitewide links naar andere bedrijven.
- Symbolen (★, ✓, ►), emoji, telefoonnummers, hoofdletters als nadruk of claims die niet op de landingspagina staan in Google Ads-teksten (15 dec 2026: kop "5.0 ★ op Google (46+ Reviews)" valt onder het Google-beleid Punctuation and symbols). Score als "5,0 sterren op Google" met waarden uit `config.py`. Regels, bronnen en controlescript: `.claude/skills/ino-google-ads/`.
- Google Analytics of de Google Ads-tag laden vóór akkoord in de cookiemelding (`bouw/layout.py` + `assets/extra/cookies.js`). Ook niet: een 'ja' uit de oude melding (één schakelaar, tekst "geen advertenties") als toestemming voor Google Ads behandelen.
- Secrets (API-keys, wachtwoorden) in de repo, HTML of JavaScript.
- Een beheer-/CRM-/inlogpagina op de publieke site zetten. Een login in client-side JavaScript is schijnbeveiliging (met één console-regel te omzeilen) en klantgegevens in localStorage zijn niet AVG-veilig. CRM hoort in een afgeschermd hulpmiddel (Brevo CRM, Moneybird). /beheer/ is om die reden uit v2 verwijderd (24 okt 2026); niet opnieuw toevoegen.

## Twee talen (NL en EN, sinds 6 nov 2026)
- Elke pagina bestaat in het Nederlands (`/pagina/`) en het Engels (`/en/page/`). Vlag-schakelaar NL | EN in de header; navigeren blijft in dezelfde taal.
- Engelse bron: `content/en/<zelfde bestandsnaam als NL>.html`, `bouw/wijken_en.py`, `bouw/storingen_en.py`. Slugkoppeling en kruimelpadnamen: `bouw/taal.py`. Sjablonen: `L("nl", "en")` en `pad("/nl-pad/")`. Scripts: `bouw/vertaling_js.py` maakt `script-en.js` e.d.
- Pas je een Nederlandse tekst aan, pas dan de Engelse tegenhanger ook aan. Nieuwe pagina: slug in `EN_SLUG` + Engels bestand. De build waarschuwt bij een ontbrekende vertaling, bij links naar de andere taal en bij JS-teksten die niet meer gevonden worden.
- In het Engels dezelfde regels: alleen placeholders voor prijzen, geen nieuwe claims, Brits Engels, you-vorm. Reviews alleen origineel of als vertaling gemarkeerd ("translated from Dutch"). "English spoken" is bevestigd door de eigenaar (6 nov 2026) en staat op de Engelse site (bovenbalk, homepage, spoed, contact, offerte, wijken, FAQ, `knowsLanguage` in JSON-LD).
- Formulieren op `/en/` sturen `taal=en`; de Worker geeft dan Engelse meldingen en een Engelse bevestiging (`worker/src/taal.js`), de mail aan info@ krijgt `[EN]`.

## SEO en tekst
- Title ≤ 60 tekens, description 120–160, precies één H1 met zoekwoord.
- Je/jij-vorm, zakelijk-vriendelijk, korte zinnen, duidelijke prijzen.
- Interne links altijd met slash (`/offerte/`). `/pagina.html` is een doorverwijzing naar `/pagina/`.

## Code en snelheid
- Budgetten: `style.css` 55 KB, `script.js` 30 KB, pagina 80 KB HTML (build waarschuwt).
- CSS/JS voor één pagina: `assets/extra/<naam>.css|js` + front-matter `"extra": ["<naam>"]` (nu: `wizard` en `formulier` op /offerte/, `formulier` op /afspraak/ en spoed, `reviews` op /reviews/, `rekenhulp` op /tarieven/).
- Geen externe scripts of fonts (Inter staat lokaal), behalve Cloudflare Turnstile op de formulierpagina's. Geen `backdrop-filter` of zware animaties.
- Afbeeldingen: origineel in `assets/foto/`, altijd met beschrijvende `alt`; de build maakt WebP-varianten en ruimt varianten van verwijderde foto's op.
- SVG-beelden (zoals het SBB-beeldmerk) ook in `assets/foto/`; de build kopieert ze ongewijzigd naar `img/`. Nooit los in `img/` zetten: de build ruimt dat op.
- Donkere weergave (11 nov 2026): volgt automatisch de instelling van het toestel (`prefers-color-scheme`). Met de knop naast NL | EN in de menubalk kiest de bezoeker zelf licht of donker; die keuze staat in `localStorage` (`ino_thema`) en wordt in de `<head>` toegepast vóór de pagina tekent. De build leidt `donker.css` af uit `style.css`, `assets/extra/*.css`, `<style>`-blokken en inline stijlen (`bouw/donker.py`). Ontwerp dus gewoon licht in `style.css`; klopt iets niet in het donker, voeg dan een regel toe aan `HANDMATIG` in `bouw/donker.py`. De kaart op /werkgebied/ blijft licht.
- Mobiel: geen pagina breder dan 390 px (`build.py --test` controleert dit).
- Conditioneel blok: `<!--ALS sleutel-->…<!--/ALS-->` toont alleen als `BEDRIJF[sleutel]` gevuld is.
- Rekenhulp storingskosten alleen op /tarieven/ (op spoed moet de klant direct kunnen bellen).
- Cookiemelding (12 nov 2026): `assets/extra/cookies.js` (Engels via `vertaling_js.py`), door `initCookies` in `assets/script.js` alleen geladen zonder geldige keuze of na een klik op Cookie-instellingen. Eerste laag (13 nov 2026, akkoord eigenaar): kop "Help je ons even?", korte uitleg (klein elektrabedrijf uit Utrecht, via Google zien wat werkt), knoppen "Alleen noodzakelijk" en "Akkoord" even groot naast elkaar, linkje "Zelf kiezen". Daarachter drie rijen: noodzakelijk (altijd aan), statistieken = Google Analytics, advertentiemeting = Google Ads; apart te kiezen, nooit vooraf aan; de accepteerknop heet dan "Alles accepteren". Weigeren moet even makkelijk blijven als accepteren (AP). In `bouw/layout.py`: Consent Mode v2 standaard alles `denied`, `ad_personalization` altijd `denied`, keuze `ino_cookies` = `{"stat","ads"}` 365 dagen geldig, verlopen of oude `ja` = opnieuw vragen. Intrekken: meten stopt, `_ga*`/`_gcl_*` weg, pagina herlaadt. Meten: `track()` alleen met statistieken, `trackAds()` alleen met advertentiemeting. Nieuwe cookie of opslag? Ook de tabel op /privacy/ en /en/privacy/ bijwerken. Test: `bouw/test_cookies.py` (draait in `build.py --test`, Google en Worker nagebootst).
- /review/ (noindex) stuurt door naar `google_review_url`; QR-code en A6-kaart: `assets/qr/` → /qr/.
- Formulieren (quoteForm, spoedForm, appointmentForm) → Turnstile → Cloudflare Worker `ino-form-api` (`worker/`, `POST https://api.ino-elektra.nl/api/form`) → Brevo → info@ino-elektra.nl + bevestiging klant. Geen FormSubmit. Secrets `TURNSTILE_SECRET_KEY` en `BREVO_API_KEY` alleen in Cloudflare. Nieuwe formuliervelden ook toevoegen aan de witte lijst in `worker/src/validatie.js` (en zo nodig aan de kaart in `worker/src/telegram.js`).
- Telegram-klussenbord (2 dec 2026): na de mail zet de Worker de aanvraag als korte kaart in de Telegram-groep (`worker/src/telegram.js`, `tg.js`). Eén knop: "🙋 Ik pak 'm" (wie het eerst drukt); daarna "↩️ Heropen" (alleen wie de klus heeft of de eigenaar = maker van de groep, of `TELEGRAM_EIGENAAR`; groepsbeheerders niet). Weinig tekst: kaart wordt bijgewerkt, foto's zonder onderschrift, bericht max. 1000 tekens, extra regel alleen bij heropenen en één spoedherinnering na 10 min. Geen extra knoppen of meldingen toevoegen zonder akkoord. Knoppen → `POST /api/telegram` (geheim in header) → Durable Object `Klussenbord` (`worker/src/klussenbord.js`, atomair claimen). Regels: de mail blijft altijd de basis (Telegram pas daarna, fout = geen gevolg voor de klant); op het bord **geen klantgegevens** opslaan (die staan alleen in het Telegram-bericht en de mail); opmaak via entities, nooit `parse_mode`; secrets `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_CHAT_ID` alleen in Cloudflare. De privacyverklaring (NL en EN) noemt de groep en "automatisch verwijderen na een maand"; verandert dat, pas de tekst aan. Uitleg en instellen: `worker/README.md`.

## Nog open (eigenaar)
- Google Ads (11 nov 2026): `GOOGLE_ADS_ID` in `config.py` laadt samen met GA4 na akkoord. Bellen, WhatsApp, een verstuurd formulier en WhatsApp in de offerte-wizard (één keer per pagina) sturen de gebeurtenis `conversion_event_contact`, alleen met toestemming voor advertentiemeting; dubbel tikken telt één keer; dat is de naam uit het gebeurtenisfragment van de conversieactie CONTACT in Google Ads (geen `send_to` met label). In Google Ads (gecontroleerd 12 nov 2026) is CONTACT een import uit Google Analytics (GA4-gebeurtenis `conversion_event_contact`, primair): hij telt dus alleen als GA4 de gebeurtenis krijgt, d.w.z. bij toestemming voor statistieken én advertentiemeting. De actie "Contact" (kleine letters, GA4-gebeurtenis `ads_conversion_Contact_1` = pagina /contact laden) is geen lead en hoort secundair. Google Ads-tag: `AW-18443669404` (bevestigd 13 nov 2026 in Google Ads > Gegevensbeheer > Google-tag, container GTM-KB8W4CM4). Eerder stond hier `AW-7124503256`: dat is het accountnummer 712-450-3256 en gaf 0 hits. Geen Tag Manager-code (GTM-…) op de site zetten: de tag laadt via `bouw/layout.py` pas na toestemming. Nog niet bevestigd: of Google Ads de conversie ontvangt. Ankers voor sitelinks op de homepage: `#groepenkast`, `#kookgroep`, `#laadpaal`, `#storing`, `#contact`. Cookiemelding en /privacy/ noemen Google Ads.
- Formulieren zijn ACTIEF (bevestigd eigenaar 24 okt 2026): Brevo, Turnstile en Worker `ino-form-api` op `api.ino-elektra.nl` draaien; `FORM_ENDPOINT` en `TURNSTILE_SITEKEY` staan ingevuld in `config.py`. Secrets alleen in Cloudflare. Achtergrond/onderhoud: `worker/README.md`.
- Live Google-reviews: `GET /api/reviews` in de Worker staat klaar (`worker/src/reviews.js`). Place ID staat in `wrangler.toml` (servicegebied-bedrijf: alleen vindbaar met `includePureServiceAreaBusinesses`). Eigenaar moet nog: secret `GOOGLE_PLACES_API_KEY` zetten en Worker deployen (`worker/README.md`). Score/aantal in HTML met `data-g="score"`/`data-g="aantal"`; vaste waarden in `config.py` blijven de terugval.
- `BEDRIJF["werkspot"]` (URL; het Werkspot-blok blijft verborgen tot dit is ingevuld), eventueel `btw`.
- Echte foto's (`assets/foto/`) en echte praktijkvoorbeelden per wijk.
- Engelse site: Worker opnieuw deployen (`cd worker && npx wrangler deploy`) voor Engelse foutmeldingen en bevestigingsmail.
- Telegram-klussenbord (gebouwd 2 dec 2026, nog niet actief): eigenaar moet bot maken bij @BotFather, groep maken (geschiedenis zichtbaar, **automatisch verwijderen 1 maand**, `/setjoingroups` uit), `node scripts/telegram-instellen.mjs`, de drie Telegram-secrets zetten en deployen (`worker/README.md`, "Telegram"). Zolang de secrets leeg zijn, werken de formulieren zoals eerst. De privacytekst over de groep staat al in INOv2.
- Nog bevestigen door eigenaar (staat al op de site, niet uitgebreid): samenwerking met stratenmakers (/tuinverlichting-buitenelektra/), staffelkorting bij 3+ stopcontacten (/frezen-stopcontacten-verleggen/), "offerte doorgaans binnen 24 uur" (/tarieven/), betalen via betaalverzoek of factuur (/spoed/, /faq/).
- Aanrijtijd 15–40 min geldt voor "buiten de gemeente Utrecht"; voor Amersfoort en Veenendaal niet noemen tot de eigenaar dat bevestigt.
- Nieuwe dienstpagina's (15 okt 2026, v2-concept, eigenaar past later aan): /buitengesloten-cilinder-vervangen/, /slim-deurslot-installeren/, /videodeurbel-installeren/, /inductiekookplaat-aansluiten/, /tv-ophangen/, /mv-box-vervangen/. Nog geen vaste prijzen; ze rekenen op uurtarief (+ materiaal apart). Vaste prijzen alleen toevoegen in `config.py` na opgave eigenaar. Nog bevestigen: legitimatiecheck bij deur openen, SKG-cilinder als optie, buitensluiting ook 's avonds/weekend, plaat inbouwen op uurtarief, beugel door klant of in overleg.
- /aardpen-slaan/ (22 okt 2026): bevestigd KLIC-melding vooraf, meestal binnen één dagdeel klaar, altijd een meetrapport. Prijs: alleen "offerte op aanvraag" + schouw, geen bedragen. Niet gebruiken: pneumatisch/machinaal slaan, "officieel certificaat", 166 ohm, 6–15 meter. "Erkend installateur" pas toevoegen als de eigenaar de organisatie (en nummer) heeft opgegeven; tot dan "NEN 3140-gecertificeerd, werkt volgens NEN 1010".

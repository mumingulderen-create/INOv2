# Regels voor AI-assistenten (Claude, Google AI Studio): ino-elektra.nl

Geef dit bestand en `docs/` mee aan elke AI die aan de site werkt. Lees erbij als je taak eraan raakt:
- `README.md`: wat staat waar, placeholders, bouwen
- `docs/techniek.md`: CSS/JS, budgetten, afbeeldingen, donkere weergave, mobiel
- `docs/engels.md`: Engelse site (`/en/`)
- `docs/cookies-en-google-ads.md`: cookiemelding, Analytics, Google Ads, conversies
- `docs/open-punten.md`: wat de eigenaar nog moet doen of bevestigen, en wat tot dan niet op de site mag. Lees dit vóór je een claim, prijs of dienstpagina wijzigt.
- `worker/README.md`: formulieren, live reviews, Telegram-klussenbord

## Taakverdeling
- Claude werkt alleen in **INOv2**, Google AI Studio alleen in **v1** (Ino-elektra). Niet door elkaar heen, anders overschrijven we elkaars werk.
- Eerst een voorstel aan de eigenaar, pas uitvoeren na akkoord. Niets live zetten zonder dat de eigenaar letterlijk "zet live" zegt.

## Werkwijze
- Bewerk alleen de bron: `content/`, `bouw/`, `assets/`, `worker/`. Gegenereerd in de root, dus niet met de hand aanpassen: `*.html`, `*/index.html`, `style.css`, `donker.css`, `script.js`, `wizard.*`, `reviews.*`, `rekenhulp.*`, `formulier.js`, `cookies.js`, `*-en.js`, `sitemap.xml`, `robots.txt`, `img/`, `qr/`, `fonts/`.
- Bedrijfsgegevens, prijzen, aanrijtijden, Google-score en reviews staan **alleen** in `bouw/config.py`. In teksten altijd placeholders (`{{uur_dag}}`, `{{groepenkast_1f}}`, `{{aanrijtijd_utrecht}}`, `{{google_score}}` …); in `bouw/wijken.py` en `bouw/storingen.py` met enkele accolades (`{uur_dag}`).
- Pas je een Nederlandse tekst aan, pas dan ook de Engelse tegenhanger aan (`docs/engels.md`).
- Na elke wijziging `python3 build.py --test` (zonder playwright: `python3 build.py`) en alle aandachtspunten oplossen vóór je commit. Na wijzigingen in `worker/`: `cd worker && npm test`.

## Bevestigd door de eigenaar
- Prijzen van de live site kloppen; ook de homepage volgt `config.py` (geen losse bedragen).
- Groepenkast all-in: 1-fase € 695, 3-fase € 815 (calculator rekent met dezelfde bedragen).
- Perilex-stekker aansluiten € 120 (`perilex_aansluiten`), nieuwe kookgroep € 150 (`perilex_kookgroep`). Er bestaat geen € 275.
- Thuisbatterij aansluiten: richtprijs € 350–750 (`thuisbatterij_min`/`thuisbatterij_max`). Fabrieksgarantie materialen: 2 jaar.
- Zaterdag, zondag, feestdagen en 22:00–08:00: nachttarief.
- Aanrijtijd vanuit Overvecht (`AANRIJTIJD`): gemeente Utrecht 5–30 min, daarbuiten 15–40 min. Geen andere tijden noemen. Voor Amersfoort en Veenendaal geen aanrijtijd noemen tot de eigenaar die bevestigt.
- **Niet** NEN 1010-gecertificeerd, wel werken **volgens** NEN 1010. **Wel** NEN 3140-gecertificeerd.
- Ruim 85% van de storingen is binnen het eerste uur opgelost.
- Engels spreken (6 nov 2026).
- Vakmanschap (26 sept 2026): MBO Monteur Laagspanningsdistributie (Crebo 25769, Techniek College Rotterdam), STIPEL VP LS-netten (BEI BLS), 2,5 jaar monteur bij Stedin, VP bij Heijmans en Liander, 4 jaar zelfstandig. LinkedIn: `BEDRIJF["linkedin"]`.
- Google: 5,0 uit 46 reviews (23 okt 2026), `google_score`/`google_aantal`. KvK 86669346.
- Werkgebied: Utrecht met alle wijken, Maarssen, Nieuwegein, Vianen, Breukelen, Houten, Zeist, IJsselstein, De Bilt, Woerden, Amersfoort, Veenendaal. Niets daarbuiten zonder akkoord.
- Klussen verdelen (2 dec 2026): elke aanvraag gaat ook, met alle gegevens, naar een besloten Telegram-groep met INO en hooguit vijf betrouwbare vakmensen. Regels: `worker/README.md`, "Telegram-klussenbord".
- INO IT (https://ino-it.nl/, 15 dec 2026) is onderdeel van hetzelfde bedrijf (KvK 86669346): wifi, netwerk, camera's, mail en AI. URL in `BEDRIJF["ino_it"]`. Link alleen als kaart op /contact/ en /en/contact/, niet in header of footer. Geen prijzen of claims van ino-it.nl overnemen.
- Voltfix Elektrotechniek (Amsterdam, eigenaar Hassan) is een bevriende elektricien. Link alleen op /werkgebied/ (#collega-netwerk) en /contact/, nooit in header of footer. Geen claims over hun diensten.

## Nooit doen
- Reviews, namen, cijfers, certificaten, claims of aanrijtijden verzinnen. Bij twijfel: vragen.
- `AggregateRating`- of `Review`-schema over het eigen bedrijf. Score alleen zichtbaar tonen.
- Microdata (`itemprop`). Structured data komt alleen uit `bouw/layout.py` (JSON-LD; FAQ-schema automatisch uit `.faq-q`/`.faq-a`).
- Uitleg hoe klanten zelf aan de groepenkast of leidingen werken (de bestaande veilige eerste stappen op storingspagina's niet uitbreiden).
- Wijkpagina's maken door alleen de plaatsnaam te wisselen (doorway pages). Elke wijk: eigen woningtypes, buurten, klussen en FAQ; `"praktijk"` alleen met echte klussen.
- Sitewide links naar andere bedrijven.
- In Google Ads-teksten: symbolen (★, ✓, ►), emoji, telefoonnummers, hoofdletters als nadruk of claims die niet op de landingspagina staan (15 dec 2026: kop "5.0 ★ op Google (46+ Reviews)" valt onder het Google-beleid Punctuation and symbols). Score als "5,0 sterren op Google" met waarden uit `config.py`. Regels, bronnen en controlescript: `.claude/skills/ino-google-ads/`.
- Google Analytics of de Google Ads-tag laden vóór akkoord in de cookiemelding, of een 'ja' uit de oude melding (één schakelaar, tekst "geen advertenties") als toestemming voor Google Ads behandelen.
- Externe scripts of fonts laden (Inter staat lokaal), behalve Cloudflare Turnstile op de formulierpagina's.
- Secrets (API-keys, wachtwoorden) in de repo, HTML of JavaScript. Die van de Worker staan alleen in Cloudflare.
- Een beheer-/CRM-/inlogpagina op de publieke site zetten: een login in client-side JavaScript is schijnbeveiliging en klantgegevens in localStorage zijn niet AVG-veilig. CRM hoort in een afgeschermd hulpmiddel (Brevo CRM, Moneybird). /beheer/ is daarom verwijderd (24 okt 2026); niet opnieuw toevoegen.

## SEO en tekst
- Title ≤ 60 tekens, description 120–160, precies één H1 met zoekwoord.
- Je/jij-vorm, zakelijk-vriendelijk, korte zinnen, duidelijke prijzen.
- Interne links altijd met slash (`/offerte/`). `/pagina.html` is een doorverwijzing naar `/pagina/`.

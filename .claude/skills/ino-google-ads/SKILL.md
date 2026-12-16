---
name: ino-google-ads
description: "Gebruik bij alles rond Google Ads voor ino-elektra.nl - advertentieteksten (koppen, beschrijvingen), sitelinks, highlights, website-informatie, prijsextensies, oproep- en locatie-extensies, afgekeurde advertenties (beperkt, afgekeurd, sterretje of emoji in een kop) en de koppeling tussen advertenties en de website (landingspagina's, conversies, cookies)."
---

# INO Google Ads — advertenties die Google goedkeurt en die kloppen met de site

Antwoord kort en in het Nederlands. De advertenties staan in het Google Ads-account van de eigenaar, **niet in de repo**. Claude kan niet in dat account: je levert gecontroleerde tekst die de eigenaar zelf plakt, en je zegt precies waar.

## Werkwijze
1. Lees `CLAUDE.md` (bevestigde feiten, "Nooit doen", Google Ads-sectie) en `bouw/config.py` (`BEDRIJF`, `TARIEVEN`, `AANRIJTIJD`). Daar staan score, aantal reviews, prijzen en aanrijtijden. Nooit uit je hoofd.
2. Schrijf de teksten in het invoerformaat van het controlescript (zie `voorbeelden/zoekadvertentie-utrecht.txt`, Engels: `voorbeelden/zoekadvertentie-utrecht-en.txt`). Elke claim in een kop moet op de final URL van die advertentie staan, niet alleen ergens anders op de site.
3. Controleer, vanuit de map INOv2:
   `python3 .claude/skills/ino-google-ads/scripts/check_ads.py jouwbestand.txt` (Engels: `--taal en`)
   Los elke FOUT op tot "Geen fouten gevonden". LET OP = zelf nakijken.
   Het script vergelijkt bedragen, aanrijtijden en score met `config.py` en kijkt of sitelink- en prijspagina's bestaan en het bedrag tonen.
   Werk je met de geüploade versie van deze skill (niet uit de repo)? Draai dan `scripts/check_ads.py` uit de map van deze skill met `--config <map INOv2>/bouw/config.py`.
4. Geef de eigenaar de tekst plus waar die in Google Ads hoort (Advertenties, Componenten > Sitelinks / Highlights / Website-informatie / Prijs / Oproep / Locatie).
5. Nieuwe claim nodig? Eerst vragen. Niets verzinnen.

## Regels van Google (gelezen op support.google.com, 15 dec 2026)
- **Tekens.** Geen ★ ☆ ⭐ ✓ ► • → of emoji in koppen, beschrijvingen of extensies. Beleid *Punctuation and symbols*: niet toegestaan zijn "non-standard symbols or characters like bullet points or asterisks", "symbols ... that don't adhere to their true meaning" en "invalid or unsupported characters" (emoji). Uitzondering: een `*` voor sterrenclassificatie ("5* hotel"), en alleen na een reviewverzoek. Voor INO: laat elk symbool weg en schrijf **"5,0 sterren op Google"** of **"5,0 uit 46 Google-reviews"** (getallen uit config).
- **Leestekens.** Geen herhaalde leestekens (`!!`, `??`, `..`). Geen uitroepteken en geen leesteken vooraan in sitelinks, highlights, website-informatie of prijzen. In koppen geen uitroepteken (veilige keuze), in de hele advertentie hooguit één.
- **Hoofdletters.** Geen woorden in hoofdletters als nadruk (`GRATIS`, `SPOED`). Gewone afkortingen (INO, NEN, SBB, KvK) mogen.
- **Telefoonnummer** nooit in de tekst: gebruik een oproepextensie. Het nummer moet geverifieerd zijn en op de website staan (staat in header en footer).
- **Stijl.** Geen "klik hier", geen opsommingen, spaties correct, tekst niet afgebroken, gewone spelling (NL: `5,0`, EN: `5.0`).
- **Herhaling.** Een extensie mag de advertentietekst niet herhalen; highlights niet elkaar of sitelinks; geen dubbele waarden in website-informatie. Zelfde of bijna zelfde sitelinktekst wordt maar één keer getoond.
- **Claims.** Alles moet kloppen en op de landingspagina te vinden zijn: beleid *Misrepresentation* (o.a. *Unreliable claims*, *Unavailable offers*: "promoting a price that is inaccurate", *Misleading ad design*: "inconsistencies between the ad and the landing page"). Geen "beste", "nr. 1", "goedkoopste": daar is geen bron voor.
- **Bestemming.** Zelfde domein (ino-elektra.nl), pagina geeft 200, is crawlbaar voor Google AdsBot (`robots.txt` mag AdsBot niet blokkeren) en is geen mailto- of downloadlink.

### Limieten
| Onderdeel | Max | Aantal |
|---|---|---|
| Kop (RSA) | 30 tekens | 3 tot 15 (gebruik 15) |
| Beschrijving | 90 | 2 tot 4 (gebruik 4) |
| Pad (weergave-URL) | 15 | 2 |
| Sitelinktekst | 25 | minimaal 2, Google raadt 6+ aan |
| Sitelinkregels | 35 per regel | beide of geen |
| Highlight | 25 | minimaal 2 om te tonen, max 10 zichtbaar |
| Website-informatie (snippet) | 25 per waarde | 3 tot 10 waarden, Google raadt 4+ aan |
| Prijs: kop / beschrijving | 25 / 25 | minimaal 3 items, Google raadt 5+ aan |

## INO-feiten in advertenties
Mag (waarden altijd uit `config.py`): 24/7 bereikbaar, vaste prijs vooraf, prijzen uit `TARIEVEN` ("vanaf" waar de site "vanaf" zegt), aanrijtijd **5–30 min binnen de gemeente Utrecht** en **15–40 min daarbuiten** (niet voor Amersfoort en Veenendaal), ruim 85% van de storingen binnen het eerste uur opgelost (staat alleen op de spoedpagina: gebruik het alleen met final URL `/spoed-elektricien-utrecht/` of `/en/emergency-electrician-utrecht/`), NEN 3140-gecertificeerd, werkt volgens NEN 1010, Erkend leerbedrijf SBB, English spoken (alleen in Engelse campagnes: de Nederlandse pagina's noemen het niet), 12 maanden garantie op het werk, 2 jaar fabrieksgarantie op materialen, geen voorrijkosten binnen de gemeente Utrecht, Google-score en aantal uit `google_score`/`google_aantal`.

Niet: "NEN 1010-gecertificeerd", "erkend installateur", andere aanrijtijden of "binnen X min", "offerte binnen 24 uur", betaalverzoek, staffelkorting en samenwerking met stratenmakers (nog niet bevestigd), Werkspot-score, plaatsen buiten het werkgebied, prijzen voor de nieuwe dienstpagina's (die rekenen op uurtarief). Score of aantal reviews veranderd? Pas de advertenties aan zodra `config.py` verandert.

## Sterren echt in de advertentie krijgen
Zelf typen mag niet. De twee echte routes:
1. **Locatie-extensie**: koppel het Google Bedrijfsprofiel in Google Ads (Tools > Gedeelde bibliotheek > Locatiebeheer). Volgens Google kan een locatie-extensie "business hours and ratings" tonen. INO is een servicegebied-bedrijf zonder zichtbaar adres; of en wanneer Google het toont, bepaalt Google.
2. **Winkelbeoordelingen** (store ratings): Google noemt als bron Google Klantenreviews en reviewpartners (o.a. KiyOh, Klantenvertellen, Feedback Company, Trustpilot), meestal **100+ reviews in 24 maanden** en gemiddeld minimaal 3,5. Reviews op het Bedrijfsprofiel worden daar niet als bron genoemd. Met 46 reviews nu niet haalbaar.

## Meer uit de website halen
- **Eén advertentiegroep = één landingspagina** (advertentierelevantie en landingspagina-ervaring tellen in de kwaliteitsscore). Groepenkast → `/groepenkast/`, perilex/kookgroep → `/perilex/`, storing/spoed → `/spoed-elektricien-utrecht/` (of de storingspagina die bij het zoekwoord past), laadpaal → `/laadpaal-installeren/`, thuisbatterij → `/thuisbatterij-installeren/`, krachtstroom → `/krachtstroom-aanleggen/`, extra groep → `/extra-groep-aanleggen/`, wijk/plaats → `/elektricien-<wijk>/`. Zet het zoekwoord helemaal in één kop.
- **Twee RSA's per advertentiegroep**, elk met "Goed" of "Uitstekend" en elk een eigen final URL (advies van Google). Weinig vastzetten (pinnen); moet het, pin dan 2 of 3 varianten op dezelfde plek.
- **Sitelinks**: 6 tot 8 naar eigen pagina's, met beide regels (voorbeelden in `voorbeelden/`). De ankers `#groepenkast`, `#kookgroep`, `#laadpaal`, `#storing`, `#contact` op de homepage blijven bestaan, maar Google zegt nergens dat een anker als aparte bestemming telt; de eigen pagina is relevanter.
- **Prijsextensie** (Nederlands wordt ondersteund): type Services, kwalificatie "Vanaf" waar dat op de site staat, URL naar de pagina waar het bedrag staat. Geen bedrag of promotietekst in kop of beschrijving.
- **Website-informatie**: kop "Services" (diensten) en kop "Buurten" (wijken met een eigen wijkpagina).
- **Oproepextensie** met gespreksrapportage (Google-doorschakelnummer): telt gesprekken uit advertenties. Instelling in Google Ads, geen websitewijziging.
- **Engelse campagne**: taal Engels, final URL's onder `/en/` (slugs in `bouw/taal.py`), Brits Engels, "English spoken" mag. Sterkste kop voor expats: "English-speaking electrician" (de Engelse homepage heet zo). Voorbeeldset: `voorbeelden/zoekadvertentie-utrecht-en.txt`.
- **Conversies**: staan in `CLAUDE.md` (Google Ads > `conversion_event_contact`, pas na toestemming). Niet aan de tag of de cookiemelding komen zonder akkoord. *Verbeterde conversies voor leads* (gehashte e-mail of telefoon uit het formulier) is een websitewijziging plus een nieuwe regel in /privacy/: alleen voorstellen, pas bouwen na akkoord.

## Website-wijzigingen die advertenties raken
Meld het de eigenaar als je dit wijzigt, want de advertenties moeten dan mee:
- slug of URL van een pagina (final URL's en sitelinks breken: 404 = afkeuring);
- een prijs in `TARIEVEN` (advertentie- en prijsextensieteksten);
- de ankers op de homepage of het telefoonnummer;
- `robots.txt`, de cookiemelding of de Google-tag.

## Afgekeurd of beperkt?
1. Lees in Google Ads de naam van het beleid bij de advertentie (bijv. *Punctuation and symbols*, *Capitalization*, *Repetition*).
2. Zoek de regel hierboven, pas de tekst aan en draai het script.
3. Opslaan: Google beoordeelt opnieuw, meestal binnen 24 tot 48 uur. Alleen bezwaar maken als de tekst echt aan het beleid voldoet.

## Bronnen
- Editorial: https://support.google.com/adspolicy/answer/6021546
- Punctuation and symbols: https://support.google.com/adspolicy/answer/14847994
- Capitalization: https://support.google.com/adspolicy/answer/14848295
- Style and spelling: https://support.google.com/adspolicy/answer/14848297
- Repetition: https://support.google.com/adspolicy/answer/14848296
- Phone number in ad text: https://support.google.com/adspolicy/answer/14848200
- Misrepresentation: https://support.google.com/adspolicy/answer/6020955 (Unavailable offers: /15937063, Misleading representation: /15936666)
- Destination requirements: https://support.google.com/adspolicy/answer/6368661
- Sitelinks: https://support.google.com/adspolicy/answer/1054210 en https://support.google.com/google-ads/answer/7106946
- Highlights (callouts): https://support.google.com/adspolicy/answer/6084196 en https://support.google.com/google-ads/answer/6079510
- Website-informatie: https://support.google.com/adspolicy/answer/6283300 en https://support.google.com/google-ads/answer/6280012
- Prijsextensies: https://support.google.com/adspolicy/answer/7048464 en https://support.google.com/google-ads/answer/7065415
- Oproep- en locatie-extensies: https://support.google.com/adspolicy/answer/1054212, https://support.google.com/adspolicy/answer/144649, https://support.google.com/google-ads/answer/2404182
- Winkelbeoordelingen: https://support.google.com/google-ads/answer/2375474
- Responsive zoekadvertenties en advertentiesterkte: https://support.google.com/google-ads/answer/7684791 en https://support.google.com/google-ads/answer/9921843
- Kwaliteitsscore: https://support.google.com/google-ads/answer/6167118
- Verbeterde conversies voor leads: https://support.google.com/google-ads/answer/15713840

De limieten van 35 tekens per sitelinkregel en 25 per snippetwaarde staan niet op deze pagina's, maar in het invoerscherm van Google Ads en in de Google Ads API.

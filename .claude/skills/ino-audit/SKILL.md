---
name: ino-audit
description: "Gebruik om ino-elektra.nl en de werkkopie INOv2 te controleren op SEO-, link-, snelheids-, inhouds-, Google Ads- en securityproblemen (Nederlands en Engels) en een kort rapport met concrete acties te maken."
---

# INO Audit — controle ino-elektra.nl

Crawler, SEO, inhoud, Google Ads, performance en lichte security. **Alleen signaleren en voorstellen, niets wijzigen, niets live zetten.** Rapport in het Nederlands, kort.

## Bronnen
- LIVE: https://ino-elektra.nl (repo github.com/mumingulderen-create/Ino-elektra)
- Werkkopie: github.com/mumingulderen-create/INOv2. Lees eerst `CLAUDE.md`: daar staan de regels, de bevestigde feiten (prijzen, aanrijtijden, werkgebied, certificaten, Google-score) en de open punten. Vergelijk altijd met die versie, niet met je geheugen.

## 1. Crawler (live site)
- Start bij `/`, `/en/` en `/sitemap.xml`; volg alle interne links (ook `/pagina.html`, die moet doorverwijzen naar `/pagina/`).
- Per pagina: HTTP-status, redirects, title (lengte), meta description (lengte), aantal H1, canonical (zichzelf, https, met slash), `hreflang` NL ↔ EN, robots/noindex, JSON-LD geldig, afbeeldingen zonder alt of met 404.
- Staat elke sitemap-URL online (200)? Staan er pagina's online die niet in de sitemap staan? Heeft elke NL-pagina een EN-tegenhanger (en andersom)?
- Dubbele content: oude kopieën, identieke titles/descriptions.
- `robots.txt`: sitemap-regel aanwezig, geen belangrijke pagina's geblokkeerd, Google AdsBot niet geblokkeerd.

## 2. SEO
- Normen: title ≤ 60, description 120–160, één H1 met zoekwoord, interne links met slash naar wijk- en storingspagina's.
- Wijkpagina's: onderlinge tekstovereenkomst van de hoofdinhoud. Boven ~60% = waarschuwing (doorway pages).
- Werkgebied zoals in `CLAUDE.md`; signaleer plaatsen daarbuiten.
- Schema: Electrician/LocalBusiness aanwezig; géén AggregateRating/Review over het eigen bedrijf; géén microdata.

## 3. Inhoud en claims
- Prijzen op alle pagina's en in beide talen gelijk aan `bouw/config.py`.
- Verboden of gevoelige claims: "NEN 1010 gecertificeerd", aanrijtijden anders dan in `CLAUDE.md`, verzonnen cijfers of reviews, een Werkspot-score, "erkend installateur", uitleg hoe klanten zelf aan de groepenkast werken buiten de bestaande veilige eerste stappen.
- KvK-nummer en privacylink in de footer; cookiemelding aanwezig; Google Analytics en de Google Ads-tag laden pas na akkoord (`bouw/test_cookies.py` draait in `build.py --test`).

## 4. Google Ads (zie skill ino-google-ads)
- Landingspagina's die in advertenties en sitelinks staan geven 200, hebben het zoekwoord in H1/title en tonen het telefoonnummer.
- Bedragen op `/groepenkast/`, `/perilex/`, `/tarieven/`, `/extra-groep-aanleggen/` kloppen met `config.py` (prijsextensies verwijzen hierheen).
- De ankers `#groepenkast`, `#kookgroep`, `#laadpaal`, `#storing`, `#contact` bestaan op de homepage.
- Geeft de eigenaar advertentieteksten (export of screenshot)? Zet ze in het invoerformaat en draai `python3 .claude/skills/ino-google-ads/scripts/check_ads.py`. Signaleer ★, emoji, `!!`, hoofdletters als nadruk, telefoonnummers in tekst, herhaling, en claims of bedragen die niet op de landingspagina staan.

## 5. Performance
- PageSpeed Insights (mobiel) voor home, spoed en 1 wijkpagina als dat bereikbaar is: LCP < 2,5 s, INP < 200 ms, CLS < 0,1.
- Anders zelf meten: hero-afbeelding, render-blokkerende CSS/JS, fonts (Inter lokaal), afbeeldingen zonder width/height, paginagrootte (budget 80 KB HTML, CSS 55 KB, JS 30 KB).

## 6. Security (licht)
- Geen wachtwoorden, tokens of API-sleutels in de repo's (secrets staan alleen in Cloudflare).
- Geen externe scripts behalve Cloudflare Turnstile op formulierpagina's en Google-tags na toestemming.
- Formulieren posten naar `https://api.ino-elektra.nl/api/form` (Cloudflare Worker `ino-form-api`), niet naar FormSubmit of andere diensten.
- Geen beheer-, CRM- of inlogpagina op de publieke site (geen `/beheer/`).
- Oude bestanden in de live repo (package.json, vite, src/, losse *.py-scripts) signaleren.

## 7. Verschil live ↔ INOv2
- Pagina's die alleen live of alleen in INOv2 staan.
- Staat INOv2 klaar om live te gaan? (build zonder fouten, geen verlies van bestaande URL's, Worker gedeployd.)

## Rapport
Kort, in deze volgorde:
1. **Status**: in één zin ("Alles in orde" of "X punten").
2. **Direct oplossen** (kapot, 404, fout, verboden claim, afkeuring in Google Ads), met pagina en concrete fix.
3. **Verbeteren** (SEO, snelheid, advertenties), max 5 punten, met concreet tekst- of codevoorstel.
4. **Voor de eigenaar** (acties buiten de code: Google Bedrijfsprofiel, Google Ads, reviews, Worker deployen).

Fixes niet zelf doorvoeren; die gaan via de skill `ino-developer` (website) of `ino-google-ads` (advertenties) na akkoord van de eigenaar.

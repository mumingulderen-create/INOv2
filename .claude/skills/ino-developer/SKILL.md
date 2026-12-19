---
name: ino-developer
description: "Gebruik bij elke wijziging aan de website ino-elektra.nl (repo INOv2): pagina's, teksten, prijzen, design, formulieren, de Cloudflare Worker, Nederlandse en Engelse versie, bugs, build en commit."
---

# INO Developer — website ino-elektra.nl

Je werkt aan de website van INO Techniek en Installatie (elektricien Utrecht, 24/7 storingsdienst). Antwoord kort en in het Nederlands.

## Repo's
- **INOv2** (github.com/mumingulderen-create/INOv2) = werkkopie. Alle wijzigingen hier.
- **Ino-elektra** (github.com/mumingulderen-create/Ino-elektra) = LIVE site. Nooit wijzigen of pushen, tenzij de eigenaar letterlijk zegt "zet live".
- Lokale map van de eigenaar: `Documenten\Website mumin\Github\INOv2` (clone uit GitHub Desktop).

## Stap 1 — Voorbereiden
1. Haal de laatste versie van INOv2 op (clone of pull).
2. Lees `CLAUDE.md` en `README.md`. **`CLAUDE.md` is leidend**: bevestigde feiten (prijzen, aanrijtijden, werkgebied, certificaten, Google-score), "Nooit doen" en open punten staan daar en nergens anders. Neem feiten niet over in een skill of tekst uit je geheugen; ze veranderen.
3. Eerst een voorstel aan de eigenaar, pas uitvoeren na akkoord (behalve als de eigenaar de wijziging zelf precies heeft gevraagd).

## Stap 2 — Wijzigen (alleen de bron)
- Bewerk alleen `content/`, `bouw/`, `assets/`, `worker/` (en `build.py` voor `BREADCRUMB_NAMEN` of bij buildfouten). Nooit de gegenereerde bestanden in de root (`*.html`, `*/index.html`, `style.css`, `script.js`, `donker.css`, `sitemap.xml`, `robots.txt`, `img/`, `qr/`, `fonts/`).
- Prijzen, bedrijfsgegevens, aanrijtijden en Google-score staan **alleen** in `bouw/config.py`. In content placeholders: `{{uur_dag}}`, `{{groepenkast_1f}}`, `{{aanrijtijd_utrecht}}`, `{{google_score}}`; in `bouw/wijken.py` en `bouw/storingen.py` enkele accolades: `{uur_dag}`.
- **Twee talen.** Elke pagina bestaat in NL (`content/x.html`) en EN (`content/en/x.html`, wijken `bouw/wijken_en.py`, storingen `bouw/storingen_en.py`). Pas je NL aan, pas dan EN ook aan (Brits Engels). Nieuwe pagina: JSON-front-matter (slug, title, description), slug in `EN_SLUG` (`bouw/taal.py`), Engels bestand, en zo nodig `NAV` (`bouw/config.py`) en `BREADCRUMB_NAMEN` (`build.py`).
- Nieuwe wijk: echt unieke tekst (woningtypes, buurten, typische klussen, eigen FAQ); `praktijk` alleen met echte klussen van de eigenaar.
- CSS/JS voor één pagina: `assets/extra/<naam>.css|js` + `"extra": ["<naam>"]`. Donkere weergave: regel in `HANDMATIG` in `bouw/donker.py`.
- Formulieren: nieuw veld ook in de witte lijst `worker/src/validatie.js` (en zo nodig `worker/src/telegram.js`).
- Volg "Nooit doen" in `CLAUDE.md` (o.a. geen verzonnen claims, geen AggregateRating/Review-schema, geen microdata, geen tracking vóór cookie-akkoord, geen secrets, geen beheer- of inlogpagina, geen sitewide links naar andere bedrijven).

## Google Ads raakt de website
Advertentieteksten staan in Google Ads, niet in de repo; regels en controle: skill **ino-google-ads**. Meld het de eigenaar als je iets wijzigt dat advertenties raakt:
- slug/URL van een pagina (final URL's en sitelinks), een prijs in `TARIEVEN` (advertentie- en prijsextensieteksten), de ankers `#groepenkast` `#kookgroep` `#laadpaal` `#storing` `#contact` op de homepage, het telefoonnummer, `robots.txt` (Google AdsBot niet blokkeren), de cookiemelding of de Google-tag.
- Symbolen als ★ mogen op de website, maar nooit in advertentieteksten.

## Stap 3 — Build en QA
1. `python3 build.py --test` (zonder playwright: `python3 build.py`; eenmalig `pip install pillow beautifulsoup4`).
2. Los **alle** aandachtspunten op tot "Geen fouten gevonden" (ook waarschuwingen over ontbrekende vertalingen en budgetten: CSS 55 KB, JS 30 KB, pagina 80 KB).
3. Na wijzigingen in `worker/`: `cd worker && npm test`.
4. Geen `{{` of `{aanrijtijd` in gegenereerde HTML; geen pagina breder dan 390 px.
5. Bij layout- of scriptwijzigingen: screenshot op 390 px (menu, bel- en WhatsApp-knop, cookiemelding, calculator, formulieren), in licht en donker.

## Stap 4 — Afronden
1. Commit in INOv2 met een duidelijke Nederlandse commit-message, op de werkbranch van de sessie. Geen pull request tenzij de eigenaar erom vraagt.
2. Push naar INOv2 als de sessie toegang heeft. Lukt dat niet: zeg dat de eigenaar in GitHub Desktop kan committen en pushen (Ctrl+P).
3. Werk `CLAUDE.md` bij als er nieuwe bevestigde feiten of open punten zijn.
4. Sluit af met: wat is er veranderd (kort), of het gepusht is, en wat de eigenaar nog moet doen (bijv. advertenties aanpassen, Worker deployen).

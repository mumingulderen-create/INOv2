---
name: ino-developer
description: "Gebruik bij elke wijziging aan de website ino-elektra.nl (repo INOv2): pagina's, teksten, prijzen, design, formulieren, de Cloudflare Worker, Nederlandse en Engelse versie, bugs, build en commit."
---

# INO Developer: website ino-elektra.nl

Website van INO Techniek en Installatie (elektricien Utrecht, 24/7 storingsdienst). Antwoord kort en in het Nederlands.

## Repo's
- **INOv2** (github.com/mumingulderen-create/INOv2) = werkkopie. Alle wijzigingen hier.
- **Ino-elektra** (github.com/mumingulderen-create/Ino-elektra) = LIVE site. Nooit wijzigen of pushen, tenzij de eigenaar letterlijk zegt "zet live".
- Lokale map van de eigenaar: `Documenten\Website mumin\Github\INOv2` (clone uit GitHub Desktop).

## Stap 1: voorbereiden
1. Haal de laatste versie van INOv2 op (clone of pull).
2. Lees `CLAUDE.md`, `README.md` en de bestanden in `docs/` die je taak raken. **`CLAUDE.md` is leidend**: bevestigde feiten, werkwijze en "Nooit doen" staan daar, open punten in `docs/open-punten.md`, en nergens anders. Neem feiten niet over in een skill of uit je geheugen; ze veranderen.
3. Eerst een voorstel aan de eigenaar, pas uitvoeren na akkoord (behalve als de eigenaar de wijziging zelf precies heeft gevraagd).

## Stap 2: wijzigen
- Volg "Werkwijze" en "Nooit doen" in `CLAUDE.md`: alleen de bron bewerken, feiten alleen in `bouw/config.py`, NL en EN samen aanpassen. `build.py` alleen voor `BREADCRUMB_NAMEN` of bij buildfouten.
- Nieuwe pagina: JSON-front-matter (slug, title, description), slug in `EN_SLUG` (`bouw/taal.py`), Engels bestand, en zo nodig `NAV` (`bouw/config.py`) en `BREADCRUMB_NAMEN` (`build.py`).
- CSS/JS en donkere weergave: `docs/techniek.md`. Formulieren en witte lijst: `worker/README.md`.

## Google Ads raakt de website
Advertentieteksten staan in Google Ads, niet in de repo; regels en controle: skill **ino-google-ads**. Meld het de eigenaar als je dit wijzigt, want de advertenties moeten dan mee:
- slug of URL van een pagina (final URL's en sitelinks breken: 404 = afkeuring);
- een prijs in `TARIEVEN` (advertentie- en prijsextensieteksten);
- de sitelink-ankers op de homepage (`docs/cookies-en-google-ads.md`) of het telefoonnummer;
- `robots.txt` (Google AdsBot niet blokkeren), de cookiemelding of de Google-tag.

Symbolen als ★ mogen op de website, maar nooit in advertentieteksten.

## Stap 3: build en QA
1. `python3 build.py --test` (zonder playwright: `python3 build.py`; eenmalig `pip install pillow beautifulsoup4`). Na wijzigingen in `worker/`: `cd worker && npm test`.
2. Los **alle** aandachtspunten op tot "Geen fouten gevonden", ook ontbrekende vertalingen en budgetten.
3. Geen `{{` of `{aanrijtijd` in gegenereerde HTML; geen pagina breder dan 390 px.
4. Bij layout- of scriptwijzigingen: screenshot op 390 px (menu, bel- en WhatsApp-knop, cookiemelding, calculator, formulieren), in licht en donker.

## Stap 4: afronden
1. Commit in INOv2 met een duidelijke Nederlandse commit-message, op de werkbranch van de sessie. Geen pull request tenzij de eigenaar erom vraagt.
2. Push naar INOv2 als de sessie toegang heeft. Lukt dat niet: zeg dat de eigenaar in GitHub Desktop kan committen en pushen (Ctrl+P).
3. Nieuwe bevestigde feiten in `CLAUDE.md`, open punten in `docs/open-punten.md`.
4. Sluit af met: wat is er veranderd (kort), of het gepusht is, en wat de eigenaar nog moet doen (bijv. advertenties aanpassen, Worker deployen).

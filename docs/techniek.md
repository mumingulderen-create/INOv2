# Code, snelheid en opmaak

- Budgetten (build waarschuwt): `style.css` 55 KB, `script.js` 30 KB, pagina 80 KB HTML.
- CSS/JS voor één pagina: `assets/extra/<naam>.css|js` + front-matter `"extra": ["<naam>"]`. Nu: `wizard` en `formulier` op /offerte/, `formulier` op /afspraak/ en spoed, `reviews` op /reviews/, `rekenhulp` op /tarieven/.
- Geen `backdrop-filter` of zware animaties.
- Mobiel: geen pagina breder dan 390 px (`build.py --test` controleert dit).
- Conditioneel blok: `<!--ALS sleutel-->…<!--/ALS-->` toont alleen als `BEDRIJF[sleutel]` gevuld is.
- Rekenhulp storingskosten alleen op /tarieven/ (op spoed moet de klant direct kunnen bellen).
- /review/ (noindex) stuurt door naar `google_review_url`. QR-code en A6-kaart: `assets/qr/` → /qr/.

## Afbeeldingen
- Origineel in `assets/foto/`, altijd met beschrijvende `alt`. De build maakt WebP-varianten en ruimt varianten van verwijderde foto's op.
- SVG-beelden (zoals het SBB-beeldmerk) ook in `assets/foto/`; de build kopieert ze ongewijzigd. Nooit los in `img/` zetten: de build ruimt dat op.

## Donkere weergave (11 nov 2026)
- Volgt `prefers-color-scheme`. Met de knop naast NL | EN kiest de bezoeker zelf; die keuze staat in `localStorage` (`ino_thema`) en wordt in de `<head>` toegepast vóór de pagina tekent.
- Ontwerp gewoon licht in `style.css`. De build leidt `donker.css` af uit `style.css`, `assets/extra/*.css`, `<style>`-blokken en inline stijlen (`bouw/donker.py`). Klopt iets niet in het donker: regel toevoegen aan `HANDMATIG` in `bouw/donker.py`.
- De kaart op /werkgebied/ blijft licht.

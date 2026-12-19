# Engelse site (`/en/`, sinds 6 nov 2026)

- Elke pagina bestaat in het Nederlands (`/pagina/`) en het Engels (`/en/page/`). Vlag-schakelaar NL | EN in de header; navigeren blijft in dezelfde taal.
- Bron: `content/en/<zelfde bestandsnaam als NL>.html`, `bouw/wijken_en.py`, `bouw/storingen_en.py`. Slugkoppeling en kruimelpadnamen: `bouw/taal.py`. Sjablonen: `L("nl", "en")` en `pad("/nl-pad/")`. Scripts: `bouw/vertaling_js.py` maakt `script-en.js` e.d.
- Nieuwe pagina: slug in `EN_SLUG` + Engels bestand.
- De build waarschuwt bij een ontbrekende vertaling, links naar de andere taal en JS-teksten die niet meer gevonden worden.
- Zelfde regels als in het Nederlands: alleen placeholders voor prijzen, geen nieuwe claims. Brits Engels, you-vorm.
- Reviews alleen origineel of als vertaling gemarkeerd ("translated from Dutch").
- "English spoken" staat op bovenbalk, homepage, spoed, contact, offerte, wijken, FAQ en in `knowsLanguage` (JSON-LD).
- Formulieren sturen `taal=en`; zie `worker/README.md`, "Engelse site".

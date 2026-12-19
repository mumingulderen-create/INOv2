# Open punten (eigenaar)

## Nog doen
- Google-aantal: de live reviews werken (`/api/reviews` gaf op 19 dec 2026 5,0 uit 65), maar de vaste terugval in `config.py` staat nog op 46. Bijwerken?
- Engelse site: Worker opnieuw deployen (`cd worker && npx wrangler deploy`) voor Engelse foutmeldingen en bevestigingsmail. Waarschijnlijk al gebeurd: de live Worker bevat nieuwere code (19 dec 2026).
- Telegram-klussenbord (gebouwd 2 dec 2026): bot en groep maken, secrets zetten en deployen (`worker/README.md`, "Instellen"). De code staat live; of de secrets gezet zijn, is niet gecontroleerd. Zolang ze leeg zijn, werken de formulieren zoals eerst. De privacytekst over de groep staat al in INOv2.
- Google Ads: nagaan of CONTACT conversies registreert (GA4 > Belangrijke gebeurtenissen, Google Ads > Conversies > status).
- Eventueel `BEDRIJF["btw"]` invullen.
- Echte foto's (`assets/foto/`) en echte praktijkvoorbeelden per wijk.

## Nog bevestigen
- Staat al op de site, niet uitbreiden: samenwerking met stratenmakers (/tuinverlichting-buitenelektra/), staffelkorting bij 3+ stopcontacten (/frezen-stopcontacten-verleggen/), "offerte doorgaans binnen 24 uur" (/tarieven/), betalen via betaalverzoek of factuur (/spoed/, /faq/).
- Aanrijtijd voor Amersfoort en Veenendaal.
- Nieuwe dienstpagina's (15 okt 2026, v2-concept, eigenaar past later aan): /buitengesloten-cilinder-vervangen/, /slim-deurslot-installeren/, /videodeurbel-installeren/, /inductiekookplaat-aansluiten/, /tv-ophangen/, /mv-box-vervangen/.
  - Nog geen vaste prijzen: uurtarief (+ materiaal apart). Vaste prijzen alleen in `config.py` na opgave eigenaar.
  - Nog bevestigen: legitimatiecheck bij deur openen, SKG-cilinder als optie, buitensluiting ook 's avonds/weekend, plaat inbouwen op uurtarief, beugel door klant of in overleg.

## /aardpen-slaan/ (22 okt 2026)
- Bevestigd: KLIC-melding vooraf, meestal binnen één dagdeel klaar, altijd een meetrapport.
- Prijs: alleen "offerte op aanvraag" + schouw, geen bedragen.
- Niet gebruiken: pneumatisch/machinaal slaan, "officieel certificaat", 166 ohm, 6–15 meter.
- "Erkend installateur" pas toevoegen als de eigenaar de organisatie (en nummer) heeft opgegeven; tot dan "NEN 3140-gecertificeerd, werkt volgens NEN 1010".

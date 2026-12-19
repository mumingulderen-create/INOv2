# Cookiemelding, Analytics en Google Ads

## Cookiemelding (12 nov 2026)
- `assets/extra/cookies.js` (Engels via `vertaling_js.py`), door `initCookies` in `assets/script.js` alleen geladen zonder geldige keuze of na een klik op Cookie-instellingen.
- Eerste laag (13 nov 2026, akkoord eigenaar): kop "Help je ons even?", korte uitleg (klein elektrabedrijf uit Utrecht, via Google zien wat werkt), knoppen "Alleen noodzakelijk" en "Akkoord" even groot naast elkaar, linkje "Zelf kiezen".
- Tweede laag: noodzakelijk (altijd aan), statistieken = Google Analytics, advertentiemeting = Google Ads. Apart te kiezen, nooit vooraf aan; de accepteerknop heet dan "Alles accepteren".
- Weigeren moet even makkelijk blijven als accepteren (AP).
- `bouw/layout.py`: Consent Mode v2 standaard alles `denied`, `ad_personalization` altijd `denied`. Keuze `ino_cookies` = `{"stat","ads"}`, 365 dagen geldig; verlopen of oude `ja` = opnieuw vragen.
- Intrekken: meten stopt, `_ga*`/`_gcl_*` weg, pagina herlaadt.
- `track()` alleen met statistieken, `trackAds()` alleen met advertentiemeting.
- Nieuwe cookie of opslag? Ook de tabel op /privacy/ en /en/privacy/ bijwerken (die en de cookiemelding noemen Google Ads).
- Test: `bouw/test_cookies.py` (draait in `build.py --test`, Google en Worker nagebootst).

## Google Ads (11 nov 2026)
- `GOOGLE_ADS_ID` in `config.py` laadt samen met GA4, pas na akkoord, via `bouw/layout.py`. Geen Tag Manager-code (GTM-…) op de site zetten.
- Tag: `AW-18443669404` (bevestigd 13 nov 2026 in Google Ads > Gegevensbeheer > Google-tag, container GTM-KB8W4CM4). Niet `AW-7124503256`: dat is het accountnummer 712-450-3256 en gaf 0 hits.
- Bellen, WhatsApp, een verstuurd formulier en WhatsApp in de offerte-wizard (één keer per pagina) sturen `conversion_event_contact`, alleen met toestemming voor advertentiemeting; dubbel tikken telt één keer. Die naam komt uit het gebeurtenisfragment van de conversieactie CONTACT (geen `send_to` met label).
- CONTACT is in Google Ads een import uit GA4 (primair, gecontroleerd 12 nov 2026). Hij telt dus alleen bij toestemming voor statistieken én advertentiemeting.
- De actie "Contact" (kleine letters, GA4-gebeurtenis `ads_conversion_Contact_1` = /contact laden) is geen lead en hoort secundair.
- Ankers voor sitelinks op de homepage: `#groepenkast`, `#kookgroep`, `#laadpaal`, `#storing`, `#contact`.
- Site-kant live gecontroleerd (15 dec 2026, echte gtag.js, hits naar Google afgevangen):
  - weigeren: niets naar Google;
  - alleen statistieken: GA4 zonder conversie;
  - alleen advertentiemeting: `conversion_event_contact` alleen naar `AW-18443669404` (telt dus niet voor de GA4-import);
  - akkoord: naar GA4 én AW.
- GA4 stuurt `ads_conversion_Contact_1` nog bij elk /contact/-bezoek, ook met alleen statistieken.
- Nog niet bevestigd in het account: of CONTACT conversies registreert (eigenaar: GA4 > Belangrijke gebeurtenissen, Google Ads > Conversies > status).

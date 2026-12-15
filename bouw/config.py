"""
CENTRALE INSTELLINGEN — INO Techniek en Installatie
===================================================
Dit is de ENIGE plek waar bedrijfsgegevens en tarieven staan.
Pas hier iets aan -> draai `python3 build.py` -> alle pagina's, structured data
(Google) en de sitemap worden automatisch bijgewerkt.

Velden met "VUL_IN" zijn nog leeg. Zolang ze leeg zijn worden ze nergens getoond.
"""

SITE_URL = "https://ino-elektra.nl"

BEDRIJF = {
    "naam": "INO Techniek en Installatie",
    "alternatieve_naam": "INO Elektra Utrecht",
    "telefoon_e164": "+31628763775",          # voor tel:-links en schema
    "telefoon_tonen": "06 28 76 37 75",        # zoals mensen het lezen
    "whatsapp": "31628763775",
    "email": "info@ino-elektra.nl",
    "instagram": "https://www.instagram.com/ino_techniek_en_installatie",
    "linkedin": "https://www.linkedin.com/in/mumin-gulderen",
    # Zusterbedrijf INO IT (zelfde KvK, bevestigd 15 dec 2026). Alleen op /contact/ en /en/contact/.
    "ino_it": "https://ino-it.nl/",
    # Google Bedrijfsprofiel
    "google_maps": "https://maps.google.com/?cid=15258938996024411928",
    "google_maps_short": "https://maps.app.goo.gl/w6tLaCDY26ydscbH8",
    # Google-score zoals Google hem toont (gecontroleerd 24 sept 2026). Bijwerken als het aantal groeit. Alleen zichtbaar tonen met link naar Google,
    # NIET als AggregateRating-schema (Google staat zelf-reviews voor LocalBusiness niet toe).
    # Directe "review schrijven"-link uit je Google Bedrijfsprofiel (knop "Vraag om reviews",
    # ziet eruit als https://g.page/r/XXXX/review). Leeg = /review/ stuurt naar je Maps-profiel.
    "google_review_url": "https://g.page/r/CRgHZOsrpMLTEBM/review",
    "google_score": "5,0",
    "google_aantal": "46",
    "werkspot": "https://www.werkspot.nl/profiel/ino-techniek-en-installatie",
    "actief_sinds": "2021",
    # Officiële vakdiploma's en certificeringen van de ondernemer
    "diplomas": [
        "MBO 2 Laagspanningsdistributie",
        "NEN 3140 VP",
        "BEI LS VP",
        "VCA VOL",
    ],
    # Officiële SBB Erkenning als Leerbedrijf
    "sbb_erkend": True,
    "sbb_relatienummer": "100850431",
    "sbb_startdatum": "15-10-2026",
    # --- Wettelijk verplicht op je website (Handelsregisterwet): KvK-nummer ---
    "kvk": "86669346",
    "btw": "",                                 # VUL_IN (optioneel)
    # Officieel zakelijk vestigingsadres (Kaap Hoorndreef Utrecht)
    "straat": "Kaap Hoorndreef 12 B",
    "postcode": "3563 AS",
    "plaats": "Utrecht",
    "provincie": "Utrecht",
    "lat": 52.1221,
    "lng": 5.1054,
}

# Echte Google-reviews (letterlijk overnemen van je Google-profiel, nooit zelf verzinnen).
# Voeg nieuwe reviews toe als {"naam": ..., "tekst": ...}; de carrousel op /reviews/ groeit vanzelf mee.
REVIEWS = [
    {"naam": "Ali", "tekst": "Zeer tevreden over de service. Professioneel, netjes gewerkt en duidelijke communicatie. Zeker een aanrader!"},
    {"naam": "Hasan Demir", "tekst": "Geweldige klusbedrijf, zeker aan te raden! Heel netjes en snel afgehandeld."},
]

GOOGLE_SITE_VERIFICATION = "xHeZ_iY8KLYVB6SQZzxa5C9qnocjO7YkzjrELzLSXWw"

# Google Analytics 4 (GA4) Meet-ID (bijv. "G-XXXXXXXXXX" of leeg laten)
GA4_MEASUREMENT_ID = "G-HR6L1S8V7P"
# Google Ads-tag (laadt net als GA4 pas na akkoord in de cookiemelding; leeg = uit)
GOOGLE_ADS_ID = "AW-18443669404"   # bestemming van de Google-tag (container GTM-KB8W4CM4); NIET het accountnummer 712-450-3256

# Formulieren: website -> eigen Cloudflare Worker (map worker/) -> Brevo -> info@ino-elektra.nl
# Beide waarden zijn OPENBAAR (ze staan ook in de pagina). Geheimen (Turnstile secret key,
# Brevo API-key) staan alleen in Cloudflare, nooit hier. Zie worker/README.md.
FORM_ENDPOINT = "https://api.ino-elektra.nl/api/form"   # Cloudflare Worker ino-form-api (reserve: https://ino-form-api.mumingulderen.workers.dev/api/form)
REVIEWS_ENDPOINT = "https://api.ino-elektra.nl/api/reviews"   # live Google-score via Worker
TURNSTILE_SITEKEY = "0x4AAAAAAFHipRMEWmvnusQM"    # Cloudflare Turnstile Site Key (openbaar), widget "ino-elektra formulieren"

# ---------------------------------------------------------------------------
# AANRIJTIJDEN bij spoed (vertrek vanuit Overvecht). Gebruik {{aanrijtijd_utrecht}} / {{aanrijtijd_regio}}.
# ---------------------------------------------------------------------------
AANRIJTIJD = {
    "aanrijtijd_utrecht": "5–30",   # gemeente Utrecht
    "aanrijtijd_regio": "15–40",    # plaatsen buiten de gemeente Utrecht
}

# ---------------------------------------------------------------------------
# TARIEVEN — alle bedragen incl. 21% btw. Eén bron voor de hele site.
# ---------------------------------------------------------------------------
TARIEVEN = {
    "uur_dag": 90,            # ma-vr 08:00-18:00
    "uur_avond": 120,         # ma-vr 18:00-22:00
    "uur_nacht": 145,         # 22:00-08:00, zaterdag, zondag en feestdagen
    "kwartier_dag": "22,50",
    "kwartier_avond": "30,00",
    "kwartier_nacht": "36,25",
    "voorrijkosten_utrecht": 0,
    "km_tarief": "0,40",      # buiten gemeente Utrecht
    "schouw": 90,             # wordt verrekend bij opdracht
    "groepenkast_1f": 695,        # 1-fase tot 8 groepen, all-in (bevestigd eigenaar)
    "groepenkast_3f": 815,        # 3-fase tot 8 groepen, all-in (bevestigd eigenaar)
    "extra_groep": 60,
    "perilex_aansluiten": 120,
    "perilex_kookgroep": 150,
    "stopcontact_verleggen": 120,
    "frezen_per_meter": 10,
    "garantie_maanden": 12,
    # Thuisbatterij aansluiten (richtprijs, stond al op /thuisbatterij-installeren/)
    "thuisbatterij_min": 350,
    "thuisbatterij_max": 750,
    # Extra groep (pagina /extra-groep-aanleggen)
    "extra_groep_leiding": 165,        # aparte groep + leiding trekken (richtprijs vanaf)
    "extra_groep_leiding_max": 220,    # meestal tussen .._leiding en dit bedrag
    "extra_krachtgroep_3fase": 185,    # 3-fase krachtgroep 400V
    # Frezen & stopcontacten
    "frezen_steen_per_meter": 15,      # baksteen / kalkzandsteen
    "frezen_beton_per_meter": 30,      # (gewapend) beton
    "stopcontact_complex_min": 130,    # lastige locatie / grotere afstand
    "stopcontact_complex_max": 250,
    # Groepenkast: opties bij vervangen (ook gebruikt door de calculator)
    "optie_kookgroep": 85,
    "optie_pv": 95,
    "optie_kracht_4p": 185,
    "optie_automaat": 45,
    "optie_din_stopcontact": 39,
    "optie_beltrafo": 49,
    "optie_spd": 169,
    # Groepenkast-calculator (zelfde bedragen als op de live site)
}
# Calculator rekent met dezelfde bedragen als de rest van de site
TARIEVEN["calc_basis_1f"] = TARIEVEN["groepenkast_1f"]
TARIEVEN["calc_meer_3f"] = TARIEVEN["groepenkast_3f"] - TARIEVEN["groepenkast_1f"]

# Tekstblokjes die op meerdere plekken terugkomen (automatisch consistent)
T = TARIEVEN
TARIEF_ZIN = (
    f"Ma–vr 08:00–18:00 € {T['uur_dag']}, ma–vr 18:00–22:00 € {T['uur_avond']}, "
    f"22:00–08:00 en zaterdag & zondag € {T['uur_nacht']} (eerste uur incl. diagnose en btw)"
)
VOORRIJ_ZIN = (
    f"Binnen de gemeente Utrecht rekenen we € {T['voorrijkosten_utrecht']},- voorrijkosten. "
    f"Daarbuiten geldt een vast kilometertarief van € {T['km_tarief']} per km."
)

# Dezelfde zinnen in het Engels (voor /en/-pagina's)
TARIEF_ZIN_EN = (
    f"Mon–Fri 08:00–18:00 € {T['uur_dag']}, Mon–Fri 18:00–22:00 € {T['uur_avond']}, "
    f"22:00–08:00 and Saturday & Sunday € {T['uur_nacht']} (first hour incl. diagnosis and VAT)"
)
VOORRIJ_ZIN_EN = (
    f"Within the municipality of Utrecht the call-out charge is € {T['voorrijkosten_utrecht']}. "
    f"Outside it we charge a fixed € {T['km_tarief'].replace(',', '.')} per km."
)

# ---------------------------------------------------------------------------
# NAVIGATIE (header). 'sub' = uitklapmenu. 'label_en' = Engelse menunaam.
# ---------------------------------------------------------------------------
NAV = [
    {"label": "Spoed 24/7", "label_en": "Emergency 24/7", "href": "/spoed-elektricien-utrecht/", "key": "spoed", "sub": [
        {"label": "Spoed elektricien 24/7", "label_en": "Emergency electrician 24/7", "href": "/spoed-elektricien-utrecht/"},
        {"label": "Geen stroom in huis", "label_en": "No power at home", "href": "/stroomstoring-utrecht/"},
        {"label": "Aardlekschakelaar springt eruit", "label_en": "RCD keeps tripping", "href": "/aardlekschakelaar-springt-eruit/"},
        {"label": "Kortsluiting / groep valt uit", "label_en": "Short circuit / circuit trips", "href": "/kortsluiting-utrecht/"},
        {"label": "Stopcontact werkt niet of wordt warm", "label_en": "Socket not working or getting hot", "href": "/stopcontact-werkt-niet/"},
    ]},
    {"label": "Diensten", "label_en": "Services", "href": "/diensten/", "key": "diensten", "sub": [
        {"label": "Alle diensten", "label_en": "All services", "href": "/diensten/"},
        {"label": "Groepenkast vervangen", "label_en": "Fuse box replacement", "href": "/groepenkast/"},
        {"label": "Perilex & kookgroep", "label_en": "Perilex & cooking circuit", "href": "/perilex/"},
        {"label": "Laadpaal installeren", "label_en": "EV charger installation", "href": "/laadpaal-installeren/"},
        {"label": "Thuisbatterij installeren", "label_en": "Home battery installation", "href": "/thuisbatterij-installeren/"},
        {"label": "Krachtstroom 400V", "label_en": "Three-phase power 400V", "href": "/krachtstroom-aanleggen/"},
        {"label": "Frezen & stopcontacten", "label_en": "Moving sockets & chasing", "href": "/frezen-stopcontacten-verleggen/"},
        {"label": "Extra groep aanleggen", "label_en": "Extra circuit", "href": "/extra-groep-aanleggen/"},
        {"label": "Tuinverlichting", "label_en": "Garden lighting", "href": "/tuinverlichting-buitenelektra/"},
        {"label": "Buitengesloten & cilinder", "label_en": "Locked out & lock cylinder", "href": "/buitengesloten-cilinder-vervangen/"},
        {"label": "Slim deurslot", "label_en": "Smart lock", "href": "/slim-deurslot-installeren/"},
        {"label": "Videodeurbel", "label_en": "Video doorbell", "href": "/videodeurbel-installeren/"},
        {"label": "Kookplaat aansluiten", "label_en": "Induction hob connection", "href": "/inductiekookplaat-aansluiten/"},
        {"label": "TV ophangen", "label_en": "TV wall mounting", "href": "/tv-ophangen/"},
        {"label": "MV-box vervangen", "label_en": "Ventilation unit replacement", "href": "/mv-box-vervangen/"},
        {"label": "Aardpen slaan", "label_en": "Earth rod installation", "href": "/aardpen-slaan/"},
    ]},
    {"label": "Tarieven", "label_en": "Prices", "href": "/tarieven/", "key": "tarieven"},
    {"label": "Werkgebied", "label_en": "Service area", "href": "/werkgebied/", "key": "werkgebied", "sub": "WIJKEN"},  # automatisch gevuld
    {"label": "Werkwijze", "label_en": "How we work", "href": "/werkwijze/", "key": "werkwijze"},
    {"label": "Reviews", "label_en": "Reviews", "href": "/reviews/", "key": "reviews"},
    {"label": "Contact", "label_en": "Contact", "href": "/contact/", "key": "contact"},
]

# Welke pagina-sleutel hoort bij welk hoofdmenu-item (voor 'actief' markeren)
NAV_GROEP = {
    "groepenkast": "diensten", "perilex": "diensten", "laadpaal-installeren": "diensten",
    "thuisbatterij-installeren": "diensten",
    "krachtstroom-aanleggen": "diensten", "frezen-stopcontacten-verleggen": "diensten",
    "extra-groep-aanleggen": "diensten", "tuinverlichting-buitenelektra": "diensten", "diensten": "diensten",
    "buitengesloten-cilinder-vervangen": "diensten", "slim-deurslot-installeren": "diensten", "videodeurbel-installeren": "diensten", "inductiekookplaat-aansluiten": "diensten", "tv-ophangen": "diensten", "mv-box-vervangen": "diensten", "aardpen-slaan": "diensten",
    "spoed-elektricien-utrecht": "spoed", "stroomstoring-utrecht": "spoed",
    "aardlekschakelaar-springt-eruit": "spoed", "kortsluiting-utrecht": "spoed",
    "stopcontact-werkt-niet": "spoed",
    "werkgebied": "werkgebied", "wijken": "werkgebied",
}

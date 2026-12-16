#!/usr/bin/env python3
"""Controleer Google Ads-teksten van INO vóór je ze in Google Ads plakt.

Gebruik (vanuit de map INOv2):
    python3 .claude/skills/ino-google-ads/scripts/check_ads.py advertentie.txt
    python3 .claude/skills/ino-google-ads/scripts/check_ads.py advertentie.txt --taal en

Invoer: een tekstbestand met secties. Per regel één item. Regels met # zijn commentaar.

    [koppen]            max 30 tekens, 3 tot 15 stuks
    [beschrijvingen]    max 90 tekens, 2 tot 4 stuks
    [paden]             max 15 tekens per pad
    [sitelinks]         tekst | url | regel 1 | regel 2      (tekst max 25, regels max 35)
    [highlights]        max 25 tekens (Engels: callouts)
    [snippets]          Kop: waarde, waarde, waarde           (3 tot 10 waarden, elk max 25)
    [prijzen]           kop | beschrijving | bedrag | url     (kop en beschrijving max 25)

Bedragen, aanrijtijden en de Google-score worden vergeleken met bouw/config.py.
Bestaat de gebouwde site in dezelfde map, dan controleert het script ook of
sitelink- en prijspagina's bestaan en of het bedrag op die pagina staat.

Uitkomst: FOUT = Google keurt af of de claim klopt niet; LET OP = nakijken; TIP = haalt meer uit de advertentie.
Exitcode 1 bij minstens één FOUT.
"""
import argparse
import os
import re
import runpy
import sys
import unicodedata

LIMIETEN = {
    "koppen": 30, "beschrijvingen": 90, "paden": 15,
    "sitelinktekst": 25, "sitelinkregel": 35, "highlights": 25,
    "snippetwaarde": 25, "prijskop": 25, "prijsbeschrijving": 25,
}
SECTIES = {
    "koppen": "koppen", "headlines": "koppen", "kop": "koppen",
    "beschrijvingen": "beschrijvingen", "descriptions": "beschrijvingen",
    "paden": "paden", "paths": "paden",
    "sitelinks": "sitelinks",
    "highlights": "highlights", "callouts": "highlights",
    "snippets": "snippets", "website-informatie": "snippets",
    "prijzen": "prijzen", "prices": "prijzen",
}
# Gewone leestekens die Google accepteert. * mag alleen na een review (bijv. "5* hotel").
TOEGESTAAN = set(" .,:;'\"()-–—/&%€+?!’‘“”*")
NAMEN = {"★": "ster", "☆": "ster", "⭐": "ster-emoji", "✓": "vinkje", "✔": "vinkje", "✅": "vinkje-emoji",
         "►": "pijl", "▶": "pijl", "→": "pijl", "•": "opsommingsteken", "⚡": "bliksem-emoji", "🔌": "stekker-emoji",
         "®": "registered-teken", "™": "trademark-teken", "°": "graden-teken", "|": "streep"}
AFKORTINGEN = {"INO", "NEN", "SBB", "KVK", "BTW", "LED", "VCA", "BEI", "STIPEL", "EV", "MV", "TV", "LS", "VP",
               "CV", "WTW", "PV", "USB", "KLIC", "ASAP", "NL", "EN", "DIN", "SKG", "MBO", "AC", "DC", "BLS",
               "VOL", "WIFI", "IT", "UK", "KWH", "KW", "SPD", "RCD", "RCBO", "EPA", "ESS", "VAT", "MCB", "DIY"}
SNIPPET_KOPPEN = {
    "services", "typen", "buurten", "merken", "modellen", "stijlen", "voorzieningen", "cursussen",
    "bestemmingen", "shows", "verzekeringsdekking", "studieprogramma's", "aanbevolen hotels",
    "service catalog", "types", "neighborhoods", "neighbourhoods", "brands", "models", "styles", "amenities",
    "courses", "destinations", "insurance coverage", "degree programs", "featured hotels",
}
PROMO = re.compile(r"\b(aanbieding|korting|gratis|actie|sale|uitverkoop|free|discount|offer)\b", re.I)
TELEFOON = re.compile(r"(\+31|0031|\b0)[\s-]?\(?\d\)?([\s-]?\d){7,9}\b")
SUPERLATIEF = re.compile(r"(#\s?1\b|\bnr\.?\s?1\b|\bnummer 1\b|\bnumber one\b|\bnumber 1\b|\bbeste\b|\bgoedkoopste\b|"
                         r"\bsnelste\b|\bbest\b|\bcheapest\b|\bfastest\b)", re.I)


class Rapport:
    def __init__(self):
        self.regels = []
        self.fouten = 0

    def add(self, niveau, waar, tekst, melding):
        if niveau == "FOUT":
            self.fouten += 1
        self.regels.append((niveau, waar, tekst, melding))

    def print(self):
        volgorde = {"FOUT": 0, "LET OP": 1, "TIP": 2}
        for niveau, waar, tekst, melding in sorted(self.regels, key=lambda r: volgorde[r[0]]):
            t = f' "{tekst}"' if tekst else ""
            print(f"{niveau:6} {waar}{t}: {melding}")
        if not self.regels:
            print("Geen fouten gevonden.")
        else:
            n_let = sum(1 for r in self.regels if r[0] == "LET OP")
            print(f"\n{self.fouten} fout(en), {n_let} keer LET OP.")


def lees_invoer(pad):
    data = {k: [] for k in set(SECTIES.values())}
    sectie = None
    bron = sys.stdin if pad == "-" else open(pad, encoding="utf-8")
    for regel in bron:
        regel = regel.rstrip("\n").strip()
        if not regel or regel.startswith("#"):
            continue
        m = re.fullmatch(r"\[(.+)\]", regel)
        if m:
            naam = m.group(1).strip().lower()
            if naam not in SECTIES:
                sys.exit(f"Onbekende sectie [{naam}]. Kies uit: {', '.join(sorted(set(SECTIES)))}")
            sectie = SECTIES[naam]
            continue
        if sectie is None:
            sys.exit("Begin met een sectie, bijvoorbeeld [koppen].")
        data[sectie].append(regel)
    return data


def zoek_repo(start):
    d = os.path.abspath(start)
    while True:
        if os.path.isfile(os.path.join(d, "bouw", "config.py")):
            return d
        hoger = os.path.dirname(d)
        if hoger == d:
            return None
        d = hoger


def laad_config(repo, pad):
    pad = pad or (repo and os.path.join(repo, "bouw", "config.py"))
    if not pad or not os.path.isfile(pad):
        return None
    oud = sys.path[:]
    sys.path.insert(0, os.path.dirname(pad))
    try:
        return runpy.run_path(pad)
    finally:
        sys.path[:] = oud


def getal(s):
    return float(str(s).replace(".", "").replace(",", ".")) if re.search(r",\d", str(s)) else float(str(s).replace(",", "."))


def bekende_bedragen(cfg):
    out = set()
    for k, v in (cfg or {}).get("TARIEVEN", {}).items():
        try:
            out.add(round(getal(v), 2))
        except ValueError:
            pass
    return out


def controleer_tekst(r, waar, tekst, soort, taal, cfg):
    limiet = LIMIETEN.get(soort)
    if limiet and len(tekst) > limiet:
        r.add("FOUT", waar, tekst, f"{len(tekst)} tekens, max {limiet}")
    # Tekens
    for ch in sorted(set(tekst)):
        if ch.isalnum() or ch in TOEGESTAAN:
            continue
        naam = NAMEN.get(ch) or unicodedata.name(ch, "onbekend").lower()
        r.add("FOUT", waar, tekst, f"teken '{ch}' ({naam}, U+{ord(ch):04X}) is geen standaard leesteken; "
              "Google keurt sterren, pijlen, vinkjes en emoji af (beleid Punctuation and symbols)")
    if "*" in tekst:
        r.add("LET OP", waar, tekst, "een * mag alleen voor sterrenclassificatie of voorwaarden, en pas na een "
              "reviewverzoek bij Google; laat het liever weg")
    if re.search(r"([!?.,:;&/\-–])\1", tekst):
        r.add("FOUT", waar, tekst, "herhaalde leestekens (zoals !! of ..) zijn niet toegestaan")
    if "!" in tekst:
        if soort in ("sitelinktekst", "sitelinkregel", "highlights", "snippetwaarde", "prijskop", "prijsbeschrijving"):
            r.add("FOUT", waar, tekst, "uitroepteken in een sitelink, highlight, snippet of prijs is niet toegestaan")
        elif soort == "koppen":
            r.add("LET OP", waar, tekst, "geen uitroepteken in koppen (veilige keuze; Google keurt dit vaak af)")
    if soort not in ("koppen", "beschrijvingen", "paden") and re.match(r"^[^\w€]", tekst):
        r.add("FOUT", waar, tekst, "begint met een leesteken (niet toegestaan in sitelinks, highlights en snippets)")
    if re.search(r"\S {2,}\S", tekst) or re.search(r"[,;:!?](?=[A-Za-z])|\.(?=[A-Z][a-z])", tekst):
        r.add("FOUT", waar, tekst, "spatie ontbreekt of staat dubbel (beleid Unacceptable spacing)")
    if TELEFOON.search(tekst):
        r.add("FOUT", waar, tekst, "telefoonnummer in de tekst is niet toegestaan; gebruik een oproepextensie")
    for woord in re.findall(r"[A-Za-zÀ-ÿ]{3,}", tekst):
        if woord.isupper() and woord.upper() not in AFKORTINGEN:
            r.add("FOUT", waar, tekst, f"'{woord}' in hoofdletters is niet toegestaan (beleid Capitalization)")
    if re.search(r"\b(klik hier|click here)\b", tekst, re.I):
        r.add("FOUT", waar, tekst, "algemene oproep als 'klik hier' is niet toegestaan (beleid Style and spelling)")
    if SUPERLATIEF.search(tekst):
        r.add("LET OP", waar, tekst, "overtreffende trap of 'nr. 1' alleen als het aantoonbaar is en op de "
              "landingspagina staat (beleid Misrepresentation); INO heeft geen bron voor zo'n claim")
    # Claims die nooit mogen (CLAUDE.md)
    if re.search(r"NEN\s?1010[- ]?(gecertificeerd|certified|certificaat)|gecertificeerd.{0,20}NEN\s?1010", tekst, re.I):
        r.add("FOUT", waar, tekst, "INO is NIET NEN 1010-gecertificeerd; schrijf 'werkt volgens NEN 1010' of noem NEN 3140")
    if re.search(r"erkend installateur|officieel certificaat|approved installer", tekst, re.I):
        r.add("FOUT", waar, tekst, "claim niet bevestigd door de eigenaar (zie CLAUDE.md)")
    # Decimalen
    if taal == "nl" and re.search(r"\b\d\.\d\b", tekst):
        r.add("LET OP", waar, tekst, "in het Nederlands met komma schrijven (5,0 in plaats van 5.0)")
    if taal == "en" and re.search(r"\b\d,\d\b", tekst) and "€" not in tekst:
        r.add("LET OP", waar, tekst, "in het Engels met punt schrijven (5.0)")
    controleer_feiten(r, waar, tekst, cfg)


def controleer_feiten(r, waar, tekst, cfg):
    if not cfg:
        return
    aanrij = cfg.get("AANRIJTIJD", {})
    toegestaan = {v.replace("-", "–") for v in aanrij.values()}
    for a, b in re.findall(r"(\d{1,2})\s*[–-]\s*(\d{1,3})\s*min", tekst):
        if f"{a}–{b}" not in toegestaan:
            r.add("FOUT", waar, tekst, f"aanrijtijd {a}–{b} min is niet bevestigd; alleen "
                  f"{aanrij.get('aanrijtijd_utrecht')} min (gemeente Utrecht) of {aanrij.get('aanrijtijd_regio')} min (regio)")
    if re.search(r"binnen\s+\d+\s*min|within\s+\d+\s*min", tekst, re.I):
        r.add("LET OP", waar, tekst, "gebruik de bevestigde bandbreedte (5–30 min Utrecht, 15–40 min regio), "
              "geen losse maximumtijd")
    bedragen = bekende_bedragen(cfg)
    for m in re.findall(r"€\s?(\d+(?:[.,]\d{1,2})?)", tekst):
        if round(getal(m), 2) not in bedragen:
            r.add("FOUT", waar, tekst, f"bedrag € {m} staat niet in TARIEVEN in bouw/config.py")
    b = cfg.get("BEDRIJF", {})
    if re.search(r"google|review|sterren|stars", tekst, re.I):
        score = b.get("google_score", "")
        for s in re.findall(r"\b(\d[.,]\d)\b", tekst):
            if s.replace(".", ",") != score.replace(".", ","):
                r.add("FOUT", waar, tekst, f"Google-score {s} klopt niet met config ({score})")
        for n, plus in re.findall(r"\b(\d{2,4})(\+?)\s*(?:google[- ]?)?(?:reviews|beoordelingen)", tekst, re.I):
            aantal = int(b.get("google_aantal", "0") or 0)
            if (plus and int(n) > aantal) or (not plus and int(n) != aantal):
                r.add("FOUT", waar, tekst, f"aantal reviews {n}{plus} klopt niet met config ({aantal})")


def pagina_pad(repo, url):
    pad = re.sub(r"^https?://(www\.)?ino-elektra\.nl", "", url).split("#")[0].split("?")[0]
    if not pad.startswith("/"):
        return None
    pad = pad.strip("/")
    kandidaat = os.path.join(repo, pad, "index.html") if pad else os.path.join(repo, "index.html")
    return kandidaat


def controleer_url(r, waar, url, repo):
    if not re.match(r"^(https://(www\.)?ino-elektra\.nl)?/", url):
        r.add("FOUT", waar, url, "URL moet naar ino-elektra.nl gaan (zelfde domein als de advertentie)")
        return None
    if repo:
        p = pagina_pad(repo, url)
        if p and not os.path.isfile(p):
            r.add("FOUT", waar, url, "deze pagina bestaat niet in de gebouwde site (404 = afkeuring 'Destination not working')")
            return None
        return p
    return None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("bestand", help="tekstbestand met secties, of - voor stdin")
    ap.add_argument("--taal", choices=["nl", "en"], default="nl")
    ap.add_argument("--config", help="pad naar bouw/config.py (standaard: gezocht vanaf de huidige map)")
    args = ap.parse_args()

    data = lees_invoer(args.bestand)
    repo = zoek_repo(os.path.dirname(args.config) if args.config else os.getcwd())
    cfg = laad_config(repo, args.config)
    r = Rapport()
    if not cfg:
        r.add("LET OP", "config", "", "bouw/config.py niet gevonden: prijzen, aanrijtijden en score niet gecontroleerd")
    alle_teksten = []

    for i, t in enumerate(data["koppen"], 1):
        controleer_tekst(r, f"kop {i}", t, "koppen", args.taal, cfg)
        alle_teksten.append((f"kop {i}", t))
    for i, t in enumerate(data["beschrijvingen"], 1):
        controleer_tekst(r, f"beschrijving {i}", t, "beschrijvingen", args.taal, cfg)
        alle_teksten.append((f"beschrijving {i}", t))
    for i, t in enumerate(data["paden"], 1):
        controleer_tekst(r, f"pad {i}", t, "paden", args.taal, cfg)
        if " " in t:
            r.add("FOUT", f"pad {i}", t, "geen spaties in een pad; gebruik een streepje")

    if data["koppen"]:
        if len(data["koppen"]) < 3:
            r.add("FOUT", "koppen", "", "minimaal 3 koppen nodig")
        elif len(data["koppen"]) < 15:
            r.add("TIP", "koppen", "", f"{len(data['koppen'])} van max. 15 koppen; meer unieke koppen = betere advertentiesterkte")
        if len(data["koppen"]) > 15:
            r.add("FOUT", "koppen", "", "maximaal 15 koppen")
        if not any(re.search(r"elektricien|electrician|groepenkast|storing|perilex|laadpaal|fuse box|ev charger|ino", k, re.I) for k in data["koppen"]):
            r.add("LET OP", "koppen", "", "geen enkele kop noemt de dienst of 'INO'; zet je belangrijkste zoekwoord in een kop")
    if data["beschrijvingen"]:
        if len(data["beschrijvingen"]) < 2:
            r.add("FOUT", "beschrijvingen", "", "minimaal 2 beschrijvingen nodig")
        elif len(data["beschrijvingen"]) < 4:
            r.add("TIP", "beschrijvingen", "", "gebruik alle 4 beschrijvingen")
        if len(data["beschrijvingen"]) > 4:
            r.add("FOUT", "beschrijvingen", "", "maximaal 4 beschrijvingen")
        if sum(t.count("!") for t in data["beschrijvingen"]) > 1:
            r.add("LET OP", "beschrijvingen", "", "meer dan één uitroepteken in de advertentie; houd het bij hooguit één")

    # Sitelinks
    urls = {}
    for i, regel in enumerate(data["sitelinks"], 1):
        delen = [d.strip() for d in regel.split("|")]
        if len(delen) < 2:
            r.add("FOUT", f"sitelink {i}", regel, "formaat: tekst | url | regel 1 | regel 2")
            continue
        tekst, url = delen[0], delen[1]
        controleer_tekst(r, f"sitelink {i}", tekst, "sitelinktekst", args.taal, cfg)
        alle_teksten.append((f"sitelink {i}", tekst))
        regels = [d for d in delen[2:4] if d]
        if len(regels) == 1:
            r.add("FOUT", f"sitelink {i}", tekst, "vul beide beschrijvingsregels in, of geen")
        elif not regels:
            r.add("TIP", f"sitelink {i}", tekst, "voeg 2 beschrijvingsregels toe (Google: nodig voor de grote weergave)")
        for j, rg in enumerate(regels, 1):
            controleer_tekst(r, f"sitelink {i} regel {j}", rg, "sitelinkregel", args.taal, cfg)
        controleer_url(r, f"sitelink {i}", url, repo)
        if "#" in url:
            r.add("LET OP", f"sitelink {i}", url, "anker op een pagina; een eigen pagina (bijv. /groepenkast/) is relevanter "
                  "en Google zegt niet dat ankers als aparte bestemming tellen")
        sleutel = url.split("#")[0].rstrip("/") or "/"
        if sleutel in urls:
            r.add("LET OP", f"sitelink {i}", url, f"zelfde pagina als sitelink {urls[sleutel]}; kies liever een andere pagina")
        urls.setdefault(sleutel, i)
    if data["sitelinks"] and len(data["sitelinks"]) < 6:
        r.add("TIP", "sitelinks", "", f"{len(data['sitelinks'])} sitelinks; Google raadt minimaal 6 aan (advertentiesterkte)")

    # Highlights
    for i, t in enumerate(data["highlights"], 1):
        controleer_tekst(r, f"highlight {i}", t, "highlights", args.taal, cfg)
        alle_teksten.append((f"highlight {i}", t))
    if data["highlights"] and len(data["highlights"]) < 4:
        r.add("TIP", "highlights", "", "minimaal 2 nodig om te tonen; 4 of meer geeft Google keus")

    # Snippets
    for i, regel in enumerate(data["snippets"], 1):
        if ":" not in regel:
            r.add("FOUT", f"snippet {i}", regel, "formaat: Kop: waarde, waarde, waarde")
            continue
        kop, waarden = regel.split(":", 1)
        kop = kop.strip()
        if kop.lower() not in SNIPPET_KOPPEN:
            r.add("FOUT", f"snippet {i}", kop, "geen kop uit de vaste lijst van Google (NL: Services, Typen, Buurten, Merken, ...)")
        vals = [v.strip() for v in waarden.split(",") if v.strip()]
        if not 3 <= len(vals) <= 10:
            r.add("FOUT", f"snippet {i}", kop, f"{len(vals)} waarden; nodig: 3 tot 10 (Google raadt 4+ aan)")
        gezien = set()
        for v in vals:
            controleer_tekst(r, f"snippet {i}", v, "snippetwaarde", args.taal, cfg)
            if PROMO.search(v):
                r.add("FOUT", f"snippet {i}", v, "promotietekst in een snippetwaarde is niet toegestaan")
            if v.lower() in gezien:
                r.add("FOUT", f"snippet {i}", v, "waarde staat er dubbel in")
            gezien.add(v.lower())

    # Prijzen
    bedragen = bekende_bedragen(cfg)
    for i, regel in enumerate(data["prijzen"], 1):
        delen = [d.strip() for d in regel.split("|")]
        if len(delen) != 4:
            r.add("FOUT", f"prijs {i}", regel, "formaat: kop | beschrijving | bedrag | url")
            continue
        kop, besch, bedrag, url = delen
        controleer_tekst(r, f"prijs {i} kop", kop, "prijskop", args.taal, cfg)
        controleer_tekst(r, f"prijs {i} beschrijving", besch, "prijsbeschrijving", args.taal, cfg)
        for deel in (kop, besch):
            if re.search(r"€|\d+\s?euro", deel, re.I):
                r.add("FOUT", f"prijs {i}", deel, "geen prijs in kop of beschrijving; het bedrag hoort in het bedragveld")
            if PROMO.search(deel):
                r.add("FOUT", f"prijs {i}", deel, "promotietekst (zoals 'korting' of 'gratis') is niet toegestaan")
        try:
            waarde = round(getal(bedrag.replace("€", "").strip()), 2)
        except ValueError:
            r.add("FOUT", f"prijs {i}", bedrag, "bedrag is geen getal")
            continue
        if cfg and waarde not in bedragen:
            r.add("FOUT", f"prijs {i}", bedrag, "bedrag staat niet in TARIEVEN in bouw/config.py")
        p = controleer_url(r, f"prijs {i}", url, repo)
        if p and os.path.isfile(p):
            html = open(p, encoding="utf-8").read()
            bedrag_txt = f"{waarde:g}".replace(".", ",")
            if not re.search(r"€\s?(&nbsp;)?" + re.escape(bedrag_txt) + r"(?![\d])", html):
                r.add("FOUT", f"prijs {i}", url, f"€ {bedrag_txt} staat niet op die pagina (beleid Unavailable offers)")
    if data["prijzen"] and len(data["prijzen"]) < 3:
        r.add("FOUT", "prijzen", "", "minimaal 3 prijsitems nodig (Google raadt 5+ aan)")

    # Herhaling over alle teksten heen (beleid Repetition)
    def norm(t):
        return " " + re.sub(r"\W+", " ", t.lower()).strip() + " "

    advertentie = [(f"kop {i}", norm(t)) for i, t in enumerate(data["koppen"], 1)] + \
                  [(f"beschrijving {i}", norm(t)) for i, t in enumerate(data["beschrijvingen"], 1)]
    extensies = [(f"highlight {i}", t) for i, t in enumerate(data["highlights"], 1)]
    for i, regel in enumerate(data["sitelinks"], 1):
        delen = [d.strip() for d in regel.split("|")]
        extensies += [(f"sitelink {i}", delen[0])] + [(f"sitelink {i} regel {j}", d) for j, d in enumerate(delen[2:4], 1) if d]
    for i, regel in enumerate(data["prijzen"], 1):
        delen = [d.strip() for d in regel.split("|")]
        extensies += [(f"prijs {i} kop", delen[0])] + ([(f"prijs {i} beschrijving", delen[1])] if len(delen) > 1 else [])
    for waar, t in extensies:
        n = norm(t)
        if len(n.split()) < 2:
            continue
        for waar_ad, ad in advertentie:
            if n in ad:
                r.add("FOUT", waar, t, f"herhaalt tekst uit {waar_ad}; extensies mogen de advertentietekst niet herhalen")
                break
    for i, k in enumerate(data["koppen"], 1):
        n = norm(k)
        if len(n.split()) >= 2:
            for j, b in enumerate(data["beschrijvingen"], 1):
                if n in norm(b):
                    r.add("LET OP", f"kop {i}", k, f"staat ook letterlijk in beschrijving {j}; zeg in de beschrijving iets anders")

    gezien = {}
    for waar, t in alle_teksten:
        sleutel = re.sub(r"\W+", " ", t.lower()).strip()
        if sleutel in gezien:
            r.add("FOUT", waar, t, f"zelfde tekst als {gezien[sleutel]} (beleid Repetition)")
        else:
            gezien[sleutel] = waar

    r.print()
    sys.exit(1 if r.fouten else 0)


if __name__ == "__main__":
    main()

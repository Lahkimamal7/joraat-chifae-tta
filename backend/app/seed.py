import csv
import math
from pathlib import Path

from app.database import get_connection

CSV_PATH = Path(__file__).resolve().parent.parent / "data" / "tta_ess_inventory.csv"

SERVICES_DATA = [
    ("URGENCES", "Urgences", "Soins aigus", "CSR2", "Accueil et prise en charge des urgences médicales et traumatologiques 24h/24."),
    ("SCANNER", "Scanner", "Imagerie", "CHP", "Tomodensitométrie (TDM) multi-barrettes d'urgence et programmée."),
    ("IRM", "IRM", "Imagerie", "CHR", "Imagerie par Résonance Magnétique haute résolution."),
    ("MATERNITE", "Maternité", "Mère & Enfant", "CSR2", "Suivi obstétrical, accouchements et soins néonatals."),
    ("PEDIATRIE", "Pédiatrie", "Mère & Enfant", "CSU1", "Consultations pédiatriques, urgences infantiles et vaccination."),
    ("CARDIOLOGIE", "Cardiologie", "Spécialités", "CHP", "Soins cardiologiques, ECG, échocardiographie et urgences coronariennes."),
    ("BLOC_OP", "Blocs Opératoires", "Chirurgie", "HP", "Interventions chirurgicales d'urgence et programmées."),
    ("LABORATOIRE", "Laboratoire", "Biologie", "CSU2", "Analyses biologiques, hématologie et biochimie d'urgence."),
]

PROVINCE_NORMALIZE = {
    "Tanger Assilah": "Tanger-Assilah",
    "Mdiq-Fnideq": "M'diq-Fnideq",
    "Tetouan": "Tétouan",
    "Fahs-Anjra": "Fahs-Anjra",
    "Larache": "Larache",
    "Chefchaouen": "Chefchaouen",
    "Ouezzane": "Ouezzane",
    "Al Hoceima": "Al Hoceima",
}

CATEGORY_TO_TIER = {
    "HIR": "CHI",
    "HR": "CHR",
    "CPU": "CHR",
    "HPsyR": "CHR",
    "HP": "CHP",
    "CRO": "CHP",
    "HPsyP": "CHP",
    "HPr": "HP",
    "CSU-2": "CSU2",
    "CSU-1": "CSU1",
    "CSR-2": "CSR2",
    "CSR-1": "CSR1",
    "DR": "DR",
    "CRSR": "CRSR",
    "CDTMR": "CDTMR",
    "LSP": "LSP",
}

TIER_SERVICES_MAP = {
    "CHI": ["URGENCES", "SCANNER", "IRM", "MATERNITE", "PEDIATRIE", "CARDIOLOGIE", "BLOC_OP", "LABORATOIRE"],
    "CHR": ["URGENCES", "SCANNER", "IRM", "MATERNITE", "PEDIATRIE", "CARDIOLOGIE", "BLOC_OP", "LABORATOIRE"],
    "CHP": ["URGENCES", "SCANNER", "MATERNITE", "PEDIATRIE", "CARDIOLOGIE", "BLOC_OP", "LABORATOIRE"],
    "HP": ["URGENCES", "MATERNITE", "PEDIATRIE", "BLOC_OP", "LABORATOIRE"],
    "CSU2": ["URGENCES", "MATERNITE", "PEDIATRIE", "LABORATOIRE"],
    "CSU1": ["PEDIATRIE", "MATERNITE"],
    "CSR2": ["URGENCES", "MATERNITE", "PEDIATRIE"],
    "CSR1": ["PEDIATRIE", "MATERNITE"],
    "DR": ["PEDIATRIE"],
    "CRSR": ["MATERNITE", "PEDIATRIE"],
    "CDTMR": ["LABORATOIRE"],
    "LSP": ["LABORATOIRE"],
}

TIER_DEFAULT_BEDS = {
    "CHI": 380,
    "CHR": 320,
    "CHP": 190,
    "HP": 75,
    "CSU2": 10,
    "CSU1": 0,
    "CSR2": 6,
    "CSR1": 0,
    "DR": 0,
    "CRSR": 0,
    "CDTMR": 0,
    "LSP": 0,
}

PROVINCE_PHONE_PREFIX = {
    "Tanger-Assilah": "+212 539 93",
    "M'diq-Fnideq": "+212 539 67",
    "Tétouan": "+212 539 96",
    "Fahs-Anjra": "+212 539 35",
    "Larache": "+212 539 91",
    "Chefchaouen": "+212 539 98",
    "Ouezzane": "+212 537 90",
    "Al Hoceima": "+212 539 98",
}

TERRITORIAL_STATS_DATA = [
    ("Tanger-Assilah", "01.511", 1494413, 1402668, 91745, 93.86, 6.14, 418844, 14.0, 91.4, 35.7595, -5.8340, 1195.0, 1.9, "Faible"),
    ("M'diq-Fnideq", "01.573", 254064, 240745, 13319, 94.76, 5.24, 67797, 16.0, 88.2, 35.6858, -5.3253, 213.0, 2.4, "Faible"),
    ("Tétouan", "01.571", 611928, 440054, 171874, 71.91, 28.09, 157384, 24.0, 76.5, 35.5711, -5.3724, 2541.0, 5.8, "Modéré"),
    ("Fahs-Anjra", "01.227", 100789, 3763, 97026, 3.73, 96.27, 25160, 38.0, 58.4, 35.6642, -5.5111, 799.0, 9.4, "Élevé"),
    ("Larache", "01.331", 510211, 275450, 234761, 53.99, 46.01, 124642, 31.0, 66.8, 35.1932, -6.1557, 2783.0, 7.2, "Modéré"),
    ("Chefchaouen", "01.151", 412713, 62632, 350081, 15.18, 84.82, 90956, 54.0, 44.2, 35.1688, -5.2636, 3427.0, 14.6, "Critique"),
    ("Ouezzane", "01.405", 274577, 74526, 200051, 27.14, 72.86, 74896, 48.0, 49.6, 34.7973, -5.5822, 2004.0, 12.8, "Critique"),
    ("Al Hoceima", "01.051", 371527, 138977, 232550, 37.41, 62.59, 89181, 51.0, 46.8, 35.0600, -4.1800, 3550.0, 11.9, "Critique"),
]


def _format_facility_name(raw_name: str, tier: str, commune: str, province: str) -> str:
    clean = raw_name.strip()
    low = clean.lower()
    if province == "Tanger-Assilah" and tier == "CHR" and "mohamed v" in low and "vi" not in low:
        return "CHR Mohammed V (Tanger)"
    if province == "Tétouan" and tier == "CHP" and "civil" in low:
        return "CHP Saniat Rmel (Tétouan)"
    if province == "Al Hoceima" and tier == "CHP" and "mohamed v" in low and "vi" not in low:
        return "CHP Mohammed V (Al Hoceima)"
    if province == "Larache" and tier == "CHP" and "meriem" in low:
        return "CHP Lalla Meryem (Larache)"
    if province == "Chefchaouen" and tier == "CHP" and "mohamed v" in low:
        return "CHP Mohammed V (Chefchaouen)"
    if province == "Ouezzane" and tier == "CHP" and "zahraoui" in low:
        return "CHP Abou Kacem Zahraoui (Ouezzane)"
    if province == "Al Hoceima" and tier == "HP" and "targuist" in low:
        return "HP Targuist"
    if province == "Larache" and tier == "HP" and "ksar" in low:
        return "HP Ksar El Kébir"

    if clean.upper().startswith(tier):
        return clean
    return f"{tier} {clean} ({commune.replace(' (Mun.)', '').replace(' (Arrond.)', '')})"


def _dedupe_coords(lat: float, lng: float, seen: dict[tuple[float, float], int]) -> tuple[float, float]:
    key = (round(lat, 5), round(lng, 5))
    count = seen.get(key, 0)
    seen[key] = count + 1
    if count == 0:
        return lat, lng
    angle = count * 2.399963229728653  # Golden angle spiral (~180m spacing)
    radius = 0.0016 * math.sqrt(count)
    return round(lat + radius * math.cos(angle), 6), round(lng + radius * math.sin(angle), 6)


def seed_database() -> None:
    """Populate SQLite with all 323 real geocoded TTA ESS and RGPH 2024 indicators."""
    conn = get_connection()
    try:
        existing = conn.execute("SELECT COUNT(*) FROM establishments").fetchone()[0]
        if existing >= 300:
            return
        if existing > 0:
            # Upgrade from initial 14-row PoC seed to full 323-ESS inventory cleanly
            for tbl in ("complaints", "reviews", "alerts", "equipments", "service_availability", "establishments", "services", "territorial_stats"):
                conn.execute(f"DELETE FROM {tbl}")
            conn.commit()

        service_ids: dict[str, int] = {}
        for code, name, category, min_tier, desc in SERVICES_DATA:
            cur = conn.execute(
                "INSERT INTO services (code, name, category, min_tier, description) VALUES (?, ?, ?, ?, ?)",
                (code, name, category, min_tier, desc),
            )
            service_ids[code] = int(cur.lastrowid)

        for row in TERRITORIAL_STATS_DATA:
            conn.execute(
                """
                INSERT INTO territorial_stats (
                    province, code_hcp, population_total, population_urban, population_rural,
                    urban_share_pct, rural_share_pct, households, avg_road_access_min,
                    rai_score, center_lat, center_lng, area_km2, poverty_rate_pct, desert_risk
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                row,
            )

        seen_coords: dict[tuple[float, float], int] = {}
        key_ids: dict[str, int] = {}

        with open(CSV_PATH, encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            rows = list(reader)

        # Put hospitals first so CHR Mohammed V (Tanger) is id=1 for Staff default selector
        def _sort_key(r: dict[str, str]):
            is_hosp = 0 if r["source_inventory"] == "Hôpital" else 1
            is_chr_tng = 0 if ("Tanger" in r["province"] and r["category_code"] == "HR" and "Mohamed V" in r["establishment_name"]) else 1
            return (is_chr_tng, is_hosp, r["province"], r["establishment_name"])

        rows.sort(key=_sort_key)

        for idx, r in enumerate(rows, start=1):
            province = PROVINCE_NORMALIZE.get(r["province"].strip(), r["province"].strip())
            commune = r["commune"].strip()
            cat_code = r["category_code"].strip()
            tier = CATEGORY_TO_TIER.get(cat_code, "CSR1")
            tier_label = r["category_name"].strip() or tier
            name = _format_facility_name(r["establishment_name"], tier, commune, province)

            lat = float(r["latitude"])
            lng = float(r["longitude"])
            lat, lng = _dedupe_coords(lat, lng, seen_coords)

            is_24h = 1 if tier in ("CHI", "CHR", "CHP", "HP", "CSR2") else 0
            beds = TIER_DEFAULT_BEDS.get(tier, 0)
            prefix = PROVINCE_PHONE_PREFIX.get(province, "+212 539 90")
            phone = f"{prefix} {10 + (idx % 89):02d} {10 + ((idx * 7) % 89):02d}"
            address = f"{commune.replace(' (Mun.)', '').replace(' (Arrond.)', '')}, Province de {province}"
            code = f"{tier}-{idx:03d}"

            overall_status = "Disponible"
            if name == "CHR Mohammed V (Tanger)":
                overall_status = "Perturbé"
                beds = 420
            elif name == "CHP Saniat Rmel (Tétouan)":
                beds = 310
            elif name == "CHP Mohammed V (Al Hoceima)":
                overall_status = "Perturbé"
                beds = 240
            elif name == "CHP Mohammed V (Chefchaouen)":
                overall_status = "Perturbé"
                beds = 165
            elif name == "CHP Abou Kacem Zahraoui (Ouezzane)":
                overall_status = "Perturbé"
                beds = 150
            elif "ketama" in name.lower() and tier == "CSR2":
                overall_status = "Indisponible"

            cur = conn.execute(
                """
                INSERT INTO establishments (
                    code, name, tier, tier_label, province, commune, address,
                    latitude, longitude, phone, beds_count, is_24h, overall_status, last_certified_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    code,
                    name,
                    tier,
                    tier_label,
                    province,
                    commune,
                    address,
                    lat,
                    lng,
                    phone,
                    beds,
                    is_24h,
                    overall_status,
                    "2026-12-13T12:00:00",
                ),
            )
            est_id = int(cur.lastrowid)

            if name == "CHR Mohammed V (Tanger)":
                key_ids["CHR-TNG-MV"] = est_id
            elif name == "CHP Saniat Rmel (Tétouan)":
                key_ids["CHP-TET-SR"] = est_id
            elif name == "CHP Mohammed V (Al Hoceima)":
                key_ids["CHP-HOC-MV"] = est_id
            elif name == "CHP Lalla Meryem (Larache)":
                key_ids["CHP-LAR-LM"] = est_id
            elif name == "CHP Mohammed V (Chefchaouen)":
                key_ids["CHP-CHF-MV"] = est_id
            elif name == "CHP Abou Kacem Zahraoui (Ouezzane)":
                key_ids["CHP-OUE-AKZ"] = est_id
            elif name == "HP Ksar El Kébir":
                key_ids["HP-LAR-KEK"] = est_id
            elif name == "HP Targuist":
                key_ids["HP-HOC-TRG"] = est_id
            elif "ketama" in name.lower() and tier == "CSR2" and "CSR-KTM" not in key_ids:
                key_ids["CSR-KTM"] = est_id

            svc_list = list(TIER_SERVICES_MAP.get(tier, ["PEDIATRIE"]))
            if cat_code in ("HPsyR", "HPsyP", "CPU"):
                svc_list = ["URGENCES", "LABORATOIRE"]
            elif cat_code == "CRO":
                svc_list = ["SCANNER", "LABORATOIRE"]
            if name in ("CHP Saniat Rmel (Tétouan)", "CHP Mohammed V (Al Hoceima)") and "IRM" not in svc_list:
                svc_list.append("IRM")

            for svc_code in svc_list:
                status = "Disponible"
                wait_min = 12 + (idx % 12)
                note = "Service opérationnel"

                if name == "CHR Mohammed V (Tanger)" and svc_code == "SCANNER":
                    status, wait_min, note = "Indisponible", 0, "Scanner TDM en panne — réorientation vers CHP Saniat Rmel (Tétouan)"
                elif name == "CHP Saniat Rmel (Tétouan)" and svc_code == "SCANNER":
                    status, wait_min, note = "Disponible", 20, "Scanner TDM 64 barrettes opérationnel — renfort Tanger activé"
                elif name == "CHP Mohammed V (Al Hoceima)" and svc_code == "IRM":
                    status, wait_min, note = "Indisponible", 0, "IRM hors service — panne du circuit cryogénique"
                elif name == "CHP Mohammed V (Chefchaouen)" and svc_code == "URGENCES":
                    status, wait_min, note = "Perturbé", 52, "Forte affluence aux urgences — délai allongé"
                elif name == "CHP Abou Kacem Zahraoui (Ouezzane)" and svc_code == "SCANNER":
                    status, wait_min, note = "Perturbé", 45, "Maintenance préventive partielle — urgences vitales prioritaires"
                elif "ketama" in name.lower() and tier == "CSR2" and svc_code == "MATERNITE":
                    status, wait_min, note = "Indisponible", 0, "Sage-femme absente — orienter vers HP Targuist"

                conn.execute(
                    """
                    INSERT INTO service_availability (
                        establishment_id, service_id, status, wait_time_min, note, updated_by, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        est_id,
                        service_ids[svc_code],
                        status,
                        wait_min,
                        note,
                        f"Direction {tier} {province}",
                        "2026-12-13T12:00:00",
                    ),
                )

            # Seed heavy equipment on hospital tiers
            if tier in ("CHI", "CHR", "CHP", "HP"):
                eq_specs = []
                if tier in ("CHI", "CHR", "CHP"):
                    eq_specs.append(("SCANNER", f"Scanner TDM ({commune.replace(' (Mun.)', '')})", "Scanner"))
                    eq_specs.append(("BLOC_OP", "Bloc Opératoire Principal", "Bloc"))
                if tier in ("CHI", "CHR") or name in ("CHP Saniat Rmel (Tétouan)", "CHP Mohammed V (Al Hoceima)"):
                    eq_specs.append(("IRM", f"IRM 1.5 Tesla ({province})", "IRM"))
                if tier == "HP":
                    eq_specs.append(("BLOC_OP", "Bloc Opératoire de Proximité", "Bloc"))
                    eq_specs.append(("LABORATOIRE", "Automate Biologie Urgences", "Laboratoire"))

                for svc_c, eq_name, eq_type in eq_specs:
                    eq_status, reason, rep_at, est_rep = "Disponible", None, None, None
                    if name == "CHR Mohammed V (Tanger)" and eq_type == "Scanner":
                        eq_status = "Indisponible"
                        reason = "Panne du tube à rayons X — pièce commandée"
                        rep_at = "2026-12-12T16:40:00"
                        est_rep = "2026-12-15"
                    elif name == "CHP Mohammed V (Al Hoceima)" and eq_type == "IRM":
                        eq_status = "Indisponible"
                        reason = "Panne du compresseur cryogénique hélium"
                        rep_at = "2026-12-11T09:15:00"
                        est_rep = "2026-12-18"
                    elif name == "CHP Abou Kacem Zahraoui (Ouezzane)" and eq_type == "Scanner":
                        eq_status = "Perturbé"
                        reason = "Surchauffe refroidissement — réservé urgences vitales"
                        rep_at = "2026-12-13T07:45:00"
                        est_rep = "2026-12-16"

                    conn.execute(
                        """
                        INSERT INTO equipments (
                            establishment_id, service_id, name, equipment_type, status,
                            breakdown_reason, reported_at, estimated_repair_date, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            est_id,
                            service_ids.get(svc_c),
                            eq_name,
                            eq_type,
                            eq_status,
                            reason,
                            rep_at,
                            est_rep,
                            rep_at or "2026-12-13T10:00:00",
                        ),
                    )

        # Seed active alerts, reviews, and complaints on key facilities
        alerts_seed = [
            ("CHR-TNG-MV", "critical", "Scanner TDM en panne — Réorientation active", "Le scanner du CHR Mohammed V (Tanger) est temporairement indisponible. Les examens urgents sont réorientés vers le CHP Saniat Rmel (Tétouan).", "Dr. Nadia El Amrani", "2026-12-13T08:15:00"),
            ("CHP-HOC-MV", "critical", "IRM indisponible jusqu'au 18/12", "Maintenance cryogénique en cours sur l'IRM d'Al Hoceima. Réorientation vers Tétouan ou Tanger pour les examens urgents.", "Ing. Karim Bennis", "2026-12-12T17:00:00"),
            ("CHP-CHF-MV", "warning", "Forte affluence aux Urgences", "Temps d'attente estimé à 52 minutes aux urgences de Chefchaouen. Les cas bénins peuvent consulter au CSR2 Bab Taza.", "Dr. Youssef Tazi", "2026-12-13T11:00:00"),
            ("CSR-KTM", "warning", "Maternité temporairement suspendue à Ketama", "Absence de garde obstétricale ce jour. Les patientes sont orientées vers l'HP Targuist.", "Inf. Chef Fatima Zohra", "2026-12-13T08:45:00"),
        ]
        for k, sev, title, msg, pub, ts in alerts_seed:
            if k in key_ids:
                conn.execute(
                    "INSERT INTO alerts (establishment_id, severity, title, message, is_active, published_by, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)",
                    (key_ids[k], sev, title, msg, pub, ts),
                )

        reviews_seed = [
            ("CHR-TNG-MV", "Salma B.", "Urgences", 4, "Prise en charge rapide au triage malgré l'affluence du matin.", "2026-12-12T14:20:00"),
            ("CHR-TNG-MV", "Yassine K.", "Scanner", 3, "Scanner en panne mais l'application nous a orientés directement vers Tétouan sans déplacement inutile.", "2026-12-13T09:40:00"),
            ("CHP-TET-SR", "Meryem H.", "Scanner", 5, "Accueil fluide, scanner réalisé en moins de 25 minutes suite à la réorientation depuis Tanger.", "2026-12-13T11:05:00"),
            ("CHP-TET-SR", "Omar L.", "Maternité", 5, "Équipe de garde très attentive et locaux propres.", "2026-12-11T19:15:00"),
            ("CHP-HOC-MV", "Rachid A.", "Urgences", 4, "Personnel réactif, attente raisonnable aux urgences.", "2026-12-12T21:10:00"),
            ("CHP-LAR-LM", "Khadija M.", "Pédiatrie", 5, "Médecin pédiatre disponible immédiatement, très bon suivi.", "2026-12-12T10:30:00"),
            ("CHP-CHF-MV", "Hamza E.", "Urgences", 3, "Service efficace mais salle d'attente chargée en fin de matinée.", "2026-12-13T11:50:00"),
            ("CHP-OUE-AKZ", "Nawal S.", "Maternité", 4, "Bonne prise en charge à la maternité d'Ouezzane.", "2026-12-11T16:00:00"),
            ("HP-LAR-KEK", "Tarik Z.", "Urgences", 4, "Hôpital de proximité utile et équipe accueillante.", "2026-12-12T08:45:00"),
            ("HP-HOC-TRG", "Amina R.", "Maternité", 5, "Accueil rassurant pour les patientes venant des douars voisins.", "2026-12-12T15:30:00"),
        ]
        for k, author, svc, rating, comment, ts in reviews_seed:
            if k in key_ids:
                conn.execute(
                    "INSERT INTO reviews (establishment_id, author_name, service_name, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (key_ids[k], author, svc, rating, comment, ts),
                )

        complaints_seed = [
            ("CHR-TNG-MV", "Karim T.", "Scanner", "Équipement en panne", "Délai de réparation du scanner jugé long pour les patients de Tanger.", "En cours", "Pièce expédiée ; réorientation active vers CHP Saniat Rmel.", "Dr. Nadia El Amrani", "2026-12-12T18:00:00", "2026-12-13T09:00:00"),
            ("CHR-TNG-MV", "Latifa B.", "Urgences", "Attente", "Manque de signalétique à l'entrée des urgences traumatologiques.", "Résolue", "Nouveaux panneaux installés dans le hall d'accueil.", "Mme S. Berrada", "2026-12-10T14:00:00", "2026-12-12T11:00:00"),
            ("CHP-HOC-MV", "Mohssine Z.", "IRM", "Équipement en panne", "Report de rendez-vous IRM sans notification préalable.", "Reçue", None, None, "2026-12-13T09:15:00", "2026-12-13T09:15:00"),
            ("CHP-CHF-MV", "Samira K.", "Urgences", "Attente", "Plus d'une heure d'attente pour un tri pédiatrique.", "En cours", "Renfort infirmier demandé pour la plage 11h-19h.", "Dr. Youssef Tazi", "2026-12-13T10:40:00", "2026-12-13T11:45:00"),
            ("CHP-TET-SR", "Adil E.", "Laboratoire", "Accueil", "File d'attente dense au guichet de retrait des analyses.", "Résolue", "Ouverture d'un second guichet matinal.", "M. F. Chaoui", "2026-12-09T10:00:00", "2026-12-11T16:30:00"),
        ]
        for k, cit, svc, cat, desc, st, resp, hb, c_at, u_at in complaints_seed:
            if k in key_ids:
                conn.execute(
                    """
                    INSERT INTO complaints (
                        establishment_id, citizen_name, service_name, category, description,
                        status, response_note, handled_by, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (key_ids[k], cit, svc, cat, desc, st, resp, hb, c_at, u_at),
                )

        conn.commit()
    finally:
        conn.close()

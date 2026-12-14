import json
import os
import re
import unicodedata
import urllib.request
from typing import Any, Optional

from app.database import get_connection

CITY_ORIGINS = [
    ("tanger", "Tanger-Assilah", 35.7673, -5.8037, ["tanger", "tanja", "assilah", "asilah"]),
    ("tetouan", "Tétouan", 35.5711, -5.3724, ["tetouan", "titouan", "tetwan", "saniat"]),
    ("fnideq", "M'diq-Fnideq", 35.845, -5.357, ["fnideq", "mdiq", "martil", "castillejos"]),
    ("anjra", "Fahs-Anjra", 35.66, -5.515, ["anjra", "fahs"]),
    ("larache", "Larache", 35.1932, -6.1557, ["larache", "laarach", "ksar", "kebir"]),
    ("chefchaouen", "Chefchaouen", 35.1688, -5.2636, ["chefchaouen", "chaouen", "chawen", "bab taza"]),
    ("ouezzane", "Ouezzane", 34.7973, -5.5822, ["ouezzane", "ouazzane", "wazzan", "brikcha"]),
    ("ketama", "Al Hoceima", 34.885, -4.622, ["ketama", "ktama", "issaguen"]),
    ("alhoceima", "Al Hoceima", 35.247, -3.932, ["hoceima", "hociema", "al hoceima", "targuist", "imzouren"]),
]

SERVICE_RULES = [
    ("SCANNER", "Scanner", "Plateau hospitalier (CHP / CHR)", ["scanner", "tdm", "skaner", "skanir", "radiologie", "radio", "tomodensit"]),
    ("IRM", "IRM", "Plateau hospitalier spécialisé (CHR / CHP)", ["irm", "resonance", "mri"]),
    ("MATERNITE", "Maternité", "Maison d'accouchement (CSR2 / CSU2) ou Maternité (HP / CHP)", ["maternit", "accouchement", "enceinte", "grossesse", "wlada", "olada", "sage-femme", "toulid", "accoucher"]),
    ("PEDIATRIE", "Pédiatrie", "Soins de proximité (CSU / CSR) ou Urgences pédiatriques (CHP / CHR)", ["pediatr", "enfant", "bebe", "drari", "wld", "bent", "vaccin", "nourrisson", "fievre"]),
    ("CARDIOLOGIE", "Cardiologie", "Plateau spécialisé (CHP / CHR)", ["cardio", "coeur", "qalb", "galb", "poitrine", "thoracique", "tension", "infarctus"]),
    ("BLOC_OP", "Blocs Opératoires", "Plateau chirurgical (HP / CHP / CHR)", ["bloc", "chirurg", "operat", "fath"]),
    ("LABORATOIRE", "Laboratoire", "Centre équipé (CSU2 / HP / CHP)", ["labo", "analyse", "sang", "tahlil", "biologie"]),
    ("URGENCES", "Urgences", "Service d'Urgences 24h/24 (CHR / CHP / HP ou CSR2 rural)", ["urgence", "urgent", "sbitar", "mustachfa", "accident", "blessure", "douleur", "mrid", "tbib", "hopital"]),
]

ORIENTATION_DISCLAIMER = (
    "Assistant d'orientation uniquement — ne constitue pas un diagnostic médical. "
    "En cas d'urgence vitale, appelez immédiatement le 141 (SAMU) ou le 15 (Protection Civile)."
)


def _normalize(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text.lower())
    clean = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", clean).strip()


def _detect_service(norm: str) -> tuple[str, str, str]:
    for code, name, tier_advice, keywords in SERVICE_RULES:
        if any(kw in norm for kw in keywords):
            return code, name, tier_advice
    return "URGENCES", "Urgences", "Service d'Urgences 24h/24 (CHR / CHP / HP ou CSR2 rural)"


def _detect_origin(norm: str, fallback_lat: float, fallback_lng: float) -> tuple[Optional[str], Optional[str], float, float]:
    for origin_id, province, lat, lng, keywords in CITY_ORIGINS:
        if any(kw in norm for kw in keywords):
            return origin_id, province, lat, lng
    return None, None, fallback_lat, fallback_lng


def _optional_gemini_polish(system_context: str, user_message: str, base_reply: str) -> tuple[str, str]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return base_reply, "local-sql"
    try:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.0-flash:generateContent?key={api_key}"
        )
        payload = json.dumps(
            {
                "contents": [
                    {
                        "parts": [
                            {
                                "text": (
                                    f"{system_context}\n\nQuestion utilisateur: {user_message}\n\n"
                                    f"Données vérifiées SQLite:\n{base_reply}\n\n"
                                    "Reformule en français clair et concis (4-6 lignes max) en conservant exactement tous les chiffres et noms d'établissements."
                                )
                            }
                        ]
                    }
                ]
            }
        ).encode("utf-8")
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
            if text:
                return text, "gemini+sql"
    except Exception:
        pass
    return base_reply, "local-sql"


def handle_patient_chat(
    message: str,
    origin_lat: float,
    origin_lng: float,
    estimate_road_metrics,
) -> dict[str, Any]:
    norm = _normalize(message)
    svc_code, svc_name, care_tier_advice = _detect_service(norm)
    origin_id, detected_province, lat, lng = _detect_origin(norm, origin_lat, origin_lng)

    conn = get_connection()
    try:
        svc_row = conn.execute("SELECT * FROM services WHERE code = ?", (svc_code,)).fetchone()
        rows = conn.execute(
            """
            SELECT e.*, sa.status AS service_status, sa.wait_time_min AS service_wait_min,
                   sa.note AS service_note
            FROM establishments e
            JOIN service_availability sa ON sa.establishment_id = e.id
            WHERE sa.service_id = ?
            """,
            (svc_row["id"],),
        ).fetchall()

        candidates = []
        for r in rows:
            item = dict(r)
            road_km, travel_min = estimate_road_metrics(lat, lng, item["latitude"], item["longitude"], item["province"])
            item["road_distance_km"] = road_km
            item["travel_time_min"] = travel_min
            candidates.append(item)

        candidates.sort(key=lambda x: x["road_distance_km"])
        scoped = [c for c in candidates if c["province"] == detected_province] if detected_province else candidates
        closest = scoped[0] if scoped else (candidates[0] if candidates else None)
        open_scoped = [c for c in scoped if c["service_status"] == "Disponible"]
        open_all = [c for c in candidates if c["service_status"] == "Disponible"]
        recommended = open_scoped[0] if open_scoped else (open_all[0] if open_all else closest)
        rerouted = bool(closest and recommended and closest["id"] != recommended["id"])

        lines = [
            f"Besoin identifié : **{svc_name}** · Niveau recommandé : **{care_tier_advice}**."
        ]
        if rerouted and closest and recommended:
            lines.append(
                f"Attention : l'établissement le plus proche ({closest['name']}) est actuellement "
                f"**{closest['service_status']}** ({closest.get('service_note') or 'indisponibilité déclarée'})."
            )
            lines.append(
                f"Réorientation recommandée : **{recommended['name']}** ({recommended['tier']}, {recommended['province']}) — "
                f"**Disponible**, à environ **{recommended['travel_time_min']} min** ({recommended['road_distance_km']} km, "
                f"attente estimée ~{recommended['service_wait_min']} min)."
            )
        elif recommended:
            lines.append(
                f"Établissement recommandé : **{recommended['name']}** ({recommended['tier']}, {recommended['province']}) — "
                f"Statut **{recommended['service_status']}**, trajet estimé **{recommended['travel_time_min']} min** "
                f"({recommended['road_distance_km']} km, attente ~{recommended['service_wait_min']} min)."
            )
            if recommended.get("service_note"):
                lines.append(f"Note officielle : {recommended['service_note']}.")
        else:
            lines.append("Aucun établissement correspondant n'a été trouvé dans la base locale.")

        base_reply = "\n".join(lines)
        reply, engine = _optional_gemini_polish(
            "Tu es Joraat Chifae AI, assistant d'orientation sanitaire pour la région TTA au Maroc.",
            message,
            base_reply,
        )

        action = (
            {
                "type": "route",
                "service_code": svc_code,
                "service_name": svc_name,
                "origin_id": origin_id,
                "facility_id": recommended["id"],
                "facility_name": recommended["name"],
                "province": recommended["province"],
                "travel_time_min": recommended["travel_time_min"],
                "road_distance_km": recommended["road_distance_km"],
                "rerouted": rerouted,
            }
            if recommended
            else None
        )

        return {
            "mode": "patient",
            "engine": engine,
            "reply": reply,
            "detected": {
                "service_code": svc_code,
                "service_name": svc_name,
                "province": detected_province or (recommended["province"] if recommended else None),
                "care_tier_advice": care_tier_advice,
            },
            "action": action,
            "disclaimer": ORIENTATION_DISCLAIMER,
        }
    finally:
        conn.close()


def handle_hcp_chat(message: str) -> dict[str, Any]:
    norm = _normalize(message)
    conn = get_connection()
    try:
        provinces = [
            dict(r)
            for r in conn.execute(
                """
                SELECT ts.*,
                       (SELECT COUNT(*) FROM establishments e WHERE e.province = ts.province) AS facilities_count
                FROM territorial_stats ts
                ORDER BY ts.rai_score ASC
                """
            ).fetchall()
        ]
        total_pop = sum(p["population_total"] for p in provinces)
        eq_rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT eq.*, e.name AS establishment_name, e.province, e.tier
                FROM equipments eq
                JOIN establishments e ON e.id = eq.establishment_id
                ORDER BY CASE eq.status WHEN 'Indisponible' THEN 0 WHEN 'Perturbé' THEN 1 ELSE 2 END
                """
            ).fetchall()
        ]
        alerts = [
            dict(r)
            for r in conn.execute(
                """
                SELECT a.*, e.name AS establishment_name, e.province
                FROM alerts a
                JOIN establishments e ON e.id = a.establishment_id
                WHERE a.is_active = 1
                """
            ).fetchall()
        ]

        if any(k in norm for k in ["desert", "prioritaire", "rai", "enclav", "rural"]):
            top3 = provinces[:3]
            exposed_rural = sum(p["population_rural"] for p in top3)
            lines = [
                f"Les **3 déserts médicaux prioritaires** de la région TTA (RGPH 2024 — {total_pop:,} hab.) :".replace(",", " "),
            ]
            for idx, p in enumerate(top3, start=1):
                lines.append(
                    f"{idx}. **{p['province']}** — RAI **{p['rai_score']}%**, accès moyen **{p['avg_road_access_min']} min**, "
                    f"{p['rural_share_pct']:.1f}% rural ({p['population_rural']:,} hab. ruraux, {p['facilities_count']} structures).".replace(",", " ")
                )
            lines.append(
                f"Au total, ces 3 provinces concentrent **{exposed_rural:,} habitants ruraux** avec un temps d'accès supérieur à 48 min. "
                "Priorité recommandée : renforcer le maillage CSR2 avec maisons d'accouchement et télémédecine.".replace(",", " ")
            )
            metrics = [
                {"label": "RAI le plus bas", "value": f"{top3[0]['province']} ({top3[0]['rai_score']}%)", "tone": "danger"},
                {"label": "Pop. rurale exposée (Top 3)", "value": f"{exposed_rural:,} hab.".replace(",", " "), "tone": "warning"},
                {"label": "Accès max", "value": f"{top3[0]['avg_road_access_min']} min", "tone": "info"},
            ]
            action = {"type": "simulate", "province": top3[0]["province"], "facility_type": "CSR2"}

        elif any(k in norm for k in ["panne", "impact", "equipement", "scanner", "irm", "alerte", "indisponible"]):
            broken = [eq for eq in eq_rows if eq["status"] == "Indisponible"]
            disturbed = [eq for eq in eq_rows if eq["status"] == "Perturbé"]
            avail_pct = round(((len(eq_rows) - len(broken) - len(disturbed)) / len(eq_rows)) * 100, 1) if eq_rows else 0.0
            affected_provs = {eq["province"] for eq in broken + disturbed}
            affected_pop = sum(p["population_total"] for p in provinces if p["province"] in affected_provs)

            lines = [
                f"**Bilan temps réel des pannes TTA :** {len(broken)} panne(s) critique(s) et {len(disturbed)} équipement(s) perturbé(s) "
                f"(disponibilité régionale : **{avail_pct}%**, {len(alerts)} alerte(s) active(s))."
            ]
            for eq in broken[:4]:
                lines.append(
                    f"• **[Indisponible]** {eq['name']} au **{eq['establishment_name']}** ({eq['province']}) — "
                    f"{eq.get('breakdown_reason') or 'maintenance en cours'}"
                    + (f" (reprise estimée : {eq['estimated_repair_date']})." if eq.get("estimated_repair_date") else ".")
                )
            for eq in disturbed[:3]:
                lines.append(
                    f"• **[Perturbé]** {eq['name']} au **{eq['establishment_name']}** — {eq.get('breakdown_reason') or 'capacité réduite'}."
                )
            lines.append(
                f"Impact territorial : **{len(affected_provs)} province(s)** concernée(s) représentant **{affected_pop:,} habitants**, "
                "avec report de charge vers le CHP Saniat Rmel (Tétouan).".replace(",", " ")
            )
            metrics = [
                {"label": "Pannes critiques", "value": str(len(broken)), "tone": "danger"},
                {"label": "Dispo. équipements", "value": f"{avail_pct}%", "tone": "success" if avail_pct >= 80 else "warning"},
                {"label": "Pop. impactée", "value": f"{round(affected_pop / 1_000_000, 2)}M hab.", "tone": "info"},
            ]
            action = None

        elif any(k in norm for k in ["implanter", "implantation", "chp", "csr", "nouveau", "construire", "recommander", "invest"]):
            scored = []
            for p in provinces:
                score = (100.0 - p["rai_score"]) * p["avg_road_access_min"] * (p["population_rural"] / 100000.0) / max(1, p["facilities_count"])
                scored.append((score, p))
            scored.sort(key=lambda x: x[0], reverse=True)
            best = scored[0][1]
            second = scored[1][1]
            target_type = "CSR2" if "csr" in norm else ("CSU1" if "csu" in norm else "CHP")

            lines = [
                f"**Recommandation prioritaire d'implantation ({target_type}) :** Province de **{best['province']}**.",
                f"Justification RGPH 2024 : {best['population_total']:,} habitants dont **{best['rural_share_pct']:.1f}% en milieu rural**, "
                f"score RAI le plus faible (**{best['rai_score']}%**) et temps d'accès moyen de **{best['avg_road_access_min']} min**.".replace(",", " "),
                f"Seconde priorité : **{second['province']}** (RAI {second['rai_score']}%, accès {second['avg_road_access_min']} min).",
                f"Cliquez ci-dessous pour projeter l'impact exact d'un nouveau **{target_type}** dans le simulateur What-If.",
            ]
            metrics = [
                {"label": "Province N°1", "value": best["province"], "tone": "danger"},
                {"label": "Structure ciblée", "value": target_type, "tone": "info"},
                {"label": "RAI actuel", "value": f"{best['rai_score']}%", "tone": "warning"},
            ]
            action = {"type": "simulate", "province": best["province"], "facility_type": target_type}

        else:
            sat = conn.execute("SELECT ROUND(AVG(rating), 2) FROM reviews").fetchone()[0] or 0
            open_comp = conn.execute("SELECT COUNT(*) FROM complaints WHERE status != 'Résolue'").fetchone()[0]
            avg_rai = round(sum(p["rai_score"] * p["population_total"] for p in provinces) / total_pop, 1) if total_pop else 0
            lines = [
                f"**Synthèse Territoriale TTA (RGPH 2024) :** {total_pop:,} habitants répartis sur 8 provinces, "
                f"score RAI régional pondéré de **{avg_rai}%**.".replace(",", " "),
                f"État du réseau : {len(eq_rows)} équipements suivis, {len(alerts)} alerte(s) active(s), "
                f"satisfaction citoyenne de **{sat}/5** et **{open_comp} réclamation(s)** ouverte(s).",
                "Zones nécessitant une intervention prioritaire : Chefchaouen, Al Hoceima et Ouezzane.",
            ]
            metrics = [
                {"label": "Population TTA", "value": f"{total_pop:,}".replace(",", " "), "tone": "info"},
                {"label": "RAI régional", "value": f"{avg_rai}%", "tone": "success"},
                {"label": "Satisfaction", "value": f"{sat}/5", "tone": "warning"},
            ]
            action = {"type": "simulate", "province": "Chefchaouen", "facility_type": "CHP"}

        base_reply = "\n".join(lines)
        reply, engine = _optional_gemini_polish(
            "Tu es l'Analyste Territorial IA du HCP pour la région Tanger-Tétouan-Al Hoceima.",
            message,
            base_reply,
        )

        return {
            "mode": "hcp",
            "engine": engine,
            "reply": reply,
            "metrics": metrics,
            "action": action,
        }
    finally:
        conn.close()

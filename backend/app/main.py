from contextlib import asynccontextmanager
from datetime import datetime, timezone
import math
from pathlib import Path
from typing import Any, Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.ai_engine import handle_hcp_chat, handle_patient_chat
from app.database import get_connection, init_db
from app.seed import seed_database


StatusLiteral = Literal["Disponible", "Perturbé", "Indisponible"]


class ReviewCreate(BaseModel):
    author_name: str = Field(..., min_length=2, max_length=80)
    service_name: str = Field(..., min_length=2, max_length=80)
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(..., min_length=4, max_length=600)


class ComplaintCreate(BaseModel):
    citizen_name: str = Field(..., min_length=2, max_length=80)
    service_name: str = Field(..., min_length=2, max_length=80)
    category: str = Field(..., min_length=2, max_length=80)
    description: str = Field(..., min_length=5, max_length=800)


class ServiceAvailabilityUpdate(BaseModel):
    status: StatusLiteral
    wait_time_min: Optional[int] = Field(default=None, ge=0, le=360)
    note: Optional[str] = Field(default=None, max_length=400)
    updated_by: str = Field(default="Agent Staff", min_length=2, max_length=100)


class EquipmentStatusUpdate(BaseModel):
    status: StatusLiteral
    breakdown_reason: Optional[str] = Field(default=None, max_length=400)
    estimated_repair_date: Optional[str] = Field(default=None, max_length=40)
    updated_by: str = Field(default="Agent Staff", min_length=2, max_length=100)


class EquipmentBreakdownCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    equipment_type: Literal["Scanner", "IRM", "Bloc", "Laboratoire", "Radiologie", "Monitoring"]
    status: StatusLiteral = "Indisponible"
    breakdown_reason: str = Field(..., min_length=4, max_length=400)
    estimated_repair_date: Optional[str] = Field(default=None, max_length=40)
    updated_by: str = Field(default="Agent Staff", min_length=2, max_length=100)


class AlertCreate(BaseModel):
    severity: Literal["info", "warning", "critical"] = "warning"
    title: str = Field(..., min_length=3, max_length=140)
    message: str = Field(..., min_length=5, max_length=600)
    published_by: str = Field(default="Agent Staff", min_length=2, max_length=100)


class AlertToggle(BaseModel):
    is_active: bool


class ComplaintUpdate(BaseModel):
    status: Literal["Reçue", "En cours", "Résolue"]
    response_note: Optional[str] = Field(default=None, max_length=500)
    handled_by: str = Field(default="Agent Staff", min_length=2, max_length=100)


class HcpSimulationRequest(BaseModel):
    province: str
    facility_type: Literal["CSR2", "CSU1", "CHP"]


class AiChatRequest(BaseModel):
    mode: Literal["patient", "hcp"]
    message: str = Field(..., min_length=2, max_length=600)
    origin_lat: float = 35.7673
    origin_lng: float = -5.8037


EQUIPMENT_TO_SERVICE_CODE = {
    "Scanner": "SCANNER",
    "IRM": "IRM",
    "Bloc": "BLOC_OP",
    "Laboratoire": "LABORATOIRE",
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")


def _recompute_establishment_status(conn, establishment_id: int) -> str:
    svc_statuses = [
        r["status"]
        for r in conn.execute(
            "SELECT status FROM service_availability WHERE establishment_id = ?",
            (establishment_id,),
        ).fetchall()
    ]
    eq_statuses = [
        r["status"]
        for r in conn.execute(
            "SELECT status FROM equipments WHERE establishment_id = ?",
            (establishment_id,),
        ).fetchall()
    ]
    if svc_statuses and all(s == "Indisponible" for s in svc_statuses):
        overall = "Indisponible"
    elif any(s in ("Indisponible", "Perturbé") for s in svc_statuses + eq_statuses):
        overall = "Perturbé"
    else:
        overall = "Disponible"

    conn.execute(
        "UPDATE establishments SET overall_status = ?, last_certified_at = ? WHERE id = ?",
        (overall, _now_iso(), establishment_id),
    )
    return overall


MOUNTAIN_PROVINCES = {"Chefchaouen", "Al Hoceima", "Ouezzane"}


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _estimate_road_metrics(lat1: float, lng1: float, lat2: float, lng2: float, province: str) -> tuple[float, int]:
    straight = _haversine_km(lat1, lng1, lat2, lng2)
    sinuosity = 1.38 if province in MOUNTAIN_PROVINCES else 1.26
    road_km = round(max(0.8, straight * sinuosity), 1)
    avg_speed = 42.0 if province in MOUNTAIN_PROVINCES else 54.0
    travel_min = max(4, int(round((road_km / avg_speed) * 60)))
    return road_km, travel_min


def _build_route_polyline(lat1: float, lng1: float, lat2: float, lng2: float) -> list[list[float]]:
    dlat = lat2 - lat1
    dlng = lng2 - lng1
    curve = 0.08
    mid1 = [round(lat1 + dlat * 0.35 - dlng * curve, 6), round(lng1 + dlng * 0.35 + dlat * curve, 6)]
    mid2 = [round(lat1 + dlat * 0.70 + dlng * (curve * 0.5), 6), round(lng1 + dlng * 0.70 - dlat * (curve * 0.5), 6)]
    return [[lat1, lng1], mid1, mid2, [lat2, lng2]]


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    seed_database()
    yield


app = FastAPI(
    title="JORAAT CHIFAE API",
    description="Plateforme d'accès aux soins et de planification territoriale — Tanger-Tétouan-Al Hoceima",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _enrich_establishment(conn, est_row) -> dict[str, Any]:
    est = dict(est_row)
    est_id = est["id"]

    services_rows = conn.execute(
        """
        SELECT sa.id, s.id AS service_id, s.code, s.name, s.category, s.min_tier,
               sa.status, sa.wait_time_min, sa.note, sa.updated_by, sa.updated_at
        FROM service_availability sa
        JOIN services s ON s.id = sa.service_id
        WHERE sa.establishment_id = ?
        ORDER BY s.id
        """,
        (est_id,),
    ).fetchall()

    equipments_rows = conn.execute(
        """
        SELECT id, establishment_id, service_id, name, equipment_type, status,
               breakdown_reason, reported_at, estimated_repair_date, updated_at
        FROM equipments
        WHERE establishment_id = ?
        ORDER BY CASE status WHEN 'Indisponible' THEN 0 WHEN 'Perturbé' THEN 1 ELSE 2 END, id
        """,
        (est_id,),
    ).fetchall()

    alerts_count = conn.execute(
        "SELECT COUNT(*) FROM alerts WHERE establishment_id = ? AND is_active = 1",
        (est_id,),
    ).fetchone()[0]

    review_agg = conn.execute(
        "SELECT COALESCE(ROUND(AVG(rating), 2), 0) AS avg_rating, COUNT(*) AS cnt FROM reviews WHERE establishment_id = ?",
        (est_id,),
    ).fetchone()

    est["is_24h"] = bool(est["is_24h"])
    est["services"] = [dict(r) for r in services_rows]
    est["equipments"] = [dict(r) for r in equipments_rows]
    est["active_alerts_count"] = int(alerts_count)
    est["avg_rating"] = float(review_agg["avg_rating"]) if review_agg["cnt"] > 0 else None
    est["reviews_count"] = int(review_agg["cnt"])
    return est


@app.get("/api/v1/health")
def health_check():
    conn = get_connection()
    try:
        tables = [
            "establishments",
            "services",
            "service_availability",
            "equipments",
            "alerts",
            "reviews",
            "complaints",
            "territorial_stats",
        ]
        counts = {t: int(conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]) for t in tables}
        pop = conn.execute("SELECT COALESCE(SUM(population_total), 0) FROM territorial_stats").fetchone()[0]
        return {
            "status": "ok",
            "platform": "JORAAT CHIFAE (جرعة شفاء)",
            "region": "Tanger-Tétouan-Al Hoceima",
            "population_rgph_2024": int(pop),
            "counts": counts,
        }
    finally:
        conn.close()


@app.get("/api/v1/services")
def list_services():
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM services ORDER BY id").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@app.get("/api/v1/establishments")
def list_establishments(
    province: Optional[str] = Query(default=None),
    tier: Optional[str] = Query(default=None),
    service_code: Optional[str] = Query(default=None),
):
    conn = get_connection()
    try:
        query = "SELECT e.* FROM establishments e WHERE 1=1"
        params: list[Any] = []
        if province:
            query += " AND e.province = ?"
            params.append(province)
        if tier:
            query += " AND e.tier = ?"
            params.append(tier)
        if service_code:
            query += """
                AND EXISTS (
                    SELECT 1 FROM service_availability sa
                    JOIN services s ON s.id = sa.service_id
                    WHERE sa.establishment_id = e.id AND s.code = ?
                )
            """
            params.append(service_code)
        query += " ORDER BY e.id"
        est_rows = conn.execute(query, params).fetchall()
        if not est_rows:
            return []

        svc_by_est: dict[int, list[dict[str, Any]]] = {}
        for r in conn.execute(
            """
            SELECT sa.establishment_id, sa.id, s.id AS service_id, s.code, s.name, s.category, s.min_tier,
                   sa.status, sa.wait_time_min, sa.note, sa.updated_by, sa.updated_at
            FROM service_availability sa
            JOIN services s ON s.id = sa.service_id
            ORDER BY s.id
            """
        ).fetchall():
            d = dict(r)
            eid = d.pop("establishment_id")
            svc_by_est.setdefault(eid, []).append(d)

        eq_by_est: dict[int, list[dict[str, Any]]] = {}
        for r in conn.execute(
            """
            SELECT id, establishment_id, service_id, name, equipment_type, status,
                   breakdown_reason, reported_at, estimated_repair_date, updated_at
            FROM equipments
            ORDER BY CASE status WHEN 'Indisponible' THEN 0 WHEN 'Perturbé' THEN 1 ELSE 2 END, id
            """
        ).fetchall():
            d = dict(r)
            eq_by_est.setdefault(d["establishment_id"], []).append(d)

        alerts_by_est = {
            r["establishment_id"]: int(r["cnt"])
            for r in conn.execute(
                "SELECT establishment_id, COUNT(*) AS cnt FROM alerts WHERE is_active = 1 GROUP BY establishment_id"
            ).fetchall()
        }
        reviews_by_est = {
            r["establishment_id"]: (float(r["avg_rating"]), int(r["cnt"]))
            for r in conn.execute(
                "SELECT establishment_id, ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS cnt FROM reviews GROUP BY establishment_id"
            ).fetchall()
        }

        result = []
        for row in est_rows:
            est = dict(row)
            eid = est["id"]
            est["is_24h"] = bool(est["is_24h"])
            est["services"] = svc_by_est.get(eid, [])
            est["equipments"] = eq_by_est.get(eid, [])
            est["active_alerts_count"] = alerts_by_est.get(eid, 0)
            rev = reviews_by_est.get(eid)
            est["avg_rating"] = rev[0] if rev else None
            est["reviews_count"] = rev[1] if rev else 0
            result.append(est)
        return result
    finally:
        conn.close()


@app.get("/api/v1/establishments/{establishment_id}")
def get_establishment(establishment_id: int):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM establishments WHERE id = ?", (establishment_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Établissement introuvable")
        est = _enrich_establishment(conn, row)
        est["alerts"] = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM alerts WHERE establishment_id = ? ORDER BY is_active DESC, created_at DESC",
                (establishment_id,),
            ).fetchall()
        ]
        est["reviews"] = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM reviews WHERE establishment_id = ? ORDER BY created_at DESC",
                (establishment_id,),
            ).fetchall()
        ]
        est["complaints"] = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM complaints WHERE establishment_id = ? ORDER BY created_at DESC",
                (establishment_id,),
            ).fetchall()
        ]
        return est
    finally:
        conn.close()


@app.get("/api/v1/territorial-stats")
def list_territorial_stats():
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT ts.*,
                   (SELECT COUNT(*) FROM establishments e WHERE e.province = ts.province) AS facilities_count
            FROM territorial_stats ts
            ORDER BY ts.population_total DESC
            """
        ).fetchall()
        provinces = [dict(r) for r in rows]
        total_pop = sum(p["population_total"] for p in provinces)
        total_urban = sum(p["population_urban"] for p in provinces)
        total_rural = sum(p["population_rural"] for p in provinces)
        avg_rai = round(sum(p["rai_score"] * p["population_total"] for p in provinces) / total_pop, 1) if total_pop else 0.0
        avg_access = round(sum(p["avg_road_access_min"] * p["population_total"] for p in provinces) / total_pop, 1) if total_pop else 0.0
        return {
            "region": "Tanger-Tétouan-Al Hoceima",
            "population_total": total_pop,
            "population_urban": total_urban,
            "population_rural": total_rural,
            "rural_share_pct": round((total_rural / total_pop) * 100, 2) if total_pop else 0.0,
            "avg_rai_score": avg_rai,
            "avg_road_access_min": avg_access,
            "provinces_count": len(provinces),
            "provinces": provinces,
        }
    finally:
        conn.close()


@app.get("/api/v1/alerts")
def list_alerts(active_only: bool = True):
    conn = get_connection()
    try:
        sql = """
            SELECT a.*, e.name AS establishment_name, e.tier AS establishment_tier, e.province
            FROM alerts a
            JOIN establishments e ON e.id = a.establishment_id
        """
        if active_only:
            sql += " WHERE a.is_active = 1"
        sql += " ORDER BY CASE a.severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END, a.created_at DESC"
        rows = conn.execute(sql).fetchall()
        result = []
        for r in rows:
            item = dict(r)
            item["is_active"] = bool(item["is_active"])
            result.append(item)
        return result
    finally:
        conn.close()


@app.get("/api/v1/summary")
def get_summary():
    conn = get_connection()
    try:
        tier_rows = conn.execute(
            "SELECT tier, COUNT(*) AS count FROM establishments GROUP BY tier ORDER BY count DESC"
        ).fetchall()
        status_rows = conn.execute(
            "SELECT overall_status, COUNT(*) AS count FROM establishments GROUP BY overall_status"
        ).fetchall()
        eq_rows = conn.execute(
            "SELECT status, COUNT(*) AS count FROM equipments GROUP BY status"
        ).fetchall()
        complaint_rows = conn.execute(
            "SELECT status, COUNT(*) AS count FROM complaints GROUP BY status"
        ).fetchall()
        sat_row = conn.execute(
            "SELECT ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS total_reviews FROM reviews"
        ).fetchone()
        eq_total = sum(r["count"] for r in eq_rows)
        eq_disp = sum(r["count"] for r in eq_rows if r["status"] == "Disponible")
        return {
            "total_establishments": sum(r["count"] for r in tier_rows),
            "by_tier": {r["tier"]: int(r["count"]) for r in tier_rows},
            "by_overall_status": {r["overall_status"]: int(r["count"]) for r in status_rows},
            "equipments_total": eq_total,
            "equipments_by_status": {r["status"]: int(r["count"]) for r in eq_rows},
            "equipment_availability_pct": round((eq_disp / eq_total) * 100, 1) if eq_total else 0.0,
            "complaints_by_status": {r["status"]: int(r["count"]) for r in complaint_rows},
            "avg_satisfaction": float(sat_row["avg_rating"] or 0.0),
            "total_reviews": int(sat_row["total_reviews"] or 0),
        }
    finally:
        conn.close()


@app.get("/api/v1/routing/recommend")
def recommend_route(
    service_code: str = Query(default="URGENCES"),
    origin_lat: float = Query(default=35.7673),
    origin_lng: float = Query(default=-5.8037),
    province: Optional[str] = Query(default=None),
):
    conn = get_connection()
    try:
        svc_row = conn.execute("SELECT * FROM services WHERE code = ?", (service_code,)).fetchone()
        if not svc_row:
            raise HTTPException(status_code=404, detail="Service inconnu")

        rows = conn.execute(
            """
            SELECT e.*, sa.status AS service_status, sa.wait_time_min AS service_wait_min,
                   sa.note AS service_note, sa.updated_at AS service_updated_at
            FROM establishments e
            JOIN service_availability sa ON sa.establishment_id = e.id
            WHERE sa.service_id = ?
            """,
            (svc_row["id"],),
        ).fetchall()

        candidates: list[dict[str, Any]] = []
        for r in rows:
            item = dict(r)
            item["is_24h"] = bool(item["is_24h"])
            road_km, travel_min = _estimate_road_metrics(
                origin_lat, origin_lng, item["latitude"], item["longitude"], item["province"]
            )
            item["road_distance_km"] = road_km
            item["travel_time_min"] = travel_min
            item["total_eta_min"] = travel_min + (item["service_wait_min"] if item["service_status"] != "Indisponible" else 0)
            candidates.append(item)

        candidates.sort(key=lambda x: x["road_distance_km"])

        scoped = [c for c in candidates if c["province"] == province] if province else candidates
        closest = scoped[0] if scoped else (candidates[0] if candidates else None)

        open_scoped = [c for c in scoped if c["service_status"] == "Disponible"]
        open_regional = [c for c in candidates if c["service_status"] == "Disponible"]

        recommended = open_scoped[0] if open_scoped else (open_regional[0] if open_regional else closest)
        rerouted = bool(closest and recommended and closest["id"] != recommended["id"])
        blocked_facility = closest if rerouted else None

        reroute_reason = None
        if rerouted and blocked_facility and recommended:
            status_txt = blocked_facility["service_status"].lower()
            note_part = f" ({blocked_facility['service_note']})" if blocked_facility.get("service_note") else ""
            reroute_reason = (
                f"{svc_row['name']} {status_txt} au {blocked_facility['name']}{note_part}. "
                f"Réorientation automatique vers {recommended['name']} ({recommended['travel_time_min']} min)."
            )

        route_points = (
            _build_route_polyline(origin_lat, origin_lng, recommended["latitude"], recommended["longitude"])
            if recommended
            else []
        )
        blocked_route_points = (
            _build_route_polyline(origin_lat, origin_lng, blocked_facility["latitude"], blocked_facility["longitude"])
            if blocked_facility
            else []
        )

        return {
            "origin": {"latitude": origin_lat, "longitude": origin_lng},
            "service_code": svc_row["code"],
            "service_name": svc_row["name"],
            "province_filter": province,
            "rerouted": rerouted,
            "reroute_reason": reroute_reason,
            "blocked_facility": blocked_facility,
            "recommended_facility": recommended,
            "route_points": route_points,
            "blocked_route_points": blocked_route_points,
            "candidates": scoped if scoped else candidates,
        }
    finally:
        conn.close()


@app.post("/api/v1/establishments/{establishment_id}/reviews", status_code=201)
def create_review(establishment_id: int, payload: ReviewCreate):
    conn = get_connection()
    try:
        exists = conn.execute("SELECT id FROM establishments WHERE id = ?", (establishment_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Établissement introuvable")
        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
        cur = conn.execute(
            """
            INSERT INTO reviews (establishment_id, author_name, service_name, rating, comment, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                establishment_id,
                payload.author_name.strip(),
                payload.service_name.strip(),
                payload.rating,
                payload.comment.strip(),
                now_iso,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM reviews WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.post("/api/v1/establishments/{establishment_id}/complaints", status_code=201)
def create_complaint(establishment_id: int, payload: ComplaintCreate):
    conn = get_connection()
    try:
        exists = conn.execute("SELECT id FROM establishments WHERE id = ?", (establishment_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Établissement introuvable")
        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
        cur = conn.execute(
            """
            INSERT INTO complaints (
                establishment_id, citizen_name, service_name, category, description,
                status, response_note, handled_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'Reçue', NULL, NULL, ?, ?)
            """,
            (
                establishment_id,
                payload.citizen_name.strip(),
                payload.service_name.strip(),
                payload.category.strip(),
                payload.description.strip(),
                now_iso,
                now_iso,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM complaints WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.patch("/api/v1/staff/service-availability/{availability_id}")
def update_service_availability(availability_id: int, payload: ServiceAvailabilityUpdate):
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM service_availability WHERE id = ?", (availability_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Disponibilité service introuvable")

        now_iso = _now_iso()
        wait_min = (
            0
            if payload.status == "Indisponible"
            else (payload.wait_time_min if payload.wait_time_min is not None else max(15, existing["wait_time_min"]))
        )
        note = payload.note if payload.note is not None else existing["note"]
        conn.execute(
            """
            UPDATE service_availability
            SET status = ?, wait_time_min = ?, note = ?, updated_by = ?, updated_at = ?
            WHERE id = ?
            """,
            (payload.status, wait_min, note, payload.updated_by, now_iso, availability_id),
        )
        _recompute_establishment_status(conn, existing["establishment_id"])
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM service_availability WHERE id = ?", (availability_id,)
        ).fetchone()
        return dict(updated)
    finally:
        conn.close()


@app.patch("/api/v1/staff/equipments/{equipment_id}")
def update_equipment_status(equipment_id: int, payload: EquipmentStatusUpdate):
    conn = get_connection()
    try:
        eq = conn.execute("SELECT * FROM equipments WHERE id = ?", (equipment_id,)).fetchone()
        if not eq:
            raise HTTPException(status_code=404, detail="Équipement introuvable")

        now_iso = _now_iso()
        if payload.status == "Disponible":
            reason, rep_at, repair_date = None, None, None
        else:
            reason = payload.breakdown_reason or eq["breakdown_reason"] or f"Incident déclaré ({payload.status})"
            rep_at = eq["reported_at"] or now_iso
            repair_date = payload.estimated_repair_date if payload.estimated_repair_date is not None else eq["estimated_repair_date"]

        conn.execute(
            """
            UPDATE equipments
            SET status = ?, breakdown_reason = ?, reported_at = ?, estimated_repair_date = ?, updated_at = ?
            WHERE id = ?
            """,
            (payload.status, reason, rep_at, repair_date, now_iso, equipment_id),
        )

        # Synchronize linked service availability so Espace Patient routing reflects equipment state live
        if eq["service_id"]:
            sync_note = (
                f"{eq['name']} remis en service"
                if payload.status == "Disponible"
                else f"{eq['name']} : {reason}"
            )
            conn.execute(
                """
                UPDATE service_availability
                SET status = ?, wait_time_min = CASE WHEN ? = 'Indisponible' THEN 0 ELSE MAX(15, wait_time_min) END,
                    note = ?, updated_by = ?, updated_at = ?
                WHERE establishment_id = ? AND service_id = ?
                """,
                (
                    payload.status,
                    payload.status,
                    sync_note,
                    payload.updated_by,
                    now_iso,
                    eq["establishment_id"],
                    eq["service_id"],
                ),
            )

        _recompute_establishment_status(conn, eq["establishment_id"])
        conn.commit()
        updated = conn.execute("SELECT * FROM equipments WHERE id = ?", (equipment_id,)).fetchone()
        return dict(updated)
    finally:
        conn.close()


@app.post("/api/v1/staff/establishments/{establishment_id}/equipments", status_code=201)
def declare_equipment_breakdown(establishment_id: int, payload: EquipmentBreakdownCreate):
    conn = get_connection()
    try:
        est = conn.execute("SELECT * FROM establishments WHERE id = ?", (establishment_id,)).fetchone()
        if not est:
            raise HTTPException(status_code=404, detail="Établissement introuvable")

        now_iso = _now_iso()
        svc_code = EQUIPMENT_TO_SERVICE_CODE.get(payload.equipment_type)
        svc_id = None
        if svc_code:
            svc_row = conn.execute("SELECT id FROM services WHERE code = ?", (svc_code,)).fetchone()
            if svc_row:
                svc_id = svc_row["id"]

        cur = conn.execute(
            """
            INSERT INTO equipments (
                establishment_id, service_id, name, equipment_type, status,
                breakdown_reason, reported_at, estimated_repair_date, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                establishment_id,
                svc_id,
                payload.name.strip(),
                payload.equipment_type,
                payload.status,
                payload.breakdown_reason.strip(),
                now_iso if payload.status != "Disponible" else None,
                payload.estimated_repair_date,
                now_iso,
            ),
        )

        if svc_id and payload.status != "Disponible":
            conn.execute(
                """
                UPDATE service_availability
                SET status = ?, wait_time_min = CASE WHEN ? = 'Indisponible' THEN 0 ELSE wait_time_min END,
                    note = ?, updated_by = ?, updated_at = ?
                WHERE establishment_id = ? AND service_id = ?
                """,
                (
                    payload.status,
                    payload.status,
                    f"Panne déclarée ({payload.name}) : {payload.breakdown_reason}",
                    payload.updated_by,
                    now_iso,
                    establishment_id,
                    svc_id,
                ),
            )

        _recompute_establishment_status(conn, establishment_id)
        conn.commit()
        row = conn.execute("SELECT * FROM equipments WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.post("/api/v1/staff/establishments/{establishment_id}/alerts", status_code=201)
def publish_alert(establishment_id: int, payload: AlertCreate):
    conn = get_connection()
    try:
        est = conn.execute("SELECT id FROM establishments WHERE id = ?", (establishment_id,)).fetchone()
        if not est:
            raise HTTPException(status_code=404, detail="Établissement introuvable")
        now_iso = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO alerts (establishment_id, severity, title, message, is_active, published_by, created_at)
            VALUES (?, ?, ?, ?, 1, ?, ?)
            """,
            (
                establishment_id,
                payload.severity,
                payload.title.strip(),
                payload.message.strip(),
                payload.published_by.strip(),
                now_iso,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM alerts WHERE id = ?", (cur.lastrowid,)).fetchone()
        item = dict(row)
        item["is_active"] = bool(item["is_active"])
        return item
    finally:
        conn.close()


@app.patch("/api/v1/staff/alerts/{alert_id}")
def toggle_alert(alert_id: int, payload: AlertToggle):
    conn = get_connection()
    try:
        existing = conn.execute("SELECT id FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Alerte introuvable")
        conn.execute(
            "UPDATE alerts SET is_active = ? WHERE id = ?",
            (1 if payload.is_active else 0, alert_id),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        item = dict(row)
        item["is_active"] = bool(item["is_active"])
        return item
    finally:
        conn.close()


@app.patch("/api/v1/staff/complaints/{complaint_id}")
def update_complaint(complaint_id: int, payload: ComplaintUpdate):
    conn = get_connection()
    try:
        existing = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Réclamation introuvable")
        now_iso = _now_iso()
        conn.execute(
            """
            UPDATE complaints
            SET status = ?, response_note = ?, handled_by = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.status,
                payload.response_note if payload.response_note is not None else existing["response_note"],
                payload.handled_by,
                now_iso,
                complaint_id,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.post("/api/v1/hcp/simulate")
def simulate_implantation(payload: HcpSimulationRequest):
    conn = get_connection()
    try:
        prov = conn.execute(
            """
            SELECT ts.*,
                   (SELECT COUNT(*) FROM establishments e WHERE e.province = ts.province) AS facilities_count
            FROM territorial_stats ts
            WHERE ts.province = ?
            """,
            (payload.province,),
        ).fetchone()
        if not prov:
            raise HTTPException(status_code=404, detail="Province introuvable")

        p = dict(prov)
        rural_factor = max(0.35, p["rural_share_pct"] / 100.0)
        deficit_factor = max(0.3, (100.0 - p["rai_score"]) / 55.0)

        specs = {
            "CSR2": {
                "label": "Centre de Santé Rural Niveau 2 (avec maison d'accouchement)",
                "base_cover": 26000,
                "base_rai": 6.4,
                "base_time_drop": 9.5,
                "cost_mdh": 14.5,
                "use_rural": True,
            },
            "CSU1": {
                "label": "Centre de Santé Urbain Niveau 1",
                "base_cover": 34000,
                "base_rai": 3.2,
                "base_time_drop": 4.8,
                "cost_mdh": 11.0,
                "use_rural": False,
            },
            "CHP": {
                "label": "Centre Hospitalier Provincial (Urgences, Scanner, Maternité, Blocs)",
                "base_cover": 105000,
                "base_rai": 11.2,
                "base_time_drop": 16.5,
                "cost_mdh": 240.0,
                "use_rural": True,
            },
        }[payload.facility_type]

        target_pool = p["population_rural"] if specs["use_rural"] else p["population_urban"]
        uncovered_pool = max(12000, int(target_pool * (1.0 - p["rai_score"] / 100.0)))
        newly_covered = min(
            int(p["population_total"] * 0.42),
            max(8500, int(round(specs["base_cover"] * (0.75 + 0.5 * deficit_factor)))),
        )
        newly_covered = min(newly_covered, uncovered_pool)

        rai_gain = round(
            min(
                98.0 - p["rai_score"],
                specs["base_rai"] * (0.65 + 0.6 * rural_factor) * (0.7 + 0.45 * deficit_factor),
            ),
            1,
        )
        time_drop = round(
            min(
                p["avg_road_access_min"] - 10.0,
                specs["base_time_drop"] * (0.7 + 0.5 * deficit_factor),
            ),
            1,
        )

        new_rai = round(min(98.5, p["rai_score"] + rai_gain), 1)
        new_access = round(max(10.0, p["avg_road_access_min"] - time_drop), 1)

        if new_rai >= 80:
            new_risk = "Faible"
        elif new_rai >= 65:
            new_risk = "Modéré"
        elif new_rai >= 54:
            new_risk = "Élevé"
        else:
            new_risk = "Critique"

        return {
            "province": p["province"],
            "facility_type": payload.facility_type,
            "facility_label": specs["label"],
            "current": {
                "population_total": p["population_total"],
                "population_rural": p["population_rural"],
                "rural_share_pct": p["rural_share_pct"],
                "rai_score": p["rai_score"],
                "avg_road_access_min": p["avg_road_access_min"],
                "desert_risk": p["desert_risk"],
                "facilities_count": p["facilities_count"],
            },
            "projected": {
                "rai_score": new_rai,
                "avg_road_access_min": new_access,
                "desert_risk": new_risk,
                "facilities_count": p["facilities_count"] + 1,
            },
            "gains": {
                "newly_covered_population": newly_covered,
                "rai_gain_pct": rai_gain,
                "travel_time_reduction_min": time_drop,
                "estimated_investment_mdh": specs["cost_mdh"],
            },
            "simulated_location": {
                "latitude": round(p["center_lat"] - 0.04, 5),
                "longitude": round(p["center_lng"] + 0.05, 5),
                "zone_label": f"Zone prioritaire rurale — {p['province']}",
            },
            "recommendation": (
                f"L'implantation d'un {payload.facility_type} dans la province de {p['province']} "
                f"couvrirait environ {newly_covered:,} habitants supplémentaires, relèverait l'indice RAI "
                f"de +{rai_gain} points (à {new_rai}%) et réduirait le temps d'accès moyen de -{time_drop} min."
            ).replace(",", " "),
        }
    finally:
        conn.close()


@app.post("/api/v1/ai/chat")
def ai_chat(payload: AiChatRequest):
    if payload.mode == "patient":
        return handle_patient_chat(
            message=payload.message,
            origin_lat=payload.origin_lat,
            origin_lng=payload.origin_lng,
            estimate_road_metrics=_estimate_road_metrics,
        )
    return handle_hcp_chat(message=payload.message)


@app.get("/robots.txt", response_class=PlainTextResponse)
def robots_txt():
    return "User-agent: *\nAllow: /\n"


@app.get("/llms.txt", response_class=PlainTextResponse)
def llms_txt():
    """Live Markdown summary readable directly by Claude, Gemini, and other AI assistants."""
    conn = get_connection()
    try:
        total_ess = conn.execute("SELECT COUNT(*) FROM establishments").fetchone()[0]
        tier_rows = conn.execute(
            "SELECT tier, COUNT(*) AS c FROM establishments GROUP BY tier ORDER BY c DESC"
        ).fetchall()
        prov_rows = conn.execute(
            """
            SELECT ts.province, ts.population_total, ts.rural_share_pct, ts.avg_road_access_min,
                   ts.rai_score, ts.desert_risk,
                   (SELECT COUNT(*) FROM establishments e WHERE e.province = ts.province) AS ess_count
            FROM territorial_stats ts
            ORDER BY ts.population_total DESC
            """
        ).fetchall()
        eq_total = conn.execute("SELECT COUNT(*) FROM equipments").fetchone()[0]
        eq_ok = conn.execute("SELECT COUNT(*) FROM equipments WHERE status = 'Disponible'").fetchone()[0]
        tfe = round((eq_ok / eq_total) * 100, 1) if eq_total else 0.0
        broken = conn.execute(
            """
            SELECT e.name AS est, eq.name, eq.status, eq.breakdown_reason, eq.estimated_repair_date
            FROM equipments eq JOIN establishments e ON e.id = eq.establishment_id
            WHERE eq.status != 'Disponible'
            """
        ).fetchall()
        sat = conn.execute("SELECT ROUND(AVG(rating), 2) AS avg_r, COUNT(*) AS cnt FROM reviews").fetchone()

        lines = [
            "# JORAAT CHIFAE (جرعة شفاء) — Plateforme Santé & Territoire (Région TTA, Maroc)",
            "",
            "Plateforme interactive d'accès aux soins (« Le Waze de la Santé »), de gouvernance hospitalière temps réel et de planification territoriale (HCP / RGPH 2024) pour la région Tanger-Tétouan-Al Hoceima.",
            "",
            "## Données temps réel (SQLite live)",
            f"- Population légale RGPH 2024 : 4 030 222 habitants (8 provinces/préfectures)",
            f"- Établissements de santé (ESS) géolocalisés : {total_ess}",
            f"- Répartition par niveau : " + ", ".join(f"{r['tier']} ({r['c']})" for r in tier_rows),
            f"- Équipements lourds suivis : {eq_total} (TFE / disponibilité réelle : {tfe}%)",
            f"- Satisfaction citoyenne : {sat['avg_r']}/5 ({sat['cnt']} avis)",
            "",
            "## Indicateurs territoriaux RGPH 2024 par province",
            "| Province | Population | Part rurale | Accès routier | RAI | Risque désert | ESS |",
            "| --- | ---: | ---: | ---: | ---: | --- | ---: |",
        ]
        for p in prov_rows:
            lines.append(
                f"| {p['province']} | {p['population_total']} | {p['rural_share_pct']}% | "
                f"{p['avg_road_access_min']} min | {p['rai_score']}% | {p['desert_risk']} | {p['ess_count']} |"
            )

        lines.append("")
        lines.append("## Pannes & perturbations actives")
        for b in broken:
            lines.append(
                f"- [{b['status']}] {b['est']} — {b['name']} : {b['breakdown_reason'] or 'incident'} "
                f"(reprise estimée : {b['estimated_repair_date'] or 'n/a'})"
            )

        lines.extend(
            [
                "",
                "## Endpoints JSON ouverts (sans authentification)",
                "- GET /api/v1/health",
                "- GET /api/v1/summary",
                "- GET /api/v1/territorial-stats",
                "- GET /api/v1/establishments",
                "- GET /api/v1/alerts",
                "- GET /api/v1/routing/recommend?service_code=SCANNER&origin_lat=35.7673&origin_lng=-5.8037",
                "- POST /api/v1/hcp/simulate",
                "- POST /api/v1/ai/chat",
                "- GET /openapi.json",
            ]
        )
        return "\n".join(lines) + "\n"
    finally:
        conn.close()


FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")

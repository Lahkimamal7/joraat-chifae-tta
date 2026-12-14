import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "joraat_chifae.db"


def get_connection() -> sqlite3.Connection:
    """Return a configured SQLite connection with foreign keys and Row factory."""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS establishments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    tier TEXT NOT NULL CHECK (tier IN ('CHI', 'CHR', 'CHP', 'HP', 'CSU2', 'CSU1', 'CSR2', 'CSR1', 'DR', 'CRSR', 'CDTMR', 'LSP')),
    tier_label TEXT NOT NULL,
    province TEXT NOT NULL,
    commune TEXT NOT NULL,
    address TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    phone TEXT NOT NULL,
    beds_count INTEGER NOT NULL DEFAULT 0,
    is_24h INTEGER NOT NULL DEFAULT 0 CHECK (is_24h IN (0, 1)),
    overall_status TEXT NOT NULL DEFAULT 'Disponible' CHECK (overall_status IN ('Disponible', 'Perturbé', 'Indisponible')),
    last_certified_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    min_tier TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_availability (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    establishment_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Disponible' CHECK (status IN ('Disponible', 'Perturbé', 'Indisponible')),
    wait_time_min INTEGER NOT NULL DEFAULT 15,
    note TEXT,
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (establishment_id, service_id),
    FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS equipments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    establishment_id INTEGER NOT NULL,
    service_id INTEGER,
    name TEXT NOT NULL,
    equipment_type TEXT NOT NULL CHECK (equipment_type IN ('Scanner', 'IRM', 'Bloc', 'Laboratoire', 'Radiologie', 'Monitoring')),
    status TEXT NOT NULL DEFAULT 'Disponible' CHECK (status IN ('Disponible', 'Perturbé', 'Indisponible')),
    breakdown_reason TEXT,
    reported_at TEXT,
    estimated_repair_date TEXT,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    establishment_id INTEGER NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    published_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    establishment_id INTEGER NOT NULL,
    author_name TEXT NOT NULL,
    service_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    establishment_id INTEGER NOT NULL,
    citizen_name TEXT NOT NULL,
    service_name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Reçue' CHECK (status IN ('Reçue', 'En cours', 'Résolue')),
    response_note TEXT,
    handled_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS territorial_stats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    province TEXT NOT NULL UNIQUE,
    code_hcp TEXT NOT NULL,
    population_total INTEGER NOT NULL,
    population_urban INTEGER NOT NULL,
    population_rural INTEGER NOT NULL,
    urban_share_pct REAL NOT NULL,
    rural_share_pct REAL NOT NULL,
    households INTEGER NOT NULL,
    avg_road_access_min REAL NOT NULL,
    rai_score REAL NOT NULL,
    center_lat REAL NOT NULL,
    center_lng REAL NOT NULL,
    area_km2 REAL NOT NULL,
    poverty_rate_pct REAL NOT NULL,
    desert_risk TEXT NOT NULL CHECK (desert_risk IN ('Faible', 'Modéré', 'Élevé', 'Critique'))
);
"""


def init_db() -> None:
    """Create all SQLite tables if they do not exist."""
    conn = get_connection()
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
    finally:
        conn.close()

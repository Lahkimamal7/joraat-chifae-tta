# JORAAT CHIFAE (جرعة شفاء) — Le Waze de la Santé

Plateforme intelligente d'orientation sanitaire en temps réel et d'intelligence territoriale pour la région **Tanger-Tétouan-Al Hoceima (TTA)**, développée dans le cadre du **Datathon Data-Territoires 2026** organisé par la Direction Régionale du **Haut-Commissariat au Plan (HCP)**.

> **Équipe :** Lahkim Amal, Hiba Berragad, Mimouni Yousra, Salma El Hallouati — *Encadrées par Mme Hmimou Amal*

---

## Données & Ancrage Territorial (TTA)
- **Démographie RGPH 2024 :** `4 030 222` habitants (`2 638 815` urbains, `1 391 407` ruraux = `34,52 %`) sur les 8 provinces/préfectures de la région.
- **Offre de soins réelle :** **323 Établissements de Soins de Santé (ESS)** géocodés en WGS84 (`218` structures ambulatoires + `105` structures avec lits dont `24` hôpitaux).
- **Indicateurs ODD :**
  - **ODD 3.8 :** Score composite en direct (`97,5 %` sur base initiale : `758/763` services disponibles + TFE `94,8 %` sur `55/58` équipements).
  - **ODD 10 :** Indice d'Accessibilité Rurale (RAI) régional pondéré de `73,2 %` (`91,4 %` à Tanger-Assilah vs `44,2 %` à Chefchaouen — facteur d'inégalité `×3,9`).
  - **ODD 11 :** Cartographie multi-niveaux et simulateur d'implantation « What-If ».

---

## Les 3 Espaces Synchronisés
1. **Parcours Patient (Web Mobile-First) :** filtres par spécialité, carte multi-zoom (Z8–9 Régional, Z10–11 Provincial, Z12+ Local), routage topographique (Haversine × sinuosité `k = 1,38` Rif / `k = 1,26` littoral), réorientation automatique en cas de panne, séparation stricte données certifiées / avis citoyens, et **Copilote IA Patient** (Français & Darija, 100 % hors ligne, garde-fou `141 / 15`).
2. **Équipe Hospitalière (Espace Staff) :** portail dédié par établissement, bascules 1-clic (`Disponible` / `Perturbé` / `Indisponible`), déclaration de pannes d'équipements, publication d'alertes et résolution des réclamations.
3. **Observatoire HCP :** KPIs Capacité Théorique vs Fonctionnelle (TFE), graphiques comparatifs Recharts, carte des déserts médicaux, **Simulateur d'implantation « What-If »** (`CSR2`, `CSU1`, `CHP`) et **Copilote IA Analyste Territorial**.

---

## Stack Technique
- **Backend :** Python 3, FastAPI, SQLite (8 tables relationnelles, auto-seed au démarrage).
- **Frontend :** React 18, TypeScript, Vite, Tailwind CSS, Leaflet (Stadia Maps + fallback CartoDB/OSM), Recharts.

---

## Lancement Local

### 1. Backend (FastAPI — port `8000`)
```bash
cd backend
python -m venv .venv
# Windows PowerShell :
.\.venv\Scripts\Activate.ps1
pip install fastapi uvicorn pydantic
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (React + Vite — port `5173`)
```bash
cd frontend
npm install
# Optionnel : ajouter VITE_STADIA_API_KEY dans frontend/.env (sinon fallback CartoDB Positron sans clé)
npm run dev
```

Ouvrez ensuite **http://localhost:5173**.

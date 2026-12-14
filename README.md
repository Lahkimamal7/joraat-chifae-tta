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

## Méthodologie, Indicateurs, Limites & Gouvernance (Transparence HCP)

### 1. Routage estimé & Coefficients de détour topographique
Les distances et temps de trajet affichés par le PoC reposent sur la formule géodésique de **Haversine** ajustée par un facteur de sinuosité routière $k$ et une vitesse moyenne $v$ selon le relief de la province (`backend/app/main.py`) :
- **Provinces montagneuses du Rif** (*Chefchaouen, Al Hoceima, Ouezzane*) : $k = 1,38$ et $v = 42\text{ km/h}$.
- **Provinces littorales et urbaines** (*Tanger-Assilah, M'diq-Fnideq, Tétouan, Larache, Fahs-Anjra*) : $k = 1,26$ et $v = 54\text{ km/h}$.

$$d_{\text{route}} = d_{\text{Haversine}} \times k \quad ; \quad t_{\text{min}} = \frac{d_{\text{route}}}{v} \times 60$$

### 2. Calcul du RAI & Cas de Larache (`31 min`)
- **Indice d'Accessibilité Rurale (RAI) :** les scores RAI provinciaux et temps d'accès moyens de `territorial_stats` sont des estimations calibrées à l'échelle provinciale croisant RGPH 2024, part rurale et maillage des 323 ESS (en attendant un routage réel OSRM par commune et par douar).
- **RAI régional pondéré (`73,2 %`) :** moyenne des 8 scores RAI provinciaux pondérée par la population totale RGPH 2024 de chaque province.
- **Classification du déficit (`desert_risk`) :** définie par les seuils du score RAI (`backend/app/main.py`) :
  - `Faible` : $\text{RAI} \ge 80\,\%$ (*Tanger-Assilah 91,4 %, M'diq-Fnideq 88,2 %*)
  - `Modéré` : $65\,\% \le \text{RAI} < 80\,\%$ (*Tétouan 76,5 %, Larache 66,8 %*)
  - `Élevé` : $54\,\% \le \text{RAI} < 65\,\%$ (*Fahs-Anjra 58,4 %*, 96,3 % rurale)
  - `Critique` : $\text{RAI} < 54\,\%$ (*Ouezzane 49,6 %, Al Hoceima 46,8 %, Chefchaouen 44,2 %*)
- **Pourquoi Larache (`31 min`) n'est pas classée « désert médical prioritaire » ?** Bien que Larache dépasse d'une minute le seuil indicatif de `30 min`, son `RAI` (`66,8 %`), sa part urbaine (`54,0 %`) et sa dotation hospitalière (`CHP Lalla Meryem` + `HP Ksar El Kébir`) la placent dans la classe **`Modéré`** (zone de vigilance). Cela illustre justement la limite d'une moyenne provinciale : certaines communes rurales de Larache restent enclavées et justifient la descente à l'échelle communale.

### 3. Score composite ODD 3.8
$$\text{ODD 3.8} = 0,60 \times \text{Taux de services disponibles} + 0,40 \times \text{TFE Équipements}$$
*(Pondération 60/40 indicative dans le PoC ; des tests de sensibilité sont prévus en Phase 2.)*

### 4. Limites assumées du PoC & Gouvernance cible
- **Temps d'accès estimés (non mesurés) :** Haversine × $k$ à valider sur 30 à 50 trajets réels via **OSRM**.
- **Statuts hospitaliers simulés :** déclarations de démonstration en base SQLite (sans authentification RBAC/JWT ni expiration automatique à ce stade).
- **Gouvernance des réclamations (prévention des conflits d'intérêts) :** dans le PoC, l'interface Staff illustre le suivi des signalements ; en production, un établissement **ne doit pas arbitrer ses propres réclamations**. Le circuit cible prévoit une remontée en **3 niveaux** : *notification à l'établissement → traitement par la Délégation provinciale du MSPS → escalade et audit par la Direction Régionale de la Santé*.
- **Perspectives territoriales :** descente à l'échelle des **88 communes (dont 81 rurales)** des 4 provinces prioritaires (RGPH 2024 : `1 159 606` hab., dont `879 708` ruraux = `63,2 %` des ruraux de TTA), puis aux **3 017 douars** de la région avec routage OSRM, conformité **CNDP** et intégration de l'API officielle du MSPS.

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

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { TopNavBar } from "./components/TopNavBar";
import { HcpSpace } from "./spaces/HcpSpace";
import { PatientSpace } from "./spaces/PatientSpace";
import { StaffSpace } from "./spaces/StaffSpace";
import type {
  AlertItem,
  Establishment,
  HealthResponse,
  SpaceMode,
  SummaryResponse,
  TerritorialStatsResponse,
} from "./types";

export function App() {
  const [activeSpace, setActiveSpace] = useState<SpaceMode>("patient");
  const [mobileFrame, setMobileFrame] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [territorial, setTerritorial] = useState<TerritorialStatsResponse | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [h, est, terr, al, sum] = await Promise.all([
        api.getHealth(),
        api.getEstablishments(),
        api.getTerritorialStats(),
        api.getAlerts(),
        api.getSummary(),
      ]);
      setHealth(h);
      setEstablishments(est);
      setTerritorial(terr);
      setAlerts(al);
      setSummary(sum);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917]">
      <TopNavBar
        activeSpace={activeSpace}
        onSelectSpace={setActiveSpace}
        mobileFrame={mobileFrame}
        onToggleMobileFrame={() => setMobileFrame((prev) => !prev)}
        apiOnline={health?.status === "ok"}
        facilitiesCount={establishments.length}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {loading && (
          <div className="glass-card p-10 text-center text-sm text-[#57534E]">
            Préparation des données de santé Tanger-Tétouan-Al Hoceima...
          </div>
        )}

        {error && (
          <div className="rounded-3xl border border-orange-200 bg-[#FFF7ED] p-5 text-sm text-[#C2410C]">
            Connexion temporairement interrompue avec le serveur local : {error}
          </div>
        )}

        {!loading && !error && (
          <>
            {activeSpace === "patient" && (
              <PatientSpace
                establishments={establishments}
                alerts={alerts}
                territorial={territorial}
                mobileFrame={mobileFrame}
                onRefreshData={loadAll}
              />
            )}
            {activeSpace === "staff" && (
              <StaffSpace
                establishments={establishments}
                summary={summary}
                onRefreshData={loadAll}
              />
            )}
            {activeSpace === "hcp" && (
              <HcpSpace
                territorial={territorial}
                summary={summary}
                establishments={establishments}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;

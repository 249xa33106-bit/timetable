import React, { useEffect, useState } from "react";
import { Moon, Sun, LogOut } from "lucide-react";
import { api } from "./api";
import { AcademicYear, Section, Faculty, Subject, Room, TimetableVersion } from "./types";
import { WorkspaceView } from "./components/WorkspaceView";
import { AcademicDataView } from "./components/AcademicDataView";
import { RulesView } from "./components/RulesView";
import { TimetablesView } from "./components/TimetablesView";
import { LoginView } from "./components/LoginView";

const NAV_TABS = ["Workspace", "Academic Data", "Rules", "Timetables"] as const;

export function App() {
  const [activeTab, setActiveTab] = useState<string>("Workspace");
  const [darkMode, setDarkMode] = useState(false);
  const [user, setUser] = useState<{ name: string; role: string } | null>(() => {
    try {
      const saved = localStorage.getItem("chronora_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [institution, setInstitution] = useState<any>(null);
  const [periodTemplate, setPeriodTemplate] = useState<any>(null);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);

  const [sections, setSections] = useState<Section[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [globalBlocks, setGlobalBlocks] = useState<any[]>([]);
  const [versions, setVersions] = useState<TimetableVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [apiError, setApiError] = useState<string>("");

  const loadAll = async (sessIdOverride?: number) => {
    setLoading(true);
    setApiError("");
    try {
      const [instRes, yearsRes, roomsRes, subjRes, facRes] = await Promise.all([
        api.getInstitution(),
        api.getAcademicYears(),
        api.getRooms(),
        api.getSubjects(),
        api.getFaculty(),
      ]);
      setInstitution(instRes.institution);
      setPeriodTemplate(instRes.period_template);
      setAcademicYears(yearsRes);
      setRooms(roomsRes);
      setSubjects(subjRes);
      setFaculty(facRes);

      let sid = sessIdOverride ?? activeSessionId;
      if (!sid && yearsRes.length > 0) {
        const activeYear = yearsRes.find((y: AcademicYear) => y.is_active) || yearsRes[0];
        const activeSess = activeYear.sessions.find((s: any) => s.is_active) || activeYear.sessions[0];
        sid = activeSess?.id ?? null;
        setActiveSessionId(sid);
      }
      if (sid) {
        const [secRes, gbRes, verRes] = await Promise.all([
          api.getSections(sid),
          api.getGlobalBlocks(sid),
          api.getVersions(sid),
        ]);
        setSections(secRes);
        setGlobalBlocks(gbRes);
        setVersions(verRes);
        if (verRes.length > 0 && !selectedVersionId) {
          setSelectedVersionId(verRes[0].id);
        }
      }
    } catch (err: any) {
      setApiError(err?.message || "Unable to connect to CHRONORA backend API.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const handleSessionChange = (sid: number) => {
    setActiveSessionId(sid);
    setSelectedVersionId(null);
    loadAll(sid);
  };

  if (!user) {
    return (
      <LoginView
        onLogin={(u) => {
          localStorage.setItem("chronora_user", JSON.stringify(u));
          setUser(u);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <img src="/gprec-logo.png" alt="GPREC" className="w-8 h-8 object-contain rounded" />
            <span className="font-heading font-extrabold text-base tracking-tight text-[var(--text-primary)]">
              CHRONORA
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === tab
                    ? "bg-[var(--brand-yellow)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <select
              value={activeSessionId || ""}
              onChange={(e) => handleSessionChange(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs font-semibold border border-[var(--border-subtle)] rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            >
              {academicYears.map((ay) =>
                ay.sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {ay.label} • {s.semester_type} Sem ({s.regulation})
                  </option>
                ))
              )}
            </select>

            <button
              onClick={() => setDarkMode(!darkMode)}
              title="Toggle Theme"
              className="p-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                localStorage.removeItem("chronora_user");
                setUser(null);
              }}
              title={`Sign Out (${user.role})`}
              className="p-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[#B83D3D] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="md:hidden border-t border-[var(--border-subtle)] px-4 py-1.5 flex overflow-x-auto gap-1">
          {NAV_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1 rounded text-xs font-bold whitespace-nowrap cursor-pointer ${
                activeTab === tab ? "bg-[var(--brand-yellow)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {apiError && (
          <div className="mb-4 bg-[#B83D3D]/10 border border-[#B83D3D]/40 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#B83D3D]">
            <span><span className="font-bold">Connection Error:</span> {apiError}</span>
            <button onClick={() => loadAll()} className="px-3 py-1 rounded bg-[#B83D3D] text-white font-semibold cursor-pointer">
              Retry
            </button>
          </div>
        )}
        {loading && !institution && (
          <div className="mb-4 text-xs text-[var(--text-secondary)]">Loading institutional workspace...</div>
        )}

        {activeTab === "Workspace" && (
          <WorkspaceView
            activeSessionId={activeSessionId}
            sectionsCount={sections.length}
            facultyCount={faculty.length}
            subjectsCount={subjects.length}
            latestVersion={versions[0] || null}
            onNavigate={setActiveTab}
            onGenerated={(vid) => {
              setSelectedVersionId(vid);
              loadAll();
              setActiveTab("Timetables");
            }}
            onRefresh={() => loadAll()}
          />
        )}

        {activeTab === "Academic Data" && (
          <AcademicDataView
            activeSessionId={activeSessionId}
            sections={sections}
            subjects={subjects}
            faculty={faculty}
            rooms={rooms}
            onGenerated={(vid) => {
              setSelectedVersionId(vid);
              loadAll();
              setActiveTab("Timetables");
            }}
            onRefresh={() => loadAll()}
          />
        )}

        {activeTab === "Rules" && (
          <RulesView
            activeSessionId={activeSessionId}
            sections={sections}
            globalBlocks={globalBlocks}
            periodTemplate={periodTemplate}
            onRefresh={() => loadAll()}
          />
        )}

        {activeTab === "Timetables" && (
          <TimetablesView
            versions={versions}
            selectedVersionId={selectedVersionId}
            onSelectVersion={setSelectedVersionId}
            sections={sections}
            faculty={faculty}
            subjects={subjects}
            rooms={rooms}
            periodTemplate={periodTemplate}
            onNavigate={setActiveTab}
            onRefresh={() => loadAll()}
          />
        )}
      </main>
    </div>
  );
}

export default App;

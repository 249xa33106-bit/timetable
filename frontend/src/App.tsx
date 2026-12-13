import React, { useEffect, useState } from "react";
import { Moon, Sun, CalendarClock } from "lucide-react";
import { api } from "./api";
import { AcademicYear, Section, Faculty, Subject, Room, TimetableVersion } from "./types";
import { OverviewModule } from "./components/OverviewModule";
import { AcademicSetupModule } from "./components/AcademicSetupModule";
import { FacultyModule } from "./components/FacultyModule";
import { ResourcesModule } from "./components/ResourcesModule";
import { SchedulingModule } from "./components/SchedulingModule";
import { TimetablesModule } from "./components/TimetablesModule";
import { PublishModule } from "./components/PublishModule";
import { ExcelImportCard } from "./components/ExcelImportCard";

const NAV_TABS = ["Overview", "Academic Data", "Scheduling Rules", "Generate", "Timetables"] as const;

export function App() {
  const [activeTab, setActiveTab] = useState<string>("Overview");
  const [darkMode, setDarkMode] = useState(false);

  const [institution, setInstitution] = useState<any>(null);
  const [periodTemplate, setPeriodTemplate] = useState<any>(null);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);

  const [departments, setDepartments] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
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
      const [instRes, yearsRes, deptsRes, brRes, roomsRes, subjRes, facRes] = await Promise.all([
        api.getInstitution(),
        api.getAcademicYears(),
        api.getDepartments(),
        api.getBranches(),
        api.getRooms(),
        api.getSubjects(),
        api.getFaculty(),
      ]);
      setInstitution(instRes.institution);
      setPeriodTemplate(instRes.period_template);
      setAcademicYears(yearsRes);
      setDepartments(deptsRes);
      setBranches(brRes);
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

  return (
    <div className={`min-h-screen ${darkMode ? "bg-[#181C1F] text-[#F4F1EA]" : "bg-[#FFFCF4] text-[#252D32]"}`}>
      {/* Top Horizontal Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#DDD9CC]">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-md bg-[#FFEEB4] border border-[#DDD9CC] flex items-center justify-center">
              <CalendarClock className="w-4 h-4 text-[#F37421]" />
            </div>
            <div>
              <span className="font-heading font-extrabold text-base tracking-tight text-[#252D32]">CHRONORA</span>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-1">
            {NAV_TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === tab
                    ? "bg-[#FFEEB4] text-[#252D32] border border-[#DDD9CC]"
                    : "text-[#626C73] hover:text-[#252D32] hover:bg-[#FFFCF4]"
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {/* Permanent Academic Year & Semester Selector */}
            <select
              value={activeSessionId || ""}
              onChange={(e) => handleSessionChange(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs font-semibold border border-[#DDD9CC] rounded-md bg-[#FFFCF4] text-[#252D32]"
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
              className="p-1.5 rounded-md border border-[#DDD9CC] bg-[#FFFCF4] text-[#626C73] hover:text-[#252D32] cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Horizontal Nav */}
        <div className="lg:hidden border-t border-[#DDD9CC] px-4 py-1.5 flex overflow-x-auto gap-1">
          {NAV_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1 rounded text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === tab ? "bg-[#FFEEB4] text-[#252D32]" : "text-[#626C73]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {apiError && (
          <div className="mb-4 bg-[#B83D3D]/10 border border-[#B83D3D]/40 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#B83D3D]">
            <div>
              <span className="font-bold">Backend Connection Error:</span> {apiError} (Ensure the FastAPI backend is running on port 8000.)
            </div>
            <button
              onClick={() => loadAll()}
              className="px-3 py-1 rounded bg-[#B83D3D] text-white font-semibold cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        )}
        {loading && !institution && (
          <div className="mb-4 text-xs text-[#626C73]">Loading institutional workspace...</div>
        )}
        {activeTab === "Overview" && (
          <OverviewModule
            institution={institution}
            sectionsCount={sections.length}
            facultyCount={faculty.length}
            roomsCount={rooms.length}
            subjectsCount={subjects.length}
            latestVersion={versions[0] || null}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === "Academic Data" && (
          <div className="space-y-6">
            <ExcelImportCard
              activeSessionId={activeSessionId}
              onImportedAndGenerated={(vid) => {
                setSelectedVersionId(vid);
                loadAll();
                setActiveTab("Timetables");
              }}
              onRefresh={() => loadAll()}
            />
            <AcademicSetupModule
              academicYears={academicYears}
              activeSessionId={activeSessionId}
              periodTemplate={periodTemplate}
              departments={departments}
              branches={branches}
              sections={sections}
              subjects={subjects}
              onRefresh={() => loadAll()}
            />
            <FacultyModule faculty={faculty} activeSessionId={activeSessionId} onRefresh={() => loadAll()} />
            <ResourcesModule rooms={rooms} onRefresh={() => loadAll()} />
          </div>
        )}
        {activeTab === "Scheduling Rules" && (
          <SchedulingModule
            activeSessionId={activeSessionId}
            sections={sections}
            faculty={faculty}
            rooms={rooms}
            globalBlocks={globalBlocks}
            periodTemplate={periodTemplate}
            onGenerated={(vid) => {
              setSelectedVersionId(vid);
              loadAll();
              setActiveTab("Timetables");
            }}
            onRefresh={() => loadAll()}
          />
        )}
        {activeTab === "Generate" && (
          <div className="space-y-6">
            <SchedulingModule
              activeSessionId={activeSessionId}
              sections={sections}
              faculty={faculty}
              rooms={rooms}
              globalBlocks={globalBlocks}
              periodTemplate={periodTemplate}
              onGenerated={(vid) => {
                setSelectedVersionId(vid);
                loadAll();
                setActiveTab("Timetables");
              }}
              onRefresh={() => loadAll()}
            />
            <PublishModule
              versions={versions}
              selectedVersionId={selectedVersionId}
              sections={sections}
              onRefresh={() => loadAll()}
            />
          </div>
        )}
        {activeTab === "Timetables" && (
          <div className="space-y-6">
            <TimetablesModule
              versions={versions}
              selectedVersionId={selectedVersionId}
              onSelectVersion={setSelectedVersionId}
              sections={sections}
              faculty={faculty}
              subjects={subjects}
              rooms={rooms}
              periodTemplate={periodTemplate}
              onRefresh={() => loadAll()}
            />
            <PublishModule
              versions={versions}
              selectedVersionId={selectedVersionId}
              sections={sections}
              onRefresh={() => loadAll()}
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;

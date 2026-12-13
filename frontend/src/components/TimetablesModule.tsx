import React, { useState, useEffect } from "react";
import { Lock, Unlock, AlertCircle, ChevronLeft, ChevronRight, FileText, Search } from "lucide-react";
import { api } from "../api";
import { ScheduledEvent, Section, Faculty, Subject, Room, TimetableVersion } from "../types";

interface Props {
  versions: TimetableVersion[];
  selectedVersionId: number | null;
  onSelectVersion: (id: number) => void;
  sections: Section[];
  faculty: Faculty[];
  subjects: Subject[];
  rooms: Room[];
  periodTemplate: any;
  onRefresh: () => void;
}

const to12h = (t: string) => {
  const [hStr, mStr] = t.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return t;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${mStr}`;
};

const CATEGORY_COLORS: Record<string, string> = {
  theory: "bg-[#B4D8CE]/45 border-[#B4D8CE] text-[#252D32]",
  practical: "bg-[#8EA7C3]/35 border-[#8EA7C3] text-[#252D32]",
  elective: "bg-[#FFEEB4]/75 border-[#DDD9CC] text-[#252D32]",
  activity: "bg-[#FFEEB4]/75 border-[#DDD9CC] text-[#252D32]",
  itca: "bg-[#F37421]/20 border-[#F37421]/60 text-[#252D32]",
};

export const TimetablesModule: React.FC<Props> = ({
  versions,
  selectedVersionId,
  onSelectVersion,
  sections,
  faculty,
  subjects,
  rooms,
  periodTemplate,
  onRefresh,
}) => {
  const [viewMode, setViewMode] = useState<"section" | "faculty">("section");
  const [filterId, setFilterId] = useState<number | null>(null);
  const [facSearch, setFacSearch] = useState("");
  const [events, setEvents] = useState<ScheduledEvent[]>([]);
  const [movingEvent, setMovingEvent] = useState<ScheduledEvent | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const filteredFacultyList = faculty.filter((f) => {
    const q = facSearch.toLowerCase().trim();
    if (!q) return true;
    return f.name.toLowerCase().includes(q) || f.initials.toLowerCase().includes(q) || f.employee_id.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (viewMode === "section" && sections.length && !sections.some((s) => s.id === filterId)) {
      setFilterId(sections[0].id);
    }
    if (viewMode === "faculty" && filteredFacultyList.length && !filteredFacultyList.some((f) => f.id === filterId)) {
      setFilterId(filteredFacultyList[0].id);
    }
  }, [viewMode, sections, faculty, facSearch]);

  useEffect(() => {
    if (!selectedVersionId) {
      setEvents([]);
      return;
    }
    api.getEvents(selectedVersionId).then(setEvents).catch(() => setEvents([]));
  }, [selectedVersionId]);

  const days: string[] = periodTemplate?.working_days || ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const teachingPeriods = (periodTemplate?.periods || []).filter((p: any) => !p.is_break);

  const filteredEvents = events.filter((ev) => {
    if (!filterId) return true;
    if (viewMode === "section") return ev.section_ids.includes(filterId);
    return ev.faculty_ids.includes(filterId);
  });

  // Calculate Faculty Weekly Workload from actual scheduled events
  const activeFaculty = viewMode === "faculty" ? faculty.find((f) => f.id === filterId) : null;
  const facultyWorkload = viewMode === "faculty" ? filteredEvents.reduce((acc, ev) => acc + (ev.span_periods || 1), 0) : 0;

  const stepEntity = (dir: -1 | 1) => {
    const list = viewMode === "section" ? sections : filteredFacultyList;
    if (!list.length) return;
    const idx = list.findIndex((item) => item.id === filterId);
    const nextIdx = (idx + dir + list.length) % list.length;
    setFilterId(list[nextIdx].id);
  };

  const handleCellClick = async (day: string, periodCode: string, existing?: ScheduledEvent) => {
    setErrorMsg("");
    if (movingEvent) {
      if (!selectedVersionId) return;
      try {
        await api.moveEvent(selectedVersionId, {
          event_id: movingEvent.id,
          target_day: day,
          target_period_code: periodCode,
        });
        setMovingEvent(null);
        const updated = await api.getEvents(selectedVersionId);
        setEvents(updated);
        onRefresh();
      } catch (err: any) {
        setErrorMsg(err.message || "Move rejected due to constraint violation.");
        setMovingEvent(null);
      }
      return;
    }
    if (existing && !existing.is_locked) {
      setMovingEvent(existing);
    }
  };

  const handleToggleLock = async (e: React.MouseEvent, evId: number) => {
    e.stopPropagation();
    if (!selectedVersionId) return;
    await api.toggleLock(selectedVersionId, evId);
    const updated = await api.getEvents(selectedVersionId);
    setEvents(updated);
  };

  return (
    <div className="space-y-4">
      {/* Dual Timetable Header & Toolbar */}
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Exactly TWO primary timetable tabs */}
          <div className="flex border border-[#DDD9CC] rounded-md overflow-hidden">
            <button
              onClick={() => { setViewMode("section"); setFilterId(null); }}
              className={`px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                viewMode === "section" ? "bg-[#FFEEB4] text-[#252D32]" : "bg-white text-[#626C73]"
              }`}
            >
              Section Timetable
            </button>
            <button
              onClick={() => { setViewMode("faculty"); setFilterId(null); }}
              className={`px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                viewMode === "faculty" ? "bg-[#FFEEB4] text-[#252D32]" : "bg-white text-[#626C73]"
              }`}
            >
              Faculty Timetable
            </button>
          </div>

          <select
            value={selectedVersionId || ""}
            onChange={(e) => onSelectVersion(Number(e.target.value))}
            className="px-3 py-1.5 text-xs font-semibold border border-[#DDD9CC] rounded-md bg-[#FFFCF4]"
          >
            {versions.length === 0 && <option value="">No versions generated</option>}
            {versions.map((v) => (
              <option key={v.id} value={v.id}>{v.label} ({v.status})</option>
            ))}
          </select>

          {viewMode === "faculty" && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#626C73] absolute left-2.5 top-2" />
              <input
                value={facSearch}
                onChange={(e) => setFacSearch(e.target.value)}
                placeholder="Search name/initials/ID"
                className="pl-7 pr-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded-md bg-[#FFFCF4] w-44"
              />
            </div>
          )}

          <div className="flex items-center gap-1">
            <button onClick={() => stepEntity(-1)} title="Previous" className="p-1.5 rounded border border-[#DDD9CC] bg-[#FFFCF4] hover:bg-[#FFEEB4]/40 cursor-pointer">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              value={filterId || ""}
              onChange={(e) => setFilterId(Number(e.target.value))}
              className="px-3 py-1.5 text-xs font-semibold border border-[#DDD9CC] rounded-md bg-[#FFFCF4]"
            >
              {viewMode === "section" && sections.map((s) => <option key={s.id} value={s.id}>{s.name} (Sem {s.semester_number})</option>)}
              {viewMode === "faculty" && filteredFacultyList.map((f) => <option key={f.id} value={f.id}>{f.initials} — {f.name}</option>)}
            </select>
            <button onClick={() => stepEntity(1)} title="Next" className="p-1.5 rounded border border-[#DDD9CC] bg-[#FFFCF4] hover:bg-[#FFEEB4]/40 cursor-pointer">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {selectedVersionId && filterId && (
            <a
              href={
                viewMode === "section"
                  ? `/api/versions/${selectedVersionId}/export/pdf/${filterId}`
                  : `/api/versions/${selectedVersionId}/export/faculty-pdf/${filterId}`
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F37421] text-white text-xs font-semibold hover:bg-[#d96317]"
            >
              <FileText className="w-3.5 h-3.5" /> Export PDF
            </a>
          )}
        </div>
      </div>

      {/* Faculty Workload Header Strip */}
      {viewMode === "faculty" && activeFaculty && (
        <div className="bg-white border border-[#DDD9CC] rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-bold text-[#252D32]">
            {activeFaculty.name} ({activeFaculty.initials})
          </div>
          <div className="font-semibold text-[#626C73]">
            Calculated Weekly Workload: <span className="text-[#252D32] font-bold tabular-nums">{facultyWorkload} periods/wk</span>
          </div>
        </div>
      )}

      {movingEvent && (
        <div className="bg-[#FFEEB4]/70 border border-[#DDD9CC] rounded-md px-4 py-2 text-xs font-medium text-[#252D32] flex items-center justify-between">
          <span>Click any target cell to move this session (globally validated before saving).</span>
          <button onClick={() => setMovingEvent(null)} className="underline font-semibold cursor-pointer">Cancel Move</button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-[#B83D3D]/10 border border-[#B83D3D]/40 rounded-md px-4 py-2 text-xs text-[#B83D3D] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Timetable Grid */}
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-4 overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-[#DDD9CC] text-[#626C73]">
              <th className="py-2 px-3 text-left w-24">Day</th>
              {teachingPeriods.map((p: any) => (
                <th key={p.code} className="py-2 px-2 text-center tabular-nums">
                  <div className="font-bold text-[#252D32]">{p.code}</div>
                  <div className="text-[10px] font-normal">{to12h(p.start_time)}–{to12h(p.end_time)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              let skipCols = 0;
              return (
              <tr key={day} className="border-b border-[#DDD9CC]/60">
                <td className="py-3 px-3 font-bold text-[#252D32]">{day}</td>
                {teachingPeriods.map((p: any) => {
                  if (skipCols > 0) {
                    skipCols -= 1;
                    return null;
                  }
                  const ev = filteredEvents.find((e) => e.day === day && e.period_code === p.code);
                  if (!ev) {
                    return (
                      <td
                        key={p.code}
                        onClick={() => handleCellClick(day, p.code)}
                        className="p-1.5 text-center border border-[#DDD9CC]/40 hover:bg-[#FFEEB4]/25 cursor-pointer"
                      >
                        <span className="text-[#626C73]/30">—</span>
                      </td>
                    );
                  }
                  if (ev.span_periods > 1) {
                    skipCols = ev.span_periods - 1;
                  }
                  const sub = subjects.find((s) => s.id === ev.subject_id);
                  const facs = ev.faculty_ids.map((fid) => faculty.find((f) => f.id === fid)?.initials).filter(Boolean).join("/");
                  const secs = ev.section_ids.map((sid) => {
                    const s = sections.find((x) => x.id === sid);
                    return s ? `${s.semester_number}${s.name}` : "";
                  }).filter(Boolean).join(",");
                  const rms = ev.room_ids.map((rid) => rooms.find((r) => r.id === rid)?.code).filter(Boolean).join(",");
                  const colorCls = CATEGORY_COLORS[ev.category] || CATEGORY_COLORS.theory;

                  return (
                    <td
                      key={p.code}
                      colSpan={ev.span_periods || 1}
                      onClick={() => handleCellClick(day, p.code, ev)}
                      className={`p-1.5 border border-[#DDD9CC]/50 cursor-pointer transition-all ${
                        movingEvent?.id === ev.id ? "ring-2 ring-[#F37421]" : ""
                      }`}
                    >
                      <div className={`rounded p-2 border ${colorCls} relative`}>
                        <button
                          onClick={(e) => handleToggleLock(e, ev.id)}
                          title={ev.is_locked ? "Unlock" : "Lock"}
                          className="absolute top-1 right-1 opacity-60 hover:opacity-100 cursor-pointer"
                        >
                          {ev.is_locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        </button>
                        <div className="font-bold text-xs pr-4">
                          {viewMode === "faculty" && secs ? `${secs}-` : ""}
                          {sub?.abbreviation || ev.notes || ev.category.toUpperCase()}
                          {ev.span_periods > 1 ? ` (${ev.span_periods}P)` : ""}
                        </div>
                        <div className="text-[11px] opacity-85 mt-0.5">
                          {viewMode === "section" ? (facs || "—") : (rms || "—")}
                          {viewMode === "section" && rms ? ` • ${rms}` : ""}
                        </div>
                      </div>
                    </td>
                  );
                })}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

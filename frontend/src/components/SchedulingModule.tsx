import React, { useState, useEffect } from "react";
import { Play, Square, CheckCircle2, AlertTriangle, RefreshCw, Trash2 } from "lucide-react";
import { api } from "../api";
import { Section, Faculty, Room } from "../types";

interface Props {
  activeSessionId: number | null;
  sections: Section[];
  faculty: Faculty[];
  rooms: Room[];
  globalBlocks: any[];
  periodTemplate: any;
  onGenerated: (versionId: number) => void;
  onRefresh: () => void;
}

export const SchedulingModule: React.FC<Props> = ({
  activeSessionId,
  sections,
  globalBlocks,
  periodTemplate,
  onGenerated,
  onRefresh,
}) => {
  const [feasibility, setFeasibility] = useState<any>(null);
  const [job, setJob] = useState<any>(null);
  const [seed, setSeed] = useState(42);
  const [blockTitle, setBlockTitle] = useState("ITCA / Common Block");
  const [blockMode, setBlockMode] = useState("combined");
  const [blockCategory, setBlockCategory] = useState("itca");
  const [selectedSlots, setSelectedSlots] = useState<{ day: string; period_code: string }[]>([]);

  const days: string[] = periodTemplate?.working_days || ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const teachingPeriods = (periodTemplate?.periods || []).filter((p: any) => !p.is_break);

  useEffect(() => {
    if (!job || (job.status !== "pending" && job.status !== "running")) return;
    const timer = setInterval(async () => {
      const updated = await api.getJob(job.id);
      setJob(updated);
      if (updated.status === "completed" && updated.timetable_version_id) {
        clearInterval(timer);
        onRefresh();
        onGenerated(updated.timetable_version_id);
      } else if (["infeasible", "cancelled", "failed"].includes(updated.status)) {
        clearInterval(timer);
      }
    }, 800);
    return () => clearInterval(timer);
  }, [job]);

  const handleFeasibility = async () => {
    if (!activeSessionId) return;
    const res = await api.checkFeasibility(activeSessionId);
    setFeasibility(res);
  };

  const handleGenerate = async (customSeed?: number) => {
    if (!activeSessionId) return;
    const s = customSeed ?? seed;
    const created = await api.startGeneration(activeSessionId, {
      time_limit_seconds: 30,
      random_seed: s,
      label: "CHRONORA Schedule",
    });
    setJob(created);
  };

  const handleCancel = async () => {
    if (!job) return;
    await api.cancelJob(job.id);
  };

  const toggleSlot = (day: string, period_code: string) => {
    const exists = selectedSlots.some((s) => s.day === day && s.period_code === period_code);
    if (exists) {
      setSelectedSlots(selectedSlots.filter((s) => !(s.day === day && s.period_code === period_code)));
    } else {
      setSelectedSlots([...selectedSlots, { day, period_code }]);
    }
  };

  const handleCreateBlock = async () => {
    if (!activeSessionId || selectedSlots.length === 0) return;
    await api.createGlobalBlock(activeSessionId, {
      title: blockTitle,
      category: blockCategory,
      mode: blockMode,
      section_ids: sections.map((s) => s.id),
      faculty_ids: [],
      room_ids: [],
      slots: selectedSlots,
      is_locked: true,
    });
    setSelectedSlots([]);
    onRefresh();
  };

  return (
    <div className="space-y-5">
      {/* Generation Control Center */}
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#252D32]">Timetable Generation Control Center</h2>
            <p className="text-xs text-[#626C73]">
              Powered by Google OR-Tools CP-SAT • Simultaneous college-wide constraint solving
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleFeasibility}
              className="px-3 py-2 rounded-md border border-[#DDD9CC] bg-[#FFFCF4] text-xs font-semibold text-[#252D32] hover:bg-[#FFEEB4]/50 cursor-pointer"
            >
              1. Validate Feasibility
            </button>
            <button
              onClick={() => handleGenerate()}
              disabled={job?.status === "running"}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#F37421] text-white text-xs font-semibold hover:bg-[#d96317] disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              2. Generate Timetable
            </button>
            <button
              onClick={() => {
                const nextSeed = seed + 1;
                setSeed(nextSeed);
                handleGenerate(nextSeed);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#8EA7C3] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Alternative (Seed {seed})
            </button>
            {job?.status === "running" && (
              <button
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#B83D3D] text-white text-xs font-semibold cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" /> Cancel
              </button>
            )}
          </div>
        </div>

        {feasibility && (
          <div className={`p-3 rounded-md border text-xs ${feasibility.is_feasible ? "bg-[#B4D8CE]/25 border-[#B4D8CE]" : "bg-[#B83D3D]/10 border-[#B83D3D]/40"}`}>
            <div className="flex items-center gap-2 font-bold text-[#252D32]">
              {feasibility.is_feasible ? <CheckCircle2 className="w-4 h-4 text-[#252D32]" /> : <AlertTriangle className="w-4 h-4 text-[#B83D3D]" />}
              {feasibility.is_feasible ? "Configuration is mathematically feasible." : "Infeasible configuration detected:"}
            </div>
            {feasibility.issues?.map((iss: any, idx: number) => (
              <div key={idx} className="mt-1 text-[#B83D3D]">• {iss.message} ({iss.suggestion})</div>
            ))}
          </div>
        )}

        {job && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-[#DDD9CC]">
            <div className="text-xs">
              <span className="text-[#626C73]">Job Status:</span>{" "}
              <span className="font-bold uppercase text-[#252D32]">{job.status}</span>
            </div>
            <div className="text-xs">
              <span className="text-[#626C73]">Solver Status:</span>{" "}
              <span className="font-bold text-[#252D32]">{job.solver_status || "Solving..."}</span>
            </div>
            <div className="text-xs tabular-nums">
              <span className="text-[#626C73]">Elapsed Time:</span>{" "}
              <span className="font-bold text-[#252D32]">{job.elapsed_seconds}s</span>
            </div>
            <div className="text-xs tabular-nums">
              <span className="text-[#626C73]">Optimization Score:</span>{" "}
              <span className="font-bold text-[#252D32]">{job.optimization_score}</span>
            </div>
          </div>
        )}
      </div>

      {/* Global Period Blocker & ITCA */}
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#252D32]">Global Period Blocker & ITCA Reservations</h2>
            <p className="text-xs text-[#626C73]">Select periods on the weekly grid to reserve ITCA, Combined Classes, Parallel Classes, or Synchronized Electives.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input value={blockTitle} onChange={(e) => setBlockTitle(e.target.value)} placeholder="Block Title" className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
          <select value={blockCategory} onChange={(e) => setBlockCategory(e.target.value)} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]">
            <option value="itca">ITCA</option>
            <option value="open_elective">Open Elective</option>
            <option value="prof_elective">Professional Elective</option>
            <option value="placement">Placement Training</option>
            <option value="mentoring">Mentoring</option>
          </select>
          <select value={blockMode} onChange={(e) => setBlockMode(e.target.value)} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]">
            <option value="combined">Combined Class</option>
            <option value="parallel">Parallel Classes</option>
            <option value="common_reserved">Common Reserved Period</option>
            <option value="synchronized_elective">Synchronized Electives</option>
          </select>
          <button onClick={handleCreateBlock} className="px-3 py-1.5 rounded bg-[#F37421] text-white text-xs font-semibold cursor-pointer">
            Reserve Selected ({selectedSlots.length})
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#DDD9CC] text-[#626C73]">
                <th className="py-1.5 px-2 text-left">Day</th>
                {teachingPeriods.map((p: any) => (
                  <th key={p.code} className="py-1.5 px-2 text-center tabular-nums">{p.code}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d} className="border-b border-[#DDD9CC]/50">
                  <td className="py-1.5 px-2 font-semibold">{d.slice(0, 3)}</td>
                  {teachingPeriods.map((p: any) => {
                    const isSel = selectedSlots.some((s) => s.day === d && s.period_code === p.code);
                    return (
                      <td key={p.code} className="p-1 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSlot(d, p.code)}
                          className={`w-full py-1.5 rounded text-[11px] font-medium border cursor-pointer transition-colors ${
                            isSel ? "bg-[#F37421] text-white border-[#F37421]" : "bg-[#FFFCF4] border-[#DDD9CC] hover:bg-[#FFEEB4]/50"
                          }`}
                        >
                          {isSel ? "Selected" : "Free"}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {globalBlocks.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[#DDD9CC]">
            <div className="text-xs font-semibold text-[#626C73]">Active Reservations ({globalBlocks.length})</div>
            {globalBlocks.map((gb) => (
              <div key={gb.id} className="flex items-center justify-between text-xs bg-[#FFFCF4] border border-[#DDD9CC] px-3 py-2 rounded">
                <div>
                  <span className="font-bold text-[#252D32]">{gb.title}</span>{" "}
                  <span className="text-[#626C73]">({gb.category.toUpperCase()} • {gb.mode}) • {gb.slots?.length || 0} slots</span>
                </div>
                <button
                  onClick={async () => { await api.deleteGlobalBlock(gb.id); onRefresh(); }}
                  className="text-[#B83D3D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

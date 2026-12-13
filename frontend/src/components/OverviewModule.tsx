import React from "react";
import { CheckCircle2, AlertTriangle, Calendar, Users, Building2, Play, ShieldCheck } from "lucide-react";
import { TimetableVersion } from "../types";

interface Props {
  institution: any;
  sectionsCount: number;
  facultyCount: number;
  roomsCount: number;
  subjectsCount: number;
  latestVersion: TimetableVersion | null;
  onNavigate: (tab: string) => void;
}

export const OverviewModule: React.FC<Props> = ({
  institution,
  sectionsCount,
  facultyCount,
  roomsCount,
  subjectsCount,
  latestVersion,
  onNavigate,
}) => {
  const val = latestVersion?.validation;
  const metrics = val?.metrics || {};

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#626C73]">
            <span>Institutional Scheduling Workspace</span>
            <span>•</span>
            <span>{institution?.short_name || "GPREC"}</span>
          </div>
          <h1 className="text-xl font-bold text-[#252D32] mt-1">
            {institution?.name || "CHRONORA College Timetable OS"}
          </h1>
          <p className="text-sm text-[#626C73] mt-0.5">
            One institution. One scheduling engine. Zero conflicts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate("Generate")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F37421] text-white text-sm font-semibold hover:bg-[#d96317] transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Generate All Timetables
          </button>
          <button
            onClick={() => onNavigate("Timetables")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#FFEEB4] text-[#252D32] border border-[#DDD9CC] text-sm font-semibold hover:brightness-95 transition-all cursor-pointer"
          >
            <Calendar className="w-4 h-4" />
            View Timetables
          </button>
        </div>
      </div>

      {/* Compact Master Data Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white border border-[#DDD9CC] rounded-lg p-4">
          <div className="flex items-center justify-between text-[#626C73] text-xs font-medium">
            <span>Active Sections</span>
            <Calendar className="w-4 h-4 text-[#8EA7C3]" />
          </div>
          <div className="text-2xl font-bold text-[#252D32] mt-1 tabular-nums">{sectionsCount}</div>
          <div className="text-xs text-[#626C73] mt-1">42 weekly slots / section</div>
        </div>
        <div className="bg-white border border-[#DDD9CC] rounded-lg p-4">
          <div className="flex items-center justify-between text-[#626C73] text-xs font-medium">
            <span>Faculty Members</span>
            <Users className="w-4 h-4 text-[#B4D8CE]" />
          </div>
          <div className="text-2xl font-bold text-[#252D32] mt-1 tabular-nums">{facultyCount}</div>
          <div className="text-xs text-[#626C73] mt-1">Rest & workload protected</div>
        </div>
        <div className="bg-white border border-[#DDD9CC] rounded-lg p-4">
          <div className="flex items-center justify-between text-[#626C73] text-xs font-medium">
            <span>Classrooms & Labs</span>
            <Building2 className="w-4 h-4 text-[#8EA7C3]" />
          </div>
          <div className="text-2xl font-bold text-[#252D32] mt-1 tabular-nums">{roomsCount}</div>
          <div className="text-xs text-[#626C73] mt-1">Zero room overlap enforced</div>
        </div>
        <div className="bg-white border border-[#DDD9CC] rounded-lg p-4">
          <div className="flex items-center justify-between text-[#626C73] text-xs font-medium">
            <span>Configured Subjects</span>
            <ShieldCheck className="w-4 h-4 text-[#F37421]" />
          </div>
          <div className="text-2xl font-bold text-[#252D32] mt-1 tabular-nums">{subjectsCount}</div>
          <div className="text-xs text-[#626C73] mt-1">Theory, Labs & ITCA</div>
        </div>
      </div>

      {/* Quality Dashboard */}
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-[#252D32]">Timetable Quality Dashboard</h2>
            <p className="text-xs text-[#626C73]">
              {latestVersion
                ? `Latest: ${latestVersion.label} (${latestVersion.status.toUpperCase()}) • Solver: ${latestVersion.solver_status} in ${latestVersion.elapsed_seconds}s`
                : "No timetable generated yet for this academic session."}
            </p>
          </div>
          {val && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                val.is_valid ? "bg-[#B4D8CE]/40 text-[#252D32]" : "bg-[#B83D3D]/15 text-[#B83D3D]"
              }`}
            >
              {val.is_valid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              {val.is_valid ? "0 Hard-Constraint Violations" : `${val.total_violations} Violation(s)`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {[
            { label: "Faculty Overlaps", val: metrics.faculty_overlaps ?? "-" },
            { label: "Consecutive Classes", val: metrics.consecutive_faculty_classes ?? "-" },
            { label: "Section Overlaps", val: metrics.section_overlaps ?? "-" },
            { label: "Daily Repeats", val: metrics.daily_subject_repetitions ?? "-" },
            { label: "Slot Utilization", val: metrics.slot_utilization_percent !== undefined ? `${metrics.slot_utilization_percent}%` : "-" },
          ].map((m) => (
            <div key={m.label} className="border border-[#DDD9CC] rounded-md p-3 bg-[#FFFCF4]">
              <div className="text-xs text-[#626C73]">{m.label}</div>
              <div className="text-lg font-bold text-[#252D32] mt-1 tabular-nums">{m.val}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

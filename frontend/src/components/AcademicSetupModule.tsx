import React, { useState } from "react";
import { Plus, Download, Copy } from "lucide-react";
import { api } from "../api";
import { AcademicYear, Section, Subject } from "../types";

interface Props {
  academicYears: AcademicYear[];
  activeSessionId: number | null;
  periodTemplate: any;
  departments: any[];
  branches: any[];
  sections: Section[];
  subjects: Subject[];
  onRefresh: () => void;
}

export const AcademicSetupModule: React.FC<Props> = ({
  academicYears,
  activeSessionId,
  periodTemplate,
  departments,
  branches,
  sections,
  subjects,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<"years" | "periods" | "sections" | "subjects">("years");
  const [newYearLabel, setNewYearLabel] = useState("");
  const [newSubj, setNewSubj] = useState({ code: "", name: "", abbreviation: "", category: "theory", default_weekly_periods: 4 });
  const [msg, setMsg] = useState("");

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearLabel.trim()) return;
    await api.createAcademicYear({ label: newYearLabel.trim(), regulation: "R23" });
    setNewYearLabel("");
    setMsg("Academic year created with Odd & Even sessions.");
    onRefresh();
  };

  const handleDuplicateSession = async () => {
    if (!activeSessionId) return;
    await api.duplicateSession(activeSessionId, { semester_type: "Even" });
    setMsg("Session configuration duplicated for rollover.");
    onRefresh();
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubj.code || !newSubj.name || !newSubj.abbreviation) return;
    await api.createSubject(newSubj);
    setNewSubj({ code: "", name: "", abbreviation: "", category: "theory", default_weekly_periods: 4 });
    setMsg("Subject added.");
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#DDD9CC] rounded-lg p-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "years", label: "Academic Years & Rollover" },
            { id: "periods", label: "GPREC Period Structure" },
            { id: "sections", label: "Departments & Sections" },
            { id: "subjects", label: "Subjects & Templates" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as any)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                subTab === t.id ? "bg-[#FFEEB4] text-[#252D32] border border-[#DDD9CC]" : "text-[#626C73] hover:bg-[#FFFCF4]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {msg && <span className="text-xs font-medium text-[#252D32] bg-[#B4D8CE]/40 px-2.5 py-1 rounded">{msg}</span>}
      </div>

      {subTab === "years" && (
        <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#252D32]">Dynamic Academic Year & Semester Management</h2>
              <p className="text-xs text-[#626C73]">Create academic years, manage Odd/Even sessions, or roll over configurations.</p>
            </div>
            {activeSessionId && (
              <button
                onClick={handleDuplicateSession}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#8EA7C3] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Rollover Current Session
              </button>
            )}
          </div>

          <form onSubmit={handleCreateYear} className="flex gap-2 max-w-md">
            <input
              type="text"
              placeholder="e.g. 2026-27"
              value={newYearLabel}
              onChange={(e) => setNewYearLabel(e.target.value)}
              className="flex-1 px-3 py-1.5 text-sm border border-[#DDD9CC] rounded-md bg-[#FFFCF4]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#F37421] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Year
            </button>
          </form>

          <div className="grid md:grid-cols-2 gap-3">
            {academicYears.map((ay) => (
              <div key={ay.id} className="border border-[#DDD9CC] rounded-md p-3 bg-[#FFFCF4]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#252D32] tabular-nums">{ay.label}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-[#B4D8CE]/40 text-[#252D32] font-medium">
                    {ay.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ay.sessions.map((s) => (
                    <span key={s.id} className="text-xs border border-[#DDD9CC] bg-white px-2 py-1 rounded">
                      {s.semester_type} Sem • {s.regulation}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "periods" && periodTemplate && (
        <div className="bg-white border border-[#DDD9CC] rounded-lg p-5">
          <h2 className="text-base font-bold text-[#252D32] mb-1">{periodTemplate.name}</h2>
          <p className="text-xs text-[#626C73] mb-4">
            Working Days: {(periodTemplate.working_days || []).join(", ")} • 7 Teaching Periods/Day (42 Weekly Slots)
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#DDD9CC] text-left text-xs text-[#626C73]">
                  <th className="py-2 px-3">Code</th>
                  <th className="py-2 px-3">Label</th>
                  <th className="py-2 px-3">Timing</th>
                  <th className="py-2 px-3">Type</th>
                </tr>
              </thead>
              <tbody>
                {(periodTemplate.periods || []).map((p: any) => (
                  <tr key={p.code} className="border-b border-[#DDD9CC]/60">
                    <td className="py-2 px-3 font-semibold tabular-nums">{p.code}</td>
                    <td className="py-2 px-3">{p.label}</td>
                    <td className="py-2 px-3 tabular-nums">{p.start_time} – {p.end_time}</td>
                    <td className="py-2 px-3">
                      <span className={`text-xs px-2 py-0.5 rounded font-medium ${p.is_break ? "bg-[#FFEEB4] text-[#252D32]" : "bg-[#B4D8CE]/40 text-[#252D32]"}`}>
                        {p.is_break ? "Break" : "Teaching"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "sections" && (
        <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#252D32]">Departments ({departments.length}) & Active Sections ({sections.length})</h2>
            <a
              href="/api/templates/sections"
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded border border-[#DDD9CC] bg-[#FFFCF4] hover:bg-[#FFEEB4]/40"
            >
              <Download className="w-3.5 h-3.5" /> Excel Template
            </a>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            {sections.map((s) => {
              const br = branches.find((b) => b.id === s.branch_id);
              return (
                <div key={s.id} className="border border-[#DDD9CC] rounded-md p-3 bg-[#FFFCF4]">
                  <div className="font-bold text-sm text-[#252D32]">{s.name}</div>
                  <div className="text-xs text-[#626C73] mt-0.5">
                    {br?.code || "Branch"} • Year {s.year_of_study} • Sem {s.semester_number}
                  </div>
                  <div className="text-xs text-[#252D32] mt-1 tabular-nums">Strength: {s.student_strength}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === "subjects" && (
        <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#252D32]">Subjects ({subjects.length})</h2>
            <a
              href="/api/templates/subjects"
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded border border-[#DDD9CC] bg-[#FFFCF4] hover:bg-[#FFEEB4]/40"
            >
              <Download className="w-3.5 h-3.5" /> Excel Template
            </a>
          </div>
          <form onSubmit={handleCreateSubject} className="grid grid-cols-2 md:grid-cols-6 gap-2">
            <input placeholder="Code (e.g. 23CS306)" value={newSubj.code} onChange={(e) => setNewSubj({ ...newSubj, code: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
            <input placeholder="Subject Name" value={newSubj.name} onChange={(e) => setNewSubj({ ...newSubj, name: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4] md:col-span-2" />
            <input placeholder="Abbr (e.g. NLP)" value={newSubj.abbreviation} onChange={(e) => setNewSubj({ ...newSubj, abbreviation: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
            <select value={newSubj.category} onChange={(e) => setNewSubj({ ...newSubj, category: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]">
              <option value="theory">Theory</option>
              <option value="practical">Practical</option>
              <option value="elective">Elective</option>
              <option value="itca">ITCA</option>
            </select>
            <button type="submit" className="px-3 py-1.5 rounded bg-[#F37421] text-white text-xs font-semibold cursor-pointer">Add Subject</button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#DDD9CC] text-left text-[#626C73]">
                  <th className="py-2 px-2">Code</th>
                  <th className="py-2 px-2">Abbr</th>
                  <th className="py-2 px-2">Name</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Weekly Periods</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((sub) => (
                  <tr key={sub.id} className="border-b border-[#DDD9CC]/60">
                    <td className="py-2 px-2 tabular-nums font-medium">{sub.code}</td>
                    <td className="py-2 px-2 font-bold">{sub.abbreviation}</td>
                    <td className="py-2 px-2">{sub.name}</td>
                    <td className="py-2 px-2 capitalize">{sub.category}</td>
                    <td className="py-2 px-2 tabular-nums">{sub.default_weekly_periods}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

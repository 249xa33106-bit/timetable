import React, { useState } from "react";
import { Search, Plus, Trash2, Play } from "lucide-react";
import { api } from "../api";
import { Section, Subject, Faculty, Room } from "../types";

interface SheetRow {
  section_name: string;
  subject_code: string;
  subject_name: string;
  hours: number;
  breakup_1: number;
  faculty_initials: string;
}

interface Props {
  activeSessionId: number | null;
  sections: Section[];
  subjects: Subject[];
  faculty: Faculty[];
  rooms: Room[];
  onGenerated: (versionId: number) => void;
  onRefresh: () => void;
}

export const AcademicDataView: React.FC<Props> = ({
  activeSessionId,
  sections,
  subjects,
  faculty,
  rooms,
  onGenerated,
  onRefresh,
}) => {
  const [tab, setTab] = useState<"sheet" | "sections" | "subjects" | "faculty" | "resources">("sheet");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [rows, setRows] = useState<SheetRow[]>(() =>
    sections.flatMap((sec) =>
      subjects.map((sub) => ({
        section_name: sec.name,
        subject_code: sub.code,
        subject_name: sub.name,
        hours: sub.default_weekly_periods || 3,
        breakup_1: sub.practical_duration || 1,
        faculty_initials: faculty[0]?.initials || "",
      }))
    )
  );

  const q = query.toLowerCase().trim();

  const handleSaveAndGenerate = async () => {
    if (!activeSessionId || rows.length === 0) return;
    setBusy(true);
    setStatusMsg("Saving live sheet...");
    try {
      const uniqueSections = Array.from(new Set(rows.map((r) => r.section_name.trim()).filter(Boolean))).map((name) => ({
        name,
        branch_code: name.split("-")[0] || "CSM",
        semester_number: 6,
        year_of_study: 3,
      }));
      const uniqueSubjects = Array.from(new Map(rows.map((r) => [r.subject_code.trim(), r])).values()).map((r) => ({
        code: r.subject_code.trim(),
        name: r.subject_name.trim(),
        abbreviation: r.subject_name.trim().split(/\s+/).map((w) => w[0]?.toUpperCase() || "").join("").slice(0, 5) || r.subject_code,
        category: r.breakup_1 >= 2 ? "practical" : "theory",
        default_weekly_periods: Number(r.hours) || 3,
        practical_duration: Number(r.breakup_1) || 1,
      }));
      const facByInit = new Map(faculty.map((f) => [f.initials.toUpperCase(), f]));
      const uniqueFaculty = Array.from(new Set(rows.map((r) => r.faculty_initials.trim().toUpperCase()).filter(Boolean))).map((init, i) => {
        const existing = facByInit.get(init);
        return existing
          ? { employee_id: existing.employee_id, name: existing.name, initials: existing.initials }
          : { employee_id: `FAC-${100 + i}`, name: init, initials: init };
      });
      const reqs = rows.map((r) => {
        const init = r.faculty_initials.trim().toUpperCase();
        const facObj = uniqueFaculty.find((f) => f.initials.toUpperCase() === init);
        return {
          section_name: r.section_name.trim(),
          subject_code: r.subject_code.trim(),
          hours: Number(r.hours) || 3,
          breakup_1: Number(r.breakup_1) || 1,
          faculty_code: facObj?.employee_id || "",
        };
      });

      const res = await fetch(`/api/sessions/${activeSessionId}/import/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replace_existing: true, sections: uniqueSections, subjects: uniqueSubjects, faculty: uniqueFaculty, requirements: reqs }),
      });
      if (!res.ok) throw new Error("Failed to save sheet.");
      onRefresh();
      setStatusMsg("Generating timetables...");
      const job = await api.startGeneration(activeSessionId, { time_limit_seconds: 60, random_seed: 42, label: "Live Sheet Schedule" });
      for (let i = 0; i < 80; i++) {
        await new Promise((r) => setTimeout(r, 800));
        const j = await api.getJob(job.id);
        if (j.status === "completed" && j.timetable_version_id) {
          onGenerated(j.timetable_version_id);
          return;
        }
        if (["infeasible", "failed", "cancelled"].includes(j.status)) {
          throw new Error(j.error_message || `Solver finished with status: ${j.status}`);
        }
      }
    } catch (err: any) {
      setStatusMsg(err.message || "Save & Generate failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "sheet", label: `Live Sheet (${rows.length})` },
            { id: "subjects", label: `Subjects (${subjects.length})` },
            { id: "sections", label: `Sections (${sections.length})` },
            { id: "faculty", label: `Faculty (${faculty.length})` },
            { id: "resources", label: `Resources (${rooms.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                tab === t.id
                  ? "bg-[var(--brand-yellow)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search..."
            className="pl-7 pr-3 py-1.5 text-xs border border-[var(--border-subtle)] rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)]"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        {tab === "sheet" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => setRows([...rows, { section_name: sections[0]?.name || "CSM-A", subject_code: "33699", subject_name: "New Subject", hours: 3, breakup_1: 1, faculty_initials: "" }])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--brand-yellow)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
              <button
                onClick={handleSaveAndGenerate}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[var(--brand-orange)] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" /> {busy ? "Working..." : "Save & Generate"}
              </button>
            </div>
            {statusMsg && <div className="text-xs px-3 py-1.5 rounded bg-[var(--brand-mint)]/30 border border-[var(--brand-mint)]">{statusMsg}</div>}
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-secondary)]">
                  <th className="py-2 px-2">Section</th>
                  <th className="py-2 px-2">Code</th>
                  <th className="py-2 px-2">Subject Name</th>
                  <th className="py-2 px-2 w-16">Hrs</th>
                  <th className="py-2 px-2 w-20">Breakup</th>
                  <th className="py-2 px-2 w-24">Faculty</th>
                  <th className="py-2 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => (
                  <tr key={idx} className="border-b border-[var(--border-subtle)]/50">
                    <td className="p-1"><input value={r.section_name} onChange={(e) => { const n = [...rows]; n[idx].section_name = e.target.value; setRows(n); }} className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)]" /></td>
                    <td className="p-1"><input value={r.subject_code} onChange={(e) => { const n = [...rows]; n[idx].subject_code = e.target.value; setRows(n); }} className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] tabular-nums" /></td>
                    <td className="p-1"><input value={r.subject_name} onChange={(e) => { const n = [...rows]; n[idx].subject_name = e.target.value; setRows(n); }} className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)]" /></td>
                    <td className="p-1"><input type="number" value={r.hours} onChange={(e) => { const n = [...rows]; n[idx].hours = Number(e.target.value); setRows(n); }} className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] tabular-nums" /></td>
                    <td className="p-1"><input type="number" value={r.breakup_1} onChange={(e) => { const n = [...rows]; n[idx].breakup_1 = Number(e.target.value); setRows(n); }} className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] tabular-nums" /></td>
                    <td className="p-1"><input value={r.faculty_initials} onChange={(e) => { const n = [...rows]; n[idx].faculty_initials = e.target.value; setRows(n); }} className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)]" /></td>
                    <td className="p-1 text-center"><button onClick={() => setRows(rows.filter((_, i) => i !== idx))} className="text-[#B83D3D] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {tab === "subjects" && (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-secondary)]">
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3">Abbr</th>
                <th className="py-2 px-3">Subject Name</th>
                <th className="py-2 px-3">Category</th>
                <th className="py-2 px-3">Weekly Hrs</th>
              </tr>
            </thead>
            <tbody>
              {subjects
                .filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.abbreviation.toLowerCase().includes(q))
                .map((s) => (
                  <tr key={s.id} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2 px-3 tabular-nums font-medium">{s.code}</td>
                    <td className="py-2 px-3 font-bold">{s.abbreviation}</td>
                    <td className="py-2 px-3">{s.name}</td>
                    <td className="py-2 px-3 capitalize">{s.category}</td>
                    <td className="py-2 px-3 tabular-nums">{s.default_weekly_periods}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}

        {tab === "sections" && (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-secondary)]">
                <th className="py-2 px-3">Section</th>
                <th className="py-2 px-3">Year</th>
                <th className="py-2 px-3">Semester</th>
                <th className="py-2 px-3">Strength</th>
              </tr>
            </thead>
            <tbody>
              {sections
                .filter((s) => !q || s.name.toLowerCase().includes(q))
                .map((s) => (
                  <tr key={s.id} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2 px-3 font-bold">{s.name}</td>
                    <td className="py-2 px-3 tabular-nums">{s.year_of_study}</td>
                    <td className="py-2 px-3 tabular-nums">{s.semester_number}</td>
                    <td className="py-2 px-3 tabular-nums">{s.student_strength}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}

        {tab === "faculty" && (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-secondary)]">
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3">Initials</th>
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3">Max Daily</th>
                <th className="py-2 px-3">Max Weekly</th>
                <th className="py-2 px-3">Min Rest</th>
              </tr>
            </thead>
            <tbody>
              {faculty
                .filter((f) => !q || f.name.toLowerCase().includes(q) || f.initials.toLowerCase().includes(q) || f.employee_id.toLowerCase().includes(q))
                .map((f) => (
                  <tr key={f.id} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2 px-3 tabular-nums">{f.employee_id}</td>
                    <td className="py-2 px-3 font-bold">
                      <span className="px-2 py-0.5 rounded bg-[var(--brand-yellow)] text-[var(--text-primary)]">{f.initials}</span>
                    </td>
                    <td className="py-2 px-3 font-medium">{f.name}</td>
                    <td className="py-2 px-3 tabular-nums">{f.max_daily_periods}</td>
                    <td className="py-2 px-3 tabular-nums">{f.max_weekly_periods}</td>
                    <td className="py-2 px-3 tabular-nums">{f.min_rest_periods} period(s)</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}

        {tab === "resources" && (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-secondary)]">
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3">Capacity</th>
              </tr>
            </thead>
            <tbody>
              {rooms
                .filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
                .map((r) => (
                  <tr key={r.id} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2 px-3 font-bold">{r.code}</td>
                    <td className="py-2 px-3">{r.name}</td>
                    <td className="py-2 px-3 capitalize">{r.room_type.replace("_", " ")}</td>
                    <td className="py-2 px-3 tabular-nums">{r.capacity}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

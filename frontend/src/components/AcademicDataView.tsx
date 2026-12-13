import React, { useState } from "react";
import { Search } from "lucide-react";
import { Section, Subject, Faculty, Room } from "../types";

interface Props {
  sections: Section[];
  subjects: Subject[];
  faculty: Faculty[];
  rooms: Room[];
}

export const AcademicDataView: React.FC<Props> = ({ sections, subjects, faculty, rooms }) => {
  const [tab, setTab] = useState<"sections" | "subjects" | "faculty" | "resources">("subjects");
  const [query, setQuery] = useState("");

  const q = query.toLowerCase().trim();

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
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

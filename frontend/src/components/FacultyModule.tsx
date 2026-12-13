import React, { useState, useEffect } from "react";
import { Download, UserPlus, CalendarOff } from "lucide-react";
import { api } from "../api";
import { Faculty } from "../types";

interface Props {
  faculty: Faculty[];
  activeSessionId: number | null;
  onRefresh: () => void;
}

export const FacultyModule: React.FC<Props> = ({ faculty, activeSessionId, onRefresh }) => {
  const [form, setForm] = useState({ employee_id: "", name: "", initials: "", max_daily_periods: 4, max_weekly_periods: 18 });
  const [leaves, setLeaves] = useState<any[]>([]);
  const [leaveForm, setLeaveForm] = useState({ faculty_id: 0, leave_date: "", day: "Monday", reason: "", substitute_faculty_id: 0 });

  useEffect(() => {
    if (!activeSessionId) return;
    api.getLeaves(activeSessionId).then(setLeaves).catch(() => setLeaves([]));
  }, [activeSessionId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.employee_id || !form.name || !form.initials) return;
    await api.createFaculty(form);
    setForm({ employee_id: "", name: "", initials: "", max_daily_periods: 4, max_weekly_periods: 18 });
    onRefresh();
  };

  const handleAddLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSessionId || !leaveForm.faculty_id || !leaveForm.leave_date) return;
    await api.createLeave(activeSessionId, {
      faculty_id: leaveForm.faculty_id,
      leave_date: leaveForm.leave_date,
      day: leaveForm.day,
      reason: leaveForm.reason,
      substitute_faculty_id: leaveForm.substitute_faculty_id || null,
    });
    setLeaveForm({ faculty_id: 0, leave_date: "", day: "Monday", reason: "", substitute_faculty_id: 0 });
    const updated = await api.getLeaves(activeSessionId);
    setLeaves(updated);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#252D32]">Faculty Directory & Workload Protection</h2>
            <p className="text-xs text-[#626C73]">Enforces minimum rest between independent classes and daily/weekly limits.</p>
          </div>
          <a
            href="/api/templates/faculty"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded border border-[#DDD9CC] bg-[#FFFCF4] hover:bg-[#FFEEB4]/40"
          >
            <Download className="w-3.5 h-3.5" /> Excel Template
          </a>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-2 md:grid-cols-6 gap-2">
          <input placeholder="Emp ID (FAC009)" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
          <input placeholder="Faculty Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4] md:col-span-2" />
          <input placeholder="Initials (ABC)" value={form.initials} onChange={(e) => setForm({ ...form, initials: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
          <input type="number" placeholder="Max/Wk" value={form.max_weekly_periods} onChange={(e) => setForm({ ...form, max_weekly_periods: Number(e.target.value) })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
          <button type="submit" className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-[#F37421] text-white text-xs font-semibold cursor-pointer">
            <UserPlus className="w-3.5 h-3.5" /> Add
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#DDD9CC] text-left text-[#626C73]">
                <th className="py-2 px-2">ID</th>
                <th className="py-2 px-2">Initials</th>
                <th className="py-2 px-2">Name</th>
                <th className="py-2 px-2">Max Daily</th>
                <th className="py-2 px-2">Max Weekly</th>
                <th className="py-2 px-2">Min Rest</th>
              </tr>
            </thead>
            <tbody>
              {faculty.map((f) => (
                <tr key={f.id} className="border-b border-[#DDD9CC]/60">
                  <td className="py-2 px-2 tabular-nums">{f.employee_id}</td>
                  <td className="py-2 px-2 font-bold">
                    <span className="px-2 py-0.5 rounded bg-[#FFEEB4] text-[#252D32]">{f.initials}</span>
                  </td>
                  <td className="py-2 px-2 font-medium">{f.name}</td>
                  <td className="py-2 px-2 tabular-nums">{f.max_daily_periods}</td>
                  <td className="py-2 px-2 tabular-nums">{f.max_weekly_periods}</td>
                  <td className="py-2 px-2 tabular-nums">{f.min_rest_periods} period(s)</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Faculty Leave & Substitution */}
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarOff className="w-4 h-4 text-[#F37421]" />
          <div>
            <h2 className="text-base font-bold text-[#252D32]">Faculty Leave & Substitution</h2>
            <p className="text-xs text-[#626C73]">Record faculty unavailability and assign eligible substitutes without modifying published schedules.</p>
          </div>
        </div>

        <form onSubmit={handleAddLeave} className="grid grid-cols-2 md:grid-cols-6 gap-2">
          <select value={leaveForm.faculty_id} onChange={(e) => setLeaveForm({ ...leaveForm, faculty_id: Number(e.target.value) })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]">
            <option value={0}>Select Faculty</option>
            {faculty.map((f) => <option key={f.id} value={f.id}>{f.initials} — {f.name}</option>)}
          </select>
          <input type="date" value={leaveForm.leave_date} onChange={(e) => setLeaveForm({ ...leaveForm, leave_date: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
          <select value={leaveForm.day} onChange={(e) => setLeaveForm({ ...leaveForm, day: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]">
            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={leaveForm.substitute_faculty_id} onChange={(e) => setLeaveForm({ ...leaveForm, substitute_faculty_id: Number(e.target.value) })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]">
            <option value={0}>Substitute (Optional)</option>
            {faculty.map((f) => <option key={f.id} value={f.id}>{f.initials} — {f.name}</option>)}
          </select>
          <input placeholder="Reason" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
          <button type="submit" className="px-3 py-1.5 rounded bg-[#8EA7C3] text-white text-xs font-semibold cursor-pointer">Record Leave</button>
        </form>

        {leaves.length > 0 && (
          <div className="space-y-1.5">
            {leaves.map((lv) => {
              const f = faculty.find((x) => x.id === lv.faculty_id);
              const sub = faculty.find((x) => x.id === lv.substitute_faculty_id);
              return (
                <div key={lv.id} className="text-xs border border-[#DDD9CC] bg-[#FFFCF4] px-3 py-2 rounded flex items-center justify-between">
                  <span>
                    <span className="font-bold">{f?.initials || lv.faculty_id}</span> • {lv.leave_date} ({lv.day}) {lv.reason ? `• ${lv.reason}` : ""}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#B4D8CE]/40 font-semibold">
                    {sub ? `Sub: ${sub.initials}` : lv.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

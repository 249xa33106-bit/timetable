import React, { useState } from "react";
import { ShieldCheck, Trash2 } from "lucide-react";
import { api } from "../api";
import { Section } from "../types";

interface Props {
  activeSessionId: number | null;
  sections: Section[];
  globalBlocks: any[];
  periodTemplate: any;
  onRefresh: () => void;
}

export const RulesView: React.FC<Props> = ({
  activeSessionId,
  sections,
  globalBlocks,
  periodTemplate,
  onRefresh,
}) => {
  const [blockTitle, setBlockTitle] = useState("ITCA");
  const [blockCategory, setBlockCategory] = useState("itca");
  const [blockMode, setBlockMode] = useState("combined");
  const [selectedSlots, setSelectedSlots] = useState<{ day: string; period_code: string }[]>([]);

  const days: string[] = periodTemplate?.working_days || ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const teachingPeriods = (periodTemplate?.periods || []).filter((p: any) => !p.is_break);

  // Map saved reservations so the grid displays actual saved blocks!
  const reservedMap = new Map<string, string>();
  for (const gb of globalBlocks) {
    for (const sl of gb.slots || []) {
      reservedMap.set(`${sl.day}|${sl.period_code}`, gb.title || gb.category.toUpperCase());
    }
  }

  const toggleSlot = (day: string, period_code: string) => {
    const exists = selectedSlots.some((s) => s.day === day && s.period_code === period_code);
    if (exists) {
      setSelectedSlots(selectedSlots.filter((s) => !(s.day === day && s.period_code === period_code)));
    } else {
      setSelectedSlots([...selectedSlots, { day, period_code }]);
    }
  };

  const handleSaveBlock = async () => {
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
    <div className="space-y-4">
      {/* Institutional Policy Summary */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--brand-mint)]" />
          <h2 className="text-base font-bold text-[var(--text-primary)]">Institutional Scheduling Policy</h2>
        </div>
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div className="font-bold text-[var(--text-primary)]">Faculty Protection</div>
            <div className="text-[var(--text-secondary)] mt-0.5">Zero overlaps • Min 1 free period rest</div>
          </div>
          <div className="p-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div className="font-bold text-[var(--text-primary)]">Subject Distribution</div>
            <div className="text-[var(--text-secondary)] mt-0.5">Zero same-day repetitions • Breakups enforced</div>
          </div>
          <div className="p-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div className="font-bold text-[var(--text-primary)]">GPREC Period Structure</div>
            <div className="text-[var(--text-secondary)] mt-0.5">{days.length} days • {teachingPeriods.length} periods/day</div>
          </div>
        </div>
      </div>

      {/* ITCA & Common Period Grid */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)]">ITCA & Common Period Reservations</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Saved reservations are shown directly on the grid. Click free slots to add a new reservation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input value={blockTitle} onChange={(e) => setBlockTitle(e.target.value)} placeholder="Title" className="px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] rounded bg-[var(--bg-elevated)] text-[var(--text-primary)]" />
          <select value={blockCategory} onChange={(e) => setBlockCategory(e.target.value)} className="px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] rounded bg-[var(--bg-elevated)] text-[var(--text-primary)]">
            <option value="itca">ITCA</option>
            <option value="open_elective">Open Elective</option>
            <option value="prof_elective">Professional Elective</option>
            <option value="mentoring">Mentoring</option>
          </select>
          <select value={blockMode} onChange={(e) => setBlockMode(e.target.value)} className="px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] rounded bg-[var(--bg-elevated)] text-[var(--text-primary)]">
            <option value="combined">Combined Class</option>
            <option value="parallel">Parallel Classes</option>
            <option value="common_reserved">Common Reserved</option>
          </select>
          <button onClick={handleSaveBlock} className="px-3 py-1.5 rounded bg-[var(--brand-orange)] text-white text-xs font-bold cursor-pointer">
            Reserve Selected ({selectedSlots.length})
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <th className="py-1.5 px-2 text-left">Day</th>
                {teachingPeriods.map((p: any) => (
                  <th key={p.code} className="py-1.5 px-2 text-center tabular-nums">{p.code}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d} className="border-b border-[var(--border-subtle)]/50">
                  <td className="py-1.5 px-2 font-bold text-[var(--text-primary)]">{d.slice(0, 3)}</td>
                  {teachingPeriods.map((p: any) => {
                    const savedTitle = reservedMap.get(`${d}|${p.code}`);
                    const isSel = selectedSlots.some((s) => s.day === d && s.period_code === p.code);
                    return (
                      <td key={p.code} className="p-1 text-center">
                        <button
                          type="button"
                          disabled={!!savedTitle}
                          onClick={() => toggleSlot(d, p.code)}
                          className={`w-full py-1.5 rounded text-[11px] font-semibold border transition-colors ${
                            savedTitle
                              ? "bg-[var(--brand-orange)]/20 border-[var(--brand-orange)]/50 text-[var(--text-primary)] cursor-default"
                              : isSel
                              ? "bg-[var(--brand-orange)] text-white border-[var(--brand-orange)] cursor-pointer"
                              : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--brand-orange)] cursor-pointer"
                          }`}
                        >
                          {savedTitle ? savedTitle.slice(0, 8) : isSel ? "Selected" : "Free"}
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
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
            {globalBlocks.map((gb) => (
              <div key={gb.id} className="flex items-center justify-between text-xs bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-3 py-2 rounded">
                <span>
                  <span className="font-bold text-[var(--text-primary)]">{gb.title}</span>{" "}
                  <span className="text-[var(--text-secondary)]">({gb.category.toUpperCase()} • {gb.mode}) • {gb.slots?.length || 0} slots</span>
                </span>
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

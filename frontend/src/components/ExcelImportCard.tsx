import React, { useState } from "react";
import { Upload, CheckCircle2, AlertTriangle, Play } from "lucide-react";
import { api } from "../api";

interface Props {
  activeSessionId: number | null;
  onImportedAndGenerated: (versionId: number) => void;
  onRefresh: () => void;
}

export const ExcelImportCard: React.FC<Props> = ({ activeSessionId, onImportedAndGenerated, onRefresh }) => {
  const [preview, setPreview] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  const handleFile = async (file: File) => {
    if (!activeSessionId) return;
    setLoading(true);
    setStatusMsg("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/sessions/${activeSessionId}/import/preview`, { method: "POST", body: form });
      if (!res.ok) throw new Error("Failed to parse Excel workbook.");
      const data = await res.json();
      setPreview(data);
    } catch (err: any) {
      setStatusMsg(err.message || "Upload failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAndGenerate = async () => {
    if (!activeSessionId || !preview) return;
    setLoading(true);
    setStatusMsg("Importing dataset...");
    try {
      const confRes = await fetch(`/api/sessions/${activeSessionId}/import/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preview),
      });
      if (!confRes.ok) throw new Error("Import confirmation failed.");
      onRefresh();
      setStatusMsg("Running OR-Tools CP-SAT solver...");
      const job = await api.startGeneration(activeSessionId, { time_limit_seconds: 30, random_seed: 42, label: "Excel Auto-Schedule" });
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 800));
        const j = await api.getJob(job.id);
        if (j.status === "completed" && j.timetable_version_id) {
          onImportedAndGenerated(j.timetable_version_id);
          return;
        }
        if (["infeasible", "failed", "cancelled"].includes(j.status)) {
          throw new Error(`Solver finished with status: ${j.status}`);
        }
      }
    } catch (err: any) {
      setStatusMsg(err.message || "Import & generate failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#252D32]">Upload Institutional Excel Dataset (Time Table.xlsx)</h2>
          <p className="text-xs text-[#626C73]">
            Automatically extracts sections, subject codes, weekly hours, breakups, and unique faculty by Faculty Code.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#FFEEB4] border border-[#DDD9CC] text-xs font-bold text-[#252D32] cursor-pointer hover:brightness-95">
          <Upload className="w-4 h-4 text-[#F37421]" />
          <span>{loading ? "Processing..." : "Select .xlsx Workbook"}</span>
          <input
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
        </label>
      </div>

      {statusMsg && (
        <div className="text-xs font-medium px-3 py-2 rounded bg-[#B4D8CE]/30 border border-[#B4D8CE] text-[#252D32]">
          {statusMsg}
        </div>
      )}

      {preview && (
        <div className="space-y-3 pt-2 border-t border-[#DDD9CC]">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <div className="p-2.5 rounded bg-[#FFFCF4] border border-[#DDD9CC]">
              <div className="text-[#626C73]">Sections</div>
              <div className="font-bold text-base tabular-nums">{preview.summary.sections_count}</div>
            </div>
            <div className="p-2.5 rounded bg-[#FFFCF4] border border-[#DDD9CC]">
              <div className="text-[#626C73]">Unique Subjects</div>
              <div className="font-bold text-base tabular-nums">{preview.summary.subjects_count}</div>
            </div>
            <div className="p-2.5 rounded bg-[#FFFCF4] border border-[#DDD9CC]">
              <div className="text-[#626C73]">Unique Faculty</div>
              <div className="font-bold text-base tabular-nums">{preview.summary.faculty_count}</div>
            </div>
            <div className="p-2.5 rounded bg-[#FFFCF4] border border-[#DDD9CC]">
              <div className="text-[#626C73]">Requirements</div>
              <div className="font-bold text-base tabular-nums">{preview.summary.requirements_count}</div>
            </div>
            <div className="p-2.5 rounded bg-[#FFFCF4] border border-[#DDD9CC]">
              <div className="text-[#626C73]">Total Periods</div>
              <div className="font-bold text-base tabular-nums">{preview.summary.total_section_periods}</div>
            </div>
          </div>

          {preview.missing_faculty?.length > 0 && (
            <div className="p-3 rounded bg-[#FFEEB4]/50 border border-[#DDD9CC] text-xs text-[#252D32]">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#F37421]" />
                Missing Faculty Assignments ({preview.missing_faculty.length} row(s), e.g., OE2):
              </div>
              <div className="mt-1 text-[#626C73]">
                {preview.missing_faculty.map((m: any, i: number) => `${m.section}: ${m.subject_name} (${m.hours}h)`).join(" • ")}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={handleConfirmAndGenerate}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F37421] text-white text-xs font-bold hover:bg-[#d96317] disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Import & Generate All Timetables
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

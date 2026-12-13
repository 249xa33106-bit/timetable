import React, { useState } from "react";
import { Upload, Play, CheckCircle2, AlertTriangle, ArrowRight, FileSpreadsheet } from "lucide-react";
import { api } from "../api";
import { TimetableVersion } from "../types";

interface Props {
  activeSessionId: number | null;
  sectionsCount: number;
  facultyCount: number;
  subjectsCount: number;
  latestVersion: TimetableVersion | null;
  onNavigate: (tab: string) => void;
  onGenerated: (versionId: number) => void;
  onRefresh: () => void;
}

export const WorkspaceView: React.FC<Props> = ({
  activeSessionId,
  sectionsCount,
  facultyCount,
  subjectsCount,
  latestVersion,
  onNavigate,
  onGenerated,
  onRefresh,
}) => {
  const [preview, setPreview] = useState<any>(null);
  const [stage, setStage] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [busy, setBusy] = useState(false);

  const handleFile = async (file: File) => {
    if (!activeSessionId) return;
    setBusy(true);
    setError("");
    setStage("Extracting worksheets, codes, breakups, and faculty...");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/sessions/${activeSessionId}/import/preview`, { method: "POST", body: form });
      if (!res.ok) throw new Error("Failed to parse Excel workbook.");
      const data = await res.json();
      setPreview(data);
      setStage("");
    } catch (err: any) {
      setError(err.message || "Upload failed.");
      setStage("");
    } finally {
      setBusy(false);
    }
  };

  const handleGenerate = async () => {
    if (!activeSessionId) return;
    setBusy(true);
    setError("");
    try {
      if (preview) {
        setStage("1/4 Importing academic dataset...");
        const conf = await fetch(`/api/sessions/${activeSessionId}/import/confirm`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(preview),
        });
        if (!conf.ok) throw new Error("Dataset import failed.");
        onRefresh();
      }
      setStage("2/4 Running OR-Tools CP-SAT global solver...");
      const job = await api.startGeneration(activeSessionId, {
        time_limit_seconds: 30,
        random_seed: 42,
        label: "CHRONORA Schedule",
      });
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 800));
        const j = await api.getJob(job.id);
        if (j.status === "completed" && j.timetable_version_id) {
          setStage("3/4 Validated & persisted!");
          onRefresh();
          onGenerated(j.timetable_version_id);
          return;
        }
        if (["infeasible", "failed", "cancelled"].includes(j.status)) {
          throw new Error(j.error_message || `Solver finished with status: ${j.status}`);
        }
      }
      throw new Error("Solver timed out.");
    } catch (err: any) {
      setError(err.message || "Generation failed.");
      setStage("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Workspace */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-6">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Academic Scheduling Workspace
        </div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] mt-1">
          Your semester starts here.
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Upload your academic dataset. CHRONORA handles the scheduling, conflict prevention, and official exports.
        </p>

        {/* Dropzone */}
        <div className="mt-5 border-2 border-dashed border-[var(--border-subtle)] rounded-lg p-6 bg-[var(--bg-elevated)] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-[var(--brand-yellow)] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-[var(--brand-orange)]" />
            </div>
            <div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {preview ? `Loaded: ${preview.summary.sections_count} sections, ${preview.summary.subjects_count} subjects, ${preview.summary.faculty_count} faculty` : "Drop your institutional Excel workbook here"}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Native .xlsx format supported (e.g., Time Table.xlsx)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:opacity-90">
              <Upload className="w-4 h-4 text-[var(--brand-orange)]" />
              Browse Excel Workbook
              <input type="file" accept=".xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
            </label>
            <button
              onClick={handleGenerate}
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-[var(--brand-orange)] text-white text-xs font-bold hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {busy ? "Generating..." : "Generate All Timetables"}
            </button>
          </div>
        </div>

        {stage && (
          <div className="mt-3 text-xs font-medium px-3 py-2 rounded bg-[var(--brand-mint)]/30 border border-[var(--brand-mint)] text-[var(--text-primary)]">
            {stage}
          </div>
        )}
        {error && (
          <div className="mt-3 text-xs font-medium px-3 py-2 rounded bg-[#B83D3D]/15 border border-[#B83D3D]/40 text-[#B83D3D] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* 4-Step Generation Workflow */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { step: "01", title: "Academic dataset", desc: `${sectionsCount} sections • ${subjectsCount} subjects • ${facultyCount} faculty`, tab: "Academic Data" },
          { step: "02", title: "Institutional rules", desc: "ITCA, common periods & faculty rest", tab: "Rules" },
          { step: "03", title: "Automatic generation", desc: "OR-Tools CP-SAT global solver", tab: "Workspace" },
          { step: "04", title: "Review & publish", desc: latestVersion ? `${latestVersion.label} (${latestVersion.status})` : "Section & Faculty timetables", tab: "Timetables" },
        ].map((item) => (
          <button
            key={item.step}
            onClick={() => item.tab !== "Workspace" && onNavigate(item.tab)}
            className="text-left bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-4 hover:border-[var(--brand-orange)] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-bold text-[var(--text-secondary)]">
              <span className="tabular-nums">{item.step}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
            <div className="text-sm font-bold text-[var(--text-primary)] mt-1">{item.title}</div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">{item.desc}</div>
          </button>
        ))}
      </div>

      {/* Latest Validated Version Summary */}
      {latestVersion && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[var(--brand-mint)]" />
            <div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                Latest Version: {latestVersion.label} ({latestVersion.status.toUpperCase()})
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Solver: {latestVersion.solver_status} in {latestVersion.elapsed_seconds}s • Utilization: {latestVersion.validation?.metrics?.slot_utilization_percent ?? "-"}%
              </div>
            </div>
          </div>
          <button
            onClick={() => onNavigate("Timetables")}
            className="px-4 py-1.5 rounded-md bg-[var(--brand-yellow)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
          >
            Open Timetables
          </button>
        </div>
      )}
    </div>
  );
};

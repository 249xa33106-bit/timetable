import React, { useState } from "react";
import { FileText, FileSpreadsheet, ShieldCheck, CheckCircle2, AlertTriangle } from "lucide-react";
import { api } from "../api";
import { Section, TimetableVersion } from "../types";

interface Props {
  versions: TimetableVersion[];
  selectedVersionId: number | null;
  sections: Section[];
  onRefresh: () => void;
}

export const PublishModule: React.FC<Props> = ({ versions, selectedVersionId, sections, onRefresh }) => {
  const [approverName, setApproverName] = useState("Principal");
  const [statusMsg, setStatusMsg] = useState("");
  const current = versions.find((v) => v.id === selectedVersionId) || versions[0] || null;
  const val = current?.validation;

  const handleValidate = async () => {
    if (!current) return;
    await api.validateVersion(current.id);
    setStatusMsg("Independent validation completed.");
    onRefresh();
  };

  const handlePublish = async () => {
    if (!current) return;
    try {
      await api.publishVersion(current.id, { role: "Principal", approver_name: approverName });
      setStatusMsg("Timetable published and locked as immutable snapshot.");
      onRefresh();
    } catch (err: any) {
      setStatusMsg(err.message || "Publish failed.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#252D32]">Independent Validation, Approval & Official Export</h2>
            <p className="text-xs text-[#626C73]">
              {current ? `Selected: ${current.label} • Status: ${current.status.toUpperCase()}` : "Generate a timetable first."}
            </p>
          </div>
          {current && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleValidate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#DDD9CC] bg-[#FFFCF4] text-xs font-semibold cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#8EA7C3]" /> Re-run Validator
              </button>
              <a
                href={`/api/versions/${current.id}/export/excel`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#8EA7C3] text-white text-xs font-semibold"
              >
                <FileSpreadsheet className="w-4 h-4" /> Export College Excel
              </a>
              <a
                href={`/api/versions/${current.id}/export/all-sections-zip`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#F37421] text-white text-xs font-semibold"
              >
                <FileText className="w-4 h-4" /> All Section PDFs (ZIP)
              </a>
              <a
                href={`/api/versions/${current.id}/export/all-faculty-zip`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#FFEEB4] text-[#252D32] border border-[#DDD9CC] text-xs font-semibold"
              >
                <FileText className="w-4 h-4" /> All Faculty PDFs (ZIP)
              </a>
            </div>
          )}
        </div>

        {statusMsg && (
          <div className="text-xs font-medium px-3 py-2 rounded bg-[#FFEEB4]/60 border border-[#DDD9CC] text-[#252D32]">
            {statusMsg}
          </div>
        )}

        {val && (
          <div className={`p-4 rounded-md border ${val.is_valid ? "bg-[#B4D8CE]/25 border-[#B4D8CE]" : "bg-[#B83D3D]/10 border-[#B83D3D]/40"}`}>
            <div className="flex items-center gap-2 font-bold text-sm text-[#252D32]">
              {val.is_valid ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4 text-[#B83D3D]" />}
              {val.is_valid ? "Ready to Publish — 0 Hard-Constraint Violations" : `${val.total_violations} Hard-Constraint Violation(s) Detected`}
            </div>
            {val.violations?.slice(0, 5).map((v: any, i: number) => (
              <div key={i} className="text-xs text-[#B83D3D] mt-1">• [{v.rule}] {v.message}</div>
            ))}
          </div>
        )}

        {current && (
          <div className="pt-3 border-t border-[#DDD9CC] space-y-3">
            <div className="text-xs font-semibold text-[#626C73]">Official GPREC Landscape PDF Downloads (Black & White Print Format)</div>
            <div className="flex flex-wrap gap-2">
              {sections.map((s) => (
                <a
                  key={s.id}
                  href={`/api/versions/${current.id}/export/pdf/${s.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#DDD9CC] bg-[#FFFCF4] hover:bg-[#FFEEB4]/40 text-xs font-semibold text-[#252D32]"
                >
                  <FileText className="w-3.5 h-3.5 text-[#F37421]" /> {s.name} PDF
                </a>
              ))}
            </div>
          </div>
        )}

        {current && current.status !== "published" && (
          <div className="pt-3 border-t border-[#DDD9CC] flex flex-wrap items-center gap-2">
            <input
              value={approverName}
              onChange={(e) => setApproverName(e.target.value)}
              placeholder="Approver Name"
              className="px-3 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]"
            />
            <button
              onClick={handlePublish}
              disabled={!val?.is_valid}
              className="px-4 py-2 rounded-md bg-[#F37421] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Approve & Publish Timetable
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

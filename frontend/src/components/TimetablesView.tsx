import React from "react";
import { Calendar, ArrowRight } from "lucide-react";
import { TimetablesModule } from "./TimetablesModule";
import { PublishModule } from "./PublishModule";
import { Section, Faculty, Subject, Room, TimetableVersion } from "../types";

interface Props {
  versions: TimetableVersion[];
  selectedVersionId: number | null;
  onSelectVersion: (id: number) => void;
  sections: Section[];
  faculty: Faculty[];
  subjects: Subject[];
  rooms: Room[];
  periodTemplate: any;
  onNavigate: (tab: string) => void;
  onRefresh: () => void;
}

export const TimetablesView: React.FC<Props> = ({
  versions,
  selectedVersionId,
  onSelectVersion,
  sections,
  faculty,
  subjects,
  rooms,
  periodTemplate,
  onNavigate,
  onRefresh,
}) => {
  if (versions.length === 0) {
    return (
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-10 text-center space-y-3">
        <div className="w-10 h-10 rounded-md bg-[var(--brand-yellow)] mx-auto flex items-center justify-center">
          <Calendar className="w-5 h-5 text-[var(--brand-orange)]" />
        </div>
        <h2 className="text-lg font-bold text-[var(--text-primary)]">No timetables generated yet</h2>
        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
          Upload your institutional Excel dataset in Workspace and click Generate All Timetables to create Section and Individual Faculty timetables.
        </p>
        <button
          onClick={() => onNavigate("Workspace")}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--brand-orange)] text-white text-xs font-bold cursor-pointer"
        >
          Go to Workspace <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <TimetablesModule
        versions={versions}
        selectedVersionId={selectedVersionId}
        onSelectVersion={onSelectVersion}
        sections={sections}
        faculty={faculty}
        subjects={subjects}
        rooms={rooms}
        periodTemplate={periodTemplate}
        onRefresh={onRefresh}
      />
      <PublishModule
        versions={versions}
        selectedVersionId={selectedVersionId}
        sections={sections}
        onRefresh={onRefresh}
      />
    </div>
  );
};

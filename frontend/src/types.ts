export interface PeriodDef {
  code: string;
  label: string;
  start_time: string;
  end_time: string;
  is_break: boolean;
  order_index: number;
}

export interface AcademicSession {
  id: number;
  academic_year_id: number;
  semester_type: string;
  regulation: string;
  start_date: string;
  end_date: string;
  effective_date: string;
  is_active: boolean;
}

export interface AcademicYear {
  id: number;
  label: string;
  is_active: boolean;
  is_archived: boolean;
  sessions: AcademicSession[];
}

export interface Section {
  id: number;
  academic_session_id: number;
  branch_id: number;
  year_of_study: number;
  semester_number: number;
  name: string;
  student_strength: number;
  lecture_hall_id: number | null;
}

export interface Faculty {
  id: number;
  employee_id: string;
  name: string;
  initials: string;
  department_id: number | null;
  max_daily_periods: number;
  max_weekly_periods: number;
  min_rest_periods: number;
  unavailable_slots: { day: string; period_code: string }[];
}

export interface Subject {
  id: number;
  code: string;
  name: string;
  abbreviation: string;
  category: string;
  credits: number;
  default_weekly_periods: number;
  practical_duration: number;
}

export interface Room {
  id: number;
  code: string;
  name: string;
  room_type: string;
  capacity: number;
  department_id: number | null;
}

export interface ScheduledEvent {
  id: number;
  timetable_version_id: number;
  day: string;
  period_code: string;
  span_periods: number;
  subject_id: number | null;
  category: string;
  is_additional: boolean;
  is_locked: boolean;
  is_combined: boolean;
  notes: string;
  section_ids: number[];
  faculty_ids: number[];
  room_ids: number[];
}

export interface ValidationReport {
  id: number;
  is_valid: boolean;
  total_violations: number;
  violations: any[];
  metrics: Record<string, number>;
}

export interface TimetableVersion {
  id: number;
  academic_session_id: number;
  version_number: number;
  label: string;
  status: string;
  solver_status: string;
  elapsed_seconds: number;
  optimization_score: number;
  random_seed: number;
  validation?: ValidationReport | null;
}

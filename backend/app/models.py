from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Boolean, Float, DateTime, Text, ForeignKey, JSON, UniqueConstraint
)
from sqlalchemy.orm import relationship
from .database import Base


class Institution(Base):
    __tablename__ = "institutions"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    short_name = Column(String(64), default="GPREC")
    address = Column(Text, default="")
    logo_url = Column(Text, default="")
    working_days = Column(JSON, default=lambda: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"])
    tea_break_satisfies_rest = Column(Boolean, default=False)
    lunch_break_satisfies_rest = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class AcademicYear(Base):
    __tablename__ = "academic_years"
    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    label = Column(String(32), nullable=False)  # e.g., "2025-26"
    is_active = Column(Boolean, default=True)
    is_archived = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    sessions = relationship("AcademicSession", back_populates="academic_year", cascade="all, delete-orphan")


class AcademicSession(Base):
    __tablename__ = "academic_sessions"
    id = Column(Integer, primary_key=True, index=True)
    academic_year_id = Column(Integer, ForeignKey("academic_years.id"), nullable=False)
    semester_type = Column(String(16), nullable=False)  # "Odd" or "Even"
    regulation = Column(String(32), default="R23")
    start_date = Column(String(32), default="")
    end_date = Column(String(32), default="")
    effective_date = Column(String(32), default="")
    is_active = Column(Boolean, default=True)
    is_archived = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    academic_year = relationship("AcademicYear", back_populates="sessions")


class PeriodTemplate(Base):
    __tablename__ = "period_templates"
    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    name = Column(String(128), default="GPREC Default")
    periods = Column(JSON, nullable=False)
    # List of dicts: {code, label, start_time, end_time, is_break, order_index}
    working_days = Column(JSON, default=lambda: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"])
    is_default = Column(Boolean, default=True)


class Department(Base):
    __tablename__ = "departments"
    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    code = Column(String(32), nullable=False)
    name = Column(String(255), nullable=False)
    hod_name = Column(String(128), default="")
    __table_args__ = (UniqueConstraint("institution_id", "code", name="uq_dept_code"),)


class Branch(Base):
    __tablename__ = "branches"
    id = Column(Integer, primary_key=True, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    code = Column(String(32), nullable=False)
    name = Column(String(255), nullable=False)
    regulation = Column(String(32), default="R23")


class Section(Base):
    __tablename__ = "sections"
    id = Column(Integer, primary_key=True, index=True)
    academic_session_id = Column(Integer, ForeignKey("academic_sessions.id"), nullable=False)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False)
    year_of_study = Column(Integer, nullable=False)  # 1, 2, 3, 4
    semester_number = Column(Integer, nullable=False)  # 1..8
    name = Column(String(32), nullable=False)  # e.g., "CSM-A"
    student_strength = Column(Integer, default=60)
    lecture_hall_id = Column(Integer, ForeignKey("rooms.id"), nullable=True)


class Room(Base):
    __tablename__ = "rooms"
    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    code = Column(String(64), nullable=False)
    name = Column(String(128), nullable=False)
    room_type = Column(String(32), nullable=False)  # "classroom", "laboratory", "seminar_hall"
    capacity = Column(Integer, default=70)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    equipment = Column(JSON, default=list)
    unavailable_slots = Column(JSON, default=list)  # [{day, period_code}]


class Subject(Base):
    __tablename__ = "subjects"
    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    code = Column(String(32), nullable=False)
    name = Column(String(255), nullable=False)
    abbreviation = Column(String(32), nullable=False)
    family_code = Column(String(32), default="")  # For recognizing different abbreviations of same subject
    category = Column(String(32), nullable=False)  # "theory", "practical", "elective", "itca", "activity"
    credits = Column(Float, default=3.0)
    default_weekly_periods = Column(Integer, default=4)
    practical_duration = Column(Integer, default=1)  # e.g. 2 or 3 consecutive periods
    allow_additional_periods = Column(Boolean, default=True)
    max_additional_periods = Column(Integer, default=2)
    prevent_daily_repeat = Column(Boolean, default=True)


class Faculty(Base):
    __tablename__ = "faculty"
    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    serial_number = Column(Integer, default=1)
    employee_id = Column(String(64), nullable=False)
    name = Column(String(255), nullable=False)
    initials = Column(String(16), nullable=False)
    designation = Column(String(64), default="Assistant Professor")
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    max_daily_periods = Column(Integer, default=4)
    max_weekly_periods = Column(Integer, default=18)
    min_rest_periods = Column(Integer, default=1)
    unavailable_slots = Column(JSON, default=list)  # [{day, period_code}]
    preferred_slots = Column(JSON, default=list)  # [{day, period_code}]


class FacultySubjectMapping(Base):
    __tablename__ = "faculty_subject_mappings"
    id = Column(Integer, primary_key=True, index=True)
    faculty_id = Column(Integer, ForeignKey("faculty.id"), nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    is_primary = Column(Boolean, default=True)


class SectionSubjectRequirement(Base):
    __tablename__ = "section_subject_requirements"
    id = Column(Integer, primary_key=True, index=True)
    academic_session_id = Column(Integer, ForeignKey("academic_sessions.id"), nullable=False)
    section_id = Column(Integer, ForeignKey("sections.id"), nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    required_weekly_periods = Column(Integer, nullable=False)
    max_additional_periods = Column(Integer, default=1)
    assigned_faculty_ids = Column(JSON, default=list)  # list of faculty IDs (multiple for labs)
    preferred_room_id = Column(Integer, ForeignKey("rooms.id"), nullable=True)
    is_practical_block = Column(Boolean, default=False)
    block_duration = Column(Integer, default=1)


class GlobalBlock(Base):
    __tablename__ = "global_blocks"
    id = Column(Integer, primary_key=True, index=True)
    academic_session_id = Column(Integer, ForeignKey("academic_sessions.id"), nullable=False)
    title = Column(String(128), nullable=False)
    category = Column(String(32), nullable=False)  # "itca", "open_elective", "prof_elective", "placement", "mentoring", "seminar", "activity", "exam"
    mode = Column(String(32), nullable=False)  # "combined", "parallel", "common_reserved", "synchronized_elective"
    section_ids = Column(JSON, default=list)
    faculty_ids = Column(JSON, default=list)
    room_ids = Column(JSON, default=list)
    slots = Column(JSON, default=list)  # [{day, period_code}]
    is_locked = Column(Boolean, default=True)


class ElectiveGroup(Base):
    __tablename__ = "elective_groups"
    id = Column(Integer, primary_key=True, index=True)
    academic_session_id = Column(Integer, ForeignKey("academic_sessions.id"), nullable=False)
    name = Column(String(128), nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    faculty_id = Column(Integer, ForeignKey("faculty.id"), nullable=False)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=True)
    section_ids = Column(JSON, default=list)
    student_count = Column(Integer, default=60)
    slots = Column(JSON, default=list)  # [{day, period_code}]


class TimetableVersion(Base):
    __tablename__ = "timetable_versions"
    id = Column(Integer, primary_key=True, index=True)
    academic_session_id = Column(Integer, ForeignKey("academic_sessions.id"), nullable=False)
    version_number = Column(Integer, default=1)
    label = Column(String(128), default="Draft v1")
    status = Column(String(32), default="draft")  # "draft", "verified", "published", "archived"
    solver_status = Column(String(64), default="")
    elapsed_seconds = Column(Float, default=0.0)
    optimization_score = Column(Float, default=0.0)
    random_seed = Column(Integer, default=42)
    created_at = Column(DateTime, default=datetime.utcnow)
    published_at = Column(DateTime, nullable=True)


class ScheduledEvent(Base):
    __tablename__ = "scheduled_events"
    id = Column(Integer, primary_key=True, index=True)
    timetable_version_id = Column(Integer, ForeignKey("timetable_versions.id"), nullable=False)
    day = Column(String(16), nullable=False)
    period_code = Column(String(16), nullable=False)
    span_periods = Column(Integer, default=1)  # >1 for merged practicals
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=True)
    category = Column(String(32), nullable=False)  # "theory", "practical", "elective", "itca", "activity", "self_study"
    is_additional = Column(Boolean, default=False)
    is_locked = Column(Boolean, default=False)
    is_combined = Column(Boolean, default=False)
    notes = Column(String(255), default="")

    section_ids = Column(JSON, default=list)
    faculty_ids = Column(JSON, default=list)
    room_ids = Column(JSON, default=list)


class GenerationJob(Base):
    __tablename__ = "generation_jobs"
    id = Column(Integer, primary_key=True, index=True)
    academic_session_id = Column(Integer, ForeignKey("academic_sessions.id"), nullable=False)
    status = Column(String(32), default="pending")  # "pending", "running", "completed", "infeasible", "cancelled", "failed"
    solver_status = Column(String(64), default="")
    elapsed_seconds = Column(Float, default=0.0)
    optimization_score = Column(Float, default=0.0)
    timetable_version_id = Column(Integer, ForeignKey("timetable_versions.id"), nullable=True)
    error_message = Column(Text, default="")
    feasibility_summary = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)


class ValidationReport(Base):
    __tablename__ = "validation_reports"
    id = Column(Integer, primary_key=True, index=True)
    timetable_version_id = Column(Integer, ForeignKey("timetable_versions.id"), nullable=False)
    is_valid = Column(Boolean, default=False)
    total_violations = Column(Integer, default=0)
    violations = Column(JSON, default=list)
    metrics = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)


class Approval(Base):
    __tablename__ = "approvals"
    id = Column(Integer, primary_key=True, index=True)
    timetable_version_id = Column(Integer, ForeignKey("timetable_versions.id"), nullable=False)
    role = Column(String(32), nullable=False)  # "coordinator", "hod", "principal"
    approver_name = Column(String(128), nullable=False)
    status = Column(String(32), default="approved")
    comments = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class FacultyLeave(Base):
    __tablename__ = "faculty_leaves"
    id = Column(Integer, primary_key=True, index=True)
    academic_session_id = Column(Integer, ForeignKey("academic_sessions.id"), nullable=False)
    faculty_id = Column(Integer, ForeignKey("faculty.id"), nullable=False)
    leave_date = Column(String(32), nullable=False)
    day = Column(String(16), nullable=False)
    period_codes = Column(JSON, default=list)  # empty = full day
    reason = Column(String(255), default="")
    substitute_faculty_id = Column(Integer, ForeignKey("faculty.id"), nullable=True)
    status = Column(String(32), default="pending")  # "pending", "substituted"


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    actor = Column(String(128), default="System")
    role = Column(String(32), default="Super Admin")
    action = Column(String(128), nullable=False)
    entity_type = Column(String(64), default="")
    entity_id = Column(Integer, nullable=True)
    details = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)

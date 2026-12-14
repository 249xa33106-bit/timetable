import os
import io
import zipfile
import threading
from datetime import datetime
from typing import Dict, List, Any, Optional
from fastapi import FastAPI, Depends, HTTPException, Response, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .database import Base, engine, get_db, SessionLocal
from .models import (
    Institution, AcademicYear, AcademicSession, PeriodTemplate,
    Department, Branch, Section, Room, Subject, Faculty,
    SectionSubjectRequirement, GlobalBlock, ElectiveGroup,
    TimetableVersion, ScheduledEvent, GenerationJob, ValidationReport,
    Approval, FacultyLeave, AuditLog
)
from .seed import seed_initial_data
from .engine.feasibility import analyze_feasibility
from .engine.solver import solve_timetable
from .engine.validator import validate_schedule
from .exports.pdf_export import generate_section_pdf, generate_faculty_pdf
from .exports.excel_export import generate_college_workbook, generate_import_template
from .imports.excel_importer import parse_institutional_workbook

Base.metadata.create_all(bind=engine)

app = FastAPI(title="CHRONORA — Intelligent College Timetable OS", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory cancellation flags for active solver jobs
_CANCEL_FLAGS: Dict[int, bool] = {}


@app.on_event("startup")
def on_startup():
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()


def _model_to_dict(obj) -> Dict[str, Any]:
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns}


def _load_session_context(db: Session, session_id: int):
    session = db.query(AcademicSession).filter(AcademicSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Academic session not found")
    ay = db.query(AcademicYear).filter(AcademicYear.id == session.academic_year_id).first()
    inst = db.query(Institution).filter(Institution.id == ay.institution_id).first()
    pt = db.query(PeriodTemplate).filter(PeriodTemplate.institution_id == inst.id, PeriodTemplate.is_default == True).first()
    sections = [_model_to_dict(s) for s in db.query(Section).filter(Section.academic_session_id == session_id).all()]
    subjects = {s.id: _model_to_dict(s) for s in db.query(Subject).filter(Subject.institution_id == inst.id).all()}
    faculty = {f.id: _model_to_dict(f) for f in db.query(Faculty).filter(Faculty.institution_id == inst.id).all()}
    rooms = {r.id: _model_to_dict(r) for r in db.query(Room).filter(Room.institution_id == inst.id).all()}
    reqs = [_model_to_dict(r) for r in db.query(SectionSubjectRequirement).filter(SectionSubjectRequirement.academic_session_id == session_id).all()]
    gbs = [_model_to_dict(g) for g in db.query(GlobalBlock).filter(GlobalBlock.academic_session_id == session_id).all()]
    return {
        "session": session,
        "academic_year": ay,
        "institution": inst,
        "period_template": pt,
        "sections": sections,
        "subjects": subjects,
        "faculty": faculty,
        "rooms": rooms,
        "requirements": reqs,
        "global_blocks": gbs,
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "CHRONORA"}


# --- Institution & Period Template ---
@app.get("/api/institution")
def get_institution(db: Session = Depends(get_db)):
    inst = db.query(Institution).first()
    pt = db.query(PeriodTemplate).filter(PeriodTemplate.institution_id == inst.id).first() if inst else None
    return {"institution": _model_to_dict(inst) if inst else None, "period_template": _model_to_dict(pt) if pt else None}


@app.put("/api/institution")
def update_institution(payload: Dict[str, Any], db: Session = Depends(get_db)):
    inst = db.query(Institution).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Institution not found")
    for k in ["name", "short_name", "address", "logo_url", "working_days", "tea_break_satisfies_rest", "lunch_break_satisfies_rest"]:
        if k in payload:
            setattr(inst, k, payload[k])
    db.commit()
    return _model_to_dict(inst)


@app.put("/api/period-template/{pt_id}")
def update_period_template(pt_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    pt = db.query(PeriodTemplate).filter(PeriodTemplate.id == pt_id).first()
    if not pt:
        raise HTTPException(status_code=404, detail="Period template not found")
    for k in ["name", "periods", "working_days"]:
        if k in payload:
            setattr(pt, k, payload[k])
    db.commit()
    return _model_to_dict(pt)


# --- Academic Years & Sessions ---
@app.get("/api/academic-years")
def list_academic_years(db: Session = Depends(get_db)):
    years = db.query(AcademicYear).order_by(AcademicYear.id.desc()).all()
    res = []
    for y in years:
        yd = _model_to_dict(y)
        yd["sessions"] = [_model_to_dict(s) for s in y.sessions]
        res.append(yd)
    return res


@app.post("/api/academic-years")
def create_academic_year(payload: Dict[str, Any], db: Session = Depends(get_db)):
    inst = db.query(Institution).first()
    ay = AcademicYear(institution_id=inst.id, label=payload["label"], is_active=payload.get("is_active", False))
    db.add(ay)
    db.flush()
    odd = AcademicSession(academic_year_id=ay.id, semester_type="Odd", regulation=payload.get("regulation", "R23"), is_active=True)
    even = AcademicSession(academic_year_id=ay.id, semester_type="Even", regulation=payload.get("regulation", "R23"), is_active=False)
    db.add_all([odd, even])
    db.commit()
    return {"id": ay.id, "label": ay.label}


@app.post("/api/sessions/{session_id}/duplicate")
def duplicate_session(session_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    src = db.query(AcademicSession).filter(AcademicSession.id == session_id).first()
    if not src:
        raise HTTPException(status_code=404, detail="Source session not found")
    target_ay_id = payload.get("target_academic_year_id", src.academic_year_id)
    new_sess = AcademicSession(
        academic_year_id=target_ay_id,
        semester_type=payload.get("semester_type", src.semester_type),
        regulation=payload.get("regulation", src.regulation),
        is_active=False,
    )
    db.add(new_sess)
    db.flush()
    sec_map = {}
    for s in db.query(Section).filter(Section.academic_session_id == session_id).all():
        ns = Section(
            academic_session_id=new_sess.id,
            branch_id=s.branch_id,
            year_of_study=s.year_of_study,
            semester_number=s.semester_number,
            name=s.name,
            student_strength=s.student_strength,
            lecture_hall_id=s.lecture_hall_id,
        )
        db.add(ns)
        db.flush()
        sec_map[s.id] = ns.id
    for r in db.query(SectionSubjectRequirement).filter(SectionSubjectRequirement.academic_session_id == session_id).all():
        if r.section_id in sec_map:
            db.add(SectionSubjectRequirement(
                academic_session_id=new_sess.id,
                section_id=sec_map[r.section_id],
                subject_id=r.subject_id,
                required_weekly_periods=r.required_weekly_periods,
                max_additional_periods=r.max_additional_periods,
                assigned_faculty_ids=r.assigned_faculty_ids,
                preferred_room_id=r.preferred_room_id,
                is_practical_block=r.is_practical_block,
                block_duration=r.block_duration,
            ))
    db.commit()
    return _model_to_dict(new_sess)


# --- Master Data CRUD ---
@app.get("/api/departments")
def list_departments(db: Session = Depends(get_db)):
    return [_model_to_dict(d) for d in db.query(Department).all()]


@app.post("/api/departments")
def create_department(payload: Dict[str, Any], db: Session = Depends(get_db)):
    inst = db.query(Institution).first()
    d = Department(institution_id=inst.id, code=payload["code"], name=payload["name"], hod_name=payload.get("hod_name", ""))
    db.add(d)
    db.commit()
    return _model_to_dict(d)


@app.get("/api/branches")
def list_branches(db: Session = Depends(get_db)):
    return [_model_to_dict(b) for b in db.query(Branch).all()]


@app.post("/api/branches")
def create_branch(payload: Dict[str, Any], db: Session = Depends(get_db)):
    b = Branch(department_id=payload["department_id"], code=payload["code"], name=payload["name"], regulation=payload.get("regulation", "R23"))
    db.add(b)
    db.commit()
    return _model_to_dict(b)


@app.get("/api/sessions/{session_id}/sections")
def list_sections(session_id: int, db: Session = Depends(get_db)):
    return [_model_to_dict(s) for s in db.query(Section).filter(Section.academic_session_id == session_id).all()]


@app.post("/api/sessions/{session_id}/sections")
def create_section(session_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    s = Section(
        academic_session_id=session_id,
        branch_id=payload["branch_id"],
        year_of_study=payload["year_of_study"],
        semester_number=payload["semester_number"],
        name=payload["name"],
        student_strength=payload.get("student_strength", 60),
        lecture_hall_id=payload.get("lecture_hall_id"),
    )
    db.add(s)
    db.commit()
    return _model_to_dict(s)


@app.get("/api/rooms")
def list_rooms(db: Session = Depends(get_db)):
    return [_model_to_dict(r) for r in db.query(Room).all()]


@app.post("/api/rooms")
def create_room(payload: Dict[str, Any], db: Session = Depends(get_db)):
    inst = db.query(Institution).first()
    r = Room(
        institution_id=inst.id,
        code=payload["code"],
        name=payload["name"],
        room_type=payload.get("room_type", "classroom"),
        capacity=payload.get("capacity", 70),
        department_id=payload.get("department_id"),
    )
    db.add(r)
    db.commit()
    return _model_to_dict(r)


@app.get("/api/subjects")
def list_subjects(db: Session = Depends(get_db)):
    return [_model_to_dict(s) for s in db.query(Subject).all()]


@app.post("/api/subjects")
def create_subject(payload: Dict[str, Any], db: Session = Depends(get_db)):
    inst = db.query(Institution).first()
    s = Subject(
        institution_id=inst.id,
        code=payload["code"],
        name=payload["name"],
        abbreviation=payload["abbreviation"],
        category=payload.get("category", "theory"),
        credits=payload.get("credits", 3.0),
        default_weekly_periods=payload.get("default_weekly_periods", 4),
        practical_duration=payload.get("practical_duration", 1),
        allow_additional_periods=payload.get("allow_additional_periods", True),
        max_additional_periods=payload.get("max_additional_periods", 2),
        prevent_daily_repeat=payload.get("prevent_daily_repeat", True),
    )
    db.add(s)
    db.commit()
    return _model_to_dict(s)


@app.get("/api/faculty")
def list_faculty(db: Session = Depends(get_db)):
    return [_model_to_dict(f) for f in db.query(Faculty).all()]


@app.post("/api/faculty")
def create_faculty(payload: Dict[str, Any], db: Session = Depends(get_db)):
    inst = db.query(Institution).first()
    f = Faculty(
        institution_id=inst.id,
        employee_id=payload["employee_id"],
        name=payload["name"],
        initials=payload["initials"],
        department_id=payload.get("department_id"),
        max_daily_periods=payload.get("max_daily_periods", 4),
        max_weekly_periods=payload.get("max_weekly_periods", 18),
        min_rest_periods=payload.get("min_rest_periods", 1),
        unavailable_slots=payload.get("unavailable_slots", []),
    )
    db.add(f)
    db.commit()
    return _model_to_dict(f)


@app.put("/api/faculty/{faculty_id}")
def update_faculty(faculty_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    f = db.query(Faculty).filter(Faculty.id == faculty_id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Faculty not found")
    for k in ["name", "initials", "max_daily_periods", "max_weekly_periods", "min_rest_periods", "unavailable_slots"]:
        if k in payload:
            setattr(f, k, payload[k])
    db.commit()
    return _model_to_dict(f)


@app.get("/api/sessions/{session_id}/requirements")
def list_requirements(session_id: int, db: Session = Depends(get_db)):
    return [_model_to_dict(r) for r in db.query(SectionSubjectRequirement).filter(SectionSubjectRequirement.academic_session_id == session_id).all()]


@app.post("/api/sessions/{session_id}/requirements")
def create_requirement(session_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    r = SectionSubjectRequirement(
        academic_session_id=session_id,
        section_id=payload["section_id"],
        subject_id=payload["subject_id"],
        required_weekly_periods=payload["required_weekly_periods"],
        max_additional_periods=payload.get("max_additional_periods", 1),
        assigned_faculty_ids=payload.get("assigned_faculty_ids", []),
        preferred_room_id=payload.get("preferred_room_id"),
        is_practical_block=payload.get("is_practical_block", False),
        block_duration=payload.get("block_duration", 1),
    )
    db.add(r)
    db.commit()
    return _model_to_dict(r)


@app.get("/api/sessions/{session_id}/global-blocks")
def list_global_blocks(session_id: int, db: Session = Depends(get_db)):
    return [_model_to_dict(g) for g in db.query(GlobalBlock).filter(GlobalBlock.academic_session_id == session_id).all()]


@app.post("/api/sessions/{session_id}/global-blocks")
def create_global_block(session_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    g = GlobalBlock(
        academic_session_id=session_id,
        title=payload["title"],
        category=payload["category"],
        mode=payload["mode"],
        section_ids=payload.get("section_ids", []),
        faculty_ids=payload.get("faculty_ids", []),
        room_ids=payload.get("room_ids", []),
        slots=payload.get("slots", []),
        is_locked=payload.get("is_locked", True),
    )
    db.add(g)
    db.commit()
    return _model_to_dict(g)


@app.delete("/api/global-blocks/{block_id}")
def delete_global_block(block_id: int, db: Session = Depends(get_db)):
    g = db.query(GlobalBlock).filter(GlobalBlock.id == block_id).first()
    if g:
        db.delete(g)
        db.commit()
    return {"deleted": True}


# --- Feasibility & Generation ---
@app.post("/api/sessions/{session_id}/feasibility")
def check_feasibility(session_id: int, db: Session = Depends(get_db)):
    ctx = _load_session_context(db, session_id)
    pt = ctx["period_template"]
    teaching_periods = [p for p in pt.periods if not p.get("is_break", False)]
    res = analyze_feasibility(
        sections=ctx["sections"],
        subjects=ctx["subjects"],
        faculty=ctx["faculty"],
        rooms=ctx["rooms"],
        requirements=ctx["requirements"],
        global_blocks=ctx["global_blocks"],
        working_days=pt.working_days,
        teaching_periods=teaching_periods,
    )
    return {
        "is_feasible": res.is_feasible,
        "issues": res.issues,
        "warnings": res.warnings,
        "summary": res.summary,
    }


class GenerateRequest(BaseModel):
    time_limit_seconds: float = 60.0
    random_seed: int = 42
    label: str = "Generated Schedule"


def _run_solver_job(job_id: int, session_id: int, req_data: GenerateRequest):
    db = SessionLocal()
    try:
        job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
        job.status = "running"
        db.commit()

        ctx = _load_session_context(db, session_id)
        pt = ctx["period_template"]
        inst = ctx["institution"]

        result = solve_timetable(
            sections=ctx["sections"],
            subjects=ctx["subjects"],
            faculty=ctx["faculty"],
            rooms=ctx["rooms"],
            requirements=ctx["requirements"],
            global_blocks=ctx["global_blocks"],
            working_days=pt.working_days,
            all_periods=pt.periods,
            lunch_break_satisfies_rest=inst.lunch_break_satisfies_rest,
            tea_break_satisfies_rest=inst.tea_break_satisfies_rest,
            time_limit_seconds=req_data.time_limit_seconds,
            random_seed=req_data.random_seed,
            is_cancelled=lambda: _CANCEL_FLAGS.get(job_id, False),
        )

        job.status = result["status"]
        job.solver_status = result["solver_status"]
        job.elapsed_seconds = result["elapsed_seconds"]
        job.optimization_score = result["optimization_score"]

        if result["status"] == "completed":
            existing_count = db.query(TimetableVersion).filter(TimetableVersion.academic_session_id == session_id).count()
            tv = TimetableVersion(
                academic_session_id=session_id,
                version_number=existing_count + 1,
                label=f"{req_data.label} v{existing_count + 1}",
                status="draft",
                solver_status=result["solver_status"],
                elapsed_seconds=result["elapsed_seconds"],
                optimization_score=result["optimization_score"],
                random_seed=req_data.random_seed,
            )
            db.add(tv)
            db.flush()
            for ev in result["events"]:
                db.add(ScheduledEvent(timetable_version_id=tv.id, **ev))
            db.flush()

            # Run independent validation
            val = validate_schedule(
                events=result["events"],
                sections=ctx["sections"],
                subjects=ctx["subjects"],
                faculty=ctx["faculty"],
                rooms=ctx["rooms"],
                requirements=ctx["requirements"],
                global_blocks=ctx["global_blocks"],
                working_days=pt.working_days,
                all_periods=pt.periods,
                lunch_break_satisfies_rest=inst.lunch_break_satisfies_rest,
                tea_break_satisfies_rest=inst.tea_break_satisfies_rest,
            )
            db.add(ValidationReport(
                timetable_version_id=tv.id,
                is_valid=val["is_valid"],
                total_violations=val["total_violations"],
                violations=val["violations"],
                metrics=val["metrics"],
            ))
            job.timetable_version_id = tv.id
        db.commit()
    except Exception as e:
        job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
        if job:
            job.status = "failed"
            job.error_message = str(e)
            db.commit()
    finally:
        _CANCEL_FLAGS.pop(job_id, None)
        db.close()


@app.post("/api/sessions/{session_id}/generate")
def start_generation(session_id: int, req_data: GenerateRequest, db: Session = Depends(get_db)):
    job = GenerationJob(academic_session_id=session_id, status="pending")
    db.add(job)
    db.commit()
    _CANCEL_FLAGS[job.id] = False
    t = threading.Thread(target=_run_solver_job, args=(job.id, session_id, req_data), daemon=True)
    t.start()
    return _model_to_dict(job)


@app.get("/api/jobs/{job_id}")
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return _model_to_dict(job)


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: int):
    _CANCEL_FLAGS[job_id] = True
    return {"cancelled": True}


# --- Timetable Versions, Editor & Validation ---
@app.get("/api/sessions/{session_id}/versions")
def list_versions(session_id: int, db: Session = Depends(get_db)):
    versions = db.query(TimetableVersion).filter(TimetableVersion.academic_session_id == session_id).order_by(TimetableVersion.id.desc()).all()
    res = []
    for v in versions:
        vd = _model_to_dict(v)
        rep = db.query(ValidationReport).filter(ValidationReport.timetable_version_id == v.id).order_by(ValidationReport.id.desc()).first()
        vd["validation"] = _model_to_dict(rep) if rep else None
        res.append(vd)
    return res


@app.get("/api/versions/{version_id}/events")
def get_version_events(version_id: int, db: Session = Depends(get_db)):
    evs = db.query(ScheduledEvent).filter(ScheduledEvent.timetable_version_id == version_id).all()
    return [_model_to_dict(e) for e in evs]


@app.post("/api/versions/{version_id}/events/{event_id}/toggle-lock")
def toggle_event_lock(version_id: int, event_id: int, db: Session = Depends(get_db)):
    ev = db.query(ScheduledEvent).filter(ScheduledEvent.id == event_id, ScheduledEvent.timetable_version_id == version_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    ev.is_locked = not ev.is_locked
    db.commit()
    return _model_to_dict(ev)


@app.post("/api/versions/{version_id}/events/move")
def move_event(version_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    ev = db.query(ScheduledEvent).filter(ScheduledEvent.id == payload["event_id"], ScheduledEvent.timetable_version_id == version_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    if ev.is_locked:
        raise HTTPException(status_code=400, detail="Cannot move a locked period.")

    tv = db.query(TimetableVersion).filter(TimetableVersion.id == version_id).first()
    ctx = _load_session_context(db, tv.academic_session_id)
    pt = ctx["period_template"]
    inst = ctx["institution"]

    old_day, old_p = ev.day, ev.period_code
    ev.day = payload["target_day"]
    ev.period_code = payload["target_period_code"]

    all_evs = [_model_to_dict(e) for e in db.query(ScheduledEvent).filter(ScheduledEvent.timetable_version_id == version_id).all()]
    val = validate_schedule(
        events=all_evs,
        sections=ctx["sections"],
        subjects=ctx["subjects"],
        faculty=ctx["faculty"],
        rooms=ctx["rooms"],
        requirements=ctx["requirements"],
        global_blocks=ctx["global_blocks"],
        working_days=pt.working_days,
        all_periods=pt.periods,
        lunch_break_satisfies_rest=inst.lunch_break_satisfies_rest,
        tea_break_satisfies_rest=inst.tea_break_satisfies_rest,
    )
    if not val["is_valid"]:
        ev.day, ev.period_code = old_day, old_p
        db.rollback()
        raise HTTPException(status_code=400, detail={"message": "Move rejected due to hard-constraint violation.", "violations": val["violations"]})

    db.commit()
    return {"event": _model_to_dict(ev), "validation": val}


@app.post("/api/versions/{version_id}/validate")
def run_validation(version_id: int, db: Session = Depends(get_db)):
    tv = db.query(TimetableVersion).filter(TimetableVersion.id == version_id).first()
    if not tv:
        raise HTTPException(status_code=404, detail="Version not found")
    ctx = _load_session_context(db, tv.academic_session_id)
    pt = ctx["period_template"]
    inst = ctx["institution"]
    all_evs = [_model_to_dict(e) for e in db.query(ScheduledEvent).filter(ScheduledEvent.timetable_version_id == version_id).all()]
    val = validate_schedule(
        events=all_evs,
        sections=ctx["sections"],
        subjects=ctx["subjects"],
        faculty=ctx["faculty"],
        rooms=ctx["rooms"],
        requirements=ctx["requirements"],
        global_blocks=ctx["global_blocks"],
        working_days=pt.working_days,
        all_periods=pt.periods,
        lunch_break_satisfies_rest=inst.lunch_break_satisfies_rest,
        tea_break_satisfies_rest=inst.tea_break_satisfies_rest,
    )
    rep = ValidationReport(
        timetable_version_id=tv.id,
        is_valid=val["is_valid"],
        total_violations=val["total_violations"],
        violations=val["violations"],
        metrics=val["metrics"],
    )
    db.add(rep)
    db.commit()
    return _model_to_dict(rep)


@app.post("/api/versions/{version_id}/publish")
def publish_version(version_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    tv = db.query(TimetableVersion).filter(TimetableVersion.id == version_id).first()
    if not tv:
        raise HTTPException(status_code=404, detail="Version not found")
    rep = db.query(ValidationReport).filter(ValidationReport.timetable_version_id == version_id).order_by(ValidationReport.id.desc()).first()
    if not rep or not rep.is_valid:
        raise HTTPException(status_code=400, detail="Cannot publish a timetable with hard-constraint violations.")

    tv.status = "published"
    tv.published_at = datetime.utcnow()
    db.add(Approval(
        timetable_version_id=tv.id,
        role=payload.get("role", "Principal"),
        approver_name=payload.get("approver_name", "Principal"),
        status="approved",
        comments=payload.get("comments", "Approved for institutional publication"),
    ))
    db.add(AuditLog(actor=payload.get("approver_name", "Principal"), action="PUBLISH_TIMETABLE", entity_type="TimetableVersion", entity_id=tv.id))
    db.commit()
    return _model_to_dict(tv)


# --- Faculty Leaves & Substitution ---
@app.get("/api/sessions/{session_id}/leaves")
def list_leaves(session_id: int, db: Session = Depends(get_db)):
    return [_model_to_dict(l) for l in db.query(FacultyLeave).filter(FacultyLeave.academic_session_id == session_id).all()]


@app.post("/api/sessions/{session_id}/leaves")
def create_leave(session_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    lv = FacultyLeave(
        academic_session_id=session_id,
        faculty_id=payload["faculty_id"],
        leave_date=payload["leave_date"],
        day=payload["day"],
        period_codes=payload.get("period_codes", []),
        reason=payload.get("reason", ""),
        substitute_faculty_id=payload.get("substitute_faculty_id"),
        status="substituted" if payload.get("substitute_faculty_id") else "pending",
    )
    db.add(lv)
    db.commit()
    return _model_to_dict(lv)


# --- Exports ---
@app.get("/api/versions/{version_id}/export/pdf/{section_id}")
def export_section_pdf(version_id: int, section_id: int, db: Session = Depends(get_db)):
    tv = db.query(TimetableVersion).filter(TimetableVersion.id == version_id).first()
    if not tv:
        raise HTTPException(status_code=404, detail="Version not found")
    ctx = _load_session_context(db, tv.academic_session_id)
    sec = next((s for s in ctx["sections"] if s["id"] == section_id), None)
    if not sec:
        raise HTTPException(status_code=404, detail="Section not found")
    branch = db.query(Branch).filter(Branch.id == sec["branch_id"]).first()
    dept = db.query(Department).filter(Department.id == branch.department_id).first() if branch else None
    room = ctx["rooms"].get(sec.get("lecture_hall_id"), {})
    evs = [_model_to_dict(e) for e in db.query(ScheduledEvent).filter(ScheduledEvent.timetable_version_id == version_id).all() if section_id in (e.section_ids or [])]

    pdf_bytes = generate_section_pdf(
        institution_name=ctx["institution"].name,
        department_name=dept.name if dept else "Engineering",
        academic_year=ctx["academic_year"].label,
        semester_type=ctx["session"].semester_type,
        effective_date=ctx["session"].effective_date,
        section_name=sec["name"],
        branch_name=branch.name if branch else "",
        lecture_hall=room.get("code", "TBD"),
        revision_number=tv.version_number,
        working_days=ctx["period_template"].working_days,
        all_periods=ctx["period_template"].periods,
        events=evs,
        subjects=ctx["subjects"],
        faculty=ctx["faculty"],
    )
    return Response(content=pdf_bytes, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename={sec['name']}_timetable.pdf"})


@app.get("/api/versions/{version_id}/export/faculty-pdf/{faculty_id}")
def export_faculty_pdf(version_id: int, faculty_id: int, db: Session = Depends(get_db)):
    tv = db.query(TimetableVersion).filter(TimetableVersion.id == version_id).first()
    if not tv:
        raise HTTPException(status_code=404, detail="Version not found")
    ctx = _load_session_context(db, tv.academic_session_id)
    fac = ctx["faculty"].get(faculty_id)
    if not fac:
        raise HTTPException(status_code=404, detail="Faculty not found")
    evs = [_model_to_dict(e) for e in db.query(ScheduledEvent).filter(ScheduledEvent.timetable_version_id == version_id).all() if faculty_id in (e.faculty_ids or [])]
    total_wl = sum(e.get("span_periods", 1) for e in evs)
    sec_map = {s["id"]: s for s in ctx["sections"]}
    alloc_pairs = set()
    for e in evs:
        sub = ctx["subjects"].get(e.get("subject_id"), {})
        abbr = sub.get("abbreviation") or e.get("notes") or e.get("category", "").upper()
        for sid in e.get("section_ids", []):
            if sid in sec_map:
                alloc_pairs.add(f"{abbr}-{sec_map[sid]['semester_number']}{sec_map[sid]['name']}")
    pdf_bytes = generate_faculty_pdf(
        institution_name=ctx["institution"].name,
        faculty_member=fac,
        workload_label=f"WL: {total_wl} hrs/wk",
        subject_allocations_line=", ".join(sorted(alloc_pairs)) or "None",
        working_days=ctx["period_template"].working_days,
        all_periods=ctx["period_template"].periods,
        events=evs,
        sections=sec_map,
        subjects=ctx["subjects"],
    )
    return Response(content=pdf_bytes, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename={fac['initials']}_timetable.pdf"})


@app.get("/api/versions/{version_id}/export/excel")
def export_excel(version_id: int, db: Session = Depends(get_db)):
    tv = db.query(TimetableVersion).filter(TimetableVersion.id == version_id).first()
    if not tv:
        raise HTTPException(status_code=404, detail="Version not found")
    ctx = _load_session_context(db, tv.academic_session_id)
    evs = [_model_to_dict(e) for e in db.query(ScheduledEvent).filter(ScheduledEvent.timetable_version_id == version_id).all()]
    xlsx_bytes = generate_college_workbook(
        sections=ctx["sections"],
        working_days=ctx["period_template"].working_days,
        all_periods=ctx["period_template"].periods,
        events=evs,
        subjects=ctx["subjects"],
        faculty=ctx["faculty"],
    )
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=CHRONORA_Timetable_v{tv.version_number}.xlsx"},
    )


@app.get("/api/versions/{version_id}/export/all-sections-zip")
def export_all_sections_zip(version_id: int, db: Session = Depends(get_db)):
    tv = db.query(TimetableVersion).filter(TimetableVersion.id == version_id).first()
    if not tv:
        raise HTTPException(status_code=404, detail="Version not found")
    ctx = _load_session_context(db, tv.academic_session_id)
    all_evs = [_model_to_dict(e) for e in db.query(ScheduledEvent).filter(ScheduledEvent.timetable_version_id == version_id).all()]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for sec in ctx["sections"]:
            branch = db.query(Branch).filter(Branch.id == sec["branch_id"]).first()
            dept = db.query(Department).filter(Department.id == branch.department_id).first() if branch else None
            room = ctx["rooms"].get(sec.get("lecture_hall_id"), {})
            evs = [e for e in all_evs if sec["id"] in (e.get("section_ids") or [])]
            pdf_bytes = generate_section_pdf(
                institution_name=ctx["institution"].name,
                department_name=dept.name if dept else "Engineering",
                academic_year=ctx["academic_year"].label,
                semester_type=ctx["session"].semester_type,
                effective_date=ctx["session"].effective_date,
                section_name=sec["name"],
                branch_name=branch.name if branch else "",
                lecture_hall=room.get("code", "TBD"),
                revision_number=tv.version_number,
                working_days=ctx["period_template"].working_days,
                all_periods=ctx["period_template"].periods,
                events=evs,
                subjects=ctx["subjects"],
                faculty=ctx["faculty"],
            )
            zf.writestr(f"{sec['name']}_timetable.pdf", pdf_bytes)
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename=CHRONORA_All_Sections_v{tv.version_number}.zip"},
    )


@app.get("/api/versions/{version_id}/export/all-faculty-zip")
def export_all_faculty_zip(version_id: int, db: Session = Depends(get_db)):
    tv = db.query(TimetableVersion).filter(TimetableVersion.id == version_id).first()
    if not tv:
        raise HTTPException(status_code=404, detail="Version not found")
    ctx = _load_session_context(db, tv.academic_session_id)
    all_evs = [_model_to_dict(e) for e in db.query(ScheduledEvent).filter(ScheduledEvent.timetable_version_id == version_id).all()]
    sec_map = {s["id"]: s for s in ctx["sections"]}
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for fid, fac in ctx["faculty"].items():
            evs = [e for e in all_evs if fid in (e.get("faculty_ids") or [])]
            total_wl = sum(e.get("span_periods", 1) for e in evs)
            alloc_pairs = set()
            for e in evs:
                sub = ctx["subjects"].get(e.get("subject_id"), {})
                abbr = sub.get("abbreviation") or e.get("notes") or e.get("category", "").upper()
                for sid in e.get("section_ids", []):
                    if sid in sec_map:
                        alloc_pairs.add(f"{abbr}-{sec_map[sid]['semester_number']}{sec_map[sid]['name']}")
            pdf_bytes = generate_faculty_pdf(
                institution_name=ctx["institution"].name,
                faculty_member=fac,
                workload_label=f"WL: {total_wl} hrs/wk",
                subject_allocations_line=", ".join(sorted(alloc_pairs)) or "None",
                working_days=ctx["period_template"].working_days,
                all_periods=ctx["period_template"].periods,
                events=evs,
                sections=sec_map,
                subjects=ctx["subjects"],
            )
            zf.writestr(f"{fac['initials']}_{fac['employee_id']}_timetable.pdf", pdf_bytes)
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename=CHRONORA_All_Faculty_v{tv.version_number}.zip"},
    )


@app.get("/api/templates/{entity}")
def download_import_template(entity: str):
    xlsx_bytes = generate_import_template(entity)
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={entity}_template.xlsx"},
    )


@app.post("/api/sessions/{session_id}/import/preview")
async def preview_excel_import(session_id: int, file: UploadFile = File(...)):
    content = await file.read()
    return parse_institutional_workbook(content)


@app.post("/api/sessions/{session_id}/import/confirm")
def confirm_excel_import(session_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    sess = db.query(AcademicSession).filter(AcademicSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    ay = db.query(AcademicYear).filter(AcademicYear.id == sess.academic_year_id).first()
    inst_id = ay.institution_id

    if payload.get("replace_existing", True):
        db.query(SectionSubjectRequirement).filter(SectionSubjectRequirement.academic_session_id == session_id).delete()
        imported_sec_names = {s["name"] for s in payload.get("sections", [])}
        if imported_sec_names:
            db.query(Section).filter(
                Section.academic_session_id == session_id,
                ~Section.name.in_(imported_sec_names),
            ).delete(synchronize_session=False)
        imported_fac_codes = {f["employee_id"] for f in payload.get("faculty", [])}
        if imported_fac_codes:
            db.query(Faculty).filter(
                Faculty.institution_id == inst_id,
                ~Faculty.employee_id.in_(imported_fac_codes),
            ).delete(synchronize_session=False)
        imported_subj_codes = {s["code"] for s in payload.get("subjects", [])}
        if imported_subj_codes:
            db.query(Subject).filter(
                Subject.institution_id == inst_id,
                ~Subject.code.in_(imported_subj_codes),
            ).delete(synchronize_session=False)
        db.flush()

    # Upsert Branches & Sections
    sec_by_name = {s.name: s for s in db.query(Section).filter(Section.academic_session_id == session_id).all()}
    br_by_code = {b.code: b for b in db.query(Branch).all()}
    default_dept = db.query(Department).filter(Department.institution_id == inst_id).first()

    for s_data in payload.get("sections", []):
        if s_data["name"] not in sec_by_name:
            bcode = s_data.get("branch_code", "CSM")
            if bcode not in br_by_code and default_dept:
                nb = Branch(department_id=default_dept.id, code=bcode, name=bcode, regulation=sess.regulation)
                db.add(nb)
                db.flush()
                br_by_code[bcode] = nb
            br = br_by_code.get(bcode) or list(br_by_code.values())[0]
            ns = Section(
                academic_session_id=session_id,
                branch_id=br.id,
                year_of_study=s_data.get("year_of_study", 3),
                semester_number=s_data.get("semester_number", 6),
                name=s_data["name"],
                student_strength=60,
            )
            db.add(ns)
            db.flush()
            sec_by_name[ns.name] = ns

    # Upsert Subjects
    subj_by_code = {s.code: s for s in db.query(Subject).filter(Subject.institution_id == inst_id).all()}
    for sub_data in payload.get("subjects", []):
        if sub_data["code"] not in subj_by_code:
            nsub = Subject(
                institution_id=inst_id,
                code=sub_data["code"],
                name=sub_data["name"],
                abbreviation=sub_data["abbreviation"],
                category=sub_data.get("category", "theory"),
                default_weekly_periods=sub_data.get("default_weekly_periods", 3),
                practical_duration=sub_data.get("practical_duration", 1),
                prevent_daily_repeat=sub_data.get("category", "theory") != "practical",
            )
            db.add(nsub)
            db.flush()
            subj_by_code[nsub.code] = nsub

    # Upsert Faculty
    fac_by_code = {f.employee_id: f for f in db.query(Faculty).filter(Faculty.institution_id == inst_id).all()}
    for f_data in payload.get("faculty", []):
        if f_data["employee_id"] not in fac_by_code:
            nf = Faculty(
                institution_id=inst_id,
                employee_id=f_data["employee_id"],
                name=f_data["name"],
                initials=f_data["initials"],
                department_id=default_dept.id if default_dept else None,
            )
            db.add(nf)
            db.flush()
            fac_by_code[nf.employee_id] = nf

    # Upsert Requirements
    for r_data in payload.get("requirements", []):
        sec = sec_by_name.get(r_data["section_name"])
        sub = subj_by_code.get(r_data["subject_code"])
        if not sec or not sub:
            continue
        fac_ids = [fac_by_code[r_data["faculty_code"]].id] if r_data.get("faculty_code") in fac_by_code else []
        existing = db.query(SectionSubjectRequirement).filter(
            SectionSubjectRequirement.academic_session_id == session_id,
            SectionSubjectRequirement.section_id == sec.id,
            SectionSubjectRequirement.subject_id == sub.id,
        ).first()
        if not existing:
            db.add(SectionSubjectRequirement(
                academic_session_id=session_id,
                section_id=sec.id,
                subject_id=sub.id,
                required_weekly_periods=r_data["hours"],
                assigned_faculty_ids=fac_ids,
                is_practical_block=r_data.get("breakup_1", 1) >= 2,
                block_duration=r_data.get("breakup_1", 1),
            ))
    db.commit()
    return {"imported": True, "sections": len(sec_by_name), "subjects": len(subj_by_code), "faculty": len(fac_by_code)}


if os.path.isdir("static"):
    app.mount("/assets", StaticFiles(directory="static/assets"), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        file_path = os.path.join("static", full_path)
        if full_path and os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse("static/index.html")

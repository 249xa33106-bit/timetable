from sqlalchemy.orm import Session
from .models import (
    Institution, AcademicYear, AcademicSession, PeriodTemplate,
    Department, Branch, Section, Room, Subject, Faculty,
    FacultySubjectMapping, SectionSubjectRequirement, GlobalBlock
)

DEFAULT_GPREC_PERIODS = [
    {"code": "P1", "label": "Period 1", "start_time": "09:00", "end_time": "10:00", "is_break": False, "order_index": 1},
    {"code": "P2", "label": "Period 2", "start_time": "10:00", "end_time": "10:50", "is_break": False, "order_index": 2},
    {"code": "TEA", "label": "Tea Break", "start_time": "10:50", "end_time": "11:10", "is_break": True, "order_index": 3},
    {"code": "P3", "label": "Period 3", "start_time": "11:10", "end_time": "12:10", "is_break": False, "order_index": 4},
    {"code": "P4", "label": "Period 4", "start_time": "12:10", "end_time": "13:00", "is_break": False, "order_index": 5},
    {"code": "LUNCH", "label": "Lunch Break", "start_time": "13:00", "end_time": "14:00", "is_break": True, "order_index": 6},
    {"code": "P5", "label": "Period 5", "start_time": "14:00", "end_time": "15:00", "is_break": False, "order_index": 7},
    {"code": "P6", "label": "Period 6", "start_time": "15:00", "end_time": "15:50", "is_break": False, "order_index": 8},
    {"code": "P7", "label": "Period 7", "start_time": "15:50", "end_time": "17:00", "is_break": False, "order_index": 9},
]

DEFAULT_WORKING_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


def seed_initial_data(db: Session):
    if db.query(Institution).first():
        return

    inst = Institution(
        name="G. Pulla Reddy Engineering College (Autonomous)",
        short_name="GPREC",
        address="Kurnool, Andhra Pradesh - 518007",
        working_days=DEFAULT_WORKING_DAYS,
        tea_break_satisfies_rest=False,
        lunch_break_satisfies_rest=True,
    )
    db.add(inst)
    db.flush()

    pt = PeriodTemplate(
        institution_id=inst.id,
        name="GPREC Default Structure",
        periods=DEFAULT_GPREC_PERIODS,
        working_days=DEFAULT_WORKING_DAYS,
        is_default=True,
    )
    db.add(pt)

    ay = AcademicYear(institution_id=inst.id, label="2025-26", is_active=True, is_archived=False)
    db.add(ay)
    db.flush()

    odd_session = AcademicSession(
        academic_year_id=ay.id,
        semester_type="Odd",
        regulation="R23",
        start_date="2025-07-14",
        end_date="2025-11-28",
        effective_date="2025-07-14",
        is_active=True,
    )
    even_session = AcademicSession(
        academic_year_id=ay.id,
        semester_type="Even",
        regulation="R23",
        start_date="2025-12-15",
        end_date="2026-04-30",
        effective_date="2025-12-15",
        is_active=False,
    )
    db.add_all([odd_session, even_session])
    db.flush()

    # Departments & Branches
    dept_specs = [
        ("CSE", "Computer Science and Engineering", "Dr. K. Govinda", [("CSE", "Computer Science & Engineering")]),
        ("CSM", "CSE (Artificial Intelligence & Machine Learning)", "Dr. R. Praveen", [("CSM", "CSE (AI & ML)")]),
        ("ECE", "Electronics and Communication Engineering", "Dr. S. Nagaraja", [("ECE", "Electronics & Communication")]),
        ("EEE", "Electrical and Electronics Engineering", "Dr. M. Rama", [("EEE", "Electrical & Electronics")]),
        ("CIVIL", "Civil Engineering", "Dr. V. Sudhakar", [("CIVIL", "Civil Engineering")]),
        ("MECH", "Mechanical Engineering", "Dr. B. Suresh", [("MECH", "Mechanical Engineering")]),
    ]

    branches_map = {}
    depts_map = {}
    for code, name, hod, br_list in dept_specs:
        d = Department(institution_id=inst.id, code=code, name=name, hod_name=hod)
        db.add(d)
        db.flush()
        depts_map[code] = d
        for bcode, bname in br_list:
            b = Branch(department_id=d.id, code=bcode, name=bname, regulation="R23")
            db.add(b)
            db.flush()
            branches_map[bcode] = b

    # Rooms & Labs
    rooms_data = [
        ("LH-101", "Lecture Hall 101", "classroom", 70, "CSM"),
        ("LH-102", "Lecture Hall 102", "classroom", 70, "CSM"),
        ("LH-103", "Lecture Hall 103", "classroom", 70, "CSE"),
        ("LH-104", "Lecture Hall 104", "classroom", 70, "CSE"),
        ("LH-201", "Lecture Hall 201", "classroom", 70, "ECE"),
        ("AI-LAB-1", "AI & ML Lab 1", "laboratory", 70, "CSM"),
        ("FSAI-LAB", "Full Stack & AI Lab", "laboratory", 70, "CSE"),
        ("ITCA-HALL", "ITCA Training Hall", "seminar_hall", 150, "CSE"),
    ]
    rooms_map = {}
    for code, name, rtype, cap, dcode in rooms_data:
        r = Room(
            institution_id=inst.id,
            code=code,
            name=name,
            room_type=rtype,
            capacity=cap,
            department_id=depts_map[dcode].id,
        )
        db.add(r)
        db.flush()
        rooms_map[code] = r

    # Sections (Odd Sem -> Sem V / 3rd Year)
    sections_data = [
        ("CSM-A", "CSM", 3, 5, 64, "LH-101"),
        ("CSM-B", "CSM", 3, 5, 64, "LH-102"),
        ("CSE-A", "CSE", 3, 5, 66, "LH-103"),
    ]
    sections_map = {}
    for sname, bcode, yr, sem, strength, lh in sections_data:
        s = Section(
            academic_session_id=odd_session.id,
            branch_id=branches_map[bcode].id,
            year_of_study=yr,
            semester_number=sem,
            name=sname,
            student_strength=strength,
            lecture_hall_id=rooms_map[lh].id,
        )
        db.add(s)
        db.flush()
        sections_map[sname] = s

    # Faculty
    faculty_data = [
        ("FAC001", "Dr. S. Srinivasulu", "SSA", "CSM", 4, 18),
        ("FAC002", "Prof. G. Anitha", "GAA", "CSM", 4, 18),
        ("FAC003", "Prof. M. Mallikarjuna", "MMA", "CSE", 4, 18),
        ("FAC004", "Prof. J. Haribabu", "JHB", "CSE", 4, 18),
        ("FAC005", "Dr. K. Prasad", "KPR", "CSM", 4, 18),
        ("FAC006", "Prof. N. Lakshmi", "NLK", "CSE", 4, 18),
        ("FAC007", "Prof. R. Venkatesh", "RVK", "ECE", 4, 18),
        ("FAC008", "ITCA Trainer Team", "ITCA", "CSE", 6, 24),
    ]
    fac_map = {}
    for emp, name, init, dcode, md, mw in faculty_data:
        f = Faculty(
            institution_id=inst.id,
            employee_id=emp,
            name=name,
            initials=init,
            department_id=depts_map[dcode].id,
            max_daily_periods=md,
            max_weekly_periods=mw,
            min_rest_periods=1,
        )
        db.add(f)
        db.flush()
        fac_map[init] = f

    # Subjects
    subjects_data = [
        ("23CS301", "Machine Learning", "ML", "theory", 4.0, 4, 1, True, 2, True),
        ("23CS302", "Deep Learning", "DL", "theory", 3.0, 4, 1, True, 2, True),
        ("23CS303", "Computer Networks", "CN", "theory", 3.0, 4, 1, True, 2, True),
        ("23CS304", "Compiler Design", "CD", "theory", 3.0, 4, 1, True, 2, True),
        ("23CS305", "Software Engineering", "SE", "theory", 3.0, 4, 1, True, 2, True),
        ("23CS351", "Full Stack AI Practical", "FSAI-P", "practical", 2.0, 2, 2, False, 0, False),
        ("23CS352", "Machine Learning Lab", "ML-P", "practical", 2.0, 2, 2, False, 0, False),
        ("23ITCA1", "ITCA Coding & Aptitude", "ITCA", "itca", 0.0, 8, 4, False, 0, False),
    ]
    subj_map = {}
    for code, name, abbr, cat, cred, wp, pdur, allow_add, max_add, prev_rep in subjects_data:
        sub = Subject(
            institution_id=inst.id,
            code=code,
            name=name,
            abbreviation=abbr,
            family_code=abbr.replace("-P", ""),
            category=cat,
            credits=cred,
            default_weekly_periods=wp,
            practical_duration=pdur,
            allow_additional_periods=allow_add,
            max_additional_periods=max_add,
            prevent_daily_repeat=prev_rep,
        )
        db.add(sub)
        db.flush()
        subj_map[abbr] = sub

    # Faculty-Subject Mappings
    mappings = [
        ("SSA", "ML"), ("GAA", "DL"), ("MMA", "CN"), ("JHB", "CD"),
        ("KPR", "SE"), ("NLK", "ML"), ("RVK", "CN"),
        ("GAA", "FSAI-P"), ("SSA", "FSAI-P"), ("MMA", "FSAI-P"), ("JHB", "FSAI-P"),
        ("SSA", "ML-P"), ("KPR", "ML-P"),
        ("ITCA", "ITCA"),
    ]
    for finit, sabbr in mappings:
        db.add(FacultySubjectMapping(faculty_id=fac_map[finit].id, subject_id=subj_map[sabbr].id))

    # Section Subject Requirements
    # CSM-A: 20 theory + 4 practical + 8 ITCA = 32 mandatory, 10 remaining slots (42 total)
    reqs = [
        ("CSM-A", "ML", 4, 2, ["SSA"], "LH-101", False, 1),
        ("CSM-A", "DL", 4, 2, ["GAA"], "LH-101", False, 1),
        ("CSM-A", "CN", 4, 2, ["MMA"], "LH-101", False, 1),
        ("CSM-A", "CD", 4, 2, ["JHB"], "LH-101", False, 1),
        ("CSM-A", "SE", 4, 2, ["KPR"], "LH-101", False, 1),
        ("CSM-A", "FSAI-P", 2, 0, ["GAA", "SSA", "MMA", "JHB"], "FSAI-LAB", True, 2),
        ("CSM-A", "ML-P", 2, 0, ["SSA", "KPR"], "AI-LAB-1", True, 2),

        ("CSM-B", "ML", 4, 2, ["NLK"], "LH-102", False, 1),
        ("CSM-B", "DL", 4, 2, ["GAA"], "LH-102", False, 1),
        ("CSM-B", "CN", 4, 2, ["RVK"], "LH-102", False, 1),
        ("CSM-B", "CD", 4, 2, ["JHB"], "LH-102", False, 1),
        ("CSM-B", "SE", 4, 2, ["KPR"], "LH-102", False, 1),
        ("CSM-B", "ML-P", 2, 0, ["NLK", "KPR"], "AI-LAB-1", True, 2),

        ("CSE-A", "ML", 4, 2, ["NLK"], "LH-103", False, 1),
        ("CSE-A", "DL", 4, 2, ["GAA"], "LH-103", False, 1),
        ("CSE-A", "CN", 4, 2, ["MMA"], "LH-103", False, 1),
        ("CSE-A", "CD", 4, 2, ["JHB"], "LH-103", False, 1),
        ("CSE-A", "SE", 4, 2, ["KPR"], "LH-103", False, 1),
        ("CSE-A", "FSAI-P", 2, 0, ["GAA", "MMA", "JHB"], "FSAI-LAB", True, 2),
    ]
    for sname, sabbr, wp, ma, f_inits, rcode, is_p, bdur in reqs:
        db.add(SectionSubjectRequirement(
            academic_session_id=odd_session.id,
            section_id=sections_map[sname].id,
            subject_id=subj_map[sabbr].id,
            required_weekly_periods=wp,
            max_additional_periods=ma,
            assigned_faculty_ids=[fac_map[i].id for i in f_inits],
            preferred_room_id=rooms_map[rcode].id,
            is_practical_block=is_p,
            block_duration=bdur,
        ))

    # Default ITCA Global Block: Monday P1-P4 & Tuesday P1-P4 for CSM-A, CSM-B, CSE-A
    itca_slots = [
        {"day": "Monday", "period_code": "P1"},
        {"day": "Monday", "period_code": "P2"},
        {"day": "Monday", "period_code": "P3"},
        {"day": "Monday", "period_code": "P4"},
        {"day": "Tuesday", "period_code": "P1"},
        {"day": "Tuesday", "period_code": "P2"},
        {"day": "Tuesday", "period_code": "P3"},
        {"day": "Tuesday", "period_code": "P4"},
    ]
    db.add(GlobalBlock(
        academic_session_id=odd_session.id,
        title="ITCA Coding & Aptitude",
        category="itca",
        mode="combined",
        section_ids=[sections_map["CSM-A"].id, sections_map["CSM-B"].id, sections_map["CSE-A"].id],
        faculty_ids=[fac_map["ITCA"].id],
        room_ids=[rooms_map["ITCA-HALL"].id],
        slots=itca_slots,
        is_locked=True,
    ))

    db.commit()

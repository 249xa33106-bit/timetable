import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.seed import DEFAULT_GPREC_PERIODS, DEFAULT_WORKING_DAYS
from app.engine.feasibility import analyze_feasibility
from app.engine.solver import solve_timetable
from app.engine.validator import validate_schedule


def _sample_data():
    sections = [
        {"id": 1, "name": "CSM-A", "student_strength": 64},
        {"id": 2, "name": "CSM-B", "student_strength": 64},
    ]
    subjects = {
        1: {"id": 1, "abbreviation": "ML", "category": "theory", "prevent_daily_repeat": True, "allow_additional_periods": True},
        2: {"id": 2, "abbreviation": "DL", "category": "theory", "prevent_daily_repeat": True, "allow_additional_periods": True},
        3: {"id": 3, "abbreviation": "CN", "category": "theory", "prevent_daily_repeat": True, "allow_additional_periods": True},
        4: {"id": 4, "abbreviation": "FSAI-P", "category": "practical", "prevent_daily_repeat": False, "allow_additional_periods": False},
    }
    faculty = {
        1: {"id": 1, "name": "Dr. SSA", "initials": "SSA", "max_daily_periods": 4, "max_weekly_periods": 18, "min_rest_periods": 1, "unavailable_slots": []},
        2: {"id": 2, "name": "Prof. GAA", "initials": "GAA", "max_daily_periods": 4, "max_weekly_periods": 18, "min_rest_periods": 1, "unavailable_slots": []},
        3: {"id": 3, "name": "Prof. MMA", "initials": "MMA", "max_daily_periods": 4, "max_weekly_periods": 18, "min_rest_periods": 1, "unavailable_slots": []},
        4: {"id": 4, "name": "Prof. JHB", "initials": "JHB", "max_daily_periods": 4, "max_weekly_periods": 18, "min_rest_periods": 1, "unavailable_slots": []},
    }
    rooms = {
        1: {"id": 1, "code": "LH-101", "capacity": 70},
        2: {"id": 2, "code": "LH-102", "capacity": 70},
        3: {"id": 3, "code": "FSAI-LAB", "capacity": 70},
        4: {"id": 4, "code": "ITCA-HALL", "capacity": 150},
    }
    requirements = [
        {"id": 1, "section_id": 1, "subject_id": 1, "required_weekly_periods": 4, "max_additional_periods": 1, "assigned_faculty_ids": [1], "preferred_room_id": 1, "is_practical_block": False, "block_duration": 1},
        {"id": 2, "section_id": 1, "subject_id": 2, "required_weekly_periods": 4, "max_additional_periods": 1, "assigned_faculty_ids": [2], "preferred_room_id": 1, "is_practical_block": False, "block_duration": 1},
        {"id": 3, "section_id": 1, "subject_id": 3, "required_weekly_periods": 4, "max_additional_periods": 1, "assigned_faculty_ids": [3], "preferred_room_id": 1, "is_practical_block": False, "block_duration": 1},
        {"id": 4, "section_id": 1, "subject_id": 4, "required_weekly_periods": 2, "max_additional_periods": 0, "assigned_faculty_ids": [1, 2, 3, 4], "preferred_room_id": 3, "is_practical_block": True, "block_duration": 2},
        {"id": 5, "section_id": 2, "subject_id": 1, "required_weekly_periods": 4, "max_additional_periods": 1, "assigned_faculty_ids": [1], "preferred_room_id": 2, "is_practical_block": False, "block_duration": 1},
        {"id": 6, "section_id": 2, "subject_id": 2, "required_weekly_periods": 4, "max_additional_periods": 1, "assigned_faculty_ids": [2], "preferred_room_id": 2, "is_practical_block": False, "block_duration": 1},
    ]
    global_blocks = [
        {
            "id": 1,
            "title": "ITCA",
            "category": "itca",
            "mode": "combined",
            "section_ids": [1, 2],
            "faculty_ids": [],
            "room_ids": [4],
            "slots": [{"day": "Monday", "period_code": "P1"}, {"day": "Monday", "period_code": "P2"}],
            "is_locked": True,
        }
    ]
    return sections, subjects, faculty, rooms, requirements, global_blocks


def test_solver_and_independent_validator_pass():
    sections, subjects, faculty, rooms, reqs, gbs = _sample_data()
    teaching = [p for p in DEFAULT_GPREC_PERIODS if not p["is_break"]]
    feas = analyze_feasibility(sections, subjects, faculty, rooms, reqs, gbs, DEFAULT_WORKING_DAYS, teaching)
    assert feas.is_feasible

    res = solve_timetable(
        sections=sections,
        subjects=subjects,
        faculty=faculty,
        rooms=rooms,
        requirements=reqs,
        global_blocks=gbs,
        working_days=DEFAULT_WORKING_DAYS,
        all_periods=DEFAULT_GPREC_PERIODS,
        time_limit_seconds=15.0,
        random_seed=42,
    )
    assert res["status"] == "completed"
    val = validate_schedule(
        events=res["events"],
        sections=sections,
        subjects=subjects,
        faculty=faculty,
        rooms=rooms,
        requirements=reqs,
        global_blocks=gbs,
        working_days=DEFAULT_WORKING_DAYS,
        all_periods=DEFAULT_GPREC_PERIODS,
    )
    assert val["is_valid"], f"Violations found: {val['violations']}"
    assert val["metrics"]["faculty_overlaps"] == 0
    assert val["metrics"]["consecutive_faculty_classes"] == 0
    assert val["metrics"]["section_overlaps"] == 0
    assert val["metrics"]["daily_subject_repetitions"] == 0


def test_validator_catches_faculty_overlap_and_consecutive():
    sections, subjects, faculty, rooms, reqs, gbs = _sample_data()
    bad_events = [
        {"day": "Monday", "period_code": "P3", "span_periods": 1, "subject_id": 1, "category": "theory", "is_additional": False, "section_ids": [1], "faculty_ids": [1], "room_ids": [1]},
        {"day": "Monday", "period_code": "P3", "span_periods": 1, "subject_id": 1, "category": "theory", "is_additional": False, "section_ids": [2], "faculty_ids": [1], "room_ids": [2]},
        {"day": "Tuesday", "period_code": "P1", "span_periods": 1, "subject_id": 1, "category": "theory", "is_additional": False, "section_ids": [1], "faculty_ids": [1], "room_ids": [1]},
        {"day": "Tuesday", "period_code": "P2", "span_periods": 1, "subject_id": 1, "category": "theory", "is_additional": False, "section_ids": [2], "faculty_ids": [1], "room_ids": [2]},
    ]
    val = validate_schedule(
        events=bad_events,
        sections=sections,
        subjects=subjects,
        faculty=faculty,
        rooms=rooms,
        requirements=[],
        global_blocks=[],
        working_days=DEFAULT_WORKING_DAYS,
        all_periods=DEFAULT_GPREC_PERIODS,
    )
    assert not val["is_valid"]
    assert val["metrics"]["faculty_overlaps"] >= 1
    assert val["metrics"]["consecutive_faculty_classes"] >= 1


def test_feasibility_detects_daily_repeat_impossible():
    sections, subjects, faculty, rooms, reqs, gbs = _sample_data()
    reqs[0]["required_weekly_periods"] = 7  # 7 > 6 working days
    teaching = [p for p in DEFAULT_GPREC_PERIODS if not p["is_break"]]
    feas = analyze_feasibility(sections, subjects, faculty, rooms, reqs, gbs, DEFAULT_WORKING_DAYS, teaching)
    assert not feas.is_feasible
    assert any(i["code"] == "DAILY_REPEAT_INFEASIBLE" for i in feas.issues)

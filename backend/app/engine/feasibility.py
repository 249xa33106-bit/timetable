from typing import Dict, List, Any
from dataclasses import dataclass, field


@dataclass
class FeasibilityResult:
    is_feasible: bool
    issues: List[Dict[str, Any]] = field(default_factory=list)
    warnings: List[Dict[str, Any]] = field(default_factory=list)
    summary: Dict[str, Any] = field(default_factory=dict)


def analyze_feasibility(
    sections: List[Dict[str, Any]],
    subjects: Dict[int, Dict[str, Any]],
    faculty: Dict[int, Dict[str, Any]],
    rooms: Dict[int, Dict[str, Any]],
    requirements: List[Dict[str, Any]],
    global_blocks: List[Dict[str, Any]],
    working_days: List[str],
    teaching_periods: List[Dict[str, Any]],
) -> FeasibilityResult:
    issues: List[Dict[str, Any]] = []
    warnings: List[Dict[str, Any]] = []

    slots_per_day = len(teaching_periods)
    total_weekly_slots = len(working_days) * slots_per_day

    # Map section_id -> blocked (day, period_code)
    section_blocked: Dict[int, set] = {s["id"]: set() for s in sections}
    for gb in global_blocks:
        for sid in gb.get("section_ids", []):
            if sid in section_blocked:
                for sl in gb.get("slots", []):
                    section_blocked[sid].add((sl["day"], sl["period_code"]))

    # 1. Section capacity & daily repetition check
    sec_req_periods: Dict[int, int] = {s["id"]: 0 for s in sections}
    fac_req_periods: Dict[int, int] = {fid: 0 for fid in faculty}

    for req in requirements:
        sid = req["section_id"]
        sub_id = req["subject_id"]
        sub = subjects.get(sub_id, {})
        wp = req["required_weekly_periods"]
        sec_req_periods[sid] = sec_req_periods.get(sid, 0) + wp

        for fid in req.get("assigned_faculty_ids", []):
            fac_req_periods[fid] = fac_req_periods.get(fid, 0) + wp

        # Daily repetition check
        if sub.get("prevent_daily_repeat", True) and not req.get("is_practical_block", False):
            if wp > len(working_days):
                sec_name = next((s["name"] for s in sections if s["id"] == sid), str(sid))
                issues.append({
                    "code": "DAILY_REPEAT_INFEASIBLE",
                    "message": (
                        f"Subject {sub.get('abbreviation', sub_id)} in section {sec_name} requires "
                        f"{wp} weekly lectures, which exceeds the {len(working_days)} available working days."
                    ),
                    "suggestion": "Reduce weekly lectures or allow daily repetition for this subject.",
                })

        # Room capacity check
        pref_room_id = req.get("preferred_room_id")
        if pref_room_id and pref_room_id in rooms:
            room = rooms[pref_room_id]
            sec_obj = next((s for s in sections if s["id"] == sid), None)
            if sec_obj and sec_obj.get("student_strength", 0) > room.get("capacity", 999):
                warnings.append({
                    "code": "ROOM_CAPACITY_WARNING",
                    "message": (
                        f"Section {sec_obj['name']} strength ({sec_obj['student_strength']}) exceeds "
                        f"preferred room {room['code']} capacity ({room['capacity']})."
                    ),
                })

    for s in sections:
        sid = s["id"]
        blocked_count = len(section_blocked.get(sid, set()))
        available_for_regular = total_weekly_slots - blocked_count
        needed = sec_req_periods.get(sid, 0)
        if needed > available_for_regular:
            issues.append({
                "code": "SECTION_CAPACITY_EXCEEDED",
                "message": (
                    f"Section {s['name']} requires {needed} regular periods, but only "
                    f"{available_for_regular} slots remain after {blocked_count} global/ITCA reservations."
                ),
                "suggestion": "Reduce required subject periods or adjust ITCA/common period blocks.",
            })

    # 2. Faculty workload & availability check
    for fid, fobj in faculty.items():
        needed = fac_req_periods.get(fid, 0)
        max_w = fobj.get("max_weekly_periods", 18)
        if needed > max_w:
            issues.append({
                "code": "FACULTY_WORKLOAD_EXCEEDED",
                "message": (
                    f"Faculty {fobj['name']} ({fobj['initials']}) is assigned {needed} weekly periods, "
                    f"exceeding their maximum weekly limit of {max_w}."
                ),
                "suggestion": "Reassign some sections to another eligible faculty or increase weekly workload limit.",
            })

        # Estimate max teachable slots given unavailable_slots and rest rule
        unavail = set((u["day"], u["period_code"]) for u in fobj.get("unavailable_slots", []))
        avail_count = total_weekly_slots - len(unavail)
        # Rough upper bound with rest=1: at most ceil(slots_per_day / 2) per day
        rest = fobj.get("min_rest_periods", 1)
        if rest >= 1:
            max_by_rest = len(working_days) * ((slots_per_day + 1) // 2)
            effective_cap = min(avail_count, max_by_rest, max_w)
        else:
            effective_cap = min(avail_count, max_w)

        if needed > effective_cap:
            issues.append({
                "code": "FACULTY_AVAILABILITY_INFEASIBLE",
                "message": (
                    f"Faculty {fobj['initials']} requires {needed} weekly periods, but configured "
                    f"availability and rest rules permit at most {effective_cap}."
                ),
                "suggestion": "Review teaching assignments or faculty availability.",
            })

    summary = {
        "total_sections": len(sections),
        "total_weekly_slots_per_section": total_weekly_slots,
        "total_required_periods": sum(sec_req_periods.values()),
        "total_available_slots": len(sections) * total_weekly_slots,
        "issues_count": len(issues),
        "warnings_count": len(warnings),
    }

    return FeasibilityResult(
        is_feasible=len(issues) == 0,
        issues=issues,
        warnings=warnings,
        summary=summary,
    )

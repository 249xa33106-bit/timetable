from typing import Dict, List, Any


def validate_schedule(
    events: List[Dict[str, Any]],
    sections: List[Dict[str, Any]],
    subjects: Dict[int, Dict[str, Any]],
    faculty: Dict[int, Dict[str, Any]],
    rooms: Dict[int, Dict[str, Any]],
    requirements: List[Dict[str, Any]],
    global_blocks: List[Dict[str, Any]],
    working_days: List[str],
    all_periods: List[Dict[str, Any]],
    lunch_break_satisfies_rest: bool = True,
    tea_break_satisfies_rest: bool = False,
) -> Dict[str, Any]:
    teaching_periods = [p for p in sorted(all_periods, key=lambda x: x["order_index"]) if not p.get("is_break", False)]
    pcode_to_idx = {p["code"]: i for i, p in enumerate(teaching_periods)}
    ordered_all = sorted(all_periods, key=lambda x: x["order_index"])

    rest_between = set()
    for i in range(len(teaching_periods) - 1):
        p1_order = teaching_periods[i]["order_index"]
        p2_order = teaching_periods[i + 1]["order_index"]
        between = [b for b in ordered_all if p1_order < b["order_index"] < p2_order and b.get("is_break", False)]
        for b in between:
            cu = b["code"].upper()
            if ("LUNCH" in cu and lunch_break_satisfies_rest) or ("TEA" in cu and tea_break_satisfies_rest):
                rest_between.add(i)

    violations: List[Dict[str, Any]] = []

    # Expand events into per-slot occupancy
    fac_slots: Dict[tuple, List[Dict[str, Any]]] = {}
    sec_slots: Dict[tuple, List[Dict[str, Any]]] = {}
    room_slots: Dict[tuple, List[Dict[str, Any]]] = {}

    # Track independent session boundaries for consecutive-class check
    fac_indep_slots: Dict[tuple, int] = {}  # (fid, day, p_idx) -> event_index

    for idx, ev in enumerate(events):
        day = ev["day"]
        pcode = ev["period_code"]
        span = ev.get("span_periods", 1)
        p_start = pcode_to_idx.get(pcode)
        if p_start is None:
            violations.append({
                "rule": "HC18",
                "type": "invalid_period",
                "message": f"Event on {day} uses unknown or break period {pcode}.",
            })
            continue

        for off in range(span):
            if p_start + off >= len(teaching_periods):
                violations.append({
                    "rule": "HC18",
                    "type": "out_of_bounds",
                    "message": f"Event on {day} starting at {pcode} with span {span} exceeds working hours.",
                })
                break
            cur_p = teaching_periods[p_start + off]["code"]
            for fid in ev.get("faculty_ids", []):
                fac_slots.setdefault((fid, day, cur_p), []).append(ev)
                if ev.get("category") != "itca" and (off == 0 or off == span - 1):
                    fac_indep_slots[(fid, day, p_start + off)] = idx
            for sid in ev.get("section_ids", []):
                sec_slots.setdefault((sid, day, cur_p), []).append(ev)
            for rid in ev.get("room_ids", []):
                room_slots.setdefault((rid, day, cur_p), []).append(ev)

    # HC01: Faculty overlaps
    faculty_overlaps = 0
    for (fid, day, pcode), evs in fac_slots.items():
        if len(evs) > 1:
            faculty_overlaps += 1
            finit = faculty.get(fid, {}).get("initials", str(fid))
            violations.append({
                "rule": "HC01",
                "type": "faculty_overlap",
                "message": f"Faculty {finit} has {len(evs)} overlapping classes on {day} {pcode}.",
                "day": day,
                "period_code": pcode,
                "faculty_id": fid,
            })

    # HC02: Consecutive independent faculty classes
    consecutive_faculty_classes = 0
    for fid, fobj in faculty.items():
        if fobj.get("min_rest_periods", 1) < 1:
            continue
        for day in working_days:
            for p_idx in range(len(teaching_periods) - 1):
                if p_idx in rest_between:
                    continue
                ev1 = fac_indep_slots.get((fid, day, p_idx))
                ev2 = fac_indep_slots.get((fid, day, p_idx + 1))
                if ev1 is not None and ev2 is not None and ev1 != ev2:
                    consecutive_faculty_classes += 1
                    violations.append({
                        "rule": "HC02",
                        "type": "consecutive_faculty_class",
                        "message": (
                            f"Faculty {fobj['initials']} has consecutive independent classes on {day} "
                            f"{teaching_periods[p_idx]['code']} and {teaching_periods[p_idx + 1]['code']}."
                        ),
                        "day": day,
                        "faculty_id": fid,
                    })

    # HC03: Section overlaps
    section_overlaps = 0
    for (sid, day, pcode), evs in sec_slots.items():
        if len(evs) > 1:
            section_overlaps += 1
            sname = next((s["name"] for s in sections if s["id"] == sid), str(sid))
            violations.append({
                "rule": "HC03",
                "type": "section_overlap",
                "message": f"Section {sname} has {len(evs)} overlapping classes on {day} {pcode}.",
                "day": day,
                "period_code": pcode,
                "section_id": sid,
            })

    # HC04 & HC05: Room / Lab overlaps
    room_overlaps = 0
    for (rid, day, pcode), evs in room_slots.items():
        if len(evs) > 1:
            room_overlaps += 1
            rcode = rooms.get(rid, {}).get("code", str(rid))
            violations.append({
                "rule": "HC04",
                "type": "room_overlap",
                "message": f"Room {rcode} has {len(evs)} overlapping bookings on {day} {pcode}.",
                "day": day,
                "period_code": pcode,
                "room_id": rid,
            })

    # HC06: Daily subject repetitions
    daily_repetitions = 0
    sec_day_subj: Dict[tuple, int] = {}
    for ev in events:
        sub_id = ev.get("subject_id")
        if not sub_id:
            continue
        sub = subjects.get(sub_id, {})
        if not sub.get("prevent_daily_repeat", True) or ev.get("category") == "practical":
            continue
        for sid in ev.get("section_ids", []):
            key = (sid, ev["day"], sub_id)
            sec_day_subj[key] = sec_day_subj.get(key, 0) + 1
            if sec_day_subj[key] == 2:
                daily_repetitions += 1
                sname = next((s["name"] for s in sections if s["id"] == sid), str(sid))
                violations.append({
                    "rule": "HC06",
                    "type": "daily_subject_repeat",
                    "message": f"Subject {sub.get('abbreviation', sub_id)} repeats on {ev['day']} for section {sname}.",
                    "day": ev["day"],
                    "section_id": sid,
                    "subject_id": sub_id,
                })

    # HC07: Missing mandatory periods
    missing_mandatory = 0
    for req in requirements:
        sid = req["section_id"]
        sub_id = req["subject_id"]
        needed = req["required_weekly_periods"]
        actual = sum(
            ev.get("span_periods", 1)
            for ev in events
            if not ev.get("is_additional", False)
            and ev.get("subject_id") == sub_id
            and sid in ev.get("section_ids", [])
        )
        if actual < needed:
            missing_mandatory += (needed - actual)
            sname = next((s["name"] for s in sections if s["id"] == sid), str(sid))
            sub_abbr = subjects.get(sub_id, {}).get("abbreviation", str(sub_id))
            violations.append({
                "rule": "HC07",
                "type": "missing_mandatory_periods",
                "message": f"Section {sname} is missing {needed - actual} mandatory period(s) for {sub_abbr}.",
                "section_id": sid,
                "subject_id": sub_id,
            })

    # Metrics
    total_possible_slots = len(sections) * len(working_days) * len(teaching_periods)
    filled_slots = len(sec_slots)
    additional_periods = sum(1 for ev in events if ev.get("is_additional", False))
    itca_events = sum(1 for ev in events if ev.get("category") == "itca")

    metrics = {
        "faculty_overlaps": faculty_overlaps,
        "consecutive_faculty_classes": consecutive_faculty_classes,
        "section_overlaps": section_overlaps,
        "room_overlaps": room_overlaps,
        "daily_subject_repetitions": daily_repetitions,
        "missing_mandatory_periods": missing_mandatory,
        "additional_periods_allocated": additional_periods,
        "remaining_empty_periods": max(0, total_possible_slots - filled_slots),
        "slot_utilization_percent": round((filled_slots / total_possible_slots) * 100, 1) if total_possible_slots else 0.0,
        "itca_sessions_scheduled": itca_events,
    }

    return {
        "is_valid": len(violations) == 0,
        "total_violations": len(violations),
        "violations": violations,
        "metrics": metrics,
    }

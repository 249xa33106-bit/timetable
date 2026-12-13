import time
import random
from typing import Dict, List, Any, Optional, Callable
from ortools.sat.python import cp_model


def solve_timetable(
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
    locked_events: Optional[List[Dict[str, Any]]] = None,
    time_limit_seconds: float = 30.0,
    random_seed: int = 42,
    is_cancelled: Optional[Callable[[], bool]] = None,
) -> Dict[str, Any]:
    start_time = time.time()
    rng = random.Random(random_seed)

    teaching_periods = [p for p in sorted(all_periods, key=lambda x: x["order_index"]) if not p.get("is_break", False)]
    day_to_idx = {d: i for i, d in enumerate(working_days)}
    pcode_to_idx = {p["code"]: i for i, p in enumerate(teaching_periods)}
    D = len(working_days)
    P = len(teaching_periods)

    # Determine which adjacent teaching period pairs (p, p+1) have a resting break between them
    rest_between = set()
    ordered_all = sorted(all_periods, key=lambda x: x["order_index"])
    for i in range(P - 1):
        p1_order = teaching_periods[i]["order_index"]
        p2_order = teaching_periods[i + 1]["order_index"]
        between = [b for b in ordered_all if p1_order < b["order_index"] < p2_order and b.get("is_break", False)]
        for b in between:
            code_upper = b["code"].upper()
            if "LUNCH" in code_upper and lunch_break_satisfies_rest:
                rest_between.add(i)
            elif "TEA" in code_upper and tea_break_satisfies_rest:
                rest_between.add(i)

    # Determine which practical blocks would cross a break (e.g. Lunch)
    def crosses_break(p_start_idx: int, duration: int) -> bool:
        if p_start_idx + duration > P:
            return True
        o_start = teaching_periods[p_start_idx]["order_index"]
        o_end = teaching_periods[p_start_idx + duration - 1]["order_index"]
        for b in ordered_all:
            if o_start < b["order_index"] < o_end and b.get("is_break", False):
                if "LUNCH" in b["code"].upper():
                    return True
        return False

    model = cp_model.CpModel()

    # Track fixed occupancy from global_blocks and locked_events
    # sec_occ[(sid, d, p)] -> list of boolVars or 1
    sec_occ: Dict[tuple, List[Any]] = {}
    fac_occ: Dict[tuple, List[Any]] = {}  # all faculty occupancy (for overlap HC01)
    fac_indep_occ: Dict[tuple, List[Any]] = {}  # independent session starts/slots for rest HC02
    room_occ: Dict[tuple, List[Any]] = {}

    def add_occ(mapping: dict, key: tuple, var: Any):
        mapping.setdefault(key, []).append(var)

    fixed_events_output: List[Dict[str, Any]] = []

    # 1. Place Global Blocks (ITCA, Combined, Parallel, Common Reserved, Electives)
    for gb in global_blocks:
        gb_secs = gb.get("section_ids", [])
        gb_facs = gb.get("faculty_ids", [])
        gb_rooms = gb.get("room_ids", [])
        for sl in gb.get("slots", []):
            d_idx = day_to_idx.get(sl["day"])
            p_idx = pcode_to_idx.get(sl["period_code"])
            if d_idx is None or p_idx is None:
                continue
            for sid in gb_secs:
                add_occ(sec_occ, (sid, d_idx, p_idx), 1)
            for fid in gb_facs:
                add_occ(fac_occ, (fid, d_idx, p_idx), 1)
                add_occ(fac_indep_occ, (fid, d_idx, p_idx), 1)
            for rid in gb_rooms:
                add_occ(room_occ, (rid, d_idx, p_idx), 1)

            fixed_events_output.append({
                "day": sl["day"],
                "period_code": sl["period_code"],
                "span_periods": 1,
                "subject_id": None,
                "category": gb.get("category", "activity"),
                "is_additional": False,
                "is_locked": gb.get("is_locked", True),
                "is_combined": gb.get("mode") == "combined",
                "notes": gb.get("title", "Common Block"),
                "section_ids": gb_secs,
                "faculty_ids": gb_facs,
                "room_ids": gb_rooms,
            })

    # 2. Place Locked Events (if any)
    if locked_events:
        for le in locked_events:
            d_idx = day_to_idx.get(le["day"])
            p_idx = pcode_to_idx.get(le["period_code"])
            if d_idx is None or p_idx is None:
                continue
            span = le.get("span_periods", 1)
            for offset in range(span):
                if p_idx + offset >= P:
                    continue
                for sid in le.get("section_ids", []):
                    add_occ(sec_occ, (sid, d_idx, p_idx + offset), 1)
                for fid in le.get("faculty_ids", []):
                    add_occ(fac_occ, (fid, d_idx, p_idx + offset), 1)
                    if offset == 0:
                        add_occ(fac_indep_occ, (fid, d_idx, p_idx + offset), 1)
                for rid in le.get("room_ids", []):
                    add_occ(room_occ, (rid, d_idx, p_idx + offset), 1)
            fixed_events_output.append(le)

    # 3. Decision Variables for Section Subject Requirements
    req_vars = []  # store metadata to extract solution
    objective_terms = []

    for req in requirements:
        req_id = req["id"]
        sid = req["section_id"]
        sub_id = req["subject_id"]
        sub = subjects.get(sub_id, {})
        wp = req["required_weekly_periods"]
        max_add = req.get("max_additional_periods", 0) if sub.get("allow_additional_periods", True) else 0
        fac_ids = req.get("assigned_faculty_ids", [])
        room_id = req.get("preferred_room_id")
        is_prac = req.get("is_practical_block", False)
        dur = req.get("block_duration", 1) if is_prac else 1

        if is_prac and dur > 1:
            num_blocks = wp // dur
            block_starts = {}
            for d in range(D):
                for p in range(P):
                    if crosses_break(p, dur):
                        continue
                    # Check if any slot in [p, p+dur) is already fixed-occupied
                    conflict = False
                    for off in range(dur):
                        if any(isinstance(v, int) and v == 1 for v in sec_occ.get((sid, d, p + off), [])):
                            conflict = True
                        for fid in fac_ids:
                            if any(isinstance(v, int) and v == 1 for v in fac_occ.get((fid, d, p + off), [])):
                                conflict = True
                            # Faculty unavailable slots
                            fobj = faculty.get(fid, {})
                            if any(u["day"] == working_days[d] and u["period_code"] == teaching_periods[p + off]["code"]
                                   for u in fobj.get("unavailable_slots", [])):
                                conflict = True
                        if room_id and any(isinstance(v, int) and v == 1 for v in room_occ.get((room_id, d, p + off), [])):
                            conflict = True
                    if conflict:
                        continue

                    bv = model.NewBoolVar(f"prac_{req_id}_{d}_{p}")
                    block_starts[(d, p)] = bv
                    for off in range(dur):
                        add_occ(sec_occ, (sid, d, p + off), bv)
                        for fid in fac_ids:
                            add_occ(fac_occ, (fid, d, p + off), bv)
                        if room_id:
                            add_occ(room_occ, (room_id, d, p + off), bv)
                    # For rest constraint: mark the start and end of the block as independent boundaries
                    for fid in fac_ids:
                        add_occ(fac_indep_occ, (fid, d, p), bv)
                        if dur > 1:
                            add_occ(fac_indep_occ, (fid, d, p + dur - 1), bv)

            model.Add(sum(block_starts.values()) == num_blocks)
            req_vars.append({"type": "practical", "req": req, "vars": block_starts, "dur": dur})

            # Handle remainder periods (e.g. Hours=3, Breakup=2, 2nd Breakup=1 -> 1x2P + 1x1P)
            remainder = wp % dur
            if remainder > 0:
                rem_vars = {}
                for d in range(D):
                    for p in range(P):
                        if any(isinstance(v, int) and v == 1 for v in sec_occ.get((sid, d, p), [])):
                            continue
                        if any(isinstance(v, int) and v == 1 for v in fac_occ.get((fid, d, p), []) for fid in fac_ids):
                            continue
                        rv = model.NewBoolVar(f"rem_{req_id}_{d}_{p}")
                        rem_vars[(d, p)] = rv
                        add_occ(sec_occ, (sid, d, p), rv)
                        for fid in fac_ids:
                            add_occ(fac_occ, (fid, d, p), rv)
                            add_occ(fac_indep_occ, (fid, d, p), rv)
                        if room_id:
                            add_occ(room_occ, (room_id, d, p), rv)
                model.Add(sum(rem_vars.values()) == remainder)
                req_vars.append({"type": "regular", "req": req, "mand_vars": rem_vars, "add_vars": {}})

        else:
            mand_vars = {}
            add_vars = {}
            for d in range(D):
                day_vars = []
                for p in range(P):
                    # Check fixed conflicts
                    if any(isinstance(v, int) and v == 1 for v in sec_occ.get((sid, d, p), [])):
                        continue
                    fac_conflict = False
                    for fid in fac_ids:
                        if any(isinstance(v, int) and v == 1 for v in fac_occ.get((fid, d, p), [])):
                            fac_conflict = True
                        fobj = faculty.get(fid, {})
                        if any(u["day"] == working_days[d] and u["period_code"] == teaching_periods[p]["code"]
                               for u in fobj.get("unavailable_slots", [])):
                            fac_conflict = True
                    if fac_conflict:
                        continue
                    if room_id and any(isinstance(v, int) and v == 1 for v in room_occ.get((room_id, d, p), [])):
                        continue

                    mv = model.NewBoolVar(f"mand_{req_id}_{d}_{p}")
                    mand_vars[(d, p)] = mv
                    day_vars.append(mv)
                    add_occ(sec_occ, (sid, d, p), mv)
                    for fid in fac_ids:
                        add_occ(fac_occ, (fid, d, p), mv)
                        add_occ(fac_indep_occ, (fid, d, p), mv)
                    if room_id:
                        add_occ(room_occ, (room_id, d, p), mv)

                    if max_add > 0:
                        av = model.NewBoolVar(f"add_{req_id}_{d}_{p}")
                        add_vars[(d, p)] = av
                        day_vars.append(av)
                        add_occ(sec_occ, (sid, d, p), av)
                        for fid in fac_ids:
                            add_occ(fac_occ, (fid, d, p), av)
                            add_occ(fac_indep_occ, (fid, d, p), av)
                        if room_id:
                            add_occ(room_occ, (room_id, d, p), av)
                        # Weight additional slots with deterministic random tie-breaker
                        objective_terms.append(av * (100 + rng.randint(0, 20)))

                # HC06: Zero unauthorized daily subject repetitions
                if sub.get("prevent_daily_repeat", True) and day_vars:
                    model.Add(sum(day_vars) <= 1)

            model.Add(sum(mand_vars.values()) == wp)
            # Prevent same subject from being at the exact same period on all days
            if wp >= 2:
                max_same_slot = min(2, wp - 1) if wp >= 3 else 1
                for p in range(P):
                    slot_vars = [mand_vars[(d, p)] for d in range(D) if (d, p) in mand_vars]
                    if len(slot_vars) > max_same_slot:
                        model.Add(sum(slot_vars) <= max_same_slot)
            if max_add > 0 and add_vars:
                model.Add(sum(add_vars.values()) <= max_add)

            req_vars.append({"type": "regular", "req": req, "mand_vars": mand_vars, "add_vars": add_vars})

    # 4. Enforce Global Hard Constraints
    # HC03: Zero section overlaps
    for (sid, d, p), vars_list in sec_occ.items():
        if len(vars_list) > 1:
            model.Add(sum(vars_list) <= 1)

    # HC01: Zero faculty overlaps
    for (fid, d, p), vars_list in fac_occ.items():
        if len(vars_list) > 1:
            model.Add(sum(vars_list) <= 1)

    # HC04 & HC05: Zero room/lab overlaps
    for (rid, d, p), vars_list in room_occ.items():
        if len(vars_list) > 1:
            model.Add(sum(vars_list) <= 1)

    # HC02: Zero consecutive independent faculty classes
    for fid, fobj in faculty.items():
        rest = fobj.get("min_rest_periods", 1)
        if rest >= 1:
            for d in range(D):
                for p in range(P - 1):
                    if p in rest_between:
                        continue
                    v1 = fac_indep_occ.get((fid, d, p), [])
                    v2 = fac_indep_occ.get((fid, d, p + 1), [])
                    if v1 and v2:
                        # Deduplicate so a multi-period practical block is not constrained against itself
                        unique_vars = list({id(v): v for v in (v1 + v2)}.values())
                        model.Add(sum(unique_vars) <= 1)

        # HC09: Respect maximum faculty daily & weekly workload
        max_daily = fobj.get("max_daily_periods", 4)
        max_weekly = fobj.get("max_weekly_periods", 18)
        weekly_vars = []
        for d in range(D):
            daily_vars = []
            for p in range(P):
                daily_vars.extend(fac_occ.get((fid, d, p), []))
            if daily_vars:
                model.Add(sum(daily_vars) <= max_daily)
                weekly_vars.extend(daily_vars)
        if weekly_vars:
            model.Add(sum(weekly_vars) <= max_weekly)

    if objective_terms:
        model.Maximize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = time_limit_seconds
    solver.parameters.random_seed = random_seed
    solver.parameters.num_search_workers = 1
    solver.parameters.stop_after_first_solution = True

    status = solver.Solve(model)
    elapsed = round(time.time() - start_time, 3)

    if is_cancelled and is_cancelled():
        return {
            "status": "cancelled",
            "solver_status": "CANCELLED",
            "elapsed_seconds": elapsed,
            "optimization_score": 0.0,
            "events": [],
        }

    status_name = solver.StatusName(status)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return {
            "status": "infeasible" if status == cp_model.INFEASIBLE else "failed",
            "solver_status": status_name,
            "elapsed_seconds": elapsed,
            "optimization_score": 0.0,
            "events": [],
        }

    # Extract scheduled events
    events = list(fixed_events_output)
    for item in req_vars:
        req = item["req"]
        sub = subjects.get(req["subject_id"], {})
        cat = sub.get("category", "theory")
        fac_ids = req.get("assigned_faculty_ids", [])
        room_ids = [req["preferred_room_id"]] if req.get("preferred_room_id") else []

        if item["type"] == "practical":
            for (d, p), bv in item["vars"].items():
                if solver.Value(bv) == 1:
                    events.append({
                        "day": working_days[d],
                        "period_code": teaching_periods[p]["code"],
                        "span_periods": item["dur"],
                        "subject_id": req["subject_id"],
                        "category": "practical",
                        "is_additional": False,
                        "is_locked": False,
                        "is_combined": False,
                        "notes": "",
                        "section_ids": [req["section_id"]],
                        "faculty_ids": fac_ids,
                        "room_ids": room_ids,
                    })
        else:
            for (d, p), mv in item["mand_vars"].items():
                if solver.Value(mv) == 1:
                    events.append({
                        "day": working_days[d],
                        "period_code": teaching_periods[p]["code"],
                        "span_periods": 1,
                        "subject_id": req["subject_id"],
                        "category": cat,
                        "is_additional": False,
                        "is_locked": False,
                        "is_combined": False,
                        "notes": "",
                        "section_ids": [req["section_id"]],
                        "faculty_ids": fac_ids,
                        "room_ids": room_ids,
                    })
            for (d, p), av in item["add_vars"].items():
                if solver.Value(av) == 1:
                    events.append({
                        "day": working_days[d],
                        "period_code": teaching_periods[p]["code"],
                        "span_periods": 1,
                        "subject_id": req["subject_id"],
                        "category": cat,
                        "is_additional": True,
                        "is_locked": False,
                        "is_combined": False,
                        "notes": "Additional Slot",
                        "section_ids": [req["section_id"]],
                        "faculty_ids": fac_ids,
                        "room_ids": room_ids,
                    })

    return {
        "status": "completed",
        "solver_status": status_name,
        "elapsed_seconds": elapsed,
        "optimization_score": round(solver.ObjectiveValue(), 2) if objective_terms else 100.0,
        "events": events,
    }

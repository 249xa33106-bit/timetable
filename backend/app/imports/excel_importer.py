import io
import re
from typing import Dict, List, Any, Tuple
import openpyxl


def suggest_abbreviation(name: str) -> str:
    clean = re.sub(r"[^A-Za-z0-9\s-]", "", name).strip()
    if len(clean) <= 6:
        return clean.upper()
    words = [w for w in clean.split() if w.lower() not in {"of", "and", "for", "the", "in", "to", "&"}]
    if not words:
        return clean[:6].upper()
    abbr = "".join(w[0].upper() for w in words[:4])
    if "lab" in name.lower() or "practical" in name.lower():
        if not abbr.endswith("(P)"):
            abbr = f"{abbr}(P)"
    return abbr


def interpret_breakup(total_hours: int, primary: int, secondary: int) -> Tuple[bool, List[int], str]:
    if total_hours <= 0 or primary <= 0 or secondary < 0:
        return False, [], "Hours and primary breakup must be positive."
    rem = total_hours - secondary
    if rem < 0 or rem % primary != 0:
        return False, [], f"Inconsistent breakup: ({total_hours} - {secondary}) is not divisible by {primary}."
    count = rem // primary
    blocks = [primary] * count + ([secondary] if secondary > 0 else [])
    return True, blocks, " + ".join(str(b) for b in blocks)


def parse_institutional_workbook(file_bytes: bytes) -> Dict[str, Any]:
    wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
    sections_found: List[Dict[str, Any]] = []
    subjects_map: Dict[str, Dict[str, Any]] = {}
    faculty_map: Dict[str, Dict[str, Any]] = {}
    requirements: List[Dict[str, Any]] = []
    warnings: List[str] = []
    missing_faculty: List[Dict[str, Any]] = []

    for sheet_name in wb.sheetnames:
        sname_clean = sheet_name.strip()
        if sname_clean.lower() in {"indivuuidal", "indivuidual", "individual", "faculty subjects"}:
            continue

        ws = wb[sheet_name]
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            continue

        # Find header row containing "Code" and "Name of Subject"
        header_idx = None
        for idx, r in enumerate(rows[:10]):
            row_strs = [str(c).strip().lower() if c is not None else "" for c in r]
            if any("code" in s for s in row_strs) and any("subject" in s for s in row_strs):
                header_idx = idx
                break
        if header_idx is None:
            continue

        # Derive section name from sheet name (e.g., CSMA -> CSM-A)
        sec_label = sname_clean
        if len(sname_clean) >= 4 and "-" not in sname_clean:
            sec_label = f"{sname_clean[:-1]}-{sname_clean[-1]}"

        sec_sem = 6
        sec_branch = sname_clean[:-1] if len(sname_clean) >= 4 else "CSM"
        sec_reqs = []

        for r in rows[header_idx + 1 :]:
            if not r or r[0] is None or r[1] is None:
                continue
            code_raw = str(r[0]).strip()
            if not re.match(r"^\d+", code_raw):
                continue

            subj_name = str(r[1]).strip()
            hours = int(r[2]) if len(r) > 2 and r[2] is not None else 3
            b1 = int(r[3]) if len(r) > 3 and r[3] is not None else 1
            b2 = int(r[4]) if len(r) > 4 and r[4] is not None else 0

            # Decode branch/semester from 5-digit code like 33601
            if len(code_raw) >= 3 and code_raw[2].isdigit():
                sec_sem = int(code_raw[2])

            ok, blocks, breakup_desc = interpret_breakup(hours, b1, b2)
            if not ok:
                warnings.append(f"{sec_label} | {code_raw} {subj_name}: {breakup_desc}")

            fac_code = str(r[6]).strip() if len(r) > 6 and r[6] is not None else ""
            fac_name = str(r[7]).strip() if len(r) > 7 and r[7] is not None else ""
            fac_init = str(r[8]).strip() if len(r) > 8 and r[8] is not None else ""

            is_practical = b1 >= 2 or "lab" in subj_name.lower() or "practical" in subj_name.lower()
            if code_raw not in subjects_map:
                subjects_map[code_raw] = {
                    "code": code_raw,
                    "name": subj_name,
                    "abbreviation": suggest_abbreviation(subj_name),
                    "category": "practical" if is_practical else ("elective" if subj_name.upper().startswith("OE") else "theory"),
                    "default_weekly_periods": hours,
                    "practical_duration": b1 if is_practical else 1,
                }

            if fac_code:
                if fac_code not in faculty_map:
                    faculty_map[fac_code] = {
                        "employee_id": fac_code,
                        "name": fac_name or f"Faculty {fac_code}",
                        "initials": fac_init or fac_code,
                    }
            else:
                missing_faculty.append({"section": sec_label, "subject_code": code_raw, "subject_name": subj_name, "hours": hours})

            sec_reqs.append({
                "section_name": sec_label,
                "subject_code": code_raw,
                "subject_name": subj_name,
                "hours": hours,
                "breakup_1": b1,
                "breakup_2": b2,
                "breakup_desc": breakup_desc,
                "blocks": blocks,
                "faculty_code": fac_code,
                "faculty_initials": fac_init,
            })

        if sec_reqs:
            sections_found.append({
                "name": sec_label,
                "branch_code": sec_branch,
                "semester_number": sec_sem,
                "year_of_study": (sec_sem + 1) // 2,
                "total_hours": sum(x["hours"] for x in sec_reqs),
            })
            requirements.extend(sec_reqs)

    return {
        "sections": sections_found,
        "subjects": list(subjects_map.values()),
        "faculty": list(faculty_map.values()),
        "requirements": requirements,
        "missing_faculty": missing_faculty,
        "warnings": warnings,
        "summary": {
            "sections_count": len(sections_found),
            "subjects_count": len(subjects_map),
            "faculty_count": len(faculty_map),
            "requirements_count": len(requirements),
            "total_section_periods": sum(r["hours"] for r in requirements),
        },
    }

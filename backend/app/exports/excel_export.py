import io
from typing import Dict, List, Any
import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side


def generate_college_workbook(
    sections: List[Dict[str, Any]],
    working_days: List[str],
    all_periods: List[Dict[str, Any]],
    events: List[Dict[str, Any]],
    subjects: Dict[int, Dict[str, Any]],
    faculty: Dict[int, Dict[str, Any]],
) -> bytes:
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    teaching_cols = [p for p in sorted(all_periods, key=lambda x: x["order_index"]) if not p.get("is_break")]
    thin = Side(border_style="thin", color="333333")
    border = Border(top=thin, left=thin, right=thin, bottom=thin)
    header_fill = PatternFill("solid", fgColor="EFEFEF")

    for sec in sections:
        ws = wb.create_sheet(title=sec["name"][:31])
        ws.append([f"CHRONORA Timetable - {sec['name']}"])
        ws["A1"].font = Font(bold=True, size=13)
        headers = ["Day"] + [f"{p['code']} ({p['start_time']}-{p['end_time']})" for p in teaching_cols]
        ws.append(headers)
        for col_idx in range(1, len(headers) + 1):
            c = ws.cell(row=2, column=col_idx)
            c.font = Font(bold=True)
            c.fill = header_fill
            c.alignment = Alignment(horizontal="center", vertical="center")
            c.border = border

        sec_events = [ev for ev in events if sec["id"] in ev.get("section_ids", [])]
        ev_map = {}
        for ev in sec_events:
            p_start = next((i for i, p in enumerate(teaching_cols) if p["code"] == ev["period_code"]), None)
            if p_start is not None:
                for off in range(ev.get("span_periods", 1)):
                    if p_start + off < len(teaching_cols):
                        ev_map[(ev["day"], teaching_cols[p_start + off]["code"])] = ev

        for r_idx, day in enumerate(working_days, start=3):
            ws.cell(row=r_idx, column=1, value=day).font = Font(bold=True)
            ws.cell(row=r_idx, column=1).border = border
            for c_idx, p in enumerate(teaching_cols, start=2):
                ev = ev_map.get((day, p["code"]))
                cell = ws.cell(row=r_idx, column=c_idx)
                cell.border = border
                cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
                if ev:
                    sub = subjects.get(ev.get("subject_id"), {})
                    abbr = sub.get("abbreviation") or ev.get("notes") or ev.get("category", "").upper()
                    finits = "/".join(faculty[fid]["initials"] for fid in ev.get("faculty_ids", []) if fid in faculty)
                    cell.value = f"{abbr}\n({finits})" if finits else abbr
                else:
                    cell.value = "-"

        for col in ws.columns:
            ws.column_dimensions[col[0].column_letter].width = 18

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def generate_import_template(entity: str) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = entity.capitalize()
    templates = {
        "departments": ["code", "name", "hod_name"],
        "branches": ["department_code", "code", "name", "regulation"],
        "sections": ["branch_code", "year_of_study", "semester_number", "name", "student_strength"],
        "subjects": ["code", "name", "abbreviation", "category", "credits", "default_weekly_periods"],
        "faculty": ["employee_id", "name", "initials", "department_code", "max_daily_periods", "max_weekly_periods"],
        "rooms": ["code", "name", "room_type", "capacity", "department_code"],
    }
    cols = templates.get(entity, ["code", "name"])
    ws.append(cols)
    for idx in range(1, len(cols) + 1):
        ws.cell(row=1, column=idx).font = Font(bold=True)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()

import io
from typing import Dict, List, Any
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle


def _to_12h(t: str) -> str:
    try:
        h_str, m_str = t.split(":")
        h = int(h_str)
        h12 = 12 if h % 12 == 0 else h % 12
        return f"{h12:02d}:{m_str}"
    except Exception:
        return t


def generate_section_pdf(
    institution_name: str,
    department_name: str,
    academic_year: str,
    semester_type: str,
    effective_date: str,
    section_name: str,
    branch_name: str,
    lecture_hall: str,
    revision_number: int,
    working_days: List[str],
    all_periods: List[Dict[str, Any]],
    events: List[Dict[str, Any]],
    subjects: Dict[int, Dict[str, Any]],
    faculty: Dict[int, Dict[str, Any]],
) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=10 * mm,
        bottomMargin=10 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("Title", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=12, alignment=1, spaceAfter=2)
    sub_style = ParagraphStyle("Sub", parent=styles["Normal"], fontName="Helvetica", fontSize=9, alignment=1, spaceAfter=4)
    cell_style = ParagraphStyle("Cell", parent=styles["Normal"], fontName="Helvetica", fontSize=8, alignment=1, leading=10)
    note_style = ParagraphStyle("Note", parent=styles["Normal"], fontName="Helvetica", fontSize=8, spaceBefore=4, spaceAfter=4)

    elements = []
    elements.append(Paragraph(institution_name.upper(), title_style))
    elements.append(Paragraph(f"DEPARTMENT OF {department_name.upper()}", sub_style))
    elements.append(Paragraph(
        f"<b>Academic Year:</b> {academic_year} ({semester_type} Sem) &nbsp;|&nbsp; "
        f"<b>Class/Section:</b> {section_name} ({branch_name}) &nbsp;|&nbsp; "
        f"<b>Lecture Hall:</b> {lecture_hall} &nbsp;|&nbsp; "
        f"<b>w.e.f:</b> {effective_date or '___________'} &nbsp;|&nbsp; "
        f"<b>Rev:</b> {revision_number}",
        sub_style,
    ))
    elements.append(Spacer(1, 3 * mm))

    # Build grid columns: Day + teaching periods + Lunch Break (exclude Tea Break column, show as note)
    cols = [p for p in sorted(all_periods, key=lambda x: x["order_index"]) if "TEA" not in p["code"].upper()]
    header = ["Day / Time"] + [f"{p['code']}\n{_to_12h(p['start_time'])}-{_to_12h(p['end_time'])}" if not p.get("is_break") else "LUNCH\nBREAK" for p in cols]

    # Map (day, period_code) -> event
    ev_map = {}
    for ev in events:
        ev_map[(ev["day"], ev["period_code"])] = ev

    table_data = [header]
    span_commands = []

    for r_idx, day in enumerate(working_days, start=1):
        row = [day[:3].upper()]
        skip_until = -1
        for c_idx, p in enumerate(cols, start=1):
            if c_idx <= skip_until:
                row.append("")
                continue
            if p.get("is_break"):
                row.append("LUNCH" if r_idx == 1 else "")
                continue
            ev = ev_map.get((day, p["code"]))
            if not ev:
                row.append("-")
                continue
            span = ev.get("span_periods", 1)
            sub = subjects.get(ev.get("subject_id"), {})
            abbr = sub.get("abbreviation") or ev.get("notes") or ev.get("category", "").upper()
            fac_inits = "/".join(faculty[fid]["initials"] for fid in ev.get("faculty_ids", []) if fid in faculty)
            text = f"<b>{abbr}</b>" + (f"<br/>({fac_inits})" if fac_inits else "")
            row.append(Paragraph(text, cell_style))
            if span > 1:
                # Merge across teaching periods (stop before lunch if needed)
                end_c = min(c_idx + span - 1, len(cols))
                span_commands.append(("SPAN", (c_idx, r_idx), (end_c, r_idx)))
                skip_until = end_c
        table_data.append(row)

    # Merge lunch column vertically
    lunch_col_idx = next((i + 1 for i, p in enumerate(cols) if p.get("is_break")), None)
    if lunch_col_idx is not None:
        span_commands.append(("SPAN", (lunch_col_idx, 1), (lunch_col_idx, len(working_days))))

    col_widths = [22 * mm] + [((273 - 22) / len(cols)) * mm for _ in cols]
    t = Table(table_data, colWidths=col_widths, repeatRows=1)
    style_cmds = [
        ("GRID", (0, 0), (-1, -1), 0.75, colors.black),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 8),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("BACKGROUND", (0, 0), (-1, 0), colors.Color(0.93, 0.93, 0.93)),
        ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
    ] + span_commands
    t.setStyle(TableStyle(style_cmds))
    elements.append(t)

    elements.append(Paragraph("<b>Note:</b> Tea Break: 10:50 AM – 11:10 AM. All timings are strictly followed.", note_style))

    # Legends
    used_sub_ids = {ev.get("subject_id") for ev in events if ev.get("subject_id")}
    used_fac_ids = {fid for ev in events for fid in ev.get("faculty_ids", [])}
    sub_legend = ", ".join(f"<b>{subjects[sid]['abbreviation']}</b>: {subjects[sid]['name']}" for sid in used_sub_ids if sid in subjects)
    fac_legend = ", ".join(f"<b>{faculty[fid]['initials']}</b>: {faculty[fid]['name']}" for fid in used_fac_ids if fid in faculty)
    if sub_legend:
        elements.append(Paragraph(f"<b>Subjects:</b> {sub_legend}", note_style))
    if fac_legend:
        elements.append(Paragraph(f"<b>Faculty:</b> {fac_legend}", note_style))

    elements.append(Spacer(1, 8 * mm))
    sig_table = Table(
        [["Prepared By: ___________________", "Verified By (HOD): ___________________", "Approved By (Principal): ___________________"]],
        colWidths=[90 * mm, 90 * mm, 90 * mm],
    )
    sig_table.setStyle(TableStyle([("FONTNAME", (0, 0), (-1, -1), "Helvetica-Bold"), ("FONTSIZE", (0, 0), (-1, -1), 9)]))
    elements.append(sig_table)

    doc.build(elements)
    return buffer.getvalue()


def generate_faculty_pdf(
    institution_name: str,
    faculty_member: Dict[str, Any],
    workload_label: str,
    subject_allocations_line: str,
    working_days: List[str],
    all_periods: List[Dict[str, Any]],
    events: List[Dict[str, Any]],
    sections: Dict[int, Dict[str, Any]],
    subjects: Dict[int, Dict[str, Any]],
) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=10 * mm,
        bottomMargin=10 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("Title", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=11, alignment=1, spaceAfter=3)
    cell_style = ParagraphStyle("Cell", parent=styles["Normal"], fontName="Helvetica", fontSize=8, alignment=1, leading=10)
    left_style = ParagraphStyle("Left", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=9, alignment=0)
    center_style = ParagraphStyle("Center", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=9, alignment=1)
    right_style = ParagraphStyle("Right", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=9, alignment=2)

    elements = []
    elements.append(Paragraph(institution_name.upper(), title_style))

    # Row 1: Serial. Name (Initials) | Designation | WL:...
    serial = faculty_member.get("serial_number", 1)
    desig = faculty_member.get("designation", "Assistant Professor")
    hdr_table = Table(
        [[
            Paragraph(f"{serial}. {faculty_member['name']} ({faculty_member['initials']})", left_style),
            Paragraph(desig, center_style),
            Paragraph(workload_label, right_style),
        ]],
        colWidths=[110 * mm, 80 * mm, 83 * mm],
    )
    hdr_table.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.75, colors.black), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    elements.append(hdr_table)

    # Row 2: Subject allocations spanning full width
    subj_table = Table([[Paragraph(f"<b>Subject:</b> {subject_allocations_line}", left_style)]], colWidths=[273 * mm])
    subj_table.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.75, colors.black)]))
    elements.append(subj_table)

    cols = [p for p in sorted(all_periods, key=lambda x: x["order_index"]) if "TEA" not in p["code"].upper()]
    header = ["Day / Time"] + [f"{p['code']}\n{_to_12h(p['start_time'])}-{_to_12h(p['end_time'])}" if not p.get("is_break") else "LUNCH" for p in cols]

    ev_map = {(ev["day"], ev["period_code"]): ev for ev in events}
    table_data = [header]
    span_commands = []

    for r_idx, day in enumerate(working_days, start=1):
        row = [day[:3].upper()]
        skip_until = -1
        for c_idx, p in enumerate(cols, start=1):
            if c_idx <= skip_until:
                row.append("")
                continue
            if p.get("is_break"):
                row.append("LUNCH" if r_idx == 1 else "")
                continue
            ev = ev_map.get((day, p["code"]))
            if not ev:
                row.append("")  # Keep free periods blank in official exports
                continue
            span = ev.get("span_periods", 1)
            sec_labels = ",".join(
                f"{sections[sid]['semester_number']}{sections[sid]['name']}"
                for sid in ev.get("section_ids", []) if sid in sections
            )
            sub = subjects.get(ev.get("subject_id"), {})
            abbr = sub.get("abbreviation") or ev.get("notes") or ev.get("category", "").upper()
            label = f"<b>{sec_labels}-{abbr}</b>" if sec_labels else f"<b>{abbr}</b>"
            row.append(Paragraph(label, cell_style))
            if span > 1:
                end_c = min(c_idx + span - 1, len(cols))
                span_commands.append(("SPAN", (c_idx, r_idx), (end_c, r_idx)))
                skip_until = end_c
        table_data.append(row)

    lunch_col_idx = next((i + 1 for i, p in enumerate(cols) if p.get("is_break")), None)
    if lunch_col_idx is not None:
        span_commands.append(("SPAN", (lunch_col_idx, 1), (lunch_col_idx, len(working_days))))

    col_widths = [22 * mm] + [((273 - 22) / len(cols)) * mm for _ in cols]
    t = Table(table_data, colWidths=col_widths, repeatRows=1)
    style_cmds = [
        ("GRID", (0, 0), (-1, -1), 0.75, colors.black),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 8),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("BACKGROUND", (0, 0), (-1, 0), colors.Color(0.93, 0.93, 0.93)),
        ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
    ] + span_commands
    t.setStyle(TableStyle(style_cmds))
    elements.append(t)

    doc.build(elements)
    return buffer.getvalue()

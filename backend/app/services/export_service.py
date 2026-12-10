from datetime import datetime
from decimal import Decimal
from io import BytesIO
from typing import List, Optional

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models import GoldEntry
from app.schemas.schemas import TurnoverReportOut

GOLD_HEX = "B8860B"
CHARCOAL_HEX = "1F242D"
LIGHT_HEADER_HEX = "F7F3E8"
BORDER_HEX = "D9D4C7"

THIN_SIDE = Side(border_style="thin", color=BORDER_HEX)
CELL_BORDER = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)


def _format_money_pdf(val: Decimal) -> str:
    return f"Rs. {Decimal(val):,.2f}"


def _format_weight(val: Decimal) -> str:
    return f"{Decimal(val):.3f}"


def generate_history_excel(
    entries: List[GoldEntry],
    company_name: str = "MANNA",
    subtitle: str = "Gold Processing & Record Management System",
    filter_summary: Optional[str] = None,
) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Gold Entry History"

    # Title rows
    ws.merge_cells("A1:I1")
    ws["A1"] = f"{company_name} — ({subtitle})"
    ws["A1"].font = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
    ws["A1"].fill = PatternFill("solid", fgColor=CHARCOAL_HEX)
    ws["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    ws.merge_cells("A2:I2")
    meta_text = f"History Export | Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')} | Records: {len(entries)}"
    if filter_summary:
        meta_text += f" | Filters: {filter_summary}"
    ws["A2"] = meta_text
    ws["A2"].font = Font(name="Calibri", size=10, italic=True, color=CHARCOAL_HEX)
    ws["A2"].fill = PatternFill("solid", fgColor=LIGHT_HEADER_HEX)
    ws["A2"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 20

    headers = [
        "Serial Number",
        "Bill Number",
        "Name",
        "Entry Date",
        "Entry Time",
        "Gold Weight In (grams)",
        "Wastage (grams)",
        "Gold Weight Out (grams)",
        "Amount (₹)",
    ]
    ws.append(headers)
    header_row = 3
    ws.row_dimensions[header_row].height = 24
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=header_row, column=col_idx)
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=GOLD_HEX)
        cell.alignment = Alignment(
            horizontal="right" if col_idx >= 6 else "center" if col_idx in (1, 4, 5) else "left",
            vertical="center",
        )
        cell.border = CELL_BORDER

    for idx, entry in enumerate(entries, start=1):
        row_num = header_row + idx
        ws.append([
            idx,
            entry.bill_number,
            entry.name,
            entry.entry_date.isoformat(),
            entry.entry_time.strftime("%H:%M"),
            float(Decimal(entry.gold_weight_in)),
            float(Decimal(entry.wastage)),
            float(Decimal(entry.gold_weight_out)),
            float(Decimal(entry.amount)),
        ])
        ws.row_dimensions[row_num].height = 20
        for col_idx in range(1, 10):
            cell = ws.cell(row=row_num, column=col_idx)
            cell.font = Font(name="Calibri", size=10, color=CHARCOAL_HEX)
            cell.border = CELL_BORDER
            if col_idx == 1:
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif col_idx in (4, 5):
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif col_idx in (6, 7, 8):
                cell.number_format = "0.000"
                cell.alignment = Alignment(horizontal="right", vertical="center")
            elif col_idx == 9:
                cell.number_format = "₹#,##0.00"
                cell.alignment = Alignment(horizontal="right", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")

    widths = [14, 18, 28, 14, 13, 22, 17, 23, 18]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w

    ws.freeze_panes = "A4"

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


def generate_turnover_excel(
    report: TurnoverReportOut,
    company_name: str = "MANNA",
    subtitle: str = "Gold Processing & Record Management System",
) -> bytes:
    wb = Workbook()

    # Sheet 1: Summary & Date-wise Breakdown
    ws = wb.active
    ws.title = "Turnover Summary"

    ws.merge_cells("A1:E1")
    ws["A1"] = f"{company_name} — Turnover Report"
    ws["A1"].font = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
    ws["A1"].fill = PatternFill("solid", fgColor=CHARCOAL_HEX)
    ws["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    ws.merge_cells("A2:E2")
    ws["A2"] = (
        f"{subtitle} | Period: {report.period_type.title()} "
        f"({report.start_date.isoformat()} to {report.end_date.isoformat()})"
    )
    ws["A2"].font = Font(name="Calibri", size=10, italic=True, color=CHARCOAL_HEX)
    ws["A2"].fill = PatternFill("solid", fgColor=LIGHT_HEADER_HEX)
    ws.row_dimensions[2].height = 20

    summary_rows = [
        ("Total Turnover (₹)", float(report.total_turnover)),
        ("Number of Bills", report.bill_count),
        ("Weekly Comparison (Current vs Previous)", f"{float(report.weekly_comparison.current_amount):,.2f} vs {float(report.weekly_comparison.previous_amount):,.2f}"),
        ("Monthly Comparison (Current vs Previous)", f"{float(report.monthly_comparison.current_amount):,.2f} vs {float(report.monthly_comparison.previous_amount):,.2f}"),
    ]
    row_ptr = 4
    for label, val in summary_rows:
        ws.cell(row=row_ptr, column=1, value=label).font = Font(name="Calibri", size=10, bold=True)
        val_cell = ws.cell(row=row_ptr, column=2, value=val)
        val_cell.font = Font(name="Calibri", size=11, bold=True, color=CHARCOAL_HEX)
        if isinstance(val, float):
            val_cell.number_format = "₹#,##0.00"
        row_ptr += 1

    row_ptr += 1
    ws.cell(row=row_ptr, column=1, value="Date-wise Turnover Summary").font = Font(name="Calibri", size=12, bold=True)
    row_ptr += 1

    daily_headers = ["Serial Number", "Entry Date", "Number of Bills", "Daily Turnover (₹)"]
    for col_idx, h in enumerate(daily_headers, start=1):
        c = ws.cell(row=row_ptr, column=col_idx, value=h)
        c.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=GOLD_HEX)
        c.border = CELL_BORDER
        c.alignment = Alignment(horizontal="center" if col_idx <= 3 else "right", vertical="center")

    for idx, d in enumerate(report.daily_summary, start=1):
        row_ptr += 1
        vals = [idx, d.entry_date.isoformat(), d.bill_count, float(d.total_amount)]
        for col_idx, v in enumerate(vals, start=1):
            c = ws.cell(row=row_ptr, column=col_idx, value=v)
            c.border = CELL_BORDER
            if col_idx == 4:
                c.number_format = "₹#,##0.00"
                c.alignment = Alignment(horizontal="right", vertical="center")
            else:
                c.alignment = Alignment(horizontal="center", vertical="center")

    for col_idx, width in enumerate([20, 32, 22, 24, 24], start=1):
        ws.column_dimensions[get_column_letter(col_idx)].width = width

    # Sheet 2: Individual Transactions
    ws_tx = wb.create_sheet(title="Transactions")
    tx_headers = [
        "Serial Number",
        "Bill Number",
        "Name",
        "Entry Date",
        "Entry Time",
        "Gold Weight In (grams)",
        "Wastage (grams)",
        "Gold Weight Out (grams)",
        "Amount (₹)",
    ]
    ws_tx.append(tx_headers)
    for col_idx in range(1, len(tx_headers) + 1):
        c = ws_tx.cell(row=1, column=col_idx)
        c.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=GOLD_HEX)
        c.border = CELL_BORDER

    for idx, entry in enumerate(report.transactions, start=1):
        r = idx + 1
        ws_tx.append([
            idx,
            entry.bill_number,
            entry.name,
            entry.entry_date.isoformat(),
            entry.entry_time.strftime("%H:%M"),
            float(Decimal(entry.gold_weight_in)),
            float(Decimal(entry.wastage)),
            float(Decimal(entry.gold_weight_out)),
            float(Decimal(entry.amount)),
        ])
        for col_idx in range(1, 10):
            c = ws_tx.cell(row=r, column=col_idx)
            c.border = CELL_BORDER
            if col_idx in (6, 7, 8):
                c.number_format = "0.000"
                c.alignment = Alignment(horizontal="right")
            elif col_idx == 9:
                c.number_format = "₹#,##0.00"
                c.alignment = Alignment(horizontal="right")

    for i, w in enumerate([14, 18, 28, 14, 13, 22, 17, 23, 18], start=1):
        ws_tx.column_dimensions[get_column_letter(i)].width = w
    ws_tx.freeze_panes = "A2"

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


def generate_history_pdf(
    entries: List[GoldEntry],
    company_name: str = "MANNA",
    subtitle: str = "Gold Processing & Record Management System",
    filter_summary: Optional[str] = None,
) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ManaTitle", parent=styles["Heading1"], fontSize=15, textColor=colors.HexColor("#1F242D"), spaceAfter=3
    )
    sub_style = ParagraphStyle(
        "ManaSub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#5B616E"), spaceAfter=10
    )

    elements = [
        Paragraph(f"{company_name}", title_style),
        Paragraph(
            f"{subtitle} | Record History Export | Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')} | Total Records: {len(entries)}"
            + (f" | {filter_summary}" if filter_summary else ""),
            sub_style,
        ),
    ]

    data = [[
        "S.No",
        "Bill No",
        "Name",
        "Entry Date",
        "Entry Time",
        "Weight In (g)",
        "Wastage (g)",
        "Weight Out (g)",
        "Amount (Rs.)",
    ]]

    for idx, e in enumerate(entries, start=1):
        data.append([
            str(idx),
            e.bill_number,
            e.name[:28],
            e.entry_date.isoformat(),
            e.entry_time.strftime("%H:%M"),
            _format_weight(e.gold_weight_in),
            _format_weight(e.wastage),
            _format_weight(e.gold_weight_out),
            _format_money_pdf(e.amount),
        ])

    col_widths = [14 * mm, 28 * mm, 52 * mm, 26 * mm, 22 * mm, 29 * mm, 26 * mm, 29 * mm, 40 * mm]
    table = Table(data, colWidths=col_widths, repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F242D")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#F4D06F")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 8.5),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 7),
        ("TOPPADDING", (0, 0), (-1, 0), 7),
        ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 1), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D9D4C7")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#FAF8F3")]),
        ("ALIGN", (0, 0), (0, -1), "CENTER"),
        ("ALIGN", (3, 0), (4, -1), "CENTER"),
        ("ALIGN", (5, 0), (-1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    elements.append(table)
    doc.build(elements)
    return buf.getvalue()


def generate_turnover_pdf(
    report: TurnoverReportOut,
    company_name: str = "MANNA",
    subtitle: str = "Gold Processing & Record Management System",
) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ManaTitle", parent=styles["Heading1"], fontSize=15, textColor=colors.HexColor("#1F242D"), spaceAfter=3
    )
    sub_style = ParagraphStyle(
        "ManaSub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#5B616E"), spaceAfter=10
    )
    sec_style = ParagraphStyle(
        "ManaSec", parent=styles["Heading2"], fontSize=11, textColor=colors.HexColor("#1F242D"), spaceBefore=10, spaceAfter=6
    )

    elements = [
        Paragraph(f"{company_name} — Turnover Report", title_style),
        Paragraph(
            f"{subtitle} | Period: {report.period_type.title()} ({report.start_date.isoformat()} to {report.end_date.isoformat()}) | Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
            sub_style,
        ),
    ]

    summary_data = [
        ["Total Turnover", "Number of Bills", "Weekly Comparison", "Monthly Comparison"],
        [
            _format_money_pdf(report.total_turnover),
            str(report.bill_count),
            f"{_format_money_pdf(report.weekly_comparison.current_amount)} vs {_format_money_pdf(report.weekly_comparison.previous_amount)}",
            f"{_format_money_pdf(report.monthly_comparison.current_amount)} vs {_format_money_pdf(report.monthly_comparison.previous_amount)}",
        ],
    ]
    summary_table = Table(summary_data, colWidths=[55 * mm, 40 * mm, 85 * mm, 85 * mm])
    summary_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#B8860B")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 9),
        ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 1), (-1, 1), 9.5),
        ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#FAF8F3")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D9D4C7")),
        ("PADDING", (0, 0), (-1, -1), 7),
    ]))
    elements.append(summary_table)
    elements.append(Spacer(1, 6))

    elements.append(Paragraph("Date-wise Turnover Summary", sec_style))
    daily_data = [["S.No", "Entry Date", "Number of Bills", "Daily Turnover (Rs.)"]]
    for idx, d in enumerate(report.daily_summary, start=1):
        daily_data.append([str(idx), d.entry_date.isoformat(), str(d.bill_count), _format_money_pdf(d.total_amount)])
    if len(daily_data) == 1:
        daily_data.append(["-", "No records in selected range", "0", "Rs. 0.00"])
    daily_table = Table(daily_data, colWidths=[20 * mm, 50 * mm, 45 * mm, 60 * mm], repeatRows=1)
    daily_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F242D")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#F4D06F")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D9D4C7")),
        ("ALIGN", (0, 0), (2, -1), "CENTER"),
        ("ALIGN", (3, 0), (3, -1), "RIGHT"),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(daily_table)

    elements.append(Paragraph("Individual Transactions", sec_style))
    tx_data = [["S.No", "Bill No", "Name", "Entry Date", "Time", "Weight In (g)", "Wastage (g)", "Weight Out (g)", "Amount (Rs.)"]]
    for idx, e in enumerate(report.transactions, start=1):
        tx_data.append([
            str(idx),
            e.bill_number,
            e.name[:26],
            e.entry_date.isoformat(),
            e.entry_time.strftime("%H:%M"),
            _format_weight(e.gold_weight_in),
            _format_weight(e.wastage),
            _format_weight(e.gold_weight_out),
            _format_money_pdf(e.amount),
        ])
    if len(tx_data) == 1:
        tx_data.append(["-", "-", "No transactions in selected range", "-", "-", "-", "-", "-", "Rs. 0.00"])

    tx_table = Table(tx_data, colWidths=[14 * mm, 28 * mm, 52 * mm, 26 * mm, 22 * mm, 29 * mm, 26 * mm, 29 * mm, 40 * mm], repeatRows=1)
    tx_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F242D")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#F4D06F")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D9D4C7")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#FAF8F3")]),
        ("ALIGN", (0, 0), (0, -1), "CENTER"),
        ("ALIGN", (3, 0), (4, -1), "CENTER"),
        ("ALIGN", (5, 0), (-1, -1), "RIGHT"),
    ]))
    elements.append(tx_table)

    doc.build(elements)
    return buf.getvalue()


"""
Export service: generates PDF and Excel representations of an expense report.

Both functions are synchronous (WeasyPrint and openpyxl are sync libraries).
Call them from async route handlers — FastAPI runs sync endpoints in a thread pool.
"""
import io
import os
from datetime import datetime, timezone

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from weasyprint import HTML
from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.config import get_settings
from app.models.expense import ExpenseReport

settings = get_settings()

_TEMPLATE_DIR = os.path.join(os.path.dirname(__file__), "..", "templates")
_jinja_env = Environment(
    loader=FileSystemLoader(_TEMPLATE_DIR),
    autoescape=select_autoescape(["html"]),
)

# Shared Excel styles (built once; openpyxl objects are not thread-safe but we
# recreate them per call since export functions are called synchronously)
_BRAND_BLUE = "1E3A5F"


def export_pdf(report: ExpenseReport) -> bytes:
    """Render the report as a PDF using WeasyPrint + Jinja2."""
    template = _jinja_env.get_template("report_pdf.html")
    html_str = template.render(
        report=report,
        settings=settings,
        now=datetime.now(timezone.utc),
    )
    return HTML(string=html_str).write_pdf()


def export_excel(report: ExpenseReport) -> bytes:
    """Render the report as an Excel workbook using openpyxl."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Expense Report"

    # ── Styles ────────────────────────────────────────────────────────────────
    header_font = Font(bold=True, color="FFFFFF", size=11)
    header_fill = PatternFill("solid", fgColor=_BRAND_BLUE)
    title_font = Font(bold=True, size=14)
    label_font = Font(bold=True)
    thin = Side(style="thin")
    thin_border = Border(left=thin, right=thin, top=thin, bottom=thin)
    center = Alignment(horizontal="center", vertical="center")

    # ── Title block ───────────────────────────────────────────────────────────
    ws.merge_cells("A1:G1")
    ws["A1"] = settings.app_name
    ws["A1"].font = title_font
    ws["A1"].alignment = center

    ws.merge_cells("A2:G2")
    ws["A2"] = "Expense Report"
    ws["A2"].font = Font(bold=True, size=12)
    ws["A2"].alignment = center

    # ── Report metadata ───────────────────────────────────────────────────────
    meta_rows = [
        ("Report Number", report.report_number),
        ("Title", report.title),
        ("Submitted By", report.submitter.full_name),
        ("Cost Center", f"{report.cost_center.name} ({report.cost_center.code})"),
        ("Status", report.status.value.replace("_", " ").title()),
        ("Base Currency", report.base_currency),
        ("Total Amount", f"{report.total_amount} {report.base_currency}"),
        ("Submitted At", report.submitted_at.strftime("%Y-%m-%d %H:%M") if report.submitted_at else "N/A"),
    ]
    row = 4
    for label, value in meta_rows:
        ws.cell(row=row, column=1, value=label).font = label_font
        ws.cell(row=row, column=2, value=value)
        row += 1

    # ── Line items ────────────────────────────────────────────────────────────
    row += 1
    headers = ["#", "Category", "Description", "Amount", "Currency", "Exch. Rate", f"Amount ({report.base_currency})"]
    for col, h in enumerate(headers, 1):
        cell = ws.cell(row=row, column=col, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = center
        cell.border = thin_border

    for i, item in enumerate(report.line_items, 1):
        row += 1
        data = [i, item.category.name, item.description,
                float(item.amount), item.currency,
                float(item.exchange_rate), float(item.amount_base_currency)]
        for col, val in enumerate(data, 1):
            cell = ws.cell(row=row, column=col, value=val)
            cell.border = thin_border

    # ── Total row ─────────────────────────────────────────────────────────────
    row += 1
    ws.cell(row=row, column=6, value="TOTAL").font = label_font
    ws.cell(row=row, column=7, value=float(report.total_amount)).font = Font(bold=True)

    # ── Column widths ─────────────────────────────────────────────────────────
    for col, width in enumerate([5, 20, 35, 15, 12, 14, 22], 1):
        ws.column_dimensions[get_column_letter(col)].width = width

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()

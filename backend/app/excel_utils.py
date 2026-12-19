import calendar
from datetime import date
from io import BytesIO
from typing import Sequence
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

HEADER_FILL = PatternFill(start_color="1E40AF", end_color="1E40AF", fill_type="solid")
HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
TITLE_FONT = Font(name="Calibri", size=14, bold=True, color="1E3A8A")
SUMMARY_FILL = PatternFill(start_color="EFF6FF", end_color="EFF6FF", fill_type="solid")
SUMMARY_FONT = Font(name="Calibri", size=11, bold=True, color="1E3A8A")
THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)


def _auto_fit_columns(ws) -> None:
    for col in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col[0].column)
        for cell in col:
            val = str(cell.value or "")
            if len(val) > max_len:
                max_len = len(val)
        ws.column_dimensions[col_letter].width = min(max(max_len + 4, 12), 40)


def _format_dt(dt) -> str:
    return dt.strftime("%H:%M:%S") if dt else "-"


def _format_work_date(val) -> str:
    if isinstance(val, str):
        return date.fromisoformat(val).strftime("%d/%m/%Y")
    return val.strftime("%d/%m/%Y")


def build_attendance_excel(
    records: Sequence[dict],
    title: str,
    include_user_columns: bool = False,
    users_by_id: dict[int, dict] | None = None,
) -> BytesIO:
    wb = Workbook()
    ws = wb.active
    ws.title = "Lịch sử điểm danh"

    ws["A1"] = title
    ws["A1"].font = TITLE_FONT
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=9 if include_user_columns else 7)

    headers = ["STT", "Ngày làm việc"]
    if include_user_columns:
        headers.extend(["Họ và tên", "Phòng ban"])
    headers.extend([
        "Giờ Check-in",
        "Địa điểm Check-in",
        "Giờ Check-out",
        "Địa điểm Check-out",
        "Số giờ làm",
        "Trạng thái",
        "Ghi chú",
    ])

    header_row = 3
    for col_idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=header_row, column=col_idx, value=h)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = THIN_BORDER
    ws.row_dimensions[header_row].height = 24

    total_hours = 0.0
    for idx, rec in enumerate(records, start=1):
        row_idx = header_row + idx
        status = rec.get("status")
        if status == "completed":
            status_label = "Hoàn thành"
        elif status == "missed_checkout":
            status_label = "Quên check-out"
        else:
            status_label = "Chưa check-out"

        notes = " | ".join(filter(None, [rec.get("check_in_note"), rec.get("check_out_note")])) or "-"
        values = [idx, _format_work_date(rec["work_date"])]
        if include_user_columns:
            user = (users_by_id or {}).get(rec["user_id"], {})
            values.extend([
                user.get("full_name", "-"),
                user.get("department", "-"),
            ])
        values.extend([
            _format_dt(rec.get("check_in_time")),
            rec.get("check_in_location") or rec.get("check_in_ip") or "-",
            _format_dt(rec.get("check_out_time")),
            rec.get("check_out_location") or rec.get("check_out_ip") or "-",
            round(rec.get("work_hours") or 0.0, 2),
            status_label,
            notes,
        ])
        total_hours += rec.get("work_hours") or 0.0

        for col_idx, val in enumerate(values, start=1):
            cell = ws.cell(row=row_idx, column=col_idx, value=val)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(
                horizontal="center" if col_idx != len(values) else "left",
                vertical="center",
            )

    summary_row_idx = header_row + len(records) + 1
    ws.cell(row=summary_row_idx, column=1, value="Tổng cộng").font = SUMMARY_FONT
    ws.cell(row=summary_row_idx, column=2, value=f"{len(records)} ngày").font = SUMMARY_FONT
    hours_col = len(headers) - 2
    ws.cell(row=summary_row_idx, column=hours_col, value=round(total_hours, 2)).font = SUMMARY_FONT
    for col_idx in range(1, len(headers) + 1):
        c = ws.cell(row=summary_row_idx, column=col_idx)
        c.fill = SUMMARY_FILL
        c.border = THIN_BORDER
        c.alignment = Alignment(horizontal="center", vertical="center")

    _auto_fit_columns(ws)

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    return output


def build_monthly_matrix_excel(
    users: Sequence[dict],
    records: Sequence[dict],
    year: int,
    month: int,
    title: str,
) -> BytesIO:
    """
    Build a single-sheet monthly attendance matrix:
    1 row per user, columns = days 01..N (e.g. '07:00-17:00' or empty),
    followed by 'Tổng ngày làm' (=COUNTA(...)) and 'Tổng giờ làm'.
    """
    wb = Workbook()
    ws = wb.active
    ws.title = f"Chấm công T{month:02d}-{year}"

    _, num_days = calendar.monthrange(year, month)
    total_cols = 3 + num_days + 2

    ws["A1"] = title
    ws["A1"].font = TITLE_FONT
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=total_cols)

    headers = ["STT", "Họ và tên", "Phòng ban"]
    headers.extend(f"{d:02d}/{month:02d}" for d in range(1, num_days + 1))
    headers.extend(["Tổng ngày làm", "Tổng giờ làm"])

    header_row = 3
    for col_idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=header_row, column=col_idx, value=h)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = THIN_BORDER
    ws.row_dimensions[header_row].height = 24
    ws.freeze_panes = "D4"

    rec_map: dict[tuple[int, int], dict] = {}
    hours_by_user: dict[int, float] = {}
    for rec in records:
        wdate = rec["work_date"]
        day_num = date.fromisoformat(wdate).day if isinstance(wdate, str) else wdate.day
        rec_map[(rec["user_id"], day_num)] = rec
        hours_by_user[rec["user_id"]] = hours_by_user.get(rec["user_id"], 0.0) + (
            rec.get("work_hours") or 0.0
        )

    first_day_col = get_column_letter(4)
    last_day_col = get_column_letter(3 + num_days)

    for idx, user in enumerate(users, start=1):
        row_idx = header_row + idx

        c_stt = ws.cell(row=row_idx, column=1, value=idx)
        c_name = ws.cell(row=row_idx, column=2, value=user["full_name"])
        c_dept = ws.cell(row=row_idx, column=3, value=user["department"])
        for c, align in [(c_stt, "center"), (c_name, "left"), (c_dept, "left")]:
            c.border = THIN_BORDER
            c.alignment = Alignment(horizontal=align, vertical="center")

        for day in range(1, num_days + 1):
            col_idx = 3 + day
            rec = rec_map.get((user["id"], day))
            val = None
            if rec and rec.get("check_in_time"):
                in_str = rec["check_in_time"].strftime("%H:%M")
                if rec.get("check_out_time"):
                    out_str = rec["check_out_time"].strftime("%H:%M")
                elif rec.get("status") == "missed_checkout":
                    out_str = "Quên"
                else:
                    out_str = "..."
                val = f"{in_str}-{out_str}"
            cell = ws.cell(row=row_idx, column=col_idx, value=val)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(horizontal="center", vertical="center")

        days_col = 4 + num_days
        c_days = ws.cell(
            row=row_idx,
            column=days_col,
            value=f"=COUNTA({first_day_col}{row_idx}:{last_day_col}{row_idx})",
        )
        c_days.font = SUMMARY_FONT
        c_days.fill = SUMMARY_FILL
        c_days.border = THIN_BORDER
        c_days.alignment = Alignment(horizontal="center", vertical="center")

        hours_col = 5 + num_days
        c_hours = ws.cell(
            row=row_idx,
            column=hours_col,
            value=round(hours_by_user.get(user["id"], 0.0), 2),
        )
        c_hours.font = SUMMARY_FONT
        c_hours.fill = SUMMARY_FILL
        c_hours.border = THIN_BORDER
        c_hours.alignment = Alignment(horizontal="center", vertical="center")

    ws.column_dimensions["A"].width = 6
    ws.column_dimensions["B"].width = 22
    ws.column_dimensions["C"].width = 20
    for day in range(1, num_days + 1):
        ws.column_dimensions[get_column_letter(3 + day)].width = 13
    ws.column_dimensions[get_column_letter(4 + num_days)].width = 15
    ws.column_dimensions[get_column_letter(5 + num_days)].width = 15

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    return output

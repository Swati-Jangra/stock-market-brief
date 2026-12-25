"""Usage: DATABASE_URL=... python importer/import_stocks.py data/raw/stocks.csv (or .xlsx)"""
import csv
import json
import os
import sys
from datetime import datetime, time
from pathlib import Path

from openpyxl import load_workbook

from database import save
from validators import COLUMNS, classify


def check_header(cells):
    header = [h.strip().lower() for h in cells]
    if sorted(header) != sorted(COLUMNS):
        raise ValueError(f"columns must be exactly {COLUMNS}, got {header}")
    return header


def as_text(value):
    """Turn an Excel cell into the text a CSV would hold, so both use the same rules."""
    if value is None:
        return ""
    if isinstance(value, datetime) and value.time() == time(0):
        return value.date().isoformat()
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def read_excel(path):
    """Reads the first worksheet. Line numbers match Excel's row numbers."""
    book = load_workbook(path, read_only=True, data_only=True)
    try:
        sheet = book.worksheets[0].iter_rows(values_only=True)
        titles = [as_text(v) for v in next(sheet, [])]
        while titles and not titles[-1]:
            titles.pop()
        header = check_header(titles)
        rows = []
        for number, cells in enumerate(sheet, 2):
            values = [as_text(v) for v in cells]
            if not any(values):
                continue
            row = dict(zip(header, values + [""] * len(header)))
            if any(values[len(header):]):
                row[None] = values[len(header):]  # data outside the columns: rejected
            rows.append((number, row))
        return rows
    finally:
        book.close()


def read_rows(path):
    if str(path).lower().endswith(".xlsx"):
        return read_excel(path)
    with open(path, newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        reader.fieldnames = check_header(reader.fieldnames or [])
        return [(reader.line_num, row) for row in reader]


def run(path, url, log_path="data/logs/rejected_rows.csv"):
    rows = read_rows(path)
    valid, rejected = classify(rows)
    result = save(url, valid)

    Path(log_path).parent.mkdir(parents=True, exist_ok=True)
    with open(log_path, "w", newline="", encoding="utf-8") as handle:
        log = csv.writer(handle)
        log.writerow(["line", "type", "reason", "row"])
        for line, kind, reason, row in rejected:
            log.writerow([line, kind, reason, json.dumps(list(row.values()))])
        for r, reason in result["conflicts"]:
            log.writerow(["", "conflict", reason, f"{r.symbol} {r.date}"])

    count = lambda kind: sum(item[1] == kind for item in rejected)
    return {
        "total_rows": len(rows),
        "imported": result["imported"],
        "already_present": result["already_present"],
        "duplicates_skipped": count("duplicate"),
        "invalid_skipped": count("invalid"),
        "conflicts_skipped": count("conflict") + len(result["conflicts"]),
    }


if __name__ == "__main__":
    if len(sys.argv) != 2 or not os.environ.get("DATABASE_URL"):
        sys.exit(__doc__)
    try:
        print(json.dumps(run(sys.argv[1], os.environ["DATABASE_URL"]), indent=2))
    except Exception as error:
        # Only the error type: database messages can contain connection details.
        sys.exit(f"Import failed, nothing was saved ({type(error).__name__}).")

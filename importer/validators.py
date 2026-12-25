"""Pure row rules: no files or database here, so they are easy to test."""
import re
from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import NamedTuple

COLUMNS = ["date", "symbol", "name", "sector", "open", "high", "low", "close", "volume"]


class Record(NamedTuple):
    date: date
    symbol: str
    name: str
    sector: str
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: int


def parse_row(row):
    """Return a Record, or raise ValueError with the reason for rejection."""
    if None in row or any(value is None for value in row.values()):
        raise ValueError("wrong number of fields")
    v = {key: value.strip() for key, value in row.items()}
    missing = [c for c in COLUMNS if not v[c]]
    if missing:
        raise ValueError("missing " + ", ".join(missing))
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v["date"]):
            raise ValueError
        day = date.fromisoformat(v["date"])
    except ValueError:
        raise ValueError("invalid date") from None
    prices = []
    for column in ("open", "high", "low", "close"):
        # Plain digits with at most 2 decimals, so the database never rounds.
        if not re.fullmatch(r"\d{1,10}(\.\d{1,2})?", v[column]) or Decimal(v[column]) <= 0:
            raise ValueError("invalid " + column)
        prices.append(Decimal(v[column]))
    o, h, l, c = prices
    if h < max(o, c, l) or l > min(o, c):
        raise ValueError("invalid OHLC relationship")
    if not re.fullmatch(r"\d{1,18}", v["volume"]):
        raise ValueError("invalid volume")
    return Record(day, v["symbol"].upper(), v["name"], v["sector"], o, h, l, c, int(v["volume"]))


def classify(rows):
    """rows: (line_number, dict). Returns (valid records, rejected list)."""
    rejected, parsed = [], []
    for line, row in rows:
        try:
            parsed.append((line, parse_row(row), row))
        except ValueError as error:
            rejected.append((line, "invalid", str(error), row))

    details = defaultdict(set)
    for _, r, _ in parsed:
        details[r.symbol].add((r.name, r.sector))

    groups = defaultdict(list)
    for line, r, row in parsed:
        if len(details[r.symbol]) > 1:
            rejected.append((line, "conflict", "symbol has differing name or sector", row))
        else:
            groups[(r.symbol, r.date)].append((line, r, row))

    valid = []
    for group in groups.values():
        if len({r for _, r, _ in group}) > 1:
            rejected += [(line, "conflict", "same symbol and date, different values", row)
                         for line, _, row in group]
            continue
        valid.append(group[0][1])
        rejected += [(line, "duplicate", f"same as line {group[0][0]}", row)
                     for line, _, row in group[1:]]
    return valid, sorted(rejected, key=lambda item: item[0])

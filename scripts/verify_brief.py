"""Recalculates each card from the database, without the engine's code, and compares.
Usage: DATABASE_URL=... python scripts/verify_brief.py [http://localhost:3001]"""
import json
import os
import sys
import urllib.request
from fractions import Fraction as F

import psycopg

api = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3001"
brief = json.load(urllib.request.urlopen(api + "/brief"))
failures = checked = 0
with psycopg.connect(os.environ["DATABASE_URL"]) as db:
    for card in brief["cards"]:
        rows = db.execute(
            'SELECT p.date::text, p.close, p.volume FROM "DailyPrice" p JOIN "Instrument" i '
            'ON i.id = p."instrumentId" WHERE i.symbol = %s AND p.date <= %s ORDER BY p.date DESC LIMIT 21',
            (card["symbol"], brief["date"])).fetchall()
        if not rows or rows[0][0] != brief["date"]:
            expected = {"status": "NO_DATA_FOR_DATE", "flags": []}
        elif len(rows) < 21:
            expected = {"status": "NOT_ENOUGH_HISTORY", "flags": []}
        else:
            close, volume = F(rows[0][1]), F(rows[0][2])
            closes = [F(r[1]) for r in rows[1:]]
            pct = (close / closes[0] - 1) * 100
            average = F(sum(r[2] for r in rows[1:]), 20)
            flags = []
            if abs(pct) >= 5: flags.append("LARGE_MOVE")
            elif abs(pct) >= 2: flags.append("NOTABLE_MOVE")
            if average and volume / average >= 2: flags.append("VOLUME_SPIKE")
            if close > max(closes): flags.append("NEW_20D_HIGH")
            if close < min(closes): flags.append("NEW_20D_LOW")
            expected = {"status": "OK", "flags": flags}
            numbers = {"close": close, "dayChangePct": pct, "previous20High": max(closes),
                       "previous20Low": min(closes), "volumeRatio": volume / average if average else None}
            for key, value in numbers.items():
                got = card[key]
                if (got is None) != (value is None) or (value is not None and abs(F(got) - value) > F(1, 10**9)):
                    print("MISMATCH", card["symbol"], key, got, value)
                    failures += 1
        actual = {"status": card["status"], "flags": [f["type"] for f in card["flags"]]}
        if actual != expected:
            print("MISMATCH", card["symbol"], actual, expected)
            failures += 1
        checked += 1
print(f"{checked} cards checked on {brief['date']}, {failures} mismatches")
sys.exit(1 if failures or not checked else 0)

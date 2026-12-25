"""Writes records in ONE transaction. Existing rows are never overwritten."""
import psycopg


def save(url, records):
    result = {"imported": 0, "already_present": 0, "conflicts": []}
    with psycopg.connect(url) as connection:  # commits on success, rolls back on error
        cur = connection.cursor()
        for r in records:
            cur.execute(
                'INSERT INTO "Instrument" (symbol, name, sector) VALUES (%s, %s, %s) '
                "ON CONFLICT (symbol) DO NOTHING", (r.symbol, r.name, r.sector))
            cur.execute('SELECT id, name, sector FROM "Instrument" WHERE symbol = %s', (r.symbol,))
            instrument_id, name, sector = cur.fetchone()
            if (name, sector) != (r.name, r.sector):
                result["conflicts"].append((r, "name or sector differs from stored instrument"))
                continue
            values = (r.open, r.high, r.low, r.close, r.volume)
            cur.execute(
                'INSERT INTO "DailyPrice" ("instrumentId", date, open, high, low, close, volume) '
                'VALUES (%s, %s, %s, %s, %s, %s, %s) ON CONFLICT ("instrumentId", date) DO NOTHING',
                (instrument_id, r.date, *values))
            if cur.rowcount == 1:
                result["imported"] += 1
                continue
            cur.execute('SELECT open, high, low, close, volume FROM "DailyPrice" '
                        'WHERE "instrumentId" = %s AND date = %s', (instrument_id, r.date))
            if cur.fetchone() == values:
                result["already_present"] += 1
            else:
                result["conflicts"].append((r, "differs from stored record"))
    return result

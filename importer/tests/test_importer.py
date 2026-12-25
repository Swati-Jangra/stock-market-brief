"""Rows here are invented TEST FIXTURES, not the assignment data."""
import os
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))
import psycopg
from openpyxl import Workbook
from import_stocks import read_rows, run
from validators import COLUMNS, classify

GOOD = "2026-01-05,TEST,Test Ltd,Testing,10,12,9,11,100"


def rows(*lines):
    return [(n, dict(zip(COLUMNS, l.split(",")))) for n, l in enumerate(lines, 2)]


def csv_file(*lines, header=",".join(COLUMNS)):
    handle = tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False)
    handle.write("\n".join([header, *lines]))
    handle.close()
    return handle.name


class Rules(unittest.TestCase):
    def assert_rejected(self, line, reason):
        valid, rejected = classify(rows(line))
        self.assertEqual(valid, [])
        self.assertIn(reason, rejected[0][2])

    def test_valid_row(self):
        self.assertEqual(len(classify(rows(GOOD))[0]), 1)

    def test_bad_rows(self):
        self.assert_rejected(GOOD.replace("2026-01-05", "2026-02-30"), "date")
        self.assert_rejected(GOOD.replace(",12,9,", ",8,9,"), "OHLC")
        self.assert_rejected(GOOD.replace(",100", ",-1"), "volume")
        self.assert_rejected(GOOD.replace(",10,", ",NaN,"), "open")
        self.assert_rejected(GOOD.replace("Testing", ""), "missing sector")

    def test_exact_duplicate_kept_once(self):
        valid, rejected = classify(rows(GOOD, GOOD))
        self.assertEqual((len(valid), rejected[0][1]), (1, "duplicate"))

    def test_conflict_skips_every_version(self):
        valid, rejected = classify(rows(GOOD, GOOD.replace(",100", ",200")))
        self.assertEqual((valid, len(rejected)), ([], 2))

    def test_excel_file_follows_the_same_rules(self):
        book = Workbook()
        book.active.append(COLUMNS)
        book.active.append([datetime(2026, 1, 5), "TEST", "Test Ltd", "Testing", 10.5, 12.0, 9, 11.25, 100.0])
        book.active.append([None] * 9)
        book.active.append(["2026-01-06", "TEST", "Test Ltd", "Testing", 10, 8, 9, 11, 100])
        path = tempfile.mktemp(suffix=".xlsx")
        book.save(path)
        valid, rejected = classify(read_rows(path))
        self.assertEqual((len(valid), str(valid[0].close), valid[0].volume), (1, "11.25", 100))
        self.assertEqual((rejected[0][0], rejected[0][2]), (4, "invalid OHLC relationship"))

    def test_missing_column(self):
        with self.assertRaises(ValueError):
            read_rows(csv_file(header="date,symbol"))


@unittest.skipUnless(os.environ.get("TEST_DATABASE_URL"), "no test database")
class Database(unittest.TestCase):
    def test_rerun_adds_nothing_and_never_overwrites(self):
        url = os.environ["TEST_DATABASE_URL"]
        with psycopg.connect(url) as c:  # test database only: this empties tables
            c.execute('TRUNCATE "Watchlist", "DailyPrice", "Instrument"')
        log = tempfile.mktemp()
        path = csv_file(GOOD)
        self.assertEqual(run(path, url, log)["imported"], 1)
        second = run(path, url, log)
        self.assertEqual((second["imported"], second["already_present"]), (0, 1))
        changed = run(csv_file(GOOD.replace(",100", ",200")), url, log)
        self.assertEqual(changed["conflicts_skipped"], 1)
        with psycopg.connect(url) as c:
            self.assertEqual(c.execute('SELECT volume FROM "DailyPrice"').fetchall(), [(100,)])


if __name__ == "__main__":
    unittest.main()

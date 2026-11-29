"""Check the offline audit library and CSV packages using Python's standard library."""
import csv
import hashlib
import io
import json
import re
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
REPORTS = ("as", "od", "tn")
PAGE_COUNTS = {"as": 114, "cg": 459, "od": 298, "tn": 233}


def read_data(path, prefix):
    script = path.read_text(encoding="utf-8")
    assert script.startswith(prefix) and script.endswith(";"), path
    return json.loads(script[len(prefix):-1])


def csv_rows(data):
    return list(csv.reader(io.StringIO(data.decode("utf-8-sig"), newline="")))


def check_package(state):
    root = ROOT / state
    items = read_data(root / "index.js", "window.extractions=")
    labels = [item["label"] for item in items]
    assert len(set(labels)) == len(labels)
    names = [name for item in items for name in item["files"]]
    assert len(set(names)) == len(names)
    assert set(names) == {p.name for p in (root / "csv").glob("*.csv")}
    counts = Counter()

    with ZipFile(root / "transcriptions.zip") as package:
        assert package.testzip() is None
        assert set("csv/" + n for n in names) == {n for n in package.namelist() if n.startswith("csv/")}
        for name in ("inventory.csv", "verification.csv"):
            assert package.read(name) == (root / name).read_bytes()
        hashes = {r[1]: r for r in csv_rows(package.read("verification.csv"))[1:]}
        inventory = {r[0]: r for r in csv_rows(package.read("inventory.csv"))[1:]}
        assert set(inventory) == set(labels)
        assert set(hashes) == set(names)

        for item in items:
            assert item["note"] and item["pages"] == sorted(set(item["pages"]))
            assert all(1 <= p <= PAGE_COUNTS[state] for p in item["pages"])
            for p in item["pages"]:
                assert package.read(f"source-text/page-{p}.txt")
            assert inventory[item["label"]][4] == " | ".join(item["files"])
            for name in item["files"]:
                raw = (root / "csv" / name).read_bytes()
                rows = csv_rows(raw)
                assert raw == package.read("csv/" + name)
                assert raw.startswith(b"\xef\xbb\xbf") and rows
                assert all(len(r) == len(rows[0]) for r in rows)
                preview = read_data(root / "preview" / (name + ".js"),
                                    "window.csvPreview[" + json.dumps(name) + "]=")
                assert preview == rows, name
                expected = hashes[name]
                assert expected[0] == item["label"]
                assert expected[2] == ", ".join(map(str, item["filePages"][name]))
                assert set(item["filePages"][name]) <= set(item["pages"])
                assert [int(expected[3]), int(expected[4])] == [len(rows), len(rows[0])]
                assert expected[5] == hashlib.sha256(raw).hexdigest()
                counts["csv"] += 1
                counts["cells"] += len(rows) * len(rows[0])
            for name, p, r, c, filename in item.get("graphics", []):
                rows = csv_rows((root / "csv" / name).read_bytes())
                assert 1 <= r <= len(rows) and 1 <= c <= len(rows[r - 1])
                assert p in item["filePages"][name]
                pixels = (root / filename).read_bytes()
                assert pixels.startswith(b"\x89PNG") and pixels == package.read(filename)
                counts["graphics"] += 1
            counts["source items"] += 1
            counts["with CSV" if item["files"] else "source only"] += 1
    return counts


def main():
    states = read_data(ROOT / "states.js", "const S=")
    assert set(states) == set(PAGE_COUNTS)
    for key, count in PAGE_COUNTS.items():
        assert states[key]["num"] == count
        assert (ROOT.parent / states[key]["file"]).is_file()
        assert len(list((ROOT / key / "pages").glob("*.webp"))) == count
        for p in range(1, count + 1):
            with (ROOT / key / "pages" / f"{p}.webp").open("rb") as source:
                signature = source.read(12)
            assert signature[:4] == b"RIFF" and signature[8:] == b"WEBP"
    for path in [*ROOT.glob("*.html"), ROOT.parent / "CAG_Healthcare_Audit_Library.html",
                 ROOT.parent / "Chhattisgarh_Report_Explorer.html"]:
        html = path.read_text()
        assert "base64," not in html and path.stat().st_size < 20000
        for src in re.findall(r'<script src="([^"]+)"', html):
            assert (path.parent / src).is_file()
    for state in REPORTS:
        print(state, dict(check_package(state)))
    _, records = read_data(ROOT / "cg" / "records.js", "window.cgRecords=")
    with ZipFile(ROOT.parent / "Chhattisgarh_Verified_Figure_CSVs.zip") as archive:
        figures = [r for r in records if r.get("figRows")]
        assert len(figures) == len(archive.namelist()) == 44
        assert sum(bool(r.get("cells")) for r in records) == 207
        for record in figures:
            data = archive.read("CG_2024_" + record["id"] + ".csv")
            assert csv_rows(data) == record["figRows"]
    print("Passed source-page, package, preview, cell-image, checksum and Chhattisgarh regression checks.")


if __name__ == "__main__":
    main()

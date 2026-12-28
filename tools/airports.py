"""Builds web/airports.json from the public-domain OurAirports data.

Usage: python3 -I tools/airports.py airports.csv runways.csv web/airports.json
Files: https://github.com/davidmegginson/ourairports-data

Each airport: [code, name, city, country, lat, lon, elevation ft, size, runways, IATA]
Each runway:  [end, lat, lon, displaced ft, other end, lat, lon, displaced ft, length ft]
"""
import csv, json, sys

def num(s, d=5):
    try: return round(float(s), d)
    except ValueError: return None

rw = {}
for r in csv.DictReader(open(sys.argv[2], encoding="utf-8")):
    ends = [num(r[k]) for k in ("le_latitude_deg", "le_longitude_deg", "he_latitude_deg", "he_longitude_deg")]
    if r["closed"] == "1" or None in ends or ends[:2] == ends[2:]: continue
    rw.setdefault(r["airport_ref"], []).append([
        r["le_ident"], ends[0], ends[1], int(num(r["le_displaced_threshold_ft"], 0) or 0),
        r["he_ident"], ends[2], ends[3], int(num(r["he_displaced_threshold_ft"], 0) or 0), int(num(r["length_ft"], 0) or 0)])
out, size = [], {"large_airport": 3, "medium_airport": 2, "small_airport": 1}
for a in csv.DictReader(open(sys.argv[1], encoding="utf-8")):
    s = size.get(a["type"])
    if not s or (s == 1 and a["id"] not in rw): continue
    out.append([a["icao_code"] or a["gps_code"] or a["ident"], a["name"], a["municipality"], a["iso_country"], num(a["latitude_deg"]), num(a["longitude_deg"]),
                int(num(a["elevation_ft"], 0) or 0), s, rw.get(a["id"], []), a["iata_code"]])
out.sort(key=lambda a: (-a[7], a[0]))
json.dump(out, open(sys.argv[3], "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "airports,", sum(len(a[8]) for a in out), "runways")

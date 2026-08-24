# NYC School Explorer

A tool for parents and guardians researching NYC public schools — search and
filter the full directory, see a school's quality snapshot against the
citywide average, track multi-year trends, spot equity gaps across student
subgroups, and compare up to three schools side by side.

Built on the NYC Department of Education's [School Quality Reports
Data](https://data.cityofnewyork.us/Education/School-Quality-Reports-Data/dnpx-dfnc)
(via the NYC Open Data Socrata API) — attendance, chronic absenteeism, ELA/Math
proficiency, graduation rates, and college & career readiness, each with a
citywide peer comparison and a demographic breakdown, covering elementary,
middle, K-8, and high schools from 2015 through the present.

## Stack

Static, dependency-free HTML/CSS/JS — no build step, no framework, no server.
Charts are hand-rolled inline SVG. Data is fetched client-side directly from
the Socrata API and cached in memory for 5 minutes.

## Running locally

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Scope

Covers mainstream elementary/middle/K-8 (`EMS`) and high schools (`HS`).
D75, YABC, EC, and HST specialty programs are out of scope.

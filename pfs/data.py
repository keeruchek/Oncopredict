"""Cohort, day-99 features and outcome. Day = days relative to first MSK sequencing."""
from pathlib import Path
import numpy as np
import pandas as pd

LANDMARK = 99
DEATH_GAP = 180  # a death counts if within this many days of the last scan
SYSTEMIC = ["Chemo", "Hormone", "Targeted", "Biologic", "Immuno", "Investigational"]
DISTANT = ["Bone", "Liver", "Lung", "CNS/Brain", "Pleura", "Adrenal Glands", "Intra-Abdominal"]
AGENTS = ["PALBOCICLIB", "ABEMACICLIB", "RIBOCICLIB", "FULVESTRANT", "LETROZOLE",
          "CAPECITABINE", "PACLITAXEL", "TRASTUZUMAB", "EVEROLIMUS"]


def load(folder):
    folder = Path(folder)
    read = lambda f, **k: pd.read_csv(folder / f, sep="\t", **k)
    t = {n: read(f"data_timeline_{n}.txt", low_memory=False) for n in
         ["treatment", "progression", "tumor_sites", "diagnosis", "performance_status",
          "radiation", "surgery", "ca_15-3_labs", "cea_labs"]}
    s = read("data_clinical_sample.txt", comment="#")
    breast = set(s.loc[s.CANCER_TYPE == "Breast Cancer", "PATIENT_ID"])
    t = {n: d[d.PATIENT_ID.isin(breast)] for n, d in t.items()}
    p = read("data_clinical_patient.txt", comment="#")
    t["patient"] = p[p.PATIENT_ID.isin(breast)].set_index("PATIENT_ID")
    return t


def index_dates(t):
    """Index = first systemic therapy from 30 days before the first sign of metastasis."""
    sites, dx, tx = t["tumor_sites"], t["diagnosis"], t["treatment"]
    met = pd.concat([sites[sites.TUMOR_SITE.isin(DISTANT)],
                     dx[dx.STAGE_CDM_DERIVED == "Stage 4"]]).groupby("PATIENT_ID").START_DATE.min()
    tx = tx[tx.SUBTYPE.isin(SYSTEMIC)]
    tx = tx[tx.START_DATE >= tx.PATIENT_ID.map(met) - 30]
    idx = tx.groupby("PATIENT_ID").START_DATE.min()
    # Landmark must be on/after sequencing, else patients "survived to be sequenced" (immortal time)
    return idx[idx + LANDMARK >= 0]


def features(t, idx):
    """Uses ONLY rows dated on or before index + LANDMARK."""
    def rows(name):
        d = t[name]
        d = d[d.PATIENT_ID.isin(idx.index)]
        d = d.assign(rel=d.START_DATE - d.PATIENT_ID.map(idx))
        return d[d.rel <= LANDMARK]

    X = pd.DataFrame(index=idx.index)
    count = lambda d: d.groupby("PATIENT_ID").size().reindex(X.index, fill_value=0)
    has = lambda d: (count(d) > 0).astype(int)

    # Baseline and history (names starting base_)
    pt = t["patient"].reindex(X.index)
    for c in ["HR", "HER2"]:
        X[f"base_{c}_pos"] = (pt[c] == "Yes").astype(int)
    dx = rows("diagnosis")
    X["base_stage4_dx"] = has(dx[dx.STAGE_CDM_DERIVED == "Stage 4"])
    first_dx = dx.groupby("PATIENT_ID").rel.min()
    X["base_years_since_dx"] = -first_dx.reindex(X.index) / 365.25
    tx = rows("treatment")
    tx = tx[tx.SUBTYPE.isin(SYSTEMIC)]
    prior, start = tx[tx.rel < 0], tx[tx.rel.between(0, 14)]
    X["base_prior_agents"] = prior.groupby("PATIENT_ID").AGENT.nunique().reindex(X.index, fill_value=0)
    for s in SYSTEMIC:
        X[f"base_rx_{s}"] = has(start[start.SUBTYPE == s])
    for a in AGENTS:
        X[f"base_rx_{a}"] = has(start[start.AGENT == a])
    sites = rows("tumor_sites")
    for s in DISTANT:
        X[f"base_site_{s}"] = has(sites[(sites.TUMOR_SITE == s) & (sites.rel <= 14)])
    for n in ["radiation", "surgery"]:
        d = rows(n)
        X[f"base_{n}_n"] = count(d[d.rel < 0])

    ecog = rows("performance_status").dropna(subset=["ECOG"]).sort_values("rel")
    last = lambda d, col: d.groupby("PATIENT_ID")[col].last().reindex(X.index)
    X["base_ecog"] = last(ecog[ecog.rel.between(-60, 7)], "ECOG")

    # First 99 days (names starting early_)
    X["early_ecog"] = last(ecog[ecog.rel > 7], "ECOG")
    X["early_new_agents"] = (tx[tx.rel > 14].groupby("PATIENT_ID").AGENT.nunique()
                             .reindex(X.index, fill_value=0))
    for name, key in [("ca_15-3_labs", "ca153"), ("cea_labs", "cea")]:
        d = rows(name)
        d = d.assign(v=np.log1p(pd.to_numeric(d.RESULT, errors="coerce"))).dropna(subset=["v"]).sort_values("rel")
        X[f"base_{key}"] = last(d[d.rel.between(-60, 7)], "v")
        X[f"early_{key}"] = last(d[d.rel > 7], "v")
        X[f"early_{key}_change"] = X[f"early_{key}"] - X[f"base_{key}"]
    pr = rows("progression")
    scans = pr[pr.rel > 14]
    X["early_scans"] = count(scans)
    for v in ["Y", "Indeterminate"]:
        X[f"early_progression_{v}"] = has(pr[pr.rel.between(1, LANDMARK) & (pr.PROGRESSION == v)])
    canc = rows("tumor_sites")
    X["early_sites_n"] = (canc[canc.rel > 14].groupby("PATIENT_ID").TUMOR_SITE.nunique()
                          .reindex(X.index, fill_value=0))
    return X


def outcome(t, idx):
    """Time from the landmark to progression or death. Excludes patients not at risk at day 99."""
    pr = t["progression"]
    pr = pr[pr.PATIENT_ID.isin(idx.index)]
    pr = pr.assign(rel=pr.START_DATE - pr.PATIENT_ID.map(idx))
    group = lambda d: d.groupby("PATIENT_ID").rel
    followup = set(pr[pr.rel.between(30, LANDMARK)].PATIENT_ID)  # had a first follow-up scan
    early = set(pr[(pr.PROGRESSION == "Y") & pr.rel.between(31, LANDMARK)].PATIENT_ID)
    prog = group(pr[(pr.PROGRESSION == "Y") & (pr.rel > LANDMARK)]).min()
    last = group(pr).max()
    pt = t["patient"]
    out = {}
    for pid in idx.index:
        if pid not in followup or pid in early:
            continue
        death = np.inf
        if str(pt.OS_STATUS.get(pid)).startswith("1"):
            death = pt.OS_MONTHS[pid] * 30.4375 - idx[pid]
        if death <= LANDMARK:
            continue
        seen = max(last[pid], LANDMARK)
        if pid in prog.index and prog[pid] <= death:
            out[pid] = (prog[pid] - LANDMARK, True)
        elif death - seen <= DEATH_GAP:
            out[pid] = (death - LANDMARK, True)
        elif seen > LANDMARK:
            out[pid] = (seen - LANDMARK, False)
    return pd.DataFrame.from_dict(out, orient="index", columns=["time", "event"])


def build(folder):
    t = load(folder)
    idx = index_dates(t)
    y = outcome(t, idx)
    return features(t, idx.loc[y.index]), y

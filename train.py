import json, sys
from pathlib import Path
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from lifelines import CoxPHFitter, KaplanMeierFitter
from lifelines.utils import concordance_index
from sklearn.model_selection import train_test_split, StratifiedKFold
from sksurv.ensemble import GradientBoostingSurvivalAnalysis
from sksurv.util import Surv
from pfs.data import build

SEED = 42


def prep(train, other):
    """Impute and scale using training statistics only."""
    miss = [c for c in train if train[c].isna().any()]
    med = train.median()
    out = []
    for d in (train, other):
        z = d.fillna(med)
        for c in miss:
            z[c + "_missing"] = d[c].isna().astype(int)
        out.append(z)
    a, b = out
    keep = a.columns[a.std() > 0]
    mu, sd = a[keep].mean(), a[keep].std()
    return (a[keep] - mu) / sd, (b[keep] - mu) / sd


def fit(kind, param, X, y):
    if kind == "cox":
        m = CoxPHFitter(penalizer=param).fit(X.join(y), "time", "event")
        return m, lambda d: m.predict_log_partial_hazard(d).values
    m = GradientBoostingSurvivalAnalysis(n_estimators=param, learning_rate=0.03, max_depth=2,
                                         subsample=0.8, random_state=SEED)
    m.fit(X, Surv.from_arrays(y.event, y.time))
    return m, m.predict


def cindex(y, risk):
    return concordance_index(y.time, -risk, y.event)


def main(folder):
    out = Path("results"); out.mkdir(exist_ok=True)
    X, y = build(folder)
    tr, te = train_test_split(X.index, test_size=0.2, random_state=SEED, stratify=y.event)
    sets = {"baseline_only": [c for c in X if c.startswith("base_")], "with_first_99_days": list(X)}
    grid = [("cox", p) for p in (0.03, 0.1, 0.3)] + [("boost", n) for n in (100, 250)]
    report = {"patients": len(X), "events": int(y.event.sum()), "train": len(tr), "test": len(te)}
    risks = {}
    for name, cols in sets.items():
        cv = {}
        for kind, p in grid:  # model choice uses training folds only
            s = []
            for a, b in StratifiedKFold(5, shuffle=True, random_state=SEED).split(tr, y.event[tr]):
                A, B = prep(X.loc[tr[a], cols], X.loc[tr[b], cols])
                _, f = fit(kind, p, A, y.loc[tr[a]])
                s.append(cindex(y.loc[tr[b]], f(B)))
            cv[(kind, p)] = float(np.mean(s))
        kind, p = max(cv, key=cv.get)
        A, B = prep(X.loc[tr, cols], X.loc[te, cols])
        model, f = fit(kind, p, A, y.loc[tr])
        risks[name] = f(B)
        report[name] = {"model": kind, "param": p, "cv_cindex": cv[(kind, p)],
                        "test_cindex": float(cindex(y.loc[te], risks[name]))}
        if name == "with_first_99_days":
            cox, fc = fit("cox", max((k for k in cv if k[0] == "cox"), key=cv.get)[1], A, y.loc[tr])
            cox.summary[["coef", "exp(coef)"]].sort_values("coef").to_csv(out / "cox_coefficients.csv")
            surv = cox.predict_survival_function(B, times=[182]).iloc[0]

    rng, yt, boot = np.random.default_rng(SEED), y.loc[te], []
    for _ in range(1000):
        i = rng.integers(0, len(te), len(te))
        boot.append([cindex(yt.iloc[i], risks[n][i]) for n in sets])
    boot = np.array(boot)
    for j, n in enumerate(sets):
        report[n]["test_ci95"] = np.percentile(boot[:, j], [2.5, 97.5]).tolist()
    report["gain_ci95"] = np.percentile(boot[:, 1] - boot[:, 0], [2.5, 97.5]).tolist()

    fig, ax = plt.subplots(1, 2, figsize=(11, 4))
    group = pd.qcut(risks["with_first_99_days"], 3, labels=["Low", "Medium", "High"])
    for g in ["Low", "Medium", "High"]:
        KaplanMeierFitter(label=f"{g} risk").fit(yt.time[group == g], yt.event[group == g]).plot_survival_function(ax=ax[0])
    ax[0].set(title="Test patients by predicted risk", xlabel="Days after day 99",
              ylabel="Progression-free", xlim=(0, 730))
    q = pd.qcut(surv, 5, labels=False)
    pred, obs = [], []
    for g in range(5):
        m = (q == g).values
        pred.append(surv[m].mean())
        obs.append(KaplanMeierFitter().fit(yt.time[m], yt.event[m]).predict(182))
    ax[1].plot([0, 1], [0, 1], "k--"); ax[1].plot(pred, obs, "o-")
    ax[1].set(title="Calibration, Cox, 6 months after day 99", xlabel="Predicted", ylabel="Observed")
    fig.tight_layout(); fig.savefig(out / "performance.png", dpi=140)
    (out / "metrics.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data/msk_chord_2024")

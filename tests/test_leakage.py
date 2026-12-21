"""Synthetic data only: nothing dated after day 99 may change a feature."""
import pandas as pd
from pfs.data import LANDMARK, features, outcome


def make(extra_day=None):
    row = lambda day, **k: {"PATIENT_ID": "A", "START_DATE": day, **k}
    tables = {
        "treatment": [row(0, SUBTYPE="Chemo", AGENT="CAPECITABINE")],
        "progression": [row(60, PROGRESSION="N")],
        "tumor_sites": [row(0, TUMOR_SITE="Bone")],
        "diagnosis": [row(-400, STAGE_CDM_DERIVED="Stage 1-3")],
        "performance_status": [row(0, ECOG=0)],
        "radiation": [row(-10)], "surgery": [row(-20)],
        "ca_15-3_labs": [row(0, RESULT="30")], "cea_labs": [row(0, RESULT="3")],
    }
    if extra_day is not None:
        late = {"treatment": dict(SUBTYPE="Hormone", AGENT="FULVESTRANT"),
                "progression": dict(PROGRESSION="Y"), "tumor_sites": dict(TUMOR_SITE="Liver"),
                "diagnosis": dict(STAGE_CDM_DERIVED="Stage 4"), "performance_status": dict(ECOG=4),
                "radiation": {}, "surgery": {}, "ca_15-3_labs": dict(RESULT="900"),
                "cea_labs": dict(RESULT="900")}
        for n, v in late.items():
            tables[n].append(row(extra_day, **v))
    t = {n: pd.DataFrame(r) for n, r in tables.items()}
    t["patient"] = pd.DataFrame({"HR": ["Yes"], "HER2": ["No"], "OS_STATUS": ["0:LIVING"],
                                 "OS_MONTHS": [24]}, index=["A"])
    return t


IDX = pd.Series({"A": 0})


def test_future_rows_do_not_change_features():
    pd.testing.assert_frame_equal(features(make(), IDX), features(make(LANDMARK + 1), IDX))


def test_time_starts_at_landmark():
    y = outcome(make(150), IDX)
    assert y.loc["A", "time"] == 150 - LANDMARK and y.loc["A", "event"]


def test_progression_before_landmark_is_excluded():
    assert outcome(make(80), IDX).empty

# Oncopredict
# Early progression risk in metastatic breast cancer

**Question:** using a patient's history and the first 99 days of a therapy, who will progress sooner?

*Research demo, not for clinical use.*

## Results (held-out test set, 154 patients, used only for final scoring)

| Inputs | C-index | 95% CI (bootstrap) |
|---|---|---|
| Baseline and history | 0.649 | 0.596 to 0.702 |
| Plus first 99 days | **0.689** | 0.639 to 0.741 |

The gain from the first 99 days is modest: 95% CI 0.001 to 0.077.
C-index 0.5 is random ranking; 1.0 is perfect.

![Risk groups and calibration](results/performance.png)

The risk curves use the selected gradient boosting model. The calibration plot uses a Cox model, and its calibration is rough (about 31 patients per point), so the predicted probabilities should not be taken at face value.

## Design
- **Cohort:** 769 patients (596 events), split 615 train and 154 test.
- **Index:** first systemic therapy from 30 days before the first recorded sign of metastasis.
- **Landmark:** index + 99 days. Requires a scan between days 30 and 99. Patients who progressed (days 31 to 99) or died by day 99 are excluded.
- **Outcome:** time from day 99 to progression, or death within 180 days of the last scan; otherwise censored.
- **Leakage controls:** features use only rows dated up to day 99; current age, overall survival and ever-recorded site flags are not inputs; imputation and scaling are fit on training data; model choice uses 5-fold CV on training data. The landmark must fall on or after sequencing, to avoid immortal time bias.
- **Models:** penalized Cox and gradient-boosted survival trees.

## Limitations
- Single center, no external validation.
- Progression and tumor sites are extracted from reports by NLP and contain errors.
- HR and HER2 status have no date, so they are assumed to be known at baseline.
- "Index therapy" may not be the true first line, since outside treatment history can be missing.
- Patients with other cancers are not removed, so some events may belong to another cancer.
- A change of therapy without recorded progression is not counted as an event.
- Requiring follow-up scans selects patients; results do not apply to everyone starting therapy.

## Run
1. Download [MSK-CHORD](https://www.cbioportal.org/study/summary?id=msk_chord_2024) and extract to `data/msk_chord_2024/`.
2. `pip install -r requirements.txt`
3. `python -m pytest`
4. `python train.py data/msk_chord_2024`

## Data
MSK-CHORD (Memorial Sloan Kettering), via cBioPortal, licensed CC BY-NC-ND 4.0. No patient data is included here.

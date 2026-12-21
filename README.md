# OncoPredict
### Early Progression Risk Prediction in Metastatic Breast Cancer

**Can patient history and the first 99 days of treatment help predict future disease progression?**

OncoPredict is a clinical machine learning research project investigating whether early treatment-course information improves progression-free survival (PFS) prediction in patients with metastatic breast cancer.

The project combines baseline patient characteristics and historical clinical information with data collected during the first 99 days of systemic therapy to evaluate whether early treatment signals provide additional prognostic information.

> **Project Status:** Research prototype. Not intended for clinical decision-making or patient care.

---

## Research Objective

Progression-free survival (PFS) measures the time a patient remains alive without documented disease progression. It is an important endpoint for evaluating cancer treatments, particularly in metastatic breast cancer.

This project investigates whether incorporating early treatment information can improve the prediction of subsequent progression risk compared with relying on baseline patient characteristics alone.

**Research Question:**

Does incorporating the first 99 days of treatment information improve progression-free survival prediction beyond baseline patient history and clinical characteristics?

## Study Overview

The project follows a 99-day landmark survival analysis framework.

| Study Component | Description |
|---|---|
| Dataset | MSK-CHORD |
| Cancer Type | Metastatic Breast Cancer |
| Total Patients | 769 |
| Observed Events | 596 |
| Training Cohort | 615 |
| Held-out Test Cohort | 154 |
| Observation Window | First 99 days of treatment |
| Prediction Endpoint | Progression-Free Survival |

### Landmark Design

1. **Treatment Index:** First recorded systemic therapy, anchored relative to the first recorded evidence of metastasis.
2. **Observation Window:** First 99 days following treatment initiation.
3. **Eligibility:** Patients with a follow-up scan between days 30 and 99.
4. **Landmark Eligibility:** Patients experiencing progression during days 31–99 or death by day 99 are excluded from the landmark cohort.
5. **Prediction Target:** Time from the day-99 landmark to subsequent progression or the defined death event.
6. **Censoring:** Patients without an observed qualifying event are censored according to the study outcome definition.

This approach ensures that predictions are based only on information available at the landmark.

## Model Performance

Models were evaluated on an independent held-out test set of 154 patients.

| Model Configuration | C-index | 95% Confidence Interval |
|---|---:|---:|
| Baseline characteristics and history | 0.649 | 0.596–0.702 |
| Baseline + first 99 days of treatment | **0.689** | 0.639–0.741 |

Adding early treatment information increased the concordance index by **0.040**.

The estimated improvement had a bootstrap 95% confidence interval of 0.001–0.077.

![Risk groups and calibration](results/performance.png)

These findings suggest that early treatment-course information may provide additional prognostic value beyond baseline clinical history.

**C-index interpretation:** A value of 0.5 represents chance-level ranking, while 1.0 represents perfect concordance. Higher values indicate better discrimination between patients with different observed progression times.

## Methodology

### Feature Engineering

Two feature configurations are evaluated:

**Baseline and Historical Features**
- Patient demographics and clinical characteristics
- Breast cancer subtype
- Hormone receptor and HER2 status
- Historical disease information
- Available baseline clinical characteristics

**Baseline + Early Treatment Features**
- All baseline and historical features
- Clinical observations during the first 99 days
- Early treatment-course information
- Available longitudinal clinical indicators

### Modeling Approaches

| Component | Technique |
|---|---|
| Survival Analysis | Kaplan–Meier estimation |
| Statistical Modeling | Cox proportional hazards |
| Regularization | Penalized Cox regression |
| Machine Learning | Gradient-boosted survival trees |
| Model Selection | Five-fold cross-validation |
| Evaluation | Concordance index |
| Uncertainty Estimation | Bootstrap confidence intervals |
| Calibration | Cox-based calibration analysis |

### Data Leakage Prevention

To maintain a realistic prediction setting:

- Features are restricted to information available by day 99.
- Future clinical information is excluded from predictor construction.
- Imputation and scaling are fitted using training data.
- Model selection is performed through cross-validation within the training cohort.
- The held-out test set is reserved for final performance evaluation.

## Limitations

- The analysis uses a single institutional dataset and has not undergone external validation.
- Progression events and metastatic sites are extracted from clinical reports using NLP and may contain errors.
- HR and HER2 biomarker status lack explicit dates and are assumed to be available at baseline.
- The first recorded therapy may not represent the patient's actual first-line treatment.
- Patients with other cancers are not excluded, so some recorded events may not be attributable to breast cancer.
- Treatment changes without documented progression are not counted as progression events.
- Requiring a follow-up scan between days 30 and 99 may introduce selection bias.
- Calibration estimates have limited precision because of the relatively small number of patients per group.

The observed improvement in discrimination does not establish clinical utility or demonstrate improved patient outcomes.

## Getting Started

### Prerequisites

- Python
- pip
- Access to the MSK-CHORD dataset through cBioPortal

### Installation

Clone the repository:

```bash
git clone https://github.com/keeruchek/Oncopredict.git
cd Oncopredict

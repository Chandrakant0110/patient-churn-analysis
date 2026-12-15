# Careloop — patient retention analytics

Explore monthly return rates, rank patients for follow-up and export scores. The dashboard starts with deterministic synthetic records. CSV import replaces the demo in memory. Reload to reset.

![Dashboard with simulated patients](docs/overview.png)

## Run locally

Use Node 22.12+ or Node 24+. Run `npm ci`, then `npm run dev`. Open the printed loopback URL. Use `npm test` for model checks and `npm run build` for a static bundle in dist. With Google Chrome installed and the dev server on port 5173, run `npm run browser` for an end-to-end smoke test.

## Cohort definition

Only include patients expected to return. Take one snapshot per unique patient at their follow-up due date. A patient churns if they do not return within 30 days. Include completed months only after the entire observation window closes. Leave a gap before the forecast month if necessary. Use one consistent definition across departments.

Use [the synthetic CSV](public/sample.csv) as a template. Keep the header and order unchanged. Limit the file to 2 MB.

| Field | Meaning |
|---|---|
| id | Unique pseudonym, 1–32 letters, digits, underscores or hyphens |
| month | Due month in YYYY-MM |
| department | English department name |
| days | Days since last visit at snapshot |
| missed | Missed appointments in the preceding year |
| visits | Completed visits in the preceding year |
| value | Expected visit value in whole INR |
| churn | 1 for churn, 0 for return, blank for the single forecast month |

Use nonnegative integers up to seven digits. Supply at least 30 training rows, one later labeled month for testing and a newer unlabeled month for scoring. Both training and test sets need examples of both outcomes.

## Interpretation and limits

The browser fits L2-regularized logistic regression on standardized days, missed and visits. Scaling uses training rows only. The last labeled month is held out for ROC-AUC. Department filters change the displayed population without retraining. Risk bands use 30% and 60% cutoffs. Export respects the visible score filters on Overview and Patients.

Revenue at risk sums predicted probability times visit value. It is a scenario estimate. Follow-up suggestions are simple rules based on missed visits and recency. Synthetic performance does not establish accuracy, calibration or fairness on actual patients. Use only de-identified demonstration data. No authentication, clinical validation or secure storage is provided. Exports remain on disk.

## References

[RichWilliams772](https://github.com/RichWilliams772/patient-churn-analysis) and [OmkarrSurve](https://github.com/OmkarrSurve/Patient-CHurn-Analysis) informed the feature selection. This implementation generates its own records and trains locally. Neither reference repository nor its saved models are bundled.

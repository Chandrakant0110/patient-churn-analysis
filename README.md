# Careloop · Patient retention analytics

Can prior attendance and booking delay help identify patients who will miss their next appointment and remain absent for 30 days?

[Overview](docs/overview.png) · [Evaluation](docs/model.png) · [Metrics](reports/metrics.json) · [Prepared CSV](public/cohort.csv)

![Dashboard](docs/overview.png)

## Data and endpoint

Source: [Medical Appointment No Shows, version 5](https://www.kaggle.com/datasets/joniarroba/noshowappointments), Joni Hoppen / Aquarela Analytics, Vitória, Brazil. Original data and shared adaptations are licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Retain attribution, share adaptations under the same license and respect the noncommercial restriction. The source provides appointment attendance. The non-return label is derived here.

- Start with 110,527 appointments from April 29 to June 8, 2016. Exclude five bookings with negative lead times. Treat each distinct source patient identifier as one person.
- Collapse visits on the same day. Any attendance counts as a return. Use the longest booking lead on that date.
- For each patient select the first date booked at least one day ahead with an earlier observed attendance and 30 full days of subsequent observation. Six eligible appointment dates fall between May 2 and May 9.
- Score immediately before that date. Inputs are days since last attendance, earlier missed days, earlier attended days and advance booking days. The short observation window limits available history.
- Set churn to 1 only if no attendance occurs on the scheduled date or through day 30. A missed appointment followed by a return counts as retained. Care elsewhere and permanent provider departure are unobservable.

## Evaluation

Patient identifiers are hashed for deterministic ordering, replaced with sequential study IDs and omitted from model features. One row per person. This is a retrospective patient split across the same dates, with no prospective validation.

| Split | Patients | Purpose |
|---|---:|---|
| [Train](data/splits/train.csv) | 1,288 | Fit standardization, logistic regression and relative risk cutoffs |
| [Test](data/splits/test.csv) | 276 | Evaluate on separate patients |
| [Review](data/splits/review.csv) | 277 | Hide observed outcomes to demonstrate scoring |

The dashboard summarizes 186 non-returns among 1,564 labeled patients (11.9%). Review scores are retrospective examples. No financial estimates are inferred.

[Model weights](reports/model.json) use an intercept and four standardized inputs. Training uses 120 gradient steps, learning rate 0.4 and L2 penalty 0.01 excluding the intercept. Review bands start at the training median and 90th percentile. Ties are included.

The [test predictions](reports/holdout.csv) yield ROC-AUC **0.564**, indicating weak discrimination. Brier score is 0.1046 versus 0.1053 for a constant training-prevalence prediction. At the training P90 threshold, 9 of 35 flagged patients did not return (25.7% precision). This captured 9 of 33 events (27.3% recall), missing 24. These results do not establish clinical utility or a reduction in churn. [Review scores](reports/scores.csv) include illustrative rule-based suggestions only.

![Evaluation](docs/model.png)

## Run and reproduce

With Node 22.12+ run `npm ci`, `npm test`, then `npm run dev`. The browser fits the model from the prepared CSV. Run `npm run browser` with Chrome installed and the dev server at port 5173. Use `npm run build` to generate a static bundle.

To regenerate from the source, download version 5 from the Kaggle link above. Extract KaggleV2-May-2016.csv to a sibling folder named source-data outside the app. Run `npm run data` then `npm test`. The [preparation script](scripts/prepare.js) verifies the SHA-256 digest. The raw reproduction test skips when the original CSV is absent.

Imports use the prepared CSV header, unique study IDs and ISO dates. Assign each row to train, test or review. Leave review labels blank. Use de-identified data only. Imports stay in browser memory and reset on reload.

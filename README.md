# Careloop · Patient retention analytics

**[Open the live dashboard](https://patient-churn-analysis.vercel.app/)** · [Mobile preview](docs/mobile.png) · [Model results](reports/metrics.json)

Can prior attendance and booking delay help identify patients who will miss their next appointment and remain absent for 30 days?

Careloop examines 110,527 appointments in Vitória, Brazil. Among 1,564 eligible patients with visible outcomes, 186 (11.9%) had no recorded return within 30 days. The model ranked patients weakly on a separate test set (ROC-AUC 0.564).

![Dashboard](docs/overview.png)

## Explore the dashboard

| View | What to check |
|---|---|
| Overview | Compare all six dates with the last three. Tap or hover over the line to inspect each rate. |
| Cohorts | Inspect attendance counts and retention, then export the selected dates as CSV. |
| Model | Compare the baseline and fitted model, inspect feature weights and export threshold results. |

The date selector applies to labeled patients. The 277 review scores and held-out model metrics always cover their full sets. The metric guide explains these groups.

The [live dashboard](https://patient-churn-analysis.vercel.app/) uses only aggregate statistics from [the public build](dashboard/). The separate local app supports patient-level analysis, filtering, [CSV import](public/cohort.csv) and score export.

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

With Node 22.12+ run `npm ci`, `npm test`, then `npm run dev`. The browser fits the model from the prepared CSV. Run `npm run browser` with Chrome installed and the dev server at port 5173. The local build (`npm run build`) includes row-level data. Keep it private.

### Public build and checks

- Run `npm run build:public` to produce the aggregate dashboard in `dist-public/`. The Vercel project uses the contents of `dashboard/` and the root package manifest. Deploy the public version separately from the local app.
- Run `npm run audit:live` with Chrome installed to check the production site at 320, 390, 660, 768, 1024 and 1440 CSS pixels. Set `URL` to test a different build. The checks cover touch and mouse interactions, navigation, the metric guide, chart tooltips, date filtering, exports, layout and agreement with saved results.
- The public site uses [aggregate data](dashboard/src/summary.json) regenerated by `npm run data`. Rebuild and redeploy after changing the dataset.

To regenerate from the source, download version 5 from the Kaggle link above. Extract KaggleV2-May-2016.csv to a sibling folder named source-data outside the app. Run `npm run data` then `npm test`. The [preparation script](scripts/prepare.js) verifies the SHA-256 digest. The raw reproduction test skips when the original CSV is absent.

Imports use the prepared CSV header, unique study IDs and ISO dates. Assign each row to train, test or review. Leave review labels blank. Use de-identified data only. Imports stay in browser memory and reset on reload.

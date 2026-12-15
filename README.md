# Offer Lab

Offer Lab is a browser-based GTM engineering workspace for creating, pricing, and testing B2B offers. The Pipeline Sprint example uses illustrative assumptions. Create a new offer to work with your own buyer evidence.

The workflow draws on Alex Hormozi’s [offer creation training](https://www.acquisition.com/training/offers5), [acquisition training](https://www.acquisition.com/training/leads), and [money model concepts](https://www.acquisition.com/about-alex-hormozi-acquisition). The app’s scoring rubric, financial calculations, and experiment thresholds are its own implementation.

## Run locally

Requires Node.js 22 or later. The app has no runtime package dependencies or API keys.

```sh
npm run dev
```

Open http://127.0.0.1:4173. Set `OFFER_LAB_PORT` to change the port. The `dist/` directory can also be served by any static host.

## Publish on GitHub Pages

### Existing Pages site

Copy the contents of `dist/` to `offer-lab/` under the existing Pages publishing root. Publish that folder through the site's current workflow. Open the site's URL with `/offer-lab/` appended, including the trailing slash. To update the app, copy the latest `dist/` files into that folder.

### Dedicated project repository

Push this project to a GitHub repository with a `main` branch. Under **Settings → Pages → Build and deployment**, use either source.

- **Deploy from a branch** with `main` and `/(root)`. The root entry point opens the app in `dist/`.
- **GitHub Actions** and then run **Deploy Offer Lab to GitHub Pages** manually from **Actions**. The workflow runs the model tests and publishes the app at the project URL. [GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

Use the workspace JSON export and import to move saved offers between hosting origins. All app assets use relative URLs, and section navigation uses URL fragments.

## Workflow

1. Record the target segment, buyer, costly problem, buying signals, eligibility, exclusions, and evidence.
2. Rate the four value equation inputs on a 1–10 scale. Keep comparable rating anchors across versions.
3. Write the promise, delivery mechanism, proof, and offer stack. Add a guarantee, lead magnet, and genuine capacity or scope limits where applicable. Export the offer brief as Markdown.
4. Model upfront and continuation economics. Contribution subtracts expected refunds, variable fulfillment, and CAC. Margin uses net revenue as the denominator. The CAC ceiling is the acquisition spend that gives the target contribution margin at the stated assumptions.
5. Create an experiment, set a practical minimum lift and economic guardrails, lock an offer snapshot, and export the tracking spec. Record either per-arm aggregates or a CRM event CSV. Reconcile the data and use the readout to decide.

Projects, plans, and aggregates are saved in local browser storage per origin. The workspace menu exports and restores JSON backups. It can also rename the active offer. The app does not need access to a CRM account. Assign cohorts and send messages through your existing systems.

## Market testing strategy

- **Discovery and pilot** — Ask one ICP about actual buying triggers, alternatives, and blockers. Test a concrete call to action or paid pilot before committing to a large controlled test. Log objections and the evidence behind claims.
- **Assignment and measurement** — Randomize eligible accounts 50/50 using a persisted account-level assignment per test. Use the same audience rules and channel across both arms. Change one offer element and count each assigned account in its original arm. Measure the share that reaches a qualified opportunity within the attribution window. Verify event deduplication and CRM outcome reconciliation in staging.
- **Enrollment** — Set the baseline from a comparable cohort. Sample planning uses the normal approximation for equal arms, two-sided 5% significance, and 80% power. Reach the per-arm sample and minimum enrollment duration, then let the last assignment’s attribution window close. Set an enrollment end rule before launch. Avoid inspecting qualification lift to decide when to stop.
- **Decision** — Investigate a 50/50 sample-ratio mismatch at p < .01. The readout uses a pooled two-proportion z-test for qualification and an unpooled Wald 95% interval for absolute lift, with a minimum cell-count check. A positive variant must clear p < .05 and the practical lift threshold. The USD contribution floor and refund cap use observed point estimates after reconciliation. An observed lift and its interval should both inform rollout.
- **Rollout** — Stage the rollout, check delivery capacity, and monitor contribution and refunds on the next cohort. An inconclusive test can inform the design of a fresh test. Low-volume offers can use qualitative or paid pilots while they build sample.

### CRM events

Download the tracking JSON and CSV header from a locked experiment. Use one export per experiment with these columns.

```csv
event_id,account_id,offer_id,experiment_id,arm,event_name,occurred_at,amount_usd
```

- Use pseudonymous account IDs, globally unique event IDs in the export, arm `a` or `b`, and UTC timestamps such as `2025-01-01T09:00:00Z`. Send one `account_assigned` event per eligible account.
- Funnel events are `offer_exposed`, `opportunity_qualified`, and `deal_won`. Set `amount_usd` for `cash_collected`, `refund_issued`, `fulfillment_spend`, and `acquisition_spend`. Collect gross cash separately from refunds. Repeated transactions need separate event IDs.
- The cutoff includes its entire UTC day. Choose a completed day, then import the file. The app skips repeated event IDs with identical values, rejects conflicting IDs and arms, and aggregates on each account’s locked attribution window. It stores totals and dates in the browser. Replacing inputs resets reconciliation.

## Software checks

```sh
npm test
```

The test suite checks value and pricing formulas, sizing, lock snapshots, attribution and sample-ratio checks, positive and negative decision paths, CSV aggregation, and workspace import validation.

With the local server running and Chromium or Edge installed, run the browser smoke test. Set `BROWSER_PATH` for a custom executable and `OFFER_LAB_TEST_URL` for a custom local URL.

```sh
npm run test:browser
```

The smoke test creates an offer, updates the model, locks a plan, imports an event, reloads the workspace, verifies the offer brief, and checks mobile navigation. It saves screenshots under `.qa/`. Test each tracking export against a small CRM staging cohort before using it for a live decision.

To verify a GitHub Pages subpath locally, start the server with `OFFER_LAB_BASE_PATH=offer-lab` and run the browser test with `OFFER_LAB_TEST_URL=http://127.0.0.1:4173/offer-lab/`.

---

**Built by Stephen Stilwell**

GTM Engineering · Product Storytelling · Commercial Systems

[Website](https://stephenstilwell.com/) · [LinkedIn](https://www.linkedin.com/in/stilwellstephen/) · [GitHub](https://github.com/stephenstilwell) · [GTM Workbench](https://gtm-workbench-beta.vercel.app/)

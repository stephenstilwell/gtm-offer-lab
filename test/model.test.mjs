import assert from 'node:assert/strict';
import test from 'node:test';
import {
  boundNumber, demoOffer, economics, eventColumns, lockExperiment, newOffer, planIssues, progress,
  readout, restoreWorkspace, sampleSize, summarizeEvents, trackingSpec, valueScore
} from '../dist/model.js';

function matureExperiment() {
  const offer = demoOffer();
  const experiment = lockExperiment(offer.experiments[0], offer);
  Object.assign(experiment, { start: '2025-01-01', lastEnrollment: '2025-01-21', readDate: '2025-02-04', verified: true });
  experiment.arms = {
    a: { assigned: 1000, qualified: 80, won: 20, refunded: 0, revenue: 120000, refundAmount: 0, fulfillment: 44000, acquisition: 13000 },
    b: { assigned: 1000, qualified: 140, won: 35, refunded: 1, revenue: 210000, refundAmount: 6000, fulfillment: 77000, acquisition: 22750 }
  };
  return experiment;
}

test('value grows with outcome and confidence and falls as effort or delay increases', () => {
  const value = { outcome: 9, confidence: 8, delay: 3, effort: 2 };
  assert.equal(valueScore(value), 12);
  assert.equal(valueScore({ ...value, effort: 4 }), 6);
  assert.equal(valueScore({ ...value, delay: 6 }), 6);
  assert.ok(valueScore({ ...value, confidence: 9 }) > valueScore(value));
});

test('economics computes refunded cash, continuation, CAC ceiling, and capacity', () => {
  const inputs = { ...demoOffer().economics, monthlyPrice: 500, monthlyCost: 200, months: 4, projectedWins: 5 };
  const model = economics(inputs);
  assert.equal(model.revenue, 8000);
  assert.equal(model.netRevenue, 7600);
  assert.equal(model.contribution, 3950);
  assert.equal(model.maxCac, 2320);
  assert.equal(model.capacityFits, false);
  assert.equal(economics(newOffer('Blank').economics).margin, null);
  assert.equal(economics({ ...inputs, refund: 100 }).margin, null);
  assert.equal(progress(demoOffer()).economics, true);
  assert.equal(progress(newOffer('Blank')).economics, false);
});

test('two-proportion sizing uses absolute lift and rejects impossible estimates', () => {
  assert.equal(sampleSize(8, 4), 882);
  assert.ok(sampleSize(8, 2) > sampleSize(8, 4));
  assert.equal(sampleSize(0, 4), null);
  assert.equal(sampleSize(98, 2), null);
  assert.equal(sampleSize(8, 0), null);
  assert.throws(() => boundNumber('assigned', 1.5));
  assert.throws(() => boundNumber('revenue', Infinity));
});

test('locks a detached offer snapshot and exports stable tracking keys', () => {
  const offer = demoOffer();
  const plan = offer.experiments[0];
  assert.deepEqual(planIssues(plan), []);
  assert.equal(planIssues({ ...plan, variant: '  IMPROVE YOUR INBOUND LEAD ROUTING.  ' }).length, 1);
  const locked = lockExperiment(plan, offer);
  offer.builder.promise = 'A revised offer version';
  offer.name = 'Renamed';
  offer.experiments = [locked];
  assert.notEqual(locked.snapshot.builder.promise, offer.builder.promise);
  assert.equal(progress(offer).experiments, true);
  const spec = trackingSpec(offer, locked);
  assert.equal(spec.assignment.unit, 'account_id');
  assert.equal(spec.target_per_arm, 882);
  assert.match(spec.utm.utm_campaign, /^pipeline-sprint-/);
  assert.equal(spec.plan.variant, locked.variant);
});

test('waits for both enrollment and attribution, and rejects impossible observations', () => {
  const run = matureExperiment();
  assert.equal(readout({ ...run, status: 'draft' }).decision, 'Draft plan');
  assert.equal(readout({ ...run, lastEnrollment: '2025-01-20' }).decision, 'Collecting data');
  assert.equal(readout({ ...run, readDate: '2025-02-03' }).decision, 'Collecting data');
  assert.equal(readout({ ...run, readDate: '2030-02-03' }, '2025-02-04').decision, 'Check input data');
  const badDates = readout({ ...run, readDate: '2025-02-31' });
  assert.equal(badDates.decision, 'Collecting data');
  assert.equal(badDates.p, null);
  run.arms.b.assigned = 140;
  assert.equal(readout(run).decision, 'Investigate assignment');
  run.arms.b.qualified = 141;
  assert.equal(readout(run).decision, 'Check input data');
});

test('needs enough samples and outcomes for valid inference', () => {
  const run = matureExperiment();
  run.arms.a.assigned = run.arms.b.assigned = 800;
  assert.equal(readout(run).decision, 'Collecting data');
  run.arms.a.assigned = run.arms.b.assigned = 1000;
  for (const arm of Object.values(run.arms)) {
    Object.assign(arm, { qualified: 3, won: 0, refunded: 0, revenue: 0, refundAmount: 0, fulfillment: 0 });
  }
  assert.equal(readout(run).decision, 'Inconclusive');
  assert.equal(readout(run).p, null);
});

test('promotes significant practical lift only when commercial guardrails clear', () => {
  const run = matureExperiment();
  const result = readout(run);
  assert.equal(result.decision, 'Promote variant');
  assert.ok(Math.abs(result.difference - 6) < 1e-9);
  assert.ok(result.interval[0] < 6 && result.interval[1] > 6);
  assert.ok(result.p < .001);
  assert.equal(result.variant.contribution, 104.25);
  assert.equal(readout({ ...run, verified: false }).decision, 'Review guardrails');
  assert.equal(readout({ ...run, refundCap: 1 }).decision, 'Hold variant');
  assert.equal(readout({ ...run, contributionFloor: 110 }).decision, 'Hold variant');
  assert.equal(readout({ ...run, lift: 7 }).decision, 'Inconclusive');
  run.arms.b.qualified = 86;
  assert.equal(readout(run).decision, 'Inconclusive');
  run.arms.b.qualified = 37;
  assert.equal(readout(run).decision, 'Keep control');
  Object.assign(run.arms.b, { qualified: 140, won: 0, refunded: 0, revenue: 0, refundAmount: 0, fulfillment: 0 });
  assert.equal(readout(run).decision, 'Review guardrails');
});

test('event import deduplicates, counts unique accounts, and sums in-window USD cash', () => {
  const offer = demoOffer();
  const run = { ...lockExperiment(offer.experiments[0], offer), readDate: '2025-02-04' };
  const row = (id, account, arm, event, date, amount = '') => [id, account, offer.id, run.id, arm, event, `${date}T12:00:00Z`, amount].join(',');
  const control = '"control, inc."';
  const assigned = row('e1', control, 'a', 'account_assigned', '2025-01-01');
  const rows = [assigned, assigned,
    row('e2', control, 'a', 'opportunity_qualified', '2025-01-02'),
    row('e3', control, 'a', 'opportunity_qualified', '2025-01-03'),
    row('e4', control, 'a', 'deal_won', '2025-01-03'),
    row('e5', control, 'a', 'cash_collected', '2025-01-03', '10.01'),
    row('e6', control, 'a', 'cash_collected', '2025-01-04', '20.98'),
    row('e7', control, 'a', 'refund_issued', '2025-01-05', '10'),
    row('e8', control, 'a', 'cash_collected', '2025-01-16', '1000'),
    row('e9', 'variant', 'b', 'account_assigned', '2025-01-21'),
    row('e10', 'variant', 'b', 'acquisition_spend', '2025-01-21', '3.25'),
    row('e11', 'variant', 'b', 'opportunity_qualified', '2025-02-05')];
  const csv = (...extra) => [eventColumns.join(','), ...rows, ...extra].join('\r\n');
  const imported = summarizeEvents(csv(), offer, run);
  assert.equal(imported.duplicates, 1);
  assert.equal(imported.excluded, 2);
  assert.equal(imported.start, '2025-01-01');
  assert.equal(imported.lastEnrollment, '2025-01-21');
  assert.deepEqual(imported.arms.a, { assigned: 1, qualified: 1, won: 1, refunded: 1, revenue: 30.99, refundAmount: 10, fulfillment: 0, acquisition: 0 });
  assert.equal(imported.arms.b.acquisition, 3.25);
  assert.throws(() => summarizeEvents(csv(row('e1', 'variant', 'b', 'deal_won', '2025-01-24')), offer, run), /reused/);
  assert.throws(() => summarizeEvents(csv(row('e12', 'variant', 'a', 'offer_exposed', '2025-01-22')), offer, run), /consistent/);
  assert.throws(() => summarizeEvents(csv(row('e12', 'variant', 'b', 'deal_won', '2025-01-22')), offer, run), /out of order/);
});

test('round-trips offer versions and rejects corrupt workspace imports', () => {
  const offer = demoOffer();
  offer.experiments = [matureExperiment()];
  const payload = { version: 1, offers: [offer], selected: offer.id };
  assert.deepEqual(restoreWorkspace(JSON.parse(JSON.stringify(payload))), payload);
  assert.equal(restoreWorkspace({ ...payload, selected: 'missing' }).selected, offer.id);
  assert.throws(() => restoreWorkspace({ ...payload, version: 2 }));
  assert.throws(() => restoreWorkspace({ ...payload, offers: [offer, offer] }));
  assert.throws(() => restoreWorkspace({ ...payload, offers: [{ ...offer, id: '<script>' }] }));
  assert.throws(() => restoreWorkspace({ ...payload, offers: [{ ...offer, value: { ...offer.value, effort: 0 } }] }));
  const corrupt = structuredClone(payload);
  corrupt.offers[0].experiments[0].snapshot = null;
  assert.throws(() => restoreWorkspace(corrupt));
});

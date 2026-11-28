export const channels = ['Cold outreach', 'Warm outreach', 'Organic content', 'Paid acquisition', 'Partner referrals'];
export const segments = [
  { id: 'market', label: 'Market & ICP', description: 'Define the buyer, buying trigger, and qualification rules.' },
  { id: 'value', label: 'Value equation', description: 'Score the outcome, confidence, time, and buyer effort.' },
  { id: 'builder', label: 'Offer builder', description: 'Package the core offer, proof, and guarantee.' },
  { id: 'economics', label: 'Unit economics', description: 'Model contribution, CAC, and delivery capacity.' },
  { id: 'experiments', label: 'Experiments', description: 'Design a controlled test and log funnel results.' }
];

export function newOffer(name) {
  return {
    id: crypto.randomUUID(), name, demo: false,
    market: { segment: '', buyer: '', pain: '', trigger: '', qualify: '', exclude: '', evidence: '' },
    value: { outcome: 5, confidence: 5, delay: 5, effort: 5, rationale: '' },
    builder: { promise: '', mechanism: '', deliverables: '', bonuses: '', proof: '', guarantee: '', constraints: '', cta: '', magnet: '' },
    economics: { price: 0, delivery: 0, cac: 0, refund: 0, monthlyPrice: 0, monthlyCost: 0, months: 0, capacity: 0, projectedWins: 0, targetMargin: 30 },
    experiments: []
  };
}

export function newExperiment(name = 'Offer message test') {
  const empty = { assigned: 0, qualified: 0, won: 0, refunded: 0, revenue: 0, refundAmount: 0, fulfillment: 0, acquisition: 0 };
  return {
    id: crypto.randomUUID(), name, status: 'draft', snapshot: null, channel: channels[0], hypothesis: '', control: '', variant: '',
    baseline: 8, lift: 4, duration: 21, attribution: 14, refundCap: 10, contributionFloor: 0,
    start: '', lastEnrollment: '', readDate: '', arms: { a: { ...empty }, b: { ...empty } }, notes: '', verified: false
  };
}

export function demoOffer() {
  const offer = newOffer('Pipeline Sprint');
  Object.assign(offer, {
    demo: true,
    market: {
      segment: 'Series A B2B SaaS', buyer: 'VP Sales or Head of Revenue Operations',
      pain: 'Slow inbound follow-up and inconsistent lead routing cost the sales team qualified pipeline.',
      trigger: 'New VP Sales, rising inbound volume, or a CRM migration in the last 90 days.',
      qualify: '20–150 employees, HubSpot CRM, at least 100 inbound leads per month.',
      exclude: 'No CRM owner or fewer than 100 inbound leads per month.',
      evidence: 'Example discovery notes. Buyers report manual triage between marketing and sales and no shared SLA.'
    },
    value: { outcome: 9, confidence: 8, delay: 3, effort: 2, rationale: 'High-value pipeline outcome. A short pilot and a documented handoff reduce time and effort.' },
    builder: {
      promise: 'Get qualified inbound leads to the right rep in under five minutes within 21 days.',
      mechanism: 'A fixed-scope routing and follow-up sprint inside the customer’s existing HubSpot instance.',
      deliverables: 'Lead-routing audit\nProduction routing rules and SLA dashboard\nHandoff, training, and a rollback plan',
      bonuses: 'Lead response playbook\n30-day health check',
      proof: 'Example proof placeholder. Replace with a permissioned case study and before/after routing logs.',
      guarantee: 'If the agreed routing tests fail at handoff, we remediate at no additional charge for up to 14 days.',
      constraints: 'One CRM instance and two intake sources. Four sprints per month based on delivery capacity.',
      cta: 'Book a routing diagnostic', magnet: 'Inbound speed-to-lead scorecard'
    },
    economics: { price: 6000, delivery: 2200, cac: 650, refund: 5, monthlyPrice: 0, monthlyCost: 0, months: 0, capacity: 4, projectedWins: 3, targetMargin: 30 }
  });
  offer.experiments = [{
    ...newExperiment(), hypothesis: 'A specific speed-to-lead promise increases qualified opportunities per assigned account.',
    control: 'Improve your inbound lead routing.', variant: 'Route qualified leads to the right rep in under five minutes.'
  }];
  return offer;
}

export function valueScore(value) {
  return value.outcome * value.confidence / (value.delay * value.effort);
}

export function economics(input) {
  const revenue = input.price + input.monthlyPrice * input.months;
  const refunds = revenue * input.refund / 100;
  const netRevenue = revenue - refunds;
  const cost = input.delivery + input.monthlyCost * input.months;
  const contribution = netRevenue - cost - input.cac;
  const margin = netRevenue > 0 ? contribution / netRevenue * 100 : null;
  const maxCac = netRevenue * (1 - input.targetMargin / 100) - cost;
  const capacityFits = input.projectedWins <= input.capacity;
  return { revenue, refunds, netRevenue, cost, contribution, margin, maxCac, capacityFits };
}

export function progress(offer) {
  const filled = (object, keys) => keys.every(key => object[key].trim());
  const money = economics(offer.economics);
  return {
    market: filled(offer.market, ['segment', 'buyer', 'pain', 'trigger', 'qualify', 'exclude', 'evidence']),
    value: Boolean(offer.value.rationale.trim()),
    builder: filled(offer.builder, ['promise', 'mechanism', 'deliverables', 'proof', 'cta']),
    economics: offer.economics.price > 0 && money.margin !== null && money.margin >= offer.economics.targetMargin && money.capacityFits && offer.economics.capacity > 0,
    experiments: offer.experiments.some(experiment => experiment.status === 'locked')
  };
}

export function sampleSize(baseline, lift) {
  const p = baseline / 100;
  const difference = lift / 100;
  const q = p + difference;
  if (!(p > 0 && q < 1 && difference > 0)) return null;
  const mean = (p + q) / 2;
  return Math.ceil(((1.959964 * Math.sqrt(2 * mean * (1 - mean))
    + 0.841621 * Math.sqrt(p * (1 - p) + q * (1 - q))) / difference) ** 2);
}

export function planIssues(experiment) {
  const issues = [];
  if (!sampleSize(experiment.baseline, experiment.lift)) issues.push('Enter a baseline and minimum lift that sum to less than 100%.');
  if (![experiment.name, experiment.hypothesis, experiment.control, experiment.variant].every(value => value.trim())) {
    issues.push('Add a name, hypothesis, and both messages.');
  } else if (experiment.control.trim().toLowerCase() === experiment.variant.trim().toLowerCase()) {
    issues.push('Use different messages for the two arms.');
  }
  return issues;
}

const day = 86_400_000;
function dateNumber(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value ? parsed : NaN;
}

function twoSidedP(z) {
  const x = Math.abs(z);
  const t = 1 / (1 + 0.2316419 * x);
  const tail = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * t
    * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return Math.min(1, 2 * tail);
}

function armMetrics(arm) {
  const contribution = arm.revenue - arm.refundAmount - arm.fulfillment - arm.acquisition;
  return {
    rate: arm.assigned ? arm.qualified / arm.assigned : null,
    contribution: arm.assigned ? contribution / arm.assigned : null,
    refund: arm.won ? arm.refunded / arm.won * 100 : null
  };
}

export function readout(experiment, today = new Date().toISOString().slice(0, 10)) {
  const { a, b } = experiment.arms;
  const control = armMetrics(a);
  const variant = armMetrics(b);
  const difference = control.rate !== null && variant.rate !== null ? (variant.rate - control.rate) * 100 : null;
  const result = { control, variant, difference, p: null, interval: null, srm: null, decision: 'Collecting data', issues: [] };
  if (experiment.status !== 'locked') return { ...result, decision: 'Draft plan' };
  const target = sampleSize(experiment.baseline, experiment.lift);
  const start = dateNumber(experiment.start);
  const last = dateNumber(experiment.lastEnrollment);
  const read = dateNumber(experiment.readDate);
  for (const [label, arm] of [['Control', a], ['Variant', b]]) {
    if (arm.qualified > arm.assigned || arm.won > arm.qualified || arm.refunded > arm.won || arm.refundAmount > arm.revenue
      || (!arm.won && (arm.revenue || arm.refundAmount || arm.fulfillment)) || (!arm.assigned && arm.acquisition)) {
      result.issues.push(`${label} has inconsistent funnel counts or cash totals.`);
    }
  }
  if (result.issues.length) return { ...result, decision: 'Check input data' };
  if (![start, last, read].every(Number.isFinite)) result.issues.push('Enter the first and last assignment dates and the data cutoff.');
  else if (last < start || read < last || read > dateNumber(today)) {
    return { ...result, decision: 'Check input data', issues: ['Use chronological dates through today.'] };
  } else if (last - start < (experiment.duration - 1) * day || read - last < experiment.attribution * day) {
    result.issues.push('Complete the enrollment period and let the last enrolled account finish its attribution window.');
  }
  const total = a.assigned + b.assigned;
  const srm = total >= 20 ? twoSidedP((a.assigned - b.assigned) / Math.sqrt(total)) : null;
  result.srm = srm;
  if (srm !== null && srm < 0.01) return { ...result, decision: 'Investigate assignment', issues: ['Observed split differs from the planned 50/50 allocation (p < .01).'] };
  if (!target || Math.min(a.assigned, b.assigned) < target) result.issues.push(`Enroll at least ${target ?? 'the planned number of'} accounts per arm.`);
  if (result.issues.length) return result;
  const pooled = (a.qualified + b.qualified) / total;
  if (Math.min(a.assigned * pooled, a.assigned * (1 - pooled), b.assigned * pooled, b.assigned * (1 - pooled),
    a.qualified, b.qualified, a.assigned - a.qualified, b.assigned - b.qualified) < 5) {
    return { ...result, decision: 'Inconclusive', issues: ['Too few outcomes for the normal approximation.'] };
  }
  const standardError = Math.sqrt(pooled * (1 - pooled) * (1 / a.assigned + 1 / b.assigned));
  const intervalError = 1.959964 * 100 * Math.sqrt(control.rate * (1 - control.rate) / a.assigned + variant.rate * (1 - variant.rate) / b.assigned);
  result.p = twoSidedP((variant.rate - control.rate) / standardError);
  result.interval = [difference - intervalError, difference + intervalError];
  if (result.p < 0.05 && difference < 0) return { ...result, decision: 'Keep control' };
  if (result.p >= 0.05 || difference < experiment.lift) {
    return { ...result, decision: 'Inconclusive', issues: ['The variant did not clear both the significance and minimum lift thresholds.'] };
  }
  if (variant.refund === null) return { ...result, decision: 'Review guardrails', issues: ['No variant wins are available to measure the refund rate.'] };
  if (!experiment.verified) return { ...result, decision: 'Review guardrails', issues: ['Reconcile the cash, spend, and refund totals before promoting the variant.'] };
  if (variant.refund > experiment.refundCap || variant.contribution < experiment.contributionFloor) {
    return { ...result, decision: 'Hold variant', issues: ['Variant refund rate or contribution per assigned account breached a guardrail.'] };
  }
  return { ...result, decision: 'Promote variant' };
}

export function lockExperiment(experiment, offer) {
  return {
    ...experiment, status: 'locked',
    snapshot: { lockedAt: new Date().toISOString(), offer: offer.name, market: { ...offer.market },
      value: { ...offer.value }, builder: { ...offer.builder }, economics: { ...offer.economics } }
  };
}

export const experimentBounds = { baseline: [0.01, 99], lift: [0.01, 99], duration: [1, 365], attribution: [1, 365],
  refundCap: [0, 100], contributionFloor: [-1e7, 1e7] };
export const economicBounds = { price: [0, 1e9], delivery: [0, 1e9], cac: [0, 1e9], refund: [0, 100], monthlyPrice: [0, 1e9],
  monthlyCost: [0, 1e9], months: [0, 120], capacity: [0, 1e6], projectedWins: [0, 1e6], targetMargin: [0, 100] };
const integers = new Set(['duration', 'attribution', 'months', 'capacity', 'projectedWins', 'assigned', 'qualified', 'won', 'refunded', 'outcome', 'confidence', 'delay', 'effort']);

export function boundNumber(key, value, bounds = [0, 1e12]) {
  if (typeof value !== 'number' && typeof value !== 'string') throw new Error('Invalid numeric field.');
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < bounds[0] || numeric > bounds[1] || (integers.has(key) && !Number.isInteger(numeric))) {
    throw new Error(`${key} must be ${integers.has(key) ? 'a whole number' : 'a number'} between ${bounds[0]} and ${bounds[1]}.`);
  }
  return numeric;
}

function checkShape(record, template, bounds = {}) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('Expected a record.');
  return Object.fromEntries(Object.entries(template).map(([key, fallback]) => {
    const value = key === 'verified' && record[key] === undefined ? fallback : record[key];
    if (typeof fallback === 'number') {
      if (typeof value !== 'number') throw new Error(`Expected a number for ${key}.`);
      return [key, boundNumber(key, value, bounds[key])];
    }
    if (typeof value !== typeof fallback || (typeof value === 'string' && value.length > 8000)) throw new Error(`Invalid field: ${key}.`);
    return [key, value];
  }));
}

export function restoreWorkspace(payload) {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.offers) || !payload.offers.length || payload.offers.length > 100) {
    throw new Error('Choose an Offer Lab workspace JSON file with 1–100 offers.');
  }
  const checkId = (id, seen) => {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(id) || seen.has(id)) throw new Error('Invalid or duplicate record ID.');
    seen.add(id);
    return id;
  };
  const criteria = newOffer('');
  const experimentTemplate = newExperiment('');
  const scoreBounds = Object.fromEntries(['outcome', 'confidence', 'delay', 'effort'].map(key => [key, [1, 10]]));
  const checkName = name => {
    if (typeof name !== 'string' || !name.trim() || name.length > 100) throw new Error('Names must contain 1–100 characters.');
    return name;
  };
  const offerIds = new Set();
  const offers = payload.offers.map(offer => {
    if (!Array.isArray(offer?.experiments) || offer.experiments.length > 100) throw new Error('Invalid experiment collection.');
    const experimentIds = new Set();
    return {
      ...checkShape(offer, criteria),
      id: checkId(offer.id, offerIds),
      name: checkName(offer.name),
      market: checkShape(offer.market, criteria.market),
      value: checkShape(offer.value, criteria.value, scoreBounds),
      builder: checkShape(offer.builder, criteria.builder),
      economics: checkShape(offer.economics, criteria.economics, economicBounds),
      experiments: offer.experiments.map(experiment => {
        const validated = {
          ...checkShape(experiment, experimentTemplate, experimentBounds),
          id: checkId(experiment.id, experimentIds), name: checkName(experiment.name),
          arms: { a: checkShape(experiment.arms?.a, experimentTemplate.arms.a), b: checkShape(experiment.arms?.b, experimentTemplate.arms.b) }
        };
        if (!channels.includes(validated.channel) || !['draft', 'locked'].includes(validated.status)) throw new Error('Invalid experiment status or channel.');
        if (validated.status === 'locked') {
          if (!experiment.snapshot || planIssues(validated).length) throw new Error('Invalid locked experiment.');
          validated.snapshot = {
            ...checkShape(experiment.snapshot, { offer: '', lockedAt: '' }),
            market: checkShape(experiment.snapshot.market, criteria.market),
            value: checkShape(experiment.snapshot.value, criteria.value, scoreBounds),
            builder: checkShape(experiment.snapshot.builder, criteria.builder),
            economics: checkShape(experiment.snapshot.economics, criteria.economics, economicBounds)
          };
        } else validated.snapshot = null;
        return validated;
      })
    };
  });
  return { version: 1, offers, selected: offers.some(offer => offer.id === payload.selected) ? payload.selected : offers[0].id };
}

export function trackingSpec(offer, experiment) {
  const slug = (experiment.snapshot?.offer ?? offer.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'offer';
  return {
    version: 1, offer_id: offer.id, experiment_id: experiment.id, channel: experiment.channel,
    assignment: { unit: 'account_id', split: { a: 0.5, b: 0.5 }, method: 'Hash experiment_id plus stable account_id. Persist the first assignment before exposure. Suppress both-arm contact enrollment.' },
    utm: { utm_source: experiment.channel.toLowerCase().replaceAll(' ', '_'), utm_medium: 'offer_test',
      utm_campaign: `${slug}-${experiment.id.slice(0, 8)}`, utm_content: { a: 'control', b: 'variant' } },
    crm_fields: ['account_id', 'offer_id', 'experiment_id', 'arm', 'assigned_at', 'qualified_at', 'won_at', 'refunded_at'],
    events: eventNames,
    csv_columns: eventColumns,
    currency: 'USD',
    primary_metric: 'Distinct assigned accounts with a qualified opportunity within the attribution window / distinct assigned accounts.',
    counting: 'Retain all assigned eligible accounts in their original arm. Deduplicate events by event_id and count each funnel outcome once per account.',
    cash: 'Record collected cash, refunds, variable fulfillment, and attributable acquisition spend as separate events with nonnegative amount_usd.',
    attribution_days: experiment.attribution, target_per_arm: sampleSize(experiment.baseline, experiment.lift),
    plan: { hypothesis: experiment.hypothesis, control: experiment.control, variant: experiment.variant,
      baseline_percent: experiment.baseline, minimum_lift_pp: experiment.lift, enrollment_days: experiment.duration,
      refund_cap_percent: experiment.refundCap, contribution_floor_usd: experiment.contributionFloor, snapshot: experiment.snapshot }
  };
}

export const eventColumns = ['event_id', 'account_id', 'offer_id', 'experiment_id', 'arm', 'event_name', 'occurred_at', 'amount_usd'];
const cashEvents = { cash_collected: 'revenue', refund_issued: 'refundAmount', fulfillment_spend: 'fulfillment', acquisition_spend: 'acquisition' };
const eventNames = ['account_assigned', 'offer_exposed', 'opportunity_qualified', 'deal_won', ...Object.keys(cashEvents)];

function csvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  const finishCell = () => { row.push(cell.trim()); cell = ''; closed = false; };
  const finishRow = () => { finishCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else cell += char;
    } else if (char === ',') finishCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      finishRow();
    } else if (char === '"' && !cell && !closed) quoted = true;
    else {
      if (char === '"' || closed) throw new Error('CSV contains an invalid quoted field.');
      cell += char;
    }
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field.');
  finishRow();
  return rows;
}

export function summarizeEvents(text, offer, experiment, today = new Date().toISOString().slice(0, 10)) {
  const cutoff = dateNumber(experiment.readDate);
  if (experiment.status !== 'locked' || !Number.isFinite(cutoff) || cutoff > dateNumber(today)) {
    throw new Error('Lock the plan and enter a data cutoff through today before importing events.');
  }
  const [header, ...rows] = csvRows(text.replace(/^\uFEFF/, ''));
  if (!header || header.length !== eventColumns.length || new Set(header).size !== eventColumns.length || !eventColumns.every(key => header.includes(key))) {
    throw new Error('CSV columns must match the tracking spec.');
  }
  const byAccount = new Map();
  const seen = new Map();
  let duplicates = 0;
  let excluded = 0;
  for (const [index, row] of rows.entries()) {
    const error = message => new Error(`CSV record ${index + 2}: ${message}`);
    if (row.length !== header.length) throw error('Column count differs from the header.');
    const event = Object.fromEntries(header.map((key, i) => [key, row[i]]));
    if (event.offer_id !== offer.id || event.experiment_id !== experiment.id) throw error('Offer or experiment ID differs from the active plan.');
    if (!event.event_id || !event.account_id || !['a', 'b'].includes(event.arm) || !eventNames.includes(event.event_name)) {
      throw error('Event ID, account ID, arm, or event name is invalid.');
    }
    const timestamp = Date.parse(event.occurred_at);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(event.occurred_at)
      || !Number.isFinite(timestamp) || !Number.isFinite(dateNumber(event.occurred_at.slice(0, 10)))) throw error('Use ISO 8601 timestamps in UTC.');
    const cash = cashEvents[event.event_name];
    const cashText = event.amount_usd;
    if (cash ? !/^\d{1,12}(?:\.\d{1,2})?$/.test(cashText) : cashText && cashText !== '0') {
      throw error('Provide a nonnegative USD amount for cash and spend events only.');
    }
    const signature = JSON.stringify(row);
    if (seen.has(event.event_id)) {
      if (seen.get(event.event_id) !== signature) throw error('Event ID is reused with different values.');
      duplicates++;
      continue;
    }
    seen.set(event.event_id, signature);
    if (timestamp >= cutoff + day) { excluded++; continue; }
    if (!byAccount.has(event.account_id)) byAccount.set(event.account_id, []);
    byAccount.get(event.account_id).push({ ...event, timestamp, cash, amount: Math.round(Number(cashText) * 100) });
  }
  const arms = newExperiment().arms;
  let first = Infinity;
  let last = -Infinity;
  for (const [id, events] of byAccount) {
    const assignments = events.filter(event => event.event_name === 'account_assigned');
    if (assignments.length !== 1 || events.some(event => event.arm !== assignments[0].arm)) {
      throw new Error(`Account "${id}" must have one assignment and a consistent arm.`);
    }
    const assignment = assignments[0];
    first = Math.min(first, assignment.timestamp);
    last = Math.max(last, assignment.timestamp);
    const arm = arms[assignment.arm];
    arm.assigned++;
    const eligible = events.filter(event => event.timestamp >= assignment.timestamp && event.timestamp <= assignment.timestamp + experiment.attribution * day);
    excluded += events.length - eligible.length;
    const earliest = name => eligible.reduce((date, event) => event.event_name === name ? Math.min(date, event.timestamp) : date, Infinity);
    const qualified = earliest('opportunity_qualified');
    const won = earliest('deal_won');
    const refunded = earliest('refund_issued');
    if ((Number.isFinite(won) && (!Number.isFinite(qualified) || won < qualified)) ||
      (Number.isFinite(refunded) && (!Number.isFinite(won) || refunded < won))) {
      throw new Error(`Account "${id}" has funnel events out of order.`);
    }
    arm.qualified += Number.isFinite(qualified) ? 1 : 0;
    arm.won += Number.isFinite(won) ? 1 : 0;
    arm.refunded += Number.isFinite(refunded) ? 1 : 0;
    for (const event of eligible) if (event.cash) arm[event.cash] += event.amount;
  }
  if (!Number.isFinite(first)) throw new Error('The CSV contains no assignments through the chosen cutoff.');
  for (const arm of Object.values(arms)) {
    for (const key of Object.values(cashEvents)) {
      if (!Number.isSafeInteger(arm[key])) throw new Error('An aggregate cash total exceeds the supported range.');
      arm[key] = boundNumber(key, arm[key] / 100);
    }
  }
  const isoDate = time => new Date(time).toISOString().slice(0, 10);
  return { arms, start: isoDate(first), lastEnrollment: isoDate(last), duplicates, excluded };
}

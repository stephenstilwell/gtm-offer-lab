import {
  boundNumber, channels, demoOffer, economicBounds, economics, eventColumns, experimentBounds, lockExperiment,
  newExperiment, newOffer, planIssues, progress, readout, restoreWorkspace, sampleSize, segments, summarizeEvents, trackingSpec, valueScore
} from './model.js';

const icons = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  market: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  value: '<path d="M3 13h4l3-7 4 12 3-5h4"/>',
  builder: '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  economics: '<path d="M3 4v16h18M7 15l4-4 3 2 6-7"/>',
  experiments: '<path d="M9 3h6m-5 0v6l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 14h8"/>',
  guide: '<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
};
const icon = (name, size = 19) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const formatMoney = value => value === null ? '—' : money.format(value);
const formatNumber = value => value === null ? '—' : number.format(value);
const formatPct = value => value === null ? '—' : `${formatNumber(value)}%`;
const pValue = value => value === null ? '—' : value < 0.001 ? '<0.001' : value.toFixed(3);
const storageKey = 'offer-lab.workspace.v1';
const routes = [{ id: 'overview', label: 'Overview' }, ...segments, { id: 'guide', label: 'Testing strategy' }];
const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
let storageError = false;
let loadWarning = '';
let workspace;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) workspace = restoreWorkspace(JSON.parse(saved));
} catch {
  loadWarning = 'Saved workspace data could not be opened. Export this session before closing it.';
  storageError = true;
}
if (!workspace) {
  const demo = demoOffer();
  workspace = { version: 1, offers: [demo], selected: demo.id };
}
let page = routes.some(route => `#${route.id}` === location.hash) ? location.hash.slice(1) : 'overview';
let experimentId;
let openMenu = false;
let noticeTimer;
let pendingImport;
let pendingEvents;
let dialogOpener;

const current = () => workspace.offers.find(offer => offer.id === workspace.selected);
const currentExperiment = () => current().experiments.find(item => item.id === experimentId) ?? current().experiments[0];

function flash(message) {
  notice.textContent = message;
  notice.classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => notice.classList.remove('visible'), 4200);
}

function persist(data = workspace) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
    storageError = false;
    loadWarning = '';
    return true;
  } catch {
    if (!storageError) flash('Browser storage is unavailable. Export a backup before closing.');
    storageError = true;
    return false;
  } finally {
    const status = document.querySelector('#storage-status');
    if (status) status.textContent = storageError ? 'Session only' : 'Local workspace';
  }
}

function go(id) {
  if (!routes.some(route => route.id === id)) return;
  openMenu = false;
  page = id;
  if (location.hash !== `#${id}`) history.pushState({}, '', `#${id}`);
  render();
  document.querySelector('#main').focus();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => {
  const target = location.hash.slice(1) || 'overview';
  if (routes.some(route => route.id === target) && page !== target) go(target);
});

const stateLabel = (text, tone = '') => `<span class="pill ${tone}">${escape(text)}</span>`;
const button = (text, action, { kind = 'secondary', glyph } = {}) => `<button type="button" class="button ${kind}" data-action="${action}">${glyph ? icon(glyph, 17) : ''}${escape(text)}</button>`;
const routeLink = (text, id, kind = 'secondary') => `<a class="button ${kind}" href="#${id}" data-route="${id}">${escape(text)}</a>`;
const navItem = (id, label) => `<a class="nav-item ${page === id ? 'active' : ''}" href="#${id}" data-route="${id}" ${page === id ? 'aria-current="page"' : ''}>${icon(id)}<span>${label}</span></a>`;

function title(name, description, actions = '') {
  return `<header class="page-title"><div><h1>${escape(name)}</h1><p>${escape(description)}</p></div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</header>`;
}

function metric(label, value, detail, glyph, id = '') {
  return `<article class="metric card"><div class="metric-heading"><span class="metric-icon">${icon(glyph, 18)}</span><span>${label}</span></div><strong ${id ? `id="${id}"` : ''}>${escape(value)}</strong><p>${escape(detail)}</p></article>`;
}

function field(scope, key, label, value, options = {}) {
  const { help = '', placeholder = '', multiline = false, bounds, readonly = false, type = 'text', max = 8000, whole = false } = options;
  const id = `${scope}-${key}`;
  const input = `id="${id}" data-field="${scope}.${key}" ${readonly ? 'readonly' : ''} ${help ? `aria-describedby="${id}-help"` : ''} placeholder="${escape(placeholder)}"`;
  return `<div class="field"><label for="${id}">${escape(label)}</label>${multiline
    ? `<textarea ${input} maxlength="${max}" rows="3">${escape(value)}</textarea>`
    : `<input ${input} type="${type}" value="${escape(value)}" ${bounds
      ? `min="${bounds[0]}" max="${bounds[1]}" step="${whole ? 1 : 'any'}" required` : `maxlength="${max}"`}>`}
    ${help ? `<small id="${id}-help">${escape(help)}</small>` : ''}</div>`;
}

function overview(offer) {
  const completion = progress(offer);
  const done = Object.values(completion).filter(Boolean).length;
  const next = segments.find(step => !completion[step.id]) ?? segments.at(-1);
  const model = economics(offer.economics);
  return `${title('Offer workspace', 'Build, price, and validate offers in one place.', button('New offer', 'new-offer', { kind: 'primary', glyph: 'plus' }))}
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-art" aria-hidden="true"><i></i><i></i><i></i><i></i><span>✳</span></div>
      <div class="hero-content"><div class="hero-label">${offer.demo ? 'Example offer' : 'Active offer'}</div><h2 id="hero-title">${escape(offer.name)}</h2>
      <p>${escape(offer.builder.promise || 'Define the outcome your buyer will pay to achieve.')}</p>
      <div class="hero-actions">${routeLink('Edit offer', 'builder', 'white')}${button('Export brief', 'export-brief', { kind: 'glass', glyph: 'download' })}</div></div>
    </section>
    <div class="metric-grid">
      ${metric('Value score', formatNumber(valueScore(offer.value)), 'Based on your four ratings', 'value')}
      ${metric('Contribution margin', formatPct(model.margin), 'After acquisition, delivery, and refunds', 'economics')}
      ${metric('Test readiness', `${done} of 5`, completion.experiments ? 'At least one experiment plan locked' : 'Workflow steps complete', 'experiments')}
    </div>
    <div class="overview-grid">
      <section class="card workflow"><div class="card-heading"><div><h2>Offer workflow</h2><p>From buyer research to a measurable test.</p></div>${stateLabel(`${done}/5 complete`, 'purple')}</div>
        <div class="workflow-list">${segments.map(step => `<a class="workflow-row" href="#${step.id}" data-route="${step.id}">
          <span class="row-icon ${completion[step.id] ? 'complete' : ''}">${icon(completion[step.id] ? 'check' : step.id, 18)}</span>
          <span class="row-copy"><strong>${step.label}</strong><small>${step.description}</small></span>
          ${completion[step.id] ? stateLabel('Complete', 'green') : stateLabel('To do')}
          <span class="row-chevron">${icon('chevron', 16)}</span></a>`).join('')}</div>
      </section>
      <aside class="overview-aside">
        <section class="card next-card"><span class="large-icon">${icon(next.id, 22)}</span><h2>${done === 5 ? 'Review your experiments' : `Next up · ${next.label}`}</h2>
          <p>${done === 5 ? 'Log observations and check whether an offer variant is ready to roll out.' : next.description}</p>${routeLink(done === 5 ? 'View experiments' : 'Continue workflow', next.id, 'primary')}</section>
        <section class="card offer-details"><h2>Offer brief</h2><dl><div><dt>Target segment</dt><dd>${escape(offer.market.segment || 'Add a target segment')}</dd></div><div><dt>Entry price</dt><dd>${offer.economics.price ? formatMoney(offer.economics.price) : 'Set an entry price'}</dd></div><div><dt>Primary CTA</dt><dd>${escape(offer.builder.cta || 'Add an action')}</dd></div></dl></section>
      </aside>
    </div>`;
}

function market(offer) {
  const fields = [
    ['segment', 'Target segment', 'Series A B2B SaaS'],
    ['buyer', 'Buyer and buying committee', 'VP Sales, RevOps lead, CRM owner'],
    ['pain', 'Costly problem', 'Describe the problem and what it costs today.'],
    ['trigger', 'Buying triggers', 'What changed that makes this a priority now?'],
    ['qualify', 'Qualification rules', 'List observable account-level eligibility criteria.'],
    ['exclude', 'Disqualifiers', 'List the accounts you should suppress before assignment.'],
    ['evidence', 'Evidence and source notes', 'Log interviews, lost deals, CRM findings, or links with dates.']
  ];
  return `${title('Market & ICP', 'Choose a reachable segment with a problem worth paying to solve.')}`
    + `<section class="card form-card"><div class="card-heading"><div><h2>Buyer profile</h2><p>Define who enters the campaign and who stays out.</p></div></div>
    <div class="form-grid">${fields.map(([key, label, placeholder], i) => field('market', key, label, offer.market[key], {
      placeholder, multiline: i > 1
    })).join('')}</div></section>`;
}

const valueFields = [
  ['outcome', 'Dream outcome', 'How much does the buyer want the result?'],
  ['confidence', 'Perceived likelihood', 'How likely does the buyer think success is?'],
  ['delay', 'Time delay', 'How long until the buyer gets the result? Higher means slower.'],
  ['effort', 'Effort and sacrifice', 'How hard is it for the buyer to get the result? Higher means harder.']
];

function valuePage(offer) {
  return `${title('Value equation', 'Capture how your buyer judges the outcome and the friction of getting there.')}
    <div class="editor-grid"><section class="card form-card"><div class="card-heading"><div><h2>Rate the offer</h2><p>Use a 1–10 rubric and record the evidence behind each rating.</p></div></div>
    <div class="rating-grid">${valueFields.map(([key, label, help]) => `<div class="rating">
      <div><label for="value-${key}">${label}</label><output id="rating-${key}" for="value-${key}">${offer.value[key]}</output></div>
      <input id="value-${key}" type="range" min="1" max="10" step="1" value="${offer.value[key]}" data-field="value.${key}" aria-describedby="rating-help-${key}">
      <small id="rating-help-${key}">${help}</small></div>`).join('')}</div>
    <div class="form-grid single">${field('value', 'rationale', 'Evidence and rationale', offer.value.rationale, { multiline: true, placeholder: 'Which proof raises confidence? What still slows buyers down?' })}</div></section>
    <aside class="card summary-panel"><span class="large-icon">${icon('value', 22)}</span><h2>Perceived value</h2>
      <p class="summary-number" id="value-score">${formatNumber(valueScore(offer.value))}</p>
      <p class="fraction"><span>Outcome × likelihood</span><span>Time delay × effort</span></p>
      <p>Compare ratings across versions of the same offer. Confirm the inputs with buyer evidence.</p></aside></div>`;
}

function builder(offer) {
  const fields = [
    ['promise', 'Outcome promise', 'State a measurable outcome and a realistic timeframe.'],
    ['mechanism', 'Delivery mechanism', 'How will you produce the outcome?'],
    ['deliverables', 'Core deliverables', 'List deliverables tied to buyer obstacles, one per line.'],
    ['bonuses', 'Bonuses', 'Add optional extras that remove buyer friction, one per line.'],
    ['proof', 'Proof and evidence', 'Use permissioned testimonials, case studies, or operating data.'],
    ['guarantee', 'Guarantee terms', 'Describe eligibility, remedy, and deadline.'],
    ['constraints', 'Scope and capacity', 'Document real inventory, scope, or time limits.'],
    ['magnet', 'Lead magnet', 'Offer a useful diagnostic, template, or sample.'],
    ['cta', 'Primary call to action', 'Book a routing diagnostic']
  ];
  return `${title('Offer builder', 'Turn the buyer’s desired outcome into a package you can deliver.', button('Export brief', 'export-brief', { glyph: 'download' }))}
    <section class="card form-card"><div class="card-heading"><div><h2>Offer stack</h2><p>Connect each deliverable to a purchase objection or implementation barrier.</p></div></div>
    <div class="form-grid">${fields.map(([key, label, placeholder]) => field('builder', key, label, offer.builder[key], {
      placeholder, multiline: key !== 'cta' && key !== 'magnet'
    })).join('')}</div></section>`;
}

const economicFields = [
  ['price', 'Entry price ($)', 'Upfront cash collected per new customer.'],
  ['delivery', 'Upfront delivery cost ($)', 'Variable fulfillment cost per new customer.'],
  ['cac', 'Acquisition cost ($)', 'Fully allocated acquisition spend per new customer.'],
  ['refund', 'Expected cash refunded (%)', 'Share of gross modeled cash expected to be refunded.'],
  ['monthlyPrice', 'Recurring revenue per month ($)', 'Optional continuation or upsell priced monthly.'],
  ['monthlyCost', 'Recurring cost per month ($)', 'Variable fulfillment cost for each paid month.'],
  ['months', 'Paid months modeled', 'Enter zero for a one-time offer.'],
  ['targetMargin', 'Target contribution margin (%)', 'Measured on revenue after refunds.'],
  ['capacity', 'Monthly delivery capacity (wins)', 'Use the number of new customers your team can onboard.'],
  ['projectedWins', 'Projected monthly wins', 'Use the same cohort period as capacity.']
];

function unitSummary(input) {
  const result = economics(input);
  return `<p class="summary-number">${formatMoney(result.contribution)}</p><p>Contribution per acquired customer</p>
    <dl class="stat-list"><div><dt>Net revenue</dt><dd>${formatMoney(result.netRevenue)}</dd></div>
    <div><dt>Contribution margin</dt><dd>${formatPct(result.margin)}</dd></div>
    <div><dt>CAC ceiling at target</dt><dd>${formatMoney(result.maxCac)}</dd></div>
    <div><dt>Monthly capacity used</dt><dd>${formatNumber(input.projectedWins)} / ${formatNumber(input.capacity)}</dd></div></dl>
    ${result.maxCac < 0 ? stateLabel('Target margin needs lower costs or more revenue', 'amber') : ''}
    ${result.capacityFits ? '' : stateLabel('Projected wins exceed capacity', 'amber')}`;
}

function economicsPage(offer) {
  const api = location.hostname.endsWith('.vercel.app') ? button('Automate pricing', 'pricing-api') : '';
  return `${title('Unit economics', 'Price the front-end offer and model the economics of continuation.', api)}
    <div class="editor-grid"><section class="card form-card"><div class="card-heading"><div><h2>Model assumptions</h2><p>Enter per-customer amounts in USD.</p></div></div>
    <div class="form-grid">${economicFields.map(([key, label, help]) => field('economics', key, label, offer.economics[key], {
      type: 'number', bounds: economicBounds[key], help, whole: ['months', 'capacity', 'projectedWins'].includes(key)
    })).join('')}</div></section>
    <aside class="card summary-panel"><span class="large-icon">${icon('economics', 22)}</span><h2>Contribution model</h2><div id="unit-summary">${unitSummary(offer.economics)}</div></aside></div>`;
}

const planFields = [
  ['baseline', 'Baseline qualification rate (%)', 'Use historical qualified opportunities per assigned account.'],
  ['lift', 'Minimum lift (percentage points)', 'The smallest absolute improvement worth shipping.'],
  ['duration', 'Minimum enrollment days', 'Run through normal weekday and channel cycles.'],
  ['attribution', 'Attribution window (days)', 'Count outcomes through this many days after each assignment.'],
  ['refundCap', 'Maximum refund rate (%)', 'Share of won accounts in the variant with a refund.'],
  ['contributionFloor', 'Minimum contribution per assigned account ($)', 'Gross collected cash minus refunds, fulfillment, and acquisition, divided by assigned accounts.']
];
const armFields = [
  ['assigned', 'Assigned accounts'], ['qualified', 'Qualified accounts'], ['won', 'Won accounts'],
  ['refunded', 'Refunded accounts'], ['revenue', 'Gross collected cash ($)'], ['refundAmount', 'Refund amounts ($)'],
  ['fulfillment', 'Fulfillment spend ($)'], ['acquisition', 'Acquisition spend ($)']
];

function listIssues(issues) {
  return issues.length ? `<ul class="issues">${issues.map(issue => `<li>${escape(issue)}</li>`).join('')}</ul>` : '';
}

function experimentPlan(experiment) {
  const target = sampleSize(experiment.baseline, experiment.lift);
  return `<p class="summary-number">${formatNumber(target)}</p><p>Assigned accounts per arm</p>
    <dl class="stat-list"><div><dt>Total target</dt><dd>${formatNumber(target === null ? null : target * 2)}</dd></div>
    <div><dt>Allocation</dt><dd>50/50 by account</dd></div><div><dt>Significance / power</dt><dd>5% / 80%</dd></div></dl>
    <p>Two-sided test of qualification rates. Use the planned sample and a mature attribution window before reading lift.</p>
    ${experiment.status === 'draft' ? listIssues(planIssues(experiment)) : ''}`;
}

function results(experiment) {
  const result = readout(experiment);
  const tone = result.decision === 'Promote variant' ? 'green' : result.p !== null ? 'purple' : 'amber';
  const percent = rate => formatPct(rate === null ? null : rate * 100);
  const rows = [
    ['Qualification rate', percent(result.control.rate), percent(result.variant.rate)],
    ['Contribution per assigned', formatMoney(result.control.contribution), formatMoney(result.variant.contribution)],
    ['Refund rate', formatPct(result.control.refund), formatPct(result.variant.refund)]
  ];
  return `<div class="result-grid"><div><span>Observed lift</span><strong>${result.difference === null ? '—' : `${formatNumber(result.difference)} pp`}</strong></div>
    <div><span>95% lift interval</span><strong>${result.interval ? `${result.interval.map(formatNumber).join(' to ')} pp` : '—'}</strong></div>
    <div><span>Qualification p-value</span><strong>${escape(pValue(result.p))}</strong></div>
    <div><span>Assignment balance p-value</span><strong>${escape(pValue(result.srm))}</strong></div></div>
    <table><caption class="sr-only">Observed metrics by experiment arm</caption><thead><tr><th scope="col">Metric</th><th scope="col">Control</th><th scope="col">Variant</th></tr></thead>
      <tbody>${rows.map(([label, a, b]) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>
      <div class="decision">${stateLabel(result.decision, tone)}${listIssues(result.issues)}</div>`;
}

function experiments(offer) {
  const experiment = currentExperiment();
  const locked = experiment?.status === 'locked';
  const heading = title('Experiments', 'Plan the test, instrument the funnel, and review the evidence.',
    button('New experiment', 'new-experiment', { kind: 'primary', glyph: 'plus' }));
  if (!experiment) return `${heading}<section class="card empty"><span class="large-icon">${icon('experiments', 24)}</span><h2>Run your first offer test</h2>
    <p>Test one offer change against a control, with a decision rule set before launch.</p>${button('Create experiment', 'new-experiment', { kind: 'primary' })}</section>`;
  return `${heading}
    <div class="experiment-bar card"><div class="field"><label for="experiment-select">Active experiment</label><select id="experiment-select">
      ${offer.experiments.map(item => `<option value="${item.id}" ${item.id === experiment.id ? 'selected' : ''}>${escape(item.name)}</option>`).join('')}
    </select></div>${stateLabel(locked ? 'Plan locked' : 'Draft plan', locked ? 'green' : 'purple')}
    ${button('Tracking spec', 'export-tracking', { glyph: 'download' })}</div>
    <div class="editor-grid"><section class="card form-card"><div class="card-heading"><div><h2>Test design</h2>
      <p>${locked ? `Offer snapshot captured ${escape(experiment.snapshot.lockedAt.slice(0, 10))}. Create a new experiment to test another version.` : 'Change one offer element. Keep audience, channel, and delivery conditions consistent.'}</p></div></div>
      <div class="form-grid">
        ${field('plan', 'name', 'Experiment name', experiment.name, { readonly: locked, max: 100 })}
        <div class="field"><label for="channel">Acquisition channel</label><select id="channel" data-field="plan.channel" ${locked ? 'disabled' : ''}>${channels.map(channel => `<option ${channel === experiment.channel ? 'selected' : ''}>${channel}</option>`).join('')}</select></div>
        ${field('plan', 'hypothesis', 'Hypothesis', experiment.hypothesis, { readonly: locked, multiline: true, placeholder: 'Changing X for this ICP improves Y because Z.' })}
        ${field('plan', 'control', 'Control message', experiment.control, { readonly: locked, multiline: true })}
        ${field('plan', 'variant', 'Variant message', experiment.variant, { readonly: locked, multiline: true })}
        ${planFields.map(([key, label, help]) => field('plan', key, label, experiment[key], { readonly: locked,
          type: 'number', bounds: experimentBounds[key], whole: ['duration', 'attribution'].includes(key), help })).join('')}
      </div>
      ${locked ? '' : `<div class="form-footer">${button('Lock test plan', 'lock', { kind: 'primary' })}<span>Locks the settings and current offer.</span></div>`}</section>
      <aside class="card summary-panel"><span class="large-icon">${icon('experiments', 22)}</span><h2>Sample plan</h2><div id="experiment-plan">${experimentPlan(experiment)}</div>
        <a href="#guide" data-route="guide" class="text-link">See the testing strategy</a></aside></div>
    ${locked ? `<section class="card form-card results-card"><div class="card-heading"><div><h2>Record observations</h2>
      <p>Set the data cutoff, then import CRM events or enter aggregate counts by arm.</p></div></div>
      <div class="form-grid dates">${[['start', 'First assignment'], ['lastEnrollment', 'Last assignment'], ['readDate', 'Data cutoff']].map(([key, label]) => field('results', key, label, experiment[key], { type: 'date' })).join('')}</div>
      <div class="form-footer">${button('Import event CSV', 'import-events')}${button('CSV template', 'export-template', { glyph: 'download' })}</div>
      <div class="arm-grid">${[['a', 'Control'], ['b', 'Variant']].map(([arm, label]) => `<fieldset><legend>${label}</legend><div class="form-grid">
        ${armFields.map(([key, title], i) => field(arm, key, title, experiment.arms[arm][key], { type: 'number', whole: i < 4, bounds: [0, 1e12] })).join('')}
      </div></fieldset>`).join('')}</div>
      <div class="form-grid single"><label class="check-field"><input type="checkbox" data-field="results.verified" ${experiment.verified ? 'checked' : ''}> I reconciled account counts, cash, spend, and refunds for both arms.</label>
        ${field('results', 'notes', 'Decision notes', experiment.notes, { multiline: true, placeholder: 'Record exclusions, instrumentation checks, and the rollout owner.' })}</div></section>
      <section class="card form-card results-card"><div class="card-heading"><div><h2>Experiment readout</h2><p>Compare qualification, profitability, and refund behavior.</p></div></div><div id="experiment-results">${results(experiment)}</div></section>` : ''}`;
}

function guide() {
  return `${title('Testing strategy', 'Build evidence before committing more acquisition spend.')}
    <div class="guide-grid">
    <section class="card form-card"><span class="large-icon">${icon('market', 23)}</span><h2>Validate the buyer and the promise</h2>
      <p>Interview buyers in one ICP and log actual buying triggers, alternatives, and blockers. Test the language on a small outreach batch. Ask for a concrete action, such as a diagnostic call or paid pilot. Record objections against the offer version.</p>
      <p>Use a lead magnet when the buyer needs a smaller first step. Pick one channel for the initial controlled test and carry the same positioning through to sales follow-up.</p></section>
    <section class="card form-card"><span class="large-icon">${icon('experiments', 23)}</span><h2>Plan the controlled test</h2>
      <p>Choose one change, such as the headline or guarantee. Split eligible accounts 50/50 before exposure, suppress duplicate contacts across arms, and hold other conditions constant. Keep assigned accounts in their original arm.</p>
      <p>Choose a baseline from comparable cohorts and a minimum absolute lift worth implementing. If volume falls short, extend enrollment before inspecting lift or continue with qualitative pilots.</p></section>
    <section class="card form-card"><span class="large-icon">${icon('builder', 23)}</span><h2>Instrument the CRM</h2>
      <p>Export the tracking spec for event names, account IDs, arm, timestamps, and UTM parameters. In staging, replay one account from assignment through refund. Confirm deduplication and matching between event data and the CRM before launch.</p>
      <p>Export one experiment to CSV with UTC timestamps. Offer Lab deduplicates event IDs, checks arm consistency, and counts outcomes once per account inside the attribution window. Reconcile the resulting counts and cash totals against the CRM and billing records.</p></section>
    <section class="card form-card"><span class="large-icon">${icon('economics', 23)}</span><h2>Decide and roll out</h2>
      <p>Wait for both arms to reach the sample target, the enrollment period to end, and the final cohort’s attribution window to close. Review the two-sided qualification test, absolute lift, and 95% interval. Investigate sample-ratio mismatch before drawing conclusions.</p>
      <p>Promote only if the variant meets the lift and significance thresholds, refund cap, and contribution floor. Roll out in stages and check delivery capacity, margin, and refunds in the next cohort.</p></section>
    </div>
    <section class="card form-card source-card"><h2>Framework sources</h2><p>Alex Hormozi’s books inform market selection, the value equation, offer packaging, acquisition channels, and continuation economics. Offer Lab adds its own scoring and experiment rules.</p>
      <ul><li><a href="https://www.acquisition.com/training/offers5" target="_blank" rel="noopener noreferrer">$100M Offers · Offer creation</a></li>
        <li><a href="https://www.acquisition.com/training/leads" target="_blank" rel="noopener noreferrer">$100M Leads · Acquisition training</a></li>
        <li><a href="https://www.acquisition.com/about-alex-hormozi-acquisition" target="_blank" rel="noopener noreferrer">$100M Money Models · Book overview</a></li></ul></section>`;
}

const views = { overview, market, value: valuePage, builder, economics: economicsPage, experiments, guide };

function render() {
  const offer = current();
  app.innerHTML = `<div class="shell">
    <aside class="sidebar ${openMenu ? 'open' : ''}" id="sidebar"><a href="#overview" class="brand" data-route="overview"><img src="mark.svg" alt="" width="38" height="38"><span>Offer Lab<small>GTM ENGINEERING</small></span></a>
      <nav aria-label="Workspace"><div class="nav-label">WORKSPACE</div>${routes.slice(0, -1).map(route => navItem(route.id, route.label)).join('')}
      <div class="nav-label resource-label">RESOURCES</div>${navItem('guide', 'Testing strategy')}</nav>
      <div class="sidebar-footer"><span class="status-dot"></span><span id="storage-status">${storageError ? 'Session only' : 'Local workspace'}</span></div>
    </aside>
    <div class="workspace">
      <header class="topbar"><div class="breadcrumbs"><button class="icon-button mobile-menu" type="button" data-action="menu" aria-label="Toggle navigation" aria-controls="sidebar" aria-expanded="${openMenu}">${icon('menu')}</button><span>Workspace</span>${icon('chevron', 14)}<strong>${routes.find(route => route.id === page).label}</strong></div>
      <div class="top-actions"><div class="offer-select"><label class="sr-only" for="offer-select">Active offer</label><select id="offer-select">${workspace.offers.map(item => `<option value="${item.id}" ${item.id === offer.id ? 'selected' : ''}>${escape(item.name)}</option>`).join('')}</select></div>
      <button class="icon-button manage" type="button" data-action="manage" title="Manage workspace" aria-label="Manage workspace">${icon('menu', 18)}</button></div></header>
      <main tabindex="-1" id="main">${loadWarning ? `<p class="warning">${escape(loadWarning)}</p>` : ''}${views[page](offer)}</main>
    </div></div><dialog id="workspace-dialog" aria-labelledby="dialog-title"></dialog>
    <input type="file" id="import-file" hidden accept=".json,application/json">
    <input type="file" id="events-file" hidden accept=".csv,text/csv">`;
}

function refreshField(input) {
  const [scope, key] = input.dataset.field.split('.');
  const offer = current();
  const experiment = currentExperiment();
  if (scope === 'plan' && experiment.status === 'locked') return;
  if (['results', 'a', 'b'].includes(scope) && experiment.status !== 'locked') return;
  const record = scope === 'plan' || scope === 'results' ? experiment
    : scope === 'a' || scope === 'b' ? experiment.arms[scope] : offer[scope];
  let value = input.type === 'checkbox' ? input.checked : input.value;
  if (input.type === 'number' || input.type === 'range') {
    if (!input.validity.valid) return;
    value = boundNumber(key, value, scope === 'economics' ? economicBounds[key] : scope === 'plan' ? experimentBounds[key] : undefined);
  }
  if (scope === 'plan' && key === 'name' && !value.trim()) return;
  if (record[key] === value) return;
  record[key] = value;
  if (['a', 'b'].includes(scope) || (scope === 'results' && ['start', 'lastEnrollment', 'readDate'].includes(key))) {
    experiment.verified = false;
    document.querySelector('[data-field="results.verified"]').checked = false;
  }
  persist();
  if (scope === 'value' && input.type === 'range') {
    document.querySelector(`#rating-${key}`).textContent = value;
    document.querySelector('#value-score').textContent = formatNumber(valueScore(offer.value));
  }
  if (scope === 'economics') document.querySelector('#unit-summary').innerHTML = unitSummary(offer.economics);
  if (scope === 'plan') document.querySelector('#experiment-plan').innerHTML = experimentPlan(experiment);
  if (['results', 'a', 'b'].includes(scope)) document.querySelector('#experiment-results').innerHTML = results(experiment);
  if (scope === 'plan' && key === 'name') document.querySelector('#experiment-select').selectedOptions[0].textContent = value;
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  flash('Export prepared.');
}

function exportBrief(offer) {
  const { market: m, builder: b, economics: e, value: v } = offer;
  const result = economics(e);
  const blocks = {
    'Buyer profile': { Segment: m.segment, Buyer: m.buyer, Problem: m.pain, Trigger: m.trigger, Qualifiers: m.qualify, Disqualifiers: m.exclude, Evidence: m.evidence },
    'Value equation': { Score: formatNumber(valueScore(v)), Ratings: `${v.outcome} outcome × ${v.confidence} likelihood / (${v.delay} delay × ${v.effort} effort)`, Rationale: v.rationale },
    'Offer stack': { Promise: b.promise, Mechanism: b.mechanism, Deliverables: b.deliverables, Bonuses: b.bonuses, Proof: b.proof, Guarantee: b.guarantee, Constraints: b.constraints, 'Lead magnet': b.magnet, CTA: b.cta },
    Economics: { 'Entry price': formatMoney(e.price), 'Contribution per customer': formatMoney(result.contribution),
      'Contribution margin': formatPct(result.margin), 'CAC ceiling at target': formatMoney(result.maxCac), 'Monthly capacity': `${e.projectedWins} projected / ${e.capacity} available` },
    Experiments: Object.fromEntries(offer.experiments.map((test, i) => [`${i + 1}. ${test.name}`, readout(test).decision]))
  };
  const sections = Object.entries(blocks).map(([heading, values]) => `## ${heading}\n\n${Object.entries(values).map(([label, value]) => `**${label}**\n\n${value || 'Pending'}`).join('\n\n')}`);
  download('offer-brief.md', `# ${offer.name}\n\n${offer.demo ? 'Example offer with illustrative data.\n\n' : ''}${sections.join('\n\n')}\n`, 'text/markdown');
}

import { seal, unseal } from './backup.js';

function backupDialog(restore) {
  showDialog(restore ? 'Open encrypted backup' : 'Create encrypted backup', `
    <form data-form="${restore ? 'unlock' : 'protect'}">
    <p>${restore ? 'Select a .offer file. Review the offer count before replacing your local workspace.' :
      'Transfer the downloaded file to another device. Keep the passphrase separately. A lost passphrase cannot be recovered.'}</p>
    ${restore ? '<div class="field"><label for="backup-file">Backup file</label><input required type="file" id="backup-file" name="backup" accept=".offer"></div>' : ''}
    <div class="field"><label for="passphrase">Passphrase · at least 12 characters</label>
    <input required minlength="12" type="password" autocomplete="${restore ? 'current-password' : 'new-password'}" name="passphrase" id="passphrase"></div>
    ${restore ? '' : '<div class="field"><label for="repeat">Repeat passphrase</label><input required type="password" autocomplete="new-password" name="repeat" id="repeat"></div>'}
    <p role="alert"></p><div class="dialog-actions"><button class="button primary" type="submit">${restore ? 'Unlock backup' : 'Download backup'}</button></div></form>`);
}

async function transfer(form, restore) {
  const fields = new FormData(form);
  const password = fields.get('passphrase');
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    if (restore) {
      const data = restoreWorkspace(await unseal(fields.get('backup'), password));
      if (!form.isConnected || !form.closest('dialog').open) return;
      pendingImport = data;
      showDialog('Replace this workspace?', `<p>The backup contains ${data.offers.length} offer(s). This replaces all offers and results in this browser. Restored data uses ordinary local browser storage.</p>
        <div class="dialog-actions">${button('Replace workspace', 'confirm-import', {kind:'primary'})}</div>`);
    } else {
      if (password !== fields.get('repeat')) throw Error('Passphrases must match.');
      const file = await seal(workspace, password);
      if (!form.isConnected || !form.closest('dialog').open) return;
      download('offer-lab.offer', file, file.type);
      form.closest('dialog').close();
    }
  } catch (error) {
    form.querySelector('[role=alert]').textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}

function showDialog(title, content, opener = document.activeElement) {
  const dialog = document.querySelector('#workspace-dialog');
  const alreadyOpen = dialog.open;
  if (!alreadyOpen) dialogOpener = opener;
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${escape(title)}</h2><button class="icon-button" type="button" aria-label="Close dialog" data-action="close">${icon('close')}</button></div>${content}`;
  dialog.onclose = () => {
      dialog.querySelectorAll('input[type=password]').forEach(field => { field.value = ''; });
    pendingImport = undefined;
    pendingEvents = undefined;
    dialogOpener?.focus();
  };
  if (!alreadyOpen) dialog.showModal();
  dialog.querySelector('[autofocus]')?.focus();
}

function nameDialog(kind) {
  const existing = kind === 'rename' ? current().name : '';
  const title = { 'new-offer': 'Create an offer', 'new-experiment': 'Create an experiment', rename: 'Rename offer' }[kind];
  showDialog(title, `<form data-form="${kind}"><div class="field"><label for="record-name">Name</label>
    <input id="record-name" maxlength="100" required autofocus value="${escape(existing)}"></div>
    <div class="dialog-actions"><button class="button primary" type="submit">${kind === 'rename' ? 'Save name' : 'Create'}</button></div></form>`);
}

function action(action) {
  const offer = current();
  const experiment = currentExperiment();
  switch (action) {
    case 'menu': {
      openMenu = !openMenu;
      document.querySelector('#sidebar').classList.toggle('open', openMenu);
      document.querySelector('.mobile-menu').setAttribute('aria-expanded', String(openMenu));
      break;
    }
    case 'new-offer':
    case 'new-experiment':
    case 'rename': nameDialog(action); break;
    case 'close': document.querySelector('dialog').close(); break;
    case 'manage': showDialog('Manage workspace', `<div class="manage-actions">
      ${button('Rename current offer', 'rename')}${button('Export workspace JSON', 'export-workspace', { glyph: 'download' })}
      ${button('Import workspace JSON', 'import-workspace')}
      ${button('Create encrypted backup', 'protect')}${button('Open encrypted backup', 'unlock')}</div>
      <p>Offers and results are stored in this browser. Export a backup to transfer or share your workspace.</p>`); break;
    case 'protect': case 'unlock': backupDialog(action === 'unlock'); break;
    case 'pricing-api': {
      const endpoint = location.origin + '/api/economics';
      const input = Object.fromEntries(Object.keys(economicBounds).map(key => [key, offer.economics[key]]));
      showDialog('Automate pricing', `<p>Send up to 100 pricing scenarios from your workflow. Each result includes contribution, margin, maximum acquisition cost and a capacity check, in request order.</p>
        <div class="field"><label for="endpoint">POST endpoint</label><input id="endpoint" readonly value="${escape(endpoint)}"></div>
        <div class="field"><label for="payload">JSON body using current assumptions</label><textarea id="payload" readonly rows="12">${escape(JSON.stringify([input], null, 2))}</textarea></div>
        <p>Set Content-Type to application/json. This preview stays local. Send numeric assumptions only, without customer details.</p>`);
      break;
    }
    case 'export-brief': exportBrief(offer); break;
    case 'export-tracking': download('experiment-tracking.json', JSON.stringify(trackingSpec(offer, experiment), null, 2), 'application/json'); break;
    case 'export-workspace': download('offer-lab-workspace.json', JSON.stringify(workspace, null, 2), 'application/json'); break;
    case 'import-workspace': document.querySelector('#import-file').click(); break;
    case 'import-events': document.querySelector('#events-file').click(); break;
    case 'export-template': download('offer-event-template.csv', eventColumns.join(',') + '\n', 'text/csv'); break;
    case 'confirm-events':
      if (!pendingEvents || !experiment) break;
      Object.assign(experiment, {
        arms: pendingEvents.arms, start: pendingEvents.start, lastEnrollment: pendingEvents.lastEnrollment, verified: false
      });
      pendingEvents = undefined;
      persist();
      render();
      document.querySelector('#experiment-results').scrollIntoView({ block: 'center' });
      document.querySelector('#main').focus({ preventScroll: true });
      flash('Observations imported. Reconcile totals before rollout.');
      break;
    case 'confirm-import':
      if (!pendingImport) break;
      workspace = pendingImport;
      experimentId = undefined;
      persist();
      go('overview');
      flash(storageError ? 'Workspace imported for this session.' : 'Workspace imported.');
      break;
    case 'lock': {
      const fields = [...document.querySelectorAll('[data-field^="plan."]')];
      const invalid = fields.find(input => !input.checkValidity());
      if (invalid) { invalid.reportValidity(); break; }
      const issues = planIssues(experiment);
      if (issues.length) { flash(issues[0]); break; }
      showDialog('Lock this test plan?', `<p>Offer Lab will save the current offer and freeze the test settings so you can compare the results against this plan.</p>
        <div class="dialog-actions">${button('Lock plan', 'confirm-lock', { kind: 'primary' })}</div>`);
      break;
    }
    case 'confirm-lock': {
      if (!experiment || experiment.status === 'locked' || planIssues(experiment).length) break;
      offer.experiments = offer.experiments.map(item => item.id === experiment.id ? lockExperiment(item, offer) : item);
      persist();
      render();
      document.querySelector('#main').focus();
      flash('Test plan locked.');
      break;
    }
  }
}

app.addEventListener('click', event => {
  const link = event.target.closest('[data-route]');
  if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    go(link.dataset.route);
    return;
  }
  const control = event.target.closest('[data-action]');
  if (control) action(control.dataset.action);
});

app.addEventListener('input', event => {
  if (event.target.dataset.field) refreshField(event.target);
});

app.addEventListener('focusout', event => {
  const input = event.target;
  if (input.type === 'number' && input.dataset.field && !input.validity.valid) {
    const [scope, key] = input.dataset.field.split('.');
    const experiment = currentExperiment();
    const record = scope === 'economics' ? current().economics : scope === 'plan' ? experiment : experiment.arms[scope];
    input.value = record[key];
    flash('Enter a number within the field’s allowed range.');
  }
  if (input.dataset.field === 'plan.name' && !input.value.trim()) input.value = currentExperiment().name;
});

app.addEventListener('change', async event => {
  const input = event.target;
  if (input.id === 'offer-select') {
    workspace.selected = input.value;
    experimentId = undefined;
    persist();
    render();
    document.querySelector('#offer-select').focus();
  } else if (input.id === 'experiment-select') {
    experimentId = input.value;
    render();
    document.querySelector('#experiment-select').focus();
  } else if (input.id === 'import-file' && input.files[0]) {
    const file = input.files[0];
    input.value = '';
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a workspace file under 10 MB.');
      pendingImport = restoreWorkspace(JSON.parse(await file.text()));
      showDialog('Replace this workspace?', `<p>This import contains ${pendingImport.offers.length} offer(s). It will replace the offers and experiment results currently in this browser.</p>
        <div class="dialog-actions">${button('Replace workspace', 'confirm-import', { kind: 'primary' })}</div>`);
    } catch (error) {
      showDialog('Import failed', `<p>${escape(error.message)}</p><div class="dialog-actions">${button('Close', 'close')}</div>`);
    }
  } else if (input.id === 'events-file' && input.files[0]) {
    const file = input.files[0];
    const offer = current();
    const experiment = currentExperiment();
    const opener = document.querySelector('[data-action="import-events"]');
    input.value = '';
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a CSV file under 10 MB.');
      const content = await file.text();
      if (experiment !== currentExperiment() || page !== 'experiments') return;
      pendingEvents = summarizeEvents(content, offer, experiment);
      const { arms, duplicates, excluded } = pendingEvents;
      showDialog('Replace observations?', `<p>Import ${formatNumber(arms.a.assigned)} control and ${formatNumber(arms.b.assigned)} variant assignments. Skipped ${formatNumber(duplicates)} repeated records and ${formatNumber(excluded)} events outside the cutoff or attribution window.</p>
        <div class="dialog-actions">${button('Use imported totals', 'confirm-events', { kind: 'primary' })}</div>`, opener);
    } catch (error) {
      showDialog('Event import failed', `<p>${escape(error.message)}</p><div class="dialog-actions">${button('Close', 'close')}</div>`, opener);
    }
  }
});

app.addEventListener('submit', event => {
  const kind = event.target.dataset.form;
  if (!kind) return;
  event.preventDefault();
  if (kind === 'protect' || kind === 'unlock') {
    transfer(event.target, kind === 'unlock');
    return;
  }
  const input = event.target.querySelector('#record-name');
  const name = input.value.trim();
  if (!name) { input.value = ''; input.reportValidity(); return; }
  if (kind === 'new-offer') {
    if (workspace.offers.length >= 100) { flash('This workspace already has 100 offers.'); return; }
    const offer = newOffer(name);
    workspace.offers.push(offer);
    workspace.selected = offer.id;
    experimentId = undefined;
  } else if (kind === 'new-experiment') {
    if (current().experiments.length >= 100) { flash('This offer already has 100 experiments.'); return; }
    const experiment = newExperiment(name);
    current().experiments.push(experiment);
    experimentId = experiment.id;
  } else current().name = name;
  persist();
  go(kind === 'new-offer' ? 'market' : page);
});

if (!storageError) persist();
render();

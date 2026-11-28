import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { eventColumns } from '../dist/model.js';

const origin = process.env.OFFER_LAB_TEST_URL || 'http://127.0.0.1:4173';
const browserPath = process.env.BROWSER_PATH || (process.platform === 'win32'
  ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : 'chromium');
assert.ok((await fetch(origin)).ok, 'Start the app with npm run dev.');
const output = resolve('.qa');
await mkdir(output, { recursive: true });
const profile = await mkdtemp(join(output, 'browser-'));
const browser = spawn(browserPath, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-sync',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'
], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
let spawnError;
let browserLog = '';
browser.on('error', error => { spawnError = error; });
browser.stderr.on('data', chunk => { browserLog = (browserLog + chunk).slice(-4096); });
let socket;

try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let attempt = 0; attempt < 80; attempt++) {
    if (spawnError || browser.exitCode !== null) throw spawnError ?? new Error(`Browser exited with code ${browser.exitCode}.`);
    if (await access(portFile).then(() => true, () => false)) break;
    await wait(100);
  }
  const [port] = (await readFile(portFile, 'utf8')).split(/\r?\n/);
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  let sequence = 0;
  const messages = new Map();
  const errors = [];
  socket.onclose = ({ code, reason }) => {
    for (const { reject } of messages.values()) reject(new Error(`Browser connection closed (${code} ${reason}).\n${browserLog}`));
  };
  socket.onmessage = ({ data }) => {
    const packet = JSON.parse(data);
    if (packet.method === 'Runtime.exceptionThrown') errors.push(packet.params.exceptionDetails.text);
    if (!packet.id) return;
    const pending = messages.get(packet.id);
    if (!pending) return;
    const { resolve, reject } = pending;
    messages.delete(packet.id);
    if (packet.error) reject(new Error(packet.error.message));
    else resolve(packet.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => { messages.delete(id); reject(new Error(`Timed out in ${method}.\n${browserLog}`)); }, 8000);
    messages.set(id, { resolve: value => { clearTimeout(timeout); resolve(value); }, reject: error => { clearTimeout(timeout); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const text = selector => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent`);
  const fill = (selector, value) => evaluate(`(() => {
    const field = document.querySelector(${JSON.stringify(selector)});
    field.value = ${JSON.stringify(value)};
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  const until = async predicate => {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (await predicate()) return;
      await wait(50);
    }
    assert.fail('Timed out waiting for browser state.');
  };
  const viewport = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const screenshot = async name => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(output, name), Buffer.from(data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await viewport(1440, 1000);
  await send('Page.navigate', { url: origin });
  await until(async () => (await text('h1')) === 'Offer workspace');
  assert.equal(await text('#hero-title'), 'Pipeline Sprint');
  await screenshot('overview-desktop.png');

  await click('[data-action="new-offer"]');
  await fill('#record-name', 'Revenue Design');
  await click('dialog button[type="submit"]');
  assert.equal(await text('h1'), 'Market & ICP');
  await fill('#market-segment', 'Industrial B2B');
  await click('.nav-item[data-route="value"]');
  await fill('#value-outcome', '10');
  assert.equal(await text('#value-score'), '2');
  await click('.nav-item[data-route="builder"]');
  await fill('#builder-promise', 'Launch routing in 10 days');
  await click('.nav-item[data-route="economics"]');
  await fill('#economics-price', '1000');
  await fill('#economics-delivery', '400');
  assert.equal(await text('#unit-summary .summary-number'), '$600.00');
  await click('.nav-item[data-route="experiments"]');
  await click('.page-actions [data-action="new-experiment"]');
  await fill('#record-name', 'Routing message');
  await click('dialog button[type="submit"]');
  await fill('#plan-hypothesis', 'A timeframe makes the value more concrete.');
  await fill('#plan-control', 'Improve routing');
  await fill('#plan-variant', 'Launch routing in 10 days');
  await click('[data-action="lock"]');
  await click('[data-action="confirm-lock"]');
  assert.equal(await evaluate('document.querySelector("#plan-control").readOnly'), true);

  await fill('#results-readDate', '2025-02-04');
  const { offerId, experimentId } = await evaluate(`(() => {
    const state = JSON.parse(localStorage.getItem('offer-lab.workspace.v1'));
    return { offerId: state.selected, experimentId: document.querySelector('#experiment-select').value };
  })()`);
  const events = [eventColumns.join(','), ['evt-1', 'account-1', offerId, experimentId, 'a', 'account_assigned', '2025-01-01T09:00:00Z', ''].join(',')].join('\n');
  await evaluate(`(() => {
    const input = document.querySelector('#events-file');
    const transfer = new DataTransfer();
    transfer.items.add(new File([${JSON.stringify(events)}], 'events.csv', { type: 'text/csv' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await until(async () => (await text('#dialog-title')) === 'Replace observations?');
  await click('[data-action="confirm-events"]');
  assert.equal(await evaluate('document.querySelector("#a-assigned").value'), '1');
  assert.match(await text('#experiment-results'), /Collecting data/);

  await send('Page.reload');
  await until(async () => (await text('h1')) === 'Experiments');
  assert.equal(await evaluate('document.querySelector("#a-assigned").value'), '1');
  await click('.nav-item[data-route="overview"]');
  assert.equal(await text('#hero-title'), 'Revenue Design');
  await evaluate(`(() => {
    window.capturedExport = null;
    URL.createObjectURL = blob => { window.capturedExport = blob; return 'blob:captured'; };
  })()`);
  await click('[data-action="export-brief"]');
  assert.match(await evaluate('window.capturedExport.text()'), /Industrial B2B/);

  await viewport(390, 844);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  await screenshot('overview-mobile.png');
  await click('[data-action="menu"]');
  await click('.nav-item[data-route="guide"]');
  assert.equal(await text('h1'), 'Testing strategy');
  assert.equal(await evaluate('document.querySelector(".mobile-menu").getAttribute("aria-expanded")'), 'false');
  assert.deepEqual(errors, []);
  console.log('Browser flow passed. Screenshots saved under .qa/.');
} finally {
  socket?.close();
  if (browser.pid && browser.exitCode === null) {
    browser.kill();
    await Promise.race([once(browser, 'exit'), wait(1500)]);
  }
  const actual = await realpath(profile);
  if (dirname(actual) === await realpath(output) && basename(actual).startsWith('browser-')) {
    await rm(actual, { recursive: true, force: true, maxRetries: 4 }).catch(() => {});
  }
}

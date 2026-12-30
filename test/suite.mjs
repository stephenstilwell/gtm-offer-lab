import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { eventColumns } from '../dist/model.js';

const origin = process.env.OFFER_LAB_TEST_URL || 'https://gtm-offer-lab.vercel.app/';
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
    for (let attempt = 0; attempt < 300; attempt++) {
      if (await predicate()) return;
      await wait(50);
    }
    console.log(errors,await evaluate("document.body.innerText.slice(-500)"))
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
  await click('[data-action="manage"]')
  await click('[data-action="protect"]')
  await evaluate("window.capture = URL.createObjectURL; URL.createObjectURL = blob=>{window.backup=blob;return capture(blob)};HTMLAnchorElement.prototype.click=()=>{}")
  await fill('#passphrase','synthetic-only-test')
  await fill('#repeat','synthetic-only-test')
  await click('dialog [type=submit]')
  await until(()=>evaluate('Boolean(window.backup)'))
  await wait(150)
  await click('[data-action="manage"]')
  await click('[data-action="unlock"]')
  await evaluate("const dt=new DataTransfer();dt.items.add(new File([window.backup],'test.offer'));document.querySelector('#backup-file').files=dt.files")
  await fill('#passphrase','synthetic-only-test')
  await click('dialog [type=submit]')
  await until(()=>evaluate("!!document.querySelector('[data-action=confirm-import]')"))
  await click('[data-action="confirm-import"]')
  console.log('Encrypted backup restored')
  const hub='https://gtm-workbench-beta.vercel.app/'
  await send('Page.navigate',{url:hub})
  await until(async()=> (await text('#summary'))?.includes('15%'))
  await until(async()=> (await text('#count'))?.includes('22'))
  await fill('#search','enrichment')
  assert.match(await text('#matches'),/Clay/)
  await fill('[name=cac]','3000')
  await click('form button')
  await until(async()=> (await text('#summary'))?.includes('falls short'))
  await viewport(375,812)
  assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth"))
  console.log('Pricing, search and mobile width passed')
  await click('a[href="/hiring/"]')
  await until(()=>evaluate("document.querySelectorAll('#accounts button').length===8"))
  console.log(await text('#status'))
  assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth"))
  await click('#accounts button')
  const account=await evaluate("document.querySelector('#accounts button').value")
  assert.ok((await text('#count')).startsWith(account))
  await fill('#query','this-string-does-not-match-a-job')
  assert.match(await text('#count'),/0 matches/)
  await click('#reset')
  await evaluate("window.capture=URL.createObjectURL;URL.createObjectURL=blob=>{window.hiringCsv=blob;return capture(blob)};HTMLAnchorElement.prototype.click=()=>{}")
  await click('#export')
  assert.ok(await evaluate("hiringCsv.text().then(t=>t.includes('First seen UTC')&&t.includes('https://'))"))
  assert.equal(await evaluate("fetch('/api/scan').then(r=>r.status)"),401)
  console.log('Hiring feed, CSV, mobile and protected scan passed')
  await send('Page.navigate',{url:hub+'lists/'})
  await until(async()=> (await text('#stats'))?.includes('24 unique'))
  await click('#holdout')
  await until(async()=> (await text('#stats'))?.includes('20.8333%'))
  console.log('Territories and holdout passed')
  await send('Page.navigate',{url:hub+'watch/'})
  await until(()=>evaluate("document.querySelectorAll('#queue details').length===8"))
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'))
  await fill('#name','Sample watchlist')
  await fill('#boards','stripe, figma, airbnb')
  await evaluate("document.querySelector('#team').value=''")
  await click('#save')
  await until(()=>evaluate("document.querySelectorAll('#queue details').length===3"))
  console.log(await text('#summary'))
  assert.match(await text('#summary'),/3 accounts match/)
  await send('Page.reload')
  await until(()=>evaluate("document.querySelector('#saved')?.value==='Sample watchlist' && document.querySelectorAll('#queue details').length===3"))
  await click('#queue summary')
  assert.ok(await evaluate("document.querySelector('details[open] a.job').href.startsWith('https://')"))
  await fill('#titles','impossible-job-title-test-349')
  assert.ok(await evaluate("document.querySelector('#assign').disabled"))
  await fill('#titles','')
  await click('#assign')
  await until(async()=> (await text('#stats'))?.includes('3 unique'))
  assert.equal(await text('#source'),'Watchlist.csv')
  assert.equal(await evaluate("document.querySelector('#weight').selectedOptions[0].text"),'Score')
  console.log('Watchlist checks and scored rep assignment passed')
  await send('Page.navigate',{url:hub+'signals/'})
  await until(async()=> (await text('#selected'))?.includes('(3)'))
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'))
  assert.match(await text('#assign'),/2 unowned/)
  await click('#held')
  assert.match(await text('#rows'),/Suppressed/)
  assert.match(await text('#rows'),/Open deal/)
  await click('#assign')
  await until(async()=> (await text('#stats'))?.includes('2 unique'))
  assert.match(await text('#body'),/P-201/)
  assert.doesNotMatch(await text('#body'),/P-203/)
  await send('Page.navigate',{url:hub+'watch/'})
  await until(()=>evaluate("document.querySelectorAll('#queue details').length===3"))
  await click('#combine')
  await until(async()=> (await text('#status'))?.includes('Watchlist ready'))
  await evaluate(`(()=>{
    window.requests=[]
    const original=window.fetch
    window.fetch=(url,params)=>{window.requests.push([url,params?.body||'']);return original(url,params)}
    function upload(id,content){
      const dt=new DataTransfer()
      dt.items.add(new File([content],'test.csv'))
      const input=document.getElementById(id)
      input.files=dt.files
      for(const event of ['input','change'])input.dispatchEvent(new Event(event,{bubbles:true}))
    }
    upload('usage','Account,Active users,Prior users,Repeat users\\nInternalOnly,8,4,4\\nSecond,9,2,4')
    upload('crm','Account,Hiring account,Status,Owner\\nInternalOnly,Stripe,eligible,\\nSecond,Figma,open deal,')
  })()`)
  await click('#run')
  await until(async()=> (await text('#rows'))?.includes('InternalOnly'))
  assert.equal(await text('#selected'),'Shortlist (1)')
  assert.deepEqual(await evaluate('window.requests'),[])
  await evaluate("document.querySelector('#source').value='daily';document.querySelector('#source').dispatchEvent(new Event('input'))")
  await click('#run')
  await until(async()=> (await text('#rows'))?.includes('InternalOnly'))
  assert.deepEqual(await evaluate('window.requests'),[['/api/hiring','']])
  console.log('Account review, owner exclusions, browser-local CSV join and daily monitor passed')
  await send('Page.navigate',{url:'https://gtm-product-signals.vercel.app/review/'})
  await until(async()=> (await text('#summary'))?.includes('1 replacement'))
  assert.match(await text('#queue'),/Cove/)
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'))
  await evaluate(`(()=>{
    const original=window.fetch
    window.fetch=(url,params)=>{window.reviewBody=params.body;return original(url,params)}
    const data=new DataTransfer()
    data.items.add(new File(['account_id,actor_id,event_name,occurred_at\\nLocalOnly,SecretActor,workflow_completed,2026-05-28T00:00:00Z'],'input.csv'))
    const field=document.querySelector('#file')
    field.files=data.files
    field.dispatchEvent(new Event('change'))
    document.querySelector('#form').requestSubmit()
  })()`)
  await until(async()=> (await text('#queue'))?.includes('LocalOnly'))
  assert.deepEqual(await evaluate('JSON.parse(window.reviewBody)'),{counts:[[1,0,0]],slots:2,complete:false})
  console.log('Product Signals review and aggregate-only request passed')
  await viewport(1440,1000)
  await send('Page.navigate',{url:'https://gtm-city.vercel.app/api/daily'})
  await until(()=>evaluate("!!document.querySelector('#daily-score')"))
  await click('[data-play=sprint]')
  await until(()=>evaluate("document.querySelector('#daily-score')?.disabled===false"))
  await click('#daily-score')
  await until(async()=> (await text('#dialog-title'))==='Daily scorecard')
  console.log(await text('dialog h3'))
  assert.match(await text('dialog'),/50 simulated plans/)
  assert.deepEqual(errors,[])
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


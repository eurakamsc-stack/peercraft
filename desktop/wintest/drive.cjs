// Drives the installed PeerCraft app through its DevTools port (see wintest.ps1).
//   node drive.cjs create  <version>   wait for the app, open a test shop with one listing
//   node drive.cjs check   <version>   wait for the app, the test shop and listing must be there
//   node drive.cjs move    <version>   first start: bring a shop over from a (big, locked) backup file, as a browser seller does
//   node drive.cjs fails               the app must NOT reach its main window (old version, no runtime)
// Screenshots go to ./shots. Exit code 0 = as expected.
const { chromium } = require('playwright-core');
const fs = require('fs');
const [phase, version] = process.argv.slice(2);
const SHOP = 'Wintest Shop';
const ITEM = 'Wintest silver ring';
fs.mkdirSync('shots', { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(`[${phase}]`, ...a);
let page = null; // the main window, to show what it says if a step fails

async function connect(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { return await chromium.connectOverCDP(`http://127.0.0.1:${process.env.CDP_PORT || 9222}`, { timeout: 5000 }); } catch { await sleep(2000); }
  }
  return null;
}

async function mainWindow(b, ms) {
  const end = Date.now() + ms;
  let clicked = false;
  while (Date.now() < end) {
    const pages = b.contexts().flatMap(c => c.pages());
    const main = pages.find(p => p.url().startsWith('webhapp'));
    if (main) return main;
    const setup = pages.find(p => p.url().includes('setupPasswordOptional'));
    if (setup && !clicked) {
      await setup.screenshot({ path: `shots/${phase}-0-setup.png` }).catch(() => {});
      await setup.click('#without-password-btn').then(() => { clicked = true; log('first start: chose "without password"'); }).catch(() => {});
    }
    await sleep(2000);
  }
  return null;
}

(async () => {
  const b = await connect(phase === 'fails' ? 60_000 : 180_000);
  if (!b) {
    if (phase === 'fails') { log('as expected: the app never opened its DevTools port'); process.exit(0); }
    throw new Error('could not reach the app (DevTools port)');
  }
  const p = await mainWindow(b, phase === 'fails' ? 90_000 : 600_000);
  if (phase === 'fails') {
    if (p) throw new Error('the old version opened its main window although the runtime was removed: the test does not reproduce the bug');
    log('as expected: no main window');
    process.exit(0);
  }
  if (!p) throw new Error('the main window never opened');
  page = p;
  await p.waitForLoadState('load');
  // The build machine's screen is small: give the page a desktop width so the Shop Manager
  // menu is shown beside the page instead of behind the ☰ button.
  await p.setViewportSize({ width: 1400, height: 900 }).catch(e => log('viewport:', e.message));
  const nav = async name => {
    const b = p.getByRole('button', { name, exact: true }).first();
    if (!(await b.isVisible())) await p.getByRole('button', { name: 'Menu', exact: true }).click().catch(() => {});
    if (!(await b.isVisible())) await p.getByRole('button', { name: /^Settings/ }).first().click().catch(() => {});
    await b.click();
  };
  await sleep(8000);
  await p.screenshot({ path: `shots/${phase}-1-opened.png` });
  let v;
  for (let i = 0; i < 30 && !v; i++) {
    v = (await p.innerText('body')).match(/PeerCraft\s*(?:·\s*)?v(\d+\.\d+\.\d+)/)?.[1];
    if (!v) await sleep(2000);
  }
  log('version shown in the app:', v);
  if (version && v !== version) throw new Error(`expected v${version}, the app shows v${v}`);

  if (phase === 'create') {
    // From 0.9.8 a fresh app opens the setup wizard instead of the empty dashboard.
    const wizard = p.getByRole('heading', { name: "Let's get your shop ready" });
    // The first screen can take a while after the network starts: wait for the wizard or the old start button.
    await wizard.or(p.getByRole('button', { name: 'Open your shop' })).first().waitFor({ timeout: 120_000 }).catch(() => {});
    // The dashboard with its start button can show for a moment before the wizard takes its place.
    await wizard.waitFor({ timeout: 15_000 }).catch(() => {});
    if (await wizard.isVisible().catch(() => false)) {
      await p.screenshot({ path: `shots/${phase}-1b-setup.png` });
      // From 0.9.9 a seller who lost a computer can bring the shop back from the first screen (recovery key).
      const [, mi, pa] = (v || '0.0.0').split('.').map(Number);
      if (mi > 9 || (mi === 9 && pa >= 9) || Number((v || '0').split('.')[0]) >= 1) {
        // (1.0.1: the same box also takes a backup file.)
        await p.getByText(/^(I have a recovery key|I already have a shop)/).first().waitFor({ timeout: 10_000 });
        log('box to bring a shop back is on the setup intro');
      }
      await p.getByRole('button', { name: /^Start/ }).click();
      await p.getByLabel('Shop name', { exact: true }).fill(SHOP);
      await p.getByRole('checkbox', { name: /I have read the banned items list/ }).first().check();
      await p.getByRole('button', { name: 'Save and continue' }).click();
      await p.getByRole('heading', { name: 'Tell buyers about your shop' }).waitFor({ timeout: 120_000 });
      log('shop created in the setup wizard');
      await p.getByRole('button', { name: "I'll do this later" }).click();
      await p.getByRole('heading', { name: 'How do buyers pay you?' }).waitFor({ timeout: 60_000 });
      await p.getByText('PayPal', { exact: true }).first().click();
      await p.getByRole('textbox', { name: 'PayPal.me' }).fill('wintestshop');
      await p.getByRole('button', { name: 'Save and continue' }).click();
      await p.getByRole('heading', { name: 'How do you send your items?' }).waitFor({ timeout: 120_000 });
      await p.getByRole('button', { name: "I'll do this later" }).click();
      await p.getByRole('heading', { name: 'Your shop is ready' }).waitFor({ timeout: 60_000 });
      await p.screenshot({ path: `shots/${phase}-1c-setup-done.png` });
      await p.getByRole('button', { name: 'Go to my dashboard' }).click();
      await sleep(2000);
    } else {
      await p.getByRole('button', { name: 'Open your shop' }).click();
      await sleep(2000);
      await p.getByLabel('Shop name', { exact: true }).fill(SHOP);
      await p.getByLabel('PayPal.me name').fill('wintestshop');
      // From 0.9.7 a new shop must confirm the banned items list (older versions have no box).
      const rules = p.getByRole('checkbox', { name: /I have read the banned items list/ });
      if (await rules.count()) await rules.first().check();
      await p.getByRole('button', { name: 'Create shop' }).click();
      await p.getByText('✓ Saved').first().waitFor({ timeout: 120_000 });
      log('shop created');
    }
    await nav('Listings');
    await sleep(2000);
    await p.getByRole('button', { name: '+ Add a listing' }).first().click();
    await sleep(2000);
    // From 0.9.9 a new listing opens the listing wizard: its first screen, then the full form with what was picked.
    const lw = p.getByRole('heading', { name: 'What are you selling?' }).first();
    if (await p.getByRole('button', { name: 'Show the full form' }).isVisible().catch(() => false)) {
      await p.screenshot({ path: `shots/${phase}-1d-listing-wizard.png` });
      await lw.waitFor({ timeout: 30_000 });
      await p.getByRole('button', { name: 'Show the full form' }).click();
      await sleep(1000);
      log('listing wizard opened, full form shown');
    }
    await p.getByLabel('Title', { exact: true }).fill(ITEM);
    await p.getByLabel('Description', { exact: true }).fill('A test listing made by the Windows update test.');
    await p.getByLabel('Price for card & PayPal (USD)').fill('25');
    await p.getByRole('button', { name: 'Publish', exact: true }).click();
    await p.locator('main').getByText(ITEM).first().waitFor({ timeout: 120_000 });
    log('listing published');
    // A setting kept on this computer (the app keeps its settings in the window's storage).
    await p.evaluate(() => localStorage.setItem('peercraft.wintest', 'kept'));
  }
  let moved = null;
  if (phase === 'move') {
    await p.getByRole('heading', { name: "Let's get your shop ready" }).waitFor({ timeout: 120_000 });
    const file = require('path').resolve('move-backup.json');
    moved = await require('./backup.cjs')(file, 'wintest-123', SHOP, ITEM);
    log('backup file made, MB:', Math.round(fs.statSync(file).size / 1e6));
    await p.getByText(/^I already have a shop/).click();
    // Given by its path: Playwright itself sends no file this big to a window it did not open.
    const s = await p.context().newCDPSession(p), { root } = await s.send('DOM.getDocument');
    const { nodeId } = await s.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'details.back input[type=file]' });
    await s.send('DOM.setFileInputFiles', { nodeId, files: [file] });
    const pw = p.getByPlaceholder('Password for the file', { exact: true });
    await pw.waitFor({ timeout: 120_000 });
    await pw.fill('wintest-123');
    const t = Date.now();
    await p.getByRole('button', { name: 'Open and restore' }).click();
    await p.getByText(`Restored: shop and ${moved.products.length} listings.`).waitFor({ timeout: 600_000 });
    log('shop and listings back, seconds:', Math.round((Date.now() - t) / 1000));
    await p.screenshot({ path: `shots/${phase}-1b-restored.png` });
    await p.getByRole('button', { name: /^Open my shop/ }).click();
    await sleep(8000);
  }
  if (phase === 'check' || phase === 'move') {
    // After a big update the settings come back with the shop copy, a few seconds after start.
    let kept = null;
    for (let i = 0; i < 30 && kept !== 'kept'; i++) {
      kept = await p.evaluate(() => localStorage.getItem('peercraft.wintest'));
      if (kept !== 'kept') await sleep(2000);
    }
    // An updated app with a shop must never show the setup wizard.
    if (await p.getByRole('heading', { name: "Let's get your shop ready" }).isVisible().catch(() => false)) throw new Error('the setup wizard opened for a shop that already exists');
    if (version && kept !== 'kept') throw new Error(`settings on this computer were lost (got ${kept})`);
    log('settings on this computer kept:', kept);
  }
  // Both phases: the shop and its listing are in the Shop Manager. After a big update the app
  // shows its welcome page once the shop is back, which can take the window off Listings: ask again.
  for (let i = 0; ; i++) {
    await nav('Listings');
    try { await p.locator('main').getByText(ITEM).first().waitFor({ timeout: 15_000 }); break; }
    catch (e) { if (i >= 8) throw e; }
  }
  await p.screenshot({ path: `shots/${phase}-2-listings.png` });
  if (moved) {
    const main = p.locator('main');
    for (const x of moved.products) await main.getByText(x.title, { exact: true }).first().waitFor({ timeout: 30_000 });
    const shown = new Set(await main.locator('img').evaluateAll(a => a.filter(i => i.naturalWidth > 0).map(i => i.src)));
    const lost = moved.products.filter(x => !shown.has(x.cover_image));
    if (lost.length) throw new Error(`${lost.length} of ${moved.products.length} pictures are not the same after the move`);
    log(`all ${moved.products.length} listings are there, each with its own picture`);
  }
  await nav('Info & appearance');
  await p.locator('main').getByText(SHOP).first().waitFor({ timeout: 60_000 });
  await p.screenshot({ path: `shots/${phase}-3-shop.png` });
  log(`OK: "${SHOP}" with "${ITEM}" is there`);
  if (phase === 'create') {
    // The app copies the shop outside its data folder (desktop/pc-carry.ts) to put it back after a
    // big update (0.9 -> 1.0), every 10 minutes and whenever the window is hidden. The test closes
    // the app within seconds, so ask for that copy now, as hiding the window would.
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await sleep(10_000);
    log('shop copy saved for a big update');
  }
  // Close the app the way a person does, so the window's storage is written to disk (the test
  // stops whatever is left by force afterwards, which would lose it).
  await sleep(5000);
  try { const s = await b.newBrowserCDPSession(); await s.send('Browser.close'); log('app closed'); } catch (e) { log('close:', e.message); }
  await sleep(15_000);
  process.exit(0);
})().catch(async e => {
  console.error(`[${phase}] FAILED:`, e.message);
  if (page) {
    await page.screenshot({ path: `shots/${phase}-9-failed.png` }).catch(() => {});
    const text = await page.innerText('body').catch(() => '');
    console.error(`[${phase}] the window says:\n` + text.slice(0, 2500));
    const buttons = await page.getByRole('button').allInnerTexts().catch(() => []);
    console.error(`[${phase}] buttons:`, JSON.stringify(buttons.map(t => t.trim()).filter(Boolean).slice(0, 60)));
  }
  process.exit(1);
});

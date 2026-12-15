const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ExcelJS = require('exceljs');

const base = process.env.NOTIONMUN_URL || process.env.MOTION_URL || 'http://127.0.0.1:8001';

async function main() {
  await fs.mkdir('test-results', { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: 'msedge', timeout: 30000 });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const motionStyle = (selector, pseudo = null) => page.locator(selector).first().evaluate((element, part) => {
    const style = getComputedStyle(element, part);
    return { name: style.animationName, duration: parseFloat(style.animationDuration),
      delay: parseFloat(style.animationDelay), transition: style.transitionDuration, translate: style.translate };
  }, pseudo);
  const expectBrief = async (selector, name, pseudo) => {
    const style = await motionStyle(selector, pseudo);
    assert.equal(style.name, name);
    assert.ok(style.duration >= 0.15 && style.duration <= 0.3, `${name}: ${style.duration}s`);
    assert.ok(style.duration + style.delay <= 0.34);
  };
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => console.log('REQUEST FAILED', request.url(), request.failure()));
  page.on('dialog', (dialog) => dialog.accept());
  const go = async (route) => {
    await page.goto(base + route);
    await page.locator('.app-shell').first().waitFor();
    await page.waitForFunction(() => !document.querySelector('.loading-state'));
  };
  try {
    await go('/');
    await page.getByRole('heading', { name: 'United Nations Security Council', exact: true }).waitFor();
    assert.equal(await page.locator('.workspace-home').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(247, 249, 248)');
    assert.ok((await page.title()).includes('NotionMUN.com'));
    await page.getByRole('link', { name: 'NotionMUN.com home' }).first().waitFor();
    await page.locator('.venue-photo img').waitFor();
    assert.ok((await page.locator('.venue-photo').innerText()).includes('CC BY 4.0'));
    assert.equal(await page.locator('.notebook-signoff p').innerText(), 'From Motion To Notion');
    assert.equal(await page.locator('.sidebar-bottom p').innerText(), 'From Motion To Notion');
    assert.equal(await page.locator('.brand-quote blockquote').innerText(), '"I love NotionMUN"');
    assert.ok((await page.locator('.brand-quote figcaption').innerText()).startsWith('- Paul T.\n'));
    assert.equal(await page.locator('.brand-quote time').innerText(), '11/4/2026');
    assert.equal(await page.locator('.brand-quote time').getAttribute('datetime'), '2026-11-04');
    await page.getByLabel("Chair's notes").fill('Invite smaller delegations into the next caucus.');
    await page.reload();
    await page.getByLabel("Chair's notes").waitFor();
    assert.equal(await page.getByLabel("Chair's notes").inputValue(), 'Invite smaller delegations into the next caucus.');
    const originalState = await context.storageState();
    await expectBrief('.workspace-home', 'nm-page');
    await expectBrief('.committee-heading', 'nm-rise');
    await expectBrief('.overview-metrics', 'nm-rise');
    await expectBrief('.notion-desk-grid', 'nm-rise');
    assert.equal((await motionStyle('.notion-desk-grid')).delay, 0.07);
    await expectBrief('.notion-nav-link.active', 'nm-marker', '::after');
    await expectBrief('.attendance-meter i', 'nm-meter');
    const navIcon = '.notion-nav-link:not(.active) > svg';
    await page.locator('.notion-nav-link:not(.active)').first().hover();
    await page.waitForFunction((selector) => getComputedStyle(document.querySelector(selector)).translate === '5px', navIcon);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal((await motionStyle(navIcon)).translate, 'none');
    assert.equal((await motionStyle('.notion-desk-grid')).name, 'none');
    assert.equal((await motionStyle('.workspace-home')).name, 'none');
    assert.equal((await motionStyle('.notion-nav-link.active', '::after')).name, 'none');
    assert.equal((await motionStyle('.primary-button')).transition, '0s');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    console.log('PASS workspace and stylesheet');

    await page.waitForFunction(() => ['SessionPage', 'RollCallPage', 'MotionPage', 'GeneralVotingPage'].every(
      (name) => performance.getEntriesByType('resource').some((entry) => entry.name.includes('/' + name))
    ));
    await page.evaluate(() => {
      window.loadingFlashes = 0;
      new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node.classList?.contains('loading-state')) window.loadingFlashes++;
          }
        }
      }).observe(document.querySelector('.notion-main'), { childList: true, subtree: true });
    });
    await page.getByRole('link', { name: 'Open speakers list' }).click();
    await page.getByRole('heading', { name: 'United States', exact: true }).waitFor();
    const queue = page.locator('.queue-list .queue-entry');
    const sampleMoves = () => page.evaluate(() => Array.from(document.querySelectorAll('.queue-list .queue-entry'))
      .flatMap((row) => row.getAnimations().filter((a) => a.id === 'queue-move')
        .map((a) => a.effect.getKeyframes()[0].transform)));
    await queue.nth(2).getByTitle('Move up', { exact: true }).click();
    const swap = await sampleMoves();
    assert.ok(swap.some((s) => s.startsWith('translateY(-')) && swap.some((s) => /^translateY\(\d/.test(s)));
    assert.match(await queue.nth(1).innerText(), /France/);
    await page.keyboard.press('Control+z');
    assert.match(await queue.nth(1).innerText(), /United Kingdom/);
    await queue.nth(1).getByTitle('Move to bottom', { exact: true }).click();
    assert.match(await queue.last().innerText(), /United Kingdom/);
    assert.ok((await sampleMoves()).length > 0);
    await page.keyboard.press('Control+z');
    assert.match(await queue.nth(1).innerText(), /United Kingdom/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await queue.nth(2).getByTitle('Move to top', { exact: true }).click();
    assert.deepEqual(await sampleMoves(), []);
    await page.getByRole('heading', { name: 'France', exact: true }).waitFor();
    await page.keyboard.press('Control+z');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('link', { name: 'Attendance', exact: true }).click();
    await page.getByLabel('Search roster').waitFor();
    await page.getByRole('link', { name: 'The floor', exact: true }).click();
    await page.getByRole('heading', { name: 'United States', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.loadingFlashes), 0);
    console.log('PASS warm chair routes, queue motion, interruption and reduced motion');
    const floorButton = (name) => page.getByRole('button', { name, exact: true });
    await floorButton("Chair's notebook").click();
    const notes = page.getByLabel("Chair's notes");
    const originalNotes = await notes.inputValue();
    await floorButton('Stamp speaker').click();
    assert.match(await notes.inputValue(), /United States: $/);
    await notes.fill('Private chair observation.');
    await floorButton('Done').click();
    await floorButton('Caucus clock').click();
    await floorButton('5 min').click();
    await floorButton('Set clock').click();
    assert.match(await page.locator('.floor-capacity').innerText(), /2 more full speeches.*2 over capacity/);
    await floorButton('Extend caucus by one minute').click();
    assert.equal(await page.locator('.floor-clock strong').innerText(), '06:00');
    await floorButton('Start caucus').click();
    await floorButton('-15s').click();
    await page.getByRole('link', { name: 'Attendance', exact: true }).click();
    await page.getByLabel('Search roster').waitFor();
    await page.getByRole('link', { name: 'The floor', exact: true }).click();
    await floorButton('Pause caucus').waitFor();
    await page.waitForFunction(() => document.querySelector('.floor-clock strong')?.textContent.startsWith('05:'));
    await floorButton('Pause caucus').click();
    await page.locator('.speech-timer').getByText('01:15', { exact: true }).waitFor();
    const room = await context.newPage();
    await room.goto(base + '/present');
    await room.getByLabel('Caucus clock').waitFor();
    assert.ok((await room.getByLabel('Caucus clock').innerText()).includes(await page.locator('.floor-clock strong').innerText()));
    assert.equal(await room.getByText('Private chair observation.').count(), 0);
    await room.close();
    await floorButton("Chair's notebook").click();
    assert.equal(await notes.inputValue(), 'Private chair observation.');
    await notes.fill(originalNotes);
    await floorButton('Done').click();
    await floorButton('Edit caucus clock').click();
    await floorButton('Remove clock').click();
    await floorButton('Reset timer').click();
    for (let i = 0; i < 5; i++) await floorButton('-15s').click();
    await page.getByText('Final 15 seconds').waitFor();
    await floorButton('Reset timer').click();
    console.log('PASS caucus capacity, navigation, presenter clock, private notes and warning');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.waitForTimeout(1300);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    const pausedTime = await page.locator('.speech-timer').innerText();
    await page.getByRole('button', { name: 'Next speaker', exact: true }).click();
    assert.ok((await sampleMoves()).length > 0);
    await page.getByRole('heading', { name: 'United Kingdom', exact: true }).waitFor();
    await expectBrief('.session-speaker-heading h1', 'nm-speaker');
    assert.equal((await motionStyle('.speech-timer')).name, 'none');
    await page.locator('.queue-exit').waitFor({ state: 'detached' });
    const picker = page.getByRole('button', { name: /Not yet spoken/ });
    const openPicker = async () => {
      await picker.click();
      await page.getByRole('dialog', { name: 'Not yet spoken' }).waitFor();
    };
    await openPicker();
    await expectBrief('dialog[open]', 'nm-dialog');
    await expectBrief('dialog[open]', 'nm-dim', '::backdrop');
    assert.equal(await page.getByRole('checkbox', { name: /United States/ }).count(), 0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Undo queue change' }).click();
    await page.getByRole('heading', { name: 'United States', exact: true }).waitFor();
    assert.equal(await page.locator('.speech-timer').innerText(), pausedTime);
    await page.getByRole('button', { name: 'Redo queue change' }).click();
    await page.getByRole('heading', { name: 'United Kingdom', exact: true }).waitFor();
    await openPicker();
    await page.getByRole('checkbox', { name: /Japan/ }).check();
    await page.getByLabel('Search unspoken delegations').fill('IND');
    await page.getByRole('checkbox', { name: /India/ }).check();
    await page.getByRole('button', { name: 'Add to queue (2)' }).click();
    assert.match(await queue.nth(-2).innerText(), /Japan/);
    assert.match(await queue.last().innerText(), /India/);
    await page.getByRole('button', { name: 'Undo queue change' }).click();
    assert.equal(await queue.count(), 4);
    await page.getByRole('button', { name: 'Undo queue change' }).click();
    await page.getByRole('heading', { name: 'United States', exact: true }).waitFor();
    await page.getByPlaceholder('Country...').fill('Brazil');
    await page.getByPlaceholder('Country...').press('Enter');
    await page.getByText('Brazil', { exact: true }).waitFor();
    assert.ok(await page.getByRole('button', { name: 'Redo queue change' }).isDisabled());
    await page.reload();
    await page.getByText('Brazil', { exact: true }).waitFor();
    console.log('PASS timer, next, undo, queue persistence');

    await go('/rollcall');
    await expectBrief('.rollcall-total', 'nm-change');
    const search = page.getByLabel('Search roster');
    const filter = page.getByLabel('Filter attendance');
    const rows = page.locator('.delegate-roster-row');
    const bulk = page.locator('.rollcall-everyone');
    const absent = bulk.getByRole('button', { name: 'Absent', exact: true });
    const total = await rows.count();
    await search.fill('United');
    const matched = await rows.count();
    assert.ok(matched >= 2 && matched < total);
    await absent.click();
    if (await page.getByRole('dialog').count()) await page.getByRole('button', { name: 'Confirm' }).click();
    await page.getByLabel('Clear filters').click();
    await filter.selectOption('absent');
    assert.equal(await rows.count(), matched);
    await rows.first().getByRole('button', { name: 'Present', exact: true }).click();
    assert.equal(await rows.count(), matched - 1);
    const undo = page.getByRole('button', { name: 'Undo attendance change' });
    await undo.click();
    await undo.click();
    assert.equal(await rows.count(), 0);
    assert.ok(await absent.isDisabled());
    await page.keyboard.press('Control+Shift+z');
    assert.equal(await rows.count(), matched);
    await undo.click();
    await page.getByLabel('Clear filters').click();
    await absent.click();
    await page.getByRole('dialog', { name: 'Apply to everyone?' }).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(await rows.count(), total);
    const row = page.locator('.delegate-roster-row').first();
    await row.getByRole('button', { name: 'Absent', exact: true }).click();
    assert.equal(await row.getByRole('button', { name: 'Absent', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.reload();
    await page.locator('.delegate-roster-row').first().waitFor();
    assert.equal(await page.locator('.delegate-roster-row').first().getByRole('button', { name: 'Absent', exact: true }).getAttribute('aria-pressed'), 'true');
    console.log('PASS attendance persistence');

    await go('/motion');
    await page.locator('textarea').fill('Brazil motions for a moderated caucus of 10 minutes with 60 seconds speaking time on regional security');
    await page.locator('textarea').press('Enter');
    await page.getByRole('heading', { name: 'Moderated Caucus', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Voting', exact: true }).click();
    await page.getByLabel('Majority rule').selectOption('two-thirds');
    await page.getByRole('button', { name: 'Increase For votes', exact: true }).click();
    await page.reload();
    await page.getByRole('heading', { name: 'Moderated Caucus', exact: true }).waitFor();
    console.log('PASS motion parsing, logging and voting');
    await go('/session');
    await page.locator('.floor-clock strong').waitFor();
    assert.equal(await page.locator('.floor-clock strong').innerText(), '10:00');
    assert.match(await page.locator('.floor-capacity').innerText(), /9 more full speeches/);

    await go('/resolutions');
    await page.getByLabel('Resolution title', { exact: true }).fill('Draft resolution 1.1');
    await page.getByLabel('Sponsors', { exact: true }).fill('Brazil, Ghana, Japan');
    await page.getByLabel('Resolution text', { exact: true }).fill('1. Calls for transparent reporting;\n2. Encourages regional coordination.');
    await page.getByRole('button', { name: 'Save resolution' }).click();
    await page.getByRole('status').filter({ hasText: 'Resolution saved.' }).waitFor();
    await page.reload();
    await page.getByLabel('Resolution title', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Resolution title', { exact: true }).inputValue(), 'Draft resolution 1.1');
    await page.getByRole('button', { name: 'Present', exact: true }).click();
    await page.getByRole('dialog', { name: 'Resolution display' }).waitFor();
    await page.screenshot({ path: 'test-results/presentation.png' });
    await page.getByRole('button', { name: 'Close dialog' }).click();
    const [textDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download resolution' }).click()]);
    assert.ok(textDownload.suggestedFilename().endsWith('.txt'));
    console.log('PASS resolution create, save, reload, present and download');

    await go('/settings');
    await page.getByRole('button', { name: 'Black', exact: true }).click();
    assert.equal(await page.locator('html').getAttribute('data-app-theme'), 'dark');
    await page.getByRole('switch', { name: 'Reduced motion', exact: true }).click();
    assert.equal(await page.locator('html').getAttribute('data-app-reduced-motion'), 'true');
    await page.locator('.notion-nav-link:not(.active)').first().hover();
    assert.equal((await motionStyle(navIcon)).translate, 'none');
    assert.equal((await motionStyle('.notion-nav-link.active', '::after')).name, 'none');
    await page.keyboard.press('Control+k');
    await page.getByRole('dialog', { name: 'Quick find' }).waitFor();
    assert.equal((await motionStyle('dialog[open]')).name, 'none');
    assert.equal((await motionStyle('dialog[open]', '::backdrop')).name, 'none');
    await page.keyboard.press('Escape');
    await page.getByRole('switch', { name: 'Reduced motion', exact: true }).click();
    console.log('PASS short transitions and browser/app reduced motion');
    await page.getByRole('button', { name: 'White', exact: true }).click();
    console.log('PASS themes and reduced motion');

    await go('/');
    const [backupDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Backup', exact: true }).click()]);
    const backup = JSON.parse(await fs.readFile(await backupDownload.path(), 'utf8'));
    assert.equal(backup.format, 'motion-workspace');
    assert.equal(backup.conference.committees[backup.conference.activeCommittee].delegates[0].speakingTime, 0);
    assert.equal(Object.values(backup.conference.committees)[0].resolutions.length, 1);
    await page.getByLabel("Chair's notes").fill('Temporary note after the backup.');
    await page.getByLabel('Restore workspace backup').setInputFiles({ name: 'same-committee.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await page.waitForFunction(() => document.querySelector('[aria-label="Chair\'s notes"]')?.value === 'Invite smaller delegations into the next caucus.');
    await page.getByLabel('Import conference workbook').setInputFiles({ name: 'Roster.csv', mimeType: 'text/csv', buffer: Buffer.from('Country,Delegate\nBrazil,Ana\nFrance,Jean') });
    await page.getByRole('dialog', { name: 'Choose a committee' }).locator('.picker-list button').first().click();
    assert.equal(await page.getByRole('meter', { name: 'Attendance', exact: true }).getAttribute('aria-valuemax'), '2');
    console.log('PASS CSV import');

    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('DISEC').addRows([['Country', 'Delegate'], ['Brazil', 'Ana']]);
    workbook.addWorksheet('SOCHUM').addRows([['Country', 'Delegate'], ['Japan', 'Hana']]);
    await page.getByLabel('Import conference workbook').setInputFiles({ name: 'Conference.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await workbook.xlsx.writeBuffer()) });
    await page.getByRole('dialog', { name: 'Choose a committee' }).locator('.picker-list button').first().waitFor();
    assert.equal(await page.getByRole('dialog', { name: 'Choose a committee' }).locator('.picker-list button').count(), 2);
    await page.getByRole('dialog', { name: 'Choose a committee' }).locator('.picker-list button').first().click();
    await page.getByLabel('Active committee').selectOption('SOCHUM');
    await page.getByRole('heading', { name: 'SOCHUM', exact: true }).waitFor();
    await page.getByLabel('Restore workspace backup').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await page.getByRole('status').filter({ hasText: 'Workspace restored.' }).waitFor();
    assert.equal(await page.getByLabel('Committee agenda').inputValue(), backup.conference.committees[backup.conference.activeCommittee].topic || '');
    assert.equal(await page.getByLabel("Chair's notes").inputValue(), 'Invite smaller delegations into the next caucus.');
    console.log('PASS XLSX committee import and backup restore');

    await go('/stats');
    const [report] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
    assert.ok((await fs.readFile(await report.path(), 'utf8')).includes('Speaking time (seconds)'));
    console.log('PASS report export');

    for (const viewport of [{ width: 1440, height: 1000 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 740 }]) {
      await page.setViewportSize(viewport);
      if (viewport.width < 760) {
        await go('/');
        await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
        await page.getByRole('dialog').getByRole('link', { name: 'Settings', exact: true }).click();
        await page.waitForURL('**/settings');
        assert.equal(await page.locator('dialog').count(), 0);
      }
      for (const route of ['/', '/session', '/rollcall', '/motion', '/vote', '/timer', '/resolutions', '/stats', '/settings', '/cloud']) {
        await go(route);
        const size = await page.evaluate(() => ({ width: innerWidth, doc: document.documentElement.scrollWidth }));
        assert.ok(size.doc <= size.width + 1, `${route} overflows at ${viewport.width}: ${size.doc}`);
        if (route === '/') {
          assert.equal(await page.locator('.notebook-signoff p').innerText(), 'From Motion To Notion');
          assert.equal(await page.locator('.brand-quote blockquote').innerText(), '"I love NotionMUN"');
        }
        await page.waitForFunction(() => [...document.images].every((img) => img.complete));
        const broken = await page.locator('img').evaluateAll((imgs) => imgs.filter((img) => img.naturalWidth === 0).map((img) => img.src));
        assert.deepEqual(broken, [], `${route} has broken images`);
        if (['/', '/session', '/rollcall', '/resolutions', '/vote'].includes(route)) await page.screenshot({ path: `test-results/${viewport.width}-${route.slice(1) || 'home'}.png`, fullPage: true });
        if (route === '/session') {
          await picker.focus();
          await picker.press('Enter');
          const dialog = page.getByRole('dialog', { name: 'Not yet spoken' });
          await dialog.getByRole('checkbox').first().check();
          assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
          await page.screenshot({ path: `test-results/${viewport.width}-speaker-picker.png` });
          await page.keyboard.press('Escape');
        }
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS desktop/mobile route layouts, assets and no page errors');

    await page.getByRole('contentinfo').getByRole('link', { name: 'Photo credits', exact: true }).click();
    await page.getByRole('heading', { name: 'Photography credits', exact: true }).waitFor();
    await page.waitForFunction(() => [...document.images].every((img) => img.complete));
    assert.equal(await page.locator('.photo-credit-record img').count(), 2);
    assert.deepEqual(await page.locator('.photo-credit-record img').evaluateAll((imgs) => imgs.filter((img) => img.naturalWidth === 0).map((img) => img.src)), []);
    assert.equal(await page.locator('#image-credits a').filter({ hasText: 'CC BY 4.0' }).count(), 2);
    assert.ok(await page.getByRole('heading', { name: 'Photography credits', exact: true }).evaluate((el) => el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().top < innerHeight));
    console.log('PASS visible photo credits, license links and reference photographs');

    await page.getByRole('contentinfo').getByRole('link', { name: 'Flag credits', exact: true }).click();
    await page.getByRole('heading', { name: 'Flag artwork credits', exact: true }).waitFor();
    await page.waitForFunction(() => [...document.images].every((img) => img.complete));
    assert.equal(await page.locator('.flag-credit-examples img').count(), 6);
    assert.deepEqual(await page.locator('.flag-credit-examples img').evaluateAll((imgs) => imgs.filter((img) => img.naturalWidth === 0).map((img) => img.src)), []);
    assert.ok((await page.locator('#flag-credits').innerText()).includes('Copyright (c) 2021 Yummygum'));
    console.log('PASS flag credits, rendered upstream flags and license notice');

    const reopened = await browser.newContext({ storageState: await context.storageState() });
    const restored = await reopened.newPage();
    await restored.goto(base + '/');
    await restored.getByRole('heading', { name: 'United Nations Security Council', exact: true }).waitFor();
    assert.equal(await restored.getByLabel('Active committee').inputValue(), backup.conference.activeCommittee);
    await reopened.close();
    const fresh = await browser.newContext({ storageState: originalState });
    const home = await fresh.newPage();
    await home.goto(base + '/');
    await home.getByRole('heading', { name: 'United Nations Security Council', exact: true }).waitFor();
    await fresh.close();
    console.log('PASS restore in a new browser session');
  } finally { await browser.close(); }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

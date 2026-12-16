// verify.mjs: open index.html from disk in headless Chrome and play it.
//   node verify.mjs            (after pnpm install --frozen-lockfile at the repository root, with current Google Chrome)
// CHROMIUM_PATH=/path/to/chrome uses another Chromium build, subject to the version guard.
// Covers: loading with no network and no errors; the map and locking; every level
// played to its lesson card with real clicks; pointer drag and keyboard play; hints,
// undo, losing, the demo player; saved progress across a reload and input before the
// result card opens; tap feedback timing, with and without reduced motion; and layout
// bounds at desktop, phone and tablet size, also with a wide font for --round.
import assert from 'node:assert/strict';
import { mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './scripts/browser.mjs';

const WIDE_FONT = '"DejaVu Sans", Verdana, sans-serif';
const output = fileURLToPath(new URL('./output/playwright/', import.meta.url));
await mkdir(output, { recursive: true });
const browser = await launchBrowser({ headless: true });
const url = new URL('./index.html', import.meta.url).href;
const errors = [], requests = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', (r) => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
};
const shot = async (page, name) => { const f = output + name + '.png'; await page.screenshot({ path: f }); assert.ok((await stat(f)).size > 15_000, `${name}: the screenshot has content`); };
const state = (page) => page.evaluate(() => BB.app.api.state());
const hint = (page) => page.evaluate(() => BB.app.api.hint());
const tap = (page, label, exact = true) => page.locator(exact ? `#stage [aria-label="${label}"]` : `#stage [aria-label^="${label}"]`).first().click();
const modalText = (page) => page.locator('#modal .card').innerText();
const filled = (page) => page.locator('.progress .bar').evaluate((bar) => {
  const b = bar.getBoundingClientRect(), f = bar.firstElementChild.getBoundingClientRect(), inner = b.width - bar.clientLeft * 2;
  if (f.height < bar.clientHeight - 1) return `fill is ${f.height} px tall in a ${bar.clientHeight} px bar`;
  return Math.round(1000 * Math.max(0, f.right - b.left - bar.clientLeft) / inner) / 1000;
});
const growth = (page) => page.locator('.progress .bar i').evaluate(async (i) => {
  await new Promise(requestAnimationFrame);
  const a = i.getAnimations().find((x) => x.transitionProperty === 'transform');
  if (!a) return null;
  await a.ready;
  const lag = Math.round(a.startTime - window.pressedAt), ms = a.effect.getComputedTiming().duration;
  await a.finished;
  return { lag, ms };
});

try {
  // ── A fresh visitor, playing with the mouse ───────────────────────────
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  watch(page);
  await page.goto(url);
  await page.waitForFunction(() => window.BB && BB.app);
  assert.equal(await page.locator('.chip').count(), 34);
  assert.equal(await page.locator('.chip:not(.locked)').count(), 1, 'only the first level is open to a new player');
  assert.doesNotMatch(await page.locator('.progress').innerText(), /to go/, 'a new player is not told how far there is to go');
  assert.deepEqual(await page.locator('.world .wdone').allInnerTexts(), ['0 / 5', '0 / 5', '0 / 3', '0 / 3', '0 / 3', '0 / 4', '0 / 2', '0 / 5', '0 / 3'], 'each world counts its levels');
  await shot(page, '01-map');
  await page.getByRole('button', { name: 'Start' }).click();
  assert.match(await modalText(page), /Zero Is First[\s\S]*array[\s\S]*Goal/i);
  await page.getByRole('button', { name: 'Play' }).click();

  // 1-1: a wrong locker is a strike, the right ones win.
  let s = await state(page);
  await tap(page, `Box ${(s.target + 1) % 8}, closed`);
  assert.equal((await state(page)).strikes, 1);
  for (let i = 0; i < 4; i++) await tap(page, `Box ${(await state(page)).target}, closed`);
  await page.waitForSelector('#modal .card.win');
  assert.match(await modalText(page), /Array indexing[\s\S]*O\(1\)[\s\S]*lockers\[0\]/);
  assert.equal(await page.locator('#modal .bigstars > .on').count(), 2, 'one mistake costs a star');
  await shot(page, '02-win-card');
  await page.getByRole('button', { name: /^Next:/ }).click();
  assert.equal((await state(page)).mode, 'linear');
  await page.getByRole('button', { name: 'Play' }).click();

  // 1-2: Murphy keeps the number in the last box, whatever order we open them in.
  for (const i of [3, 0, 6, 1, 5, 2, 4]) { assert.equal((await state(page)).status, 'play'); await tap(page, `Box ${i}, closed`); }
  await page.waitForSelector('#modal .card.win');
  assert.equal(await page.locator('#modal .bigstars > .on').count(), 3);
  await page.getByRole('button', { name: /^Next:/ }).click();
  await page.getByRole('button', { name: 'Play' }).click();

  // 1-3: opening boxes left to right loses; the lesson card says why; halving wins.
  for (const i of [0, 1, 2, 3]) await tap(page, `Box ${i}, closed`);
  await page.waitForSelector('#modal .card.fail');
  assert.match(await modalText(page), /Out of peeks[\s\S]*same size/);
  await shot(page, '03-murphy-wins');
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.locator('#hint').click();
  assert.match(await page.locator('#say').innerText(), /middle one, \[7\]/);
  assert.equal(await page.locator('#stage .tile.hot').count(), 1, 'the hinted box glows');
  for (let n = 0; n < 4; n++) await tap(page, `Box ${(await hint(page)).a.i}, closed`);
  await page.waitForSelector('#modal .card.win');
  assert.equal(await page.locator('#modal .bigstars > .on').count(), 2, 'a hint caps the result at two stars');

  // Watching the algorithm: the demo replays it with the code alongside.
  await page.getByRole('button', { name: 'Watch it run' }).click();
  await page.waitForSelector('#codepane .ln.hot', { timeout: 15000 });
  assert.match(await page.locator('#codepane .ln.hot').innerText(), /mid = \(lo \+ hi\) \/\/ 2/);
  await page.getByRole('button', { name: 'Fast speed' }).or(page.getByRole('button', { name: 'Normal speed' })).click();
  await page.waitForFunction(() => BB.game.demo && BB.game.demo.done, null, { timeout: 30000 });
  assert.equal((await state(page)).ops, 4);
  await shot(page, '04-demo');
  await page.getByRole('button', { name: 'My turn' }).click();
  assert.equal((await state(page)).ops, 0);
  assert.deepEqual(await page.evaluate(() => BB.app.api.save().stars), { '1-1': 2, '1-2': 3, '1-3': 2 });

  // Progress survives a reload, and the map unlocks exactly one more level.
  await page.evaluate(() => { window.unloaded = true; location.hash = ''; });
  await page.reload();
  await page.waitForFunction(() => window.BB && BB.app);
  assert.equal(await page.evaluate(() => window.unloaded), undefined, 'the page really reloaded');
  assert.equal(await page.locator('.chip:not(.locked)').count(), 4);
  assert.match(await page.locator('.btn.primary').first().innerText(), /Continue: One in a Million/);
  assert.match(await page.locator('.progress').innerText(), /3 \/ 33 levels · 30 to go/, 'the map says how many levels are left');
  assert.equal(await page.locator('.world .wdone').first().innerText(), '3 / 5', 'World 1 shows three of five done');
  assert.equal(await page.locator('.progress .bar i').evaluate((i) => i.getAnimations().length), 0, 'a reload does not replay progress already shown');
  assert.equal(await filled(page), Math.round(1000 * 3 / 33) / 1000, 'the bar fills three thirty-thirds');
  await page.locator('[data-book]').click();
  assert.equal(await page.locator('#book details.card').count(), 3);
  assert.equal(await page.locator('#book .card.unknown').count(), 31);
  await shot(page, '05-notebook');
  await context.close();

  const still = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const r = await still.newPage();
  watch(r);
  await r.goto(url);
  await r.waitForFunction(() => window.BB && BB.app);
  await r.getByRole('button', { name: 'Start' }).click();
  await r.getByRole('button', { name: 'Play' }).click();
  for (let i = 0; i < 4; i++) await tap(r, `Box ${(await state(r)).target}, closed`);
  await r.locator('#play [data-home]').click();
  assert.equal(await r.locator('.progress .bar i').evaluate((i) => i.getAnimations().length), 0, 'with reduced motion the bar does not animate');
  assert.equal(await filled(r), Math.round(1000 / 33) / 1000, 'with reduced motion the bar shows the new level at once');
  await still.close();

  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const q = await ctx3.newPage();
  watch(q);
  await q.goto(url);
  await q.waitForFunction(() => window.BB && BB.app);
  const saved = () => q.evaluate(() => BB.app.api.save().stars);
  const cardPending = async (what) => assert.equal(await q.locator('#modal').isHidden(), true, `${what} lands before the result card opens`);

  await q.getByRole('button', { name: 'Start' }).click();
  await q.getByRole('button', { name: 'Play' }).click();
  for (let i = 0; i < 4; i++) await tap(q, `Box ${(await state(q)).target}, closed`);
  await cardPending('Map');
  await q.evaluate(() => document.addEventListener('pointerdown', (e) => { window.pressedAt = e.timeStamp; }, true));
  await q.locator('#play [data-home]').click();
  const grew = await growth(q);
  assert.ok(grew && grew.lag < 100 && grew.ms >= 300 && grew.ms <= 700, `back on the map, the bar grows to the new level at once (${JSON.stringify(grew)})`);
  assert.equal(await filled(q), Math.round(1000 / 33) / 1000, 'and stops at one thirty-third');
  assert.deepEqual(await saved(), { '1-1': 3 }, 'leaving for the map at once keeps the win');
  assert.equal(await q.locator('.chip:not(.locked)').count(), 2, 'and unlocks the next level');

  await q.locator('.chip[data-go="1-2"]').click();
  await q.getByRole('button', { name: 'Play' }).click();
  for (const i of [3, 0, 6, 1, 5, 2, 4]) await tap(q, `Box ${i}, closed`);
  await cardPending('R');
  await q.keyboard.press('r');
  assert.equal((await saved())['1-2'], 3, 'the win is saved before the card opens');
  assert.equal((await state(q)).status, 'won', 'R waits for the result card');
  assert.equal(await q.locator('#again').isDisabled(), true, 'Restart waits for the result card');
  await q.waitForSelector('#modal .card.win');
  assert.equal(await q.locator('#modal .bigstars > .on').count(), 3);

  await q.locator('#modal [data-go]').click();
  await q.locator('#modal [data-home]').click();
  await q.locator('[data-settings]').click();
  await q.getByLabel('Unlock every level').check();
  await q.getByRole('button', { name: 'Done' }).click();

  await q.locator('.chip[data-go="4-2"]').click();
  await q.getByRole('button', { name: 'Play' }).click();
  s = await state(q);
  await tap(q, `Node ${s.nodes[1].v}`); await tap(q, `Node ${s.nodes.find((n) => n.id === s.vars.new).v}`);
  await cardPending('Z');
  await q.keyboard.press('z');
  assert.equal((await state(q)).status, 'lost', 'Z waits for the result card');
  await q.waitForSelector('#modal .card.fail');

  await q.evaluate(() => BB.app.api.closeModal());
  await q.locator('#play [data-home]').click();
  await q.locator('.chip[data-go="8-5"]').click();
  await q.getByRole('button', { name: 'Play' }).click();
  await q.evaluate(() => { const api = BB.app.api; while (Object.keys(api.state().pick).length < api.state().best.length - 1) api.act(api.hint().a); });
  assert.equal(await q.evaluate(() => BB.app.api.probe(BB.app.api.hint().a)), 1);
  await q.locator('#stage [data-probe="1"]').click();
  await cardPending('H');
  await q.keyboard.press('h');
  assert.deepEqual(errors, [], 'H after the last cable raises no page error');
  await q.waitForSelector('#modal .card.win');
  assert.equal(await q.locator('#modal .bigstars > .on').count(), 3, 'H after the win is not counted as a hint');
  assert.equal((await saved())['8-5'], 3);
  await ctx3.close();

  for (const reduce of [false, true]) {
    const ctx4 = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
    const f = await ctx4.newPage();
    watch(f);
    await f.goto(url);
    await f.waitForFunction(() => window.BB && BB.app);
    await f.evaluate(() => { window.pressedAt = 0; for (const t of ['pointerdown', 'keydown']) document.addEventListener(t, (e) => { window.pressedAt = e.timeStamp; }, true); });
    const motions = (el, names) => el.evaluate(async (el, names) => {
      await new Promise(requestAnimationFrame);
      const found = {};
      for (const name of names) {
        const a = el.getAnimations({ subtree: true }).find((x) => (x.animationName || x.transitionProperty) === name);
        if (a) { await a.ready; found[name] = { lag: Math.round(a.startTime - window.pressedAt), ms: a.effect.getComputedTiming().duration }; } else found[name] = null;
      }
      return found;
    }, names);
    const motion = async (el, name) => (await motions(el, [name]))[name];
    const where = reduce ? 'with reduced motion' : 'at full speed';
    await f.getByRole('button', { name: 'Start' }).click();
    await f.getByRole('button', { name: 'Play' }).click();

    s = await state(f);
    const wrong = await f.locator(`#stage [aria-label="Box ${(s.target + 1) % 8}, closed"]`).elementHandle();
    await wrong.click();
    assert.equal(await motion(wrong, 'confirm'), null, `${where}: a refused tap does not pulse`);
    const shake = await motion(await f.locator('#stagewrap').elementHandle(), 'shake');
    if (reduce) assert.equal(shake, null, `${where}: a strike does not shake the stage`);
    else assert.ok(shake && shake.lag < 100, `${where}: a strike shakes the stage within 100 ms (${shake && shake.lag} ms)`);

    const right = await f.locator(`#stage [aria-label="Box ${(await state(f)).target}, closed"]`).elementHandle();
    await right.click();
    const pulse = await motion(right, 'confirm');
    assert.equal((await state(f)).ops, 1, `${where}: the accepted tap opened the box`);
    if (reduce) assert.equal(pulse, null, `${where}: an accepted tap does not pulse`);
    else {
      assert.ok(pulse, `${where}: an accepted tap pulses the tile`);
      assert.ok(pulse.lag < 100, `${where}: the pulse starts within 100 ms of the press (${pulse.lag} ms)`);
      assert.ok(pulse.ms >= 200 && pulse.ms <= 400, `${where}: the pulse is short (${pulse.ms} ms)`);
    }
    const keyed = await f.locator(`#stage [aria-label="Box ${(await state(f)).target}, closed"]`).elementHandle();
    await keyed.focus();
    await f.keyboard.press('Enter');
    const keyPulse = await motion(keyed, 'confirm');
    assert.equal((await state(f)).ops, 2, `${where}: Enter on a box opens it`);
    if (reduce) assert.equal(keyPulse, null, `${where}: Enter does not pulse`);
    else assert.ok(keyPulse && keyPulse.lag < 100, `${where}: Enter pulses the box within 100 ms (${JSON.stringify(keyPulse)})`);
    if (!reduce) console.log(`feedback: strike shake +${shake.lag} ms, tap pulse +${pulse.lag} ms (${pulse.ms} ms long), Enter pulse +${keyPulse.lag} ms after the press`);

    const sound = f.locator('#sound');
    const on = await f.evaluate(() => BB.app.api.save().opts.sound);
    assert.equal(await sound.getAttribute('aria-pressed'), String(on), `${where}: the sound button reports its state`);
    await sound.click();
    assert.equal(await f.evaluate(() => BB.app.api.save().opts.sound), !on);
    assert.equal(await sound.getAttribute('aria-pressed'), String(!on), `${where}: the sound button reports the new state`);
    const icons = await sound.locator('svg.ico').elementHandles();
    assert.equal(icons.length, 2, `${where}: both sound icons stay in place to crossfade`);
    const fades = await motions(icons[0], ['opacity', 'filter', 'transform']);
    for (const [prop, fade] of Object.entries(fades)) {
      if (reduce) assert.equal(fade, null, `${where}: the icons swap without a ${prop} transition`);
      else assert.ok(fade && fade.lag < 100 && fade.ms >= 150 && fade.ms <= 250, `${where}: the icons crossfade ${prop} in 150 to 250 ms (${JSON.stringify(fade)})`);
    }
    await f.waitForTimeout(300);
    const shown = await sound.evaluate((b) => [...b.querySelectorAll('svg.ico')].filter((i) => getComputedStyle(i).opacity === '1').map((i) => i.getAttribute('class')));
    assert.deepEqual(shown, [on ? 'ico mute' : 'ico loud'], `${where}: only the icon for the new state shows`);
    await ctx4.close();
  }

  // ── Everything else, with test mode on: no animation delays, all unlocked ─
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx2.newPage();
  watch(p);
  await p.goto(url + '?test');
  await p.waitForFunction(() => window.BB && BB.app);
  const open = (id) => p.evaluate((id) => BB.app.api.open(id, { quiet: true }), id);
  const st = () => state(p);

  // 1-4: drag the marker; it catches on the centre notch; keyboard works too.
  await open('1-4');
  const track = await p.locator('#stage rect.panel').boundingBox();
  await p.mouse.move(track.x + 40, track.y + track.height / 2);
  await p.mouse.down();
  await p.mouse.move(track.x + track.width / 2 + 5, track.y + track.height / 2, { steps: 6 });
  await p.mouse.up();
  assert.equal(await p.evaluate(() => BB.game.ui.g), 500000, 'the marker snaps to the exact middle');
  await tap(p, 'Guess');
  assert.deepEqual([(await st()).lo, (await st()).hi, (await st()).ops], [500001, 1000000, 1]);
  await p.locator('#stage [role="slider"]').focus();
  await p.keyboard.press('Home'); await p.keyboard.press('Enter');
  assert.equal((await st()).lo, 750001);

  // 2-2: tap one tile, then another, to swap; Z undoes and refunds the swap.
  await open('2-2');
  s = await st();
  await tap(p, `${s.arr[0]}, position 1`); await tap(p, `${s.arr[3]}, position 4`);
  assert.deepEqual([(await st()).arr[0], (await st()).arr[3], (await st()).ops], [s.arr[3], s.arr[0], 1]);
  await p.keyboard.press('z');
  assert.deepEqual([(await st()).arr, (await st()).ops], [s.arr, 0]);

  // 3-1: park cars by tapping the siding, send them out by tapping the top car.
  await open('3-1');
  for (let i = 0; i < 4; i++) await tap(p, 'Siding 1: park the next car here');
  assert.deepEqual((await st()).stacks[0], [1, 2, 3, 4]);
  for (const v of [4, 3, 2, 1]) await tap(p, `Car ${v}, top of siding: send it out`);
  assert.equal((await st()).round, 1, 'the train left reversed');

  // 4-2: swing the wrong arrow first and the garbage collector takes the list.
  await open('4-2');
  s = await st();
  const val = (id) => s.nodes.find((n) => n.id === id).v;
  await tap(p, `Node ${s.nodes[1].v}`); await tap(p, `Node ${val(s.vars.new)}`);
  await p.waitForSelector('#modal .card.fail');
  assert.match(await modalText(p), /garbage collector[\s\S]*Take that back/);
  await p.getByRole('button', { name: 'Take that back' }).click();
  assert.deepEqual([(await st()).status, (await st()).strikes], ['play', 1]);
  await tap(p, `Node ${val(s.vars.new)}`); await tap(p, `Node ${s.nodes[2].v}`);
  await tap(p, `Node ${s.nodes[1].v}`); await tap(p, `Node ${val(s.vars.new)}`);
  assert.equal((await st()).round, 1, 'spliced in the right order');

  // 4-3: move a variable by tapping its label, then a node.
  await open('4-3');
  s = await st();
  await tap(p, 'Variable b'); await tap(p, `Node ${s.nodes[1].v}`);
  assert.equal((await st()).vars.b, s.nodes[1].id);

  // 5-3: a dead-end choice of coats can be stepped back, as the hint says.
  await open('5-3');
  s = await st();
  for (const k of s.pool.slice(0, 2)) await tap(p, `Ticket ${k}`);
  assert.equal(await p.locator('#undo').isVisible(), true, 'Undo is offered while choosing coats');
  await p.locator('#undo').click();
  assert.deepEqual((await st()).picked, [s.pool[0]]);

  // 8-5: lay cables by tapping links; a keyboard user can do the same.
  await open('8-5');
  s = await st();
  for (const i of s.best.slice(0, 3)) await tap(p, `Cable ${s.g.edges[i][0]} to ${s.g.edges[i][1]}, cost ${s.g.edges[i][2]}`);
  // The line itself is a target too, away from its price tag.
  for (const i of s.best.slice(3, 6)) { const b = await p.locator('#stage path.fat').nth(i).boundingBox(); await p.mouse.click(b.x + b.width * 0.22, b.y + b.height * (s.g.edges[i].slope ? 0.22 : 0.22)); if (!(await st()).pick[i]) { await p.mouse.click(b.x + b.width * 0.78, b.y + b.height * 0.22); } assert.ok((await st()).pick[i], 'a tap on the cable line lays it'); }
  const last = s.g.edges[s.best[6]];
  await p.locator(`#stage .tile[aria-label="Cable ${last[0]} to ${last[1]}, cost ${last[2]}"]`).focus();
  await p.keyboard.press('Enter');
  assert.equal((await st()).status, 'won');
  await p.evaluate(() => BB.app.api.closeModal());

  await open('2-2');
  s = await st();
  await tap(p, `${s.arr[0]}, position 1`); await tap(p, `${s.arr[3]}, position 4`);
  await p.keyboard.press('Z');
  assert.deepEqual([(await st()).arr, (await st()).ops], [s.arr, 0], 'Z with caps lock or shift still undoes');
  await p.keyboard.press('H');
  assert.ok(await p.evaluate(() => BB.game.hint), 'H with caps lock or shift still asks for a hint');
  await tap(p, `${s.arr[0]}, position 1`); await tap(p, `${s.arr[3]}, position 4`);
  await p.keyboard.press('R');
  assert.equal((await st()).ops, 0, 'R with caps lock or shift still restarts');
  for (const [typed, id] of [['#play-2-b', '2-B'], ['#PLAY-1-1', '1-1'], ['#/Play-9-3', '9-3']]) {
    await p.evaluate((h) => { location.hash = h; }, typed);
    await p.waitForFunction((id) => BB.game.lv && BB.game.lv.id === id && location.hash === '#play-' + id, id, { timeout: 2000 }).catch(() => {});
    assert.deepEqual(await p.evaluate(() => [BB.game.lv && BB.game.lv.id, location.hash]), [id, '#play-' + id], `the link ${JSON.stringify(typed)} opens ${id} and settles on its canonical address`);
    await p.evaluate(() => BB.app.api.closeModal());
  }

  // 9-1: tap a peg to lift, tap another to drop; an illegal drop is refused.
  await open('9-1');
  await tap(p, 'Left peg', false); await tap(p, 'Right peg', false);
  await tap(p, 'Left peg', false); await tap(p, 'Right peg', false);
  s = await st();
  assert.deepEqual(s.pegs, [[3, 2], [], [1]]);
  assert.equal(s.ops, 1);
  assert.match(await p.locator('#say').innerText(), /bigger disc cannot sit on a smaller/);

  // ── Every level, start to finish, with a real mouse ──────────────────────
  // For each move of the textbook algorithm, ask the page which of its own
  // controls performs it, then click those controls where they are on screen.
  // A control that is covered, off stage or wired to the wrong action fails here.
  const lessons = await p.evaluate(() => BB.levels.map((l) => ({ id: l.id, name: l.win.name })));
  let clicks = 0;
  for (const { id, name } of lessons) {
    await open(id);
    for (let n = 0; n < 600; n++) {
      const cur = await st();
      if (cur.status !== 'play') break;
      const h = await hint(p);
      if (cur.type === 'zoom') await p.evaluate((g) => { BB.game.ui.g = g; BB.app.api.render(); }, h.a.g); // the marker drag is tested above
      const k = await p.evaluate((a) => BB.app.api.probe(a), cur.type === 'zoom' ? { t: 'guess', g: h.a.g } : h.a);
      assert.ok(k > 0, `${id}: some control performs ${JSON.stringify(h.a)}`);
      for (let i = 1; i <= k; i++) { await p.locator(`#stage [data-probe="${i}"]`).click({ timeout: 5000 }); clicks++; }
      const after = await st();
      assert.ok(after.ops !== cur.ops || after.status !== cur.status || JSON.stringify(after) !== JSON.stringify(cur), `${id}: the click changed something`);
      assert.equal(after.strikes, 0, `${id}: the click did what the hint said`);
    }
    assert.equal((await st()).status, 'won', `${id} is won`);
    await p.waitForSelector('#modal .card.win');
    assert.equal(await p.locator('#modal .bigstars > .on').count(), 3, `${id}: three stars`);
    assert.ok((await modalText(p)).includes(name), `${id}: the card names ${name}`);
    await p.evaluate(() => BB.app.api.closeModal());
  }
  assert.equal(await p.evaluate(() => Object.values(BB.app.api.save().stars).filter((n) => n === 3).length), 34);
  await p.evaluate(() => { location.hash = ''; BB.app.api.route(); });
  assert.match(await p.locator('.progress').innerText(), /33 \/ 33 levels[\s\S]*102 \/ 102/);

  // ── Nothing is drawn off the stage, at three sizes, in wide fonts too ──────
  const wideFont = `:root { --round: ${WIDE_FONT}; }`;
  for (const font of ['stylesheet', 'wide']) {
    const tag = font === 'wide' ? await p.addStyleTag({ content: wideFont }) : null;
    for (const [w, h] of [[1280, 720], [390, 780], [820, 1100]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const { id } of lessons) {
        await open(id);
        for (const moves of [0, 3]) {
          if (moves) await p.evaluate((k) => { const api = BB.app.api; for (let i = 0; i < k && api.state().status === 'play'; i++) api.act(api.hint().a); api.closeModal(); }, moves);
          const out = await p.evaluate(() => {
            const svg = document.querySelector('#stage'), box = svg.getBoundingClientRect(), bad = [];
            for (const el of svg.querySelectorAll('.tile, .lbl')) { const b = el.getBoundingClientRect(); if (!b.width) continue; if (b.left < box.left - 3 || b.right > box.right + 3 || b.top < box.top - 3 || b.bottom > box.bottom + 3) bad.push(el.getAttribute('aria-label') || el.textContent); }
            return { bad, wide: document.documentElement.scrollWidth > innerWidth + 1, small: box.height < 200 };
          });
          const where = `${id} at ${w}x${h} in ${font} fonts`;
          assert.deepEqual(out.bad, [], `${where}, after ${moves} moves: nothing is clipped by the stage`);
          assert.equal(out.wide, false, `${where}: no sideways scrolling`);
          assert.equal(out.small, false, `${where}: the stage has room`);
        }
      }
    }
    if (tag) await tag.evaluate((el) => el.remove());
  }
  await p.setViewportSize({ width: 390, height: 780 });
  const unreachable = (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((el) => el.getClientRects().length && !el.closest('[hidden]')).map((el) => {
    const b = el.getBoundingClientRect(), name = el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30);
    return Math.min(b.width, b.height) < 44 ? `${name}: ${Math.floor(Math.min(b.width, b.height))} px` : b.left < 0 || b.right > innerWidth ? `${name}: off screen` : null;
  }).filter(Boolean), sel);
  const reach = async (where, sel) => assert.deepEqual(await unreachable(sel), [], `at 390x780, ${where}: every control is on screen and at least 44 px each way`);
  await p.evaluate(() => { location.hash = ''; BB.app.api.route(); });
  await reach('the map', '#map button');
  await p.locator('[data-settings]').click();
  await reach('settings', '#modal button, #modal label.opt, #modal select');
  await p.getByRole('button', { name: 'Done' }).click();
  await p.locator('[data-book]').click();
  await p.locator('#book details.card').first().evaluate((d) => { d.open = true; });
  await reach('the notebook', '#book button, #book summary');
  await p.evaluate(() => BB.app.api.open('1-4'));
  await reach('the lesson card', '#modal button');
  await p.evaluate(() => BB.app.api.closeModal());
  await reach('the play screen', '#play .bar button, #stage [role="slider"]');
  const knob = await p.locator('#stage [role="slider"] .fill-acc').boundingBox(), g0 = await p.evaluate(() => BB.game.ui.g);
  const nearX = knob.x + knob.width / 2 + knob.width * 0.6, nearY = knob.y + knob.height / 2 - knob.width * 0.6;
  await p.mouse.move(nearX, nearY);
  await p.mouse.down(); await p.mouse.move(nearX + 60, nearY, { steps: 4 }); await p.mouse.up();
  assert.ok(await p.evaluate(() => BB.game.ui.g) > g0, 'at 390x780, a press beside the 1-4 marker, off the track, still drags it');
  for (const { id } of lessons) {
    await open(id);
    await p.evaluate(() => BB.app.api.startDemo());
    await reach(`the demo of ${id}`, '#demobar button, #play .bar button');
    await p.evaluate(() => BB.app.api.stopDemo());
  }
  await open('1-4');
  await p.evaluate(() => { const api = BB.app.api; while (api.state().status === 'play') api.act(api.hint().a); });
  await p.waitForSelector('#modal .card.win');
  await reach('the result card', '#modal button');
  await p.evaluate(() => BB.app.api.closeModal());

  await open('8-3'); await p.evaluate(() => { const api = BB.app.api; for (let i = 0; i < 3; i++) api.act(api.hint().a); });
  await shot(p, '06-phone-tablet');
  await ctx2.close();

  assert.deepEqual(requests, [], 'the game makes no network requests');
  assert.deepEqual(errors, [], 'no page errors');
  console.log(`verify: ok (34 levels played to three stars with ${clicks} real clicks; layout checked at 3 sizes in 2 font stacks). Screenshots in ${output}`);
} finally {
  await browser.close();
}

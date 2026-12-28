// Opens the game in a real browser with no window, wins fight after fight, and checks that the
// whole brown frame, with the next foe's line and the Fight button in it, is in the window on two
// phones and at two laptop sizes. The rewards before it have to fit too. It needs Chrome, Edge or Chromium, and is skipped on a
// computer without one. Set CHROME to its path if it isn't found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { FIGHTS } from '../game/journey.js';
import { createGameServer } from '../page/serve.js';

const SIZES = [[360, 740], [390, 844], [1280, 800], [1366, 650]];
const BROWSER = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find((path) => path && existsSync(path));

// Runs in the browser. Each size gets a frame, because a frame's height is exactly what you ask for.
async function playInFrames(sizes, fights) {
  const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
  async function playAt([width, height]) {
    const frame = document.createElement('iframe');
    frame.width = width;
    frame.height = height;
    frame.style.border = 0;
    frame.src = '/page/battle.html?bird=big-carl'; // the longest trick to describe
    document.body.append(frame);
    const find = (id) => frame.contentDocument.querySelector(`#${id}`);
    while (!find('stage')?.textContent) await sleep(100);
    const seen = [];
    while (seen.length < fights - 1) {
      // You always hit. The foe hits the first two times it tries, so that the words say how much
      // health you get back, in two digits, and then always misses. A guarding foe doesn't roll.
      let rolls = [];
      let hits = 0;
      frame.contentWindow.Math.random = () => rolls.shift() ?? 0;
      while (find('between').hidden) {
        if (find('move-attack').getAttribute('aria-disabled') !== 'true') {
          rolls = find('foe-next').textContent.startsWith('Next: Guard') ? [0.99] : [0.99, hits++ < 2 ? 0.99 : 0];
          find('move-attack').click();
        }
        await sleep(100);
      }
      const rewardsEnd = find('panel').getBoundingClientRect().bottom;
      while (!find('reward-step').hidden) {
        [...find('rewards').children].find((button) => button.getAttribute('aria-disabled') !== 'true')?.click();
        await sleep(100);
      }
      const page = frame.contentDocument.documentElement;
      const boxOf = (id) => {
        const { top, bottom } = find(id).getBoundingClientRect();
        return { top, bottom };
      };
      seen.push({
        size: `${width}x${height}`,
        words: find('happened').textContent,
        rewardsEnd,
        button: find('next').textContent,
        line: boxOf('happened'),
        next: boxOf('next'),
        // The dark line around the frame is an outline, which isn't part of its box.
        frameEnds: boxOf('panel').bottom + parseFloat(frame.contentWindow.getComputedStyle(find('panel')).outlineWidth),
        pageEnds: page.scrollHeight,
        scrolled: frame.contentWindow.scrollY,
        height: frame.contentWindow.innerHeight,
      });
      while (!find('between').hidden) {
        find('next').click();
        await sleep(100);
      }
    }
    return seen;
  }
  const all = await Promise.all(sizes.map(playAt));
  document.body.replaceChildren(Object.assign(document.createElement('pre'), { id: 'seen', textContent: JSON.stringify(all.flat()) }));
}

const PAGE = `<!DOCTYPE html><title>Fits</title><body><script>(${playInFrames})(${JSON.stringify(SIZES)}, ${FIGHTS.length})</script>`;

async function playInBrowser() {
  const game = createGameServer();
  const server = createServer((request, response) => {
    if (request.url === '/fits') response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE);
    else game.emit('request', request, response);
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const profile = mkdtempSync(join(tmpdir(), 'bird-war-'));
  try {
    const { stdout } = await promisify(execFile)(BROWSER, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', `--user-data-dir=${profile}`,
      '--virtual-time-budget=600000', // the page's clock runs as fast as it can
      '--dump-dom', `http://127.0.0.1:${server.address().port}/fits`,
    ], { timeout: 60000, maxBuffer: 1e8 });
    const seen = stdout.match(/<pre id="seen">(.*?)<\/pre>/)?.[1];
    assert.ok(seen, `the browser played every fight. It gave back: ${stdout.slice(0, 500)}`);
    return JSON.parse(seen);
  } finally {
    server.close();
    server.closeAllConnections();
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

test('between fights the whole frame, with the Fight button, is in the window on a phone and a laptop', { skip: !BROWSER && 'no browser found' }, async () => {
  const seen = await playInBrowser();
  assert.equal(seen.length, SIZES.length * (FIGHTS.length - 1));
  for (const { size, words, button, rewardsEnd, line, next, frameEnds, pageEnds, scrolled, height } of seen) {
    const where = `at ${size}, before "${button}"`;
    assert.match(words, /You get back \d\d health\. Next is .+: \d+ health, hits for \d+, weak to \w+\. Pick a bird it's weak to\.$/, where);
    assert.ok(rewardsEnd > 0 && rewardsEnd <= height, `${where}, the rewards end at ${rewardsEnd}, and the window at ${height}`);
    assert.equal(scrolled, 0, `${where}, the page hasn't scrolled`);
    assert.ok(line.top >= 0 && line.bottom > line.top && line.bottom <= next.top, `${where}, the next foe's line is above the button`);
    assert.ok(next.bottom > next.top && next.bottom <= frameEnds, `${where}, the button is in the frame`);
    assert.ok(frameEnds <= height, `${where}, the frame ends at ${frameEnds}, and the window at ${height}`);
    assert.ok(pageEnds <= height, `${where}, the page is ${pageEnds} high, and the window ${height}`);
  }
});

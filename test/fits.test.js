// Opens the game in a real browser with no window, wins fight after fight, and checks that the
// whole Fight button is in the window at two laptop sizes. It needs Chrome, Edge or Chromium,
// and is skipped on a computer without one. Set CHROME to its path if it isn't found.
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

const SIZES = [[1280, 800], [1366, 650]];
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
      // You always hit. The foe hits once, so that the words say how much health you get back,
      // and then always misses. A guarding foe doesn't roll.
      let rolls = [0.99, 0.99];
      frame.contentWindow.Math.random = () => rolls.shift() ?? 0;
      let first = true;
      while (find('between').hidden) {
        if (!first) rolls = find('foe-next').textContent.startsWith('Next: Guard') ? [0.99] : [0.99, 0];
        first = false;
        find('move-attack').click();
        await sleep(100);
      }
      while (!find('reward-step').hidden) {
        [...find('rewards').children].find((button) => button.getAttribute('aria-disabled') !== 'true')?.click();
        await sleep(100);
      }
      seen.push({
        size: `${width}x${height}`,
        button: find('next').textContent,
        bottom: find('next').getBoundingClientRect().bottom,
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

test('between fights the whole Fight button is in the window on a laptop', { skip: !BROWSER && 'no browser found' }, async () => {
  const seen = await playInBrowser();
  assert.equal(seen.length, SIZES.length * (FIGHTS.length - 1));
  for (const { size, button, bottom, height } of seen) {
    assert.ok(bottom > 0 && bottom <= height, `at ${size}, "${button}" ends at ${bottom}, and the window at ${height}`);
  }
});

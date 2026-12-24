import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { startServer } from '../page/serve.js';

let server;

before(async () => {
  server = await startServer(0);
});

after(() => new Promise((resolve) => server.close(resolve)));

// Sends the path exactly as written. fetch would tidy up "..", which would hide the problem.
function ask(path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const { address, port } = server.address();
    request({ host: address, port, path, method, agent: false }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => {
        resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString('utf8') });
      });
    })
      .on('error', reject)
      .end();
  });
}

test('the server listens on 127.0.0.1 only', () => {
  assert.equal(server.address().address, '127.0.0.1');
});

test('the page opens, with everything it loads', async () => {
  const page = await ask('/');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /^text\/html/);
  assert.match(page.body, /<title>Bird War<\/title>/);

  const links = [...page.body.matchAll(/(?:src|href)="(?!data:)([^"]+)"/g)].map((match) => match[1]);
  // No / in front, or they wouldn't be found on the web page, where the game sits in a folder.
  assert.deepEqual(links.sort(), ['page/main.js', 'page/style.css']);
  const types = { 'page/main.js': /^text\/javascript/, 'page/style.css': /^text\/css/ };
  for (const link of links) {
    const file = await ask(`/${link}`);
    assert.equal(file.status, 200, link);
    assert.match(file.headers['content-type'], types[link]);
  }
});

test('the bird list has Frank and Gina, and their files open', async () => {
  const list = await ask('/birds/');
  assert.equal(list.status, 200);
  assert.match(list.headers['content-type'], /^application\/json/);
  const names = JSON.parse(list.body);
  for (const name of ['frank.json', 'gina.json']) {
    assert.ok(names.includes(name), `${name} should be listed`);
    const bird = await ask(`/birds/${name}`);
    assert.equal(bird.status, 200);
    assert.equal(bird.body, readFileSync(new URL(`../birds/${name}`, import.meta.url), 'utf8'));
  }
});

test('the game code opens', async () => {
  assert.equal((await ask('/game/fight.js')).status, 200);
});

test('the sample fight opens', async () => {
  const fight = await ask('/examples/fight.json');
  assert.equal(fight.status, 200);
  assert.equal(fight.body, readFileSync(new URL('../examples/fight.json', import.meta.url), 'utf8'));
});

test('anything outside the four folders is refused', async () => {
  const paths = [
    '/package.json',
    '/RULES.md',
    '/.git/config',
    '/test/serve.test.js',
    '/examples/../package.json',
    '/../package.json',
    '/page/../package.json',
    '/page/%2e%2e/package.json',
    '/page/..%2fpackage.json',
    '/page/..%5cpackage.json',
    '/page/..\\package.json',
    '/page//../../package.json',
    '/birds/%2e%2e%2f%2e%2e%2fpackage.json',
    '/page/%00',
    '/page/%zz',
    '/page/C:/Windows/win.ini',
    '//etc/passwd',
  ];
  for (const path of paths) {
    assert.equal((await ask(path)).status, 404, path);
  }
});

test('folders and missing files are refused', async () => {
  for (const path of ['/page', '/page/', '/game/', '/examples/', '/birds', '/birds/nobody.json']) {
    assert.equal((await ask(path)).status, 404, path);
  }
});

test('only GET and HEAD are answered', async () => {
  const head = await ask('/', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
    const reply = await ask('/', method);
    assert.equal(reply.status, 405, method);
    assert.equal(reply.headers.allow, 'GET, HEAD');
  }
});

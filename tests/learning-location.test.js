'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '..', 'learning-location.js'), 'utf8');

function redirect(url) {
  const parsed = new URL(url);
  const calls = [];
  const location = {
    origin: parsed.origin,
    pathname: parsed.pathname,
    search: parsed.search,
    hash: parsed.hash,
    replace: value => calls.push(value)
  };
  vm.runInNewContext(script, { window: { location } });
  return calls;
}

for (const name of ['locks', 'elements', 'spring', 'drive', 'dynamics']) {
  const old = `https://tomtomyoung.github.io/AltSpice/${name}.html`;
  const target = `https://tomtomyoung.github.io/library/engineering/${name}.html`;
  assert.deepEqual(redirect(old), [target]);
  assert.deepEqual(redirect(old + '?clock=4&label=a%20b#test07'),
    [target + '?clock=4&label=a%20b#test07']);
  assert.deepEqual(redirect('file:///tmp/AltSpice/' + name + '.html#test07'), []);
  assert.deepEqual(redirect('http://localhost:8000/AltSpice/' + name + '.html'), []);
  assert.deepEqual(redirect('https://example.com/AltSpice/' + name + '.html'), []);
  assert.deepEqual(redirect(target), []);
}

for (const url of [
  'https://tomtomyoung.github.io/AltSpice/',
  'https://tomtomyoung.github.io/AltSpice/index.html#solid',
  'https://tomtomyoung.github.io/AltSpice/#dress-walk',
  'https://tomtomyoung.github.io/AltSpice/#couture',
  'https://tomtomyoung.github.io/AltSpice/locks.html/other',
  'https://tomtomyoung.github.io:8443/AltSpice/locks.html',
  'https://tomtomyoung.github.io/other/locks.html'
]) assert.deepEqual(redirect(url), []);

console.log('Learning redirects: 5 destinations preserve query/hash; 27 offline, editor and origin guards passed.');

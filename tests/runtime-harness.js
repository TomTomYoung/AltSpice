const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

module.exports = function runtime() {
  const root = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*><\/script>/gi)]
    .map(match => match[1]).filter(src => !/^https?:/.test(src));
  const dom = new JSDOM(html.replace(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*><\/script>/gi, ''), {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/'
  });
  for (const filename of scripts) {
    const script = dom.window.document.createElement('script');
    script.textContent = fs.readFileSync(path.join(root, filename), 'utf8');
    dom.window.document.body.appendChild(script);
  }
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom;
};

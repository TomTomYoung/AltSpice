'use strict';

// Bundle the same local resources in the same order as index.html.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="([\w.-]+\.css)">/g, (_, name) => `<style>\n${read(name)}\n</style>`)
  .replace(/<script src="([\w.-]+\.js)"><\/script>/g, (_, name) =>
    `<script>\n${read(name).replace(/<\/script/gi, '<\\/script')}\n</script>`);
if (/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('Unbundled dependency');
const output = path.resolve('Spice.html');
fs.writeFileSync(output, html, { flag: 'wx' });
console.log(output);

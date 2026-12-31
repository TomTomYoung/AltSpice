'use strict';

// Bundle the same local resources in the same order as index.html.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const anatomy = process.argv.includes('--anatomy');
const couture = process.argv.includes('--couture');
const umbrella = process.argv.includes('--umbrella');
const mechanism = process.argv.includes('--mechanism');
const lab = process.argv.includes('--lock-dynamics');
const locks = lab || process.argv.includes('--locks');
const html = read(anatomy ? 'anatomy.html' : locks ? 'locks.html' : 'index.html')
  .replace(/href="anatomy.html"/g, 'href="https://tomtomyoung.github.io/AltSpice/anatomy.html"')
  .replace('href="locks.html"', 'href="https://tomtomyoung.github.io/library/engineering/locks.html"')
  .replace(/href="index.html#/g, 'href="https://tomtomyoung.github.io/AltSpice/#')
  .replace('<body>', lab ? '<body data-start="lock-test" data-offline="locks">' : locks ? '<body data-offline="locks">' : '<body>')
  .replace('href="spring.html"', 'href="https://tomtomyoung.github.io/library/engineering/spring.html"')
  .replace('href="dynamics.html"', 'href="https://tomtomyoung.github.io/library/engineering/dynamics.html"')
  .replace('<body>', couture ? '<body data-start="couture">' : mechanism ? '<body data-start="mechanism">' : umbrella ? '<body data-start="umbrella">' : '<body>')
  .replace(/<link rel="stylesheet" href="([\w.-]+\.css)">/g, (_, name) => `<style>\n${read(name)}\n</style>`)
  .replace(/<script src="([\w.-]+\.js)"( data-fit)?><\/script>/g, (_, name, attr) =>
    `<script${attr||''}>\n${read(name).replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .replace("comparison.href='skull-comparison.html'","comparison.href='https://tomtomyoung.github.io/AltSpice/skull-comparison.html'");
if (/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('Unbundled dependency');
const output = path.resolve(anatomy ? 'AltSpice-Anatomy.html' : lab ? 'AltSpice-Lock-Dynamics.html' : locks ? 'AltSpice-Locks.html' : couture ? 'AltSpice-HD-Walk.html' : mechanism ? 'AltSpice-Umbrella-3D.html' : umbrella ? 'AltSpice-CAD.html' : 'Spice.html');
fs.writeFileSync(output, html, { flag: 'wx' });
console.log(output);

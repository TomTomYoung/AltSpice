// node tests/embryo-standalone.cjs /path/to/AltSpice-Embryo-Continuous.html
'use strict';
const fs=require('node:fs'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const html=src('embryo.html')
  .replace('href="index.html#solid"','href="https://tomtomyoung.github.io/AltSpice/index.html#solid"')
  .replaceAll('href="embryo-morphometry/', 'href="https://tomtomyoung.github.io/AltSpice/embryo-morphometry/')
  .replace('<link rel="stylesheet" href="embryo.css">',()=>'<style>'+src('embryo.css')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,name)=>'<script>\n'+src(name).replace(/<\/script/gi,'<\\/script')+'\n</script>');
fs.writeFileSync(process.argv[2]||'AltSpice-Embryo-Continuous.html',html);

'use strict';

// Keep repository/offline copies usable while published lessons live in the
// Alchan library. The editor and its authoring hash routes stay in AltSpice.
(() => {
  const here = window.location;
  if (here.origin !== 'https://tomtomyoung.github.io') return;
  const lesson = /^\/AltSpice\/(locks|elements|spring|drive|dynamics)\.html$/.exec(here.pathname);
  if (!lesson) return;
  here.replace('https://tomtomyoung.github.io/library/engineering/' +
    lesson[1] + '.html' + here.search + here.hash);
})();

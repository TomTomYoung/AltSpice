'use strict'
const fs=require('fs')
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8'),obj=f=>JSON.parse(read(f+'.json'))
const data={B:obj('data/baseline'),C:obj('data/calibrate'),H:obj('data/holdout'),E:obj('data/external'),R:obj('results/summary'),refs:obj('data/sources'),comparison:read('results/comparison.csv')}
const f=read('layout.html.in').replace('/*DATA*/',()=> 'const DATA='+JSON.stringify(data).replaceAll('<','\\u003c')+';').replace('/*GEO*/',()=>read('geometry.js')).replace('/*APP*/',()=>read('ui.js'))
fs.writeFileSync(process.argv[2]||'index.html',f)

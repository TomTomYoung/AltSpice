'use strict';

document.addEventListener('DOMContentLoaded', function setupSimulation() {
  const $ = id => ui('sim-'+id), dialog=ui('sim'), S=Simulation;
  const labels={op:[],ac:['点数 / 桁','開始 Hz','終了 Hz'],tran:['時間刻み s','終了 s'],dc:['電源','開始','終了','刻み']};
  const fields=()=>Array.from($('fields').querySelectorAll('input,select'),el=>el.value);
  let info, q, learning=false, job, result, selected, index, cache={}, point, target, plot;
  const fmt=(n,d=6)=>Number(n.toPrecision(d)).toString();
  function units(n,unit,d=6) {
    const prefixes=['p','n','µ','m','','k','M','G','T'];
    const i=n===0?0:Math.floor(Math.log10(Math.abs(n))/3);
    if (i < -4 || i > 4) return fmt(n,d)+' '+unit;
    return fmt(n/10**(3*i),d)+' '+prefixes[i+4]+unit;
  }
  const complex=([r,s])=>!s?fmt(r):!r?fmt(s)+'j':fmt(r)+(s<0?' − ':' + ')+fmt(Math.abs(s))+'j';
  const amp=([r,s])=>Math.hypot(r,s);
  const phase=([r,s])=>Math.atan2(s,r)*180/Math.PI;
  const db=x=>20*Math.log10(amp(x));
  const measure=(s,x)=>units(q.mode==='ac'?amp(x):x[0],s.unit);
  const scaleUnit=()=>({ac:'Hz',tran:'s',dc:/^i/i.test(q.source)?'A':'V'})[q.mode];
  const axisText=t=>q.mode==='op'?'直流動作点':(q.mode==='dc'?q.source+' = ':'')+units(t,scaleUnit());
  const status=(s,warn=false)=>{
    $('status').textContent=s;
    $('status').classList.toggle('warn',warn);
  };
  function invalidate() {
    job?.abort();
    result=plot=null;
    $('results').hidden=$('log').hidden=$('deck').hidden=$('csv').disabled=true;
    $('log').open=false;
    $('note').textContent='';
    $('run').textContent='再計算';
  }
  function start(draft) {
    target=draft?ui('draft-simulate').dataset.probe:
      selection?.kind==='net' && inputSnapshot===ui('spice-code').value ? selection.id : '';
    point=undefined;
    selected=null;
    $('scale').value='db';
    cache={};
    info=null;
    invalidate();
    dialog.showModal();
    $('body').scrollTop=0;
    $('form').hidden=false;
    $('deck').open=false;
    try {
      info=S.inspect(draft?ui('draft-output').textContent:ui('spice-code').value);
      $('mode').value=info.mode;
      configure();
    } catch (e) { $('form').hidden=true; status(e.message,true); }
  }
  function configure() {
    if (!info) return;
    const mode=$('mode').value;
    point=undefined;
    invalidate();
    const inputs=S.defaults(info,mode);
    $('fields').replaceChildren();
    labels[mode].forEach((name,i)=>{
      const label=element('label',name);
      const source=mode==='dc' && i===0;
      const el=element(source?'select':'input');
      if (source) {
        for (const id of info.sources) el.append(new Option(id,id));
        el.value=info.sources.find(id=>id.toUpperCase()===inputs?.[0]?.toUpperCase())||'';
      } else {
        el.spellcheck=false;
        el.value=inputs?.[i]||'';
      }
      el.oninput=()=>{
        invalidate();
        status('条件を変更しました。「再計算」か Enter で反映します。');
      };
      label.append(el);
      $('fields').append(label);
    });
    if (!inputs) { status('この指示の書式に未対応です。条件を入力してください。対応形式は .OP、.AC DEC、.TRAN 刻み 終了、.DC 電源 開始 終了 刻みです。',true); return; }
    run();
  }
  function logs(log) {
    $('log').hidden=!log;
    $('log').querySelector('pre').textContent=log||'';
  }
  async function run() {
    if (!info) return;
    invalidate();
    job=new AbortController();
    const {signal}=job;
    const engine=learning?'js':'ng';
    try {
      const settings=S.settings(info,$('mode').value,fields());
      if (q?.card!==settings.card) { cache={}; point=undefined; }
      q=settings;
      const deck=S.deck(info,q);
      $('deck').hidden=false;
      $('deck').querySelector('pre').textContent=learning?info.body+'\n'+q.card:deck;
      let value=cache[engine];
      if (!value) {
        $('run').textContent='中止';
        if (learning) {
          status('独自計算で連立方程式を解いています…');
          value=await LearningSolver.solve(info.body,q,signal);
        } else {
          status('ngspice を準備しています。初回は計算エンジンを取得します…');
          const output=await NgRunner.run(deck,signal,()=>status('ngspice で計算しています…'));
          logs(output.log);
          value=S.readRaw(output.raw,q);
          value.log=output.log;
        }
        if (signal.aborted) return;
        cache[engine]=S.resistors(value,info.body,q);
      }
      if (signal.aborted) return;
      result=value;
      logs(result.log);
      if (!result.series.length) throw Error('表示できる信号がありません。');
      const advisory=[];
      if (target && !result.series.some(s=>s.name==='V('+target.toUpperCase()+')')) advisory.push(/^(0|gnd)$/i.test(target)?'選択した GND は基準の 0 V です。別の測定点を表示します。':'選択した配線の測定値がないため、別の測定点を表示します。');
      if (q.mode==='tran' && !info.wave) advisory.push('時間変化する電源がありません。充放電を試すには回路例「RC の充放電」を選びます。');
      if (q.mode==='op' && info.ac) advisory.push('直流動作点では AC 振幅は使用しません。');
      if (info.cards.length>1) advisory.push('複数の解析指示から選択中の1種類だけを実行しました。');
      if (/warning:|singular matrix/i.test(result.log||'')) advisory.push('ngspice の警告があります。実行ログを確認してください。');
      $('note').textContent=advisory.join(' ');
      const label={op:'直流動作点',ac:'交流周波数応答',tran:learning?'過渡応答・後退オイラー法':'過渡応答・可変刻み',dc:'直流掃引'}[q.mode];
      status((learning?'独自計算':'ngspice 46')+'　／　'+label+'　'+result.axis.length.toLocaleString('ja-JP')+' 点');
      $('results').hidden=$('csv').disabled=false;
      $('study').hidden=!learning;
      $('graph').hidden=q.mode==='op';
      $('op').hidden=q.mode!=='op';
      $('scale').hidden=q.mode!=='ac';
      $('slider').max=result.axis.length-1;
      const wanted=selected?.name || (target?'V('+target.toUpperCase()+')':'V(OUT)');
      selected=result.series.find(s=>s.name===wanted) || result.series.find(s=>s.name==='V(OUT)') || result.series[0];
      index=point!=null?nearest(point):q.mode==='tran'?Math.floor(result.axis.length/4):Math.floor(result.axis.length/2);
      $('count').textContent=result.series.length+' 信号';
      $('list').replaceChildren(...result.series.map(s=>{
        const button=action('',()=>{ selected=s; draw(); read(); });
        button.append(element('span',s.name),element('strong'));
        return button;
      }));
      draw();
      read();
      const row=$('list').children[result.series.indexOf(selected)];
      $('list').scrollTop=Math.max(0,row.offsetTop-$('list').clientHeight/2);
    } catch (error) {
      if (!signal.aborted) {
        status(error.message,true);
        if (error.log) logs(error.log);
        $('results').hidden=$('csv').disabled=true;
        if (!$('log').hidden) $('log').open=true;
      }
    } finally {
      if (!signal.aborted) $('run').textContent='再計算';
    }
  }

  // Compare complex values at a common abscissa. Native transient output
  // has adaptive timesteps, so interpolate between the bracketing points.
  function compare() {
    const other=cache[learning?'ng':'js'];
    const s=other?.series.find(v=>v.name===selected.name);
    const box=$('compare');
    box.hidden=!s;
    if (!s) { box.textContent=''; return; }
    const a=other.axis, direction=a[0]>a.at(-1)?-1:1;
    const pos=a.findIndex(t=>direction*(t-point)>=0);
    let i=pos<0?a.length-1:pos;
    const near=k=>Math.abs(point-a[k])<=1e-10*Math.max(Math.abs(point),Math.abs(a[k]),1e-20);
    if (i && near(i-1)) i--;
    let value=s.values[i], interp=false;
    if (!near(i)) {
      if (pos<1) { box.textContent='比較先の解析範囲外です。'; return; }
      const w=(point-a[i-1])/(a[i]-a[i-1]);
      value=value.map((x,j)=>w*x+(1-w)*s.values[i-1][j]);
      interp=true;
    }
    const [r,j]=selected.values[index];
    box.textContent=(learning?'ngspice':'独自計算')+(interp?'（線形補間）':'')+' '+measure(s,value)+
      (q.mode==='ac'?' ∠ '+fmt(phase(value))+'°':'')+'　差の絶対値 '+units(Math.hypot(r-value[0],j-value[1]),s.unit,4);
  }
  function nearest(x) {
    return result.axis.reduce((best,t,i)=>Math.abs(t-x)<Math.abs(result.axis[best]-x)?i:best,0);
  }
  function read() {
    if (!result) return;
    point=result.axis[index];
    const z=selected.values[index], ac=q.mode==='ac';
    $('name').textContent=selected.name;
    $('at').textContent=axisText(point);
    $('reading').textContent=measure(selected,z)+(ac?'  ∠ '+(amp(z)?fmt(phase(z),5)+'°':'未定義'):'');
    $('slider').value=index;
    $('slider').setAttribute('aria-valuetext',axisText(point));
    result.series.forEach((s,i)=>{
      const row=$('list').children[i];
      row.setAttribute('aria-pressed',String(selected===s));
      row.lastChild.textContent=measure(s,s.values[index]);
    });
    compare();
    if (plot) {
      plot.line.setAttribute('x1',plot.x[index]);
      plot.line.setAttribute('x2',plot.x[index]);
      plot.dot.setAttribute('cx',plot.x[index]);
      plot.dot.setAttribute('cy',plot.y[index]);
      $('axis').textContent=plot.label+(ac && $('scale').value==='db'?'　'+(amp(z)?fmt(db(z),5):'−∞')+' dB':'');
    } else {
      const [caption,help]={
        V:['節点電圧','基準は GND（0 V）です。'],
        I:['枝電流','第1端子から第2端子へ流れる向きが正です。電圧源は ＋ 端子に入る電流を正とします。'],
        P:['抵抗の消費電力','両端の電位差と電流から P = (V₁ − V₂)² / R を求めます。']
      }[selected.name[0]]||['直流動作点',''];
      $('op').replaceChildren(element('strong',caption),element('p',help),element('p','一覧で測定点を切り替えられます。電源を変えたときの応答は「直流掃引」で確認できます。'));
    }
    if (learning) explain();
  }

  function draw() {
    plot=null;
    if (!result || q.mode==='op') return;
    const svg=$('chart'), width=svg.clientWidth||620, height=svg.clientHeight||230;
    const left=66, right=width-23, top=14, bottom=height-30;
    svg.setAttribute('viewBox',[0,0,width,height].join(' '));
    svg.replaceChildren();
    function mark(tag,attrs,text) {
      const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
      if (text!=null) node.textContent=text;
      svg.append(node);
      return node;
    }
    const ac=q.mode==='ac', scale=ac?$('scale').value:'real';
    const transform=ac?Math.log10:x=>x;
    const axis=result.axis.map(transform);
    const first=axis[0], span=axis.at(-1)-first || 1;
    const x=axis.map(t=>left+(right-left)*(t-first)/span);
    const unit={db:'dB'+selected.unit,phase:'°'}[scale]||selected.unit;
    const levels=selected.values.map(z=>scale==='db'?Math.max(-300,db(z)):scale==='phase'?phase(z):ac?amp(z):z[0]);
    let low=Infinity, high=-Infinity;
    for (const v of levels) { low=Math.min(low,v); high=Math.max(high,v); }
    const pad=high-low<1e-12*Math.max(1,Math.abs(high)) ? (Math.abs(low)*0.08 || 1) : (high-low)*0.07;
    low-=pad; high+=pad;
    const y=levels.map(v=>bottom-(bottom-top)*(v-low)/(high-low));
    const maxTicks=Math.max(2,Math.min(6,Math.floor((right-left)/(ac?62:78))));
    const decades=Math.round(span);
    const nx=ac && decades>0 && Math.abs(span-decades)<1e-6 && decades<=maxTicks?decades:maxTicks;
    // Label round values at their true locations on the padded scale.
    const rough=(high-low)/5;
    const power=10**Math.floor(Math.log10(rough));
    const spacing=power*[1,1.5,2,2.5,3,4,5,6,8,10].find(d=>d>=rough/power);
    const firstTick=Math.ceil(low/spacing);
    for (let i=0;i<=6;i++) {
      const v=(firstTick+i)*spacing;
      if (v>high) break;
      const u=bottom-(bottom-top)*(v-low)/(high-low);
      mark('line',{x1:left,x2:right,y1:u,y2:u});
      const label=scale==='db' || scale==='phase' ? fmt(v,4) : units(v,'',4).trim();
      mark('text',{x:left-8,y:u+4,'text-anchor':'end'},label);
    }
    for (let i=0;i<=nx;i++) {
      const step=ac && decades>nx && Math.abs(span-decades)<1e-6 ? Math.round(decades*i/nx)/decades : i/nx;
      const t=first+span*step, u=left+(right-left)*step;
      mark('line',{x1:u,x2:u,y1:top,y2:bottom});
      mark('text',{x:u+(i===nx?12:0),y:bottom+20,'text-anchor':i===nx?'end':'middle'},units(ac?10**t:t,scaleUnit(),3));
    }
    mark('polyline',{points:x.map((u,i)=>u.toFixed(2)+','+y[i].toFixed(2)).join(' '),fill:'none',stroke:'#007c74','stroke-width':2.4,'stroke-linejoin':'round'});
    const line=mark('line',{y1:top,y2:bottom,class:'sim-cursor'});
    const dot=mark('circle',{r:5,fill:'#ed8033',stroke:'white','stroke-width':2});
    const label=(ac?'周波数（対数）':q.mode==='tran'?'時間':q.source+' の掃引')+'  /  '+unit;
    plot={x,y,line,dot,label};
  }
  function move(e) {
    if (!plot) return;
    const u=e.clientX-$('chart').getBoundingClientRect().left;
    index=plot.x.reduce((best,v,i)=>Math.abs(v-u)<Math.abs(plot.x[best]-u)?i:best,0);
    read();
  }
  $('chart').onpointerdown=e=>{ $('chart').setPointerCapture(e.pointerId); move(e); };
  $('chart').onpointermove=e=>{ if (e.buttons===1) move(e); };
  $('slider').oninput=()=>{ index=Number($('slider').value); read(); };
  $('scale').onchange=()=>{ draw(); read(); };
  if (typeof ResizeObserver!=='undefined') new ResizeObserver(()=>{
    if (result && plot && dialog.open) { draw(); read(); }
  }).observe($('chart'));

  function explain() {
    const m=result.model, trace=LearningSolver.explain(result,q,index);
    const {names, nodeCount:n}=m;
    const formula={
      op:'直流では C を開放し、L の両端電圧を 0 とします。',
      dc:'今回の '+q.source+' の値を代入し、各点で直流の式を解き直します。',
      ac:'ω = 2πf = '+fmt(2*Math.PI*point)+' rad/s。C のアドミタンスは jωC、L のインピーダンスは jωL です。',
      tran:index?(trace.count?'表示区間を '+trace.count+' ステップで計算。最後の内部':'')+'刻み h = '+units(trace.h,'s')+'。後退オイラー法で iC = C(v − v前) / h、vL = L(i − i前) / h とします。':'初期値は直流動作点です。C は開放、L は短絡として解きます。'
    }[q.mode];
    $('theory').textContent=axisText(point)+'　'+formula+' 基準の 0 V を除く '+n+' 節点で電流の収支をとり、'+(names.length-n)+' 本の枝の式を加えます。';
    const panel=id=>$(id).querySelector('div');
    $('newton').hidden=!m.diodes.length;
    if (m.diodes.length) {
      const ac=q.mode==='ac';
      const text=['i = IS (exp(v / (N VT)) − 1)　　g = di/dv',
        ac?'直流動作点の傾き g を小信号のコンダクタンスに使います。':
        'ニュートン法で接線 i ≈ gv + (i₀ − gv₀) に置き換えます。下の行列は収束時の接線です。'];
      if (trace.stamps.some(s=>s.terms.some(t=>t.saturation)))
        text.push('逆方向で v₀ < −N VT のとき、右辺の ±IS を節点別に先に合計して微小な指数項を残します。');
      for (const {device,vd,id,g} of trace.stamps) if (device.type==='D')
        text.push(device.id+'　v₀ = '+units(vd,'V')+'　i₀ = '+units(id,'A')+'　g = '+units(g,'S'));
      for (const {pass,volts,change,damping} of trace.iterations)
        text.push(pass+' 回目　'+volts.map((v,i)=>m.diodes[i].id+' '+units(v,'V')).join('　')+
          '　最大 |Δv| = '+units(change,'V',4)+'　更新係数 '+fmt(damping,4));
      panel('newton').textContent=text.join('\n');
    }
    const rules={D:q.mode==='ac'?'i = gv':'i ≈ gv + (i₀ − gv₀)',R:'i = (v₊ − v₋) / R',C:'i = C dv/dt',L:'v = L di/dt',V:'v = 電源電圧',I:'i = 電源電流',E:'v = 利得 × 制御電圧',G:'i = 利得 × 制御電圧',F:'i = 利得 × 制御電流',H:'v = 利得 × 制御電流'};
    if ($('stamps').open) panel('stamps').replaceChildren(...trace.stamps.map(({device:d,terms})=>{
      const row=element('p');
      row.append(element('strong',d.id+'　'+rules[d.type]+(d.value!=null?'　定数 '+fmt(d.value):'')),element('br'));
      row.append(terms.map(({i,j,x,saturation})=>(saturation?'定数項 ':'')+(j===names.length?'b['+(i+1)+']':'A['+(i+1)+','+(j+1)+']')+' += '+complex(x)).join('　')||'この点で加える項はありません。');
      return row;
    }));
    if ($('matrix').open) {
      const table=element('table');
      function row(items,tag) {
        const tr=element('tr');
        for (const item of items) tr.append(element(tag,item));
        table.append(tr);
      }
      row(['行 / 列',...names.map((v,i)=>(i+1)+' · '+v),'b','解 x'], 'th');
      trace.A.forEach((r,i)=>row([(i+1)+' · '+(i<n?'KCL '+names[i]:names[i].slice(2,-1)),...r.map(complex),complex(trace.b[i]),names[i]+' = '+complex(trace.x[i])],'td'));
      panel('matrix').replaceChildren(table);
    }
    if ($('eliminate').open) {
      const steps=['各列で絶対値が最大の行を選び、右辺も同じ操作で消去します。'];
      if (m.order) steps.unshift('列を '+m.order.map(i=>names[i]).join(' → ')+' の順に並べ、接地していない電圧源の電流を先に消去します。');
      for (const {k,pivot,i,factor} of trace.operations)
        steps.push(pivot!=null?'行 '+(k+1)+' と行 '+(pivot+1)+' を交換':'行 '+(i+1)+' ← 行 '+(i+1)+' − ('+complex(factor)+') × 行 '+(k+1));
      steps.push('下の行から既知の項を右辺に移し、対角成分で割ります。');
      for (const {i,rest,diagonal,value} of trace.back)
        steps.push(names[i]+' = ('+complex(rest)+') / ('+complex(diagonal)+') = '+complex(value));
      panel('eliminate').textContent=steps.join('\n');
    }
    const max=r=>fmt(Math.max(0,...r),3);
    const residual=trace.check?.residual??trace.residual;
    $('residual').textContent=(trace.check?'非線形式':'元の式')+'に代入した最大残差　電流 '+max(residual.slice(0,n))+' A　電圧 '+max(residual.slice(n))+' V';
  }
  for (const d of $('study').querySelectorAll('details')) d.ontoggle=()=>{ if (result && learning) explain(); };
  function csv() {
    if (!result) return;
    const ac=q.mode==='ac';
    const header=[q.mode==='op'?'OP':(q.source||q.mode)+' ['+scaleUnit()+']'];
    for (const s of result.series) {
      const name=s.name+' ['+s.unit+']';
      if (ac) header.push(name+' Re',name+' Im',name+' abs',s.name+' phase [deg]');
      else header.push(name);
    }
    const rows=[header.map(h=>'"'+h.replaceAll('"','""')+'"').join(',')];
    result.axis.forEach((t,i)=>{
      const row=[t];
      for (const s of result.series) {
        const z=s.values[i];
        if (ac) row.push(...z,amp(z),amp(z)?phase(z):'');
        else row.push(z[0]);
      }
      rows.push(row.join(','));
    });
    saveBlob(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv'}),'AltSpice-'+q.mode+(learning?'-study':'-ngspice')+'.csv');
  }
  function engine(learn) {
    learning=learn;
    $('ng').setAttribute('aria-pressed',String(!learn));
    $('learn').setAttribute('aria-pressed',String(learn));
    run();
  }
  $('mode').onchange=configure;
  $('form').onsubmit=e=>{
    e.preventDefault();
    if ($('run').textContent==='中止') { invalidate(); status('計算を中止しました。'); }
    else run();
  };
  $('ng').onclick=()=>engine(false);
  $('learn').onclick=()=>engine(true);
  $('csv').onclick=csv;
  $('close').onclick=()=>dialog.close();
  dialog.onclose=()=>{ invalidate(); cache={}; };
  ui('simulate').onclick=()=>start(false);
  ui('draft-simulate').onclick=()=>start(true);
});

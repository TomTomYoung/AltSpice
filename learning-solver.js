// AltSpice's teaching solver. No ngspice output or code is used in this module.
(function (root) {
  'use strict';
  const real = x => [x,0], zero = () => real(0);
  const add = ([a,b],[c,d]) => [a+c,b+d];
  const neg = ([a,b]) => [-a,-b];
  const sub = (a,b) => add(a,neg(b));
  const mul = ([a,b],[c,d]) => [a*c-b*d,a*d+b*c];
  const div = ([a,b],[c,d]) => {
    const r = c*c+d*d;
    return [(a*c+b*d)/r,(b*c-a*d)/r];
  };
  const norm = ([a,b]) => Math.hypot(a,b);
  const upper = s => s.toUpperCase();
  const number = x => Simulation.number(x);

  function excitation(value) {
    let wave, dc, ac=zero();
    const rest = value.replace(/\b(pulse|sin)\s*\(([^()]*)\)/i,(_,kind,values)=>{
      const args=values.trim().split(/[,\s]+/).map(number);
      if (upper(kind)==='PULSE') {
        const [low,high,delay,rise,fall,width,period]=args;
        if (args.length!==7 || delay<0 || rise<=0 || fall<=0 || width<0 || period<rise+width+fall)
          throw Error('PULSE(低 高 遅延 立上り 立下り 幅 周期) を指定し、立上り・立下りを正にしてください。');
        wave=t=>{
          if (t<=delay) return low;
          const u=(t-delay)%period;
          if (u<rise) return low+(high-low)*u/rise;
          if (u<rise+width) return high;
          if (u<rise+width+fall) return high+(low-high)*(u-rise-width)/fall;
          return low;
        };
      } else {
        const [offset,amp,freq,delay=0,damping=0,phase=0]=args;
        if (args.length<3 || args.length>6 || freq<=0 || delay<0)
          throw Error('SIN(オフセット 振幅 周波数 [遅延 減衰 位相]) の値を確認してください。');
        wave=t=>{
          const u=Math.max(0,t-delay);
          return offset+amp*Math.exp(-damping*u)*Math.sin(2*Math.PI*freq*u+phase*Math.PI/180);
        };
      }
      return ' ';
    }).trim();
    const tokens = rest ? rest.split(/\s+/) : [];
    if (tokens.length && upper(tokens[0])!=='AC') {
      if (upper(tokens[0])==='DC') tokens.shift();
      dc=number(tokens.shift());
    }
    if (tokens.length) {
      if (upper(tokens.shift())!=='AC' || tokens.length>2) throw Error('電源は DC、AC、PULSE、SIN に対応しています。');
      const amp=number(tokens.shift()), phase=number(tokens.shift()??0)*Math.PI/180;
      ac=[amp*Math.cos(phase),amp*Math.sin(phase)];
    }
    return {dc:dc??wave?.(0)??0,ac,wave};
  }

  // Memoryless Shockley diode at 27 °C. Reject other parameters rather
  // than silently dropping series resistance, capacitance or breakdown.
  function diode(raw) {
    const match=raw?.match(/^\.model\s+\S+\s+D\b\s*(.*)$/i);
    if (!match) throw Error('対応する .MODEL 名前 D (IS=1e-14 N=1) を確認してください。');
    const params={IS:1e-14,N:1};
    const rest=match[1].replace(/\b(IS|N)\s*=\s*([^\s,)]+)/ig,(_,k,v)=>{
      params[upper(k)]=number(v);
      return '';
    });
    if (/[^\s(),]/.test(rest) || params.IS<=0 || params.N<=0)
      throw Error('独自計算のダイオードは正の IS と N のみ対応します。詳細モデルは ngspice を選んでください。');
    return {Is:params.IS, thermal:params.N*8.617333262145e-5*300.15};
  }
  function drop(d,x) { return (x[d.p]?.[0]||0)-(x[d.n]?.[0]||0); }

  // Index -1 is the known reference, and is never assigned a row or column.
  function model(body) {
    const parsed=SpiceParser.parseSpiceNetlist('* AltSpice\n'+body+'\n.end');
    if (parsed.warnings.length) throw Error(parsed.warnings[0].message);
    const parts=parsed.elaboration.components, nodes=new Map(), branches=new Map(), ids=new Set();
    const names=[], devices=[];
    function index(pin) {
      const key=upper(pin);
      if (key==='0'||key==='GND') return -1;
      if (!nodes.has(key)) nodes.set(key,names.push('V('+key+')')-1);
      return nodes.get(key);
    }
    for (const part of parts) {
      const {pins,type,value,controlSource,parameters}=part, id=upper(part.id);
      if (!'RCLVIEGFHD'.includes(type) || parameters.length)
        throw Error(id+' は独自計算の対象外です。トランジスタ・追加モデルは ngspice で計算してください。');
      if (ids.has(id)) throw Error('部品名が重複しています。'+id);
      ids.add(id);
      const [p,n,cp,cn]=Object.values(pins).map(index);
      const d={id,type,p,n,cp,cn,control:controlSource && upper(controlSource)};
      try {
        if ('VI'.includes(type)) d.source=excitation(value);
        else if (type==='D') Object.assign(d,diode(parsed.models[part.model.toLowerCase()]?.raw));
        else {
          d.value=number(value);
          if ('RCL'.includes(type) && d.value<=0) throw Error('R・C・L は正の値を指定してください。');
        }
      } catch (error) { throw Error(id+' · '+error.message); }
      devices.push(d);
    }
    for (const d of devices) if ('VLEH'.includes(d.type)) {
      d.branch=names.push('I('+d.id+')')-1;
      branches.set(d.id,d.branch);
    }
    for (const d of devices) if ('FH'.includes(d.type)) {
      d.sense=branches.get(d.control);
      if (d.sense==null) throw Error(d.id+' の制御元の電圧源を確認してください。');
    }
    if (!names.length || names.length>64) throw Error('独自計算では未知数が1〜64個の回路を指定してください。');
    const diodes=devices.filter(d=>d.type==='D');
    // Eliminate each floating voltage source current before its two voltages.
    // Adding the two KCL rows first preserves weak junctions in a supernode.
    // Keep the public names, stamp indices and solution in netlist order.
    const first=new Set();
    if (diodes.length) for (const d of devices) {
      if (d.type==='V' && d.p>=0 && d.n>=0) {
        first.add(d.branch);
        first.add(d.p);
        first.add(d.n);
      }
    }
    const order=first.size ? [...first,...names.map((_,i)=>i).filter(i=>!first.has(i))] : null;
    const storage=devices.filter(d=>'CL'.includes(d.type));
    return {devices,names,nodeCount:nodes.size,diodes,order,storage};
  }

  // One stamp per device, Ax=b. Positive source current goes from p to n.
  // Keep the individual contributions only for the point being inspected.
  function assemble(m,q,t,h,previous,trace,guess,check=false) {
    const size=m.names.length;
    const A=Array.from({length:size},()=>Array.from({length:size},zero));
    const b=Array.from({length:size},zero);
    // Sum the constant -Is terms separately. Otherwise expm1(u) can
    // round to exactly -1 on both sides of a reverse-biased node.
    const saturation=[];
    function constant(i,value,terms) {
      if (i<0) return;
      saturation[i]=(saturation[i]??0)+value;
      if (trace) terms.push({i,j:size,x:real(value),saturation:true});
    }
    const history=i=>i<0?zero():previous[i];
    const ac=q.mode==='ac', transient=q.mode==='tran' && h>0;
    for (const d of m.devices) {
      const {p,n,cp,cn,branch:k,sense,value:v,type,source}=d;
      const terms=trace && [];
      if (trace) trace.stamps.push({device:d,terms});
      function put(i,j,x) {
        if (i<0 || j<0) return;
        if (j===size) b[i]=add(b[i],x);
        else A[i][j]=add(A[i][j],x);
        if (trace && norm(x)) terms.push({i,j,x});
      }
      function conductance(g,u=p,w=n) {
        put(p,u,g); put(n,w,g); put(n,u,neg(g)); put(p,w,neg(g));
      }
      function current(i) { put(p,size,neg(i)); put(n,size,i); }
      if (k!=null) {
        put(p,k,real(1)); put(n,k,real(-1));
        put(k,p,real(1)); put(k,n,real(-1));
      }
      switch (type) {
        case 'D': {
          const vd=drop(d,guess), u=vd/d.thermal;
          if (u>100) throw Error(d.id+' の順方向電圧が大きすぎます。直列抵抗と電源を確認してください。');
          const exponential=d.Is*Math.exp(u), g=exponential/d.thermal;
          const id=d.Is*Math.expm1(u);
          if (!check) conductance(real(g));
          if (!ac) {
            // In a residual check stamp the actual current, not its tangent.
            const intercept=check ? 0 : g*vd;
            if (u < -1) {
              constant(p,d.Is,terms);
              constant(n,-d.Is,terms);
              current(real(exponential-intercept));
            } else current(real(id-intercept));
          }
          if (trace) Object.assign(trace.stamps.at(-1),{vd,id,g});
          break;
        }
        case 'R': conductance(real(1/v)); break;
        case 'C':
          if (ac) conductance([0,2*Math.PI*t*v]);
          if (transient) {
            const g=real(v/h);
            conductance(g);
            current(neg(mul(g,sub(history(p),history(n)))));
          }
          break;
        case 'L':
          if (ac) put(k,k,[0,-2*Math.PI*t*v]);
          if (transient) {
            put(k,k,real(-v/h));
            put(k,size,mul(real(-v/h),history(k)));
          }
          break;
        case 'I': case 'V': {
          const x=ac ? source.ac : real(
            q.mode==='dc' && upper(q.source)===d.id ? t :
            transient && source.wave ? source.wave(t) : source.dc);
          if (type==='I') current(x); else put(k,size,x);
          break;
        }
        case 'G': conductance(real(v),cp,cn); break;
        case 'E': put(k,cp,real(-v)); put(k,cn,real(v)); break;
        case 'F': put(p,sense,real(v)); put(n,sense,real(-v)); break;
        case 'H': put(k,sense,real(-v)); break;
      }
    }
    saturation.forEach((v,i)=>{ b[i]=add(b[i],real(v)); });
    return {A,b,order:m.order};
  }

  function eliminate({A,b,order},trace) {
    const n=b.length;
    if (trace) Object.assign(trace,{A:A.map(row=>row.slice()), b:b.slice()});
    if (order) for (let i=0;i<n;i++) A[i]=order.map(j=>A[i][j]);
    for (let k=0;k<n;k++) {
      let pivot=k;
      for (let i=k+1;i<n;i++) if (norm(A[i][k])>norm(A[pivot][k])) pivot=i;
      if (!norm(A[pivot][k])) throw Error('第'+((order?.[k]??k)+1)+'列でピボットを選べません。浮いた端子、直流の帰路、電圧源のループを確認してください。');
      [A[k],A[pivot]]=[A[pivot],A[k]];
      [b[k],b[pivot]]=[b[pivot],b[k]];
      if (trace && k!==pivot) trace.operations.push({k,pivot});
      for (let i=k+1;i<n;i++) {
        if (!norm(A[i][k])) continue;
        const factor=div(A[i][k],A[k][k]);
        if (trace) trace.operations.push({k,i,factor});
        A[i][k]=zero();
        for (let j=k+1;j<n;j++) A[i][j]=sub(A[i][j],mul(factor,A[k][j]));
        b[i]=sub(b[i],mul(factor,b[k]));
      }
    }
    const x=Array(n);
    for (let i=n-1;i>=0;i--) {
      let rest=b[i];
      for (let j=i+1;j<n;j++) rest=sub(rest,mul(A[i][j],x[j]));
      x[i]=div(rest,A[i][i]);
      if (!x[i].every(Number.isFinite)) throw Error('数値の範囲を超えました。定数と接続を確認してください。');
      if (trace) trace.back.push({i:order?.[i]??i,rest,diagonal:A[i][i],value:x[i]});
    }
    if (order) {
      const permuted=x.slice();
      order.forEach((col,i)=>{ x[col]=permuted[i]; });
    }
    if (trace) {
      trace.x=x;
      trace.residual=trace.A.map((row,i)=>norm(sub(row.reduce((s,v,j)=>add(s,mul(v,x[j])),zero()),trace.b[i])));
    }
    return x;
  }

  // Substitute the candidate in the original nonlinear KCL and voltage
  // equations. Test each row in its own units, before advancing history.
  function checkPoint(m,q,t,h,previous,x) {
    const {A,b}=assemble(m,q,t,h,previous,null,x,true);
    let ratio=0;
    const residual=A.map((row,i)=>{
      let value=-b[i][0], scale=Math.abs(value);
      for (let j=0;j<row.length;j++) {
        const term=row[j][0]*x[j][0];
        value+=term;
        scale+=Math.abs(term);
      }
      const tolerance=(i<m.nodeCount?1e-12:1e-10)+1e-12*scale;
      ratio=Math.max(ratio,Math.abs(value)/tolerance);
      return Math.abs(value);
    });
    return {ratio,residual};
  }

  // Newton's method with damping on forward voltage changes. For AC,
  // linearize once at the DC operating point, with no current intercept.
  function solvePoint(m,q,t,h,previous,trace,bias,stats) {
    if (!m.diodes.length || q.mode==='ac')
      return eliminate(assemble(m,q,t,h,previous,trace,bias),trace);
    let guess=previous || m.names.map(zero);
    for (let pass=1;pass<=100;pass++) {
      if (stats) {
        stats.maxPass=Math.max(stats.maxPass,pass);
        if (++stats.iterations*m.names.length**3>35000000)
          throw Error('内部反復の計算量が上限に達しました。解析区間を短くしてください。');
      }
      const next=eliminate(assemble(m,q,t,h,previous,null,guess));
      const delta=m.diodes.map(d=>drop(d,next)-drop(d,guess));
      const change=Math.max(...delta.map(Math.abs));
      const damping=Math.min(1,0.1/Math.max(0,...delta));
      if (trace) trace.iterations.push({pass,change,damping,volts:m.diodes.map(d=>drop(d,guess))});
      if (change<1e-10) {
        const check=checkPoint(m,q,t,h,previous,next);
        if (check.ratio<=1) {
          if (trace) {
            trace.check=check;
            return eliminate(assemble(m,q,t,h,previous,trace,guess),trace);
          }
          return next;
        }
      }
      guess=guess.map(([v],j)=>real(v+damping*(next[j][0]-v)));
    }
    throw Error('ダイオードの反復が100回で収束しません。'+(q.mode==='tran'?'時刻 '+t+' s。':'')+'回路と刻みを確認してください。');
  }

  // Trial steps never update the saved state. Compare backward Euler on
  // the whole interval with two half steps on the same initial state.
  function advance(m,q,a,b,x,info,stats,depth=0,coarse) {
    const mid=(a+b)/2;
    if (!(mid>a && mid<b)) throw Error('内部刻みが小さすぎます。時刻 '+b+' s。');
    const full=coarse??solvePoint(m,q,b,b-a,x,null,null,stats);
    const left=solvePoint(m,q,mid,mid-a,x,null,null,stats);
    const right=solvePoint(m,q,b,b-mid,left,null,null,stats);
    const ok=m.storage.every(d=>{
      const value=y=>d.type==='C'?drop(d,y):y[d.branch][0];
      const u=value(full), v=value(right);
      return Math.abs(u-v)<=(d.type==='C'?1e-5:1e-8)+1e-5*Math.max(Math.abs(u),Math.abs(v));
    });
    if (ok) {
      info.count+=2;
      info.h=b-mid;
      info.previous=left;
      return right;
    }
    if (depth>=8) throw Error('時間刻みの誤差が基準を超えました。時刻 '+b+' s。指定刻みを小さくしてください。');
    const half=advance(m,q,a,mid,x,info,stats,depth+1,left);
    return advance(m,q,mid,b,half,info,stats,depth+1);
  }

  function grid(q) {
    if (q.mode==='op') return [0];
    if (q.mode==='ac') {
      const decades=Math.log10(q.stop/q.start);
      const n=Math.floor(decades*q.per+1e-9);
      return Array.from({length:n+1},(_,i)=>q.start*10**(i/q.per));
    }
    if (q.mode==='dc') return Array.from({length:1+Math.floor((q.stop-q.start)/q.step+1e-9)},(_,i)=>q.start+q.step*i);
    const n=Math.ceil(q.stop/q.step-1e-10);
    return Array.from({length:n+1},(_,i)=>i===n?q.stop:q.step*i);
  }
  async function solve(body,q,signal) {
    const m=model(body), axis=grid(q);
    if (m.names.length**3*axis.length*(m.diodes.length?5:1)>35000000) throw Error('独自計算の規模を超えました。点数を減らしてください。');
    if (m.diodes.length && q.mode==='ac') m.bias=solvePoint(m,{mode:'op'},0,0);
    const series=m.names.map((name,i)=>({name,unit:i<m.nodeCount?'V':'A',values:[]}));
    const stats={iterations:0,maxPass:0};
    const refine=q.mode==='tran' && m.diodes.length && m.storage.length;
    const steps=[];
    const capacitors=q.mode==='tran' ? m.storage.filter(d=>d.type==='C') : [];
    const currents=capacitors.map(d=>({name:'I('+d.id+')',unit:'A',values:[]}));
    if ((series.length+currents.length)*axis.length>450000)
      throw Error('出力点数の上限を超えました。解析区間を短くしてください。');
    let previous, start=Date.now();
    for (let i=0;i<axis.length;i++) {
      if (Date.now()-start>25) {
        await new Promise(resolve=>setTimeout(resolve,0));
        start=Date.now();
      }
      if (signal?.aborted) throw Error('中止');
      const h=i?axis[i]-axis[i-1]:0;
      const startState=previous;
      if (refine && i) {
        const info={count:0};
        previous=advance(m,q,axis[i-1],axis[i],previous,info,stats);
        steps[i]=info;
      } else previous=solvePoint(m,q,axis[i],h,previous,null,m.bias,refine?stats:null);
      capacitors.forEach((d,k)=>{
        const before=steps[i]?.previous??startState;
        const current=i ? d.value*(drop(d,previous)-drop(d,before))/(steps[i]?.h??h) : 0;
        if (!Number.isFinite(current)) throw Error(d.id+' の電流が数値の範囲を超えました。');
        currents[k].values.push(real(current));
      });
      series.forEach((s,k)=>s.values.push(previous[k]));
    }
    return {axis,series:series.concat(currents),model:m,steps,stats:refine?stats:null};
  }
  // Recreate the selected step using its actual predecessor, without storing
  // thousands of full matrices or combining the two engines' states.
  function explain(result,q,i) {
    const {model:m,axis,series}=result;
    const trace={iterations:[],stamps:[],operations:[],back:[],h:i?axis[i]-axis[i-1]:0};
    const info=result.steps?.[i];
    if (info) Object.assign(trace,info);
    const previous=info?.previous || (i && m.names.map((_,k)=>series[k].values[i-1]));
    solvePoint(m,q,axis[i],trace.h,previous,trace,m.bias);
    return trace;
  }
  const api={solve,explain};
  root.LearningSolver=api;
  if (typeof module!=='undefined') module.exports=api;
})(globalThis);

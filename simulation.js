// Input and result boundary shared by the two independent calculation engines.
(function (root) {
  'use strict';
  const upper = s => s.toUpperCase();
  function number(input) {
    const s = String(input).trim();
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:meg|mil|[tgkmunpf])?(?:ohms?|hz|[vasfh])?$/i.test(s))
      throw Error('数値を確認してください（'+s+'）。例 1k, 10u, 1e-3');
    const x = (SpiceParameters.parseSpiceNumber(s.replace(/^[+-]/,'')) ?? NaN) * (s.startsWith('-') ? -1 : 1);
    if (!Number.isFinite(x) || Math.abs(x)>1e30) throw Error('数値が範囲外です。');
    return x;
  }
  function inspect(text) {
    if (text.length > 80000) throw Error('計算用の原文は8万文字までです。');
    const circuit = [], cards = [], sources = [];
    let ended = false, depth = 0;
    for (const raw of text.split(/\r\n?|\n/)) {
      const line = raw.split(/[;$]/,1)[0].trim();
      if (!line || line.startsWith('*') || ended) continue;
      if (line.length>2048 || /[^\x20-\x7e\t]|[\\`]/.test(line))
        throw Error('計算には半角英数字の部品名・ネット名・値を使ってください。');
      const [id,...tokens] = line.split(/\s+/), card = upper(id);
      if (card === '.END') { ended = true; continue; }
      if (['.AC','.DC','.TRAN','.OP'].includes(card)) {
        cards.push({mode:card.slice(1).toLowerCase(),tokens});
        continue;
      }
      if (card === '.SUBCKT') depth++;
      if (card === '.ENDS') depth--;
      if (!/^\.(?:param|model|subckt|ends)$/i.test(id) && !/^[rclvidqmeghfx]/i.test(id) && !line.startsWith('+'))
        throw Error('この画面で扱えない行です。外部ファイルや制御命令は使用できません。\n'+line);
      if (!depth && /^[vi]/i.test(id)) sources.push(id);
      circuit.push(line);
    }
    if (!circuit.length) throw Error('先に電源と部品を入力してください。');
    if (depth !== 0) throw Error('.SUBCKT と .ENDS の組を確認してください。');
    if (!circuit.some(line => /^[a-z]/i.test(line) && /\s(?:0|gnd)\s/i.test(line)))
      throw Error('基準の電位が必要です。GND（ノード 0）を接続してください。');
    const body = circuit.join('\n');
    const ac = /^[vi]\S*\s+\S+\s+\S+\s+.*\bac\b/im.test(body);
    const wave = /^[vi]\S*\s+\S+\s+\S+\s+.*\b(?:pulse|sin|pwl|exp)\b/im.test(body);
    const mode = cards[0]?.mode || (wave?'tran':ac?'ac':'op');
    return {body,cards,mode,ac,wave,sources};
  }
  function defaults(info,mode) {
    const args = info.cards.find(c=>c.mode===mode)?.tokens;
    if (args) {
      if (mode==='ac' && args.length===4 && /^dec$/i.test(args[0])) return args.slice(1);
      if (mode==='tran' && args.length===2 || mode==='dc' && args.length===4 || mode==='op' && !args.length) return args;
      return null;
    }
    return {op:[],ac:['40','10','1meg'],tran:['10u','5m'],dc:[info.sources[0]||'','0','5','0.1']}[mode];
  }
  function settings(info,mode,fields) {
    const q = {mode};
    if (mode==='ac') {
      const [per,start,stop] = fields.map(number);
      if (!Number.isInteger(per) || per<1 || per>1000 || !(start>0 && stop>start) || per*Math.log10(stop/start)<1-1e-9 || per*Math.log10(stop/start)>5000.000001)
        throw Error('正の開始周波数から昇順に、1桁あたり1〜1000点、全体で2〜5001点にしてください。');
      if (!info.ac) throw Error('交流源がありません。例として電圧源の値を「DC 5 AC 1」にすると、直流5 V、交流振幅1 V です。');
      Object.assign(q,{start,stop,per,card:'.ac dec '+[per,start,stop].join(' ')});
    } else if (mode==='tran') {
      const [step,stop] = fields.map(number);
      if (!(step>0 && step<=stop && stop/step<=5000.000001)) throw Error('時間刻みと終了時刻は正の値で、1〜5000区間にしてください。');
      Object.assign(q,{step,stop,card:'.tran '+step+' '+stop+' 0 '+step});
    } else if (mode==='dc') {
      const source = info.sources.find(s=>upper(s)===upper(fields[0]||''));
      const [start,stop,step] = fields.slice(1).map(number);
      if (!source || !/^[vi][\w.+-]*$/i.test(source)) throw Error('掃引する独立電源を選んでください。');
      const n=(stop-start)/step;
      if (!(n>=1 && n<=5000.000001)) throw Error('開始から終了に向かう刻みを指定してください。1〜5000区間です。');
      Object.assign(q,{source,start,stop,step,card:'.dc '+[source,start,stop,step].join(' ')});
    } else if (mode==='op') q.card='.op';
    else throw Error('解析方法を選んでください。');
    return q;
  }
  function deck(info,q) {
    return ['* AltSpice', info.body, '.options filetype=ascii',q.card,'.end',''].join('\n');
  }

  // ngspice -r ASCII rawfile. In AC analysis the imaginary part of the
  // frequency scale has no meaning, so only its real part is read.
  function readRaw(raw,q) {
    const rows = raw.trim().split(/\r?\n/);
    const count = Number(/No\. Points:\s+(\d+)/.exec(raw)?.[1]);
    const n = Number(/No\. Variables:\s+(\d+)/.exec(raw)?.[1]);
    const vars = rows.indexOf('Variables:'), data = rows.indexOf('Values:');
    if (!count || !n || vars<0 || data!==vars+n+1 || count*n>450000 || data+1+count*n!==rows.length)
      throw Error('計算結果が空、不完全、または大きすぎます。解析範囲を確認してください。');
    const axis = [], series = [], scale = q.mode!=='op';
    for (const line of rows.slice(vars+1+Number(scale),data)) {
      const [,name,type] = line.trim().split(/\s+/);
      series.push({name:upper(name),unit:type==='current'?'A':'V',values:[]});
    }
    let pos = data+1;
    for (let k=0;k<count;k++) {
      if (!scale) axis.push(0);
      for (let j=0;j<n;j++) {
        const s=rows[pos++].trim().split(/\s+/).pop().split(',');
        const re=Number(s[0]), im=scale && j===0 ? 0 : Number(s[1]||0);
        if (!Number.isFinite(re) || !Number.isFinite(im)) throw Error('計算結果が有限の値になりません。');
        if (scale && j===0) axis.push(re);
        else series[j-Number(scale)].values.push([re,im]);
      }
    }
    return {axis,series};
  }

  // A positive resistance current flows from the first terminal to the second.
  // Only derive these traces for plain, constant, two-terminal resistors.
  function resistors(result,body,q) {
    const map = new Map(result.series.map(s=>[s.name,s.values]));
    const voltage = id => /^(0|gnd)$/i.test(id) ? null : map.get('V('+upper(id)+')');
    let depth=0;
    for (const line of body.split('\n')) {
      if (/^\.subckt\b/i.test(line)) depth++;
      if (/^\.ends\b/i.test(line)) depth--;
      if (depth || !/^r/i.test(line)) continue;
      const [id,a,b,r,extra] = line.split(/\s+/);
      if (!r || extra || result.axis.length*result.series.length>450000) continue;
      let ohms;
      try { ohms=number(r); } catch { continue; }
      const p=voltage(a), m=voltage(b);
      if (!(ohms>0) || p===undefined || m===undefined) continue;
      const values=result.axis.map((_,i)=>[0,1].map(j=>((p?.[i][j]||0)-(m?.[i][j]||0))/ohms));
      result.series.push({name:'I('+upper(id)+')',unit:'A',values});
      if (q.mode!=='ac') result.series.push({name:'P('+upper(id)+')',unit:'W',values:values.map(([i])=>[ohms*i*i,0])});
    }
    return result;
  }
  const api = {number,inspect,defaults,settings,deck,readRaw,resistors};
  root.Simulation = api;
  if (typeof module!=='undefined') module.exports=api;
})(globalThis);

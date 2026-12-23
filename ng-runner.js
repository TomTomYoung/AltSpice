'use strict';

// A fresh Worker and MEMFS for each run. Only the verified program is reused.
const NgRunner = (() => {
  const integrity = 'sha256-soX8LVsZE17Zt3WrQabO65u3VIK8azpElWzGyVlAa5M=';
  const path = '@o.z/ngspice-wasm@0.0.0/ngspice.js';
  let program;

  async function load(signal) {
    if (program) return program;
    for (const host of ['https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/']) {
      const request = new AbortController();
      const cancel = () => request.abort();
      signal.addEventListener('abort', cancel, {once:true});
      const timer = setTimeout(cancel, 16000);
      try {
        const response = await fetch(host + path, {
          integrity, mode:'cors', credentials:'omit', referrerPolicy:'no-referrer',
          signal:request.signal
        });
        if (!response.ok) continue;
        const bytes = await response.arrayBuffer();
        if (signal.aborted) throw Error('中止');
        program = new Blob([bytes], {type:'text/javascript'});
        return program;
      } catch (error) {
        if (signal.aborted) throw error;
      } finally {
        signal.removeEventListener('abort', cancel);
        clearTimeout(timer);
      }
    }
    throw Error('ngspice を取得・検証できませんでした。接続を確認して再計算するか、「独自計算・学習」を選んでください。');
  }

  // Kept self-contained for both index.html and the single-file distribution.
  function workerMain() {
    self.onmessage = async ({data:{moduleBlob,deck}}) => {
      const messages = [];
      const print = line => {
        if (!/^(fopen\("\/proc|Warning: can't find the initialization file spinit)/.test(line)
          && messages.length < 160) messages.push(line);
      };
      try {
        const {default:create} = await import(URL.createObjectURL(moduleBlob));
        const m = await create({print, printErr:print});
        m.FS.writeFile('/input.cir', deck);
        const args = ['ngspice','-n','-b','-r','/output.raw','/input.cir'];
        const argv = m.stackAlloc(4 * (args.length+1));
        args.forEach((arg,i) => m.setValue(argv + i*4, m.stringToUTF8OnStack(arg), 'i32'));
        m.setValue(argv + args.length*4, 0, 'i32');
        let status;
        try { status = m._main(args.length, argv); }
        catch (error) {
          if (error.name !== 'ExitStatus') throw error;
          status = error.status;
        }
        const log = messages.join('\n');
        if (status || /aborted|timestep too small|^fatal|^error/im.test(log) || !m.FS.analyzePath('/output.raw').exists)
          throw Error('計算が完了しませんでした。回路の接続、値、モデルを確認してください。');
        if (m.FS.stat('/output.raw').size > 24000000) throw Error('出力が大きすぎます。解析範囲を狭めてください。');
        self.postMessage({raw:m.FS.readFile('/output.raw',{encoding:'utf8'}), log});
      } catch (error) {
        self.postMessage({error:'ngspice · '+(error.message || String(error)), log:messages.join('\n')});
      }
    };
  }

  async function run(deck, signal, ready) {
    const moduleBlob = await load(signal);
    if (signal.aborted) throw Error('中止');
    ready();
    const src = URL.createObjectURL(new Blob(['(',workerMain.toString(),')()'],{type:'text/javascript'}));
    let worker;
    try { worker = new Worker(src); } catch (error) { URL.revokeObjectURL(src); throw error; }
    return new Promise((resolve,reject) => {
      const finish = (error, result) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        worker.terminate();
        URL.revokeObjectURL(src);
        if (error) reject(error); else resolve(result);
      };
      const cancel = () => finish(Error('中止'));
      const timer = setTimeout(() => finish(Error('計算が30秒を超えました。解析範囲や回路を小さくしてください。')),30000);
      signal.addEventListener('abort', cancel,{once:true});
      worker.onerror = e => finish(Error(e.message || 'ngspice の起動に失敗しました。'));
      worker.onmessage = ({data}) => finish(data.error ? Object.assign(Error(data.error),{log:data.log}) : null, data);
      worker.postMessage({moduleBlob,deck});
    });
  }
  return {run};
})();

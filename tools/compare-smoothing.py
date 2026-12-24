"""Run from AltSpice root with Python 3, NumPy, Node and libngspice.
Only the three built-in smooth decks are used. No network access required.
"""
import ctypes as c
import ctypes.util
import json
import subprocess

import numpy as np

# Read the current definitions and solve using the same settings as the UI.
data = subprocess.check_output(['node', '-e', """
require('./parser');
require('./parameter-engine');
require('./parameter-integration');
const S=require('./simulation'), solver=require('./learning-solver');
(async()=>{
  const rows=[];
  for(const {netlist,label} of require('./circuit-lessons').list.find(l=>l.id==='smooth').cases) {
    const net=S.inspect(netlist), q=S.settings(net,net.mode,S.defaults(net,net.mode));
    const r=await solver.solve(net.body,q);
    const values=name=>r.series.find(s=>s.name===name).values.map(v=>v[0]);
    rows.push({label,body:net.body,card:q.card,t:r.axis,v:values('V(OUT)'),i:values('I(C1)')});
  }
  console.log(JSON.stringify(rows));
})();
"""])
path = ctypes.util.find_library('ngspice')
if not path:
    raise SystemExit('libngspice is required')
lib = c.CDLL(path)
log = []


@c.CFUNCTYPE(c.c_int, c.c_char_p, c.c_int, c.c_void_p)
def write(message, *_):
    log.append(message.decode(errors='replace'))
    return 0


class Vector(c.Structure):
    _fields_ = [('name', c.c_char_p), ('type', c.c_int), ('flags', c.c_short),
                ('data', c.POINTER(c.c_double)), ('complex', c.c_void_p), ('length', c.c_int)]


lib.ngGet_Vec_Info.restype = c.POINTER(Vector)
if lib.ngSpice_Init(write, None, None, None, None, None, None):
    raise RuntimeError(log)
print(*log, sep='\n')


def vector(key):
    v = lib.ngGet_Vec_Info(key.encode()).contents
    return np.ctypeslib.as_array(v.data, shape=(v.length,)).copy()


def run(body, settings):
    log.clear()
    lines = ['* AltSpice', *body.splitlines(), '.save time v(out) @c1[i]', *settings, '.end']
    raw = (c.c_char_p * (len(lines) + 1))(*[s.encode() for s in lines], None)
    if lib.ngSpice_Circ(raw) or lib.ngSpice_Command(b'run'):
        raise RuntimeError(log)
    if any(key in str(log).lower() for key in ('error', 'aborted', 'singular matrix', 'timestep too small')):
        raise RuntimeError(log)
    t, v, i = map(vector, ['time', 'v(out)', '@c1[i]'])
    lib.ngSpice_Command(b'destroy all')
    if not (len(t) == len(v) == len(i) and np.all(np.isfinite([t, v, i]))
            and np.all(np.diff(t) > 0) and t[0] == 0 and abs(t[-1] - 0.1) < 1e-12):
        raise ValueError('Invalid reference vectors')
    return t, v, i


def metrics(t, v, i):
    late = t >= 0.080 - 1e-12
    return np.array([np.ptp(v[late]), i.max(), i[late].max()]) * 1000


def error(delta):
    return np.array([np.max(abs(delta)), np.sqrt(np.mean(delta**2))]) * 1000


print('ripple mV, peak mA, late peak mA | voltage max/RMS mV, current max/RMS mA')
for case in json.loads(data):
    t, v, i = (np.array(case[key]) for key in ('t', 'v', 'i'))
    print(case['label'], 'AltSpice', metrics(t, v, i))
    for mode, settings in [('default', [case['card']]),
                           ('fine', ['.options reltol=1e-7 abstol=1e-13 vntol=1e-9',
                                     '.tran 1u 100m 0 1u'])]:
        tn, vn, current = run(case['body'], settings)
        dv = error(v - np.interp(t, tn, vn))
        di = error(i - np.interp(t, tn, current))
        print(mode, len(tn), metrics(tn, vn, current), '|', dv, di)
        if mode == 'fine' and not (dv[0] < 1.5 and di[0] < 1.5):
            raise ValueError('Waveform comparison exceeded 1.5 mV or 1.5 mA')

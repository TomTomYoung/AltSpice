"""Run from any directory. Requires Node, Python 3.9+ and a C++17 compiler."""
from pathlib import Path
import json,struct,array,subprocess as sp,tempfile,sys
base=Path(__file__).resolve().parents[1]
def mesh(v,f):
    return struct.pack('=ii',len(v)//3,len(f)//3)+array.array('d',v).tobytes()+array.array('i',f).tobytes()
def check(bin,tmp,args):
    meta=tmp/'stats.json'
    producer=sp.Popen(['node',base/'tests/embryo-contacts.cjs',meta,*map(str,args)],stdout=sp.PIPE)
    out=sp.run([bin],stdin=producer.stdout,capture_output=True,check=True).stdout.splitlines()
    assert producer.wait()==0
    stats=json.loads(meta.read_text())
    assert len(out)==len(stats)>0
    for row,line in zip(stats,out):
        a,b,c,d=line.split()
        row.update(touch=int(a),candidates=int(b),degenerate=int(c),minArea=float(d))
    late=[r for r in stats if r['t']>=240]
    keys=['negative','inverted','touch','degenerate','candidates']
    summary={k:sum(r.get(k,0) for r in stats) for k in keys}
    summary.update(step=args[0],parameters=args[1:],frames=len(stats),lateFrames=len(late),
                   start=stats[0]['t'],end=stats[-1]['t'],minArea=min(r['minArea'] for r in stats))
    for name,fn in [('min',min),('max',max),('meanAbs',max),('relativeError',max)]:
        row=fn(late,key=lambda r:r[name])
        summary[name]=[row[name],row['t']]
    print(summary,flush=True)
    for k in keys[:-1]:
        if summary[k]:print(k,[r['t'] for r in stats if r.get(k)][:15],flush=True)
    return summary,stats
with tempfile.TemporaryDirectory() as tmp:
    tmp=Path(tmp)
    bin=tmp/'contact'
    sp.run(['g++','-O3','-std=c++17',base/'embryo-morphometry/contact.cpp','-o',bin],check=True)
    tri=[0,0,0,3,0,0,0,3,0]
    cases=[[1,1,-1,1,1,1,1.5,1,0],[.1,.1,0,.2,.2,0,1,.1,0],[2,2,0,2,3,0,3,2,0],[1,0,0,1,-1,0,2,-1,0]]
    controls=b''.join([mesh(tri+v,list(range(6))) for v in cases]+[mesh(tri+[0,0,1],[0,1,2,0,1,3])])
    assert [int(x.split()[0]) for x in sp.check_output([bin],input=controls).splitlines()]==[1,1,0,1,0]
    runs=[[2,1,210,1],[10,1,50,1],[10,1,400,1],[10,1,210,0],[10,.65,210,1],[10,0,210,1],[10,1.1,210,1]]
    if len(sys.argv)>1:runs=[runs[int(sys.argv[1])]]
    results=[]
    for run in runs:
        result,records=check(bin,tmp,run)
        results.append(result)
    if len(sys.argv)==1:
        (base/'docs/embryo-contacts.json').write_text(json.dumps(results,indent=2)+'\n')
    for row in results:
        assert not any(row[k] for k in ['touch','degenerate','negative','inverted']),row
        assert row['relativeError'][0]<1e-6

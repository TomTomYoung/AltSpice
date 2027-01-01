"""Contact audit, Python 3.9+ and a C++17 compiler. Run after node compute.cjs"""
from pathlib import Path
import json,struct,subprocess,os,sys,csv,array
os.chdir(Path(__file__).resolve().parent)
bin=Path('temp/contact.exe').resolve()
subprocess.run(['g++','-std=c++17','-O3','contact.cpp','-o',str(bin)],check=True)
def buf(v,f):
 return struct.pack('=ii',len(v)//3,len(f)//3)+array.array('d',v).tobytes()+array.array('i',f).tobytes()
def scan(samples):
 p=subprocess.run([str(bin)],input=b''.join(samples),stdout=subprocess.PIPE,check=True)
 return [list(map(float,l.split())) for l in p.stdout.decode().splitlines()]
# positive controls, coplanar test, disjoint and adjacent controls
tri=[0,0,0,3,0,0,0,3,0]
f=[0,1,2,3,4,5]
assert [r[0] for r in scan([buf(tri+v,f) for v in [[1,1,-1,1,1,1,1.5,1,0],[.1,.1,0,.2,.2,0,1,.1,0],[2,2,0,2,3,0,3,2,0],[1,0,0,1,-1,0,2,-1,0]]]+[buf(tri+[0,0,1],[0,1,2,0,1,3])])]==[1,1,0,1,0]
for group in sys.argv[1:] or ['new','old']:
 files=sorted(Path('temp').glob(group+'*.json'),key=lambda p:int(p.stem[len(group):]))
 if not files:continue
 rows=[]
 for i in range(0,len(files),10):
  batch=files[i:i+10];data=[json.loads(p.read_text()) for p in batch]
  for p,o,s in zip(batch,data,scan([buf(a['v'],a['f']) for a in data])):
   rows.append([int(p.stem[len(group):]),len(o['v'])//3,len(o['f'])//3,*s])
 print(group,len(rows),'hits',sum(r[3] for r in rows),'degenerate',sum(r[5] for r in rows),'first',next((r for r in rows if r[3]),None),'minArea',min(r[6] for r in rows))
 with open('results/contact-'+group+'.csv','w',newline='') as fp:
  w=csv.writer(fp);w.writerow(['minutes','vertices','faces','contact_pairs','candidate_pairs','degenerate','min_area_um2']);w.writerows(rows)

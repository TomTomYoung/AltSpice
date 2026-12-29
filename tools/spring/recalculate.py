from pathlib import Path
import subprocess,sys,os
from concurrent.futures import ThreadPoolExecutor
os.chdir(Path(__file__).resolve().parent)
def run(row):
    name,n,h,step,count=row
    subprocess.run([sys.executable,"model.py",name,str(n),str(h),"1",str(step),str(count)], check=True)
if __name__=="__main__":
    jobs=[('main200',200,0,.1,44),('main400',400,0,.05,88),('main800',800,0,.1,44),('pos400',400,1,.05,44),('neg400',400,1,-.05,44)]
    with ThreadPoolExecutor(3) as pool: list(pool.map(run,jobs))
    for name in ['pack.py','publish.py']:
        subprocess.run([sys.executable,name],check=True)

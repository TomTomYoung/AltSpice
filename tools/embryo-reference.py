"""Extract only the fixed D. melanogaster reference and 1D profiles for this example.
Usage from repository root: python3 tools/embryo-reference.py /path/to/published/locus.xml
"""
from pathlib import Path
import hashlib, json, sys
from xml.etree.ElementTree import fromstring

data=Path(sys.argv[1]).read_bytes()
assert hashlib.sha1(b'blob %d\0'%len(data)+data).hexdigest()=='385f096a47ea5aa9b8ceed5eb476d63460ce3265'
tree=fromstring(data)
dna=tree.find(".//Gene[@name='eve_mel']").get('sequence').upper()
assert len(dna)==13150 and set(dna)==set("ACGT")
def profile(tag,key,start,count):
    rows=tree.find('.//'+tag)
    assert len(rows)==count and all(float(r.get('ID'))==i+start for i,r in enumerate(rows))
    return [float(r.get(key)) for r in rows]
ref=dict(assembly="dm3",arm="2R",start=5862089,end=5875238,
         source="https://github.com/kennethabarr/transcpp/blob/9813b9a2bc666cd3f001bc56590ba7fb8fef58f7/fits/locus.xml",
         dnaSha256=hashlib.sha256(dna.encode()).hexdigest(),dna=dna,
         bcd=profile('TFData','bcd',1.5,99),eve=profile('TFData','eve',1.5,99),
         rna=profile('RateData','eve_mel',35.5,58))
Path('embryo-reference.js').write_text('// Fixed reference from Barr & Reinitz (2017). See docs/EMBRYO.md.\n'+
    'globalThis.FlyReference = Object.freeze('+json.dumps(ref,indent=2)+');\n')

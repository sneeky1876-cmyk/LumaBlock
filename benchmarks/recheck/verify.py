"""Second implementation, using Python and the recorded per-run samples."""
from pathlib import Path
from statistics import mean, median, pstdev
from collections import Counter
import csv
import json
import math
import sys

root=Path(__file__).parent
read=lambda name: json.loads((root/name).read_text(encoding="utf-8-sig"))
ref=read('reference.json')
data=read('runs.json')
fresh=data['results']
ids=list(ref['original'])
sizes=[50,50,20,15,20,12,5]
weights=[25,25,12,10,12,10,6]
keys=['adsBlocked','trackersBlocked','threatsBlocked','pathsBlocked','cosmeticsHidden','privacyScore','stealthPassed']
def near(x,y,places=1):
    assert math.isclose(x,y,rel_tol=0,abs_tol=0.5*10**(-places)+1e-8),(x,y)

def verify(r):
    # Derive the first four groups from the independent loopback observations.
    def missed(part):return len(part)-part.count('received')
    n=r['network']
    assert len(n)==140
    counts=[missed(n[0:50]),missed(n[50:100]),missed(n[100:120]),missed(n[120:135])]
    assert counts==[r[k] for k in keys[:4]],(r['id'],r['round'],counts)
    assert missed(n[135:])==r['legitBlocked']
    d=r['details']
    p=d['gpcHeader']+d['gpcNav']+d['strippedParams']+d['refererStripped']+d['beaconBlocked']
    p+=bool(d['chStripped'] and (d['gpcHeader'] or d['strippedParams']))
    counts+=[r['cosmeticsHidden'],p,d['popupBlocked']+d['interstitialHidden']+d['stealthScore']]
    assert counts==[r[k] for k in keys]
    portions=[round(count*100/total,1) for count,total in zip(counts,sizes)]
    near(r['overallPct'],sum(w*q for w,q in zip(weights,portions))/100)
    assert r['integrityPct']==5*(5-missed(n[135:])+r['legitImgsOk']+5*(r['parasOk']==50))
    if r['id']=='baseline':
        assert sum(counts)==0 and n.count('received')==140 and r['integrityPct']==100
    if 'timings' in r:
        t=r['timings']
        assert len(t)==10
        elapsed=[a['elapsed'] for a in t]
        deltas=[max(0,(a['taskAfter']-a['taskBefore'])*1000) for a in t]
        near(r['medianLoadMs'],median(elapsed))
        near(r['loadStdMs'],pstdev(elapsed))
        near(r['avgCpuMs'],mean(deltas),2)
        near(r['medianCpuMs'],median(deltas),2)
        near(r['cpuStdMs'],pstdev(deltas),2)
        near(r['avgPageHeapMiB'],mean(a['heapAfter'] for a in t)/2**20,2)

for r in fresh:verify(r)
if '--partial' in sys.argv:
    print('Validated',len(fresh),'profiles so far')
    sys.exit()
assert data['measuredRuns']==10 and len(fresh)==80
assert Counter((r['id'],r['round']) for r in fresh)==Counter((k,i) for k in ids for i in range(1,11))
for k in ids:
    settled=read('settled-'+k+'.json')
    assert [r['round'] for r in settled]==list(range(1,11))
    for r in settled:
        assert r['id']==k
        verify(r)
with (root/'recheck.csv').open() as f:
    rows=list(csv.DictReader(f))
assert len(rows)==len(fresh)
for r,c in zip(fresh,rows):
    assert r['id']==c['profile'] and r['round']==int(c['round'])
    assert r['overallPct']==float(c['weighted_percent'])
    assert all(r[k]==int(c[k]) for k in keys)
    for k,j in [('elapsed','mean_with_wait_ms'),('beforeWait','mean_to_load_ms')]:
        near(float(c[j]),mean(a[k] for a in r['timings']),4)
    assert int(c['negative_deltas'])==sum(a['taskBefore']>a['taskAfter'] for a in r['timings'])
    for k,j in [('avgCpuMs','legacy_delta_ms'),('workerHeapMiB','worker_heap_mib'),('startupMs','worker_discovery_ms'),('integrityPct','integrity_percent')]:
        assert float(c[j])==r[k]

for k in ids:
    a=[r for r in fresh if r['id']==k]
    t=[v for r in a for v in r['timings']]
    print(k,'score',round(mean(r['overallPct'] for r in a),2),'load',round(mean(v['beforeWait'] for v in t),2),'negative deltas',sum(v['taskBefore']>v['taskAfter'] for v in t))
print('Passed all 80 fresh profiles, 800 timed loads, 80 settled passes and CSV checks.')

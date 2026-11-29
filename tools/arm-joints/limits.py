# Collision limits: rotate each joint (everything else at rest) in 2 degree steps both ways
# until the moving parts' surface enters voxels occupied by any other part, beyond what
# already touches at rest (flush joint faces).
import json, numpy as np
exec(open('axes.py').read().split('JOINTS = ')[0])  # reuse loaders and sample()
J = json.load(open('joints.json'))
CHAIN = ['base','elbow','shoulder','yoke','wrist','roll']
order = ['Base-1','Lower Arm Link-1','Upper Arm Link-1','Shoulder Drive Unit-1','Rotary Yoke Joint-1','Wrist Modul-1','Gripper Actuator-1']
S = {k: sample(k)[::3] for k in P}  # surface points, mm
def pivot(j): return np.array(J[j].get('point_face', J[j]['point'])) * 1000
def rot(pts, p, a, th):
    a = np.array(a) / np.linalg.norm(a); c, s = np.cos(th), np.sin(th)
    v = pts - p; return p + v*c + np.cross(a, v)*s + np.outer(v @ a, a)*(1-c)
VOX = 1.0
def vox(pts): return set(map(tuple, np.floor(pts / VOX).astype(int)))
res = {}
for k, j in enumerate(CHAIN):
    moving = order[k+1:] + ['grip-1', 'grip-2']
    static = [n for n in P if n not in moving]
    occ = set().union(*(vox(S[n]) for n in static))
    mpts = np.vstack([S[n] for n in moving])
    p, a = pivot(j), J[j]['axis']
    base = len(vox(mpts) & occ)
    lim = {}
    for sgn in (1, -1):
        th = 0
        while th < 180:
            th2 = th + 2
            hit = len(vox(rot(mpts, p, a, np.radians(sgn*th2))) & occ)
            if hit > base * 1.06 + 40: break
            th = th2
        lim[sgn] = th
    res[j] = dict(min=-lim[-1], max=lim[1], rest_contacts=base)
    print(j, res[j])
# jaws: open/close about their pins, the other jaw and actuator static
for j, n in (('jaw1','grip-1'), ('jaw2','grip-2')):
    static = [m for m in P if m != n]; occ = set().union(*(vox(S[m]) for m in static))
    p, a = pivot(j), J[j]['axis']; base = len(vox(S[n]) & occ); lim = {}
    for sgn in (1, -1):
        th = 0
        while th < 90:
            if len(vox(rot(S[n], p, a, np.radians(sgn*(th+1)))) & occ) > base * 1.06 + 20: break
            th += 1
        lim[sgn] = th
    res[j] = dict(min=-lim[-1], max=lim[1], rest_contacts=base); print(j, res[j])
json.dump(res, open('limits.json','w'), indent=1)

# Writes src/data/model-joints/robotic-arm-assembly.json from joints.json and limits.json.
# Jaws: "closed" turns both jaws toward each other together until they first touch;
# "open" turns them apart until either first touches anything (capped at 35 degrees).
import json, numpy as np, sys
exec(open('axes.py').read().split('JOINTS = ')[0])
J = json.load(open('joints.json')); L = json.load(open('limits.json'))
CHAIN = [('base', 'Base turn'), ('elbow', 'Elbow'), ('shoulder', 'Shoulder'), ('yoke', 'Yoke roll'), ('wrist', 'Wrist tilt'), ('roll', 'Gripper roll')]
order = ['Base-1','Lower Arm Link-1','Upper Arm Link-1','Shoulder Drive Unit-1','Rotary Yoke Joint-1','Wrist Modul-1','Gripper Actuator-1']
def pivot(j): return J[j].get('point_face', J[j]['point'])
joints = []
S0 = {k: sample(k)[::4] for k in P}
floor = min(float(S0[n][:,1].min()) for n in P)  # the table: the underside of the base
def floor_limit(k, j, sgn, lim):
    # turn the joint until any moving part would go below the table
    mv = np.vstack([S0[n] for n in order[k+1:] + ['grip-1', 'grip-2']]); p = np.array(pivot(j))*1000; a = np.array(J[j]['axis'])/np.linalg.norm(J[j]['axis'])
    th = 0
    while th < abs(lim):
        t = np.radians(sgn*(th+2)); v = mv - p; r = p + v*np.cos(t) + np.cross(a, v)*np.sin(t) + np.outer(v @ a, a)*(1-np.cos(t))
        if r[:,1].min() < floor + 1: break
        th += 2
    return sgn*th
for k, (j, label) in enumerate(CHAIN):
    moves = [n.rsplit('-', 1)[0] + '-' + n.rsplit('-', 1)[1] for n in order[k+1:]] + ['grip-1', 'grip-2']
    lo, hi = floor_limit(k, j, -1, L[j]['min']), floor_limit(k, j, 1, L[j]['max'])
    print(j, 'collision', L[j]['min'], L[j]['max'], '-> with table', lo, hi)
    joints.append(dict(id=j, label=label, axis=J[j]['axis'], point=pivot(j), min=int(lo), max=int(hi), moves=moves))
S = {k: sample(k)[::2] for k in P}
def rot(pts, p, a, th):
    a = np.array(a)/np.linalg.norm(a); p = np.array(p)*1000; c, s = np.cos(th), np.sin(th); v = pts - p
    return p + v*c + np.cross(a, v)*s + np.outer(v @ a, a)*(1-c)
vox = lambda pts: set(map(tuple, np.floor(pts).astype(int)))
j1, j2 = J['jaw1'], J['jaw2']
# which sign moves jaw 1's far tip toward jaw 2? test a small turn
tip = lambda n, jj: S[n][np.argmax(np.linalg.norm(S[n] - np.array(jj['point'])*1000, axis=1))]
t1, t2 = tip('grip-1', j1), tip('grip-2', j2)
d = lambda s1, s2: np.linalg.norm(rot(t1[None], j1['point'], j1['axis'], np.radians(s1))[0] - rot(t2[None], j2['point'], j2['axis'], np.radians(s2))[0])
signs = min([(1,1),(1,-1),(-1,1),(-1,-1)], key=lambda s: d(5*s[0], 5*s[1]))
print('closing signs', signs, 'tip gap at rest', round(float(d(0,0)),2), 'mm')
others = vox(np.vstack([S[n] for n in P if n not in ('grip-1','grip-2')]))
def jaw_pts(th): return rot(S['grip-1'], j1['point'], j1['axis'], np.radians(signs[0]*th)), rot(S['grip-2'], j2['point'], j2['axis'], np.radians(signs[1]*th))
a, b = jaw_pts(0); base_pair = len(vox(a) & vox(b)); base_oth = len((vox(a) | vox(b)) & others)
closed = 0
while closed < 60:
    a, b = jaw_pts(closed + 0.5)
    if len(vox(a) & vox(b)) > base_pair + 4 or len((vox(a) | vox(b)) & others) > base_oth * 1.06 + 20: break
    closed += 0.5
opened = 0
while opened < 35:
    a, b = jaw_pts(-(opened + 0.5))
    if len((vox(a) | vox(b)) & others) > base_oth * 1.06 + 20: break
    opened += 0.5
print('close by', closed, 'deg, open by', opened, 'deg')
jaws = [dict(node='grip-1', axis=j1['axis'], point=j1['point'], closed=signs[0]*closed, open=-signs[0]*opened),
        dict(node='grip-2', axis=j2['axis'], point=j2['point'], closed=signs[1]*closed, open=-signs[1]*opened)]
out = dict(source='tools/arm-joints: pivots fitted to the contact faces in the assembly; ranges stop where parts first touch, rest of the arm at rest', joints=joints, jaws=jaws)
json.dump(out, open(sys.argv[1], 'w'), indent=1)
print('wrote', sys.argv[1])

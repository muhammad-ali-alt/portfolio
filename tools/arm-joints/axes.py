# Joint axes from contact patches: direction from the contact normals
# (all parallel = face contact -> that normal; spread in a plane = pin -> least
# eigenvector), position from a circle fit of the contact points in the plane
# perpendicular to the axis. Output in metres, in the assembly frame.
import json, numpy as np
D = json.load(open('verts.json'))
P = {}
for k, v in D.items():
    V = np.array(v['v']); T = np.array(v['t']).reshape(-1,3)
    N = np.zeros_like(V); fn = np.cross(V[T[:,1]]-V[T[:,0]], V[T[:,2]]-V[T[:,0]])
    for i in range(3): np.add.at(N, T[:,i], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    P[k] = (V, T, N)
def sample(B):
    V, T, _ = P[B]; tri = V[T]
    area = np.linalg.norm(np.cross(tri[:,1]-tri[:,0], tri[:,2]-tri[:,0]), axis=1)/2
    n = np.clip((area/0.02).astype(int), 1, 400); pts = []
    for t,k in zip(tri,n):
        r = np.random.rand(k,2); m = r.sum(1)>1; r[m] = 1-r[m]; pts.append(t[0]+r[:,:1]*(t[1]-t[0])+r[:,1:]*(t[2]-t[0]))
    return np.vstack(pts)
SAMPLES = {}
def touching(A, B, tol=0.3):
    V0, T0, _ = P[A]
    tri = V0[T0]; fn = np.cross(tri[:,1]-tri[:,0], tri[:,2]-tri[:,0]); ar = np.linalg.norm(fn, axis=1)
    ok = ar > 1e-6; tri, fn, ar = tri[ok], fn[ok], ar[ok]
    V = tri.mean(1); N = fn / ar[:,None]
    S = SAMPLES.setdefault(B, sample(B)); g = 0.5; grid = {}
    for i, q in enumerate(map(tuple, np.floor(S/g).astype(int))): grid.setdefault(q, []).append(i)
    keep = []
    for j, p in enumerate(V):
        c = np.floor(p/g).astype(int); cand = []
        for dx in (-1,0,1):
            for dy in (-1,0,1):
                for dz in (-1,0,1): cand += grid.get((c[0]+dx,c[1]+dy,c[2]+dz), [])
        if cand and np.min(np.linalg.norm(S[cand]-p, axis=1)) < tol: keep.append(j)
    return V[keep], N[keep]
def fit(pairs):
    pairs = [x for x in pairs if len(x[0])]
    pts = np.vstack([p for p,_ in pairs]); nrm = np.vstack([n for _,n in pairs])
    C = nrm.T @ nrm / len(nrm); w, E = np.linalg.eigh(C)  # ascending
    kind = 'face' if (w[2] > 0.45 and w[1] < 0.3) else 'pin'
    axis = E[:,2] if kind == 'face' else E[:,0]
    # circle fit in plane perpendicular to axis
    u = np.cross(axis, [1,0,0]); u = u if np.linalg.norm(u) > .1 else np.cross(axis, [0,1,0]); u /= np.linalg.norm(u); v = np.cross(axis, u)
    x, y = pts @ u, pts @ v
    A = np.c_[2*x, 2*y, np.ones_like(x)]; b = x*x + y*y
    cx, cy, c0 = np.linalg.lstsq(A, b, rcond=None)[0]; r = np.sqrt(c0 + cx*cx + cy*cy)
    resid = np.abs(np.sqrt((x-cx)**2 + (y-cy)**2) - r).mean()
    along = (pts @ axis).mean()
    centre = cx*u + cy*v + along*axis
    if axis[np.argmax(np.abs(axis))] < 0: axis = -axis
    return dict(kind=kind, eig=w.round(3).tolist(), axis=axis.round(4).tolist(), point=(centre/1000).round(5).tolist(), radius_mm=round(float(r),2), fit_err_mm=round(float(resid),3), n=len(pts))
JOINTS = [('base', 'Base-1', 'Lower Arm Link-1'), ('elbow', 'Lower Arm Link-1', 'Upper Arm Link-1'), ('shoulder', 'Upper Arm Link-1', 'Shoulder Drive Unit-1'),
          ('yoke', 'Shoulder Drive Unit-1', 'Rotary Yoke Joint-1'), ('wrist', 'Rotary Yoke Joint-1', 'Wrist Modul-1'), ('roll', 'Wrist Modul-1', 'Gripper Actuator-1'),
          ('jaw1', 'Gripper Actuator-1', 'grip-1'), ('jaw2', 'Gripper Actuator-1', 'grip-2')]
out = {}
for name, parent, child in JOINTS:
    f = fit([touching(child, parent), touching(parent, child)])
    out[name] = dict(parent=parent, child=child, **f); print(name, f)
json.dump(out, open('joints.json', 'w'), indent=1)

# refine face joints: keep only contact on the face itself (normal along the axis), fit circle and centroid
print('--- refine')
for name, parent, child in JOINTS:
    j = out[name]
    if j['kind'] != 'face': continue
    ax = np.array(j['axis'])
    pairs = [touching(child, parent), touching(parent, child)]
    pts = np.vstack([p for p, n in pairs if len(p)]); nrm = np.vstack([n for p, n in pairs if len(p)])
    m = np.abs(nrm @ ax) > 0.97; F = pts[m]
    u = np.cross(ax, [1,0,0]); u = u if np.linalg.norm(u) > .1 else np.cross(ax, [0,0,1]); u /= np.linalg.norm(u); v = np.cross(ax, u)
    x, y = F @ u, F @ v
    A = np.c_[2*x, 2*y, np.ones_like(x)]; b = x*x + y*y; cx, cy, c0 = np.linalg.lstsq(A, b, rcond=None)[0]
    rr = np.sqrt((x-cx)**2 + (y-cy)**2)
    centre = (cx*u + cy*v + (F @ ax).mean()*ax) / 1000
    cen2 = F.mean(0) / 1000
    print(name, 'face pts', m.sum(), 'circle centre', centre.round(5), 'r range', rr.min().round(2), rr.max().round(2), 'centroid', cen2.round(5))
    j['point_face'] = centre.round(5).tolist(); j['centroid_face'] = cen2.round(5).tolist(); j['r_in'] = float(rr.min().round(2)); j['r_out'] = float(rr.max().round(2))
json.dump(out, open('joints.json', 'w'), indent=1)

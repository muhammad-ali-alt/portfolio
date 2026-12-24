"""Reads the vehicle's real path out of the run clip, for the vehicle page (src/data/otv-run.json).
The square marker on the vehicle (ArUco number 11, the one the course camera reads) gives its heading and place in every frame.
The two taped boxes give the floor, so a moving phone does not matter, and the wheels (145 mm apart in the CAD) give the scale.
  uv run --with opencv-contrib-python-headless --with scipy tools/otv-run/track.py
Frames where the marker is out of the picture stay out of `heading`. `path` is smoothed and fills that gap, only for the 3D model."""
import json, cv2, numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.optimize import least_squares, minimize_scalar
from scipy.signal import savgol_filter

cap = cv2.VideoCapture('public/uploads/otv/otv-run.mp4'); frames = []
while (got := cap.read())[0]: frames.append(got[1])
FPS, STEP = 30, 12

# 1. every frame laid onto one reference frame by matching points on the floor
sift, match = cv2.SIFT_create(1500), cv2.BFMatcher()
points = [sift.detectAndCompute(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), None) for f in frames]
def onto(i, j):
    m = [a for a, b in match.knnMatch(points[i][1], points[j][1], k=2) if a.distance < 0.72 * b.distance]
    h, ok = cv2.findHomography(np.float32([points[i][0][a.queryIdx].pt for a in m]), np.float32([points[j][0][a.trainIdx].pt for a in m]), cv2.RANSAC, 3.0)
    assert ok.sum() > 12, f'frame {i} does not match frame {j}'
    return h
keys = list(range(0, len(frames), STEP)) + [len(frames) - 1]; mid = keys.index(252); link = {mid: np.eye(3)}
for d in (1, -1):
    k = mid + d
    while 0 <= k < len(keys): link[k] = link[k - d] @ onto(keys[k], keys[k - d]); k += d
def to_reference(i):
    k = min(range(len(keys)), key=lambda q: abs(keys[q] - i))
    return link[k] if keys[k] == i else link[k] @ onto(i, keys[k])

# 2. the floor: corners of the pylon box and the start box in the reference frame, both square and the same size
PYLON = np.array([[189.9, 150.7], [430.9, 148.6], [388, 351.9], [100.8, 362.4]]); START = np.array([[982.3, 138.1], [1239.1, 126.6], [1284.1, 334.1], [1034.7, 328.9]])
square = np.array([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]])
view = lambda p, h: cv2.perspectiveTransform(np.asarray(p, float).reshape(1, -1, 2), h)[0]
def miss(p):
    h = np.append(p[:8], 1).reshape(3, 3)
    return np.r_[(view(square, h) - PYLON).ravel(), (view(square + p[8:10], h) - START).ravel()]
fit = least_squares(miss, np.r_[cv2.getPerspectiveTransform(np.float32(square), np.float32(PYLON)).ravel()[:8], 3.5, 0]).x
floor = np.linalg.inv(np.append(fit[:8], 1).reshape(3, 3)); apart = fit[8]
near_wheels = view([[580.8, 362.4], [722.3, 366.6]], floor); box = 0.145 / np.linalg.norm(near_wheels[0] - near_wheels[1])

# 3. the marker in every frame, on the floor. Heading 0 is facing the pylon, positive is clockwise from above
finder = cv2.aruco.ArucoDetector(cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50), cv2.aruco.DetectorParameters()); rows = []
for i, f in enumerate(frames):
    corners, ids, _ = finder.detectMarkers(f)
    if ids is None or not len(corners): continue
    assert int(np.ravel(ids)[0]) == 11
    q = view(np.array(corners[0]).reshape(4, 2), floor @ to_reference(i)); side = q[1] - q[0] + q[2] - q[3]; m = q.mean(0)
    rows.append((i / FPS, np.degrees(np.arctan2(side[1], side[0])), *m))
t, h, u, s = np.array(rows).T
h = np.degrees(np.unwrap(np.radians(h))); h -= np.median(h[t > 9])

# 4. the point it turns around is the middle of the front axle
axle = lambda r: (u - r * np.cos(np.radians(h)), s - r * np.sin(np.radians(h)))
turning = t < 4.5
arm = minimize_scalar(lambda r: sum(np.var(c[turning]) for c in axle(r)), bounds=(0, 1.5), method='bounded').x
x, z = axle(arm); grid = np.arange(0, len(frames)) / FPS
smooth = lambda a: PchipInterpolator(t, a, extrapolate=False)(np.clip(grid, t[0], t[-1]))
path = [savgol_filter(smooth(a), 21, 2) for a in (x * box, z * box, h)]
drive = t > 7.9
print(f'box {box:.3f} m, boxes {apart * box:.2f} m apart, axle {arm * box:.3f} m in front of the marker')
print(f'turned {h[0]:.0f} degrees, then held within {np.abs(h[drive]).max():.1f}, drove {-np.polyfit(t[t > 8.2], x[t > 8.2] * box, 1)[0]:.2f} m/s, marker missing {np.diff(t).max():.1f} s')
json.dump({'length': round(len(frames) / FPS, 2), 'fps': FPS, 'box': round(box, 3), 'apart': round(apart * box, 3), 'heading': [[round(a, 2), round(b, 1)] for a, b in zip(t, h)],
           'path': [[round(a, 3), round(b, 3), round(c, 1)] for a, b, c in zip(*path)]}, open('src/data/otv-run.json', 'w'), separators=(',', ':'))

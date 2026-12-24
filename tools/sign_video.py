"""Готовит ролик знака для сайта: выравнивает по исходной картинке /img/<знак>.webp,
обрезает рамку, убирает звук, сжимает в 600x800 H.264. Запуск: python3 tools/sign_video.py <знак> <файл.MOV>"""
import subprocess, sys, os, cv2, numpy as np
sign, src = sys.argv[1], sys.argv[2]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
out = os.path.join(root, 'video', 'znaki', sign + '.mp4')
tmp = '/tmp/sv_%s.png' % sign
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-frames:v', '1', tmp], check=True)
a = cv2.imread(os.path.join(root, 'img', sign + '.webp')); b = cv2.imread(tmp)
H, W = b.shape[:2]
sift = cv2.SIFT_create(4000)
ka, da = sift.detectAndCompute(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), None)
kb, db = sift.detectAndCompute(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), None)
good = [x for x, y in cv2.BFMatcher().knnMatch(db, da, k=2) if x.distance < 0.7 * y.distance]
M, inl = cv2.estimateAffinePartial2D(np.float32([kb[g.queryIdx].pt for g in good]), np.float32([ka[g.trainIdx].pt for g in good]), ransacReprojThreshold=2)
s = float(np.hypot(M[0, 0], M[1, 0])); tx, ty = float(M[0, 2]), float(M[1, 2])
c = 12  # срезаем край кадра (темная кайма)
cw, ch = W - 2 * c, H - 2 * c
sw, sh = int(round(cw * s / 2)) * 2, int(round(ch * s / 2)) * 2
ox, oy = int(round(tx + c * s)), int(round(ty + c * s))
pw, ph = max(600, ox + sw) + 2, max(800, oy + sh) + 2
pw += pw % 2; ph += ph % 2
vf = (f'crop={cw}:{ch}:{c}:{c},scale={sw}:{sh}:flags=lanczos,pad={pw}:{ph}:{ox}:{oy},crop=600:800:0:0,'
      f'fillborders=left={max(ox,0)}:top={max(oy,0)}:right={max(0,600-ox-sw)}:bottom={max(0,800-oy-sh)}:mode=smear,'
      'unsharp=5:5:0.7:5:5:0,format=yuv420p')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-an', '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
                '-profile:v', 'high', '-movflags', '+faststart', out], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', out, '-frames:v', '1', tmp], check=True)
v = cv2.imread(tmp)
print(f'{sign}: matches {int(inl.sum())}/{len(good)}, scale {s:.4f}, offset {ox},{oy}, size {os.path.getsize(out)//1024} KB, diff {np.abs(v.astype(int)-a.astype(int)).mean():.1f}')
cv2.imwrite('/tmp/sv_%s_cmp.jpg' % sign, np.hstack([a[60:400, 130:470], v[60:400, 130:470], cv2.addWeighted(a, .5, v, .5, 0)[60:400, 130:470]]))

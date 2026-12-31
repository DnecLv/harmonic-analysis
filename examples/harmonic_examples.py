# 调和分析简史 · 13 个独立实践
# 可将每个 # %% 单元分别运行，也可以执行整个文件。
# 需要 Python 3 和 NumPy。安装依赖可用 python -m pip install numpy
# 每例只使用现场生成的数据，无需联网或额外文件。


# %% 例 01 · 算出前六阶和拨弦点的高度
print("\n例 01 · 算出前六阶和拨弦点的高度")
from math import pi, sin, fsum

p, N = 1/2, 5

def b(n):
    return 2*sin(n*pi*p) / (pi**2*n*n*p*(1-p))

print([round(b(n), 4) + 0.0 for n in range(1, 7)])
height = fsum(b(n)*sin(n*pi*p) for n in range(1, N+1))
print(f"高度 {height:.4f}，还差 {1-height:.4f}")

# 预期结果
# [0.8106, 0.0, -0.0901, 0.0, 0.0324, 0.0]
# 高度 0.9331，还差 0.0669


# %% 例 02 · 由阈值反推扩散时间
print("\n例 02 · 由阈值反推扩散时间")
from math import exp, log

t = 0.12
for k in (1, 5):
    amp = exp(-k*k*t)
    print(f"k={k}  振幅 {amp:.4f}  能量剩余 {amp**2:.2%}")

limit = -log(0.05)/25
print(f"临界时间 {limit:.5f}，第一阶保留 {exp(-limit):.2%}")

# 预期结果
# k=1  振幅 0.8869  能量剩余 78.66%
# k=5  振幅 0.0498  能量剩余 0.25%
# 临界时间 0.11983，第一阶保留 88.71%


# %% 例 03 · 不靠画图网格找峰值
print("\n例 03 · 不靠画图网格找峰值")
from math import pi, sin, sqrt

for M in (2, 6, 40):
    n = range(1, 2*M, 2)
    x = pi / (2*M)
    peak = sum(4*sin(k*x)/(pi*k) for k in n)
    kept = sum((4/(pi*k))**2/2 for k in n)
    print(f"N={2*M-1:2d}  x={x:.4f}  "
          f"过冲 {(peak-1)/2:.2%}  误差 {sqrt(1-kept):.4f}")

# 预期结果
# N= 3  x=0.7854  过冲 10.02%  误差 0.3152
# N=11  x=0.2618  过冲 9.07%  误差 0.1836
# N=79  x=0.0393  过冲 8.95%  误差 0.0712


# %% 例 04 · 给 FFT 补多少个零才够？
print("\n例 04 · 给 FFT 补多少个零才够？")
import numpy as np

x = np.array([1, 2, 3, 4])
h = np.array([1, 1])

def via_fft(n):
    X = np.fft.fft(x, n)
    H = np.fft.fft(h, n)
    return np.fft.ifft(X*H).real

y = via_fft(len(x) + len(h) - 1)
print("四点", np.round(via_fft(4), 6))
print("五点", np.round(y, 6))
assert np.allclose(y, np.convolve(x, h))

# 预期结果
# 四点 [5. 3. 5. 7.]
# 五点 [1. 3. 5. 7. 4.]


# %% 例 05 · 从样本估计两个标准差
print("\n例 05 · 从样本估计两个标准差")
import numpy as np

N, dt = 4096, 0.01
t = (np.arange(N) - N//2)*dt
w = 2*np.pi*np.fft.fftfreq(N, d=dt)

def width(axis, signal):
    power = abs(signal)**2
    center = np.average(axis, weights=power)
    return np.sqrt(np.average((axis-center)**2, weights=power))

for sigma in (0.9, 1.8):
    g = np.exp(-t*t/(2*sigma**2) + 6j*t)
    a = width(t, g)
    b = width(w, np.fft.fft(g))
    print(f"σ={sigma}  Δt={a:.4f}  Δω={b:.4f}  乘积={a*b:.4f}")

# 预期结果
# σ=0.9  Δt=0.6364  Δω=0.7857  乘积=0.5000
# σ=1.8  Δt=1.2728  Δω=0.3928  乘积=0.5000


# %% 例 06 · 保留单边谱，读出振幅范围
print("\n例 06 · 保留单边谱，读出振幅范围")
import numpy as np

N = 1024
t = np.arange(N)/N
a = 1 + 0.4*np.cos(2*np.pi*3*t)
x = a*np.cos(2*np.pi*80*t)
mask = np.zeros(N)
mask[0] = mask[N//2] = 1
mask[1:N//2] = 2
z = np.fft.ifft(np.fft.fft(x)*mask)
env = abs(z)
print(f"包络范围 {env.min():.2f} 到 {env.max():.2f}")
print("与已知包络一致", np.allclose(env, a))

# 预期结果
# 包络范围 0.60 到 1.40
# 与已知包络一致 True


# %% 例 07 · 写一个基二 FFT，再和定义式对照
print("\n例 07 · 写一个基二 FFT，再和定义式对照")
from cmath import exp, pi

def fft(x):
    n = len(x)
    if n == 0 or n & (n-1):
        raise ValueError("长度须为 2 的非负整数次幂")
    if n == 1:
        return list(x)
    even, odd = fft(x[::2]), fft(x[1::2])
    turn = [exp(-2j*pi*k/n)*v for k, v in enumerate(odd)]
    plus = [a+b for a, b in zip(even, turn)]
    minus = [a-b for a, b in zip(even, turn)]
    return plus + minus

x = [1, 2, 0, 0]
X = fft(x)
n = len(x)
for k, y in enumerate(X):
    ref = sum(v*exp(-2j*pi*k*j/n) for j, v in enumerate(x))
    assert abs(y-ref) < 1e-10
    print(k, complex(round(y.real, 8), round(y.imag, 8) or 0))

# 预期结果
# 0 (3+0j)
# 1 (1-2j)
# 2 (-1+0j)
# 3 (1+2j)


# %% 例 08 · 把 FFT 下标换成赫兹，校准单边振幅
print("\n例 08 · 把 FFT 下标换成赫兹，校准单边振幅")
import numpy as np

fs = 1024

def peak(freq, N, hann=False):
    n = np.arange(N)
    x = np.cos(2*np.pi*freq*n/fs)
    w = np.hanning(N+1)[:-1] if hann else np.ones(N)
    amp = abs(np.fft.rfft(x*w))/w.sum()
    amp[1:-1] *= 2
    hz = np.fft.rfftfreq(N, 1/fs)
    k = amp.argmax()
    print(f"{freq} Hz，{N} 点 → {hz[k]:.0f} Hz，振幅 {amp[k]:.4f}")

peak(120, 128)
peak(904, 128)
peak(124, 128)
peak(124, 256)

# 预期结果
# 120 Hz，128 点 → 120 Hz，振幅 1.0000
# 904 Hz，128 点 → 120 Hz，振幅 1.0000
# 124 Hz，128 点 → 128 Hz，振幅 0.6448
# 124 Hz，256 点 → 124 Hz，振幅 1.0000


# %% 例 09 · 同一张合成图检验两种成像公式
print("\n例 09 · 同一张合成图检验两种成像公式")
import numpy as np

img = np.zeros((64, 64))
img[8:16, 20:28] = 1
F = np.fft.fft2(img)
proj = img.sum(axis=0)
print("水平切片一致", np.allclose(np.fft.fft(proj), F[0, :]))

F[1::2, :] = 0
rec = np.fft.ifft2(F).real
expected = (img + np.roll(img, 32, axis=0))/2
assert np.allclose(rec, expected)
print("第 10、42 行亮度", rec[[10, 42], 23].round(3))

# 预期结果
# 水平切片一致 True
# 第 10、42 行亮度 [0.5 0.5]


# %% 例 10 · 逐帧找到主频，保留切换处的两个峰
print("\n例 10 · 逐帧找到主频，保留切换处的两个峰")
import numpy as np

fs, L, H = 1024, 128, 32
t = np.arange(fs)/fs
freq = np.where(t < 0.5, 64, 192)
x = np.sin(2*np.pi*freq*t)
w = np.hanning(L)
hz = np.fft.rfftfreq(L, 1/fs)
for start in range(0, len(x)-L+1, H):
    mid = (start+L//2)/fs
    frame = x[start:start+L]*w
    spec = abs(np.fft.rfft(frame))
    if mid in (0.375, 0.5, 0.625):
        peaks = hz[spec > 0.85*spec.max()].astype(int)
        print(f"{mid:.3f} 秒", peaks, "Hz")

# 预期结果
# 0.375 秒 [64] Hz
# 0.500 秒 [ 64 192] Hz
# 0.625 秒 [192] Hz


# %% 例 11 · 做一层 Haar 分解、硬阈值与重建
print("\n例 11 · 做一层 Haar 分解、硬阈值与重建")
import numpy as np

x = np.array([5, 7, 6, 6, 5, 13, 14, 12], dtype=float)
u, v = x[::2], x[1::2]
a = (u+v)/np.sqrt(2)
d = (u-v)/np.sqrt(2)
kept = np.where(abs(d) < 2, 0, d)
y = np.empty_like(x)
y[::2] = (a+kept)/np.sqrt(2)
y[1::2] = (a-kept)/np.sqrt(2)
print("重建", y.round(3))
print(f"均方误差 {np.mean((x-y)**2):.3f}")
assert np.allclose(np.sum((x-y)**2), np.sum((d-kept)**2))

# 预期结果
# 重建 [ 6.  6.  6.  6.  5. 13. 13. 13.]
# 均方误差 0.500


# %% 例 12 · 同一条回声信道，有无前缀各算一次
print("\n例 12 · 同一条回声信道，有无前缀各算一次")
import numpy as np

X = np.array([1, 1j, -1, 1])
s = np.fft.ifft(X)
h = np.array([1, 0.5])
H = np.fft.fft(h, len(X))

def recover(cp):
    tx = np.r_[s[-cp:], s] if cp else s
    rx = np.convolve(tx, h)
    block = rx[cp:cp+len(X)]
    return np.fft.fft(block)/H

for cp in (0, 1):
    err = np.max(abs(recover(cp)-X))
    print(f"前缀 {cp} 点，最大误差 {err:.4f}")
assert np.allclose(recover(1), X)

# 预期结果
# 前缀 0 点，最大误差 0.7906
# 前缀 1 点，最大误差 0.0000


# %% 例 13 · 固定查询和键，只改位置编号
print("\n例 13 · 固定查询和键，只改位置编号")
from math import cos, sin, pi, isclose

def rotate(v, pos):
    x, y = v
    a = pos*pi/6
    return (x*cos(a)-y*sin(a), x*sin(a)+y*cos(a))

q, k = (1, 0), (1, 0)
for m, n in [(2, 4), (102, 104), (2, 3)]:
    u, v = rotate(q, m), rotate(k, n)
    score = sum(a*b for a, b in zip(u, v))
    ref = sum(a*b for a, b in zip(q, rotate(k, n-m)))
    assert isclose(score, ref, abs_tol=1e-10)
    print(m, n, round(score, 6))

# 预期结果
# 2 4 0.5
# 102 104 0.5
# 2 3 0.866025

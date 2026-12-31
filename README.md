# 调和分析简史

[在线阅读](https://dneclv.github.io/harmonic-analysis/) · [Python 案例](examples/harmonic_examples.py) · [Jupyter 笔记本](examples/harmonic_examples.ipynb)

从 1747 年的弦振动问题出发，沿时间线追踪傅里叶分析、小波、朗兰兹纲领和挂谷猜想，读到 2026 年的研究进展。

初次阅读可以先看[今天的调和分析研究什么](https://dneclv.github.io/harmonic-analysis/#modern)。也可以从[六个跨学科问题](https://dneclv.github.io/harmonic-analysis/#connections)出发，对照物理、数论、几何和工程中相同的数学方法。

## 例子、图示与推导

打开[学习目录](https://dneclv.github.io/harmonic-analysis/#learning-index)，可以按主题查阅 54 组例子、图示与推导。在搜索框里输入“跳跃点”“卷积”或“小波”，切换上方三个选项，就能直接读到同一个问题的不同部分。

以[冷热交界处的温度](https://dneclv.github.io/harmonic-analysis/#dirichlet)为例，先把 80 度的热区缩到铁环的三分之一。整圈平均为 40 度，为什么用傅里叶级数重建，交界处的读数却趋于 50 度？

1. 在[互动图](https://dneclv.github.io/harmonic-analysis/#jump-lab)上逐阶相加，试着只改交界处那一点的记录。
2. [手算前两阶](https://dneclv.github.io/harmonic-analysis/#jump-sum)，对照图中的 56.54 度和 48.27 度。
3. 展开[狄利克雷收敛定理的推导](https://dneclv.github.io/harmonic-analysis/#dirichlet-proof)，比较积分中轴上方和下方的面积，看等距的两个位置怎样配对。
4. 回到[半圈热的情形](https://dneclv.github.io/harmonic-analysis/#series-example)，比较热区中心和交界处的读数。

也可以试试[移动的窄条](https://dneclv.github.io/harmonic-analysis/#moving-example)、[从三个方向给两个亮点计数](https://dneclv.github.io/harmonic-analysis/#ct-example)、[小波怎样保留突变](https://dneclv.github.io/harmonic-analysis/#haar-example)和[为什么偶数频点分不清两个亮点](https://dneclv.github.io/harmonic-analysis/#sparse-example)。部分进阶推导只解释一个特例或证明中的关键一步，相关章节给出了进一步阅读的出处。

## 场景图解

展开侧栏里的[场景图解](https://dneclv.github.io/harmonic-analysis/#scene-index)，可以逐一跳到八章中的 25 幅插图。

- [山崖回声](https://dneclv.github.io/harmonic-analysis/#scene-echo)与[无线通信](https://dneclv.github.io/harmonic-analysis/#scene-prefix)都要处理延迟的信号。
- [灯塔的高斯模糊](https://dneclv.github.io/harmonic-analysis/#scene-blur)和[多尺度分解](https://dneclv.github.io/harmonic-analysis/#scene-haar)使用同一幅版画。
- [转动书本](https://dneclv.github.io/harmonic-analysis/#scene-book)、[拍摄车轮](https://dneclv.github.io/harmonic-analysis/#scene-wheel)、[观察波峰交会](https://dneclv.github.io/harmonic-analysis/#scene-focus)都可以拖动和暂停。系统启用「减少动态效果」时，可以按步查看。

圆鼓、灯塔、湖畔和电机的插画由 ImageGen 生成，用来说明实物与模型的关系。图中的曲线、运动轨迹和数值由代码计算。地震反射示例使用合成记录，轴承小波案例使用下文注明的实测数据。

## 互动图解

- [拨动琴弦，比较不同位置激发的泛音](https://dneclv.github.io/harmonic-analysis/#tone-study)
- [用一条正弦比较琴弦振动和铁环传热](https://dneclv.github.io/harmonic-analysis/#mode-pair)
- [用四个点比较热扩散、随机游走和图像模糊](https://dneclv.github.io/harmonic-analysis/#four-points)
- [手绘波形，拖动截断线观察傅里叶级数](https://dneclv.github.io/harmonic-analysis/#series-lab)
- [比较挂谷转针的两种轨迹](https://dneclv.github.io/harmonic-analysis/#needle-lab)与[三维构造](https://dneclv.github.io/harmonic-analysis/#space-lab)
- [用小波分析轴承实测振动](https://dneclv.github.io/harmonic-analysis/#bearing-lab) · [复算脚本](examples/bearing_wavelet.py)

## 本地阅读

下载仓库并解压，保留目录结构，用浏览器打开 `index.html`。图表、公式和示例数据均可离线加载。GitHub Pages 从 `main` 分支根目录发布。

灯塔实验把 [原图](art/beacon.webp) 按面积重采样为 192 × 128 像素，得到 [RGB 数据](art/beacon-samples.js)。本地打开网页时，两个实验直接读取这份数据，避免浏览器对本地图片的画布读取限制。

公式由 [KaTeX](vendor/katex/LICENSE) 渲染。轴承数据选自 [Case Western Reserve University Bearing Data Center](https://engineering.case.edu/bearingdatacenter)，[网页中的数据说明](https://dneclv.github.io/harmonic-analysis/#bearing-how)列出了原始记录和处理步骤。

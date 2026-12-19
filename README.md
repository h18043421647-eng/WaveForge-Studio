# WaveForge Studio

**数字通信与自动调制识别实验台** · [Windows x64 与离线网页](https://github.com/h18043421647-eng/WaveForge-Studio/releases/latest) · [English](#english) · [算法说明](THEORY.md) · [MIT](LICENSE)

一帧随机比特经过编码、调制、信道、均衡与判决。调整信噪比，观察同一帧的频谱、星座、瀑布与时域波形，比较理论误码率，再训练一个只读取接收 IQ 的分类器。所有计算都在设备上完成。

![WaveForge Studio Windows 界面](https://github.com/h18043421647-eng/WaveForge-Studio/releases/download/v0.1.0/WaveForge-preview.png)

## 运行

- **浏览器**　下载发行页的 WaveForge-Studio.html，用 Chrome、Edge 等现代浏览器打开。无需联网、服务器、API 密钥或模型下载。不要用纯文本预览器打开。
- **Windows x64**　下载 WaveForge-Studio.exe，需要 [Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。应用自带 .NET 运行时。程序未签名，请保留系统安全防护。
- 在 PowerShell 执行下列命令，比较下载目录内的摘要和发行页的 SHA256SUMS.txt。数值不一致请勿运行。

    Get-FileHash .\WaveForge-Studio.exe -Algorithm SHA256
    Get-FileHash .\WaveForge-Studio.html -Algorithm SHA256
    Get-Content .\SHA256SUMS.txt

## 三个实验

1. **调制阶数与误码**　打开「实验指南」，载入 12 dB 对比实验。单步或暂停，切换 QPSK、16-QAM、64-QAM。配置变化会回到相同的起始种子；不同调制每符号携带的比特数不同。进入「误码分析」比较仿真点和无编码 AWGN 参考线。
2. **无线信道与均衡**　切换瑞利衰落与 2×2 MIMO，观察 ZF 对噪声的放大。切换到双径回波时自动选择 SISO OFDM。眼图基于单载波，点击「眼图」将切换波形，若原来是双径则同时切到 AWGN。
3. **机器学习**　进入「调制识别」自动在本机训练 MLP。查看预测分数、验证曲线和混淆矩阵。试着降低信噪比，看哪些类别更难区分。训练与验证都使用合成信号，不能把结果外推到真实射频设备。

手机点「参数」打开配置。桌面可拖动图表标题换位，或把调制方式、天线和波形选项拖到对应模块。空格暂停，N 单步，Esc 退出放大。导出按钮可保存图文 HTML 报告、IQ CSV 和扫描 CSV。报告可打印成 PDF。没有自动上传、云端训练或后台存档。

## 本地构建

先检查 Node.js 24 和 .NET 10 SDK。仅运行网页不需要 .NET。Windows 构建需要 NuGet 下载 WebView2 SDK。

    node -v
    node --test tests/engine.test.js
    node build.js
    dotnet --version
    dotnet publish windows/WaveForge.csproj -c Release -o desktop

用浏览器打开 out/WaveForge-Studio.html，或双击 desktop/WaveForge-Studio.exe。构建产物的启动检查可在 Windows PowerShell 下执行。

    $p = Start-Process .\desktop\WaveForge-Studio.exe -ArgumentList "--smoke-test" -Wait -PassThru
    $p.ExitCode

退出码 0 表示检查成功。关闭程序后删除下载的文件即可；WebView2 的专用缓存保存在本机 LocalAppData 下的 WaveForgeStudio 文件夹。使用旧版本可从 Releases 单独下载。

## English

A bilingual, offline lab for complex baseband signals. Open the standalone HTML or launch the Windows x64 app with WebView2. Switch language with **EN**. Numerical simulation and neural network training run locally. The desktop host embeds exactly the same HTML file.

- Six Gray-coded constellations, rectangular single-carrier pulses, 64-point OFDM, Hamming (7,4), fading, a two-path channel and two-stream ZF reception.
- Live constellation, spectrum, waterfall, waveform, single-carrier eye view, BER sweeps, CSV and printable HTML reports.
- A 24–24–6 neural classifier with synthetic held-out examples. No claims of real-world radio performance.

Run the Node.js tests before building. For details on energy, sample indices, reference curves and statistical limitations see [THEORY.md](THEORY.md).

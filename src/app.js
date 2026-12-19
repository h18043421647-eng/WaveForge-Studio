'use strict';
const $=id=>document.getElementById(id), R=Radio;
const glyph={
  lab:'M2 13h4l3-9 5 16 3-10 2 3h3',ber:'M3 3v18h18M6 6l5 4 4 6 5 2',ai:'M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M5 5h14v14H5zM9 9h6v6H9z',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',config:'M3 7h5m4 0h9M3 17h10m4 0h4M8 5h4v4H8zM13 15h4v4h-4z',
  reset:'M4 5v5h5M4 10a8 8 0 1 1 2 8',play:'M6 4v16l13-8z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',step:'M5 4v16l11-8zM19 4v16',
  max:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',close:'M6 6l12 12M6 18 18 6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1M12 17v.1',
  spectrum:'M3 20V14M7 20V7M11 20V3M15 20V9M19 20v-6M23 20v-3',iq:'M3 12h18M12 3v18M6 6h1v1H6zM17 6h1v1h-1zM6 17h1v1H6zM17 17h1v1h-1z',
  water:'M3 5h18M3 9h5m3 0h10M3 13h11m3 0h4M3 17h18M3 21h5m3 0h7',bits:'M4 4h4v6H4zM14 5l2-1v6M5 15l2-1v6M14 14h4v6h-4z',
  radio:'M9 8a6 6 0 0 0 0 8m6-8a6 6 0 0 1 0 8M6 5a10 10 0 0 0 0 14M18 5a10 10 0 0 1 0 14M11 11h2v2h-2z',
  drop:'M5 6h14M5 12h14M5 18h14'
};
const icon=name=>`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${glyph[name]}"/></svg>`;
const initial={mode:'16-QAM',snr:15,channel:'AWGN',fec:false,mimo:false,ofdm:true};
let cfg={...initial},en=false,page='lab',running=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let serial=0,frame,psd,historyRows=[],eye=false,order=['spectrum','iq','water','lab'],drag='',maxPlot='';
let sweeps=[],sweeping=false,sweepToken=0,model=null,training=false,epochs=[],session=0,aiSeed=108,aiFrame=null;
const t=(zh,eng)=>en?eng:zh;
const labelMode=m=>m.replace('-','');
const fmt=x=>x===0?'0':x<.001?x.toExponential(2):x.toFixed(4);
const num=x=>x.toLocaleString('en-US');
const tag=(id,name,text='',cls='')=>`<button id="${id}" class="${cls}" aria-label="${text||id}">${name?icon(name):''}${text}</button>`;
const legend=(color,text)=>`<span><b style="background:${color}"></b>${text}</span>`;
const desc=()=>[cfg.mode,cfg.ofdm?'OFDM':'SC',cfg.channel,cfg.snr+' dB'].join(' · ');
function opts(key,entries){
  return entries.map(([value,text])=>`<option value="${value}" ${String(cfg[key])===String(value)?'selected':''}>${text}</option>`).join('');
}
function choices(key,entries){
  return entries.map(([value,text])=>`<button data-key="${key}" data-value="${value}" class="pick ${cfg[key]===value?'on':''}" aria-pressed="${cfg[key]===value}" draggable="true">${text}</button>`).join('');
}
function shell(){
  document.documentElement.lang=en?'en':'zh-CN';
  $('app').innerHTML=`<header><div class="top">
    <div class="logo"><svg viewBox="0 0 44 42" aria-hidden="true"><path stroke="#4de3d2" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="none" d="M2 22h6l5-14 8 26 7-21 4 9h9"/><path stroke="#70adff" stroke-width="3.2" fill="none" stroke-linecap="round" d="M6 30l5 5M29 6l5 5"/></svg><span>WaveForge <em>Studio</em></span></div>
    <nav>${[['lab',t('信号实验室','Signal lab')],['ber',t('误码分析','BER sweep')],['ai',t('调制识别','AI classifier')]].map(([k,v])=>`<button data-page="${k}" class="${k===page?'on':''}">${icon(k)}${v}</button>`).join('')}</nav>
    <div class="actions">${tag('lang','',t('EN','中文'),'plain')}<button class="plain" id="help" aria-label="${t('帮助','Help')}">${icon('help')}</button><button id="export" aria-label="${t('导出报告','Export report')}">${icon('save')}<span class="exportText">${t('导出报告','Export')}</span></button></div>
  </div></header>
  <main><div class="mobile"><button id="configure">${icon('config')}${t('参数','Setup')}</button><span id="brief" class="mono"></span></div>
    <div class="layout"><div id="mask"></div><aside id="side"></aside><div class="work" id="content"></div></div>
  </main><dialog id="modal"></dialog>`;
  controls();renderPage();
}
function controls(){
  $('brief').textContent=desc();
  $('side').innerHTML=`<div class="split"><div class="heading">${icon('config')}<h2>${t('链路配置','Link settings')}</h2></div><div class="inline"><button class="plain" id="reset" title="${t('重置','Reset')}" aria-label="Reset">${icon('reset')}</button>${tag('closeDrawer','close','','closeDrawer plain')}</div></div>
    <section class="field rule" id="mode"><label>${t('调制方式','Modulation')}</label><div class="switch mod">${choices('mode',R.modes.map(v=>[v,labelMode(v)]))}</div></section>
    <section class="field"><div class="split"><label for="snr">${t('信噪比','SNR')} E<sub>s</sub>/N<sub>0</sub></label><output id="snrOut">${cfg.snr} dB</output></div>
    <input type="range" min="-4" max="32" step="1" value="${cfg.snr}" id="snr" style="--pos:${(cfg.snr+4)*100/36}%"><div class="split small"><span>−4</span><span>14</span><span>32 dB</span></div></section>
    <section class="field rule"><label for="channel">${t('信道模型','Channel')}</label><select id="channel">${opts('channel',[
      ['AWGN',t('AWGN · 高斯白噪声','AWGN')],['Rayleigh',t('Rayleigh · 瑞利衰落','Rayleigh fading')],
      ['Rician',t('Rician · 莱斯衰落','Rician fading')],['Echo',t('双径回波 · OFDM','Two-path · OFDM')]])}</select></section>
    <section class="field" id="ofdm"><label>${t('传输波形','Waveform')}</label><div class="switch">${choices('ofdm',[[false,t('单载波','Single')],[true,'OFDM']])}</div></section>
    <section class="field" id="mimo"><label>${t('天线配置','Antennas')}</label><div class="switch">${choices('mimo',[[false,'1×1 SISO'],[true,'2×2 MIMO']])}</div></section>
    <section class="field"><label for="fec">${t('信道编码','Channel coding')}</label><select id="fec">${opts('fec',[[false,t('无编码','Uncoded')],[true,'Hamming (7,4)']])}</select></section>
    <div class="aside-end rule"><div class="note" id="explain">${channelInfo()}</div>
      <button id="apply" class="primary mobile">${t('查看实验','View experiment')}</button>
      <button id="guide">${icon('help')}${t('实验指南','Lab guide')}</button>
    </div>`;
}
function channelInfo(){
  if(cfg.channel==='Echo')return t('双径自动使用 SISO + OFDM。第二径延迟 5 个采样，循环前缀覆盖该延迟。','Echo requires SISO OFDM. The CP covers a 5-sample delay.');
  if(cfg.mimo)return t('双流空间复用，理想信道已知，ZF 检测。AWGN 下信道矩阵为单位阵。','Two streams with perfect CSI and ZF. AWGN uses the identity matrix.');
  if(cfg.channel!=='AWGN')return t('每 48 个数据符号切换一次信道，接收端使用理想信道均衡。','Block fading every 48 symbols with ideal CSI.');
  return cfg.ofdm?t('64 点 FFT，48 个有效子载波，16 点循环前缀。','64-point FFT, 48 occupied tones and a 16-sample prefix.'):t('矩形脉冲成形，每符号 4 个采样，接收端匹配滤波。','Rectangular pulses with four samples per symbol and matched filtering.');
}
function step(){
  frame=R.frame(cfg,184210+serial);
  psd=R.spectrum(frame.waveform);
  // Four independent short-time spectra per frame, most recent slice at top.
  const wave=frame.waveform;
  if(historyRows.length===0){
    for(let i=0;i<=wave.length-256;i+=128)historyRows.unshift(R.spectrum(wave.subarray(i,i+256),128));
  }else{
    for(let i=4;i>0;i--)historyRows.unshift(R.spectrum(wave.subarray(wave.length-i*256,wave.length-(i-1)*256),128));
  }
  historyRows.length=Math.min(historyRows.length,64);
}
function chain(){
  const parts=[['fec','bits',cfg.fec?'H(7,4)':t('比特流','Bits')],['mode','iq',cfg.mode],['ofdm','spectrum',cfg.ofdm?'OFDM':'SC'],['channel','radio',cfg.channel],['mimo','config',cfg.mimo?'2×2 ZF':'1×1 EQ'],['ber','ber','BER']];
  return `<div class="chain ${running?'run':''}">${parts.map(([key,ic,text])=>`<button data-block="${key}">${icon(ic)}${text}</button>`).join('<i class="wire"></i>')}</div>`;
}
function playbar(){
  return `<div class="bar"><div class="metrics">${[t('本帧误码率 BER','Frame BER'),t('均方根 EVM','RMS EVM'),t('误码 / 总比特','Errors / bits')].map((x,i)=>`<div class="metric"><label>${x}</label><div id="metric${i}" class="value">—</div></div>`).join('')}</div><div class="play" id="playbar"></div></div>`;
}
function updatePlay(){
  if(!$('playbar'))return;
  $('playbar').innerHTML=`<span class="live ${running?'':'off'}"><i></i>${running?'LIVE':'HOLD'}</span>${tag('play',running?'pause':'play',running?t('暂停','Pause'):t('运行','Run'),running?'state mainPlay':'primary mainPlay')}<button id="next" title="${t('单帧','Single frame')}" aria-label="Step">${icon('step')}</button><button id="again" title="${t('重放第 1 帧','Replay frame 1')}" aria-label="Replay">${icon('reset')}</button>`;
  document.querySelector('.chain')?.classList.toggle('run',running);
}
function graph(key){
  const title={spectrum:t('接收频谱','Spectrum'),iq:t('星座图','Constellation'),water:t('频谱瀑布图','Waterfall'),lab:eye?t('眼图','Eye'):t('时域波形','Waveform')}[key];
  const legendHtml={
    spectrum:'<span>PSD · dB / kHz</span>',
    iq:legend('var(--cyan)',t('接收','RX'))+legend('var(--orange)',t('理想','Ideal')),
    water:'<span>−36</span><span style="width:72px;height:7px;border-radius:4px;background:linear-gradient(90deg,#0c204f,#243e99,#1d9add,#34e1d0,#f5d764,#fc6f51)"></span><span>+7 dB</span>',
    lab:(eye?'2 T':legend('var(--cyan)','I')+legend('var(--sky)','Q')+'μs')+`<button id="eye" class="chip ${eye?'on':''}">${eye?t('波形','I/Q'):t('眼图','Eye')}</button>`
  }[key];
  return `<article class="box chart ${maxPlot===key?'max':''}" data-plot="${key}"><div class="caption"><h2 draggable="true" data-drag="${key}">${icon(key)}${title}</h2><div class="inline"><div class="legend">${legendHtml}</div><button class="plain" data-max="${key}" aria-label="${t('放大或还原','Toggle fullscreen')}">${icon(maxPlot===key?'close':'max')}</button></div></div><div class="plot"><canvas id="plot-${key}" aria-label="${title}"></canvas></div></article>`;
}
function lab(){
  return playbar()+chain()+`<div class="grid" id="grid">${order.map(graph).join('')}</div><div class="meta"><span id="frame"></span><span>Fs 2 MHz · RX₁ · ${cfg.ofdm?'FFT 64 / CP 16':'4 SPS'} · ${cfg.mimo?'2×2 ZF':'SISO'}</span></div>`;
}
function drawLab(){
  if(!$('metric0'))return;
  $('metric0').textContent=fmt(frame.ber);
  $('metric1').textContent=frame.evm.toFixed(2)+'%';
  $('metric2').textContent=num(frame.errors)+' / '+num(frame.bits);
  $('frame').textContent='FRAME '+String(serial+1).padStart(5,'0')+' · SEED '+frame.seed;
  Plots.psd($('plot-spectrum'),psd);Plots.iq($('plot-iq'),frame,cfg.mode);
  Plots.waterfall($('plot-water'),historyRows);Plots.scope($('plot-lab'),frame.waveform,eye);
}
const refName=()=>cfg.mode==='8-PSK'?t('AWGN 邻点近似','AWGN approximation'):t('AWGN 理论','AWGN theory');
function berPage(){
  return `<div class="stack">
    <article class="box copy"><div class="split wrap"><div><h2 class="title">${t('误码率扫描','BER sweep')}</h2><div class="text">${cfg.mode} · ${cfg.ofdm?'OFDM':'SC'} · ${cfg.channel} · ${cfg.mimo?'2×2':'1×1'} · ${cfg.fec?'H(7,4)':t('无编码','Uncoded')}</div></div>
    <div class="inline"><button id="csv" ${sweeps.length?'':'disabled'}>${icon('save')}CSV</button>${tag('sweep','play',t('开始扫描','Start sweep'),'primary')}</div></div>
    <div class="text">${t('0 至 32 dB，每隔 2 dB 模拟 12 帧。参考曲线固定为同调制、无编码、AWGN、单流。','0 to 32 dB, 12 frames per 2 dB step. Reference: uncoded SISO AWGN with the same modulation.')}</div></article>
    <article class="box"><div class="caption wrap"><h2>BER · E<sub>s</sub>/N<sub>0</sub> (dB)</h2><div class="legend">${legend('var(--cyan)',t('仿真','Sim.'))}${legend('var(--orange)',refName())}</div></div><div class="bigplot" style="position:relative;margin:0 10px 10px"><canvas id="curve"></canvas></div><div class="info" id="berNote"></div></article>
    <div class="box tablewrap"><table><thead><tr>${['dB',t('错误比特','Errors'),t('比特数','Bits'),'BER',refName()].map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody id="berBody"></tbody></table></div>
  </div>`;
}
function drawBer(){
  if(!$('curve'))return;
  Plots.ber($('curve'),sweeps,cfg.mode);
  $('sweep').textContent=sweeping?t('停止扫描','Stop'):sweeps.length?t('重新扫描','Run again'):t('开始扫描','Start sweep');
  $('csv').disabled=!sweeps.length;
  $('berNote').textContent=sweeps.length+' / 17   ·   '+t('空心三角表示零误码样本的近似 95% 上界 3/N，不作为实测 BER。衰落或编码导致误码相关时仅供参考。','Open triangles show 3/N for zero errors (approximate 95% bound for independent errors). Correlated errors limit this interpretation.');
  $('berBody').innerHTML=sweeps.map(d=>`<tr><td>${d.db}</td><td>${d.errors}</td><td>${num(d.bits)}</td><td class="cyan">${fmt(d.errors/d.bits)}</td><td>${fmt(d.ref)}</td></tr>`).join('');
}
async function sweep(){
  if(sweeping){sweepToken++;sweeping=false;drawBer();return;}
  const token=++sweepToken;
  sweeping=true;sweeps=[];drawBer();
  for(let db=0;db<=32;db+=2){
    let errors=0,bits=0;
    for(let k=0;k<12;k++){
      if(token!==sweepToken)return;
      const x=R.frame({...cfg,snr:db},321000+db*100+k);
      errors+=x.errors;bits+=x.bits;
      if(k%4===3)await new Promise(ok=>setTimeout(ok,1));
    }
    if(token!==sweepToken)return;
    sweeps.push({db,errors,bits,ref:R.theory(cfg.mode,db)});drawBer();
  }
  sweeping=false;drawBer();
}
function aiPage(){
  return `<div class="stack">
  <article class="box copy"><div class="split wrap"><div><h2 class="title">${t('自动调制识别','Modulation classifier')}</h2><div class="text">MLP · 24 × 24 × 6 · ${t('本机训练','Local training')}</div></div><div class="inline">${tag('sample','step',t('换一帧','New frame'))}${tag('train','ai',t('重新训练','Retrain'),'primary')}</div></div>
  <div class="text">${t('模型仅输入 768 个均衡后 IQ 符号提取的特征。训练 432 个窗口，另用 192 个独立窗口评估。数据为合成 AWGN，范围 8 至 32 dB。','Features use only 768 equalized IQ symbols. 432 synthetic AWGN windows for training, 192 independent windows for evaluation, 8–32 dB.')}</div></article>
  <div class="two">
    <div class="box copy"><h2>${t('当前帧预测','Frame prediction')}</h2><div id="prediction" class="aiPrediction">—</div><div class="meter" id="scores"></div><div id="truth" class="note"></div></div>
    <div class="box copy"><div class="split"><h2>${t('验证准确率','Validation accuracy')}</h2><span class="cyan mono" id="acc">—</span></div>
      <div class="aiChart" style="position:relative"><canvas id="loss"></canvas></div><div class="meta" id="trainInfo"></div><div class="text">${t('这是受控仿真。低信噪比、深衰落及真实射频失真可能降低识别率。分数未经概率校准。','Controlled simulation only. Fading, low SNR and real RF impairments may reduce accuracy. Scores are uncalibrated.')}</div></div>
  </div>
  <div class="box copy"><h2>${t('混淆矩阵','Confusion matrix')}</h2><div class="text">${t('行是真实类别，列是预测类别。每行 32 个样本，Q16、Q64、Q256 表示对应阶数的 QAM。','Rows: true. Columns: predicted. 32 samples per row. Q16, Q64 and Q256 denote QAM orders.')}</div><div class="matrix" id="matrix"></div></div></div>`;
}
function drawAi(){
  if(!$('loss'))return;
  const e=epochs[epochs.length-1];
  $('train').disabled=training;$('train').textContent=training?t('训练中…','Training…'):t('重新训练','Retrain');
  if(!e)return;
  const scores=model.predict(frame.rx),best=scores.indexOf(Math.max(...scores));
  $('prediction').textContent=R.modes[best]+' · '+(100*scores[best]).toFixed(1)+'%';
  $('scores').innerHTML=scores.map((p,i)=>`<div class="prob"><span>${R.modes[i]}</span><div class="track"><b style="width:${p*100}%;background:var(${i===best?'--cyan':'--sky'})"></b></div><span>${(100*p).toFixed(1)}%</span></div>`).join('');
  $('truth').textContent=t('实际发射  ','Transmit: ')+desc()+' · '+frame.seed;
  $('trainInfo').textContent='Epoch '+e.epoch+'/24  ·  Loss '+e.loss.toFixed(3)+'  ·  Seed '+aiSeed;
  $('acc').textContent=(100*e.accuracy).toFixed(1)+'% ('+e.hits+'/'+e.total+')';
  Plots.learning($('loss'),epochs);
  const names=['BPSK','QPSK','8PSK','Q16','Q64','Q256'];
  $('matrix').innerHTML='<span></span>'+names.map(x=>`<span>${x}</span>`).join('')+e.matrix.map((row,i)=>`<span>${names[i]}</span>`+row.map((v,j)=>`<b style="background:rgba(${i===j?'50,210,184':'247,152,95'},${.046+v/52})">${v}</b>`).join('')).join('');
}
async function train(){
  if(training)return;
  training=true;epochs=[];drawAi();
  await new Promise(ok=>setTimeout(ok,40));
  model=Learn.create({seed:aiSeed});
  for(let i=0;i<24;i++){
    epochs.push(model.step());drawAi();
    await new Promise(ok=>setTimeout(ok,22));
  }
  training=false;drawAi();
}
function draw(){
  if(page==='lab')drawLab();else if(page==='ber')drawBer();else drawAi();
}
function renderPage(){
  $('content').innerHTML=page==='lab'?lab():page==='ber'?berPage():aiPage();
  updatePlay();draw();
  if(page==='ai'&&!model&&!training)train();
  if(page==='ber'&&!sweeps.length&&!sweeping)sweep();
}
function resetFrame(){
  serial=0;historyRows=[];step();
}
function changed(rebuild=true){
  sweepToken++;sweeps=[];sweeping=false;
  if(cfg.ofdm)eye=false;
  resetFrame();
  if(rebuild){controls();renderPage();}
  else{
    $('brief').textContent=desc();$('snrOut').textContent=cfg.snr+' dB';
    $('snr').style.setProperty('--pos',((cfg.snr+4)*100/36)+'%');
    draw();
  }
}
function setCfg(key,value){
  if(value==='false'||value==='true')value=value==='true';
  cfg[key]=value;
  if(key==='channel'&&value==='Echo'){cfg.ofdm=true;cfg.mimo=false;}
  if(cfg.channel==='Echo'&&(!cfg.ofdm||cfg.mimo))cfg.channel='AWGN';
  changed();
}
function refresh(){
  if(!document.hidden&&page==='lab'&&running&&!$('modal').open){
    serial++;step();drawLab();
  }
}
function dialog(title,body){
  $('modal').innerHTML=`<div class="split"><h2 class="title">${title}</h2>${tag('close','close','','plain')}</div><div class="copy">${body}</div>`;
  $('modal').showModal();
}
function help(){
  dialog(t('实验指南','Lab guide'),`<h2>${t('同样的噪声，不同的误码','Same noise, different errors')}</h2>
    <p class="text">${t('选择 AWGN、无编码、1×1，固定 12 dB，依次尝试 QPSK、16-QAM 和 64-QAM。星座点间距越小，相同的噪声就越容易让符号落入相邻判决区。','At 12 dB uncoded SISO AWGN, compare QPSK, 16-QAM and 64-QAM. Smaller point spacing makes decision errors more likely.')}</p>
    <div class="info">${t('横轴信噪比是每数据符号能量 Es/N₀，不是 Eb/N₀。误码率按译码后的信息比特计。理想同步及信道已知，采样率 2 MHz。','SNR = Es/N₀ per data symbol, not Eb/N₀. BER counts decoded information bits. Perfect synchronization and CSI. Fs = 2 MHz.')}</div>
    <p class="text">${t('频谱横轴为 kHz，纵轴为相对功率 dB。瀑布图最新切片在上，每行是 128 点短时频谱。时域图横轴为 μs，单载波眼图显示两个符号周期。星座图只显示 ±1.75 范围；统计包含全部样本。','Spectrum: kHz and relative dB. Waterfall: newest 128-sample slice at the top. Scope: μs. Single-carrier eye: two periods. Constellation shows ±1.75, metrics include every point.')}</p>
    <p class="text">${t('点链路模块可修改设置。桌面端可拖动图表标题交换位置，或把左侧调制、波形与天线选项拖入对应模块。空格暂停，N 单步，Esc 退出放大。','Click a block to edit. Drag chart titles to reorder. Drop a modulation, waveform or antenna choice onto its matching block. Space pauses, N steps, Esc exits zoom.')}</p>
    <button id="preset" class="primary">${t('载入 12 dB 对比实验','Load 12 dB comparison')}</button>`);
}
function download(filename,type,content){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.download=filename;a.href=url;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function csv(){
  const lines=['EsN0_dB,errors,bits,BER,AWGN_reference,modulation,waveform,channel,streams,code'];
  for(const p of sweeps)lines.push([p.db,p.errors,p.bits,p.errors/p.bits,p.ref,cfg.mode,cfg.ofdm?'OFDM':'SC',cfg.channel,cfg.mimo?2:1,cfg.fec?'Hamming74':'none'].join(','));
  download('WaveForge-BER.csv','text/csv;charset=utf-8',lines.join('\r\n'));
}
function iqcsv(){
  const rows=['tx_i,tx_q,rx_i,rx_q'];
  for(let i=0;i<frame.rx.length;i+=2)rows.push([frame.tx[i],frame.tx[i+1],frame.rx[i],frame.rx[i+1]].join(','));
  download('WaveForge-IQ-'+frame.seed+'.csv','text/csv;charset=utf-8',rows.join('\r\n'));
}
function fig(title,drawFn){
  const c=document.createElement('canvas');
  Object.assign(c.style,{position:'fixed',left:'-900px',width:'620px',height:'310px'});
  document.body.append(c);drawFn(c);
  const ctx=c.getContext('2d');ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#101a28';ctx.fillRect(0,0,620,310);
  const img=c.toDataURL();c.remove();return `<figure><b>${title}</b><img src="${img}"></figure>`;
}
function report(){
  let content=`<!doctype html><html lang="${en?'en':'zh-CN'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WaveForge Studio · ${frame.seed}</title>
    <style>body{max-width:940px;margin:auto;padding:4%;font:16px/1.65 system-ui;color:#14283c}h1{color:#146762}figure{margin:18px 0;break-inside:avoid}img{display:block;width:100%;max-width:690px;border-radius:10px;margin-top:6px}td,th{padding:4px 12px;border-bottom:1px solid #bbb}table{border-collapse:collapse}pre{white-space:pre-wrap}</style>
    <h1>WaveForge Studio · ${t('实验报告','Lab report')}</h1><p>v0.1.0 · ${new Date().toISOString()} · Seed ${frame.seed}</p>
    <h2>${desc()} · ${cfg.mimo?'2×2 ZF':'1×1'} · ${cfg.fec?'Hamming (7,4)':t('无编码','Uncoded')}</h2>
    <p>Fs = 2 MHz · Es/N₀ = ${cfg.snr} dB · ${channelInfo()}</p>
    <p>BER = ${frame.errors} / ${frame.bits} = ${fmt(frame.ber)} · RMS EVM = ${frame.evm.toFixed(3)}%</p>
    <p>${t('理想同步与信道已知。单帧零误码并不保证链路无差错。频谱为相对功率，星座图取均衡后符号。','Perfect sync and CSI. A zero-error frame cannot guarantee an error-free link. Relative spectrum and equalized symbols.')}</p>`;
  content+=fig(t('接收频谱','Spectrum')+' · dB / kHz',c=>Plots.psd(c,psd));
  content+=fig(t('星座图','Constellation'),c=>Plots.iq(c,frame,cfg.mode));
  content+=fig(t('时域波形','Waveform')+' · μs',c=>Plots.scope(c,frame.waveform,false));
  if(sweeps.length){
    content+=fig('BER · '+refName(),c=>Plots.ber(c,sweeps,cfg.mode));
    content+=`<p>${t('每点 12 帧，三角标记为 3/N 参考上界。','12 frames per point, triangles mark 3/N.')}</p><table><tr><th>dB</th><th>Errors</th><th>Bits</th><th>BER</th><th>AWGN</th></tr>${sweeps.map(d=>`<tr><td>${d.db}</td><td>${d.errors}</td><td>${d.bits}</td><td>${fmt(d.errors/d.bits)}</td><td>${fmt(d.ref)}</td></tr>`).join('')}</table>`;
  }
  if(model&&epochs.length){
    const e=epochs[epochs.length-1],scores=model.predict(frame.rx);
    content+=`<h2>MLP · ${R.modes[scores.indexOf(Math.max(...scores))]}</h2><p>Seed ${aiSeed} · Epoch ${e.epoch} · AWGN 8–32 dB · ${t('独立验证集','Validation')} ${e.hits}/${e.total}</p><pre>${R.modes.join('  ')}\n${e.matrix.map(r=>r.join('  ')).join('\n')}</pre>`;
  }
  content+='<pre>'+JSON.stringify(cfg,null,2)+'</pre></html>';
  download('WaveForge-'+frame.seed+'.html','text/html;charset=utf-8',content);
}
function exportsDialog(){
  dialog(t('导出实验','Export experiment'),`<p class="text">${desc()} · Seed ${frame.seed}</p>
    <button class="primary" id="report">${t('保存图文实验报告 · HTML','Save illustrated report · HTML')}</button>
    <button id="iqcsv">${t('发送与接收 IQ 样本 · CSV','TX / RX IQ samples · CSV')}</button>
    <button id="bercsv" ${sweeps.length?'':'disabled'}>${t('误码率扫描 · CSV','BER sweep · CSV')}</button>
    <p class="note">${t('报告包含当前帧和已完成的分析。打开报告后可打印为 PDF。','Reports include the current frame and available analyses. Open and print the HTML file to save a PDF.')}</p>`);
}
const drawer=show=>document.body.classList.toggle('drawer',show);
function switchPage(key){page=key;maxPlot='';drawer(false);shell();}
function togglePlot(key){
  maxPlot=maxPlot===key?'':key;
  $('grid').innerHTML=order.map(graph).join('');draw();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button,#mask');if(!b)return;
  const d=b.dataset;
  if(d.page){switchPage(d.page);return;}
  if(d.key){setCfg(d.key,d.value);return;}
  if(d.max){togglePlot(d.max);return;}
  if(d.block){
    if(d.block==='ber'){switchPage('ber');return;}
    const field=$(d.block);
    const input=field.matches('select')?field:field.querySelector('button.on');
    input?.focus();return;
  }
  switch(b.id){
    case 'configure': drawer(true);break;
    case 'mask':case 'apply':case 'closeDrawer':drawer(false);break;
    case 'lang':en=!en;shell();break;
    case 'help':case 'guide':help();break;
    case 'close':$('modal').close();break;
    case 'preset':cfg={...initial,mode:'QPSK',snr:12};eye=false;page='lab';drawer(false);changed();shell();break;
    case 'reset':cfg={...initial};eye=false;changed();break;
    case 'play':running=!running;updatePlay();break;
    case 'next':case 'sample':running=false;serial++;step();updatePlay();draw();break;
    case 'again':running=false;resetFrame();updatePlay();draw();break;
    case 'eye':
      if(cfg.ofdm){cfg.ofdm=false;if(cfg.channel==='Echo')cfg.channel='AWGN';eye=true;changed();}
      else{eye=!eye;renderPage();}
      break;
    case 'sweep':sweep();break;
    case 'train':if(!training){aiSeed++;train();}break;
    case 'export':exportsDialog();break;
    case 'report':report();$('modal').close();break;
    case 'iqcsv':iqcsv();$('modal').close();break;
    case 'csv':case 'bercsv':csv();$('modal').close();break;
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='snr'){cfg.snr=Number(e.target.value);changed(false);}
});
document.addEventListener('change',e=>{
  if(['channel','fec'].includes(e.target.id))setCfg(e.target.id,e.target.value);
  if(e.target.id==='snr'&&page==='ber'&&!sweeping)sweep();
});
document.addEventListener('keydown',e=>{
  if($('modal').open)return;
  if(e.key==='Escape'){drawer(false);if(maxPlot)togglePlot(maxPlot);return;}
  if(page!=='lab'||e.target.matches('input,select,button'))return;
  if(e.code==='Space'){e.preventDefault();$('play').click();}
  if(e.code==='KeyN')$('next').click();
});
document.addEventListener('dragstart',e=>{
  const src=e.target.closest('[draggable=true]');if(!src)return;
  drag=src.dataset.drag?{plot:src.dataset.drag}:{key:src.dataset.key,value:src.dataset.value};
  e.dataTransfer.setData('text/plain',drag.plot||drag.value);
});
document.addEventListener('dragover',e=>{
  const dst=e.target.closest('[data-block],[data-plot]');
  if(dst&&drag&&(drag.plot&&dst.dataset.plot||drag.key&&dst.dataset.block===drag.key)){
    e.preventDefault();dst.classList.add('target');
  }
});
document.addEventListener('dragleave',e=>e.target.closest('.target')?.classList.remove('target'));
document.addEventListener('dragend',()=>{drag=null;document.querySelectorAll('.target').forEach(x=>x.classList.remove('target'));});
document.addEventListener('drop',e=>{
  const dst=e.target.closest('[data-plot],[data-block]');if(!dst||!drag)return;
  e.preventDefault();
  if(drag.plot&&dst.dataset.plot){
    const a=order.indexOf(drag.plot),b=order.indexOf(dst.dataset.plot);
    [order[a],order[b]]=[order[b],order[a]];renderPage();
  }else if(drag.key&&drag.key===dst.dataset.block)setCfg(drag.key,drag.value);
  drag=null;
});
window.addEventListener('resize',()=>requestAnimationFrame(draw));
resetFrame();shell();
setInterval(refresh,225);
window.waveForgeReady=true;

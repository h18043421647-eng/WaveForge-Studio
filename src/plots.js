const Plots=(()=>{
'use strict';
const cyan='#4de3d2',blue='#78acff',amber='#ffc37f',muted='#98aec7',grid='#243448';
function surface(c){
  const w=c.clientWidth,h=c.clientHeight;
  if(!w||!h)return null;
  const d=Math.min(devicePixelRatio||1,2),g=c.getContext('2d');
  if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){
    c.width=Math.round(w*d);c.height=Math.round(h*d);
  }
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);g.font='12px Consolas,monospace';g.textBaseline='middle';
  return {g,w,h};
}
function segment(g,x,y,a,b,color,width=1){
  g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
function label(g,txt,x,y,align='center',color=muted){
  g.textAlign=align;g.fillStyle=color;g.fillText(txt,x,y);
}
function axes(surface,xt,yt,{left=38,right=14,top=13,bottom=27}={}){
  const {g,w,h}=surface,W=w-left-right,H=h-top-bottom;
  const x=k=>left+k*W,y=k=>top+(1-k)*H;
  for(const [p,t] of xt){segment(g,x(p),y(0),x(p),y(1),grid);label(g,t,x(p),y(0)+16);}
  for(const [p,t] of yt){segment(g,x(0),y(p),x(1),y(p),grid);label(g,t,x(0)-8,y(p),'right');}
  return {x,y,W,H};
}
const ticks=(n,fn)=>Array.from({length:n+1},(_,j)=>[j/n,fn(j/n)]);
function trace(g,xy,n,color,width=1.6,base=null){
  g.beginPath();
  for(let j=0;j<n;j++){const [a,b]=xy(j);j?g.lineTo(a,b):g.moveTo(a,b);}
  g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.stroke();
  if(base!==null){
    g.lineTo(xy(n-1)[0],base);g.lineTo(xy(0)[0],base);g.closePath();
    const fill=g.createLinearGradient(0,0,0,base);fill.addColorStop(0,color+'50');fill.addColorStop(1,color+'02');g.fillStyle=fill;g.fill();
  }
}
function freqTicks(){return ticks(4,p=>Math.round(2000*p-1000));}
function psd(canvas,data){
  const s=surface(canvas);if(!s)return;
  const {g}=s;
  const {x,y}=axes(s,freqTicks(),ticks(5,p=>Math.round(-40+50*p)),{right:21});
  const clipped=v=>Radio.clamp((v+40)/50,0,1);
  trace(g,i=>[x(i/data.length),y(clipped(data[i]))],data.length,cyan,1.65,y(0));
  const max=Math.max(...data),px=x(data.indexOf(max)/data.length),py=y(clipped(max));
  g.fillStyle=amber;g.beginPath();g.arc(px,py,3,0,7);g.fill();
}
function iq(canvas,frame,mode){
  const s=surface(canvas);if(!s)return;
  const {g,w,h}=s,range=1.75, cx=w/2+4,cy=h/2-4;
  const scale=Math.min((w-46)/2,(h-17)/2)/range;
  const x=v=>cx+v*scale,y=v=>cy-v*scale;
  for(let i=-3;i<=3;i++){
    const k=i/2, color=i===0?'#435c75':grid;
    segment(g,x(k),y(-range),x(k),y(range),color);
    segment(g,x(-range),y(k),x(range),y(k),color);
    if(i%2===0){label(g,k,x(k),y(-range)+1);if(i)label(g,k,x(-range)-5,y(k),'right');}
  }
  label(g,'I',x(range)+9,cy);label(g,'Q',x(0)+13,y(range)+6);
  g.save();g.globalCompositeOperation='lighter';
  const v=frame.rx;
  for(let j=0;j<v.length;j+=2){
    const xx=v[j],yy=v[j+1];
    if(Math.abs(xx)>range||Math.abs(yy)>range)continue;
    g.fillStyle='#0d554e';g.fillRect(x(xx)-1.1,y(yy)-1.1,2.2,2.2);
    g.fillStyle='#03100f';g.fillRect(x(xx)-2.1,y(yy)-2.1,4.2,4.2);
  }
  g.restore();
  const ref=Radio.modem[mode].points,r=ref.length>128?2.4:4;
  for(let j=0;j<ref.length;j+=2){
    const a=x(ref[j]),b=y(ref[j+1]);
    segment(g,a-r,b,a+r,b,amber,1.5);segment(g,a,b-r,a,b+r,amber,1.5);
  }
}
const lut=Array.from({length:256},(_,i)=>{
  const stops=[[6,12,30],[14,28,70],[36,62,153],[29,154,221],[52,225,208],[245,215,100],[252,111,81]];
  const f=i/255*(stops.length-1), k=Math.min(stops.length-2,Math.floor(f));
  return stops[k].map((v,j)=>Math.round(v+(stops[k+1][j]-v)*(f-k)));
});
function waterfall(canvas,history){
  const s=surface(canvas);if(!s||!history.length)return;
  const {g}=s;
  const {x,y,W,H}=axes(s,freqTicks(),ticks(4,p=>-Math.round((1-p)*(history.length-1))),{right:21});
  const t=document.createElement('canvas'),w=t.width=history[0].length,h=t.height=history.length;
  const ctx=t.getContext('2d'),im=ctx.createImageData(w,h);
  history.forEach((s,j)=>s.forEach((v,i)=>{
    const color=lut[Math.floor(Radio.clamp((v+36)/43,0,1)*255)],idx=(j*w+i)*4;
    im.data[idx]=color[0];im.data[idx+1]=color[1];im.data[idx+2]=color[2];im.data[idx+3]=255;
  }));
  ctx.putImageData(im,0,0);g.drawImage(t,x(0),y(1),W,H);
}
function scope(canvas,wave,eye){
  const s=surface(canvas);if(!s)return;
  const {g}=s;
  const {x,y}=axes(s,ticks(4,p=>eye?p*2:p*64),ticks(4,p=>p*4-2));
  const norm=v=>y(Radio.clamp(.5+v/4,0,1));
  if(eye){
    g.globalAlpha=.12;
    for(let j=0;j<96;j++){
      trace(g,i=>{
        let v=0;
        for(let m=0;m<4;m++)v+=wave[(j*4+i+4-m)*2]*.5;
        return [x(i/8),norm(v)];
      },9,cyan,1.3);
    }
    g.globalAlpha=1;
  }else{
    for(const b of [1,0])trace(g,i=>[x(i/128),norm(wave[2*i+b])],129,b?blue:cyan,1.5);
  }
}
function ber(canvas,data,mode){
  const s=surface(canvas);if(!s)return;
  const {g}=s;
  const {x,y}=axes(s,ticks(8,p=>p*32),ticks(6,p=>'1e'+Math.round(6*p-6)),{left:49,right:21});
  const log=v=>y(Radio.clamp(1+Math.log10(Math.max(1e-12,v))/6,0,1));
  g.setLineDash([6,4]);
  let i=0;while(i<129&&Radio.theory(mode,i/4)>=1e-6)i++;
  trace(g,j=>[x(j/128),log(Radio.theory(mode,j/4))],i,amber,1.8);
  g.setLineDash([]);
  let last=null;
  for(const p of data){
    const a=x(p.db/32),b=log(p.errors?p.errors/p.bits:3/p.bits);
    if(p.errors&&last)segment(g,last[0],last[1],a,b,cyan,2);
    g.beginPath();g.strokeStyle=cyan;g.fillStyle=cyan;
    if(p.errors){g.arc(a,b,3.7,0,7);g.fill();last=[a,b];}
    else{g.moveTo(a-4,b-3);g.lineTo(a+4,b-3);g.lineTo(a,b+4);g.closePath();g.stroke();last=null;}
  }
}
function learning(canvas,history){
  const s=surface(canvas);if(!s)return;
  const {g}=s;
  const {x,y}=axes(s,ticks(4,p=>p*24),ticks(4,p=>p*25+'%'),{left:49});
  if(history.length)trace(g,i=>[x(history[i].epoch/24),y(history[i].accuracy)],history.length,cyan,2,y(0));
}
return {psd,iq,scope,waterfall,ber,learning};
})();

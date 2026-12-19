/* WaveForge Studio • complex samples are interleaved [I0,Q0,I1,Q1,...]. */
const Radio = (() => {
'use strict';
const {PI,cos,sin,sqrt,log,abs,exp}=Math, TAU=2*PI, F=Float64Array;
const modes=['BPSK','QPSK','8-PSK','16-QAM','64-QAM','256-QAM'];
const bits=[1,2,3,4,6,8], channels=['AWGN','Rayleigh','Rician','Echo'];
function random(seed) {
  let s=seed>>>0;
  return () => {
    s=(s+0x6D2B79F5)>>>0;
    let x=Math.imul(s^(s>>>15),s|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}
function gaussian(rng) {
  let spare=null;
  return () => {
    if(spare!==null){const z=spare;spare=null;return z;}
    const r=sqrt(-2*log(1-rng())), a=TAU*rng();
    spare=r*sin(a);
    return r*cos(a);
  };
}
function gray(i){return i^(i>>1);}
function clamp(x,min,max){return Math.max(min,Math.min(max,x));}
function buildConstellation(mode){
  const k=bits[modes.indexOf(mode)], M=2**k, axis=sqrt(M);
  if(!k)throw Error('Unknown modulation');
  const scale=sqrt(2*(M-1)/3), points=new F(2*M);
  for(let j=0;j<M;j++){
    if(k===1)points[2*j]=2*j-1;
    else if(k===3){
      const i=gray(j);
      points[2*i]=cos(j*TAU/M); points[2*i+1]=sin(j*TAU/M);
    }else{
      const x=j%axis, y=Math.floor(j/axis), i=gray(y)*axis+gray(x);
      points[2*i]=(2*x+1-axis)/scale;points[2*i+1]=(2*y+1-axis)/scale;
    }
  }
  function decide(i,q){
    if(k===1)return i>0?1:0;
    if(k===3)return gray((Math.round(Math.atan2(q,i)*M/TAU)+M)%M);
    const x=clamp(Math.round((i*scale+axis-1)/2),0,axis-1);
    const y=clamp(Math.round((q*scale+axis-1)/2),0,axis-1);
    return gray(y)*axis+gray(x);
  }
  return {points,k,M,decide};
}
const modem=Object.fromEntries(modes.map(m=>[m,buildConstellation(m)]));
function encode(data){
  const coded=new Uint8Array(data.length/4*7);
  for(let i=0,j=0;i<data.length;i+=4,j+=7){
    const a=data[i],b=data[i+1],c=data[i+2],d=data[i+3];
    coded[j]=a^b^d;coded[j+1]=a^c^d;coded[j+2]=a;
    coded[j+3]=b^c^d;coded[j+4]=b;coded[j+5]=c;coded[j+6]=d;
  }
  return coded;
}
function decode(code){
  const data=new Uint8Array(code.length/7*4);
  for(let j=0,i=0;j<code.length;j+=7,i+=4){
    let syndrome=0;
    for(let b=1;b<=7;b++)if(code[j+b-1])syndrome^=b;
    data[i]=code[j+2]^(syndrome===3);data[i+1]=code[j+4]^(syndrome===5);
    data[i+2]=code[j+5]^(syndrome===6);data[i+3]=code[j+6]^(syndrome===7);
  }
  return data;
}
// Radix-2 unitary FFT, same energy in the time and frequency domains.
function fft(a,inverse=false){
  const n=a.length/2;
  if(!n||(n&(n-1)))throw Error('FFT size must be a power of two');
  for(let i=1,j=0;i<n;i++){
    let b=n>>1;
    for(;j&b;b>>=1)j^=b;
    j^=b;
    if(i<j)for(let k=0;k<2;k++){
      const u=2*i+k,v=2*j+k,t=a[u];a[u]=a[v];a[v]=t;
    }
  }
  for(let len=2;len<=n;len*=2){
    const angle=(inverse?TAU:-TAU)/len,c=cos(angle),s=sin(angle);
    for(let i=0;i<n;i+=len){
      let x=1,y=0;
      for(let j=2*i;j<2*i+len;j+=2){
        const z=j+len,re=x*a[z]-y*a[z+1],im=y*a[z]+x*a[z+1];
        a[z]=a[j]-re;a[z+1]=a[j+1]-im;a[j]+=re;a[j+1]+=im;
        const xx=c*x-s*y;y=s*x+c*y;x=xx;
      }
    }
  }
  const norm=1/sqrt(n);
  for(let i=0;i<a.length;i++)a[i]*=norm;
  return a;
}
const bins=Array.from({length:48},(_,i)=>i<24?40+i:i-23);
function txBlock(symbols,start,ofdm){
  if(!ofdm){
    const tx=new F(384);
    for(let i=0;i<192;i++){const j=start+(i>>2)*2;tx[2*i]=symbols[j]/2;tx[2*i+1]=symbols[j+1]/2;}
    return tx;
  }
  const spec=new F(128);
  for(let m=0;m<48;m++){
    spec[bins[m]*2]=symbols[start+2*m];spec[bins[m]*2+1]=symbols[start+2*m+1];
  }
  fft(spec,true);
  const tx=new F(160);tx.set(spec.subarray(96));tx.set(spec,32);return tx;
}
function rxBlock(wave,ofdm){
  if(ofdm){
    const spec=fft(wave.slice(32)), z=new F(96);
    for(let m=0;m<48;m++){z[m*2]=spec[bins[m]*2];z[m*2+1]=spec[bins[m]*2+1];}
    return z;
  }
  const z=new F(96);
  for(let i=0;i<192;i++){z[2*(i>>2)]+=wave[2*i]/2;z[2*(i>>2)+1]+=wave[2*i+1]/2;}
  return z;
}
function gain(channel,normal,diagonal=true){
  if(channel==='AWGN'||channel==='Echo')return [diagonal?1:0,0];
  const K=channel==='Rician'?4:0;
  return [(diagonal?sqrt(K/(K+1)):0)+normal()/sqrt(2*(1+K)),normal()/sqrt(2*(1+K))];
}
function combine(y,x,h,delay=0){
  const [a,b]=h;
  for(let i=delay*2,j=0;i<y.length;i+=2,j+=2){
    y[i]+=x[j]*a-x[j+1]*b;y[i+1]+=x[j]*b+x[j+1]*a;
  }
}
function quotient([a,b],[c,d]){
  const g=Math.max(1e-20,c*c+d*d);
  return [(a*c+b*d)/g,(b*c-a*d)/g];
}
function product([a,b],[c,d]){return [a*c-b*d,b*c+a*d];}
function zf(H){
  if(H.length===1)return [[quotient([1,0],H[0][0])]];
  const [[a,b],[c,d]]=H, ad=product(a,d),bc=product(b,c);
  const det=[ad[0]-bc[0],ad[1]-bc[1]];
  return [[d,b.map(x=>-x)],[c.map(x=>-x),a]].map(r=>r.map(h=>quotient(h,det)));
}
const echoA=1/sqrt(1.36),echoB=.6*echoA;
const echoInv=bins.map(k=>quotient([1,0],[echoA+echoB*cos(-TAU*k*5/64),echoB*sin(-TAU*k*5/64)]));
function frame(cfg,seed,blocks=56){
  const {mode,channel,snr,ofdm,fec,mimo}=cfg;
  const mod=modem[mode],streams=mimo?2:1;
  if(!mod||!channels.includes(channel)||!Number.isFinite(snr))throw Error('Bad frame settings');
  if(channel==='Echo'&&(!ofdm||mimo))throw Error('Echo requires SISO OFDM');
  if(blocks%7||blocks<7)throw Error('Block count must be a positive multiple of seven');
  const rnd=random(seed),normal=gaussian(random(seed^0xc13fa9a9));
  const fade=gaussian(random(seed^0xa919f227));
  const N=blocks*48*streams, nbits=N*mod.k*(fec?4/7:1);
  const source=new Uint8Array(nbits);
  for(let i=0;i<source.length;i++)source[i]=rnd()<.5?0:1;
  const code=fec?encode(source):source, tx=new F(2*N), rx=new F(2*N);
  for(let i=0,j=0;i<N;i++){
    let word=0;
    for(let u=0;u<mod.k;u++)word=(word<<1)|code[j++];
    tx[2*i]=mod.points[word*2];tx[2*i+1]=mod.points[word*2+1];
  }
  const sigma=sqrt(.5*10**(-snr/10)), width=ofdm?160:384;
  const waveform=new F(blocks*width);
  for(let block=0;block<blocks;block++){
    const start=96*block*streams;
    const signals=Array.from({length:streams},(_,i)=>txBlock(tx,start+i*96,ofdm));
    const H=signals.map((_,r)=>signals.map((_,c)=>gain(channel,fade,r===c)));
    const observations=H.map((row,r)=>{
      const y=new F(width);
      if(channel==='Echo'){
        combine(y,signals[0],[echoA,0]);combine(y,signals[0],[echoB,0],5);
      }else row.forEach((h,i)=>combine(y,signals[i],h));
      for(let j=0;j<width;j++)y[j]+=normal()*sigma;
      if(r===0)waveform.set(y,block*width);
      return rxBlock(y,ofdm);
    });
    if(channel==='Echo'){
      for(let i=0;i<48;i++){
        const j=2*i,[a,b]=echoInv[i],x=observations[0][j],y=observations[0][j+1];
        rx[start+j]=x*a-y*b;rx[start+j+1]=x*b+y*a;
      }
    }else{
      zf(H).forEach((row,r)=>{
        const out=rx.subarray(start+r*96,start+(r+1)*96);
        row.forEach((h,i)=>combine(out,observations[i],h));
      });
    }
  }
  const hard=new Uint8Array(code.length);
  let errEnergy=0,energy=0;
  for(let j=0;j<rx.length;j++) {
    energy+=tx[j]**2;errEnergy+=(tx[j]-rx[j])**2;
  }
  for(let i=0;i<N;i++){
    let w=mod.decide(rx[2*i],rx[2*i+1]);
    for(let q=mod.k-1;q>=0;q--){hard[i*mod.k+q]=w&1;w>>=1;}
  }
  const data=fec?decode(hard):hard;
  let errors=0;
  for(let i=0;i<source.length;i++)errors+=source[i]^data[i];
  return {seed,tx,rx,waveform,errors,bits:source.length,ber:errors/source.length,evm:100*sqrt(errEnergy/energy)};
}
function q(x){
  const t=1/(1+.2316419*abs(x));
  const y=exp(-x*x/2)/sqrt(TAU)*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+1.330274429*t))));
  return x<0?1-y:y;
}
// Exact Gray-coded square-QAM BER by integrating each decision interval.
function theory(mode,snr){
  const v=10**(snr/10);
  if(mode==='BPSK')return q(sqrt(2*v));
  if(mode==='QPSK')return q(sqrt(v));
  if(mode==='8-PSK')return 2/3*q(sqrt(2*v)*sin(PI/8)); // nearest-neighbour approximation
  const L=sqrt(modem[mode].M),step=sqrt(3*v/(L*L-1));
  let total=0;
  for(let i=0;i<L;i++)for(let j=0;j<L;j++){
    if(i===j)continue;
    let word=gray(i)^gray(j),distance=0;
    while(word){distance+=word&1;word>>=1;}
    const d=abs(i-j);
    total+=distance*(q((2*d-1)*step)-((j===0||j===L-1)?0:q((2*d+1)*step)));
  }
  return clamp(total/(L*Math.log2(L)),0,1);
}
function spectrum(wave,n=256){
  const sum=new F(n),a=new F(2*n);
  const win=Array.from({length:n},(_,i)=>.5-.5*cos(TAU*i/n));
  const power=win.reduce((v,w)=>v+w*w,0)/n;
  let count=0;
  for(let j=0;j+2*n<=wave.length;j+=n){
    for(let i=0;i<n;i++){
      a[2*i]=win[i]*wave[j+2*i];a[2*i+1]=win[i]*wave[j+2*i+1];
    }
    fft(a);count++;
    for(let i=0;i<n;i++)sum[(i+n/2)%n]+=a[2*i]**2+a[2*i+1]**2;
  }
  return sum.map(x=>10*Math.log10(Math.max(1e-12,x/(Math.max(1,count)*power))));
}
return {modes,channels,modem,frame,encode,decode,fft,theory,spectrum,random,gaussian,clamp};
})();
if(typeof module!=='undefined')module.exports=Radio;

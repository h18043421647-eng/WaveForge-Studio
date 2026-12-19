/* Input is a window of equalized IQ. Neither SNR nor the transmitter label
   is provided to the feature extractor or the neural network. */
const Learn = (R => {
'use strict';
const F=Float64Array, C=R.modes.length, H=24, W=768;
function features(iq){
  const n=Math.min(iq.length/2,W);
  let energy=0;
  for(let i=0;i<2*n;i++)energy+=iq[i]*iq[i];
  const scale=Math.sqrt(n/Math.max(1e-12,energy));
  const f=new F(24);
  for(let j=0;j<n;j++){
    const x=iq[2*j]*scale,y=iq[2*j+1]*scale;
    const r=x*x+y*y,a=Math.atan2(y,x);
    f[0]+=Math.min(r*r,12);
    f[1]+=Math.abs(x); f[2]+=Math.abs(y);
    f[3]+=Math.cos(4*a); f[4]+=Math.cos(8*a);
    f[5+Math.min(13,Math.floor(Math.sqrt(r)*8))]++;
    // Characteristic function probes at candidate PAM grid spacings.
    for(let l=0;l<5;l++){
      const omega=[Math.PI,4.44288,9.93459,20.35985,40.96136][l];
      f[l+19]+=Math.cos(x*omega)+Math.cos(y*omega);
    }
  }
  return f.map(x=>x/n);
}
function dataset(count,seed,lo,hi){
  const rand=R.random(seed), normal=R.gaussian(rand), data=[];
  for(let label=0;label<C;label++){
    const {M,points}=R.modem[R.modes[label]];
    for(let i=0;i<count;i++){
      const snr=lo+(hi-lo)*rand(),noise=Math.sqrt(.5*10**(-snr/10)),iq=new F(2*W);
      for(let p=0;p<W;p++){
        const t=2*Math.floor(rand()*M);
        iq[2*p]=points[t]+noise*normal();iq[2*p+1]=points[t+1]+noise*normal();
      }
      data.push({label,x:features(iq)});
    }
  }
  return data;
}
function create({seed=108,lo=8,hi=32,count=72}={}){
  const rng=R.random(seed^123),train=dataset(count,seed,lo,hi),test=dataset(32,seed^0x9372b27a,lo,hi);
  const D=train[0].x.length, mean=new F(D),sd=new F(D);
  for(const {x} of train)for(let j=0;j<D;j++)mean[j]+=x[j]/train.length;
  for(const {x} of train)for(let j=0;j<D;j++)sd[j]+=(x[j]-mean[j])**2/train.length;
  function normalize(x){return x.map((v,j)=>R.clamp((v-mean[j])/Math.sqrt(sd[j]+1e-6),-6,6));}
  for(const d of train.concat(test))d.x=normalize(d.x);
  const init=n=>F.from({length:n},()=>.34*(rng()-.5));
  const A=init(D*H),B=init(H*C),a=new F(H),b=new F(C),h=new F(H);
  function forward(x){
    for(let i=0;i<H;i++){
      let z=a[i];
      for(let j=0;j<D;j++)z+=A[i*D+j]*x[j];
      h[i]=Math.tanh(z);
    }
    const p=b.slice();
    for(let k=0;k<C;k++)for(let i=0;i<H;i++)p[k]+=B[k*H+i]*h[i];
    let total=0;const max=Math.max(...p);
    for(let k=0;k<C;k++){p[k]=Math.exp(p[k]-max);total+=p[k];}
    return p.map(v=>v/total);
  }
  let epoch=0;
  function step(){
    const rate=.026/(1+epoch*.08);
    for(let i=train.length-1;i>0;i--){
      const j=Math.floor(rng()*(i+1));[train[i],train[j]]=[train[j],train[i]];
    }
    let loss=0;
    for(const {x,label} of train){
      const p=forward(x);loss-=Math.log(Math.max(1e-12,p[label]));p[label]-=1;
      for(let i=0;i<H;i++){
        let err=0;
        for(let k=0;k<C;k++){
          const t=k*H+i;err+=B[t]*p[k];B[t]-=rate*p[k]*h[i];
        }
        const grad=rate*err*(1-h[i]*h[i]);
        a[i]-=grad;
        for(let j=0;j<D;j++)A[i*D+j]-=grad*x[j];
      }
      for(let k=0;k<C;k++)b[k]-=rate*p[k];
    }
    epoch++;
    const matrix=Array.from({length:C},()=>Array(C).fill(0));
    let hits=0;
    for(const {x,label} of test){
      const p=forward(x),pred=p.indexOf(Math.max(...p));
      matrix[label][pred]++;if(label===pred)hits++;
    }
    return {epoch,loss:loss/train.length,accuracy:hits/test.length,hits,total:test.length,matrix};
  }
  return {step,predict:iq=>Array.from(forward(normalize(features(iq)))),trainCount:train.length,seed,lo,hi};
}
return {create,features,W};
})(typeof module!=='undefined'?require('./radio.js'):Radio);
if(typeof module!=='undefined')module.exports=Learn;

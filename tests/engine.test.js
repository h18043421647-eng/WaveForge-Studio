'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const R=require('../src/radio.js'), L=require('../src/learn.js');
const base={mode:'16-QAM',snr:15,channel:'AWGN',ofdm:true,mimo:false,fec:false};
for(const mode of R.modes)test(mode+' · unit energy, unique decisions and Gray neighbours',()=>{
  const {points:p,M,decide}=R.modem[mode];
  assert.ok(Math.abs(p.reduce((sum,x)=>sum+x*x,0)/M-1)<1e-12);
  for(let i=0;i<M;i++){
    assert.equal(decide(p[2*i],p[2*i+1]),i);
    const d=Array.from({length:M},(_,j)=>i===j?Infinity:Math.hypot(p[2*i]-p[2*j],p[2*i+1]-p[2*j+1]));
    const min=Math.min(...d);
    d.forEach((v,j)=>{if(v<min+1e-10)assert.equal(((i^j)&((i^j)-1)),0);});
  }
});
test('unitary FFT conserves energy and inverts',()=>{
  const a=Float64Array.from({length:128},(_,i)=>Math.sin(i*.33));
  const energy=x=>x.reduce((s,v)=>s+v*v,0);
  const b=R.fft(a.slice());assert.ok(Math.abs(energy(a)-energy(b))<1e-8);
  R.fft(b,true);assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-9));
});
test('spectral peak at complex +Fs/8',()=>{
  const x=new Float64Array(1024);
  for(let n=0;n<512;n++){x[2*n]=Math.cos(n*Math.PI/4);x[2*n+1]=Math.sin(n*Math.PI/4);}
  const spec=R.spectrum(x);assert.equal(spec.indexOf(Math.max(...spec)),160);
});
test('Hamming corrects every single-bit error for all messages',()=>{
  for(let n=0;n<16;n++)for(let i=0;i<7;i++){
    const bits=Uint8Array.from([n>>3,(n>>2)&1,(n>>1)&1,n&1]);
    const data=R.encode(bits);data[i]^=1;assert.deepEqual(R.decode(data),bits);
  }
});
test('all valid configurations round-trip at very high SNR',()=>{
  for(const mode of R.modes)for(const channel of R.channels)for(const mimo of [true,false])
    for(const ofdm of [true,false])for(const fec of [true,false]){
      if(channel==='Echo'&&(mimo||!ofdm))continue;
      const cfg={mode,channel,mimo,ofdm,fec,snr:180};
      const d=R.frame(cfg,436,7);
      assert.equal(d.errors,0,JSON.stringify(cfg));
      assert.equal(d.bits,48*7*R.modem[mode].k*(mimo?2:1)*(fec?4/7:1));
    }
});
test('non-OFDM echo explicitly rejected',()=>{
  assert.throws(()=>R.frame({...base,ofdm:false,channel:'Echo'},1));
});
test('same seed reproduces all received symbols and counts',()=>{
  const a=R.frame(base,249),b=R.frame(base,249),c=R.frame(base,250);
  assert.deepEqual(a,b);assert.notDeepEqual(a.rx,c.rx);
});
test('AWGN BPSK and QPSK at zero dB match known values',()=>{
  assert.ok(Math.abs(R.theory('BPSK',0)-0.07864960)<1e-6);
  assert.ok(Math.abs(R.theory('QPSK',0)-0.15865525)<1e-6);
});
for(const [i,mode] of R.modes.entries())test(mode+' · repeated AWGN frames versus reference BER',()=>{
  const db=[1,5,12,12,17,23][i];
  const ref=R.theory(mode,db);let n=0,e=0;
  for(let j=0;j<24;j++){
    const r=R.frame({...base,mode,snr:db,ofdm:j%2===0},56000+j);
    n+=r.bits;e+=r.errors;
  }
  console.log(mode,db,'dB',e,n,e/n,ref);
  assert.ok(Math.abs(e/n-ref)<6*Math.sqrt(ref*(1-ref)/n)+.00025);
});
test('EVM tracks Es/N0 on both waveforms',()=>{
  for(const ofdm of [true,false]){
    const r=R.frame({...base,snr:20,ofdm},42);
    assert.ok(Math.abs(r.evm-10)<.6);
  }
});
test('MLP learns from independent synthetic windows',()=>{
  const model=L.create(),a=model.step();let e=a;
  for(let i=1;i<24;i++)e=model.step();
  assert.ok(e.loss<a.loss);assert.ok(e.accuracy>.75);
  assert.equal(e.total,192);assert.equal(model.trainCount,432);
  e.matrix.forEach(row=>assert.equal(row.reduce((x,y)=>x+y,0),32));
  const r=R.frame({...base,mode:'QPSK',snr:22},19);
  const p=model.predict(r.rx);
  assert.ok(Math.abs(p.reduce((a,b)=>a+b,0)-1)<1e-9);
  assert.equal(p.indexOf(Math.max(...p)),1);
  console.log('Validation',e.hits,e.total);
});

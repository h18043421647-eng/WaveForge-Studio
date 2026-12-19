// Static site and Windows package use the same offline document.
const fs=require('node:fs');
const source=id=>fs.readFileSync('src/'+id,'utf8');
const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#090f18"><title>WaveForge Studio · 数字通信实验台</title>
<style>${source('style.css')}</style></head><body><div id="app"></div>
<script>${['radio.js','learn.js','plots.js','app.js'].map(source).join('\n')}</script></body></html>`;
fs.mkdirSync('out',{recursive:true});
fs.writeFileSync('out/WaveForge-Studio.html',html);
console.log('Offline bundle: '+Buffer.byteLength(html)+' bytes');

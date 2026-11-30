/** 用 CDP 精确模拟 390x844 手机视口截图（Edge headless 的 --window-size 有最小宽度限制） */
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import fs from 'node:fs';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9400 + Math.floor(Math.random() * 100);
const url = process.argv[2];
const out = process.argv[3];
const width = parseInt(process.argv[4] || '390', 10);
const height = parseInt(process.argv[5] || '844', 10);

const proc = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, '--no-first-run',
  'about:blank',
], { stdio: 'ignore' });

await new Promise(r => setTimeout(r, 1800));

let targets;
try {
  targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
} catch (e) {
  proc.kill();
  throw new Error(`CDP 启动失败: ${e.message}`);
}

const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });

let id = 0;
const pending = new Map();
ws.on('message', data => {
  const msg = JSON.parse(data.toString());
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
const send = (method, params = {}) => new Promise(resolve => {
  const n = ++id;
  pending.set(n, resolve);
  ws.send(JSON.stringify({ id: n, method, params }));
});

await send('Emulation.setDeviceMetricsOverride', {
  width, height, deviceScaleFactor: 1, mobile: true,
});
await send('Page.enable');
await send('Page.navigate', { url });
await new Promise(r => setTimeout(r, 3000));

const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
if (!shot?.result?.data) {
  console.log('CDP 截图响应:', JSON.stringify(shot).slice(0, 600));
  proc.kill();
  throw new Error('截图失败');
}
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log(`截图已保存 ${out} (${width}x${height})`);

ws.close();
proc.kill();

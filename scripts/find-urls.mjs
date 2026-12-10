import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

const dir = 'D:\\brokeross\\customers data';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.pdf'));

for (const file of files) {
  const filePath = path.join(dir, file);
  const data = fs.readFileSync(filePath);
  let idx = 0;
  const urls = new Set();
  while (true) {
    const streamIdx = data.indexOf(Buffer.from('stream'), idx);
    if (streamIdx === -1) break;
    let sStart = streamIdx + 6;
    while (sStart < data.length && (data[sStart] === 10 || data[sStart] === 13)) sStart++;
    const sEnd = data.indexOf(Buffer.from('endstream'), sStart);
    if (sEnd === -1) break;
    const chunk = data.subarray(sStart, sEnd);
    try {
      const dec = zlib.inflateSync(chunk).toString('utf8');
      const m = dec.match(/https?:\/\/[^\s\)\>\"\'\\]+/g);
      if (m) m.forEach(u => urls.add(u));
    } catch(e) {}
    idx = sEnd + 9;
  }
  console.log(`=== ${file} ===`);
  console.log(Array.from(urls).slice(0, 10));
}

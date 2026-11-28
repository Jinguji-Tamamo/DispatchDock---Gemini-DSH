import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const sizes = [16,20,24,32,40,48,64,128,256];
export const macSizes = [16,32,64,128,256,512,1024];
export function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, index) => {
    const at = 6 + index * 16;
    header[at] = header[at + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8); header.writeUInt32LE(offset, at + 12); offset += png.length;
  });
  return Buffer.concat([header, ...images.map(i => i.png)]);
}
export function icns(images) {
  const types = new Map([[16,'icp4'],[32,'icp5'],[64,'icp6'],[128,'ic07'],[256,'ic08'],[512,'ic09'],[1024,'ic10']]);
  const chunks = images.filter(image => types.has(image.size)).map(({ size, png }) => {
    const header = Buffer.alloc(8);
    header.write(types.get(size), 0, 4, 'ascii'); header.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([header, png]);
  });
  const header = Buffer.alloc(8); header.write('icns', 0, 4, 'ascii');
  header.writeUInt32BE(8 + chunks.reduce((sum, chunk) => sum + chunk.length, 0), 4);
  return Buffer.concat([header, ...chunks]);
}
export async function generateIcons() {
  const { app, BrowserWindow } = await import('electron');
  app.disableHardwareAcceleration();
  // 图标光栅化使用独立缓存，不使用日常应用目录。
  app.setPath('userData', path.resolve('build/icons/electron-cache'));
  await app.whenReady();
  const win = new BrowserWindow({ show: false, transparent: true, frame: false, webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try {
    const customPath = 'app/design/icons/app-icon.jpg';
    const hasCustom = await access(customPath).then(() => true, () => false);
    const customUrl = hasCustom ? 'data:image/jpeg;base64,' + (await readFile(customPath)).toString('base64') : null;
    const svg = hasCustom ? '' : await readFile('app/design/icons/app.svg', 'utf8');
    const images = [];
    await mkdir('build/icons', { recursive: true });
    await win.loadURL('data:text/html,<html><body></body></html>');
    for (const size of [...new Set([...sizes, ...macSizes])]) {
      const url = customUrl ?? ('data:image/svg+xml;base64,' + Buffer.from(size <= 20 ? svg.replace('stroke-width="2.2"', 'stroke-width="2.6"') : svg).toString('base64'));
      const encoded = await win.webContents.executeJavaScript(`(async()=>{
        const img=new Image();img.src=${JSON.stringify(url)};await img.decode();
        const canvas=document.createElement('canvas');canvas.width=canvas.height=${size};
        const ctx=canvas.getContext('2d');
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        if(${JSON.stringify(hasCustom)}){
          const r=${size}*0.225;
          ctx.beginPath();
          ctx.moveTo(r,0);ctx.arcTo(${size},0,${size},${size},r);ctx.arcTo(${size},${size},0,${size},r);ctx.arcTo(0,${size},0,0,r);ctx.arcTo(0,0,${size},0,r);ctx.closePath();
          ctx.clip();
          const side=Math.min(img.naturalWidth,img.naturalHeight);
          const sx=(img.naturalWidth-side)/2,sy=(img.naturalHeight-side)/2;
          ctx.drawImage(img,sx,sy,side,side,0,0,${size},${size});
        } else {
          ctx.drawImage(img,0,0,${size},${size});
        }
        return canvas.toDataURL('image/png').split(',')[1];
      })()`);
      const png = Buffer.from(encoded,'base64'); images.push({size,png});
      await writeFile(`build/icons/app-${size}.png`,png);
    }
    await writeFile('build/icons/app.ico',ico(images.filter(image => sizes.includes(image.size))));
    await writeFile('build/icons/app.icns',icns(images));
  } finally { win.destroy(); app.quit(); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) generateIcons().catch(error => { console.error(error); process.exit(1); });

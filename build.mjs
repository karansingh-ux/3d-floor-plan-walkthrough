import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const read = path => readFileSync(new URL(path, import.meta.url));
const text = path => read(path).toString('utf8');
const bundle = await build({
  entryPoints: [new URL('./web/app.ts', import.meta.url).pathname],
  bundle: true,
  minify: true,
  format: 'iife',
  write: false,
});
const app = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = text('./web/index.html')
  .replace('/* STYLE */', () => text('./web/style.css'))
  .replace('/* SCENE */', gzipSync(read('./assets/apartment.glb'), { level: 7 }).toString('base64'))
  .replace('/* LIGHTING */', read('./assets/day-web.exr').toString('base64'))
  .replace('/* NIGHT */', read('./assets/night-web.exr').toString('base64'))
  .replace('/* APP */', () => app);
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/Balcony Residence - Day and Night.html', import.meta.url), html);
console.log('Built dist/Balcony Residence - Day and Night.html');

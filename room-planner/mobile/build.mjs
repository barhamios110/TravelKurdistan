// Copies the website into the app and adds the phone-only part.
import { build } from 'esbuild'; import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
rmSync('www', { recursive: true, force: true }); mkdirSync('www'); for (const f of ['index.html', 'privacy.html', 'js', 'assets', 'vendor']) cpSync('../' + f, 'www/' + f, { recursive: true });
await build({ entryPoints: ['src/native.js'], bundle: true, format: 'iife', minify: true, outfile: 'www/native.js', target: 'es2022' });
const h = readFileSync('www/index.html', 'utf8'), tag = '<script type="importmap">'; if (!h.includes(tag)) throw new Error('index.html changed'); writeFileSync('www/index.html', h.replace(tag, '<script src="native.js"></script>' + tag)); console.log('www is ready');

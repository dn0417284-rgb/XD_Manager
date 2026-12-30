const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const app = process.argv[2];
if (!['storefront', 'admin-portal'].includes(app)) throw new Error('Unknown frontend');
process.chdir(path.resolve(__dirname, '..'));
const root = 'frontend/' + app;
const { rewrites } = require('../' + root + '/vercel.json');
const backend = new URL(rewrites.find(rule => rule.source === '/api/:path*').destination);
if (backend.protocol !== 'https:') throw new Error('Expected an HTTPS backend');
execFileSync(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'build', app,
  '--output-path=' + root + '/dist'], { stdio: 'inherit' });

// Keep refresh cookies same-origin via rewrites. Connect Socket.IO directly to Render.
const index = root + '/dist/browser/index.html';
const script = '<script>window.__XD_SOCKET_URL__=' + JSON.stringify(backend.origin) + '</script>';
fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace('</head>', script + '</head>'));

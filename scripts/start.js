'use strict';

const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const electronExe = path.join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronExe, [root], {
  cwd: root,
  env,
  stdio: 'inherit'
});

child.on('exit', code => process.exit(code ?? 0));
child.on('error', error => {
  console.error(error.stack || error.message);
  process.exit(1);
});

const { cpSync, mkdirSync, rmSync, statSync } = require('fs');
const { spawnSync } = require('child_process');
const path = require('path');

const desktopRoot = path.join(__dirname, '..');
const apiSrc = path.join(desktopRoot, '..', 'backend', 'estate-manager-api');
const stage = path.join(desktopRoot, 'build', 'api');
const nodeDir = path.join(desktopRoot, 'build', 'node');
const nodeExe = path.join(nodeDir, 'node.exe');
const nodeUrl = 'https://nodejs.org/dist/v20.19.0/win-x64/node.exe';
const postgresUrl = 'https://registry.npmjs.org/@embedded-postgres/windows-x64/-/windows-x64-16.16.0-beta.19.tgz';
const postgresDir = path.join(desktopRoot, 'node_modules', '@embedded-postgres', 'windows-x64');

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

console.log('Building the screens and the API...');
run('npm', ['run', 'build:web'], desktopRoot);
run('npm', ['run', 'build:api'], desktopRoot);

console.log('Installing the Windows API dependencies...');
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(path.join(apiSrc, 'package.json'), path.join(stage, 'package.json'));
cpSync(path.join(apiSrc, 'package-lock.json'), path.join(stage, 'package-lock.json'));
cpSync(path.join(apiSrc, 'prisma'), path.join(stage, 'prisma'), { recursive: true });
cpSync(path.join(apiSrc, 'dist'), path.join(stage, 'dist'), { recursive: true });
run('npm', ['ci', '--omit=dev'], stage);
run('npm', ['install', 'prisma@5.22.0', '--no-save', '--no-audit', '--no-fund'], stage);
run('npx', ['prisma', 'generate'], stage);

function ensureWindowsPostgres() {
  const marker = path.join(postgresDir, 'package.json');
  if (statSync(marker, { throwIfNoEntry: false })) return;
  console.log('Downloading the Windows Postgres binaries...');
  const tarPath = path.join(desktopRoot, 'build', 'windows-x64.tgz');
  mkdirSync(path.dirname(tarPath), { recursive: true });
  run('curl', ['-fL', '--retry', '3', '-o', tarPath, postgresUrl], desktopRoot);
  rmSync(postgresDir, { recursive: true, force: true });
  mkdirSync(postgresDir, { recursive: true });
  run('tar', ['-xzf', tarPath, '-C', postgresDir, '--strip-components=1'], desktopRoot);
}

ensureWindowsPostgres();

mkdirSync(nodeDir, { recursive: true });
if (!statSync(nodeExe, { throwIfNoEntry: false }) || statSync(nodeExe).size < 1000000) {
  console.log('Downloading the Windows Node runtime...');
  run('curl', ['-fL', '--retry', '3', '-o', nodeExe, nodeUrl], desktopRoot);
}

const size = statSync(nodeExe).size;
if (size < 1000000) {
  throw new Error(`Windows Node download looks incomplete (${size} bytes).`);
}
console.log(`Windows Node runtime ready (${Math.round(size / 1048576)} MB).`);

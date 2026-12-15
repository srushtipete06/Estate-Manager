const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { deployMigrations, hasCompanies } = require('../migrate.cjs');

const root = path.resolve(__dirname, '../..');
const apiRoot = path.join(root, 'backend/estate-manager-api');
const dataDir = path.join(root, 'desktop/build/migrate-recovery-test');
const port = 55434;
const databaseUrl = `postgresql://estate:estate@127.0.0.1:${port}/estate`;
const failedName = '20260217114202_add_material_unit_enum';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function prisma(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.join(apiRoot, 'node_modules/prisma/build/index.js'), ...args],
      {
        cwd: apiRoot,
        env: { ...process.env, DATABASE_URL: databaseUrl },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.on('error', () => {});
    child.on('exit', (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(output.trim() || `prisma exited ${code}`));
    });
  });
}

async function withClient(cluster, database, fn) {
  const client = cluster.getPgClient(database);
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function markMigrationFailed(cluster) {
  await withClient(cluster, 'estate', async (client) => {
    await client.query(
      `UPDATE "_prisma_migrations"
       SET "finished_at" = NULL, "rolled_back_at" = NULL, "logs" = 'simulated failure'
       WHERE "migration_name" = $1`,
      [failedName],
    );
  });
}

async function main() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  fs.rmSync(dataDir, { recursive: true, force: true });
  const cluster = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'estate',
    password: 'estate',
    port,
    persistent: true,
    authMethod: 'scram-sha-256',
    autoRehydrateSymlinks: true,
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
    onLog: () => {},
    onError: () => {},
  });

  await cluster.initialise();
  await cluster.start();
  try {
    await cluster.createDatabase('estate');
  } catch (err) {
    if (!/already exists/i.test(String(err.message || err))) throw err;
  }

  const deploy = () =>
    deployMigrations({
      nodeBin: process.execPath,
      apiRoot,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      cluster,
      log: (message) => console.log(message.split('\n')[0]),
    });

  await deploy();
  assert(!(await hasCompanies(cluster)), 'a fresh database should have no company');
  console.log('PASS fresh setup');

  await markMigrationFailed(cluster);
  let stuck = false;
  try {
    await prisma(['migrate', 'deploy']);
  } catch (err) {
    stuck = /P3009/.test(err.message) && err.message.includes(failedName);
  }
  assert(stuck, 'a failed migration record should block the next setup');
  console.log('PASS reproduced the stuck setup');

  await deploy();
  const applied = await withClient(cluster, 'estate', async (client) => {
    const result = await client.query(
      `SELECT COUNT(*)::int AS n FROM "_prisma_migrations" WHERE "finished_at" IS NOT NULL`,
    );
    return result.rows[0].n;
  });
  assert(applied === 28, `expected 28 finished migrations, got ${applied}`);
  console.log('PASS empty database recovered');

  await withClient(cluster, 'estate', (client) =>
    client.query(
      `INSERT INTO "Company" ("id", "name", "email") VALUES ('co-1', 'Kept Builders', 'kept@estate.test')`,
    ),
  );
  await markMigrationFailed(cluster);
  let preserved = false;
  try {
    await deploy();
  } catch (err) {
    preserved = /failed migration|P3009|P3018|already exists/i.test(err.message);
  }
  const stillThere = await withClient(cluster, 'estate', async (client) => {
    const result = await client.query(`SELECT "name" FROM "Company" WHERE "id" = 'co-1'`);
    return result.rows[0] && result.rows[0].name;
  });
  assert(preserved, 'a database that already has a company should not be rebuilt');
  assert(stillThere === 'Kept Builders', 'the existing company should still be there');
  console.log('PASS existing company was kept');

  await cluster.stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
}

main().catch(async (err) => {
  console.error(err);
  process.exit(1);
});

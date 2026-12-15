const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(command, args, {
      ...options,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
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
      else reject(new Error(output.trim() || `${path.basename(command)} exited ${code}`));
    });
  });
}

function failedMigrationName(message) {
  const quoted = message.match(/The `([^`]+)` migration/);
  if (quoted) return quoted[1];
  const named = message.match(/Migration name:\s*(\S+)/);
  return named ? named[1] : null;
}

function isStuckMigration(message) {
  return /P3009|P3018|failed migration/i.test(message);
}

async function withPgClient(cluster, database, fn) {
  const client = cluster.getPgClient(database);
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function hasCompanies(cluster) {
  try {
    return await withPgClient(cluster, 'estate', async (client) => {
      const result = await client.query('SELECT 1 FROM "Company" LIMIT 1');
      return result.rowCount > 0;
    });
  } catch {
    return false;
  }
}

async function resetEstateDatabase(cluster) {
  await withPgClient(cluster, 'postgres', async (client) => {
    await client.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = 'estate' AND pid <> pg_backend_pid()`,
    );
    await client.query('DROP DATABASE IF EXISTS "estate"');
    await client.query(CREATE_ESTATE_SQL);
  });
}

// Always UTF-8, whatever the Windows locale is. Postgres on Windows otherwise
// picks the code page (e.g. WIN1252), which cannot store emoji, the rupee sign
// or Indian-language text. The C locale works with UTF-8 in every cluster.
const CREATE_ESTATE_SQL =
  "CREATE DATABASE \"estate\" WITH TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'";

async function ensureEstateDatabase(cluster, log = () => {}) {
  const encoding = await withPgClient(cluster, 'postgres', async (client) => {
    const result = await client.query(
      "SELECT pg_encoding_to_char(encoding) AS enc FROM pg_database WHERE datname = 'estate'",
    );
    return result.rowCount ? result.rows[0].enc : null;
  });
  if (encoding === null) {
    await withPgClient(cluster, 'postgres', (client) => client.query(CREATE_ESTATE_SQL));
    return;
  }
  if (encoding === 'UTF8') return;
  if (await hasCompanies(cluster)) {
    log(`The local database uses ${encoding}, not UTF8; keeping it because it has data.`);
    return;
  }
  log(`Recreating the empty local database as UTF8 (it was ${encoding})`);
  await resetEstateDatabase(cluster);
}

async function deployMigrations({ nodeBin, apiRoot, env, cluster, log = () => {} }) {
  const prismaCli = path.join(apiRoot, 'node_modules', 'prisma', 'build', 'index.js');
  if (!fs.existsSync(prismaCli)) {
    throw new Error('Prisma CLI is missing from the local server.');
  }
  const options = { cwd: apiRoot, env };
  const deploy = () => run(nodeBin, [prismaCli, 'migrate', 'deploy'], options);

  try {
    await deploy();
    return;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!isStuckMigration(message)) throw err;
    log(message);

    const name = failedMigrationName(message);
    if (name) {
      log(`Retrying failed migration ${name}`);
      try {
        await run(nodeBin, [prismaCli, 'migrate', 'resolve', '--rolled-back', name], options);
        await deploy();
        return;
      } catch (retryErr) {
        const retryMessage = retryErr instanceof Error ? retryErr.message : String(retryErr);
        log(retryMessage);
        if (await hasCompanies(cluster)) throw retryErr;
      }
    } else if (await hasCompanies(cluster)) {
      throw err;
    }

    log('Resetting the empty local database after a failed setup');
    await resetEstateDatabase(cluster);
    await deploy();
  }
}

module.exports = {
  deployMigrations,
  ensureEstateDatabase,
  hasCompanies,
  failedMigrationName,
};

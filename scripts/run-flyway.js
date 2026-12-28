const { spawnSync } = require('child_process');
const path = require('path');

const [, , projectDir, flywayCmd, ...extraArgs] = process.argv;

if (!projectDir || !flywayCmd) {
  console.error(
    'Usage: node run-flyway.js <projectDir> <flywayCmd> [extraArgs...]',
  );
  process.exit(1);
}

const absoluteProjectDir = path.resolve(projectDir);
const sqlPath = path.join(absoluteProjectDir, 'flyway', 'sql');
const confPath = path.join(absoluteProjectDir, 'flyway', 'flyway.conf');

console.log(
  `Running Flyway command "${flywayCmd}" for project "${projectDir}"...`,
);
console.log(`SQL Directory: ${sqlPath}`);
console.log(`Config File:   ${confPath}`);

const envUrl = projectDir.includes('admin-database')
  ? process.env.GLOBAL_DATABASE_URL
  : process.env.DATABASE_URL;

const flywayOptions = [];

if (envUrl) {
  try {
    const parsed = new URL(envUrl);
    // Convert to JDBC connection URL. Use host.docker.internal to access host from docker container.
    const jdbcUrl = `jdbc:postgresql://host.docker.internal:${parsed.port || '5432'}${parsed.pathname}`;
    flywayOptions.push(`-url=${jdbcUrl}`);

    if (parsed.username) {
      flywayOptions.push(`-user=${parsed.username}`);
    }
    if (parsed.password) {
      flywayOptions.push(`-password=${parsed.password}`);
    }
    console.log(`Configuring Flyway connection dynamically: ${jdbcUrl}`);
  } catch (err) {
    console.warn(
      `Warning: Could not parse database URL "${envUrl}": ${err.message}`,
    );
  }
}

const args = [
  'run',
  '--rm',
  '-v',
  `${sqlPath}:/flyway/sql`,
  '-v',
  `${confPath}:/flyway/conf/flyway.conf`,
  'flyway/flyway:11-alpine',
  '-configFiles=/flyway/conf/flyway.conf',
  ...flywayOptions,
  flywayCmd,
  ...extraArgs,
];

console.log(`Executing: docker ${args.join(' ')}`);

const result = spawnSync('docker', args, {
  stdio: 'inherit',
});

process.exit(result.status ?? 0);

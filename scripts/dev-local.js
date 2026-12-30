// Lance le site en LOCAL, avec la base Docker (jamais la base de production Neon).
// Usage : npm run dev:local        (migrations + API + site)
//         npm run dev:local -- seed (ajoute en plus les données de démonstration)
const { spawn, spawnSync } = require('node:child_process');

const localDb = process.env.LOCAL_DB_NAME || 'ndao_voyage';
// Des variables vides : le fichier .env ne les remplace pas, donc l'adresse Neon n'est jamais utilisée.
const env = { ...process.env, DATABASE_URL: '', DATABASE_URL_UNPOOLED: '', DB_NAME: localDb };

console.log(`\n>>> Mode LOCAL : base « ${localDb} » sur 127.0.0.1:5434 (la production n'est pas touchée)\n`);
const run = (args) => spawnSync('npm', args, { env, stdio: 'inherit', shell: true });

if (run(['run', 'migration:run', '-w', 'apps/api']).status !== 0) {
  console.error('\nLes migrations ont échoué : vérifiez que Docker est lancé (docker ps).');
  process.exit(1);
}
if (process.argv.includes('seed') && run(['run', 'seed', '-w', 'apps/api']).status !== 0) process.exit(1);
if (process.argv.includes('migrate-only')) process.exit(0);

const dev = spawn('npm', ['run', 'dev'], { env, stdio: 'inherit', shell: true });
dev.on('exit', (code) => process.exit(code ?? 0));

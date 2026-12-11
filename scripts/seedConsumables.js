import connectionManager from '../server/db/connection.js';
import { runMigrations } from '../server/db/migrations/umzug-instance.js';

// ── Safety guard ────────────────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  console.error('\n❌  Refusing to seed demo consumables in production!');
  console.error('    Set NODE_ENV=development or omit it to run this script.\n');
  process.exit(1);
}

// Shared live-API guard: never race the dev API on its own DB.
{
  const { refuseIfDevApiLive } = await import('../server/utils/liveApiGuard.js');
  const verdict = await refuseIfDevApiLive('seedConsumables');
  if (verdict.refused) process.exit(1);
}

/**
 * Seed Demo Consumables
 *
 * Idempotent (matched by item name). Mix of healthy, low and out-of-stock
 * rows so the Consumables page shows every visual state on a fresh demo.
 *
 * Run: node scripts/seedConsumables.js   (npm run seed:consumables)
 */

const CONSUMABLES = [
  { name: 'AA Batteries', description: 'Pack of 48 alkaline batteries', quantity: 12, threshold: 10 },
  { name: '9V Batteries', description: 'Pack of 12 for wireless receivers', quantity: 4, threshold: 6 },
  { name: 'HDMI Cables (2m)', description: 'Braided 4K HDMI cable', quantity: 18, threshold: 8 },
  { name: 'USB-C Adapters', description: 'USB-C to USB-A adapter', quantity: 2, threshold: 5 },
  { name: 'Thermal Paste', description: 'CPU/GPU thermal compound tube', quantity: 6, threshold: 3 },
  { name: 'Lens Cleaning Wipes', description: 'Pre-moistened optical wipes (50)', quantity: 9, threshold: 4 },
  { name: 'Cable Ties (100)', description: 'Reusable velcro cable ties', quantity: 7, threshold: 5 },
  { name: 'SSD 1TB', description: 'Portable USB-C SSD for shuttle drives', quantity: 0, threshold: 2 },
];

async function seedConsumables() {
  const db = await connectionManager.connect();
  console.log('Connected to database.\n');

  await runMigrations(db);
  console.log('Migrations applied.\n');

  let created = 0;
  let skipped = 0;

  for (const item of CONSUMABLES) {
    const existing = await db.get('SELECT id FROM consumables WHERE name = ?', [item.name]);
    if (existing) {
      skipped++;
      console.log(`  • Skipped existing item "${item.name}"`);
      continue;
    }
    await db.run(
      'INSERT INTO consumables (name, description, quantity, threshold) VALUES (?, ?, ?, ?)',
      [item.name, item.description, item.quantity, item.threshold]
    );
    const state = item.quantity === 0 ? 'out of stock' : item.quantity <= item.threshold ? 'low stock' : 'in stock';
    console.log(`  ✓ ${item.name} — ${item.quantity} (${state})`);
    created++;
  }

  console.log('\n───────────────────────────────────────────────');
  console.log('  CONSUMABLE SEED COMPLETE');
  console.log('───────────────────────────────────────────────');
  console.log(`  Items created : ${created}`);
  console.log(`  Items skipped : ${skipped}\n`);

  await connectionManager.close();
  console.log('Database connection closed. Done!\n');
}

seedConsumables().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});

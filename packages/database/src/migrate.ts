import { migrateDatabase } from './migrations.js';

const home = migrateDatabase();
console.log(`Morphism database ready at ${home}`);

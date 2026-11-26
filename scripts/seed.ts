import { initializeDatabase } from '../server/db.ts';
import { seedInitialData } from '../server/seed.ts';

console.log('Initializing UIT CampusMart database...');
initializeDatabase();
seedInitialData();
console.log('Seed complete: Categories, sample UIT RGPV student registry, and showcase items verified.');

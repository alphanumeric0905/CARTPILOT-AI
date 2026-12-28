import { loadDb } from './db.js';

const db = loadDb({ forceReseed: true });
console.log(
  `CartPilot AI database seeded: ${db.products.length} products, ${db.reviews.length} reviews, ${db.users.length} users, ${db.orders.length} orders.`
);

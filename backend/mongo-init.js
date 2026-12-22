// Runs once, when the database is empty. Creates two logins, each able to open only its own database.
db.getSiblingDB('inference').createUser({
  user: 'app',
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: 'inference' }],
})
db.getSiblingDB('vault').createUser({
  user: 'vault',
  pwd: process.env.MONGO_VAULT_PASSWORD,
  roles: [{ role: 'readWrite', db: 'vault' }],
})

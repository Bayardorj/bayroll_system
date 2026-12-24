const { Sequelize } = require("sequelize");

const poolMax = Number(process.env.DB_POOL_MAX) || 2;
const sequelize = new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASS,
    {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 8889,
        dialect: 'mysql',
        logging: false,
        timezone: '+00:00',
        pool: {
            max: poolMax,
            min: 0,
            acquire: 30000,  // wait for 30 second for connection
            idle: 10000   // give unsued connection back after 10 second
        },
        dialectOptions: process.env.DB_SSL === 'true'
            ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_STRICT !== 'false' } }
            : {}
    }
);

module.exports = sequelize;
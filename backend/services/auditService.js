const { AuditLog } = require('../models');
const { isDeepStrictEqual } = require('node:util');

// it will remove unchanged values from the new value batch
function changedAuditValues(previousValue, newValue) {
    const keys = new Set([
        ...Object.keys(previousValue),
        ...Object.keys(newValue)
    ]);
    const changedKeys = [...keys].filter(
        key => !isDeepStrictEqual(previousValue[key], newValue[key])
    );

    return {
        previousValue: Object.fromEntries(
            changedKeys
                .filter(key => Object.hasOwn(previousValue, key))
                .map(key => [key, previousValue[key]])
        ),
        newValue: Object.fromEntries(
            changedKeys
                .filter(key => Object.hasOwn(newValue, key))
                .map(key => [key, newValue[key]])
        )
    };
}

async function writeAuditLog({
    req, action, tableName, recordID, previousValue, newValue
}) {
    try {
        await AuditLog.create({
            userID: req.user?.userID || null,
            username: req.user?.username || 'system',
            action,
            tableName,
            recordID: String(recordID),
            previousValue: previousValue || null,
            newValue: newValue || null
        });
    } catch (err) {
        console.error('Audit log write failed: ', err.message);
    }
}

module.exports = { writeAuditLog, changedAuditValues };

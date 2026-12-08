const min_length = 8;
const max_length = 64;
const bcrypt_max_bytes = 72;

// the function ensure the password standard
function passwordError(password) {
    if(typeof password !== 'string' || password === '') return 'Password is required';
    if(password.length > max_length || Buffer.byteLength(password, 'utf8') > bcrypt_max_bytes) {
        return 'Password is too long';
    }

    const missing = [];
    if(password.length < min_length) missing.push(`at least ${min_length} characters`);
    if (!/\p{Ll}/u.test(password)) missing.push('a lowercase letter');
    if (!/\p{Lu}/u.test(password)) missing.push('an uppercase letter');
    if (!/[0-9]/.test(password)) missing.push('a digit');

    return missing.length > 0 ? `Password needs ${missing.join(', ')}` : null;
}

module.exports = { passwordError };
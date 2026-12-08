const min_length = 8;
const max_length = 64;

export const password_hint = 'At least 8 characters, with an uppercase letter, a lowercase letter and a digit.';

export function passwordProblem(password){
    if(!password) return 'Password is required';
    if(password.length > max_length) return 'Password is too long';

    const missing = [];
    if(password.length < min_length) missing.push(`at least ${min_length} characters`);
    if (!/\p{Ll}/u.test(password)) missing.push('a lowercase letter');
    if (!/\p{Lu}/u.test(password)) missing.push('an uppercase letter');
    if (!/[0-9]/.test(password)) missing.push('a digit');

    return missing.length > 0 ? `Password needs ${missing.join(', ')}` : null;
}

export const passwordRules = [
    { required: true, message: 'Enter a password' },
    {
        validator: (_, value) => {
            const problem = value ? passwordProblem(value) : null;
            return problem ? Promise.reject(new Error(problem)) : Promise.resolve();
        }
    }
];

// rule of confirm password field
export const confirmRule = (fieldName) => ({ getFieldValue}) => ({
    validator(_, value) {
        return !value || getFieldValue(fieldName) === value ? Promise.resolve() : Promise.reject(new Error('Passwords do not match'));
    }
});
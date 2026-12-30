// Run independently of style checks so this contract can be enforced in CI.
module.exports = {
    plugins: ['import', '@typescript-eslint'],
    parser: '@typescript-eslint/parser',
    parserOptions: { sourceType: 'module', ecmaVersion: 2022 },
    ignorePatterns: ['**/test/**', '**/*.spec.*', 'src/quagga/Exception.ts'],
    rules: {
        'no-restricted-syntax': ['error', {
            selector: ':matches(NewExpression, CallExpression)[callee.name=/^(Error|TypeError|RangeError|ReferenceError|SyntaxError|URIError|EvalError|AggregateError|Exception)$/]',
            message: 'Use createError with a public ErrorCode or configurationError in src/quagga/Exception.ts.',
        }],
    },
};

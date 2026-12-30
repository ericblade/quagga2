// Run via npm after building. Outside the checkout, Node cannot silently use our devDependencies.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before, after } = require('node:test');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'quagga-package-'));
const fixture = path.join(__dirname, 'fixtures/code_128/image-001.jpg');
let tarball;

function npm(cwd, ...args) {
    return execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit'],
    });
}

before(() => {
    const [packed] = JSON.parse(npm(process.cwd(), 'pack', '--json', '--pack-destination', root));
    tarball = path.join(root, packed.filename);
});

after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }));

for (const mode of ['omit', 'include']) {
    test(`npm package with --${mode}=optional`, () => {
        const cwd = path.join(root, mode);
        fs.mkdirSync(cwd);
        fs.writeFileSync(path.join(cwd, 'package.json'), '{"private":true}');
        npm(cwd, 'install', tarball, `--${mode}=optional`, '--prefer-offline', '--no-audit', '--no-fund');

        fs.copyFileSync(path.join(__dirname, 'packed-consumer.mjs'), path.join(cwd, 'consumer.mjs'));
        function run(...args) {
            execFileSync(process.execPath, ['--no-global-search-paths', ...args], {
                cwd,
                // Keep the expected corrupt-image diagnostic out of successful test output.
                stdio: 'pipe',
            });
        }

        // Use separate processes so the module cache cannot mask import failures.
        run('-e', "require('node:assert/strict').equal(typeof require('@ericblade/quagga2').decodeSingle, 'function')");
        run('consumer.mjs', mode, fixture);

        if (mode === 'include') {
            // Simulate a native binding failure inside this disposable installation only.
            const shadow = path.join(cwd, 'node_modules', 'ndarray-pixels', 'node_modules', 'sharp');
            fs.mkdirSync(shadow, { recursive: true });
            fs.writeFileSync(path.join(shadow, 'index.js'), "throw new Error('sharp native module unavailable');");
            run('consumer.mjs', 'broken-sharp', fixture);
        }
    });
}

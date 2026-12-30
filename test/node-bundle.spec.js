// Test that the Node bundle (lib/quagga.js) works correctly with decodeSingle
// This validates that the built bundle can decode images without createImageBitmap errors

const { expect } = require('chai');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

describe('Node Bundle - decodeSingle', function() {
    this.timeout(10000); // Image decoding can take a few seconds

    let Quagga;

    before(function() {
        // Import the built Node bundle
        Quagga = require('../lib/quagga.js');
    });

    it('should decode a Code 128 barcode from the built lib/quagga.js', function(done) {
        const imagePath = path.join(__dirname, 'fixtures', 'code_128', 'image-001.jpg');

        Quagga.decodeSingle({
            src: imagePath,
            numOfWorkers: 0,
            inputStream: {
                size: 800
            },
            decoder: {
                readers: ['code_128_reader']
            },
        }, function(result) {
            if (result && result.codeResult) {
                expect(result.codeResult.code).to.be.a('string');
                expect(result.codeResult.code.length).to.be.greaterThan(0);
                console.log('Decoded:', result.codeResult.code);
                done();
            } else {
                done(new Error('Failed to decode barcode'));
            }
        });
    });

    it('should not report a damaged image as a missing dependency', async function() {
        const error = await Quagga.decodeSingle({
            src: `data:image/jpeg;base64,${Buffer.from('not an image').toString('base64')}`,
            numOfWorkers: 0,
            decoder: { readers: ['code_128_reader'] },
        }).catch((err) => err);
        expect(error.code).to.equal(Quagga.ErrorCode.IMAGE_DECODE_FAILED);
    });
});

describe('Node Bundle - without the optional dependencies', function() {
    this.timeout(10000);

    const imagePath = path.join(__dirname, 'fixtures', 'code_128', 'image-001.jpg');
    let dir;

    beforeEach(function() {
        // Outside the repository, so that its node_modules can't be found
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quagga-bundle-'));
        fs.copyFileSync(path.join(__dirname, '..', 'lib', 'quagga.js'), path.join(dir, 'quagga.js'));
    });

    afterEach(function() {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    // Loads the bundle in its own process, and returns the errors of two decodeSingle calls
    function decodeTwice(file, load) {
        fs.writeFileSync(path.join(dir, file), `
            ${load}
            const errors = [];
            const decode = () => Quagga.decodeSingle({
                src: ${JSON.stringify(imagePath)},
                numOfWorkers: 0,
                decoder: { readers: ['code_128_reader'] },
            }).catch(({ code, message, cause }) => errors.push({ code, message, cause: cause.message }));
            decode().then(decode).then(() => console.log(JSON.stringify(errors)));
        `);
        return JSON.parse(execFileSync(process.execPath, [path.join(dir, file)], { encoding: 'utf8' }));
    }

    function expectMissingDependency(errors, cause) {
        const { ErrorCode } = require('../lib/quagga.js');
        expect(errors).to.have.lengthOf(2);
        errors.forEach((error) => {
            expect(error.code).to.equal(ErrorCode.MISSING_DEPENDENCY);
            expect(error.message).to.equal('missing dependencies: npm install ndarray-pixels sharp');
            expect(error.cause).to.include(cause);
        });
    }

    it('should load with require and report that ndarray-pixels is missing', function() {
        const errors = decodeTwice('test.cjs', "const Quagga = require('./quagga.js');");
        expectMissingDependency(errors, "Cannot find module 'ndarray-pixels'");
    });

    it('should load with import and report that ndarray-pixels is missing', function() {
        const errors = decodeTwice('test.mjs', "import Quagga from './quagga.js';");
        expectMissingDependency(errors, "Cannot find module 'ndarray-pixels'");
    });

    it('should report that sharp cannot be loaded', function() {
        // sharp throws this when it's installed without the binary for the platform
        const message = 'Could not load the "sharp" module using the linux-x64 runtime';
        const packageDir = path.join(dir, 'node_modules', 'ndarray-pixels');
        fs.mkdirSync(packageDir, { recursive: true });
        fs.writeFileSync(path.join(packageDir, 'index.js'), `throw new Error(${JSON.stringify(message)});`);

        const errors = decodeTwice('test.cjs', "const Quagga = require('./quagga.js');");
        expectMissingDependency(errors, message);
    });
});

import * as fs from 'fs';
import * as path from 'path';
import { expect } from 'chai';
import { describe, it } from 'mocha';
import Quagga from '../../../quagga';

/**
 * Tests to verify that Data URIs work correctly in the Node.js environment.
 * This is a critical test case as mentioned in the GitHub issue regarding Data URL support.
 *
 * The original issue (serratus/quaggaJS#433) questioned whether Data URLs work in browser.
 * This file tests Node.js support, while data_uri.spec.ts in the browser folder tests browser support.
 * These tests confirm that Data URIs work correctly in Node.js, validating the Data URL
 * handling code in input_stream.ts (lines 58-67).
 */
describe('Data URI Support (Node)', () => {
    /**
     * Test that decodeSingle can process a Data URI containing a barcode image.
     * This validates the Data URL handling in input_stream.ts (lines 58-67).
     */
    describe('decodeSingle with Data URI', () => {
        it('preserves the filesystem failure as the cause of an image load error', async () => {
            let failure: unknown;
            try {
                await Quagga.decodeSingle({ src: path.join(__dirname, 'missing-image.jpg') });
            } catch (err) {
                failure = err;
            }
            expect(failure).to.have.property('code', Quagga.ErrorCode.IMAGE_LOAD_FAILED);
            expect(failure).to.have.nested.property('cause.code', 'ENOENT');
        });

        it('distinguishes a malformed URL from undecodable image bytes', async () => {
            const cases = [
                { src: 'data:invalid', code: Quagga.ErrorCode.IMAGE_LOAD_FAILED },
                { src: 'data:image/jpeg;base64,AA==', code: Quagga.ErrorCode.IMAGE_DECODE_FAILED },
            ];
            await Promise.all(cases.map(async ({ src, code }) => {
                let failure: unknown;
                try {
                    await Quagga.decodeSingle({ src });
                } catch (err) {
                    failure = err;
                }
                expect(failure).to.have.property('code', code);
                if (code === Quagga.ErrorCode.IMAGE_DECODE_FAILED) {
                    expect(failure).to.have.property('cause');
                }
            }));
        });

        it('should decode a Code 128 barcode from a Data URI', async function () {
            this.timeout(20000); // Allow time for image processing

            // Read a test image and convert to Data URI
            const imagePath = path.join(__dirname, '../../../../test/fixtures/code_128/image-001.jpg');
            const imageBuffer = fs.readFileSync(imagePath);
            const base64 = imageBuffer.toString('base64');
            const dataUri = `data:image/jpeg;base64,${base64}`;

            const config = {
                src: dataUri,
                inputStream: {
                    size: 800,
                },
                locator: {
                    patchSize: 'medium',
                    halfSample: true,
                },
                numOfWorkers: 0,
                decoder: {
                    readers: ['code_128_reader'],
                },
                locate: true,
            };

            const result: unknown = await Quagga.decodeSingle(config);

            expect(result).to.be.an('Object');
            expect(result).to.have.property('codeResult').that.is.an('Object');
            expect(result).to.have.nested.property('codeResult.code', '0001285112001000040801');
            expect(result).to.have.nested.property('codeResult.format', 'code_128');
        });

        it('should decode an EAN-13 barcode from a Data URI', async function () {
            this.timeout(20000);

            // Read a test image and convert to Data URI
            const imagePath = path.join(__dirname, '../../../../test/fixtures/ean/image-001.jpg');
            const imageBuffer = fs.readFileSync(imagePath);
            const base64 = imageBuffer.toString('base64');
            const dataUri = `data:image/jpeg;base64,${base64}`;

            const config = {
                src: dataUri,
                inputStream: {
                    size: 640,
                },
                locator: {
                    patchSize: 'medium',
                    halfSample: true,
                },
                numOfWorkers: 0,
                decoder: {
                    readers: ['ean_reader'],
                },
                locate: true,
            };

            const result: unknown = await Quagga.decodeSingle(config);

            expect(result).to.be.an('Object');
            expect(result).to.have.property('codeResult').that.is.an('Object');
            expect(result).to.have.nested.property('codeResult.code', '3574660239843');
            expect(result).to.have.nested.property('codeResult.format', 'ean_13');
        });
    });
});

import { expect } from 'chai';
import Quagga from '../../src/quagga';
import BarcodeDecoder from '../../src/decoder/barcode_decoder';
import ImageWrapper from '../../src/common/image_wrapper';
import resolveScanlineExtensions from '../../src/decoder/scanline_extensions';
import type { QuaggaJSConfigObject, QuaggaJSScanlineExtension } from '../../type-definitions/quagga';
import { generateConfig, runDecoderTest } from './helpers';

describe('Scan-line extensions', () => {
    const prefix = typeof window === 'undefined' ? '' : '/';

    it('defaults to scanning progressively longer lines with wider spacing on retries', () => {
        expect(resolveScanlineExtensions()).to.deep.equal([
            { extension: 0.10, slices: 16 },
            { extension: 0.35, slices: 8 },
            { extension: 0.40, slices: 8 },
        ]);
    });

    it('allows mixed entries and uses position defaults only for omitted counts', () => {
        expect(resolveScanlineExtensions([{ extension: 0.2 }, 0, { extension: 1, slices: 3 }]))
            .to.deep.equal([
                { extension: 0.2, slices: 16 },
                { extension: 0, slices: 8 },
                { extension: 1, slices: 3 },
            ]);
    });

    it('rejects empty extensions even when processors are disabled', async () => {
        const settings: QuaggaJSConfigObject['decoder'][] = [
            { scanlineExtensions: [] },
            { scanlineExtensions: [], scanlineProcessors: [] },
        ];
        for (const decoder of settings) {
            const error = await Quagga.decodeSingle({
                src: prefix + 'test/fixtures/code_128/image-001.jpg',
                decoder,
            }).catch(err => err);
            expect(error).to.be.instanceOf(TypeError);
            expect(error.message).to.contain('decoder.scanlineExtensions must be a non-empty array');
        }
    });

    it('rejects invalid extensions and slice counts before loading an image', async () => {
        const invalid: unknown[] = [0.1, [-0.1], [1.1], [NaN], [Infinity], ['0.4'],
            [null], [{}], [{ slices: 1 }], [{ extension: -1 }]];
        for (const slices of [0, -1, 1.5, NaN, Infinity, '3', null, Number.MAX_SAFE_INTEGER + 1]) {
            invalid.push([0.1, { extension: 0.35, slices }]);
        }
        for (const value of invalid) {
            const error = await Quagga.decodeSingle({
                src: prefix + 'test/fixtures/no_code/image-001.jpg',
                decoder: { scanlineExtensions: value as QuaggaJSScanlineExtension[] },
            }).catch(err => err);
            expect(error).to.be.instanceOf(TypeError);
            expect(error.message).to.match(/extension/i);
        }
    });

    it('finishes retries independently for each box in multiple mode', () => {
        const image = new ImageWrapper({ x: 400, y: 200, type: 'XYSize' });
        const calls: string[] = [];
        const processor = (name: string, lengths: number[]) => ({ line }: { line: number[] }) => {
            calls.push(name + line.length);
            return { line: line.fill(lengths.includes(line.length) ? 1 : 0) };
        };
        class TestReader {
            decodePattern(line: number[]) {
                return line[0] ? { code: String(line.length) } : null;
            }
        }
        BarcodeDecoder.registerReader('test_box_retries', TestReader);
        const decoder = BarcodeDecoder.create({
            readers: ['test_box_retries'],
            debug: {},
            multiple: true,
            scanlineProcessors: [processor('a', [100, 120]), processor('b', [60])],
            scanlineExtensions: [{ extension: 0, slices: 1 }, { extension: 0.25, slices: 1 }],
        }, image);
        const boxes = [100, 60, 80, 32].map((width, i) => {
            const y = 40 * i;
            return [[100, y], [100, y + 30], [100 + width, y + 30], [100 + width, y]];
        });
        const { barcodes } = decoder.decodeFromBoundingBoxes(boxes);
        expect(barcodes).to.have.length(4);
        ['100', '60', '120', undefined].forEach((code, i) => {
            expect(barcodes[i].box).to.equal(boxes[i]);
            expect(barcodes[i].codeResult?.code).to.equal(code);
        });
        expect(calls).to.deep.equal(['a100', 'a60', 'b60', 'a80', 'b80', 'a120', 'a32', 'b32', 'a48', 'b48']);
    });

    it('tries all processors across all boxes before sampling a new length', () => {
        const image = new ImageWrapper({ x: 400, y: 200, type: 'XYSize' });
        const calls: string[] = [];
        const record = (name: string) => ({ line }: { line: number[] }) => {
            calls.push(name + line.length);
            return { line: line.fill(0) };
        };
        const decoder = BarcodeDecoder.create({
            readers: ['ean_reader'],
            debug: {},
            scanlineProcessors: [record('a'), record('b'), record('c')],
            scanlineExtensions: [{ extension: 0, slices: 1 }, { extension: 0.4, slices: 3 }],
        }, image);
        decoder.decodeFromBoundingBoxes([
            [[100, 20], [100, 80], [200, 80], [200, 20]],
            [[100, 100], [100, 160], [150, 160], [150, 100]],
        ]);
        const expected: string[] = [];
        for (const processor of ['a', 'b', 'c']) {
            expected.push(processor + '100', processor + '50');
        }
        for (const processor of ['a', 'b', 'c']) {
            expected.push(...Array(3).fill(processor + '180'), ...Array(3).fill(processor + '90'));
        }
        expect(calls).to.deep.equal(expected);
    });

    runDecoderTest('code_32', generateConfig({
        inputStream: { size: 1280 },
        locator: { patchSize: 'large', halfSample: true },
        decoder: {
            readers: ['code_32_reader'],
            scanlineExtensions: [0.1, { extension: 0.4, slices: 8 }],
        },
    }), [
        { name: 'image-6.jpg', result: 'A012745182', format: 'code_32_reader' },
        { name: 'image-8.jpg', result: 'A029651039', format: 'code_32_reader' },
    ], 'retry with a longer scan line');
});

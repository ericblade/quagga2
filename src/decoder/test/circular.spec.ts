import { expect } from 'chai';
import ImageWrapper from '../../common/image_wrapper';
import I2of5Reader from '../../reader/i2of5_reader';
import BarcodeDecoder from '../barcode_decoder';
import type { QuaggaJSConfigObject } from '../../../type-definitions/quagga';

// Start, interleaved digits 8 and 5, stop. Each narrow element is four pixels.
const widths = [1, 1, 1, 1, 3, 3, 1, 1, 1, 3, 3, 1, 1, 1, 3, 1, 1];
const bits = widths.flatMap((width, i) => new Array<number>(4 * width).fill(1 - (i % 2)));
const box = [[0, 0], [0, 400], [400, 400], [400, 0]];

type Result = { codeResult: { code: string; format: string } } | null;

function scan(singleSpoke: boolean, options: QuaggaJSConfigObject['decoder'] = {}, area = box): Result {
    const image = new ImageWrapper({ x: 400, y: 400, type: 'XYSize' });
    for (let y = 0; y < 400; y++) {
        for (let x = 0; x < 400; x++) {
            const radius = Math.floor(Math.hypot(x - 200, y - 200));
            const visible = !singleSpoke || (y === 200 && x > 200);
            // Dark hub and background, only a small light gap around the symbol.
            const dark = radius > 180 || radius < 40 || (visible && bits[169 - radius]);
            image.data[(y * 400) + x] = dark ? 0 : 255;
        }
    }
    const decoder = BarcodeDecoder.create({
        readers: ['i2of5_reader'], circular: true, debug: {}, ...options,
    }, image);
    return decoder.decodeFromBoundingBox(area) as Result;
}

describe('Circular Interleaved 2 of 5', () => {
    it('reads an inward pair from separate spokes without changing the linear length requirement', () => {
        const padding = new Array<number>(50).fill(0);
        expect(new I2of5Reader({}).decodePattern(padding.concat(bits, padding))).to.equal(null);
        const result = scan(false);
        expect(result?.codeResult.code).to.equal('85');
        expect(result?.codeResult.format).to.equal('i2of5');
    });

    it('does not count processor retries on one spoke as independent reads', () => {
        expect(scan(true, { adjacentLineChecks: 0 })?.codeResult.code).to.equal('85');
        expect(scan(true)).to.equal(null);
    });

    it('combines confirmations from different spokes across extension passes', () => {
        const first = { extension: 0, slices: 2 };
        const retry = { extension: 0.2, slices: 1 };
        expect(scan(false, { scanlineExtensions: [first, retry] })?.codeResult.code).to.equal('85');
    });

    it('requires three spokes by default and honors decoder and reader overrides', () => {
        const scanlineExtensions = [{ extension: 0, slices: 2 }];
        expect(scan(false, { scanlineExtensions })).to.equal(null);
        expect(scan(false, { scanlineExtensions, adjacentLineChecks: 1 })?.codeResult.code).to.equal('85');
        expect(scan(false, {
            scanlineExtensions: [{ extension: 0, slices: 1 }],
            adjacentLineChecks: 2,
            readers: [{ format: 'i2of5_reader', config: { adjacentLineChecks: 0 } }],
        })?.codeResult.code).to.equal('85');
    });

    it('extends the outer endpoint of a short spoke and keeps the center fixed', () => {
        const small = [[100, 100], [100, 300], [300, 300], [300, 100]];
        expect(scan(false, { scanlineExtensions: [0] }, small)).to.equal(null);
        expect(scan(false, { scanlineExtensions: [0.3] }, small)?.codeResult.code).to.equal('85');
    });

    it('samples 32 distinct spokes on a full miss and honors empty processors', () => {
        let calls = 0;
        const result = scan(false, {
            scanlineProcessors: [({ line }) => {
                calls++;
                return { line: line.fill(0) };
            }],
        });
        expect(result).to.equal(null);
        expect(calls).to.equal(32);
        expect(scan(false, { scanlineProcessors: [] })).to.equal(null);
    });

    it('keeps the original sample coordinates and rejects ambiguous sequences', () => {
        const reader = new I2of5Reader({});
        const gap = new Array<number>(8).fill(0);
        const row = gap.concat(bits, gap);
        const result = reader.decodeCircularPattern(row);
        expect(result?.start).to.equal(gap.length);
        expect(result?.end).to.equal(gap.length + bits.length);
        expect(result?.startInfo.start).to.equal(result?.start);
        expect(reader.decodeCircularPattern(row.concat(row))).to.equal(null);
    });

    it('reads more than one pair with one start and stop guard', () => {
        const payload = bits.slice(16, -20);
        const row = bits.slice(0, 16).concat(payload, payload, payload, bits.slice(-20));
        expect(new I2of5Reader({}).decodeCircularPattern(row)?.code).to.equal('858585');
    });
});

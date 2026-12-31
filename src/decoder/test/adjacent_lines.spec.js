/* eslint-env mocha */
import { expect } from 'chai';
import sinon from 'sinon';
import ImageWrapper from '../../common/image_wrapper';
import {
    EANReader,
    EAN8Reader,
    UPCReader,
    UPCEReader,
    PharmacodeReader,
    Code128Reader,
    Code39Reader,
} from '../../reader';
import { confirmAdjacentLines } from '../adjacent_line_validation';
import BarcodeDecoder from '../barcode_decoder';
import Bresenham from '../bresenham';

describe('Reader-requested neighboring scan lines', () => {
    const original = { code: '123', start: 5, direction: 1 };

    // Isolate the decoder's agreement rules from any particular barcode format.
    // Quagga constructs one reader per test. Its first call returns the original
    // decode, then each call consumes one neighbor. Further attempts miss.
    class ScriptedReader {
        static defaultAdjacentLineChecks = 2;

        constructor({ neighbors }) {
            this.results = [original, ...neighbors];
        }

        decodePattern() {
            return this.results.shift() || null;
        }
    }

    before(() => BarcodeDecoder.registerReader('scripted_test_reader', ScriptedReader));

    const box = [[10, 10], [10, 30], [90, 30], [90, 10]];

    function scripted(neighbors, adjacentLineChecks) {
        return { format: 'scripted_test_reader', config: { neighbors, adjacentLineChecks } };
    }

    function create(readers, adjacentLineChecks) {
        // The decoder needs an image and a candidate box to sample. The scripted
        // reader ignores the pixels, so a blank image and a centered box suffice.
        const image = new ImageWrapper({ x: 100, y: 40 });
        return BarcodeDecoder.create({ readers, adjacentLineChecks, debug: {} }, image);
    }

    function decodeWithNeighbors(neighbors, globalCount, readerCount) {
        return create([scripted(neighbors, readerCount)], globalCount).decodeFromBoundingBox(box);
    }

    it('uses the built-in reader defaults', () => {
        for (const Reader of [EANReader, EAN8Reader, UPCReader, UPCEReader]) {
            expect(Reader.defaultAdjacentLineChecks).to.equal(1);
            expect(Reader.adjacentLineOptions).to.deep.equal({ spacing: 'euclidean', startTolerance: 1 });
        }
        expect(PharmacodeReader.defaultAdjacentLineChecks).to.equal(2);
        expect(Code128Reader.defaultAdjacentLineChecks).to.equal(0);
    });

    it('prefers reader config over decoder config over the reader default, including zero', () => {
        expect(decodeWithNeighbors([original])).to.equal(null);
        expect(decodeWithNeighbors([original], 1).codeResult).to.equal(original);
        expect(decodeWithNeighbors([], 0).codeResult).to.equal(original);
        expect(decodeWithNeighbors([], 0, 1)).to.equal(null);
        expect(decodeWithNeighbors([], 2, 0).codeResult).to.equal(original);
        expect(decodeWithNeighbors(Array(6).fill(original), 0, 6).codeResult).to.equal(original);
        expect(decodeWithNeighbors(Array(5).fill(original), 6)).to.equal(null);
    });

    it('uses the active processor on the original line and both confirming lines', () => {
        const image = new ImageWrapper({ x: 100, y: 40 });
        // Encode the row number in the grayscale samples.
        image.data.forEach((_, i) => {
            image.data[i] = Math.floor(i / image.size.x);
        });
        const rows = [];
        const processor = ({ line }) => {
            rows.push(line[0]);
            return { line: line.map(() => 1) };
        };
        const decoder = BarcodeDecoder.create({
            readers: [scripted([original, original])],
            scanlineProcessors: [processor],
            debug: {},
        }, image);
        expect(decoder.decodeFromBoundingBox(box).codeResult).to.equal(original);
        expect(rows).to.deep.equal([20, 19, 21]);
    });

    it('tries the next reader when the first result lacks confirmation', () => {
        const decoder = create([scripted([], 1), scripted([], 0)], 2);
        expect(decoder.decodeFromBoundingBox(box).codeResult).to.equal(original);
    });

    it('restores a successful reverse read when its neighbors disagree', () => {
        const image = new ImageWrapper({ x: 100, y: 40 });
        image.data.fill(255);
        image.data.fill(0, 2010, 2020);
        const decoder = BarcodeDecoder.create({
            readers: ['code_128_reader', 'code_39_reader'],
            debug: {},
            adjacentLineChecks: 1,
        }, image);
        const sandbox = sinon.createSandbox();
        try {
            let initial;
            // Run the real decodePattern from #755. Only the reverse attempt
            // succeeds. Every subsequent attempt on a neighboring line fails.
            const decode = sandbox.stub(Code128Reader.prototype, 'decode').returns(null);
            decode.onFirstCall().callsFake(function captureOriginal() {
                initial = this._row.slice();
                return null;
            });
            decode.onSecondCall().returns({ ...original, end: 15 });
            const next = sandbox.stub(Code39Reader.prototype, 'decodePattern').returns(original);
            expect(decoder.decodeFromBoundingBox(box).codeResult).to.equal(original);
            expect(initial).not.to.deep.equal(initial.slice().reverse());
            expect(next.firstCall.args[0]).to.deep.equal(initial);
        } finally {
            sandbox.restore();
        }
    });

    it('keeps diagonal spacing independent of the start tolerance', () => {
        const line = [{ x: 10, y: 10 }, { x: 20, y: 20 }];
        const size = { x: 32, y: 32 };
        for (const [spacing, step] of [['dominantAxis', 1], ['euclidean', Math.SQRT1_2]]) {
            const shifted = ([point]) => {
                expect(Math.abs(point.x - 10)).to.be.closeTo(step, 1e-10);
                expect(Math.abs(point.y - 10)).to.be.closeTo(step, 1e-10);
                return { ...original, start: original.start + 1 };
            };
            const first = sinon.stub().onFirstCall().callsFake(shifted);
            expect(confirmAdjacentLines(line, size, original, 1, first, { spacing })).to.equal(false);
            const options = { spacing, startTolerance: 1 };
            expect(confirmAdjacentLines(line, size, original, 1, shifted, options)).to.equal(true);
            const tooFar = () => ({ ...original, start: original.start + 2 });
            expect(confirmAdjacentLines(line, size, original, 1, tooFar, options)).to.equal(false);
        }
    });

    it('lets a custom reader allow a one-sample shift without changing spacing', () => {
        class TolerantReader extends ScriptedReader {
            static adjacentLineOptions = { startTolerance: 1 };
        }
        BarcodeDecoder.registerReader('tolerant_test_reader', TolerantReader);
        const entry = scripted([{ ...original, start: original.start - 1 }], 1);
        expect(create([entry]).decodeFromBoundingBox(box)).to.equal(null);
        const tolerant = { ...entry, format: 'tolerant_test_reader' };
        expect(create([tolerant]).decodeFromBoundingBox(box).codeResult).to.equal(original);
    });

    it('accounts for leading samples lost when clipping either scan direction', () => {
        const line = [{ x: -2, y: 10 }, { x: 30, y: 10 }];
        const size = { x: 32, y: 20 };
        const clipped = () => ({ ...original, start: original.start - 2 });
        expect(confirmAdjacentLines(line, size, original, 1, clipped)).to.equal(true);
        expect(confirmAdjacentLines(line.reverse(), size, original, 1, clipped)).to.equal(true);
    });

    it('never counts a diagonal that rounds to the original pixels or another neighbor', () => {
        const line = [{ x: 10.8, y: 10.1 }, { x: 30.8, y: 30.1 }];
        const size = { x: 40, y: 40 };
        const sampled = new Set(['10,10']);
        const decode = ([point]) => {
            const key = `${Math.trunc(point.x)},${Math.trunc(point.y)}`;
            expect(sampled.has(key)).to.equal(false);
            sampled.add(key);
            return original;
        };
        expect(confirmAdjacentLines(line, size, original, 6, decode, { spacing: 'euclidean' })).to.equal(false);
        expect(sampled.size).to.be.greaterThan(1);
    });

    it('keeps the working readers when a replacement name is unknown', () => {
        const decoder = create([scripted([])], 0);
        expect(() => decoder.setReaders([scripted([], 1), 'unknown_reader']))
            .to.throw('Unknown barcode reader "unknown_reader"');
        expect(decoder.decodeFromBoundingBox(box).codeResult).to.equal(original);
    });

    it('keeps the previous reader instances and config if a replacement fails to construct', () => {
        BarcodeDecoder.registerReader('throwing_test_reader', class {
            constructor() {
                throw new Error('Reader construction failed');
            }
        });
        const readers = [scripted([])];
        const config = { readers, adjacentLineChecks: 0, debug: {} };
        const decoder = BarcodeDecoder.create(config, new ImageWrapper({ x: 100, y: 40 }));
        const log = sinon.stub(console, 'error');
        try {
            expect(() => decoder.setReaders([scripted([], 1), 'throwing_test_reader']))
                .to.throw('Reader construction failed');
            expect(config.readers).to.equal(readers);
            expect(decoder.decodeFromBoundingBox(box).codeResult).to.equal(original);
        } finally {
            log.restore();
        }
    });

    it('rejects invalid counts at either level and preserves the working readers', () => {
        const decoder = create([scripted([])], 0);
        for (const count of [-1, 7, 1.5, NaN, Infinity, '1', null, false]) {
            expect(() => create([], count)).to.throw(TypeError, 'decoder.adjacentLineChecks');
            expect(() => decoder.setReaders([scripted([], count)])).to.throw(TypeError, 'readers[0].config');
        }
        expect(decoder.decodeFromBoundingBox(box).codeResult).to.equal(original);
        decoder.setReaders([scripted([], 1)]);
        expect(decoder.decodeFromBoundingBox(box)).to.equal(null);
        decoder.setReaders([scripted([])]);
        expect(decoder.decodeFromBoundingBox(box).codeResult).to.equal(original);
    });

    it('rejects a single match and lines with a different value, start or direction', () => {
        // Each near miss differs in exactly one field. Counting any of them
        // would incorrectly satisfy the two-match requirement.
        expect(decodeWithNeighbors([
            original,
            { ...original, code: '12' },
            { ...original, start: 6 },
            { ...original, direction: -1 },
        ])).to.equal(null);
    });

    it('accepts matches on the first and sixth neighbors despite four misses', () => {
        const result = decodeWithNeighbors([original, null, null, null, null, original]);
        expect(result.codeResult.code).to.equal(original.code);
    });
});

describe('EAN-13 confirmation near a descending 45-degree diagonal', () => {
    it('confirms the first read when pixel rounding switches the sampling axis', () => {
        // EAN-13 0036000291452, with bars parallel to x = y.
        const modules = [
            '101', '0001101', '0111101', '0101111', '0001101', '0001101', '0001101',
            '01010', '1101100', '1110100', '1100110', '1011100', '1001110', '1101100', '101',
        ].join('');
        const image = new ImageWrapper({ x: 500, y: 500 });
        for (let y = 0; y < image.size.y; y++) {
            for (let x = 0; x < image.size.x; x++) {
                const index = Math.floor((x - y + 190) / 4);
                image.data[y * image.size.x + x] = modules[index] === '1' ? 0 : 255;
            }
        }
        // After extension and truncation the center is sampled along y
        // and its first neighbor along x, starting at opposite ends of the code.
        const box = [[123.44, 365.31], [139.44, 381.31], [373.52, 147.25], [357.52, 131.25]];
        const decoder = BarcodeDecoder.create({ readers: ['ean_reader'], debug: {} }, image);
        const reads = sinon.spy(EANReader.prototype, 'decodePattern');
        try {
            expect(decoder.decodeFromBoundingBox(box)).to.have.nested.property('codeResult.code', '0036000291452');
            expect(reads.callCount).to.equal(2);
        } finally {
            reads.restore();
        }
    });
});

describe('Pharmacode at a fractional scan position (#743)', () => {
    // Reproduce the box and Pharmacode 210 from @cangercat's PR #743.
    // Its center is y = 15.5. Bresenham truncates that to row 15. Rounding
    // to 16 before subtracting one would let row 15 confirm itself.
    function decodeRows(rows) {
        const image = new ImageWrapper({ x: 256, y: 32 });
        image.data.fill(255);
        for (const row of rows) {
            let start = row * image.size.x + 74;
            for (const width of [12, 4, 12, 4, 4, 12, 12]) {
                image.data.fill(0, start, start + width);
                start += width + 8; // Eight white pixels between bars.
            }
        }
        const decoder = BarcodeDecoder.create({ readers: ['pharmacode_reader'], debug: {} }, image);
        return decoder.decodeFromBoundingBox([[32, 8], [32, 23], [224, 23], [224, 8]]);
    }

    it('rejects a single row and a row with only one distinct neighbor', () => {
        expect(decodeRows([15])).to.equal(null);
        expect(decodeRows([14, 15])).to.equal(null);
        expect(decodeRows([15, 16])).to.equal(null);
    });

    it('checks rows 14 and 16 to confirm the decode on row 15', () => {
        const spy = sinon.spy(Bresenham, 'getBarcodeLine');
        try {
            expect(decodeRows([14, 15, 16])?.codeResult.code).to.equal('210');
            const sampledRows = spy.getCalls().map((call) => Math.trunc(call.args[1].y));
            expect(sampledRows).to.deep.equal([15, 14, 16]);
        } finally {
            spy.restore();
        }
    });
});

describe('Rotated Pharmacode confirmation', () => {
    const center = 100;
    const tolerance = 1e-8;

    // Exercise the real Pharmacode reader with a known box. Two narrow bars
    // encode 3 in either direction, so rotating the image cannot change the value.
    function decodeAt(degrees, halfHeight = 12) {
        const angle = (degrees * Math.PI) / 180;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const size = 2 * center;
        const image = new ImageWrapper({ x: size, y: size });
        image.data.fill(255);

        // Map each pixel back into the unrotated barcode's coordinates.
        // Each bar is 16 pixels wide, with a 20-pixel gap centered between them.
        const halfGap = 10;
        const barWidth = 16;
        for (let y = -center; y < center; y++) {
            for (let x = -center; x < center; x++) {
                const alongScan = Math.abs(x * cos + y * sin);
                const alongBars = Math.abs(y * cos - x * sin);
                if (alongBars <= halfHeight && alongScan >= halfGap && alongScan < halfGap + barWidth) {
                    image.data[(y + center) * size + x + center] = 0;
                }
            }
        }

        // Rotate the box with the bars. Leave white space at both ends so the
        // reader can find the symbol. Supplying the box bypasses the locator.
        const box = [
            [-75, -12],
            [-75, 12],
            [75, 12],
            [75, -12],
        ].map(([x, y]) => [center + x * cos - y * sin, center + x * sin + y * cos]);
        const decoder = BarcodeDecoder.create({ readers: ['pharmacode_reader'], debug: {} }, image);
        return decoder.decodeFromBoundingBox(box);
    }

    function expectParallelNeighbor(original, neighbor) {
        const dx = neighbor.start.x - original.start.x;
        const dy = neighbor.start.y - original.start.y;

        // Both endpoints must move by the same amount, at least one pixel
        // on one axis, so the new line stays parallel and samples new pixels.
        expect(Math.max(Math.abs(dx), Math.abs(dy))).to.be.at.least(1);
        expect(neighbor.end.x - original.end.x).to.be.closeTo(dx, tolerance);
        expect(neighbor.end.y - original.end.y).to.be.closeTo(dy, tolerance);

        // A zero dot product means the shift is perpendicular to the scan.
        const scanX = original.end.x - original.start.x;
        const scanY = original.end.y - original.start.y;
        expect(dx * scanX + dy * scanY).to.be.closeTo(0, tolerance);
    }

    function sampledLine(call) {
        // getBarcodeLine(image, start, end) receives the two endpoints.
        const [, start, end] = call.args;
        return { start, end };
    }

    for (const angle of [0, 30, 45, 80, 90, 135, 180, 225, 270, 330]) {
        it(`checks both sides of a ${angle} degree scan`, () => {
            const spy = sinon.spy(Bresenham, 'getBarcodeLine');
            try {
                expect(decodeAt(angle)?.codeResult.code).to.equal('3');
                const original = sampledLine(spy.firstCall);
                const first = sampledLine(spy.secondCall);
                const second = sampledLine(spy.thirdCall);
                expectParallelNeighbor(original, first);
                expectParallelNeighbor(original, second);

                // The original line must be halfway between the two neighbors.
                expect((first.start.x + second.start.x) / 2).to.be.closeTo(original.start.x, tolerance);
                expect((first.start.y + second.start.y) / 2).to.be.closeTo(original.start.y, tolerance);
            } finally {
                spy.restore();
            }
        });
    }

    it('rejects a vertical pattern confined to a single column', () => {
        // Only the central column contains the pattern. Shifting along that
        // column would reread it, while shifting sideways finds blank columns.
        expect(decodeAt(90, 0.1)).to.equal(null);
    });
});

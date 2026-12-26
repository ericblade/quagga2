import { expect } from 'chai';
import sinon from 'sinon';
import ImageWrapper from '../../common/image_wrapper';
import BarcodeDecoder from '../barcode_decoder';
import Bresenham from '../bresenham';

describe('Reader-requested neighboring scan lines', () => {
    const original = { code: '123', start: 5, direction: 1 };

    // Isolate the decoder's agreement rules from any particular barcode format.
    // Quagga constructs one reader per test. Its first call returns the original
    // decode, then each call consumes one neighbor. Further attempts miss.
    class ScriptedReader {
        static adjacentLineValidationMatches = 2;

        constructor({ neighbors }) {
            this.results = [original, ...neighbors];
        }

        decodePattern() {
            return this.results.shift() || null;
        }
    }

    before(() => BarcodeDecoder.registerReader('scripted_test_reader', ScriptedReader));

    function decodeWithNeighbors(neighbors) {
        // The decoder needs an image and a candidate box to sample. The scripted
        // reader ignores the pixels, so a blank image and a centered box suffice.
        const image = new ImageWrapper({ x: 100, y: 40 });
        const box = [[10, 10], [10, 30], [90, 30], [90, 10]];
        const reader = { format: 'scripted_test_reader', config: { neighbors } };
        const decoder = BarcodeDecoder.create({ readers: [reader], debug: {} }, image);
        return decoder.decodeFromBoundingBox(box);
    }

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
            const sampledRows = spy.getCalls().map(call => Math.trunc(call.args[1].y));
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
        const angle = degrees * Math.PI / 180;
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
        const box = [[-75, -12], [-75, 12], [75, 12], [75, -12]].map(([x, y]) =>
            [center + x * cos - y * sin, center + x * sin + y * cos]);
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

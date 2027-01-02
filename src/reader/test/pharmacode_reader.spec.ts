import { expect } from 'chai';
import { describe, it } from 'mocha';
import { BarcodeDirection } from '../barcode_reader';
import PharmacodeReader from '../pharmacode_reader';
import type { BarcodeInfo } from '../barcode_reader';

function decodeRuns(widths: number[]) {
    const row = widths.reduce<number[]>((line, width, i) => line.concat(new Array<number>(width).fill(i % 2)), []);
    return new PharmacodeReader().decodePattern(row);
}

describe('Pharmacode inter-bar spacing', () => {
    function readPair(first: number, gap: number, second: number) {
        return decodeRuns([80, first, gap, second, 80])?.code;
    }

    it('rejects the two marks from image-015 even with ample whitespace on both sides', () => {
        expect(readPair(13, 70, 34)).to.equal(undefined);
        expect(readPair(34, 70, 13)).to.equal(undefined);
    });

    it('accepts ordinary mixed-width pairs in either order', () => {
        expect(readPair(13, 25, 34)).to.equal('4');
        expect(readPair(34, 25, 13)).to.equal('5');
    });

    it('allows pixel rounding at the upper limit of the gap', () => {
        // A measured 26 px wide bar could be 27 px. At 2.5 / 1.3 the
        // corresponding gap can be 51.92 px, which can sample as 52 px.
        expect(readPair(10, 50, 26)).to.equal('4');
        expect(readPair(10, 52, 26)).to.equal('4');
        expect(readPair(10, 53, 26)).to.equal(undefined);
    });

    it('does not treat two narrow bars as a measured wide bar', () => {
        expect(readPair(13, 32, 13)).to.equal('3');
    });
});

describe('Pharmacode bar positions', () => {
    it('keeps raw bar boundaries aligned with width errors after smoothing (#787)', () => {
        const result = decodeRuns([100, 10, 15, 11, 15, 10, 100]);
        expect(result?.code).to.equal('7');
        expect(result?.decodedCodes).to.deep.equal([
            {
                code: 0, start: 100, end: 110, error: 0,
            },
            {
                code: 0, start: 125, end: 136, error: 0.1,
            },
            {
                code: 0, start: 151, end: 161, error: 0,
            },
        ]);
    });

    it('counts mixed-width bars from the decoding end on a reverse read', () => {
        // Over half the line is blank on the left, so only the reverse scan succeeds.
        const result = decodeRuns([200, 25, 15, 10, 100]);
        expect(result?.direction).to.equal(BarcodeDirection.Reverse);
        expect(result?.code).to.equal('4');
        expect(result?.decodedCodes).to.deep.equal([
            {
                code: 0, start: 100, end: 110, error: 0,
            },
            {
                code: 1, start: 125, end: 150, error: 0,
            },
        ]);
    });
});

describe('Pharmacode bar width errors', () => {
    function read(widths: number[], gap = 15) {
        const row = new Array<number>(100).fill(0);
        widths.forEach((width, index) => {
            if (index) {
                row.push(...new Array<number>(gap).fill(0));
            }
            row.push(...new Array<number>(width).fill(1));
        });
        row.push(...new Array<number>(100).fill(0));
        const result = new PharmacodeReader().decodePattern(row);
        const bars = result?.decodedCodes as BarcodeInfo[];
        return { code: result?.code, bits: bars.map((bar) => bar.code), errors: bars.map((bar) => bar.error) };
    }

    it('uses the decoded classification for single-width patterns', () => {
        expect(read([10, 10, 10])).to.deep.equal({ code: '7', bits: [0, 0, 0], errors: [0, 0, 0] });
        expect(read([25, 25, 25])).to.deep.equal({ code: '14', bits: [1, 1, 1], errors: [0, 0, 0] });
    });

    it('measures deviations before smoothing can hide them', () => {
        expect(read([10, 11, 10])).to.deep.equal({ code: '7', bits: [0, 0, 0], errors: [0, 0.1, 0] });
    });

    it('measures each wide bar relative to its expected width at either resolution', () => {
        expect(read([10, 25, 10, 25]).errors).to.deep.equal([0, 0, 0, 0]);
        const measured = read([10, 26, 10, 25]);
        expect(measured).to.deep.equal({ code: '20', bits: [0, 1, 0, 1], errors: [0, 0.04, 0, 0] });
        expect(read([20, 52, 20, 50], 30)).to.deep.equal(measured);
    });
});

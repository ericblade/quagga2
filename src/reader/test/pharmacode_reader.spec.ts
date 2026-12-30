import { expect } from 'chai';
import { describe, it } from 'mocha';
import PharmacodeReader from '../pharmacode_reader';

describe('Pharmacode inter-bar spacing', () => {
    function readPair(first: number, gap: number, second: number) {
        const row = [80, first, gap, second, 80]
            .reduce<number[]>((line, width, i) => line.concat(new Array<number>(width).fill(i % 2)), []);
        return new PharmacodeReader().decodePattern(row)?.code;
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

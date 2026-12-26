import { expect } from 'chai';
import { adaptive, midpoint, otsu } from '../scanline_processors';

describe('Scan-line processors', () => {
    const samples = () => ({ min: 20, max: 220, line: [20, 20, 20, 220, 220, 220] });

    it('separates dark bars from light spaces', () => {
        [adaptive, midpoint(), otsu].forEach((processor) => {
            expect(processor(samples()).line).to.deep.equal([1, 1, 1, 0, 0, 0]);
        });
    });

    it('adds the offset to the midpoint and treats equal samples as dark', () => {
        const processor = midpoint(10);
        expect(processor({ min: 20, max: 220, line: [20, 130, 131, 220] }))
            .to.deep.equal({ line: [1, 1, 0, 0], threshold: 130 });
        expect(midpoint(-255)(samples()).threshold).to.equal(0);
        expect(midpoint(255)(samples()).threshold).to.equal(255);
    });

    it('rejects invalid offsets when constructing the processor', () => {
        [NaN, Infinity, -256, 256, '16', null].forEach((offset) => {
            expect(() => midpoint(offset as number)).to.throw(TypeError);
        });
    });
});

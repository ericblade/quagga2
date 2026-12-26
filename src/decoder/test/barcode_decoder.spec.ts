import { expect } from 'chai';
import { describe, it } from 'mocha';
import ImageWrapper from '../../common/image_wrapper';
import BarcodeDecoder from '../barcode_decoder';

describe('Pharmacode adjacent scan lines', () => {
    function decode(rows: number[]) {
        const width = 256;
        const data = new Uint8Array(width * 32).fill(255);
        // Pharmacode 210, with an 8-pixel gap between bars.
        rows.forEach((y) => {
            let offset = y * width + 74;
            [12, 4, 12, 4, 4, 12, 12].forEach((bar) => {
                data.fill(0, offset, offset + bar);
                offset += bar + 8;
            });
        });
        const image = new ImageWrapper({ x: width, y: 32, type: 'XYSize' }, data);
        const decoder = BarcodeDecoder.create({ readers: ['pharmacode_reader'] }, image);
        // The center line at y = 15.5 samples row 15.
        return decoder.decodeFromBoundingBox([[32, 8], [32, 23], [224, 23], [224, 8]]);
    }

    it('does not use the sampled row as its own neighbor', () => {
        expect(decode([15])).to.equal(null);
    });

    it('accepts a matching bar pattern on a distinct row', () => {
        expect(decode([14, 15])).to.have.nested.property('codeResult.code', '210');
        expect(decode([15, 16])).to.have.nested.property('codeResult.code', '210');
    });
});

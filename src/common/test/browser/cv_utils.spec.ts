import { expect } from 'chai';
import { describe, it } from 'mocha';
import { spy } from 'sinon';
import { loadImageArray } from '../../cv_utils';

describe('loadImageArray', () => {
    it('draws once and returns grayscale values for translucent and transparent pixels', async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 1;
        const ctx = canvas.getContext('2d')!;
        const input = ctx.createImageData(2, 1);
        input.data.set([255, 0, 0, 128, 0, 0, 0, 0]);
        ctx.putImageData(input, 0, 0);

        const draw = spy(ctx, 'drawImage');
        const gray = await new Promise<Uint8Array>((resolve) => {
            loadImageArray(canvas.toDataURL(), resolve, canvas);
        });

        expect(draw.callCount).to.equal(1);
        expect(ctx.getImageData(0, 0, 1, 1).data[3]).to.equal(128);
        expect(Array.from(gray)).to.deep.equal([76, 255]);
    });
});

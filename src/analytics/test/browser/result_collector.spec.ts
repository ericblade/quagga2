import { expect } from 'chai';
import { afterEach, describe, it } from 'mocha';
import sinon from 'sinon';
import { ErrorCode } from '../../../quagga/Exception';
import ResultCollector from '../../result_collector';
import type { XYSize } from '../../../../type-definitions/quagga.d';

const size: XYSize = { x: 2, y: 1, type: 'XYSize' };
const codeResult = { code: '423423443', format: 'ean_13' };

describe('ResultCollector canvas', () => {
    afterEach(() => {
        sinon.restore();
    });

    it('never creates a canvas for metadata alone', () => {
        const createElement = sinon.spy(document, 'createElement');
        const collector = ResultCollector.create({ capture: false });
        collector.addResult([12, 34], size, codeResult);
        expect(createElement.calledWith('canvas')).to.equal(false);
    });

    it('creates one canvas on the first accepted read and captures each frame', async () => {
        const createElement = sinon.spy(document, 'createElement');
        const getContext = sinon.spy(HTMLCanvasElement.prototype, 'getContext');
        const collector = ResultCollector.create({
            capture: true,
            willReadFrequently: true,
            blacklist: [{ code: 'excluded' }],
        });
        collector.addResult([0, 0], size, { code: 'excluded' });
        expect(createElement.calledWith('canvas')).to.equal(false);

        collector.addResult([12, 34], size, codeResult);
        collector.addResult([56, 78], size, codeResult);
        expect(createElement.withArgs('canvas').callCount).to.equal(1);
        expect(getContext.firstCall.args).to.deep.equal(['2d', { willReadFrequently: true }]);

        const results = collector.getResults();
        expect(results).to.have.length(2);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const images = await Promise.all(results.map(async ({ frame }) => {
            const image = new Image();
            image.src = frame!;
            await image.decode();
            expect([image.width, image.height]).to.deep.equal([2, 1]);
            ctx.drawImage(image, 0, 0);
            return Array.from(ctx.getImageData(0, 0, 2, 1).data);
        }));
        expect(images).to.deep.equal([
            [12, 12, 12, 255, 34, 34, 34, 255],
            [56, 56, 56, 255, 78, 78, 78, 255],
        ]);
    });

    it('reports an unavailable 2D context without consuming capacity', () => {
        const collector = ResultCollector.create({ capture: true, capacity: 1 });
        const context = sinon.stub(HTMLCanvasElement.prototype, 'getContext').returns(null);
        expect(() => collector.addResult([12, 34], size, codeResult))
            .to.throw().with.property('code', ErrorCode.CANVAS_UNAVAILABLE);
        context.restore();
        collector.addResult([12, 34], size, codeResult);
        expect(collector.getResults()).to.have.length(1);
    });
});

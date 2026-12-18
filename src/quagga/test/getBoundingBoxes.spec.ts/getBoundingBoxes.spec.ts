import { expect } from 'chai';
import { describe, it, beforeEach } from 'mocha';
import Quagga from '../quagga';
import Events from '../../common/events';

// gl-matrix hands back typed arrays; normalise a box to plain [x, y] pairs so it compares cleanly
const corners = (box: any[]): number[][] => box.map((point: any) => [point[0], point[1]]);

// getBoundingBoxes has no coverage with locate: false, so a broken version of it does not break any
// test. With locate: false the whole input frame is the only box, and the pipeline has to feed that
// box to the decoder instead of falling back to decoding the full image.
describe('getBoundingBoxes with locate: false', () => {
    const frame = [[0, 0], [0, 480], [640, 480], [640, 0]];
    let quagga: Quagga;

    beforeEach(() => {
        quagga = new Quagga();
        quagga.context.config = {
            locate: false,
            decoder: { readers: ['ean_reader'] },
            inputStream: { size: 640 },
            locator: { patchSize: 'medium', halfSample: true },
            numOfWorkers: 0,
        } as any;
        quagga.context.boxSize = frame;
        // publishResult shifts results by the input stream offset; zero keeps the boxes as they are
        quagga.context.inputStream = { getTopRight: () => ({ x: 0, y: 0 }) } as any;
    });

    it('returns the frame corners as a single box', () => {
        const boxes = quagga.getBoundingBoxes() as any[];
        expect(boxes).to.have.lengthOf(1);
        expect(corners(boxes[0])).to.deep.equal(frame);
    });

    it('decodes from that box and publishes it as result.boxes', async () => {
        const decoded: any[] = [];
        quagga.context.decoder = {
            decodeFromBoundingBoxes: async (boxes: any) => {
                decoded.push(boxes);
                return { codeResult: { code: '3574660239843' } };
            },
            decodeFromImage: async () => {
                throw new Error('locate: false must not fall back to decodeFromImage');
            },
        };

        let published: any = null;
        Events.once('processed', (result: any) => {
            published = result;
        });

        await quagga.locateAndDecode();

        expect(decoded).to.have.lengthOf(1);
        expect(corners(decoded[0][0])).to.deep.equal(frame);
        expect(published).to.not.equal(null);
        expect(published.codeResult.code).to.equal('3574660239843');
        expect(published.boxes).to.have.lengthOf(1);
        expect(corners(published.boxes[0])).to.deep.equal(frame);
    });
});

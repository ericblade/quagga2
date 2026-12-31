import { expect } from 'chai';
import { describe, it } from 'mocha';
import sinon from 'sinon';
import BarcodeLocator from '../../../locator/barcode_locator';
import Quagga from '../../../quagga';
import FrameGrabber from '../../frame_grabber_browser';
import streams from '../../input_stream/input_stream_browser';
import type { ScanResult } from '../../../QuaggaContext';

describe('FrameGrabber Browser inputStream.halfSample', () => {
    it('draws once and writes every output pixel from complete 2x2 blocks', async () => {
        // A canvas stands in for a live video frame. Leave a spare row and column.
        const source = document.createElement('canvas');
        source.width = 9;
        source.height = 7;
        Object.defineProperties(source, {
            videoWidth: { value: source.width },
            videoHeight: { value: source.height },
        });
        const ctx = source.getContext('2d')!;
        const pixels = ctx.createImageData(9, 7);
        for (let i = 0; i < 9 * 7; i++) {
            pixels.data.set([i * 2, 0, 0, 255], i * 4);
        }
        ctx.putImageData(pixels, 0, 0);

        const stream = streams.createLiveStream(source as unknown as HTMLVideoElement);
        await stream.setInputStream({ type: 'LiveStream', halfSample: true, singleChannel: true });
        stream.trigger('canrecord', []);
        BarcodeLocator.checkImageConstraints(stream, { halfSample: false, patchSize: 'medium' });
        const canvas = document.createElement('canvas');
        const grabber = FrameGrabber.create(stream, canvas);
        expect(grabber.getSize()).to.include({ x: 4, y: 3 });
        expect([canvas.width, canvas.height]).to.deep.equal([9, 7]);

        const draw = sinon.spy(CanvasRenderingContext2D.prototype, 'drawImage');
        try {
            expect(grabber.grab()).to.equal(true);
            expect(draw.callCount).to.equal(1);
            const data: unknown = grabber.getData();
            if (!(data instanceof Uint8Array)) throw new Error('Expected grayscale pixels');
            expect(Array.from(data)).to.deep.equal([
                10, 14, 18, 22,
                46, 50, 54, 58,
                82, 86, 90, 94,
            ]);
        } finally {
            draw.restore();
        }
    });

    it('locates and reads a barcode with both sampling stages enabled', async () => {
        const result = await Quagga.decodeSingle({
            src: '/test/fixtures/codabar/image-003.jpg',
            inputStream: { halfSample: true },
            locator: { halfSample: true, patchSize: 'medium' },
            decoder: { readers: ['codabar_reader'] },
            locate: true,
            numOfWorkers: 0,
        }) as ScanResult | null;
        expect(result?.codeResult?.code).to.equal('C$399.95A');
        expect(result?.boxes).to.include(result?.box);
    });

    for (const halfSample of [false, true]) {
        it(`decodes a cropped image in canvas coordinates with inputStream.halfSample=${halfSample}`, async () => {
            const result = await Quagga.decodeSingle({
                src: '/test/fixtures/code_128/image-015.png',
                inputStream: {
                    size: 0,
                    halfSample,
                    area: {
                        top: '10%',
                        left: '5%',
                        right: '5%',
                        bottom: '10%',
                    },
                },
                decoder: { readers: ['code_128_reader'] },
                locator: { halfSample: false, patchSize: 'medium' },
                locate: false,
                numOfWorkers: 0,
            }) as ScanResult | null;
            expect(result?.codeResult?.code).to.equal('München');
            // Patch alignment leaves a 640x224 region at (36, 31) in both modes.
            expect(result?.box?.[0][0]).to.equal(36);
            expect(result?.box?.[0][1]).to.equal(31);
            expect(result?.box?.[2][0]).to.equal(676);
            expect(result?.box?.[2][1]).to.equal(255);
            expect(result?.line?.[0].y).to.equal(143);
            expect(result?.line?.[1].x).to.equal(676);
        });
    }
});

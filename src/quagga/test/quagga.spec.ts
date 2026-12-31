/* eslint-disable @typescript-eslint/ban-ts-comment */
import { expect } from 'chai';
import { describe, it, beforeEach } from 'mocha';
import ImageWrapper from '../../common/image_wrapper';
import InputStream from '../../input/input_stream/input_stream';
import QuaggaStatic from '../../quagga';
import { ErrorCode } from '../Exception';
import Quagga from '../quagga';
import type { Box, Line } from '../transform';

describe('src/quagga/quagga.ts', () => {
    describe('initialization and frame processing', () => {
        it('uses supplied pixels without a stream and clones the four corners on each frame', () => {
            const scanner = new Quagga();
            scanner.context.config = { locate: false, locator: { patchSize: 'medium', debug: {} } };
            const image = new ImageWrapper({ x: 320, y: 240, type: 'XYSize' });
            scanner.initBuffers(image);
            expect(scanner.context.inputImageWrapper).to.equal(image);
            const first = scanner.getBoundingBoxes()![0];
            const second = scanner.getBoundingBoxes()![0];
            expect(first.map(([x, y]) => [x, y])).to.deep.equal([
                [0, 0],
                [0, 240],
                [320, 240],
                [320, 0],
            ]);
            first.forEach((corner, i) => {
                expect(corner).not.to.equal(second[i]);
                expect(corner).not.to.equal(scanner.context.boxSize![i]);
            });
        });

        it('fails initialization if neither a stream nor pixels are available', () => {
            const scanner = new Quagga();
            scanner.context.config = {};
            expect(() => scanner.initializeData()).to.throw('Input stream not initialized')
                .with.property('code', ErrorCode.NOT_INITIALIZED);
        });

        it('reports a missing frame grabber before attempting a scan', () => {
            const scanner = new Quagga();
            expect(() => scanner.update()).to.throw('Frame grabber not initialized')
                .with.property('code', ErrorCode.NOT_INITIALIZED);
        });

        it('reports a missing local image buffer before grabbing pixels', () => {
            const scanner = new Quagga();
            scanner.context.framegrabber = {
                attachData: () => expect.fail('Unexpected buffer attachment'),
                getSize: () => ({ x: 320, y: 240 }),
                grab: () => expect.fail('Unexpected frame grab'),
            };
            expect(() => scanner.update()).to.throw('Image buffer not initialized')
                .with.property('code', ErrorCode.NOT_INITIALIZED);
        });

        [true, false].forEach((onUIThread) => {
            [true, false].forEach((grabbed) => {
                it(`preserves the update order for onUIThread=${onUIThread} and grab=${grabbed}`, async () => {
                    const scanner = new Quagga();
                    const calls: string[] = [];
                    const image = new ImageWrapper({ x: 320, y: 240, type: 'XYSize' });
                    scanner.context.inputImageWrapper = image;
                    scanner.context.onUIThread = onUIThread;
                    scanner.context.framegrabber = {
                        attachData(data) {
                            expect(data).to.equal(image.data);
                            calls.push('attach');
                        },
                        getSize: () => image.size,
                        grab() {
                            calls.push('grab');
                            return grabbed;
                        },
                    };
                    scanner.locateAndDecode = () => {
                        calls.push('decode');
                        return Promise.resolve();
                    };
                    await scanner.update();
                    const expected = ['attach', 'grab'];
                    if (!onUIThread || grabbed) expected.push('decode');
                    expect(calls).to.deep.equal(expected);
                });
            });
        });
    });

    describe('transformResult', () => {
        let quagga: Quagga;

        beforeEach(() => {
            quagga = new Quagga();
            // Mock the input stream with a non-zero top-right offset
            quagga.context.inputStream = {
                ...InputStream.createImageStream(),
                getTopRight: () => ({ type: 'Point', x: 100, y: 50 }),
            };
        });

        it('scales a shared half-sampled box once before adding the canvas offset', () => {
            quagga.context.inputStream = {
                ...InputStream.createImageStream(),
                sampleScale: 2,
                getTopRight: () => ({ type: 'Point', x: 100, y: 50 }),
            };
            const box: Box = [[1, 2], [1, 12], [21, 12], [21, 2]];
            const line: Line = [{ x: 1, y: 7 }, { x: 21, y: 7 }];
            quagga.transformResult({ boxes: [box], barcodes: [{ box, line }] });
            expect(box).to.deep.equal([[102, 54], [102, 74], [142, 74], [142, 54]]);
            expect(line).to.deep.equal([{ x: 102, y: 64 }, { x: 142, y: 64 }]);
        });

        it('should transform result.box when present', () => {
            const result = {
                box: [[0, 0], [320, 0], [320, 240], [0, 240]] as Box,
            };
            quagga.transformResult(result);
            expect(result.box).to.deep.equal([[100, 50], [420, 50], [420, 290], [100, 290]]);
        });

        it('should transform result.boxes when present', () => {
            const result = {
                boxes: [
                    [[0, 0], [320, 0], [320, 240], [0, 240]] as Box,
                    [[10, 10], [310, 10], [310, 230], [10, 230]] as Box,
                ],
            };
            quagga.transformResult(result);
            expect(result.boxes[0]).to.deep.equal([[100, 50], [420, 50], [420, 290], [100, 290]]);
            expect(result.boxes[1]).to.deep.equal([[110, 60], [410, 60], [410, 280], [110, 280]]);
        });

        it('should NOT double-transform when result.box is same reference as result.boxes[i]', () => {
            // This is the bug fix test case
            // result.box and result.boxes[0] are the SAME object reference
            // The fix ensures we only transform it once
            const sharedBox: Box = [[0, 0], [320, 0], [320, 240], [0, 240]];
            const result = {
                box: sharedBox,
                boxes: [sharedBox], // Same reference as result.box
            };

            quagga.transformResult(result);

            // Should only be transformed once (offset by 100, 50)
            // NOT twice (which would be offset by 200, 100)
            expect(result.box).to.deep.equal([[100, 50], [420, 50], [420, 290], [100, 290]]);
            expect(result.boxes[0]).to.deep.equal([[100, 50], [420, 50], [420, 290], [100, 290]]);
        });

        it('should transform both box and unrelated boxes separately', () => {
            // result.box is a different object from result.boxes entries
            const box1: Box = [[0, 0], [320, 0], [320, 240], [0, 240]];
            const box2: Box = [[10, 10], [310, 10], [310, 230], [10, 230]];
            const result = {
                box: box1,
                boxes: [box2], // Different reference from result.box
            };

            quagga.transformResult(result);

            expect(result.box).to.deep.equal([[100, 50], [420, 50], [420, 290], [100, 290]]);
            expect(result.boxes[0]).to.deep.equal([[110, 60], [410, 60], [410, 280], [110, 280]]);
        });

        it('should not transform anything when offset is zero', () => {
            quagga.context.inputStream = {
                ...InputStream.createImageStream(),
                getTopRight: () => ({ type: 'Point', x: 0, y: 0 }),
            };

            const result = {
                box: [[0, 0], [320, 0], [320, 240], [0, 240]] as Box,
                boxes: [[[10, 10], [310, 10], [310, 230], [10, 230]] as Box],
            };

            quagga.transformResult(result);

            // Should remain unchanged
            expect(result.box).to.deep.equal([[0, 0], [320, 0], [320, 240], [0, 240]]);
            expect(result.boxes[0]).to.deep.equal([[10, 10], [310, 10], [310, 230], [10, 230]]);
        });

        it('should transform result.line when present', () => {
            const result = {
                line: [
                    { x: 10, y: 20 },
                    { x: 100, y: 200 },
                ] satisfies Line,
            };

            quagga.transformResult(result);

            expect(result.line[0]).to.deep.include({ x: 110, y: 70 });
            expect(result.line[1]).to.deep.include({ x: 200, y: 250 });
        });

        it('should NOT double-transform when multiple:true and boxes shared between parent and barcodes', () => {
            // This simulates the multiple:true scenario where:
            // - Parent result has boxes array
            // - Each barcode in barcodes has a box that references the same object in boxes
            const box1: Box = [[0, 0], [320, 0], [320, 240], [0, 240]];
            const box2: Box = [[10, 10], [310, 10], [310, 230], [10, 230]];
            const result = {
                boxes: [box1, box2], // Parent has all boxes
                barcodes: [
                    { box: box1, codeResult: { code: '123' } }, // Same reference as boxes[0]
                    { box: box2, codeResult: { code: '456' } }, // Same reference as boxes[1]
                ],
            };

            quagga.transformResult(result);

            // Each box should only be transformed once (offset by 100, 50)
            // NOT twice (which would happen if parent.boxes and barcode.box both transform)
            expect(result.boxes[0]).to.deep.equal([[100, 50], [420, 50], [420, 290], [100, 290]]);
            expect(result.boxes[1]).to.deep.equal([[110, 60], [410, 60], [410, 280], [110, 280]]);
            expect(result.barcodes[0].box).to.deep.equal([[100, 50], [420, 50], [420, 290], [100, 290]]);
            expect(result.barcodes[1].box).to.deep.equal([[110, 60], [410, 60], [410, 280], [110, 280]]);
        });
    });

    describe('initInputStream', () => {
        it('reports a missing LiveStream viewport through the init callback', () => {
            const quagga = new Quagga();
            quagga.context.config = { inputStream: { type: 'LiveStream', target: '#missing' } };
            quagga.getViewPort = () => null;
            const errors: (Error | undefined)[] = [];
            quagga.initInputStream((err) => errors.push(err));
            expect(errors).to.have.lengthOf(1);
            expect(errors[0]).to.be.instanceOf(Error);
            expect(errors[0]?.message).to.include('inputStream.target');
        });
    });

    describe('canRecord', () => {
        let quagga: Quagga;

        beforeEach(() => {
            quagga = new Quagga();
        });

        it('should call callback with error when initAborted is true', (done) => {
            quagga.context.initAborted = true;
            quagga.canRecord((err?: Error) => {
                expect(err).to.be.instanceOf(Error);
                expect(err?.message).to.equal('Initialization was aborted');
                done();
            });
        });

        it('should call callback with error when config is null', (done) => {
            quagga.context.config = undefined;
            quagga.canRecord((err?: Error) => {
                expect(err).to.be.instanceOf(Error);
                expect(err?.message).to.equal('Configuration not initialized');
                done();
            });
        });

        it('should call callback with error when inputStream is null', (done) => {
            quagga.context.config = { inputStream: { type: 'ImageStream' } };
            quagga.context.inputStream = null;
            quagga.canRecord((err?: Error) => {
                expect(err).to.be.instanceOf(Error);
                expect(err?.message).to.equal('Input stream not initialized');
                done();
            });
        });

        it('should call callback with error when inputStream is not initialized', () => {
            quagga.context.initAborted = false;
            quagga.context.config = { inputStream: { type: 'ImageStream' } };
            // Don't set inputStream, so it will fail with the inputStream error
            let receivedError: Error | undefined;
            quagga.canRecord((err?: Error) => {
                receivedError = err;
            });
            expect(receivedError).to.be.instanceOf(Error);
            expect(receivedError?.message).to.equal('Input stream not initialized');
        });
    });

    describe('stop', () => {
        let quagga: Quagga;

        beforeEach(() => {
            quagga = new Quagga();
        });

        it('should set initAborted to true when framegrabber is not initialized', async () => {
            quagga.context.framegrabber = null;
            await quagga.stop();
            expect(quagga.context.initAborted).to.be.true;
        });

        it('should not set initAborted when framegrabber is initialized', async () => {
            quagga.context.framegrabber = {
                attachData: () => undefined,
                getSize: () => ({ x: 640, y: 480 }),
                grab: () => false,
            };
            quagga.context.initAborted = false;
            await quagga.stop();
            expect(quagga.context.initAborted).to.be.false;
        });
    });

    describe('drawScannerArea', () => {
        it('exposes drawScannerArea as a function', () => {
            expect(QuaggaStatic).to.be.an('object');
            expect(QuaggaStatic).to.have.property('drawScannerArea').that.is.a('function');
        });

        it('calling drawScannerArea without init does not throw', () => {
            // Should be a no-op when not configured
            expect(() => QuaggaStatic.drawScannerArea()).to.not.throw();
        });
    });
});

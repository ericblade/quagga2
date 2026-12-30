import { expect } from 'chai';
import { describe, it, afterEach } from 'mocha';
import sinon from 'sinon';
import { calculatePatchSize } from '../../common/cv_utils';
import ImageWrapper from '../../common/image_wrapper';
import Quagga from '../../quagga/quagga';
import BarcodeLocator from '../barcode_locator';
import { spansBarcode, supportsAngle } from '../refine';

describe('Locator refinement', () => {
    const patch = { index: 0, pos: { x: 0, y: 0 }, rad: Math.PI / 2 };
    const box = [[0, 0], [0, 10], [30, 10], [30, 0]];

    it('requires parallel edges in at least two quadrants within three degrees', () => {
        const image = new ImageWrapper({ x: 40, y: 40, type: 'XYSize' });
        expect(supportsAngle(image, patch, 40, 1)).to.equal(false);
        for (let y = 0; y < 40; y++) {
            for (let x = 0; x < 16; x++) image.data[y * 40 + x] = x % 4 < 2 ? 255 : 0;
            if (y === 15) expect(supportsAngle(image, patch, 40, 1)).to.equal(false);
        }
        expect(supportsAngle(image, patch, 20, 2)).to.equal(true);
        const tilted = (degrees: number) => ({ ...patch, rad: patch.rad + (degrees * Math.PI) / 180 });
        expect(supportsAngle(image, tilted(178), 40, 1)).to.equal(true);
        expect(supportsAngle(image, tilted(4), 40, 1)).to.equal(false);
    });

    it('requires two thirds of the original scan width, even after rotation', () => {
        const patches = [patch, { ...patch, pos: { x: 10, y: 0 } }];
        expect(spansBarcode(box, patches, 10, 1)).to.equal(true);
        expect(spansBarcode(box, patches, 9, 1)).to.equal(false);
        expect(spansBarcode(box.map(([x, y]) => [y, x]), patches, 10, 1)).to.equal(false);
    });

    it('fits a tighter box to connected stripes without changing the input pixels', () => {
        const image = new ImageWrapper({ x: 400, y: 400, type: 'XYSize' });
        BarcodeLocator.init(image, { patchSize: 'medium', halfSample: false, debug: { boxFromPatches: {} } });
        const size = calculatePatchSize('medium', image.size).x as number;
        const columns = Math.floor(image.size.x / size);
        // Three rows of patches. The top row has no supporting edges.
        const group = Array.from({ length: 18 }, (_, i) => {
            const x = 2 + (i % 6);
            const y = 2 + Math.floor(i / 6);
            return {
                ...patch, vec: [0, 1], index: y * columns + x, pos: { x: x * size, y: y * size },
            };
        });
        for (let y = 3 * size; y < 5 * size; y++) {
            for (let x = 0; x < 400; x++) image.data[y * 400 + x] = x % 4 < 2 ? 255 : 0;
        }
        const pixels = image.data.slice();
        const original = [[2, 2], [2, 5], [8, 5], [8, 2]].map((point) => point.map((v) => v * size));
        const [candidate] = BarcodeLocator.refine([original], [group], image);
        expect(candidate.index).to.equal(0);
        expect(Math.min(...candidate.box.map((point) => point[1]))).to.be.closeTo(3 * size, 0.001);
        expect(image.data.every((value, i) => pixels[i] === value)).to.equal(true);
    });

    describe('retry policy', () => {
        const sandbox = sinon.createSandbox();
        afterEach(() => sandbox.restore());

        function setup(enabled = true, multiple = false) {
            const scanner = new Quagga();
            scanner.context.config = { locate: true, locator: { refineOnMiss: enabled }, decoder: { multiple } };
            const original = [box, box.slice()];
            const refined = [[0, 0], [0, 8], [30, 8], [30, 0]];
            const locate = sandbox.stub(BarcodeLocator, 'locate').callsFake((groups) => {
                groups?.push([patch], [patch]);
                return original;
            });
            const refine = sandbox.stub(BarcodeLocator, 'refine').returns([{ index: 1, box: refined }]);
            const decode = sandbox.stub().returns({ barcodes: original.map((item) => ({ box: item })) });
            const image = sandbox.stub().resolves(null);
            scanner.context.inputImageWrapper = new ImageWrapper({ x: 40, y: 40, type: 'XYSize' });
            scanner.context.decoder = {
                decodeFromBoundingBoxes: decode,
                decodeFromImage: image,
                registerReader: sandbox.stub(),
                setReaders: sandbox.stub(),
            };
            const publish = sandbox.stub(scanner, 'publishResult');
            return {
                scanner, locate, refine, decode, image, publish, refined, original,
            };
        }

        it('tries the image reader directly when localization finds no boxes', async () => {
            const {
                scanner, locate, decode, image, publish,
            } = setup();
            locate.returns(null);
            const hit = { codeResult: { code: 'image' } };
            image.resolves(hit);
            await scanner.locateAndDecode();
            expect(decode.called).to.equal(false);
            expect(image.calledOnce).to.equal(true);
            expect(publish.calledOnce).to.equal(true);
            expect(publish.firstCall.args[0]).to.equal(hit);
        });

        it('tries image decoding once after refinement misses and keeps the image reader boxes', async () => {
            const {
                scanner, decode, image, publish,
            } = setup();
            const hit = { codeResult: { code: 'image' }, boxes: [box] };
            image.resolves(hit);
            await scanner.locateAndDecode();
            expect(decode.calledTwice).to.equal(true);
            expect(image.calledOnce).to.equal(true);
            expect(image.calledAfter(decode)).to.equal(true);
            expect(publish.calledOnce).to.equal(true);
            expect(publish.firstCall.args[0]).to.deep.equal(hit);
        });

        it('skips refinement with the option off', async () => {
            const { scanner, refine, locate } = setup(false);
            await scanner.locateAndDecode();
            expect(locate.firstCall.args[0]).to.equal(undefined);
            expect(refine.called).to.equal(false);
        });

        it('skips refinement after a single-mode hit', async () => {
            const {
                scanner, refine, decode, image,
            } = setup();
            decode.returns({ codeResult: { code: 'first' } });
            await scanner.locateAndDecode();
            expect(refine.called).to.equal(false);
            expect(image.called).to.equal(false);
        });

        it('refines only missed boxes and appends image matches after the recovered boxes', async () => {
            const {
                scanner, decode, refine, image, publish, refined,
            } = setup(true, true);
            const first = { box, codeResult: { code: 'first' } };
            const second = { box: refined, codeResult: { code: 'second' } };
            const third = { codeResult: { code: 'third' } };
            decode.onFirstCall().returns({ barcodes: [first, { box }] });
            decode.onSecondCall().returns({ barcodes: [second] });
            image.resolves({ barcodes: [third] });
            await scanner.locateAndDecode();
            expect(refine.firstCall.args[1]).to.deep.equal([[], [patch]]);
            expect(decode.secondCall.args[0]).to.deep.equal([refined]);
            expect(image.calledOnce).to.equal(true);
            expect(publish.calledOnce).to.equal(true);
            expect(publish.firstCall.args[0]).to.deep.equal({
                boxes: [box, refined], barcodes: [first, second, third],
            });
        });

        it('does not repeat a decode when no box changed', async () => {
            const { scanner, refine, decode } = setup();
            refine.returns([]);
            await scanner.locateAndDecode();
            expect(decode.calledOnce).to.equal(true);
        });

        it('publishes the original boxes once if the retry misses', async () => {
            const {
                scanner, decode, image, publish, original,
            } = setup();
            const before = original.slice();
            await scanner.locateAndDecode();
            expect(decode.calledTwice).to.equal(true);
            expect(image.calledOnce).to.equal(true);
            expect(publish.calledOnce).to.equal(true);
            expect(publish.firstCall.args[0]?.boxes).to.deep.equal(before);
            expect(publish.firstCall.args[0]?.barcodes).to.deep.equal(before.map((item) => ({ box: item })));
        });

        [false, true].forEach((multiple) => {
            it(`updates only the recovered box with multiple=${multiple}`, async () => {
                const {
                    scanner, decode, image, publish, refined,
                } = setup(true, multiple);
                const hit = { box: refined, codeResult: { code: 'retry' } };
                decode.onSecondCall().returns(multiple ? { barcodes: [hit] } : hit);
                await scanner.locateAndDecode();
                expect(decode.secondCall.args[0]).to.deep.equal([refined]);
                expect(image.called).to.equal(multiple);
                expect(publish.calledOnce).to.equal(true);
                const result = publish.firstCall.args[0];
                expect(result?.boxes).to.deep.equal([box, refined]);
                expect(multiple ? result?.barcodes?.[1] : result).to.equal(hit);
            });
        });
    });
});

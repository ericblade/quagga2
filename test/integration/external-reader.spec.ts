import { expect } from 'chai';
import sinon from 'sinon';
import BarcodeLocator from '../../src/locator/barcode_locator';
import Quagga from '../../src/quagga';
import BarcodeReader from '../../src/reader/barcode_reader';
import TestExternalCode128Reader from '../../src/reader/test_external_code_128_reader';
import { runDecoderTestBothHalfSample, generateConfig } from './helpers';

describe('Whole-image reader fallback', () => {
    const readImage = sinon.stub();
    const readSecondImage = sinon.stub();
    const readerName = 'external_image_reader';
    const secondName = 'second_image_reader';
    const imageReaders = [{ format: readerName, config: {} }, { format: secondName, config: {} }];
    const src = (typeof window === 'undefined' ? '' : '/') + 'test/fixtures/code_39/image-010.jpg';

    class ImageReader extends BarcodeReader {
        decodeImage = readImage;

        decode() {
            return null;
        }
    }

    class SecondImageReader extends ImageReader {
        decodeImage = readSecondImage;
    }

    before(() => {
        Quagga.registerReader(readerName, ImageReader);
        Quagga.registerReader(secondName, SecondImageReader);
    });
    beforeEach(() => {
        readImage.reset();
        readSecondImage.reset();
        readSecondImage.resolves(null);
        readImage.resolves({ codeResult: { code: 'image', format: 'test' } });
    });

    // decodeSingle forwards the processed event to both its callback and its promise.
    async function scanFrame(locate: boolean, multiple: boolean) {
        const processed = sinon.spy();
        const detected = sinon.spy();
        const callback = sinon.spy();
        Quagga.onProcessed(processed);
        Quagga.onDetected(detected);
        try {
            const result = await Quagga.decodeSingle({
                src, locate, numOfWorkers: 0, decoder: { multiple, readers: imageReaders },
            }, callback);
            expect(processed.calledOnce).to.equal(true);
            expect(processed.firstCall.args[0]).to.equal(result);
            expect(callback.calledOnce).to.equal(true);
            expect(callback.firstCall.args[0]).to.equal(result);
            return { result, detected };
        } finally {
            Quagga.offProcessed(processed);
            Quagga.offDetected(detected);
        }
    }

    it('publishes null when neither the locator nor the image readers find a match', async () => {
        readImage.resolves(null);
        const locate = sinon.stub(BarcodeLocator, 'locate').returns(null);
        try {
            const { result, detected } = await scanFrame(true, false);
            expect(result).to.equal(null);
            expect(detected.called).to.equal(false);
        } finally {
            locate.restore();
        }
    });

    it('publishes an empty wrapper for a single miss and box-only entries in multiple mode', async () => {
        readImage.resolves(null);
        const single = await scanFrame(false, false);
        expect(single.result.barcodes).to.deep.equal([]);
        expect(single.result.boxes).to.have.length(1);
        expect(single.detected.called).to.equal(false);

        const multiple = await scanFrame(false, true);
        expect(multiple.result).to.have.length(1);
        expect(multiple.result[0]).to.have.keys('box');
        expect(multiple.detected.called).to.equal(false);
    });

    for (const locate of [true, false]) {
        it(`awaits the image reader once after a scan-line miss with locate=${locate}`, async () => {
            const { result, detected } = await scanFrame(locate, false);
            expect(detected.calledOnce).to.equal(true);
            expect(detected.firstCall.args[0]).to.equal(result);
            expect(result).not.to.have.property('line');
            expect(readImage.calledOnce).to.equal(true);
            expect(readSecondImage.called).to.equal(false);
            expect(readImage.firstCall.args[0].data.length).to.be.greaterThan(0);
            expect(result?.codeResult?.code).to.equal('image');
            expect(result?.boxes).to.have.length.greaterThan(0);
        });
    }

    it('still tries image decoding when scan-line processing is disabled', async () => {
        const result = await Quagga.decodeSingle({
            src, locate: false, numOfWorkers: 0,
            decoder: { readers: [{ format: readerName, config: {} }], scanlineProcessors: [] },
        });
        expect(readImage.calledOnce).to.equal(true);
        expect(result?.codeResult?.code).to.equal('image');
    });

    it('keeps a successful scan-line result without calling the image reader', async () => {
        const result = await Quagga.decodeSingle({
            src, locate: true, numOfWorkers: 0, decoder: { readers: [{ format: readerName, config: {} }, 'code_39_reader'] },
        });
        expect(result?.codeResult?.code).to.equal('CODE39');
        expect(readImage.called).to.equal(false);
    });

    it('collects all image matches after a scan-line hit in multiple mode, including duplicates', async () => {
        const duplicate = { codeResult: { code: 'CODE39', format: 'code_39' } };
        const other = { codeResult: { code: 'second', format: 'test' } };
        readSecondImage.resolves({ barcodes: [duplicate, other] });
        const results = await Quagga.decodeSingle({
            src, locate: true, numOfWorkers: 0,
            decoder: { multiple: true, readers: [...imageReaders, 'code_39_reader'] },
        });
        expect(readImage.calledOnce).to.equal(true);
        expect(readSecondImage.calledOnce).to.equal(true);
        expect(readSecondImage.calledAfter(readImage)).to.equal(true);
        expect(Array.isArray(results)).to.equal(true);
        expect(results[0].codeResult.code).to.equal('CODE39');
        expect(results.slice(-3)).to.deep.equal([{ codeResult: { code: 'image', format: 'test' } }, duplicate, other]);
    });

    it('keeps the missed box and continues past an unsuccessful image reader in multiple mode', async () => {
        readImage.resolves(null);
        const hit = { codeResult: { code: 'second', format: 'test' } };
        readSecondImage.resolves(hit);
        const { result: results, detected } = await scanFrame(false, true);
        expect(detected.calledOnce).to.equal(true);
        expect(detected.firstCall.args[0]).to.equal(results);
        expect(results).to.have.length(2);
        expect(results[0]).to.have.keys('box');
        expect(results[1]).to.deep.equal(hit);
    });

    it('returns only image matches when the locator finds no boxes in multiple mode', async () => {
        const locate = sinon.stub(BarcodeLocator, 'locate').returns(null);
        try {
            const results = await Quagga.decodeSingle({
                src, locate: true, numOfWorkers: 0, decoder: { multiple: true, readers: imageReaders },
            });
            expect(results).to.deep.equal([{ codeResult: { code: 'image', format: 'test' } }]);
            expect(readSecondImage.calledOnce).to.equal(true);
        } finally {
            locate.restore();
        }
    });
});

describe('External Reader Test, using test external code_128 reader', () => {
    // NOTE: This test demonstrates the external reader plugin API.
    // We intentionally reuse Code 128 fixtures to check that a reader registered
    // through Quagga.registerReader decodes them just like the built-in reader.
    describe('works', () => {
        const readerName = 'external_code_128_reader';
        before(() => {
            Quagga.registerReader(readerName, TestExternalCode128Reader);
        });
        // Note: FNC1 characters are represented as ASCII 29 (Group Separator, \x1D or \u001d)
        // These are used in GS1-128 barcodes as field separators
        const FNC1 = String.fromCharCode(29);
        const externalCode128TestSet = [
            { 'name': 'image-001.jpg', 'result': '0001285112001000040801', format: 'code_128' },
            { 'name': 'image-002.jpg', 'result': 'FANAVF14617104', format: 'code_128' },
            { 'name': 'image-003.jpg', 'result': '673023', format: 'code_128' },
            { 'name': 'image-004.jpg', 'result': '010210150301625334', format: 'code_128' },
            { 'name': 'image-005.jpg', 'result': '419055603900009001012999', format: 'code_128' },
            { 'name': 'image-006.jpg', 'result': '419055603900009001012999', format: 'code_128' },
            // GS1-128 barcode with FNC1 characters as field separators
            { 'name': 'image-007.jpg', 'result': `${FNC1}42095747${FNC1}9499907123456123456781`, format: 'code_128' },
            { 'name': 'image-008.jpg', 'result': '1020185021797280784055', format: 'code_128' },
            { 'name': 'image-009.jpg', 'result': '0001285112001000040801', format: 'code_128' },
            { 'name': 'image-010.jpg', 'result': '673023', format: 'code_128' },
            {
                name: 'image-011.png', result: '33c64780-a9c0-e92a-820c-fae7011c11e2', format: 'code_128',
                settings: () => ({ inputStream: { size: 0 } }),
            },
        ];
        runDecoderTestBothHalfSample('code_128_external', (halfSample) => generateConfig({
            inputStream: {
                singleChannel: false,
            },
            locator: {
                halfSample,
            },
            decoder: {
                // The object form accepts registered names outside the built-in reader union.
                readers: [{ format: readerName, config: { supplements: [] } }],
            },
        }), externalCode128TestSet, 'code_128'); // Use code_128 fixture path
    });
});

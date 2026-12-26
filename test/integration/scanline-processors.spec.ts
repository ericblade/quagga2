import { expect } from 'chai';
import sinon from 'sinon';
import Quagga from '../../src/quagga';
import Bresenham from '../../src/decoder/bresenham';
import { resolveScanlineProcessors } from '../../src/decoder/scanline_processors';
import type { QuaggaJSScanlineProcessor, QuaggaJSScanlineFunction } from '../../type-definitions/quagga';
import { generateConfig, runDecoderTest } from './helpers';

describe('Scan-line processor order', () => {
    const prefix = typeof window === 'undefined' ? '' : '/';
    const { adaptive, midpoint, otsu } = Quagga.ScanlineProcessors;

    function scan(scanlineProcessors?: QuaggaJSScanlineProcessor[]) {
        return Quagga.decodeSingle({
            src: prefix + 'test/fixtures/no_code/image-001.jpg',
            locate: false,
            decoder: { readers: ['ean_reader'], scanlineProcessors, scanlineExtensions: [0.1] },
        });
    }

    it('defaults to adaptive followed by all five midpoint passes', () => {
        expect(resolveScanlineProcessors()).to.deep.equal(resolveScanlineProcessors(['adaptive', 'midpoint']));
    });

    it('expands the named midpoint in order', () => {
        const thresholds = resolveScanlineProcessors(['midpoint']).map(process =>
            process({ line: [0, 200], min: 0, max: 200 }).threshold);
        expect(thresholds).to.deep.equal([100, 148, 164, 76, 116]);
    });

    it('preserves functions, names and repeated factories in order', () => {
        const first = midpoint(-24);
        const second = midpoint(48);
        expect(resolveScanlineProcessors([first, 'adaptive', second, 'otsu']))
            .to.deep.equal([first, adaptive, second, otsu]);
    });

    it('replaces defaults and isolates grayscale samples between retries', async () => {
        const spy = sinon.spy(Bresenham, 'getBarcodeLine');
        const first = sinon.spy(({ line }) => ({ line: line.fill(0) }));
        const retry = sinon.spy(({ line }) => ({ line: line.map(() => 0) }));
        try {
            await scan([first, retry, retry]);
            expect(first.callCount).to.equal(16);
            expect(retry.callCount).to.equal(32);
            expect(spy.callCount).to.equal(32);
            expect(retry.firstCall.args[0].line).to.deep.equal(retry.getCall(16).args[0].line);
            expect(retry.firstCall.args[0].line).not.to.equal(retry.getCall(16).args[0].line);
        } finally {
            spy.restore();
        }
    });

    it('keeps located boxes and skips all sampling for an empty processor list', async () => {
        const spy = sinon.spy(Bresenham, 'getBarcodeLine');
        try {
            const result = await Quagga.decodeSingle({
                src: prefix + 'test/fixtures/code_128/image-001.jpg',
                locate: true,
                decoder: { readers: ['code_128_reader'], scanlineProcessors: [] },
            });
            expect(result.boxes).to.be.an('array').that.is.not.empty;
            expect(result.codeResult).to.be.undefined;
            expect(spy.callCount).to.equal(0);
        } finally {
            spy.restore();
        }
    });

    it('rejects unknown names, objects and an uncalled factory', async () => {
        for (const entry of ['unknown', { name: 'adaptive' }, midpoint]) {
            const error = await scan([entry as unknown as QuaggaJSScanlineProcessor]).catch(err => err);
            expect(error).to.be.instanceOf(TypeError);
        }
    });

    it('rejects decodeSingle when a processor throws', async () => {
        const failure = new Error('custom processor failed');
        const error = await scan([() => { throw failure; }]).catch(err => err);
        expect(error).to.equal(failure);
    });

    it('reads the returned binary line and stops on success', async () => {
        const unused = sinon.spy(adaptive);
        const result = await Quagga.decodeSingle({
            src: prefix + 'test/fixtures/code_128/image-001.jpg',
            inputStream: { size: 800 },
            decoder: {
                readers: ['code_128_reader'],
                scanlineProcessors: [(samples: Parameters<QuaggaJSScanlineFunction>[0]) => adaptive({ ...samples, line: samples.line.slice() }), unused],
            },
        });
        expect(result.codeResult.code).to.equal('0001285112001000040801');
        expect(unused.called).to.equal(false);
    });

    runDecoderTest('code_39_vin', generateConfig({
        inputStream: { size: 2200 },
        locator: { halfSample: false },
        decoder: {
            readers: ['code_39_vin_reader'],
            scanlineProcessors: ['adaptive', midpoint(), midpoint(48)],
        },
    }), [
        { name: 'image-008.jpg', result: 'WMEEJ3BA4DK652562', format: 'code_39_vin' },
    ], 'raise the midpoint cutoff');

    runDecoderTest('upc_e', generateConfig({
        locator: { halfSample: false },
        decoder: {
            readers: ['upc_e_reader'],
            scanlineProcessors: ['adaptive', midpoint(), midpoint(-24)],
        },
    }), [
        { name: 'image-010.jpg', result: '01264904', format: 'upc_e' },
    ], 'lower the midpoint cutoff');
});

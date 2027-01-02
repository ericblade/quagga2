import { expect } from 'chai';
import {
    describe,
    beforeEach,
    afterEach,
    it,
} from 'mocha';
import sinon, { SinonSpy } from 'sinon';
import { XYSize, QuaggaJSResultCollector } from '../../../../type-definitions/quagga.d';
import ImageDebug from '../../../common/image_debug';
import ResultCollector from '../../result_collector';

interface MockCanvas {
    getContext(): object;
    height: number;
    toDataURL: sinon.SinonSpy;
    width: number;
}

let canvasMock: MockCanvas;
let imageSize: XYSize;
let config: QuaggaJSResultCollector;

describe('Result Collector', () => {
    beforeEach(() => {
        imageSize = { x: 320, y: 240, type: 'XYSize' };
        config = {
            capture: true,
            capacity: 20,
            blacklist: [{ code: '3574660239843', format: 'ean_13' }],
            filter(): boolean {
                return true;
            },
        };
        canvasMock = {
            getContext(): object {
                return {};
            },
            toDataURL: sinon.spy(() => 'data:image/png;base64,AAAA'),
            width: 0,
            height: 0,
        };
        sinon.stub(document, 'createElement').callsFake((type) => {
            if (type === 'canvas') {
                return canvasMock as unknown as HTMLElement; // forcing type, eh
            }
            return undefined as unknown as HTMLElement;
        });
    });

    afterEach(() => {
        (document.createElement as SinonSpy).restore();
    });

    describe('create', () => {
        it('should return a new collector without allocating a canvas eagerly', () => {
            ResultCollector.create(config);
            expect((document.createElement as SinonSpy).called).to.be.equal(false);
        });
    });

    describe('addResult', () => {
        beforeEach(() => {
            sinon.stub(ImageDebug, 'drawImage').callsFake(() => true);
        });

        afterEach(() => {
            (ImageDebug.drawImage as SinonSpy).restore();
        });

        it('should not add result if capacity is full', () => {
            config.capacity = 1;
            const collector = ResultCollector.create(config);
            collector.addResult([], imageSize, {});
            collector.addResult([], imageSize, {});
            collector.addResult([], imageSize, {});
            expect(collector.getResults()).to.have.length(1);
            expect((document.createElement as SinonSpy).calledOnce).to.be.equal(true);
        });

        it('should only add results which match constraints and allocate canvas once', () => {
            const collector = ResultCollector.create(config);

            collector.addResult([], imageSize, { code: '423423443', format: 'ean_13' });
            collector.addResult([], imageSize, { code: '3574660239843', format: 'ean_13' });
            collector.addResult([], imageSize, { code: '3574660239843', format: 'code_128' });

            const results = collector.getResults();
            expect(results).to.have.length(2);

            expect(results.map((result) => result.codeResult)).to.deep.equal([
                { code: '423423443', format: 'ean_13' },
                { code: '3574660239843', format: 'code_128' },
            ]);
            expect(results[0].frame).to.equal('data:image/png;base64,AAAA');
            expect((document.createElement as SinonSpy).calledOnce).to.be.equal(true);
            expect((document.createElement as SinonSpy).getCall(0).args[0]).to.equal('canvas');
        });

        it('should omit the frame and avoid allocating a canvas when capture is disabled', () => {
            config.capture = false;
            const collector = ResultCollector.create(config);
            const codeResult = { code: '423423443', format: 'ean_13' };
            collector.addResult([], imageSize, codeResult);
            expect(collector.getResults()).to.deep.equal([{ codeResult }]);
            expect((document.createElement as SinonSpy).called).to.be.equal(false);
        });

        it('should add result if no filter is set', () => {
            delete config.filter;
            const collector = ResultCollector.create(config);

            collector.addResult([], imageSize, { code: '423423443', format: 'ean_13' });
            expect(collector.getResults()).to.have.length(1);
        });

        it('should not add results or allocate a canvas if filter returns false', () => {
            config.filter = (): boolean => (false);
            const collector = ResultCollector.create(config);

            collector.addResult([], imageSize, { code: '423423443', format: 'ean_13' });
            expect(collector.getResults()).to.have.length(0);
            expect((document.createElement as SinonSpy).called).to.be.equal(false);
        });

        it('should add result if no blacklist is set', () => {
            delete config.blacklist;
            const collector = ResultCollector.create(config);

            collector.addResult([], imageSize, { code: '3574660239843', format: 'ean_13' });
            expect(collector.getResults()).to.have.length(1);
        });
    });
});

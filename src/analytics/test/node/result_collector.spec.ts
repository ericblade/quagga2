import { expect } from 'chai';
import {
    describe,
    it,
} from 'mocha';
import { XYSize } from '../../../../type-definitions/quagga.d';
import ResultCollector from '../../result_collector';

const imageSize: XYSize = { x: 320, y: 240, type: 'XYSize' };

describe('Result Collector (node)', () => {
    it('should create collectors without requiring document', () => {
        expect(typeof document).to.equal('undefined');
        expect(() => ResultCollector.create({})).to.not.throw();
        expect(() => ResultCollector.create({ capture: false })).to.not.throw();
        expect(() => ResultCollector.create({ capture: true })).to.not.throw();
    });

    it('should preserve capacity and results if capture fails because document is unavailable', () => {
        const collector = ResultCollector.create({
            capture: true,
            capacity: 1,
        });
        expect(() => collector.addResult([], imageSize, { code: '1', format: 'ean_13' })).to.throw(ReferenceError);
        expect(collector.getResults()).to.have.length(0);
        // Capacity was not decremented on the failed capture, so the next accepted capture still attempts allocation.
        expect(() => collector.addResult([], imageSize, { code: '2', format: 'ean_13' })).to.throw(ReferenceError);
    });
});

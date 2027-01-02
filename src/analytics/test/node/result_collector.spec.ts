import { expect } from 'chai';
import { describe, it } from 'mocha';
import { ErrorCode } from '../../../quagga/Exception';
import ResultCollector from '../../result_collector';

describe('ResultCollector in Node', () => {
    it('reports unsupported frame capture when the collector is created', () => {
        expect(() => ResultCollector.create({ capture: true }))
            .to.throw('capture').with.property('code', ErrorCode.CANVAS_UNAVAILABLE);
    });
});

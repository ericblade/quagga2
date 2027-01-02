import { expect } from 'chai';
import { describe, it } from 'mocha';
import ResultCollector from '../result_collector';
import type { XYSize } from '../../../type-definitions/quagga.d';

const size: XYSize = { x: 1, y: 1, type: 'XYSize' };
const codeResult = { code: '3574660239843', format: 'ean_13' };

describe('ResultCollector metadata', () => {
    it('stores the first 20 reads by default, including repeats, without frames', () => {
        const collector = ResultCollector.create({});
        for (let i = 0; i < 20; i++) {
            collector.addResult([0], size, codeResult);
        }
        collector.addResult([0], size, { code: 'later' });
        expect(collector.getResults()).to.deep.equal(Array(20).fill({ codeResult }));
    });

    it('only counts accepted reads towards capacity', () => {
        const collector = ResultCollector.create({
            capture: false,
            capacity: 2,
            blacklist: [codeResult],
            filter: (result) => result.format !== 'code_39',
        });
        const sameCode = { ...codeResult, format: 'code_128' };
        const sameFormat = { ...codeResult, code: '423423443' };

        collector.addResult([0], size, codeResult);
        collector.addResult([0], size, { code: 'ABC', format: 'code_39' });
        collector.addResult([0], size, sameCode);
        collector.addResult([0], size, sameFormat);
        collector.addResult([0], size, sameCode);
        expect(collector.getResults()).to.deep.equal([
            { codeResult: sameCode },
            { codeResult: sameFormat },
        ]);
    });

    it('respects an explicit zero capacity', () => {
        const collector = ResultCollector.create({ capacity: 0 });
        collector.addResult([0], size, codeResult);
        expect(collector.getResults()).to.deep.equal([]);
    });
});

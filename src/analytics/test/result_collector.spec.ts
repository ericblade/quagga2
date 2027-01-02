import { expect } from 'chai';
import {
    describe,
    it,
} from 'mocha';
import { XYSize } from '../../../type-definitions/quagga.d';
import ResultCollector from '../result_collector';

const imageSize: XYSize = { x: 320, y: 240, type: 'XYSize' };

describe('Result Collector (universal)', () => {
    it('should create collectors without errors regardless of environment', () => {
        expect(() => ResultCollector.create({})).to.not.throw();
        expect(() => ResultCollector.create({ capture: false })).to.not.throw();
        expect(() => ResultCollector.create({ capture: true })).to.not.throw();
    });

    it('should collect metadata without frames when capture is omitted or false', () => {
        const collector = ResultCollector.create({});
        const codeResult = { code: '423423443', format: 'ean_13' };
        collector.addResult([], imageSize, codeResult);
        expect(collector.getResults()).to.deep.equal([{ codeResult }]);
        expect('frame' in collector.getResults()[0]).to.equal(false);

        const nonCapturing = ResultCollector.create({ capture: false });
        nonCapturing.addResult([], imageSize, codeResult);
        expect(nonCapturing.getResults()).to.deep.equal([{ codeResult }]);
    });

    it('should default capacity to 20 and retain repeated reads separately', () => {
        const collector = ResultCollector.create({});
        const codeResult = { code: '423423443', format: 'ean_13' };
        for (let i = 0; i < 25; i++) {
            collector.addResult([], imageSize, codeResult);
        }
        expect(collector.getResults()).to.have.length(20);
    });

    it('should respect explicit capacity including 0 and not consume capacity on rejected results', () => {
        const zeroCollector = ResultCollector.create({ capacity: 0 });
        zeroCollector.addResult([], imageSize, { code: '1', format: 'ean_13' });
        expect(zeroCollector.getResults()).to.have.length(0);

        const collector = ResultCollector.create({
            capacity: 1,
            blacklist: [{ code: 'blocked', format: 'ean_13' }],
            filter: (result) => result.code !== 'filtered',
        });
        collector.addResult([], imageSize, { code: 'blocked', format: 'ean_13' });
        collector.addResult([], imageSize, { code: 'filtered', format: 'ean_13' });
        expect(collector.getResults()).to.have.length(0);

        collector.addResult([], imageSize, { code: 'accepted', format: 'ean_13' });
        collector.addResult([], imageSize, { code: 'extra', format: 'ean_13' });
        expect(collector.getResults()).to.deep.equal([
            { codeResult: { code: 'accepted', format: 'ean_13' } },
        ]);
    });

    it('should filter by blacklist matching all keys on each blacklist entry', () => {
        const collector = ResultCollector.create({
            blacklist: [{ code: '3574660239843', format: 'ean_13' }],
        });
        collector.addResult([], imageSize, { code: '3574660239843', format: 'ean_13' });
        collector.addResult([], imageSize, { code: '3574660239843', format: 'code_128' });
        expect(collector.getResults()).to.deep.equal([
            { codeResult: { code: '3574660239843', format: 'code_128' } },
        ]);
    });

    it('should not throw or store entries when capture is true and results are rejected', () => {
        const collector = ResultCollector.create({
            capture: true,
            blacklist: [{ code: 'blocked', format: 'ean_13' }],
            filter: (result) => result.code !== 'filtered',
        });
        expect(() => collector.addResult([], imageSize, { code: 'blocked', format: 'ean_13' })).to.not.throw();
        expect(() => collector.addResult([], imageSize, { code: 'filtered', format: 'ean_13' })).to.not.throw();
        expect(collector.getResults()).to.have.length(0);
    });
});

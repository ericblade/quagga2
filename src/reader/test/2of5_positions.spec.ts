import { expect } from 'chai';
import { describe, it } from 'mocha';
import TwoOfFiveReader from '../2of5_reader';
import { Barcode, BarcodeDirection, BarcodePosition } from '../barcode_reader';
import I2of5Reader from '../i2of5_reader';

function scanLine(groups: string[], direction: BarcodeDirection) {
    // Alternating runs start with the quiet zone. Unequal margins distinguish scan directions.
    const widths = [37, ...groups.join('').split('').map(Number), 41];
    const row = widths.reduce<number[]>((line, width, i) => line.concat(new Array<number>(width).fill(i % 2)), []);
    return direction === BarcodeDirection.Forward ? row : row.reverse();
}

function checkDigits(result: Barcode, direction: BarcodeDirection, positions: number[][]) {
    expect(result.code).to.equal('123456');
    expect(result.direction).to.equal(direction);
    const matches = result.decodedCodes as BarcodePosition[];
    expect(matches.map(({ start, end }) => [start, end])).to.deep.equal(positions);
    matches.forEach(({ error }) => expect(error).to.be.closeTo(0, 1e-12));
}

describe('2 of 5 digit positions', () => {
    it('advances the position for each pair on a circular spoke', () => {
        const groups = ['1111', '3113111133', '3131131113', '311'];
        const row = scanLine(groups, BarcodeDirection.Forward);
        const result = new I2of5Reader({}).decodeCircularPattern(row);
        expect(result?.code).to.equal('1234');
        const matches = result?.decodedCodes as BarcodePosition[];
        expect(matches.map(({ start, end }) => [start, end])).to.deep.equal([
            [37, 41], [41, 59], [41, 59], [59, 77], [59, 77], [77, 82],
        ]);
    });

    [BarcodeDirection.Forward, BarcodeDirection.Reverse].forEach((direction) => {
        it(`includes the spaces after each Standard digit (direction ${direction})`, () => {
            // 123456 with progressively wider gaps between digits.
            const groups = [
                '313111', '3111111131', '1131111132', '3131111113',
                '1111311134', '3111311115', '1131311116', '31113',
            ];
            const result = new TwoOfFiveReader({}).decodePattern(scanLine(groups, direction))!;
            checkDigits(result, direction, [
                [37, 47], [47, 61], [61, 76], [76, 92], [92, 109], [109, 127], [127, 146], [146, 155],
            ]);
        });

        [false, true].forEach((normalizeBarSpaceWidth) => {
            it(`shares raw pair spans (direction ${direction}, normalize ${normalizeBarSpaceWidth})`, () => {
                // 12, 34, 56 with two samples per narrow bar and three per narrow space.
                const groups = ['2222', '6329232369', '6363292329', '6329692323', '622'];
                const reader = new I2of5Reader({ normalizeBarSpaceWidth });
                const result = reader.decodePattern(scanLine(groups, direction))!;
                checkDigits(result, direction, [
                    [37, 45], [45, 90], [45, 90], [90, 135], [90, 135], [135, 180], [135, 180], [180, 190],
                ]);
            });
        });
    });
});

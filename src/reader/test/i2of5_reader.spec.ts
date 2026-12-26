import { expect } from 'chai';
import { describe, it } from 'mocha';
import I2of5Reader from '../i2of5_reader';

const N = 1;
const W = 3;
const DIGITS = [
    [N, N, W, W, N],
    [W, N, N, N, W],
    [N, W, N, N, W],
    [W, W, N, N, N],
    [N, N, W, N, W],
    [W, N, W, N, N],
    [N, W, W, N, N],
    [N, N, N, W, W],
    [W, N, N, W, N],
    [N, W, N, W, N],
];

function toRow(code: string, module: number, leadingMark = false): number[] {
    const digits = code.split('').map(Number);
    const widths = [N, N, N, N];
    for (let i = 0; i < digits.length; i += 2) {
        for (let k = 0; k < 5; k++) {
            widths.push(DIGITS[digits[i]][k], DIGITS[digits[i + 1]][k]);
        }
    }
    widths.push(W, N, N);
    const row: number[] = [];
    if (leadingMark) {
        row.push(...new Array<number>(5 * module).fill(0), ...new Array<number>(2 * module).fill(1));
    }
    row.push(...new Array<number>(20 * module).fill(0));
    widths.forEach((width, i) => {
        row.push(...new Array<number>(width * module).fill(i % 2 === 0 ? 1 : 0));
    });
    return row.concat(new Array<number>(20 * module).fill(0));
}

function decode(row: number[], normalizeBarSpaceWidth: boolean): string | null {
    const result = new I2of5Reader({ normalizeBarSpaceWidth }).decodePattern(row);
    return result ? result.code : null;
}

describe('I2of5 Reader', () => {
    it('decodes a barcode', () => {
        expect(decode(toRow('123456', 2), false)).to.equal('123456');
    });

    it('decodes with normalizeBarSpaceWidth when a mark precedes the quiet zone', () => {
        expect(decode(toRow('123456', 2, true), false)).to.equal('123456');
        expect(decode(toRow('123456', 2, true), true)).to.equal('123456');
    });

    it('decodes with normalizeBarSpaceWidth when normalized widths sum just below the module count', () => {
        expect(decode(toRow('111111', 3), false)).to.equal('111111');
        expect(decode(toRow('111111', 3), true)).to.equal('111111');
    });
});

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

function toRow(code: string, module: number, leadingMark = false, lastSpaces?: number[]): number[] {
    const digits = code.split('').map(Number);
    const widths = [module, module, module, module];
    for (let i = 0; i < digits.length; i += 2) {
        const bars = DIGITS[digits[i]];
        const spaces = DIGITS[digits[i + 1]];
        for (let k = 0; k < 5; k++) {
            const space = lastSpaces && i === digits.length - 2 ? lastSpaces[k] : spaces[k] * module;
            widths.push(bars[k] * module, space);
        }
    }
    widths.push(W * module, module, module);
    const row: number[] = [];
    if (leadingMark) {
        row.push(...new Array<number>(5 * module).fill(0), ...new Array<number>(2 * module).fill(1));
    }
    row.push(...new Array<number>(20 * module).fill(0));
    widths.forEach((width, i) => {
        row.push(...new Array<number>(width).fill(i % 2 === 0 ? 1 : 0));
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

    for (const [barWidth, spaceWidth] of [[3, 1], [1, 3]]) {
        // Scale each module independently by color, preserving the 3:1 wide-to-narrow ratio.
        const makeRow = (code: string) => toRow(code, 1).flatMap((pixel) => (
            new Array<number>(pixel ? barWidth : spaceWidth).fill(pixel)
        ));
        it(`needs normalization for ${barWidth}px bars and ${spaceWidth}px spaces`, () => {
            const row = makeRow('123456');
            expect(decode(row.slice(), false)).to.equal(null);
            expect(decode(row.slice(), true)).to.equal('123456');
        });

        it(`normalizes circular guards for ${barWidth}px bars and ${spaceWidth}px spaces`, () => {
            const row = makeRow('85');
            const reader = new I2of5Reader({ normalizeBarSpaceWidth: true });
            expect(new I2of5Reader({}).decodeCircularPattern(row.slice())).to.equal(null);
            expect(reader.decodeCircularPattern(row.slice())?.code).to.equal('85');
        });
    }

    it('decodes with normalizeBarSpaceWidth when a mark precedes the quiet zone', () => {
        expect(decode(toRow('123456', 2, true), false)).to.equal('123456');
        expect(decode(toRow('123456', 2, true), true)).to.equal('123456');
    });

    it('preserves the wide spaces of a 4 when scanning uneven widths', () => {
        // The last digit in image-002 has two wide spaces at positions 3 and 5.
        const row = toRow('123434', 2, false, [3, 2, 5, 2, 6]);
        expect(decode(row, true)).to.equal('123434');
    });

    it('decodes repeated digit pairs with normalization enabled', () => {
        expect(decode(toRow('111111', 3), false)).to.equal('111111');
        expect(decode(toRow('111111', 3), true)).to.equal('111111');
    });
});

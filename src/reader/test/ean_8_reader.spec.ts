import { expect } from 'chai';
import { describe, it } from 'mocha';
import EAN2Reader from '../ean_2_reader';
import EAN5Reader from '../ean_5_reader';
import EAN8Reader from '../ean_8_reader';

const MODULE = 4;
const QUIET = 40;
const DIGIT_WIDTHS = [
    [3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2],
    [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2],
];

// Scanline (1 = bar, 0 = space) for an EAN-8 code. Each entry of `blurry` makes the digit at
// that index look more like its mirror image: it moves pixels from the first element to the last.
function toRow(code: string, blurry: Record<number, number> = {}): number[] {
    const digits = code.split('').map((digit, i) => {
        const widths = DIGIT_WIDTHS[Number(digit)].map((width) => width * MODULE);
        widths[0] -= blurry[i] || 0;
        widths[3] += blurry[i] || 0;
        return widths;
    });
    const guard = (length: number) => new Array<number>(length).fill(MODULE);
    const widths = [
        QUIET, ...guard(3), ...digits.slice(0, 4).flat(), ...guard(5), ...digits.slice(4).flat(), ...guard(3), QUIET,
    ];
    return widths.reduce<number[]>((row, width, i) => row.concat(new Array<number>(width).fill(i % 2)), []);
}

function decode(row: number[]): string | null {
    const result = new EAN8Reader().decodePattern(row);
    return result?.code ?? null;
}

describe('EAN-8 Reader', () => {
    // Read backwards as if they were L digits, these give another code with a valid check digit.
    const codes = ['82458072', '76255205', '56372991', '96109106', '27830642'];

    it('ignores a valid EAN-2 symbol after the EAN-8 quiet zone', () => {
        // Add-on 05 uses L then G parity, with a one-space, one-bar separator.
        const widths = [1, 1, 2, ...DIGIT_WIDTHS[0], 1, 1, ...[...DIGIT_WIDTHS[5]].reverse()];
        const addOn = widths.flatMap((width, i) => new Array<number>(width * MODULE).fill(1 - (i % 2)));
        const row = [...toRow(codes[0]), ...addOn, ...new Array<number>(QUIET).fill(0)];
        const result = new EAN8Reader({}, [new EAN2Reader()]).decodePattern(row);
        expect(result).to.include({ code: codes[0], format: 'ean_8' });
        expect(result?.supplement).to.equal(undefined);
    });

    it('still reads plain EAN-8 when supplement readers are configured', () => {
        const reader = new EAN8Reader({}, [new EAN5Reader(), new EAN2Reader()]);
        expect(reader.decodePattern(toRow(codes[0]))?.code).to.equal(codes[0]);
    });

    it('decodes a code', () => {
        codes.forEach((code) => expect(decode(toRow(code))).to.equal(code));
    });

    it('decodes an upside-down code', () => {
        codes.forEach((code) => expect(decode(toRow(code).reverse())).to.equal(code));
    });

    it('decodes a code with two digits that look like G digits', () => {
        // 11112228: a "1" is 2-2-2-1 modules, its G pattern is 1-2-2-2
        expect(decode(toRow('11112228', { 0: 3, 2: 3 }))).to.equal('11112228');
    });

    it('decodes an upside-down code with one digit that does not look like a G digit', () => {
        expect(decode(toRow('95302034', { 5: 3 }).reverse())).to.equal('95302034');
    });
});

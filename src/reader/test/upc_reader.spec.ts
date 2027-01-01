import { expect } from 'chai';
import { describe, it } from 'mocha';
import EAN2Reader from '../ean_2_reader';
import EAN5Reader from '../ean_5_reader';
import UPCReader from '../upc_reader';

const MODULE = 4;
const QUIET = 40;
const L_WIDTHS = [
    [3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2],
    [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2],
];
const G_WIDTHS = L_WIDTHS.map((widths) => [...widths].reverse());

// Module widths of digits. `parity` tells for each digit if it uses the L or the G pattern.
function digitWidths(digits: string, parity: string): number[][] {
    return digits.split('').map((digit, i) => (parity[i] === 'G' ? G_WIDTHS : L_WIDTHS)[Number(digit)]);
}

// The 12 digits that have bars. For UPC-A the parity of the left half is always LLLLLL.
function mainWidths(digits: string, parity = 'LLLLLL'): number[] {
    return [
        1, 1, 1, ...digitWidths(digits.slice(0, 6), parity).flat(),
        1, 1, 1, 1, 1, ...digitWidths(digits.slice(6), 'LLLLLL').flat(), 1, 1, 1,
    ];
}

function supplementWidths(digits: string, parity: string): number[] {
    return [1, 1, 2, ...digitWidths(digits, parity).flatMap((widths, i) => (i ? [1, 1, ...widths] : widths))];
}

// Scanline (1 = bar, 0 = space) with a quiet zone around each symbol.
function toRow(...symbols: number[][]): number[] {
    const widths = [QUIET, ...symbols.flatMap((symbol) => [...symbol.map((width) => width * MODULE), QUIET])];
    return widths.reduce<number[]>((row, width, i) => row.concat(new Array<number>(width).fill(i % 2)), []);
}

describe('UPC-A Reader', () => {
    const upcA = mainWidths('036000291452');
    const ean2 = supplementWidths('05', 'LG');
    const ean5 = supplementWidths('52495', 'GLGLL');
    const withSupplements = () => new UPCReader({}, [new EAN5Reader(), new EAN2Reader()]);

    it('decodes a code', () => {
        const result = new UPCReader().decodePattern(toRow(upcA));
        expect(result).to.include({ code: '036000291452', format: 'upc_a' });
    });

    it('decodes a code with a 2-digit supplement', () => {
        const result = withSupplements().decodePattern(toRow(upcA, ean2));
        expect(result).to.include({ code: '03600029145205', format: 'upc_a' });
        expect(result?.supplement).to.include({ code: '05', format: 'ean_2' });
    });

    it('decodes a code with a 5-digit supplement', () => {
        const result = withSupplements().decodePattern(toRow(upcA, ean5));
        expect(result).to.include({ code: '03600029145252495', format: 'upc_a' });
        expect(result?.supplement).to.include({ code: '52495', format: 'ean_5' });
    });

    it('does not decode an EAN-13 code with a supplement', () => {
        // 9771234567898
        const ean13 = mainWidths('771234567898', 'LGGLGL');
        expect(withSupplements().decodePattern(toRow(ean13, ean2))).to.equal(null);
    });
});

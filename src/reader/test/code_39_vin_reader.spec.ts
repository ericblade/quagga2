import { describe, it } from 'mocha';
import { expect } from 'chai';
import Code39VINReader from '../code_39_vin_reader';

const NARROW = 2;
const WIDE = 6;
const QUIET = 60;
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. *$/+%';
const ENCODINGS = [
    0x034, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064, 0x109, 0x049,
    0x148, 0x019, 0x118, 0x058, 0x00D, 0x10C, 0x04C, 0x01C, 0x103, 0x043, 0x142, 0x013, 0x112, 0x052, 0x007, 0x106,
    0x046, 0x016, 0x181, 0x0C1, 0x1C0, 0x091, 0x190, 0x0D0, 0x085, 0x184, 0x0C4, 0x094, 0x0A8, 0x0A2, 0x08A, 0x02A,
];

// Code 39 scanline (1 = bar, 0 = space) for the given text, with start/stop
// characters, narrow gaps between characters and quiet zones added.
function toRow(text: string): number[] {
    const row: number[] = new Array<number>(QUIET).fill(0);
    `*${text}*`.split('').forEach((char, index) => {
        if (index > 0) {
            row.push(...new Array<number>(NARROW).fill(0));
        }
        const encoding = ENCODINGS[ALPHABET.indexOf(char)];
        for (let element = 0; element < 9; element++) {
            const width = (encoding >> (8 - element)) & 1 ? WIDE : NARROW;
            row.push(...new Array<number>(width).fill(element % 2 === 0 ? 1 : 0));
        }
    });
    return row.concat(new Array<number>(QUIET).fill(0));
}

function decode(text: string): string | null {
    const result = new Code39VINReader({}).decodePattern(toRow(text));
    return result ? result.code : null;
}

describe('Code 39 VIN Reader', () => {
    it('decodes a 17 character VIN', () => {
        expect(decode('1M8GDM9AXKP042788')).to.equal('1M8GDM9AXKP042788');
    });

    it('returns null when there is a space around the VIN', () => {
        expect(decode(' 1M8GDM9AXKP042788')).to.be.null;
        expect(decode('1M8GDM9AXKP042788 ')).to.be.null;
        expect(decode(' 1M8GDM9AXKP042788 ')).to.be.null;
    });

    it('accepts a leading I and does not return it', () => {
        expect(decode('I1M8GDM9AXKP042788')).to.equal('1M8GDM9AXKP042788');
    });

    it('returns null when I, O or Q is inside the VIN', () => {
        expect(decode('1M8GDM9AXKP04278I')).to.be.null;
        expect(decode('1M8GDM9AXKPO42788')).to.be.null;
        expect(decode('1M8GDM9AXKPQ42788')).to.be.null;
        expect(decode('I1M8GDM9AXKPO42788')).to.be.null;
        // 17 characters are left without the I, O or Q, but this is not a VIN
        expect(decode('1M8GDM9AXKP0427I88')).to.be.null;
        expect(decode('1M8GDOM9AXKP042788')).to.be.null;
        expect(decode('Q1M8GDM9AXKP042788')).to.be.null;
        expect(decode('II1M8GDM9AXKP042788')).to.be.null;
    });

    it('returns null when the code is not exactly 17 characters', () => {
        expect(decode('1M8GDM9AXKP04278')).to.be.null;
        expect(decode('1M8GDM9AXKP0427880')).to.be.null;
        expect(decode('I1M8GDM9AXKP04278')).to.be.null;
        expect(decode('I1M8GDM9AXKP0427880')).to.be.null;
        expect(decode('1M8GDM9AXKP042788-ABC')).to.be.null;
        expect(decode('VIN 1M8GDM9AXKP042788')).to.be.null;
    });
});

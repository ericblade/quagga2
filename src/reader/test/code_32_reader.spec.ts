import { expect } from 'chai';
import { describe, it } from 'mocha';
import { checkChecksum } from '../code_32_reader';

describe('Code 32 checksum', () => {
    it('accepts 012345676', () => {
        expect(checkChecksum('A012345676')).to.equal(true);
    });

    it('rejects 012345670', () => {
        expect(checkChecksum('A012345670')).to.equal(false);
    });

    it('keeps the fixture number A123456788', () => {
        expect(checkChecksum('A123456788')).to.equal(true);
    });
});

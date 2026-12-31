import { expect } from 'chai';
import { describe, it } from 'mocha';
import Exception from '../../../quagga/Exception';
import { enumerateDevices, getUserMedia } from '../../mediaDevices';

describe('mediaDevices (node)', () => {
    it('enumerateDevices rejects', async () => {
        try {
            const x = await enumerateDevices();
            // eslint-disable-next-line @typescript-eslint/no-unused-expressions,no-unused-expressions
            expect(x).to.not.exist;
        } catch (err: unknown) {
            const ex = err as Exception;
            expect(ex.code).to.equal(-1);
            expect(ex.message).to.include('enumerateDevices is not defined');
        }
    });
    it('getUserMedia rejects', async () => {
        try {
            const x = await getUserMedia({});
            // eslint-disable-next-line @typescript-eslint/no-unused-expressions,no-unused-expressions
            expect(x).to.not.exist;
        } catch (err: unknown) {
            const ex = err as Exception;
            expect(ex.code).to.equal(-1);
            expect(ex.message).to.include('getUserMedia is not defined');
        }
    });
    it('enumerateDevices error includes helpful description when serialized', async () => {
        try {
            await enumerateDevices();
            // eslint-disable-next-line @typescript-eslint/no-unused-expressions,no-unused-expressions
            expect.fail('Should have thrown');
        } catch (err: unknown) {
            const json = JSON.stringify(err);
            const parsed: unknown = JSON.parse(json);
            expect(parsed).to.have.property('message').that.includes('enumerateDevices is not defined');
            expect(parsed).to.have.property('message').that.includes('iOS');
            expect(parsed).to.have.property('code', -1);
        }
    });
    it('getUserMedia error includes helpful description when serialized', async () => {
        try {
            await getUserMedia({});
            // eslint-disable-next-line @typescript-eslint/no-unused-expressions,no-unused-expressions
            expect.fail('Should have thrown');
        } catch (err: unknown) {
            const json = JSON.stringify(err);
            const parsed: unknown = JSON.parse(json);
            expect(parsed).to.have.property('message').that.includes('getUserMedia is not defined');
            expect(parsed).to.have.property('message').that.includes('iOS');
            expect(parsed).to.have.property('code', -1);
        }
    });
});

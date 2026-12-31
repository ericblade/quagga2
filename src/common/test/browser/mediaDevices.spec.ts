import { expect } from 'chai';
import { describe, it } from 'mocha';
import { enumerateDevices, getUserMedia } from '../../mediaDevices';

describe('mediaDevices (browser)', () => {
    describe('enumerateDevices', () => {
        it('rejects with an error if enumerateDevices is not supported in browser version', async () => {
            const devices: Partial<MediaDevices> = navigator.mediaDevices;
            const origEnumerateDevices = devices.enumerateDevices;
            devices.enumerateDevices = undefined;
            try {
                await enumerateDevices().then(
                    () => expect.fail('Expected enumerateDevices to reject'),
                    (err: unknown) => expect(err).to.have.property('message')
                        .that.includes('enumerateDevices is not defined'),
                );
            } finally {
                devices.enumerateDevices = origEnumerateDevices;
            }
        });
        it('returns a Promise', () => {
            expect(enumerateDevices()).to.be.a('Promise');
        });
        it('resolves with an Array of InputDeviceInfo', async () => {
            const d = await enumerateDevices();
            expect(d).to.be.an('Array').of.length.greaterThan(1);
            expect(d[0]).to.be.an.instanceof(InputDeviceInfo);
        });
    });
    describe('getUserMedia', () => {
        it('rejects with an error if getUserMedia is not supported', async () => {
            const devices: Partial<MediaDevices> = navigator.mediaDevices;
            const origGetUserMedia = devices.getUserMedia;
            devices.getUserMedia = undefined;
            try {
                await getUserMedia({}).then(
                    () => expect.fail('Expected getUserMedia to reject'),
                    (err: unknown) => expect(err).to.have.property('message')
                        .that.includes('getUserMedia is not defined'),
                );
            } finally {
                devices.getUserMedia = origGetUserMedia;
            }
        });
        it('returns a Promise', () => {
            expect(getUserMedia({})).to.be.a('Promise');
        });
    });
});

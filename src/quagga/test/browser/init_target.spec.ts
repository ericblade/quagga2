import { describe, it, afterEach, beforeEach } from 'mocha';
import { expect } from 'chai';
import sinon, { SinonStub } from 'sinon';
import Quagga from '../../../quagga';
import CameraAccess from '../../../input/camera_access';

describe('Quagga.init LiveStream target (browser)', () => {
    let request: SinonStub;

    beforeEach(() => {
        request = sinon.stub(CameraAccess, 'request').resolves();
    });

    afterEach(async () => {
        request.restore();
        await Quagga.stop();
    });

    [
        {
            target: '#quagga-missing-target',
            checkError(error: Error) {
                expect(error.message).to.equal(
                    'LiveStream requires a viewport. Check inputStream.target or provide #interactive.viewport.',
                );
            },
        },
        {
            target: '[',
            checkError(error: Error) {
                expect(error.name).to.equal('SyntaxError');
            },
        },
    ].forEach(({ target, checkError }) => {
        const config = { inputStream: { type: 'LiveStream' as const, target } };

        it(`calls back once for "${target}" without requesting the camera`, () => {
            const callback = sinon.spy();
            Quagga.init(config, callback);
            expect(callback.callCount).to.equal(1);
            checkError(callback.firstCall.args[0]);
            expect(request.callCount).to.equal(0);
        });

        it(`rejects for "${target}" without throwing synchronously or requesting the camera`, async () => {
            const promise = Quagga.init(config);
            if (!promise) {
                throw new Error('Quagga.init() did not return a Promise');
            }
            await promise.then(() => expect.fail('Expected Quagga.init() to reject'), checkError);
            expect(request.callCount).to.equal(0);
        });
    });
});

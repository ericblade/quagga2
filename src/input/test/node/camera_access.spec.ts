import { expect } from 'chai';
import { afterEach, describe, it } from 'mocha';
import sinon from 'sinon';
import * as MediaDevices from '../../../common/mediaDevices';
import Exception from '../../../quagga/Exception';
import CameraAccess from '../../camera_access';

const Quagga = { CameraAccess };

describe('CameraAccess (node)', () => {
    describe('enumerateVideoDevices', () => {
        it('rejects', async () => {
            try {
                const x = await Quagga.CameraAccess.enumerateVideoDevices();
                // eslint-disable-next-line @typescript-eslint/no-unused-expressions,no-unused-expressions
                expect(x).to.not.exist;
            } catch (err: unknown) {
                const ex = err as Exception;
                expect(ex.code).to.equal(-1);
                expect(ex.message).to.include('enumerateDevices is not defined');
            }
        });

        it('rejects with constraints parameter', async () => {
            try {
                const x = await Quagga.CameraAccess.enumerateVideoDevices({ width: 320 });
                // eslint-disable-next-line @typescript-eslint/no-unused-expressions,no-unused-expressions
                expect(x).to.not.exist;
            } catch (err: unknown) {
                const ex = err as Exception;
                // In node, enumerateDevices is not available, so it should reject
                expect(ex.code).to.equal(-1);
                expect(ex.message).to.include('enumerateDevices is not defined');
            }
        });

        it('error includes helpful description when serialized', async () => {
            try {
                await Quagga.CameraAccess.enumerateVideoDevices();
                expect.fail('Should have thrown');
            } catch (err: unknown) {
                const json = JSON.stringify(err);
                const parsed: unknown = JSON.parse(json);
                expect(parsed).to.have.property('message').that.includes('enumerateDevices is not defined');
                expect(parsed).to.have.property('message').that.includes('iOS');
                expect(parsed).to.have.property('code', -1);
            }
        });
    });

    describe('request', () => {
        it('rejects', async () => {
            try {
                const x = await Quagga.CameraAccess.request(null, {});
                // eslint-disable-next-line @typescript-eslint/no-unused-expressions,no-unused-expressions
                expect(x).to.not.exist;
            } catch (err: unknown) {
                const ex = err as Exception;
                expect(ex.code).to.equal(-1);
                expect(ex.message).to.include('getUserMedia is not defined');
            }
        });

        it('error includes helpful description when serialized', async () => {
            try {
                await Quagga.CameraAccess.request(null, {});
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

    describe('camera controls', () => {
        const sandbox = sinon.createSandbox();

        async function openCamera(properties: Partial<MediaStreamTrack>) {
            const track = { stop: sandbox.spy(), ...properties };
            const stream = { getVideoTracks: () => [track] } as unknown as MediaStream;
            sandbox.stub(MediaDevices, 'getUserMedia').resolves(stream);
            await CameraAccess.request(null);
        }

        afterEach(async () => {
            await CameraAccess.release();
            sandbox.restore();
        });

        function expectUnavailable() {
            expect(CameraAccess.hasZoom()).to.equal(false);
            expect(CameraAccess.getZoomRange()).to.equal(null);
            expect(CameraAccess.getZoom()).to.equal(null);
            expect(CameraAccess.hasTorch()).to.equal(false);
            expect(CameraAccess.getTorch()).to.equal(null);
        }

        it('handles missing and ended tracks without applying constraints', async () => {
            expectUnavailable();
            await CameraAccess.setZoom(2);
            const applyConstraints = sandbox.stub().resolves();
            await openCamera({
                readyState: 'ended',
                getCapabilities: sandbox.stub().returns({ zoom: { min: 1, max: 2 }, torch: true }),
                getSettings: sandbox.stub().returns({ zoom: 1, torch: false }),
                applyConstraints,
            });
            expectUnavailable();
            await CameraAccess.setZoom(2);
            expect(applyConstraints.callCount).to.equal(0);
        });

        it('handles browsers without capability or setting information', async () => {
            await openCamera({});
            expectUnavailable();
        });

        it('reads current settings separately from adjustable capabilities', async () => {
            const getSettings = sandbox.stub().returns({ zoom: 1, torch: false });
            const getCapabilities = sandbox.stub().returns({ torch: true, zoom: { min: 1, max: 4, step: 0.25 } });
            await openCamera({ getSettings, getCapabilities });
            expect(CameraAccess.hasTorch()).to.equal(true);
            expect(CameraAccess.getTorch()).to.equal(false);
            expect(CameraAccess.hasZoom()).to.equal(true);
            expect(CameraAccess.getZoomRange()).to.deep.equal({ min: 1, max: 4, step: 0.25 });
            expect(CameraAccess.getZoom()).to.equal(1);

            getSettings.returns({ zoom: 2.25, torch: true });
            getCapabilities.returns({ torch: [true, false], zoom: { min: 1, max: 3 } });
            expect(CameraAccess.hasTorch()).to.equal(true);
            expect(CameraAccess.getTorch()).to.equal(true);
            expect(CameraAccess.getZoomRange()).to.deep.equal({ min: 1, max: 3 });
            expect(CameraAccess.getZoom()).to.equal(2.25);
            await CameraAccess.release();
            expectUnavailable();
        });

        it('does not offer fixed controls or incomplete zoom ranges', async () => {
            const getCapabilities = sandbox.stub();
            await openCamera({ getCapabilities, getSettings: sandbox.stub().returns({}) });
            [
                {},
                { torch: false, zoom: { min: 1, max: 1 } },
                { torch: [false], zoom: { min: 1 } },
                { torch: [true], zoom: { min: 3, max: 1 } },
            ].forEach((capabilities) => {
                getCapabilities.returns(capabilities);
                expectUnavailable();
            });
        });

        it('requests the supplied zoom and reads back the actual camera setting', async () => {
            const applyConstraints = sandbox.stub().resolves();
            await openCamera({ applyConstraints, getSettings: sandbox.stub().returns({ zoom: 1 }) });
            await CameraAccess.setZoom(2.25);
            expect(applyConstraints.firstCall.args).to.deep.equal([{ advanced: [{ zoom: 2.25 }] }]);
            expect(CameraAccess.getZoom()).to.equal(1);
        });

        it('propagates zoom constraint failures', async () => {
            const error = new Error('Camera unavailable');
            await openCamera({ applyConstraints: sandbox.stub().rejects(error) });
            const failure = await CameraAccess.setZoom(2).catch((err: unknown) => err);
            expect(failure).to.equal(error);
        });
    });

    describe('release', () => {
        it('preserves a new camera request while the previous release completes', async () => {
            const oldStop = sinon.spy();
            const newStop = sinon.spy();
            const oldStream = { getVideoTracks: () => [{ stop: oldStop }] } as unknown as MediaStream;
            const newStream = { getVideoTracks: () => [{ stop: newStop }] } as unknown as MediaStream;
            const getUserMedia = sinon.stub(MediaDevices, 'getUserMedia');
            getUserMedia.onFirstCall().resolves(oldStream);
            getUserMedia.onSecondCall().resolves(newStream);
            const pause = sinon.spy();
            const video = {
                pause,
                setAttribute: sinon.spy(),
                addEventListener: sinon.spy(),
                videoWidth: 20,
                videoHeight: 20,
            } as unknown as HTMLVideoElement;

            try {
                await CameraAccess.request(null);
                const releasing = CameraAccess.release();
                expect(oldStop.callCount).to.equal(0);
                await CameraAccess.request(video);
                await releasing;

                expect(CameraAccess.getActiveStream()).to.equal(newStream);
                expect(CameraAccess.requestedVideoElement).to.equal(video);
                expect(oldStop.callCount).to.equal(1);
                expect(newStop.callCount).to.equal(0);
                await CameraAccess.release();
                expect(newStop.callCount).to.equal(1);
                expect(pause.callCount).to.equal(1);
            } finally {
                await CameraAccess.release();
                getUserMedia.restore();
            }
        });

        it('resolves without an active camera and leaves the stream unset', async () => {
            expect(CameraAccess.getActiveStream()).to.equal(null);
            const releasing = CameraAccess.release();
            expect(releasing).to.be.a('promise');
            await releasing;
            expect(CameraAccess.getActiveStream()).to.equal(null);
            expect(CameraAccess.requestedVideoElement).to.equal(null);
        });
    });

    describe('getActiveStream', () => {
        it('no active stream', () => {
            const x = Quagga.CameraAccess.getActiveStream();
            expect(x).to.equal(null);
        });
    });

    describe('getActiveStreamLabel', () => {
        it('no active stream', () => {
            const x = Quagga.CameraAccess.getActiveStreamLabel();
            expect(x).to.equal('');
        });
    });
});

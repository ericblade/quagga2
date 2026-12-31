import { expect } from 'chai';
import { describe, it, after } from 'mocha';
import sinon from 'sinon';
import { MediaTrackConstraintsWithDeprecated } from '../../../../type-definitions/quagga.d';
import CameraAccess from '../../camera_access';

const Quagga = { CameraAccess };

function videoStream(video: HTMLVideoElement): MediaStream {
    if (!(video.srcObject instanceof MediaStream)) {
        throw new Error('Expected a MediaStream on the video element');
    }
    return video.srcObject;
}

describe('CameraAccess (browser)', () => {
    // TODO: consider moving the entire CameraAccess section to a separate library
    // These tests rely on Cypress providing a fake camera device via Chrome's
    // --use-fake-ui-for-media-stream and --use-fake-device-for-media-stream flags.
    // The fake device has the label 'fake_device_0' and supports common resolutions.
    describe('enumerateVideoDevices', () => {
        it('works', async () => {
            // TODO: if someone runs this test in live Chrome with no video devices, it should
            // fail .. hmm...
            const v = await Quagga.CameraAccess.enumerateVideoDevices();
            expect(v).to.be.an('Array').of.length(1);
            expect(v[0]).to.be.an.instanceof(InputDeviceInfo);
            expect(v[0].deviceId).to.be.a('string');
            expect(v[0].groupId).to.be.a('string');
            expect(v[0].kind).to.equal('videoinput');
            expect(v[0].label).to.equal('fake_device_0');
        });

        it('works with constraints (no filtering)', async () => {
            // With constraints that the Cypress fake camera device can satisfy,
            // should return the same device
            const v = await Quagga.CameraAccess.enumerateVideoDevices({ width: 320, height: 240 });
            expect(v).to.be.an('Array').of.length(1);
            expect(v[0]).to.be.an.instanceof(InputDeviceInfo);
            expect(v[0].kind).to.equal('videoinput');
        });

        it('works with constraints that filter out devices', async () => {
            // Request constraints that the Cypress fake camera device cannot satisfy
            // (very high resolution that Chrome's fake device doesn't support)
            const v = await Quagga.CameraAccess.enumerateVideoDevices({
                width: { exact: 9999 },
                height: { exact: 9999 },
            });
            expect(v).to.be.an('Array').of.length(0);
        });

        it('works with deprecated constraints', async () => {
            // Use deprecated constraint syntax with the Cypress fake camera device
            const v = await Quagga.CameraAccess.enumerateVideoDevices({
                width: 320,
                height: 240,
                facing: 'user',
            });
            expect(v).to.be.an('Array');
        });
    });

    describe('request', () => {
        const requestVideo = document.createElement('video');
        after(() => {
            requestVideo.pause();
            return Quagga.CameraAccess.release();
        });
        it('works', async () => {
            await Quagga.CameraAccess.request(requestVideo, {});
            expect(requestVideo.srcObject).to.not.equal(null);
            expect(videoStream(requestVideo).id).to.be.a('string');
            expect(videoStream(requestVideo).active).to.equal(true);
        });

        it('should allow deprecated constraints to be used', async () => {
            await Quagga.CameraAccess.request(requestVideo, {
                width: 320,
                height: 240,
                facing: 'user',
                minAspectRatio: 2,
                maxAspectRatio: 100,
            });
            const activeTrack = Quagga.CameraAccess.getActiveTrack();
            const constraints = activeTrack?.getConstraints() as MediaTrackConstraintsWithDeprecated;
            if (!constraints) {
                throw new Error('no active track constraints');
            }
            expect(constraints.width).to.equal(320);
            expect(constraints.height).to.equal(240);
            expect(constraints.facingMode).to.equal('user');
            expect(constraints.aspectRatio).to.equal(2);
            /* eslint-disable no-unused-expressions */
            /* eslint-disable @typescript-eslint/no-unused-expressions */
            expect(constraints.facing).to.not.exist;
            expect(constraints.minAspectRatio).to.not.exist;
            expect(constraints.maxAspectRatio).to.not.exist;
            /* eslint-enable no-unused-expressions */
            /* eslint-enable @typescript-eslint/no-unused-expressions */
        });

        it('will fail on NotAllowedError', async () => {
            const denied = new DOMException('Not Allowed', 'NotAllowedError');
            const stub = sinon.stub(navigator.mediaDevices, 'getUserMedia').rejects(denied);
            const video = document.createElement('video');
            try {
                await Quagga.CameraAccess.request(video, { width: 320, height: 240 });
                expect.fail('Expected camera access to be denied');
            } catch (err) {
                expect(err).to.be.an.instanceOf(DOMException);
                expect(err).to.have.property('name', 'NotAllowedError');
            } finally {
                stub.restore();
            }
        });

        it('fails eventually on unacceptable video size', async function () {
            this.timeout(10000);
            const video = document.createElement('video');
            try {
                const x = await Quagga.CameraAccess.request(video, { width: 5, height: 5 });
                // eslint-disable-next-line @typescript-eslint/no-unused-expressions,no-unused-expressions
                expect(x).to.not.exist;
            } catch (err) {
                expect(err).to.have.property('message', 'Unable to play video stream. Is webcam working?');
            }
        });
        it('fails if getUserMedia is missing', async () => {
            const devices: Partial<MediaDevices> = navigator.mediaDevices;
            const origGetUserMedia = devices.getUserMedia;
            devices.getUserMedia = undefined;
            const video = document.createElement('video');
            try {
                await Quagga.CameraAccess.request(video, { width: 320, height: 240 });
                expect.fail('Should have thrown due to missing getUserMedia');
            } catch (err) {
                expect(err).to.have.property('message').that.includes('getUserMedia is not defined');
            } finally {
                devices.getUserMedia = origGetUserMedia;
            }
        });
    });

    describe('release', () => {
        it('works', async () => {
            const video = document.createElement('video');
            await Quagga.CameraAccess.request(video, {});
            await Quagga.CameraAccess.release();
            expect(videoStream(video).active).to.equal(false);
        });
    });

    describe('getActiveStream', () => {
        after(() => Quagga.CameraAccess.release());
        it('no active stream', () => {
            const x = Quagga.CameraAccess.getActiveStream();
            expect(x).to.equal(null);
        });

        it('with active stream', async () => {
            const video = document.createElement('video');
            await Quagga.CameraAccess.request(video, {});
            const stream = Quagga.CameraAccess.getActiveStream();
            expect(stream).to.be.an.instanceof(MediaStream);
            expect(stream?.active).to.equal(true);
            expect(stream?.getVideoTracks()).to.have.length(1);
        });
    });

    describe('getActiveStreamLabel', () => {
        after(() => Quagga.CameraAccess.release());
        it('no active stream', () => {
            const x = Quagga.CameraAccess.getActiveStreamLabel();
            expect(x).to.equal('');
        });

        it('with active stream', async () => {
            const video = document.createElement('video');
            await Quagga.CameraAccess.request(video, {});
            const x = Quagga.CameraAccess.getActiveStreamLabel();
            const v = await Quagga.CameraAccess.enumerateVideoDevices();
            expect(x).to.equal(v[0].label);
        });
    });

    describe('enableTorch', () => {
        it('does not throw if no active track', async () => {
            await Quagga.CameraAccess.release();
            await Quagga.CameraAccess.enableTorch();
        });
    });
    describe('disableTorch', () => {
        it('does not throw if no active track', async () => {
            await Quagga.CameraAccess.release();
            await Quagga.CameraAccess.disableTorch();
        });
    });
});

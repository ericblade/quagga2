import { expect } from 'chai';
import {
    afterEach, beforeEach, describe, it,
} from 'mocha';
import sinon from 'sinon';
import ImageWrapper from '../../../common/image_wrapper';
import CameraAccess from '../../../input/camera_access';
import Quagga from '../../quagga';

describe('Live frame scheduling', () => {
    const sandbox = sinon.createSandbox();
    let scanner: Quagga;
    let release: sinon.SinonStub;
    let now: number;
    const frames = new Map<number, FrameRequestCallback>();

    beforeEach(() => {
        scanner = new Quagga();
        scanner.context.config = { frequency: 10, inputStream: { type: 'LiveStream' } };
        now = 0;
        let id = 0;
        sandbox.stub(performance, 'now').callsFake(() => now);
        sandbox.stub(window, 'requestAnimationFrame').callsFake((callback) => {
            frames.set(++id, callback);
            return id;
        });
        sandbox.stub(window, 'cancelAnimationFrame').callsFake((handle) => {
            frames.delete(handle);
        });
        release = sandbox.stub(CameraAccess, 'release').resolves();
    });

    afterEach(() => {
        frames.clear();
        sandbox.restore();
    });

    function tick(timestamp: number) {
        now = timestamp;
        const callbacks = Array.from(frames.values());
        frames.clear();
        callbacks.forEach((callback) => callback(timestamp));
    }

    // Allow the reader, decoder and scheduler to settle without advancing the simulated clock.
    function settle() {
        return new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
    }

    function delayedReader() {
        const image = new ImageWrapper({ x: 40, y: 40, type: 'XYSize' });
        scanner.context.inputImageWrapper = image;
        let count = 0;
        const grab = sandbox.stub().callsFake(() => {
            count += 1;
            image.data[0] = count;
            return true;
        });
        scanner.context.framegrabber = { attachData: sandbox.stub(), getSize: () => image.size, grab };
        const hit = { codeResult: { code: '123', format: 'test' } };
        let finish!: () => void;
        const pending = new Promise<typeof hit>((resolve) => {
            finish = () => resolve(hit);
        });
        const decode = sandbox.stub().resolves(null);
        decode.onFirstCall().returns(pending);
        scanner.context.decoder = {
            decodeFromImage: decode,
            decodeFromBoundingBoxes: sandbox.stub(),
            registerReader: sandbox.stub(),
            setReaders: sandbox.stub(),
        };
        const publish = sandbox.stub(scanner, 'publishResult');
        return {
            image, grab, publish, finish, hit,
        };
    }

    it('keeps the shared pixels stable and discards missed scans', async () => {
        const {
            image, grab, publish, finish, hit,
        } = delayedReader();
        expect(scanner.start()).to.equal(undefined);
        tick(101);
        tick(250);
        expect(grab.callCount).to.equal(1);
        expect(image.data[0]).to.equal(1);
        finish();
        await settle();
        expect(publish.firstCall.args[0]).to.equal(hit);
        tick(260);
        await settle();
        expect(publish.secondCall.args[0]).to.equal(null);
        tick(280);
        expect(grab.callCount).to.equal(2);
        tick(360);
        expect(grab.callCount).to.equal(3);
        await settle();
    });

    it('counts decoding time toward the scan interval', async () => {
        const { grab, finish } = delayedReader();
        scanner.startContinuousUpdate();
        tick(80);
        finish();
        await settle();
        tick(99);
        expect(grab.callCount).to.equal(1);
        tick(100);
        expect(grab.callCount).to.equal(2);
        await settle();
    });

    it('does not lose frames to fractional deadlines or replay a browser stall', () => {
        scanner.context.config = { frequency: 60 };
        const update = sandbox.stub(scanner, 'update');
        scanner.startContinuousUpdate();
        for (let i = 1; i <= 120; i++) {
            tick(Math.round((i * 10000) / 60) / 10);
        }
        expect(update.callCount).to.equal(121);
        tick(5000);
        tick(5008);
        expect(update.callCount).to.equal(122);
    });

    it('continues by default and reports the first failure until a frame succeeds', async () => {
        const error = new Error('capture failed');
        const log = sandbox.stub(console, 'error');
        const update = sandbox.stub(scanner, 'update');
        update.onFirstCall().throws(error);
        update.onSecondCall().rejects(error);
        update.onCall(3).rejects(error);
        scanner.startContinuousUpdate();
        tick(100);
        await settle();
        expect(log.calledOnce).to.equal(true);
        expect(log.firstCall.args[1]).to.equal(error);
        tick(200);
        tick(300);
        await settle();
        expect(update.callCount).to.equal(4);
        expect(log.calledTwice).to.equal(true);
        expect(frames.size).to.equal(1);
    });

    (['pause', 'stop'] as const).forEach((action) => {
        it(`can ${action} on a rejected read and start again`, async () => {
            scanner.context.config = { liveErrorAction: action, inputStream: { type: 'LiveStream' } };
            const log = sandbox.stub(console, 'error');
            const error = new Error('external reader failed');
            const { publish, grab } = delayedReader();
            const decode = sandbox.stub().rejects(error);
            scanner.context.decoder!.decodeFromImage = decode;
            scanner.startContinuousUpdate();
            await settle();
            expect(log.firstCall.args[1]).to.equal(error);
            expect(scanner.context.stopped).to.equal(true);
            expect(frames.size).to.equal(0);
            expect(publish.called).to.equal(false);
            expect(release.callCount).to.equal(action === 'stop' ? 1 : 0);
            tick(100);
            expect(grab.callCount).to.equal(1);
            decode.resolves(null);
            scanner.startContinuousUpdate();
            await settle();
            expect(publish.calledOnce).to.equal(true);
            expect(frames.size).to.equal(1);
        });
    });

    it('ignores a rejection from a previous run after a restart', async () => {
        scanner.context.config = { liveErrorAction: 'stop', inputStream: { type: 'LiveStream' } };
        const log = sandbox.stub(console, 'error');
        const update = sandbox.stub(scanner, 'update');
        update.onFirstCall().rejects(new Error('old scan failed'));
        scanner.startContinuousUpdate();
        scanner.pause();
        scanner.startContinuousUpdate();
        await settle();
        expect(log.called).to.equal(false);
        expect(frames.size).to.equal(1);
        tick(1);
        expect(update.calledTwice).to.equal(true);
    });

    (['pause', 'stop'] as const).forEach((action) => {
        [false, true].forEach((restart) => {
            it(`discards a delayed result after ${action} with restart=${restart}`, async () => {
                const {
                    image, grab, publish, finish,
                } = delayedReader();
                scanner.startContinuousUpdate();
                if (action === 'stop') {
                    await scanner.stop();
                } else {
                    scanner.pause();
                }
                if (restart) scanner.startContinuousUpdate();
                tick(120);
                expect(image.data[0]).to.equal(1);
                finish();
                await settle();
                expect(publish.called).to.equal(false);
                expect(frames.size).to.equal(restart ? 1 : 0);
                tick(140);
                await settle();
                expect(grab.callCount).to.equal(restart ? 2 : 1);
                expect(publish.callCount).to.equal(restart ? 1 : 0);
                expect(frames.size).to.equal(restart ? 1 : 0);
            });
        });
    });
});

import { expect } from 'chai';
import {
    describe,
    it,
    afterEach,
    beforeEach,
} from 'mocha';
import sinon from 'sinon';
import CameraAccess from '../../../input/camera_access';
import Quagga from '../../../quagga';
import QuaggaInstance from '../../quagga';

describe('Live scan frequency', () => {
    it('uses 60 scans per second when frequency is zero', () => {
        const scanner = new QuaggaInstance();
        scanner.context.config = { frequency: 0 };
        const sandbox = sinon.createSandbox();
        try {
            sandbox.stub(performance, 'now').returns(0);
            const frame = sandbox.stub(window, 'requestAnimationFrame');
            const update = sandbox.stub(scanner, 'update');
            scanner.startContinuousUpdate();
            expect(update.callCount).to.equal(1);
            // Feed simulated timestamps on either side of 1000 / 60 ms. No real frames are scheduled.
            frame.firstCall.args[0](16);
            expect(update.callCount).to.equal(1);
            frame.secondCall.args[0](17);
            expect(update.callCount).to.equal(2);
        } finally {
            sandbox.restore();
        }
    });
});

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

// Cypress provides a fake camera for these LiveStream tests.
describe('Quagga pause/start (browser)', function () {
    this.timeout(15000);

    let container: HTMLDivElement;
    let processedCount: number;

    function processedHandler(): void {
        processedCount += 1;
    }

    beforeEach(async () => {
        processedCount = 0;
        container = document.createElement('div');
        document.body.appendChild(container);
        await Quagga.init({
            inputStream: {
                type: 'LiveStream',
                target: container,
                constraints: { width: 320, height: 240 },
            },
            decoder: { readers: ['ean_reader'] },
            locate: false,
        });
        Quagga.onProcessed(processedHandler);
        await Quagga.start();
    });

    afterEach(async () => {
        Quagga.offProcessed(processedHandler);
        try {
            await Quagga.stop();
        } finally {
            container.remove();
        }
    });

    describe('pause()', () => {
        it('should stop frame processing when called after start()', async () => {
            await delay(500);
            const countBeforePause = processedCount;
            expect(countBeforePause).to.be.greaterThan(0, 'Should process some frames before pause');

            Quagga.pause();
            await delay(200);
            expect(processedCount).to.equal(countBeforePause, 'No frames should be processed after pause');
        });
    });

    describe('start() after pause()', () => {
        it('should resume frame processing when called after pause()', async () => {
            await delay(500);
            expect(processedCount).to.be.greaterThan(0, 'Should process some frames before pause');

            Quagga.pause();
            await delay(200);
            const countAfterPause = processedCount;
            await Quagga.start();
            await delay(500);
            expect(processedCount).to.be.greaterThan(countAfterPause, 'Should process more frames after resume');
        });

        it('should correctly handle multiple pause/start cycles', async () => {
            await delay(250);
            const count1 = processedCount;
            expect(count1).to.be.greaterThan(0, 'Should process frames in first cycle');

            Quagga.pause();
            await delay(100);
            expect(processedCount).to.equal(count1, 'No frames during first pause');

            await Quagga.start();
            await delay(250);
            const count2 = processedCount;
            expect(count2).to.be.greaterThan(count1, 'Should process frames in second cycle');

            Quagga.pause();
            await delay(100);
            expect(processedCount).to.equal(count2, 'No frames during second pause');

            await Quagga.start();
            await delay(250);
            expect(processedCount).to.be.greaterThan(count2, 'Should process frames in third cycle');
        });
    });

    describe('pause() with MediaStream track', () => {
        it('should keep the camera track active when paused', async () => {
            expect(CameraAccess.getActiveStream()?.active).to.equal(true, 'Stream should be active before pause');
            expect(CameraAccess.getActiveTrack()?.readyState).to.equal('live', 'Track should be live before pause');

            Quagga.pause();
            await delay(200);
            expect(CameraAccess.getActiveStream()?.active).to.equal(true, 'Stream should remain active after pause');
            expect(CameraAccess.getActiveTrack()?.readyState).to.equal('live', 'Track should remain live after pause');
        });
    });
});

describe('Live processor errors with a simulated camera', function liveProcessorErrors() {
    this.timeout(15000);
    it('can pause on a processor error and resume without reopening the camera', async () => {
        const container = document.createElement('div');
        document.body.appendChild(container);
        const failure = new Error('processor failed');
        const detected = sinon.spy();
        let failing = true;
        let attempts = 0;
        const log = sinon.stub(console, 'error');
        const reported = new Promise<void>((resolve) => {
            log.callsFake(() => resolve());
        });
        let onProcessed!: () => void;
        const processed = new Promise<void>((resolve) => {
            onProcessed = resolve;
        });
        try {
            await Quagga.init({
                inputStream: { type: 'LiveStream', target: container, constraints: { width: 320, height: 240 } },
                locate: false,
                liveErrorAction: 'pause',
                decoder: {
                    readers: ['ean_reader'],
                    scanlineProcessors: [(samples: { line: number[] }) => {
                        attempts++;
                        if (failing) throw failure;
                        return { line: samples.line.fill(0) };
                    }],
                },
            });
            Quagga.onDetected(detected);
            const track = CameraAccess.getActiveTrack();
            await Quagga.start();
            await reported;
            expect(attempts).to.equal(1);
            expect(log.calledOnce).to.equal(true);
            expect(log.firstCall.args[1]).to.equal(failure);
            expect(track?.readyState).to.equal('live');
            failing = false;
            Quagga.onProcessed(onProcessed);
            await Quagga.start();
            await processed;
            expect(attempts).to.be.greaterThan(1);
            expect(CameraAccess.getActiveTrack()).to.equal(track);
            expect(detected.called).to.equal(false);
        } finally {
            log.restore();
            Quagga.offProcessed(onProcessed);
            Quagga.offDetected(detected);
            await Quagga.stop();
            container.remove();
        }
    });
});

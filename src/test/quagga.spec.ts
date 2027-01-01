/* eslint-disable @typescript-eslint/ban-ts-comment */
import { expect } from 'chai';
import { describe, it, afterEach } from 'mocha';
import sinon from 'sinon';
import Events from '../common/events';
import BarcodeDecoder from '../decoder/barcode_decoder';
import QuaggaJSStaticInterface from '../quagga';
import Quagga from '../quagga/quagga';

const { ErrorCode } = QuaggaJSStaticInterface;

// A relative URL can resolve inside the Cypress spec iframe route.
// One byte is enough to exercise image decode failure without a network request.
const invalidImage = 'data:image/jpeg;base64,AA==';

const mockQuaggaInstance = {
    context: {},
    initializeData: () => {},
    initInputStream: (cb: () => void) => cb(),
};

describe('src/quagga.js', () => {
    afterEach(() => {
        sinon.restore();
    });

    const isErrorLike = (err: unknown): boolean => !!err && (
        err instanceof Error
        || (typeof DOMException !== 'undefined' && err instanceof DOMException)
        || typeof (err as { message?: string }).message === 'string'
    );

    it('publishes stable, distinct error codes', () => {
        const codes = Object.values(ErrorCode);
        expect(new Set(codes).size).to.equal(codes.length);
        expect(Object.isFrozen(ErrorCode)).to.equal(true);
        expect(ErrorCode.CAMERA_UNAVAILABLE).to.equal(-1);
    });

    it('keeps configuration errors as TypeErrors with serializable codes', async () => {
        let failure: unknown;
        try {
            await QuaggaJSStaticInterface.init({ decoder: { adjacentLineChecks: -1 } });
        } catch (err) {
            failure = err;
        }
        expect(failure).to.be.instanceOf(TypeError);
        expect(JSON.parse(JSON.stringify(failure))).to.deep.equal({
            name: 'TypeError',
            message: (failure as Error).message,
            code: ErrorCode.INVALID_CONFIGURATION,
        });
    });

    describe('init', () => {
        it('reports an unknown reader before starting the input stream', () => {
            const errors: Error[] = [];
            const callback = (err: Error) => errors.push(err);
            const initInputStream = sinon.spy();
            const previousConfig = { inputStream: { type: 'LiveStream' } };
            const context = { config: previousConfig, initAborted: true };
            const instance = { ...mockQuaggaInstance, context, initInputStream };
            const config = {
                inputStream: { type: 'ImageStream' },
                decoder: { readers: ['ean_reader', 'missing_reader'] },
            };
            // @ts-expect-error Partial Quagga instance for testing the input boundary.
            const result = QuaggaJSStaticInterface.init(config, callback, null, instance);
            expect(result).to.equal(undefined);
            expect(initInputStream.called).to.equal(false);
            expect(errors).to.have.lengthOf(1);
            expect(errors[0]).to.be.instanceOf(Error);
            expect(errors[0]).to.have.property('code', ErrorCode.UNKNOWN_READER);
            expect(errors[0].message).to.include('missing_reader');
            expect(context.config).to.equal(previousConfig);
            expect(context.initAborted).to.equal(true);
        });

        it('rejects an unknown supplement by name', async () => {
            const reader = { format: 'ean_reader', config: { supplements: ['missing_supplement'] } };
            const config = { decoder: { readers: [reader] }, src: '' };
            let error: unknown;
            try {
                await QuaggaJSStaticInterface.decodeSingle(config);
            } catch (err) {
                error = err;
            }
            expect(error).to.be.instanceOf(Error);
            expect(error).to.have.property('code', ErrorCode.UNKNOWN_READER);
            expect((error as Error).message).to.include('missing_supplement');
        });

        it('keeps the previous configuration when replacing readers fails', () => {
            const config = { readers: ['ean_reader'], debug: {} };
            const decoder = BarcodeDecoder.create(config, null);
            expect(() => decoder.setReaders(['missing_reader'])).to.throw('missing_reader');
            expect(config.readers).to.deep.equal(['ean_reader']);
        });

        it('returns undefined when callback provided', (done) => {
            // @ts-expect-error
            const ret = QuaggaJSStaticInterface.init({ }, done, null, mockQuaggaInstance);
            expect(ret).to.equal(undefined);
        });
        it('returns promise when no callback provided', () => {
            // @ts-expect-error
            const ret = QuaggaJSStaticInterface.init({ }, null, null, mockQuaggaInstance);
            expect(ret).to.be.a('promise');
            return ret;
        });
    });

    describe('decodeSingle cleanup', () => {
        [false, true].forEach((decodeFails) => {
            const outcome = decodeFails ? 'decode error' : 'result';

            [false, true].forEach((cleanupFails) => {
                const cleanup = cleanupFails ? 'rejects' : 'succeeds';

                it(`delivers the original ${outcome} before cleanup ${cleanup}`, async () => {
                    const result = { codeResult: { code: '123' } };
                    const decodeError = new Error('decode failed');
                    const cleanupError = new Error('cleanup failed');
                    const callback = sinon.spy();
                    const warn = sinon.stub(console, 'warn');
                    let finish!: () => void;
                    const pending = new Promise<void>((resolve, reject) => {
                        finish = cleanupFails ? () => reject(cleanupError) : resolve;
                    });
                    const stop = sinon.stub(Quagga.prototype, 'stop').returns(pending);
                    sinon.stub(QuaggaJSStaticInterface, 'init').callsFake((_config, cb?: (err?: Error) => void) => {
                        cb?.();
                    });
                    sinon.stub(Quagga.prototype, 'start').callsFake(async () => {
                        if (decodeFails) {
                            throw decodeError;
                        }
                        Events.publish('processed', result);
                    });

                    const decoded = QuaggaJSStaticInterface.decodeSingle({ src: 'unused' }, callback);
                    const value: unknown = await decoded.catch((err: unknown) => err);
                    expect(value).to.equal(decodeFails ? decodeError : result);
                    expect(stop.calledOnce).to.equal(true);
                    expect(callback.callCount).to.equal(decodeFails ? 0 : 1);
                    if (!decodeFails) {
                        expect(callback.calledOnceWithExactly(result)).to.equal(true);
                        expect(stop.calledBefore(callback)).to.equal(true);
                    }
                    finish();
                    await Promise.resolve();
                    expect(stop.calledOnce).to.equal(true);
                    expect(callback.callCount).to.equal(decodeFails ? 0 : 1);
                    expect(warn.callCount).to.equal(cleanupFails ? 1 : 0);
                    if (cleanupFails) {
                        expect(warn.firstCall.args[1]).to.equal(cleanupError);
                    }
                });
            });
        });
    });

    describe('start', () => {
        it('throws descriptive error when called without init() and no config provided', () => {
            // Call the actual start() method without any arguments
            // This should throw because init() was never called (framegrabber is undefined)
            expect(() => QuaggaJSStaticInterface.start()).to.throw(
                'start() was called before init() completed. '
                + 'Call init() first, or call start(config) to combine init and start.',
            );
        });

        it('reports NOT_INITIALIZED when calling start before init', () => {
            expect(() => QuaggaJSStaticInterface.start()).to.throw()
                .with.property('code', ErrorCode.NOT_INITIALIZED);
        });

        it('start(config) rejects with a missing source error when src is empty', () => {
            const result = QuaggaJSStaticInterface.start({
                inputStream: { type: 'ImageStream', src: '' },
            });
            expect(result).to.be.a('promise');
            return result!.catch((err) => {
                expect(err).to.exist;
                expect(isErrorLike(err)).to.equal(true);
                expect(err).to.have.property('code', ErrorCode.MISSING_IMAGE_SOURCE);
                expect((err as Error).message).to.equal('Image source (src) is required in stream configuration');
            });
        });

        it('start(config) with a bad file source rejects with a decode-related image error', () => {
            const result = QuaggaJSStaticInterface.start({
                inputStream: { type: 'ImageStream', src: invalidImage, sequence: false },
            });
            expect(result).to.be.a('promise');
            return result!.catch((err) => {
                expect(err).to.exist;
                expect(isErrorLike(err)).to.equal(true);
                const message = (err as Error).message ?? String(err);
                expect(
                    message.includes('error decoding pixels in loadImages')
                    || message.includes('getImageData')
                    || message.includes('source width is 0'),
                ).to.equal(true);
            });
        });

        it('start(config) returns a Promise when no callback is provided', () => {
            // When config is provided without a callback, start should return a Promise.
            const result = QuaggaJSStaticInterface.start({
                inputStream: { type: 'ImageStream', src: invalidImage, sequence: false },
            });
            expect(result).to.be.a('promise');
            return result!.catch((err) => {
                expect(err).to.exist;
                expect(isErrorLike(err)).to.equal(true);
            });
        });

        describe('combined initialization and startup', () => {
            function stubStartup() {
                sinon.stub(QuaggaJSStaticInterface, 'init').callsFake((_config, cb?: (err?: Error) => void) => {
                    cb?.();
                });
                return sinon.stub(Quagga.prototype, 'start');
            }

            function delayedFrame() {
                let resolve!: () => void;
                let reject!: (err: Error) => void;
                const promise = new Promise<void>((success, failure) => {
                    resolve = success;
                    reject = failure;
                });
                stubStartup().returns(promise);
                return { promise, resolve, reject };
            }

            [false, true].forEach((fails) => {
                const outcome = fails ? 'rejection' : 'success';
                it(`waits for delayed ${outcome} before settling the promise`, async () => {
                    const frame = delayedFrame();
                    const error = new Error('decode failed');
                    const done = sinon.spy();
                    const pending = QuaggaJSStaticInterface.start({})!.then(() => {
                        done();
                    }, (err: unknown) => {
                        done(err);
                    });
                    await Promise.resolve();
                    expect(done.called).to.equal(false);
                    if (fails) {
                        frame.reject(error);
                    } else {
                        frame.resolve();
                    }
                    await pending;
                    expect(done.calledOnce).to.equal(true);
                    expect(done.firstCall.args[0]).to.equal(fails ? error : undefined);
                });

                it(`calls back once after delayed ${outcome}`, async () => {
                    const frame = delayedFrame();
                    const error = new Error('decode failed');
                    const done = sinon.spy();
                    expect(QuaggaJSStaticInterface.start({}, done)).to.equal(undefined);
                    expect(done.called).to.equal(false);
                    if (fails) {
                        frame.reject(error);
                    } else {
                        frame.resolve();
                    }
                    await frame.promise.catch(() => undefined);
                    expect(done.calledOnce).to.equal(true);
                    expect(done.firstCall.args[0]).to.equal(fails ? error : undefined);
                });
            });

            it('reports synchronous startup failures through either API', async () => {
                const error = new Error('startup failed');
                stubStartup().throws(error);
                const done = sinon.spy();
                expect(QuaggaJSStaticInterface.start({}, done)).to.equal(undefined);
                expect(done.calledOnceWithExactly(error)).to.equal(true);
                expect(await QuaggaJSStaticInterface.start({})!.catch((err: unknown) => err)).to.equal(error);
            });

            it('reports live startup immediately and completes without a frame promise', async () => {
                stubStartup().returns(undefined);
                const done = sinon.spy();
                const config = { inputStream: { type: 'LiveStream' as const } };
                expect(QuaggaJSStaticInterface.start(config, done)).to.equal(undefined);
                expect(done.calledOnceWithExactly()).to.equal(true);
                await QuaggaJSStaticInterface.start(config);
            });

            it('does not call a throwing success callback twice', () => {
                stubStartup().returns(undefined);
                const error = new Error('callback failed');
                const done = sinon.stub().throws(error);
                expect(() => QuaggaJSStaticInterface.start({}, done)).to.throw(error);
                expect(done.callCount).to.equal(1);
            });
        });
    });
});

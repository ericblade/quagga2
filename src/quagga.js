import merge from 'lodash/merge';
import ResultCollector from './analytics/result_collector';
import Events from './common/events';
import ImageDebug from './common/image_debug';
import ImageWrapper from './common/image_wrapper';
import './common/typedefs';
import Config from './config/config';
import validateAdjacentLineSettings from './decoder/adjacent_line_validation';
import BarcodeDecoder from './decoder/barcode_decoder';
import resolveScanlineExtensions from './decoder/scanline_extensions';
import { ScanlineProcessors, resolveScanlineProcessors } from './decoder/scanline_processors';
import CameraAccess from './input/camera_access';
import { createError, ErrorCode } from './quagga/Exception';
import Quagga from './quagga/quagga';
import * as Readers from './reader/index';

const instance = new Quagga();
const _context = instance.context;

/** @typedef {import('../type-definitions/quagga').QuaggaJSConfigObject} QuaggaConfig */
/** @typedef {(err?: Error) => void} InitCallback */

const QuaggaJSStaticInterface = {
    /**
     * @overload
     * @param {QuaggaConfig} config
     * @param {undefined | null} [cb]
     * @param {ImageWrapper | null} [imageWrapper]
     * @param {Quagga} [quaggaInstance]
     * @returns {Promise<void>}
     */
    /**
     * @overload
     * @param {QuaggaConfig} config
     * @param {InitCallback} cb
     * @param {ImageWrapper | null} [imageWrapper]
     * @param {Quagga} [quaggaInstance]
     * @returns {void}
     */
    /**
     * @param {QuaggaConfig} config
     * @param {InitCallback | null} [callback]
     * @param {ImageWrapper | null} [imageWrapper]
     * @param {Quagga} [quaggaInstance]
     */
    init(config, callback, imageWrapper, quaggaInstance = instance) {
        let cb = callback;
        let promise;
        if (!cb) {
            promise = new Promise((resolve, reject) => {
                cb = (err) => {
                    if (err) {
                        reject(err);
                    } else {
                        resolve();
                    }
                };
            });
        }
        /** @type {QuaggaConfig} */
        const mergedConfig = merge({}, Config, config);
        try {
            BarcodeDecoder.validateReaders(mergedConfig.decoder.readers);
            resolveScanlineProcessors(mergedConfig.decoder.scanlineProcessors);
            resolveScanlineExtensions(mergedConfig.decoder.scanlineExtensions);
            validateAdjacentLineSettings(mergedConfig.decoder);
        } catch (err) {
            cb(err);
            return promise;
        }
        // Initialize the supplied scanner itself, including the separate instance used by decodeSingle.
        const { context } = quaggaInstance;
        // Reset the initAborted flag when starting a new init
        context.initAborted = false;
        context.config = mergedConfig;
        // TODO #179: pending restructure in Issue #179, we are temp disabling workers
        if (context.config.numOfWorkers > 0) {
            context.config.numOfWorkers = 0;
        }
        if (imageWrapper) {
            context.onUIThread = false;
            quaggaInstance.initializeData(imageWrapper);
            if (cb) {
                cb();
            }
        } else {
            quaggaInstance.initInputStream(cb);
        }
        return promise;
    },
    start(config, callback) {
        if (config) {
            /**
             * @param {() => void} success
             * @param {(err: unknown) => void} failure
             */
            const startAfterInit = (success, failure) => {
                this.init(config, (err) => {
                    if (err) {
                        failure(err);
                        return;
                    }
                    let frame;
                    try {
                        frame = instance.start();
                    } catch (startErr) {
                        failure(startErr);
                        return;
                    }
                    // Live startup completes immediately. A single frame can finish asynchronously.
                    if (frame) {
                        frame.then(success, failure);
                    } else {
                        success();
                    }
                });
            };
            if (callback) {
                startAfterInit(callback, callback);
                return undefined;
            }
            return new Promise(startAfterInit);
        }
        // If init() hasn't been completed, throw an error
        if (!_context.framegrabber) {
            throw createError(ErrorCode.NOT_INITIALIZED, 'start() was called before init() completed. '
                + 'Call init() first, or call start(config) to combine init and start.');
        }
        return instance.start();
    },
    stop() {
        return instance.stop();
    },
    pause() {
        _context.stopped = true;
    },
    onDetected(callback) {
        if (!callback || (typeof callback !== 'function' && (typeof callback !== 'object' || !callback.callback))) {
            console.trace('* warning: Quagga.onDetected called with invalid callback, ignoring');
            return;
        }
        Events.subscribe('detected', callback);
    },
    offDetected(callback) {
        Events.unsubscribe('detected', callback);
    },
    onProcessed(callback) {
        if (!callback || (typeof callback !== 'function' && (typeof callback !== 'object' || !callback.callback))) {
            console.trace('* warning: Quagga.onProcessed called with invalid callback, ignoring');
            return;
        }
        Events.subscribe('processed', callback);
    },
    offProcessed(callback) {
        Events.unsubscribe('processed', callback);
    },
    setReaders(readers) {
        if (!readers) {
            console.trace('* warning: Quagga.setReaders called with no readers, ignoring');
            return;
        }
        instance.setReaders(readers);
    },
    registerReader(name, reader) {
        if (!name) {
            console.trace('* warning: Quagga.registerReader called with no name, ignoring');
            return;
        }
        if (!reader) {
            console.trace('* warning: Quagga.registerReader called with no reader, ignoring');
            return;
        }
        instance.registerReader(name, reader);
    },
    registerResultCollector(resultCollector) {
        if (resultCollector && typeof resultCollector.addResult === 'function') {
            _context.resultCollector = resultCollector;
        }
    },
    get canvas() {
        return _context.canvasContainer;
    },
    drawScannerArea() {
        return instance.drawScannerArea();
    },
    decodeSingle(options, resultCallback) {
        const quaggaInstance = new Quagga();
        const config = merge({
            inputStream: {
                type: 'ImageStream',
                sequence: false,
                size: 800,
                src: options.src,
            },
            numOfWorkers: (typeof ENV !== 'undefined' && ENV.development && options.debug) ? 0 : 1,
            locator: {
                halfSample: false,
            },
        }, options);
        // TODO #175: restructure worker support so that it will work with typescript using worker-loader
        // https://webpack.js.org/loaders/worker-loader/
        if (config.numOfWorkers > 0) {
            config.numOfWorkers = 0;
        }
        // workers require Worker and Blob support presently, so if no Blob or Worker then set
        // workers to 0.
        if (config.numOfWorkers > 0 && (typeof Blob === 'undefined' || typeof Worker === 'undefined')) {
            console.warn('* no Worker and/or Blob support - forcing numOfWorkers to 0');
            config.numOfWorkers = 0;
        }
        return new Promise((resolve, reject) => {
            try {
                this.init(config, (err) => {
                    if (err) {
                        reject(err);
                        return;
                    }
                    // Sync the decodeSingle instance's canvas to the global _context so Quagga.canvas works
                    _context.canvasContainer = quaggaInstance.context.canvasContainer;

                    // Deliver the result or original decode error without waiting for cleanup.
                    const cleanup = () => {
                        quaggaInstance.stop().catch((error) => {
                            console.warn('Quagga.decodeSingle cleanup failed', error);
                        });
                    };

                    const onProcessed = (result) => {
                        cleanup();
                        if (resultCallback) {
                            resultCallback.call(null, result);
                        }
                        resolve(result);
                    };
                    Events.once('processed', onProcessed, true);
                    quaggaInstance.start()?.catch((error) => {
                        Events.unsubscribe('processed', onProcessed);
                        cleanup();
                        reject(error);
                    });
                }, null, quaggaInstance);
            } catch (err) {
                reject(err);
            }
        });
    },
    // add the usually expected "default" for use with require, build step won't allow us to
    // write to module.exports so do it here.
    get default() {
        return QuaggaJSStaticInterface;
    },
    ErrorCode,
    Readers,
    ScanlineProcessors,
    CameraAccess,
    ImageDebug,
    ImageWrapper,
    ResultCollector,
};

export default QuaggaJSStaticInterface;
// export BarcodeReader and other utilities for external plugins
export {
    BarcodeDecoder,
    Readers,
    ScanlineProcessors,
    CameraAccess,
    ImageDebug,
    ImageWrapper,
    ResultCollector,
};

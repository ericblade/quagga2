/* Worker functions. These are straight from the original quagga.js file.
 * Not presently used, as worker support is non-functional.  Keeping them around temporarily
 * to refer to until it is re-implemented. We may be able to fix/use some of this.
 */

import type { BarcodeReaderConstructor, QuaggaJSConfigObject, XYSize } from '../../type-definitions/quagga';
import type { InputStream } from '../input/input_stream/input_stream.d';
import type { FrameGrabber, ReaderList, ScanResult } from '../QuaggaContext';

type WorkerConfig = Omit<QuaggaJSConfigObject, 'inputStream'> & {
    inputStream: Omit<QuaggaJSConfigObject['inputStream'], 'target'> & { target: null };
};

type WorkerCommand =
    | { cmd: 'init'; config: WorkerConfig; imageData: Uint8Array; size: Pick<XYSize, 'x' | 'y'> }
    | { cmd: 'process'; imageData: Uint8Array }
    | { cmd: 'setReaders'; readers: ReaderList }
    | { cmd: 'registerReader'; name: string; reader: BarcodeReaderConstructor };

type WorkerReply =
    | { event: 'initialized'; imageData: Uint8Array }
    | { event: 'processed'; imageData: Uint8Array; result: ScanResult | null }
    | { event: 'error'; message: string };

interface WorkerImage {
    data: Uint8Array;
}

interface WorkerQuagga {
    ImageWrapper: new (size: Pick<XYSize, 'x' | 'y'>, data: Uint8Array) => WorkerImage;
    init(config: WorkerConfig, ready: () => void, image: WorkerImage): void;
    onProcessed(callback: (result: ScanResult | null) => void): void;
    registerReader(name: string, reader: BarcodeReaderConstructor): void;
    setReaders(readers: ReaderList): void;
    start(): void;
}

// The serialized worker runs in a dedicated worker scope, outside the DOM.
declare const self: {
    onmessage: (event: MessageEvent<WorkerCommand>) => void;
    postMessage(message: WorkerReply, transfer?: Transferable[]): void;
};
// The worker factory is injected under this exact name by the legacy bundle.
// eslint-disable-next-line @typescript-eslint/naming-convention
declare const __factorySource__: string | undefined;
declare const publishResult: ((result: ScanResult | null, image: Uint8Array) => void) | undefined;

export interface QWorkerThread {
    busy: boolean;
    imageData: Uint8Array;
    worker: Worker;
}

let workerPool: QWorkerThread[] = [];

export function updateWorkers(frameGrabber: FrameGrabber): boolean | null {
    if (workerPool.length) {
        const availableWorker = workerPool.find((workerThread) => !workerThread.busy);
        if (availableWorker) {
            frameGrabber.attachData(availableWorker.imageData);
            if (frameGrabber.grab()) {
                availableWorker.busy = true;
                availableWorker.worker.postMessage({
                    cmd: 'process',
                    imageData: availableWorker.imageData,
                } satisfies WorkerCommand, [availableWorker.imageData.buffer]);
            }
            return true;
        }
        return false;
    }
    return null;
}

function configForWorker(config: QuaggaJSConfigObject): WorkerConfig {
    return {
        ...config,
        inputStream: {
            ...config.inputStream,
            target: null,
        },
    };
}

// Keep this function self-contained. generateWorkerBlob serializes its source.
function workerInterface(factory?: () => { default?: WorkerQuagga }) {
    const Quagga = factory?.().default;
    if (!Quagga) {
        self.postMessage({ event: 'error', message: 'Quagga could not be created' });
        return;
    }
    let imageWrapper: WorkerImage;

    function onProcessed(result: ScanResult | null) {
        self.postMessage({
            event: 'processed',
            imageData: imageWrapper.data,
            result,
        }, [imageWrapper.data.buffer]);
    }

    function workerInterfaceReady() {
        self.postMessage({
            event: 'initialized',
            imageData: imageWrapper.data,
        }, [imageWrapper.data.buffer]);
    }

    self.onmessage = function (e) {
        if (e.data.cmd === 'init') {
            const { config } = e.data;
            config.numOfWorkers = 0;
            imageWrapper = new Quagga.ImageWrapper({
                x: e.data.size.x,
                y: e.data.size.y,
            }, new Uint8Array(e.data.imageData));
            Quagga.init(config, workerInterfaceReady, imageWrapper);
            Quagga.onProcessed(onProcessed);
        } else if (e.data.cmd === 'process') {
            imageWrapper.data = new Uint8Array(e.data.imageData);
            Quagga.start();
        } else if (e.data.cmd === 'setReaders') {
            Quagga.setReaders(e.data.readers);
        } else if (e.data.cmd === 'registerReader') {
            Quagga.registerReader(e.data.name, e.data.reader);
        }
    };
}

function generateWorkerBlob() {
    const factorySource = typeof __factorySource__ === 'undefined' ? undefined : __factorySource__;
    const blob = new Blob(
        [`(${workerInterface.toString()})(${factorySource});`],
        { type: 'text/javascript' },
    );

    return window.URL.createObjectURL(blob);
}

export function initWorker(
    config: QuaggaJSConfigObject,
    inputStream: InputStream,
    cb: (worker: QWorkerThread) => void,
): void {
    const blobURL = generateWorkerBlob();
    const worker = new Worker(blobURL);

    const workerThread: QWorkerThread = {
        worker,
        imageData: new Uint8Array(inputStream.getWidth() * inputStream.getHeight()),
        busy: true,
    };

    workerThread.worker.onmessage = function (e: MessageEvent<WorkerReply>) {
        if (e.data.event === 'initialized') {
            URL.revokeObjectURL(blobURL);
            workerThread.busy = false;
            workerThread.imageData = new Uint8Array(e.data.imageData);
            if (typeof ENV !== 'undefined' && ENV.development) {
                console.log('Worker initialized');
            }
            cb(workerThread);
        } else if (e.data.event === 'processed') {
            workerThread.imageData = new Uint8Array(e.data.imageData);
            workerThread.busy = false;
            // TODO: connect publishResult when worker support returns. See #466.
            if (typeof publishResult !== 'undefined') {
                publishResult(e.data.result, workerThread.imageData);
            }
        } else if (e.data.event === 'error') {
            if (typeof ENV !== 'undefined' && ENV.development) {
                console.log(`Worker error: ${e.data.message}`);
            }
        }
    };

    workerThread.worker.postMessage({
        cmd: 'init',
        size: { x: inputStream.getWidth(), y: inputStream.getHeight() },
        imageData: workerThread.imageData,
        config: configForWorker(config),
    } satisfies WorkerCommand, [workerThread.imageData.buffer]);
}

export function adjustWorkerPool(
    capacity: number,
    config?: QuaggaJSConfigObject,
    inputStream?: InputStream,
    cb?: () => void,
): void {
    const increaseBy = capacity - workerPool.length;
    if (increaseBy === 0 && cb) {
        cb();
    } else if (increaseBy < 0) {
        const workersToTerminate = workerPool.slice(increaseBy);
        workersToTerminate.forEach((workerThread) => {
            workerThread.worker.terminate();
            if (typeof ENV !== 'undefined' && ENV.development) {
                console.log('Worker terminated!');
            }
        });
        workerPool = workerPool.slice(0, increaseBy);
        if (cb) {
            cb();
        }
    } else {
        const workerInitialized = (workerThread: QWorkerThread) => {
            workerPool.push(workerThread);
            if (workerPool.length >= capacity && cb) {
                cb();
            }
        };

        if (config && inputStream) {
            for (let i = 0; i < increaseBy; i++) {
                initWorker(config, inputStream, workerInitialized);
            }
        }
    }
}

export function setReaders(readers: ReaderList): void {
    const command: WorkerCommand = { cmd: 'setReaders', readers };
    workerPool.forEach(({ worker }) => worker.postMessage(command));
}

export function registerReader(name: string, reader: BarcodeReaderConstructor): void {
    const command: WorkerCommand = { cmd: 'registerReader', name, reader };
    workerPool.forEach(({ worker }) => worker.postMessage(command));
}

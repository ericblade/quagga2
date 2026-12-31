import type ImageWrapper from './common/image_wrapper';
import type {
    Barcode,
    BarcodeReaderConstructor,
    QuaggaJSConfigObject,
    QuaggaJSReaderConfig,
    QuaggaJSCodeResult,
    XYSize,
} from '../type-definitions/quagga';
import type { InputStream } from './input/input_stream/input_stream.d';
import type { QWorkerThread } from './quagga/qworker';
import type { Box, Line } from './quagga/transform';

// A missed candidate can have just a box. Whole-image readers may omit geometry,
// and multiple mode wraps the individual results in a barcodes array.
export interface ScanResult {
    angle?: number;
    barcodes?: ScanResult[];
    box?: Box;
    boxes?: Box[];
    codeResult?: Partial<Omit<Barcode, 'format'>> & QuaggaJSCodeResult;
    line?: Line;
    pattern?: number[];
}

export type ReaderList = (string | QuaggaJSReaderConfig)[];

export interface FrameGrabber {
    attachData(data: ImageWrapper['data']): void;
    getSize(): Pick<XYSize, 'x' | 'y'>;
    grab(): boolean;
}

interface Decoder {
    decodeFromBoundingBoxes(boxes: Box[]): ScanResult | Promise<ScanResult>;
    decodeFromImage(image: ImageWrapper): Promise<ScanResult | null>;
    registerReader(name: string, reader: BarcodeReaderConstructor): void;
    setReaders(readers: ReaderList): void;
}

interface ResultCollector {
    addResult(data: ImageWrapper['data'], size: Pick<XYSize, 'x' | 'y'>, code: QuaggaJSCodeResult): void;
}

export class CanvasInfo<T> {
    image?: T | null;
    overlay?: T | null;
}

export class CanvasContainer {
    public readonly ctx: CanvasInfo<CanvasRenderingContext2D>;
    public readonly dom: CanvasInfo<HTMLCanvasElement>;

    constructor() {
        this.ctx = new CanvasInfo();
        this.dom = new CanvasInfo();
    }
}

export class QuaggaContext {
    public config?: QuaggaJSConfigObject;

    public inputStream?: InputStream | null;

    public framegrabber?: FrameGrabber | null;

    public inputImageWrapper?: ImageWrapper;

    public stopped = false;

    /**
     * Flag indicating that stop() was called while init() was still in progress.
     * This is used to handle race conditions in React StrictMode where components
     * are mounted/unmounted rapidly, causing init() to be called, then stop(),
     * then init() again before the first init() completes.
     */
    public initAborted = false;

    public boxSize?: Box;

    public resultCollector?: ResultCollector;

    public decoder?: Decoder;

    public workerPool: QWorkerThread[] = [];

    public onUIThread = true;

    public readonly canvasContainer = new CanvasContainer();
}

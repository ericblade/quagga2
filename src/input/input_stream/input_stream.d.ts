import { XYSize, Point } from '../../../type-definitions/quagga.d';

export type StreamEventArgs = [arg?: unknown];
type EventHandler = (...args: StreamEventArgs) => void;

export type EventHandlerList = Record<string, EventHandler[]>;

export interface InputStream {
    addEventListener(event: string, f: EventHandler, bool?: boolean): void;
    clearEventHandlers(): void;
    ended(): boolean;
    getCanvasSize(): XYSize;
    getConfig(): any;
    getFrame(): any;
    getHeight(): number;
    getRealHeight(): number;
    getRealWidth(): number;
    getTopRight(): Point;
    getWidth(): number;
    pause(): void;
    play(): void;
    /** Canvas pixels per decoder pixel along each axis. Defaults to one. */
    readonly sampleScale?: 1 | 2;
    setAttribute(name: string, value: string): void;
    setCanvasSize(size: XYSize): void;
    setCurrentTime(time: number): void;
    setHeight(height: number): void;
    setInputStream(config: any): Promise<void>;
    setTopRight(topRight: Point): void;
    setWidth(width: number): void;
    trigger(eventName: string, args?: StreamEventArgs): void;
}

type VideoStreamFactory = (video: HTMLVideoElement) => InputStream;
type LiveStreamFactory = (video: HTMLVideoElement) => InputStream;
type ImageStreamFactory = () => InputStream;

export interface InputStreamFactory {
    createImageStream: ImageStreamFactory;
    createLiveStream: LiveStreamFactory;
    createVideoStream: VideoStreamFactory;
}

import type { XYSize, Point, QuaggaJSConfigObject } from '../../../type-definitions/quagga.d';
import type { NdArray } from 'ndarray';

export type InputStreamConfig = NonNullable<QuaggaJSConfigObject['inputStream']>;

export interface ImageFrame {
    img: HTMLImageElement;
    tags?: { orientation?: number } | null;
}

export type StreamEventArgs = [arg?: unknown];
type EventHandler = (...args: StreamEventArgs) => void;

export type EventHandlerList = Record<string, EventHandler[]>;

export interface InputStream {
    addEventListener(event: string, f: EventHandler, bool?: boolean): void;
    clearEventHandlers(): void;
    ended(): boolean;
    getCanvasSize(): XYSize;
    getConfig(): InputStreamConfig | null;
    getFrame(): HTMLVideoElement | ImageFrame | NdArray<Uint8Array> | null | undefined;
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
    setInputStream(config: InputStreamConfig): Promise<void>;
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

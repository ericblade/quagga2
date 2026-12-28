/* eslint-disable no-param-reassign */
import type { Point } from '../../type-definitions/quagga.d';

export type Box = Array<[ number, number ]>;

export type Line = [ Point, Point ];

export function moveBox(box: Box, xOffset: number, yOffset: number, scale = 1): void {
    let corner = box.length;
    while (corner--) {
        box[corner][0] = box[corner][0] * scale + xOffset;
        box[corner][1] = box[corner][1] * scale + yOffset;
    }
}

export function moveLine(line: Line, xOffset: number, yOffset: number, scale = 1): void {
    line[0].x = line[0].x * scale + xOffset;
    line[0].y = line[0].y * scale + yOffset;
    line[1].x = line[1].x * scale + xOffset;
    line[1].y = line[1].y * scale + yOffset;
}

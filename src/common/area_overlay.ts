import { type XYSize } from '../../type-definitions/quagga.d';

interface AreaRect {
    height: number;
    width: number;
    x: number;
    y: number;
}

// A blank edge, like an omitted edge, leaves that side of the canvas uncropped.
function edgeFraction(edge?: string): number {
    return edge ? parseInt(edge, 10) / 100 : 0;
}

/**
 * Calculates the area rectangle from the area configuration percentages.
 * This converts percentage-based area boundaries to pixel coordinates.
 *
 * @param canvasSize - The size of the canvas
 * @param area - The area configuration with top, right, bottom, left as percentage strings
 * @returns The calculated rectangle with x, y, width, height
 */
export function calculateAreaRect(
    canvasSize: XYSize,
    area: { bottom?: string; left?: string, right?: string; top?: string; },
): AreaRect {
    const canvasWidth = canvasSize.x;
    const canvasHeight = canvasSize.y;

    const top = edgeFraction(area.top);
    const right = edgeFraction(area.right);
    const bottom = edgeFraction(area.bottom);
    const left = edgeFraction(area.left);

    const x = canvasWidth * left;
    const y = canvasHeight * top;
    const width = canvasWidth - canvasWidth * right - x;
    const height = canvasHeight - canvasHeight * bottom - y;

    return {
        x,
        y,
        width,
        height,
    };
}

/**
 * Checks if the area is defined and different from the default (full canvas).
 *
 * @param area - The area configuration
 * @returns true if area is defined and not the default full canvas
 */
export function isAreaDefined(
    area?: { bottom?: string; left?: string, right?: string; top?: string; },
): boolean {
    if (!area) {
        return false;
    }
    // Check if any value is different from 0%
    return (
        (area.top !== undefined && area.top !== '0%')
        || (area.right !== undefined && area.right !== '0%')
        || (area.bottom !== undefined && area.bottom !== '0%')
        || (area.left !== undefined && area.left !== '0%')
    );
}

/**
 * Checks if area visualization should be drawn based on borderColor or borderWidth being defined.
 *
 * @param area - The area configuration
 * @returns true if visualization should be drawn (borderColor is defined or borderWidth > 0)
 */
export function shouldDrawAreaOverlay(
    area?: { backgroundColor?: string, borderColor?: string; borderWidth?: number; },
): boolean {
    if (!area) {
        return false;
    }
    return (
        (area.borderColor !== undefined && area.borderColor !== '')
        || (area.borderWidth !== undefined && area.borderWidth > 0)
        || (area.backgroundColor !== undefined && area.backgroundColor !== '')
    );
}

/**
 * Draws the scan area boundary on the overlay canvas.
 * This visually highlights the region where Quagga is looking for barcodes.
 *
 * @param ctx - The canvas 2D rendering context (overlay canvas)
 * @param canvasSize - The size of the canvas
 * @param area - The area configuration with top, right, bottom, left as percentage strings
 * @param borderColor - The color of the area border (default: 'rgba(0, 255, 0, 0.5)')
 * @param borderWidth - The width of the border line (default: 2)
 * @param backgroundColor - The background color to fill the area (optional)
 */
export function drawAreaOverlay(
    ctx: CanvasRenderingContext2D,
    canvasSize: XYSize,
    area: { bottom?: string; left?: string, right?: string; top?: string; },
    borderColor = 'rgba(0, 255, 0, 0.5)',
    borderWidth = 2,
    backgroundColor?: string,
): void {
    const rect = calculateAreaRect(canvasSize, area);

    // Draw background fill if specified
    if (backgroundColor) {
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    }

    // Draw border if borderWidth > 0
    if (borderWidth > 0) {
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = borderWidth;
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
    }
}

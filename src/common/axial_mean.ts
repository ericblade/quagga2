/**
 * Average bar orientations in radians. A half turn leaves a bar unchanged.
 * Doubling the angles lets us find a reference direction across the 0/π boundary.
 */
export default function axialMean(angles: readonly number[]): number {
    let x = 0;
    let y = 0;
    angles.forEach((angle) => {
        x += Math.cos(2 * angle);
        y += Math.sin(2 * angle);
    });
    const center = Math.atan2(y, x) / 2;
    // Measure each angle within a quarter turn of the reference before averaging.
    let offset = 0;
    angles.forEach((angle) => {
        const diff = angle - center;
        offset += diff - Math.PI * Math.round(diff / Math.PI);
    });
    const mean = center + offset / angles.length;
    return mean - Math.PI * Math.floor(mean / Math.PI);
}

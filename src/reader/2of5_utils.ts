export default function verifyCounterLength(counters: readonly number[]): boolean {
    return counters.length % 10 === 0;
}

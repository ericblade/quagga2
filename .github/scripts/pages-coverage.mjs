import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

function report(name, directory, path) {
    const { total } = JSON.parse(readFileSync(`${directory}/coverage-summary.json`, 'utf8'));
    const percentages = ['statements', 'branches', 'functions', 'lines'].map((metric) => {
        const value = total[metric]?.pct;
        if (!Number.isFinite(value) || value < 0 || value > 100) {
            throw new Error(`Invalid ${name} coverage for ${metric}`);
        }
        return `${value.toFixed(2)}%`;
    });
    return { name, path, percentages };
}

const commit = process.env.COMMIT_SHA;
if (!/^[a-f0-9]{40}$/.test(commit)) {
    throw new Error('Expected the checked-out commit SHA in COMMIT_SHA');
}

const coverage = {
    commit,
    date: new Date().toISOString().slice(0, 10),
    reports: [
        report('Node', 'coverage-node', 'coverage/node/'),
        report('Browser', 'coverage', 'coverage/browser/'),
    ],
};

mkdirSync('docs/_data', { recursive: true });
writeFileSync('docs/_data/coverage.json', JSON.stringify(coverage));

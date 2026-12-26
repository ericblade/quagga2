# GitHub Copilot Instructions for Quagga2

## Repository Overview

Quagga2 is a barcode scanner library written in TypeScript that bundles all dependencies with Webpack. The project produces standalone browser (`dist/quagga.min.js`) and Node.js (`lib/quagga.js`) builds.

## Key Architecture Principles

1. **All dependencies are bundled** - Consumers never install our dependencies directly, so everything goes in `devDependencies`
2. **TypeScript 5.9.3** - We use modern TypeScript with strict type checking
3. **Webpack 4** - Pinned due to compatibility constraints (v5 migration not yet done)
4. **Old test tooling** - mocha@5, chai@4 are pinned (newer versions have breaking changes)

## Critical Files to Maintain

### DEPENDENCIES.md

**Always check if `DEPENDENCIES.md` needs updating when:**

- Adding, removing, or upgrading any npm package
- Changing what packages are imported in `src/` files
- Modifying build configuration (webpack, babel)
- Discovering security vulnerabilities or applying overrides
- Changing version pinning strategy in `.ncurc.json`

**Update these sections:**
- "Runtime Code Dependencies" - if adding/removing imports
- "Build & Development Tools" - if adding dev tooling
- "Overrides" - if modifying `package.json` overrides field
- "Bundle Size Impact" - if adding runtime dependencies
- "Security Considerations" - if addressing CVEs
- "Version Constraints" - if pinning versions in `.ncurc.json`
- "Last updated" date at bottom

### .ncurc.json

This file controls which packages `npm-check-updates` can upgrade:

```json
{
  "reject": ["mocha", "@types/mocha", "webpack", "webpack-cli", "cypress", "@cypress/*", "babel-loader", "source-map-loader", "chai", "eslint"]
}
```

**When adding to reject list:**
- Document the reason in `DEPENDENCIES.md` → "Version Constraints" → "Pinned Versions"
- Explain what breaks if the package is upgraded

### package.json

**Special considerations:**
- All dependencies go in `devDependencies` (we bundle everything)
- `overrides` field is used for security fixes of transitive dependencies
- Version pinning is handled by `.ncurc.json`, not strict versions here

## Development Workflow

### Before Making Changes

1. Run `git status` to check current branch (should be on `dev` or feature branch, not `master`)
2. Run `npm run check-types` to verify TypeScript compiles
3. Run `npm run lint` to check code style

### When Adding Dependencies

1. **Determine dependency type:**
   - Is it imported in `src/` code? → Runtime dependency (but still goes in `devDependencies`)
   - Is it only used by build tools? → Build tool (in `devDependencies`)

2. **Check bundle impact:**
   ```bash
   npm install --save-dev <package>
   npm run build:prod
   # Check size of dist/quagga.min.js before and after
   ```

3. **Update documentation:**
   - Add entry to `DEPENDENCIES.md` under appropriate section
   - If pinning version, add to `.ncurc.json` reject list and document why

4. **Test thoroughly:**
   ```bash
   npm run build-and-test
   ```

### When Upgrading Dependencies

1. **Use upgrade script:**
   ```bash
   npm run upgrade-deps   # Automated upgrade with testing (use cautiously)
   ```

2. **Check rejected packages:**
   - Review `.ncurc.json` reject list
   - Verify if any can be safely upgraded now
   - Update `DEPENDENCIES.md` if upgrading previously-pinned packages

3. **Test extensively:**
   - Run full test suite: `npm run build-and-test`
   - Test example files in browser: `docs/examples/live_w_locator.html`
   - Check Cypress tests: `npm run cypress:run`

### When Removing Dependencies

1. **Verify it's unused:**
   ```bash
   grep -r "from 'package-name'" src/
   grep -r 'from "package-name"' src/
   grep -r "require('package-name')" src/
   ```

2. **Check transitive usage:**
   ```bash
   npm ls package-name  # See if other packages depend on it
   ```

3. **Update documentation:**
   - Remove from `DEPENDENCIES.md`
   - Remove from `.ncurc.json` if it was pinned
   - Update bundle size table if it was a runtime dependency

## Code Style Guidelines

### TypeScript

- **Avoid `as any`** - Use specific type assertions like `as Uint8ClampedArray<ArrayBuffer>`
- **Use proper generics** - ArrayBuffer generics required for TS 5.x compatibility
- **Document complex types** - Add JSDoc comments for non-obvious type casts

### Imports

- **Prefer ES modules** - Use `import` not `require()` in new code
- **Tree-shakeable imports** - Use `import merge from 'lodash/merge'` not `import { merge } from 'lodash'`
- **Type-only imports** - Use `import type` when importing only types

### File Organization

- **Tests colocated** - Test files live in `src/**/test/` next to code being tested
- **Type definitions** - Global types in `src/global.d.ts`, package types in `src/vendor.d.ts`
- **Config files** - Build configs in `configs/`, not root directory

## Testing Requirements

### CRITICAL: NODE_OPTIONS Flag

**⚠️ IMPORTANT:** Cypress tests MUST be run with `NODE_OPTIONS=--openssl-legacy-provider` due to Node.js 17+ security changes disabling legacy OpenSSL algorithms. Our build dependencies require these algorithms.

**Always use npm scripts** (which include this flag automatically):
```bash
npm run cypress:run              # Correct - includes NODE_OPTIONS
npm run cypress:open            # Correct - interactive runner with NODE_OPTIONS
npm run test                    # Correct - full test suite with NODE_OPTIONS
```

**When running Cypress directly, include the flag:**
```bash
# Correct - runs specific spec with NODE_OPTIONS
npm run cypress:run -- --spec cypress/e2e/integration.cy.ts

# Also correct - explicit NODE_OPTIONS
npx cross-env NODE_ENV=development BUILD_ENV=development NODE_OPTIONS=--openssl-legacy-provider npx cypress run --spec cypress/e2e/integration.cy.ts

# WRONG - missing NODE_OPTIONS, will timeout
npx cypress run --spec cypress/e2e/integration.cy.ts
```

Tests will appear to hang with "timed out waiting for async callback" if `NODE_OPTIONS` is missing.

### Running Tests

- **Type checking**: `npm run check-types`
- **Linting**: `npm run lint`
- **Unit tests**: `npm run test:node`
- **Browser tests**: `npm run cypress:run`
- **Full suite**: `npm run build-and-test`

#### Running Individual Tests

**Node.js tests (ts-mocha):**
```bash
# Run specific test file
npx ts-mocha -p test/tsconfig.json test/integration/decoders/ean_extended.spec.ts

# Run tests matching a pattern (using --grep)
npx ts-mocha -p test/tsconfig.json test/integration/decoders/ean_extended.spec.ts --grep "baseline 800"

# Run specific test by combining patterns
npx ts-mocha -p test/tsconfig.json test/integration/decoders/ean_extended.spec.ts --grep "baseline 800.*image-006"
```

**Cypress browser tests:**
```bash
# Run specific Cypress test file
npm run cypress:run -- --spec cypress/e2e/browser.cy.ts
# Run in headed mode (see browser)
npm run cypress:open

# Run specific test in headed mode
npx cypress open --e2e --browser electron --config specPattern=cypress/e2e/browser.cy.ts

# Multiple specs (comma-separated)
npm run cypress:run -- --spec cypress/e2e/browser.cy.ts,cypress/e2e/integration.cy.ts

# Glob pattern
npm run cypress:run -- --spec "cypress/e2e/**/browser*.cy.ts"

# Choose a browser (if installed)
npx cross-env NODE_ENV=development BUILD_ENV=development NODE_OPTIONS=--openssl-legacy-provider cypress run --browser chrome --env BUILD_ENV=development --spec cypress/e2e/browser.cy.ts
```

**Note:**
- Cypress only supports filtering by spec file using `--spec` by default.
- Filtering individual tests by pattern (like grep) requires installing a third-party plugin such as `cypress-grep` and additional setup. This is not included in the default project configuration.

**Important Notes:**
- Always run from the `master/` directory (or appropriate workspace folder)
- Node tests use ts-mocha with `-p test/tsconfig.json` flag
- Cypress tests via npm scripts automatically set `NODE_ENV=development BUILD_ENV=development` and include the OpenSSL legacy provider flag
- For PowerShell, use semicolons `;` not `&` or `&&` to chain commands

### Test File Organization

Tests follow a strict directory structure based on platform compatibility:

1. **Universal tests** - `src/**/test/*.spec.{ts,js}`
   - Run in both Node.js AND browsers (via Cypress)
   - Must be imported in `cypress/e2e/universal.cy.ts`
   - Should not use Node.js-specific APIs (no `process`, `fs`, etc.)
   - Examples: algorithm tests, data structure tests, pure logic

2. **Node.js-only tests** - `src/**/test/node/*.spec.{ts,js}`
   - Run only in Node.js via `npm run test:node`
   - Can use Node.js-specific APIs (`process`, `fs`, etc.)
   - NOT imported in Cypress test files
   - Examples: CLI tests, file I/O tests, Node.js API tests

3. **Browser-only tests** - `src/**/test/browser/*.spec.{ts,js}`
   - Run only in browsers via Cypress
   - Must be imported in `cypress/e2e/browser.cy.ts`
   - Can use browser-specific APIs (DOM, WebGL, MediaDevices, etc.)
   - Examples: camera access tests, DOM manipulation tests

**When adding a new test file:**
- Place in appropriate directory based on platform requirements
- If universal, import it in `cypress/e2e/universal.cy.ts`
- If browser-only, import it in `cypress/e2e/browser.cy.ts`
- If Node.js-only, no import needed (picked up by glob pattern)

### Coverage

- Coverage reports go to `coverage/` directory
- Aim for coverage of new code, but historical coverage is incomplete
- Use `npm run coverage` to generate HTML report

### Test Patterns

- Use `describe()` and `it()` from Mocha
- Use `expect()` from Chai (CommonJS style, not ESM)
- Use `sinon` for mocks/stubs/spies
- Cypress tests in `cypress/e2e/` for browser integration tests

## Common Pitfalls

### Build Issues

1. **"Cannot find module" errors** - Check if dependency is in `devDependencies` and installed
2. **Webpack out of memory** - Use `NODE_OPTIONS=--max-old-space-size=4096`
3. **Babel transpilation errors** - Check if new package needs to be added to babel-loader include list in `configs/webpack.config.js`

### Type Errors

1. **ArrayBuffer compatibility** - TS 5.x requires `Uint8Array<ArrayBuffer>` not `Uint8Array<ArrayBufferLike>`
2. **vec2.clone() return type** - Returns `vec2` (Float32Array) but may need cast to `number[]` for certain APIs
3. **Module augmentation** - Global type extensions go in `src/global.d.ts`

### Dependency Issues

1. **form-data vulnerability** - Fixed via `overrides` in package.json, don't downgrade `@cypress/request`
2. **sinon@21 requires transpilation** - Must include `@sinonjs` in babel-loader (see `configs/webpack.config.js`)
3. **chai@5+ is ESM-only** - Blocked by `.ncurc.json`, would require mocha upgrade first

## Security

### Checking for Vulnerabilities

```bash
npm audit
npm audit fix  # Use cautiously, may break things
```

### Applying Security Fixes

1. **Prefer overrides** - Use `package.json` → `overrides` field for transitive dependencies
2. **Document in DEPENDENCIES.md** - Add entry under "Overrides" section
3. **Test thoroughly** - Security fixes can introduce breaking changes

### Known Issues

- `@babel/polyfill` is deprecated (document in DEPENDENCIES.md if not removed yet)
- Old `mocha@5` may have unpatched vulnerabilities (upgrade blocked by compatibility)
- `webpack@4` no longer receives updates (v5 migration planned)

## Git Workflow

### Branching

- `master` - Stable production branch
- `dev` - Active development branch that primary author uses
- Feature branches - Branch from `master`, PR back to `master`

### Commits

- Write clear commit messages describing what changed and why
- Reference issue numbers: "fix #123: description"
- Breaking changes should be clearly marked

### Before Pushing

```bash
npm run check-types  # TypeScript compilation
npm run lint         # ESLint checks
npm run build-and-test         # Run tests
```

## Publishing Checklist

When preparing a release:

1. **Update version** in `package.json`
2. **Update `DEPENDENCIES.md`** - Verify "Last updated" date
3. **Run full test suite** - `npm run build-and-test`
4. **Check bundle sizes** - Compare `dist/` file sizes to previous version
5. **Test examples** - Manually verify example HTML files work
6. **Build all targets**:
   ```bash
   npm run build:dev
   npm run build:prod
   npm run build:node
   ```
7. **Git tag** - Tag with version number (use format 1.2.3, NOT v1.2.3, old maintainer used "v" prefix)
8. **Publish** - publishing is handled by https://rollingversions.com/ericblade/quagga2 Rolling Versions, do not run `npm publish` manually.  If running on author's machine, you may open a browser to Rolling Versions to trigger the publish.

## Resources

- **TypeScript Docs**: https://www.typescriptlang.org/docs/
- **Webpack 4 Docs**: https://v4.webpack.js.org/
- **Babel Docs**: https://babeljs.io/docs/
- **Issue Tracker**: https://github.com/ericblade/quagga2/issues
- **Original Quagga**: https://github.com/serratus/quaggaJS (archived)

## Documentation (Divio System)

This project uses the [Divio Documentation System](https://documentation.divio.com/) for user-facing documentation in `/docs`. The README.md should only contain brief summaries with links to full documentation.

### Documentation Structure

The `/docs` folder has four distinct sections, each serving a specific purpose:

| Section | Purpose | User Question | Content Style |
|---------|---------|---------------|---------------|
| `tutorials/` | Learning-oriented | "I want to learn" | Step-by-step lessons, beginner-friendly |
| `how-to-guides/` | Task-oriented | "I want to do X" | Practical guides for specific goals |
| `reference/` | Information-oriented | "I need details about Y" | Technical specs, API docs, config options |
| `explanation/` | Understanding-oriented | "I want to understand why" | Background, concepts, architecture |

### When Adding a New Feature

When implementing a new feature, update documentation in the appropriate sections:

1. **reference/configuration.md** - Add new config options with:
   - Type information
   - Default values
   - Examples
   - Link to how-to guide if relevant

2. **how-to-guides/** - Create or update guides if the feature requires user action:
   - Create new file: `how-to-guides/use-feature-name.md`
   - Update `how-to-guides/index.md` to link to new guide
   - Focus on practical usage, not theory

3. **explanation/algorithm-overview.md** - Update if the feature affects the processing pipeline

4. **tutorials/** - Update if the feature is essential for beginners (rare for most features)

5. **README.md** - Add only a brief mention with link to full docs:
   ```markdown
   ### feature-name
   
   Brief one-line description.
   
   **[📖 Full Documentation](https://ericblade.github.io/quagga2/how-to-guides/use-feature-name.html)**
   ```

### Documentation File Format

Use this template for new how-to guides:

```markdown
# Feature Name {#feature-name}

Brief description of what this guide covers.

## When to Use {#when-to-use}

List use cases.

## Basic Usage {#basic-usage}

Code examples.

## Advanced Usage {#advanced-usage}

More complex examples.

## Related {#related}

- [Link to related docs](path/to/doc.md)

---

[← Back to How-To Guides](index.md)
```

### Documentation Index Files

Each section has an `index.md` that lists all pages in that section. When adding a new page:
- Add entry to the appropriate section's `index.md`
- Mark new entries with 🆕 emoji
- Keep entries organized by category

### Don't Do This

- ❌ Don't put comprehensive documentation in README.md
- ❌ Don't duplicate content across sections
- ❌ Don't mix different documentation types (e.g., tutorials in reference)
- ❌ Don't forget to update index files

---

**Last Updated**: 2025-11-30

**Note to Copilot**: When suggesting changes, always consider:
1. The impact on `DEPENDENCIES.md` - This project has complex dependency management due to bundling, version pinning, and security overrides. Treat dependency changes with extra care.
2. The impact on `/docs` - User-facing features need documentation following the Divio system. Comprehensive docs go in `/docs`, not README.md.

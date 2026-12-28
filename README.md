# Homepage Schema Builder (JSON-LD Structured Data)

A zero-backend, privacy-first React & TypeScript web application that generates standards-compliant [Schema.org](https://schema.org/) JSON-LD structured data for an organisation's homepage.

Answers are entered through a 10-section declarative questionnaire on the left while a linked JSON-LD `@graph` updates in real time on the right — complete with syntax highlighting, live line-diff indicators, two-tier validation checks, and automated vocabulary verification against `schema-dts`. All state stays in the browser (`localStorage`); nothing is transmitted to any server.

---

## Screenshots

### Full Workspace (Example Loaded)
Three-pane desktop layout featuring section navigation with per-section answer counts, the declarative questionnaire with Schema.org property annotations, and the live syntax-highlighted `<script type="application/ld+json">` output.

![Homepage Schema Builder workspace with example data loaded](docs/screenshots/overview-example.png)

### Live Diff Highlighting & Auto-Scroll
Editing any field immediately updates the `@graph`, computes a line-level diff (`src/lineDiff.ts`), marks added/changed lines in the gutter, and scrolls the code pane directly to the affected node.

![Live line-diff highlighting and auto-scroll on streetAddress edit](docs/screenshots/live-diff-highlight.png)

### Built-in Diagnostics (`Checks` Panel)
Real-time validation (`src/checks.ts`) separates blocking issues (**Needs fixing**) from recommended additions (**Worth adding**). Clicking any check jumps straight to the section, expands collapsed `<details>` groups if needed, and focuses the exact input.

![Checks panel displaying Needs fixing and Worth adding diagnostics](docs/screenshots/checks-panel.png)

### Responsive Mobile Layout
On narrow viewports, the section sidebar collapses into a horizontally scrollable strip and a bottom switcher toggles cleanly between **Questions** and **Schema**.

<p align="center">
  <img src="docs/screenshots/mobile-view.png" alt="Responsive mobile view of Homepage Schema Builder" width="360" />
</p>

---

## Quick Start

**Prerequisites:** Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser. Use **Load example** in the header to populate a full sample organisation (`Tidewater Home`) and explore every generated node.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server with HMR |
| `npm run build` | Run TypeScript type-checking (`tsc --noEmit`) and build static assets to `dist/` |
| `npm run preview` | Serve the production `dist/` bundle locally |
| `npm run typecheck` | Run `tsc --noEmit` without emitting files |
| `npm test` | Run the 120-test Vitest suite (including full `schema-dts` vocabulary verification) |

---

## Architecture & Graph Model

Instead of conflating a webpage and an organisation into a single multi-typed object, the generator (`src/schema/build.ts`) emits a single `@context: "https://schema.org"` document containing a normalized `@graph` of interlinked nodes referenced by canonical `@id` fragment IRIs:

```mermaid
flowchart LR
    WS["WebSite<br/>#website"] -->|publisher / copyrightHolder| ORG["Organization (or subtype)<br/>#organization"]
    WP["WebPage<br/>#webpage"] -->|isPartOf| WS
    WP -->|about / mainEntity| ORG
    WP -->|primaryImageOfPage| IMG["ImageObject<br/>#primaryimage"]
    ORG -->|logo / image| LOGO["ImageObject<br/>#logo"]
    ORG -->|founder / employee / member| PER["Person<br/>#person-&lt;slug&gt;"]
    PER -->|worksFor| ORG
```

### Key Graph Design Decisions

- **Stable Fragment `@id`s**: Every top-level node uses `<homepageUrl>#<fragment>` (e.g., `https://www.example.com/#organization`), falling back to relative `#fragment` IRIs before a homepage URL is entered. Other pages on the site can reference the organisation by `@id` without duplicating it.
- **Collision-Free Person IDs**: `uniquePersonIds()` normalizes names via Unicode `NFKD` decomposition, strips diacritics, slugifies to `#person-<slug>`, and appends `-2`, `-3`, etc. if multiple people share the same name.
- **Recursive Pruning (`src/schema/json.ts`)**: `prune()` recursively removes `undefined`, whitespace-only strings, empty arrays, and objects that contain only `@type`. Single-element arrays are unwrapped to scalar values (semantically equivalent in JSON-LD and cleaner to read).
- **XSS-Safe `<script>` Serialization**: `toScriptTag()` escapes every `<` character as `\u003c` inside the JSON-LD payload so user input containing `</script>` can never break out of the HTML `<script type="application/ld+json">` tag while remaining 100% valid JSON.

---

## Domain-Specific Schema Rules

The builder encodes Schema.org and Google Search structured-data rules directly into the generator so invalid combinations cannot be emitted:

1. **97 Schema.org Organisation Types (`src/options.ts`)**: Organized across 11 groups — general organisations, education, media/arts/sport, transport/health, and 7 `LocalBusiness` categories (professional/financial, trades, health/beauty, food/drink, retail shops, stays/leisure/motoring, general local).
2. **`LocalBusiness` vs. Non-Local Premises Modeling**:
   - In Schema.org, `openingHoursSpecification`, `geo` (`GeoCoordinates`), `hasMap`, and `amenityFeature` (`LocationFeatureSpecification`) belong to `Place` (which `LocalBusiness` inherits from, but `Organization` does not).
   - For `LocalBusiness` subtypes, these properties — plus `priceRange`, `currenciesAccepted`, and `paymentAccepted` — are placed directly on the `#organization` node.
   - For non-local types (e.g., `Organization`, `OnlineStore`, `Corporation`), they are automatically nested inside a linked `Place` node under `location`.
   - Closed days are encoded as `opens: "00:00"`, `closes: "00:00"` per Google's specification.
3. **Conditional Type-Specific Properties**:
   - `tickerSymbol` is emitted only for `Corporation`.
   - `masthead`, `missionCoveragePrioritiesPolicy`, and `verificationFactCheckingPolicy` are emitted only for `NewsMediaOrganization`.
4. **ISO 6523 Identifier Prefixes**: D-U-N-S (`0060:`), LEI (`0199:`), and GLN (`0088:`) values are automatically mirrored into `iso6523Code` with their standard ICD prefixes alongside any custom `iso6523Code` entries.
5. **E-Commerce & Merchant Policies**:
   - **Returns (`MerchantReturnPolicy`)**: When `MerchantReturnNotPermitted` is selected, contradictory fields (`returnMethod`, `refundType`, `returnFees`, `returnShippingFeesAmount`, `returnPolicyCountry`) are automatically omitted.
   - **Delivery (`ShippingService`)**: When a `freeOver` threshold is supplied, `shippingConditions` is split into two `orderValue` bands: `0` to `freeOver - 0.01` at the paid rate, and `minValue: freeOver` at `0`. `ServicePeriod` durations automatically backfill `maxValue` from `minValue` to satisfy Google's requirement.
   - **Loyalty (`MemberProgram`)**: Emits `MemberProgramTier` entries with `hasTierBenefit` enumeration IRIs and conditional `membershipPointsEarned` when `TierBenefitLoyaltyPoints` is selected.
6. **URL Normalization & Input Validation (`src/validate.ts`)**:
   - `tidyUrl()` prefixes bare domains with `https://` and resolves root-relative paths (e.g., `/logo.png`) against the homepage URL.
   - 13 dedicated format validators: `url`, `searchUrl` (requires `{search_term_string}`), `email`, `tel` (E.164 `+` country code), `date` (ISO 8601 `YYYY`, `YYYY-MM`, or calendar-checked `YYYY-MM-DD`), `number`, `integer`, `language` (BCP 47), `currency` (ISO 4217), `lei`, `duns`, `gln`, and `iso6523`.

---

## Questionnaire Sections

All 10 sections are defined declaratively in `src/questions.ts` with typed field kinds (`text`, `select`, `toggle`, `choices`, `list`, `rows`), conditional `when` predicates, and collapsible `extra` groups for advanced properties:

| # | Section | Key Schema.org Properties Covered |
| --- | --- | --- |
| 1 | **Homepage** | `WebSite`, `WebPage`, `SearchAction`, `primaryImageOfPage`, `significantLink`, `copyrightYear`, `usageInfo` |
| 2 | **Organisation** | `@type` (97 subtypes), `name`, `legalName`, `alternateName`, `slogan`, `description`, `logo`, `image` |
| 3 | **People and history** | `foundingDate`, `foundingLocation`, `Person` (`founder`, `employee`, `member`), `numberOfEmployees`, `parentOrganization`, `subOrganization`, `brand` |
| 4 | **Contact** | `telephone`, `email`, `faxNumber`, `ContactPoint` (hours, languages, areas, `TollFree`/`HearingImpairedSupported`) |
| 5 | **Location and hours** | `PostalAddress`, `OpeningHoursSpecification`, `GeoCoordinates`, `hasMap`, `amenityFeature`, `priceRange`, `areaServed`, additional `Place` locations |
| 6 | **Online profiles** | `sameAs` (Wikipedia, Wikidata, Crunchbase, Google Business, LinkedIn, GitHub, social networks, custom URLs) |
| 7 | **What you offer** | `OfferCatalog`, `Service`, `knowsAbout` (`Thing` with optional `sameAs`), `knowsLanguage` |
| 8 | **Trust and policies** | `award`, `Certification`, `memberOf`, `AggregateRating`, ethics/diversity/editorial & newsroom policies |
| 9 | **Registration** | `PropertyValue` identifiers, `vatID`, `taxID`, `leiCode`, `duns`, `globalLocationNumber`, `iso6523Code`, `naics`, `isicV4`, `tickerSymbol`, `nonprofitStatus` |
| 10 | **Online shop** | `MerchantReturnPolicy`, `ShippingService`, `MemberProgram` & `MemberProgramTier` |

---

## Live Diff Highlighting & Persistence

- **Line-Diff Engine (`src/lineDiff.ts`)**: Trims matching leading and trailing lines (ignoring trailing commas so adding a property after the last key doesn't falsely flag the previous line), counts remaining multiset differences, and returns the exact line indices added or modified. Bulk replacements (> 40 changed lines, such as loading the example) suppress highlighting.
- **Resilient State Persistence (`src/model.ts`)**: `restoreForm()` validates each key loaded from `localStorage` against `blankForm`'s runtime shape (array vs. primitive type), silently ignoring stale or corrupted keys across schema upgrades. Bulk actions (`Load example`, `Start over`) preserve an in-memory **Undo** snapshot.

---

## Testing & Schema.org Vocabulary Verification

The test suite (`tests/build.test.ts` + `tests/vocabulary.ts`) contains **120 tests** powered by Vitest:

- **Static Vocabulary Parser (`tests/vocabulary.ts`)**: Parses `node_modules/schema-dts/dist/schema.d.ts` at test time to extract every Schema.org interface, its full inheritance lineage (`extends` + `*Leaf` aliases), valid properties, and enumeration member IRIs.
- **Exhaustive Type Matrix (97 tests)**: Builds a maximally populated schema for every single one of the 97 organisation types and asserts that every emitted property on every nested node belongs to that node's Schema.org type and every `https://schema.org/...` enum IRI exists.
- **`LocalBusiness` Lineage Verification**: Asserts that `isLocalBusiness(type)` matches `isA(type, 'LocalBusiness')` in the official Schema.org hierarchy for all 97 types.
- **Single-Field Isolation**: Answers every question in `src/questions.ts` individually in isolation and verifies zero vocabulary errors and zero uncaught exceptions in `runChecks()`.
- **Graph, Security & Diff Unit Tests**: Covers referential integrity (`@id` definitions vs. references), empty-value pruning, XSS `</script>` escaping, `restoreForm()` resilience, shipping threshold splitting, return policy contradiction pruning, and line-diff edge cases.

---

## Project Structure

```text
.
├── index.html                  # App shell and inline SVG favicon
├── vite.config.ts              # Vite + React plugin configuration
├── tsconfig.json               # Strict TypeScript configuration
├── docs/screenshots/           # README screenshots
├── src/
│   ├── main.tsx                # Entry point and Atkinson Hyperlegible font imports
│   ├── App.tsx                 # Top-level state, localStorage sync, undo, section navigation
│   ├── model.ts                # FormData types, blankForm, restoreForm, isEmpty
│   ├── questions.ts            # Declarative 10-section questionnaire definition
│   ├── options.ts              # 97 org types, ISO countries, days, enums
│   ├── validate.ts             # URL normalization and 13 input format validators
│   ├── checks.ts               # Two-tier ("fix" / "add") schema diagnostics
│   ├── lineDiff.ts             # Line-level diff calculator for live code highlighting
│   ├── example.ts              # Complete sample organisation ("Tidewater Home")
│   ├── styles.css              # Responsive dark theme and typography styles
│   ├── schema/
│   │   ├── build.ts            # Core FormData → JSON-LD @graph compiler
│   │   └── json.ts             # Recursive pruner, @id refs, enum IRIs, script tag escaper
│   └── components/
│       ├── Question.tsx        # Dynamic field renderers (text, select, list, choices, rows)
│       └── SchemaPanel.tsx     # Syntax-highlighted JSON-LD viewer, Checks tab, Copy/Download
└── tests/
    ├── vocabulary.ts           # schema-dts type hierarchy & property extractor
    └── build.test.ts           # 120 vocabulary, graph, validation, and diff tests
```

### Extending the Builder

To add a new question:
1. Add the field (and default value in `blankForm`) in `src/model.ts`.
2. Add the question metadata and Schema.org property label in `src/questions.ts`.
3. Map the field into the appropriate node in `src/schema/build.ts` (and add any validation rule to `src/checks.ts`).
4. Run `npm test` — the `schema-dts` vocabulary tests will immediately flag any misspelt property name or property placed on an incompatible Schema.org type.

---

## Tech Stack

- **UI**: React 19, TypeScript 7, Atkinson Hyperlegible Next & Mono (`@fontsource-variable/*`)
- **Build**: Vite 8 (`@vitejs/plugin-react`)
- **Testing & Vocabulary**: Vitest 5, `schema-dts`

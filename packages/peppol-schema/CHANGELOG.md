## 0.3.3 (2026-12-30)

### 🚀 Features

- **pii:** tag PII value fields and add salted redaction helpers ([db215ef](https://github.com/Endevops/effect/commit/db215ef))
- **schematron:** report field-level expected/actual values on rule errors ([4c2e7be](https://github.com/Endevops/effect/commit/4c2e7be))
- **schemas:** expose Standard Schema V1 on every schema ([09b7898](https://github.com/Endevops/effect/commit/09b7898))
- improved peppol xsd time to parse as effect `Utc` ([44e0dd9](https://github.com/Endevops/effect/commit/44e0dd9))
- **constants:** expose constants entry and align peppol naming ([aa3a047](https://github.com/Endevops/effect/commit/aa3a047))
- hardened oxlint effect usage ([ba38e7e](https://github.com/Endevops/effect/commit/ba38e7e))
- **effect:** wire effect entrypoint, exports and lint overrides ([60dbafb](https://github.com/Endevops/effect/commit/60dbafb))
- **values:** add validation rules to generated code lists ([d650da2](https://github.com/Endevops/effect/commit/d650da2))
- **translations:** add generate-translations cli bin script ([98d2ae3](https://github.com/Endevops/effect/commit/98d2ae3))
- **schemas:** expand public schema exports and add xml entry point ([6ed6c57](https://github.com/Endevops/effect/commit/6ed6c57))
- **schematron:** add EN16931, Peppol and country validation rules ([c514801](https://github.com/Endevops/effect/commit/c514801))
- initial peppol-schema library with validation, parsing, and tests ([eae0714](https://github.com/Endevops/effect/commit/eae0714))

### 🩹 Fixes

- **test:** inline @effect/vitest so it shares the Vite+ runner's vitest instance ([da0cb10](https://github.com/Endevops/effect/commit/da0cb10))
- **schemas:** nest PartyIdentification and drop dead allowance bases ([cba0508](https://github.com/Endevops/effect/commit/cba0508))
- **schemas:** align serialization order with UBL xsd:sequence ([281acfe](https://github.com/Endevops/effect/commit/281acfe))
- document doesn't have a correct customizationId set ([a396d6e](https://github.com/Endevops/effect/commit/a396d6e))
- corrected from breaking changes in effect rc.117 ([a0c9082](https://github.com/Endevops/effect/commit/a0c9082))
- resolve oxlint warnings ([25b525d](https://github.com/Endevops/effect/commit/25b525d))
- **ci:** resolve fallow private-type-leak gate failures ([83c7cf9](https://github.com/Endevops/effect/commit/83c7cf9))
- removing unnecessary exported type ([59955a3](https://github.com/Endevops/effect/commit/59955a3))
- corrected issues from effect version ([2d907b6](https://github.com/Endevops/effect/commit/2d907b6))
- **tsc:** removed most of tsc issues ([d9737c3](https://github.com/Endevops/effect/commit/d9737c3))
- **oxlint:** correct oxlint issues ([2489279](https://github.com/Endevops/effect/commit/2489279))
- unable to run vitest ([99f3c25](https://github.com/Endevops/effect/commit/99f3c25))

### 🔥 Performance

- **peppol-schema:** annotate pure constructors for tree-shaking ([358736b](https://github.com/Endevops/effect/commit/358736b))
- **lint:** run type-aware linting on tsrs ([0e5f20f](https://github.com/Endevops/effect/commit/0e5f20f))
- **xml:** replace fast-xml-parser with @nodable/flexible-xml-parser ([7ad6523](https://github.com/Endevops/effect/commit/7ad6523))
- **types:** collapse declaration emit for values and opaque schemas ([16836c3](https://github.com/Endevops/effect/commit/16836c3))

### 🧱 Updated Dependencies

- Updated effect-codec-xml to 0.2.2

### ❤️ Thank You

- Floryan Simar
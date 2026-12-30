## 0.2.2 (2026-12-30)

### 🔥 Performance

- **effect-xml-codec:** annotate pure constructors for tree-shaking ([ad588c8](https://github.com/Endevops/effect/commit/ad588c8))

### ❤️ Thank You

- Floryan Simar

## 0.2.1 (2026-12-24)

This was a version bump only for effect-codec-xml to align it with other projects, there were no code changes.

## 0.2.0 (2026-12-24)

### 🚀 Features

- ⚠️  **effect-xml-codec:** verify namespaces and root names on decode ([317f638](https://github.com/Endevops/effect/commit/317f638))
- **oxlint-config:** enforce Effect namespace imports and module docs ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3))
- **oxlint-config:** add prefer-option and adopt Option across the codebase ([41aaddd](https://github.com/Endevops/effect/commit/41aaddd))
- **oxlint-config:** extract Effect rules and apply them workspace-wide ([0b8bb17](https://github.com/Endevops/effect/commit/0b8bb17))

### 🩹 Fixes

- ⚠️  **effect-xml-codec:** decode entities strictly on the parse path ([41ecc48](https://github.com/Endevops/effect/commit/41ecc48))
- ⚠️  **effect-xml-codec:** stop prototype-member names corrupting records ([ef9f531](https://github.com/Endevops/effect/commit/ef9f531))
- resolve all lint errors and warnings ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c))
- formatted changelog ([1473af5](https://github.com/Endevops/effect/commit/1473af5))
- **effect-xml-codec:** narrow caught errors with Schema.is ([a166c1b](https://github.com/Endevops/effect/commit/a166c1b))

### ⚠️  Breaking Changes

- **effect-xml-codec:** verify namespaces and root names on decode  ([317f638](https://github.com/Endevops/effect/commit/317f638))
  documents that decoded by local name despite a wrong or missing namespace URI, an undeclared prefix, a wrong root name, or duplicate expanded attributes now fail; pass strict: false for the previous behaviour.
  Refs #8
- **effect-xml-codec:** decode entities strictly on the parse path  ([41ecc48](https://github.com/Endevops/effect/commit/41ecc48))
  parseXml and toCodecXml now refuse documents they used
  to accept with unknown entities, malformed or forbidden character
  references, and bare ampersands.
  BREAKING CHANGE: XmlParseError.input is truncated past 1024 characters,
  marked with a trailing ellipsis marker.
- **effect-xml-codec:** stop prototype-member names corrupting records  ([ef9f531](https://github.com/Endevops/effect/commit/ef9f531))
  records produced by parseXml and parseXmlDocument now
  have a null prototype instead of Object.prototype. Code that calls
  inherited members on a parsed record (for example
  record.hasOwnProperty(...)) or tests it with instanceof Object will
  see different results. Values decoded through toCodecXml are
  unaffected, because Effect builds the decoded Type objects.
  Refs #7

### ❤️ Thank You

- Floryan Simar
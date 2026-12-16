# Changelog

## [2.0.0](https://github.com/Endevops/effect/compare/effect-codec-xml-v1.1.0...effect-codec-xml-v2.0.0) (2026-12-16)


### ⚠ BREAKING CHANGES

* **effect-xml-codec:** documents that decoded by local name despite a wrong or missing namespace URI, an undeclared prefix, a wrong root name, or duplicate expanded attributes now fail; pass strict: false for the previous behaviour.
* **effect-xml-codec:** parseXml and toCodecXml now refuse documents they used to accept with unknown entities, malformed or forbidden character references, and bare ampersands. XmlParseError.input is truncated past 1024 characters, marked with a trailing ellipsis marker.
* **effect-xml-codec:** records produced by parseXml and parseXmlDocument now have a null prototype instead of Object.prototype. Code that calls inherited members on a parsed record (for example record.hasOwnProperty(...)) or tests it with instanceof Object will see different results. Values decoded through toCodecXml are unaffected, because Effect builds the decoded Type objects.

### Features

* **effect-xml-codec:** verify namespaces and root names on decode (@TheYoxy) ([317f638](https://github.com/Endevops/effect/commit/317f6385558ebb06fba55b8c1fec7822126d90cb)), refs [#8](https://github.com/Endevops/effect/issues/8)


### Bug Fixes

* **effect-xml-codec:** decode entities strictly on the parse path (@TheYoxy) ([41ecc48](https://github.com/Endevops/effect/commit/41ecc486e57d73b305fb28eeeca64399cec7546c))
* **effect-xml-codec:** stop prototype-member names corrupting records (@TheYoxy) ([5577669](https://github.com/Endevops/effect/commit/557766948987c2502ad1aeda26a2a22435d5f52a))
* **effect-xml-codec:** stop prototype-member names corrupting records (@TheYoxy) ([ef9f531](https://github.com/Endevops/effect/commit/ef9f531615fce153cb11af8c91bdbc577a42d9df)), refs [#7](https://github.com/Endevops/effect/issues/7)

## [1.1.0](https://github.com/Endevops/effect/compare/effect-codec-xml-v1.0.0...effect-codec-xml-v1.1.0) (2026-12-15)


### Features

* **oxlint-config:** enforce Effect namespace imports and module docs (@TheYoxy) ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3268e01a70c20acd15f8cdd32a590786f7))


### Bug Fixes

* resolve all lint errors and warnings (@TheYoxy) ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c9b2af1d45316960c8bc2a7a7e43f6bce9))

## [1.0.0](https://github.com/Endevops/effect/compare/effect-codec-xml-v0.1.3...effect-codec-xml-v1.0.0) (2026-12-13)

### ⚠ BREAKING CHANGES

- @endevops/common-xml is removed. Its entity decoder and name validators now ship from @endevops/effect-xml-codec, and its path matcher and entity encoder are gone.

### Features

- add a round-trip Effect Schema codec for XML ([4320a4f](https://github.com/Endevops/effect/commit/4320a4f12ac65e471d5b7bcf04fb84f207b0fd34))
- **codec:** read a plain value from an element with attributes ([63ed2ae](https://github.com/Endevops/effect/commit/63ed2ae33a295f6d80747ce1662fab14c777b127))
- **codec:** read plain values through unions, arrays and value fields ([1ea8c30](https://github.com/Endevops/effect/commit/1ea8c30c624d5836dfb70b22eb9861f257da2124))
- **effect-xml-codec:** add a dual api to toCodecXml ([2fbe47d](https://github.com/Endevops/effect/commit/2fbe47d81de4e2e585ed90ce0d7ba6c719315a7c))
- **effect-xml-codec:** mark attributes with xmlAttribute ([b40b30a](https://github.com/Endevops/effect/commit/b40b30a6b4e849bf82122d19d07d187d6b42cdca))
- **effect-xml-codec:** mark character data with xmlValue ([4f23a19](https://github.com/Endevops/effect/commit/4f23a1979c6c1aa61d0eb93ff7f7e772767cf235))
- **effect-xml-codec:** name XML nodes with xmlName ([ab9ef2d](https://github.com/Endevops/effect/commit/ab9ef2dd10e2f4ac8c56a3a7f1ec1e3ab6baeb6b))
- **effect-xml-codec:** resolve XML namespaces from annotations ([e5c39d1](https://github.com/Endevops/effect/commit/e5c39d1577be7e9ef5027a41feedb980537928d8))
- **oxlint-config:** add prefer-option and adopt Option across the codebase ([41aaddd](https://github.com/Endevops/effect/commit/41aadddeae3a6aee3cbd681f6272e9ba9353d2e9))
- **oxlint-config:** extract Effect rules and apply them workspace-wide ([0b8bb17](https://github.com/Endevops/effect/commit/0b8bb179241ea046755819a90d4f0cf2dc450e40))

### Bug Fixes

- **codec:** decode empty array elements as empty objects ([4b903d4](https://github.com/Endevops/effect/commit/4b903d4cf4e51b9260b9d20d9bd39564a805a5f3))
- **codec:** plan a shared sub-schema once per path ([3900598](https://github.com/Endevops/effect/commit/3900598a1e6e593f4128edf0b29a1fd8b666322f))
- **codec:** resolve an element name with its own namespace declarations ([324cfff](https://github.com/Endevops/effect/commit/324cfff4f4a7b184b7048312503939866da8a584))
- **codec:** resolve repeated elements with self-declared namespaces ([b318f8d](https://github.com/Endevops/effect/commit/b318f8de4e1fc683edcda64ba8e48a16e2f359d9))
- **effect-xml-codec:** declare a namespaced attribute on its element ([943325f](https://github.com/Endevops/effect/commit/943325f60d9de9018d6f34db696ba235c548eb89))
- **effect-xml-codec:** narrow caught errors with Schema.is ([a166c1b](https://github.com/Endevops/effect/commit/a166c1b507dd2c00ae86098cd9c4a3c660d69a0e))
- **effect-xml-codec:** resolve the same wire name per parent element ([280217f](https://github.com/Endevops/effect/commit/280217fc2997721d0e65aa9ae303c374a1f633a0))
- **effect-xml-codec:** scope xmlValue to its element ([875964e](https://github.com/Endevops/effect/commit/875964e8a038545b2ab1841ef73943a545608de2))
- **effect-xml-codec:** separate same-named elements by path ([868eb97](https://github.com/Endevops/effect/commit/868eb97b36fa5eaa7aa020ef6d08df47fdc9e698))
- **effect-xml-codec:** type parse failures and trace the Effect API ([8c9cd5c](https://github.com/Endevops/effect/commit/8c9cd5c30e4248d899fede86459069a738e4373f))
- move the benchmarks onto Vitest 5's test-context bench ([f502220](https://github.com/Endevops/effect/commit/f5022204d6e32b472772fad4757edbdcd97dc50b))
- using correct package name ([ab7829f](https://github.com/Endevops/effect/commit/ab7829f398809b9efa5a8d1da5c73a690bd4e0f5))

### Performance Improvements

- benchmark the codec against the builder and the parsers ([71b0fd2](https://github.com/Endevops/effect/commit/71b0fd23ddb24b6276ab0f674d5115f7f3928a51))
- **codec:** stop copying a record the plain-value pass leaves alone ([8a8ab9d](https://github.com/Endevops/effect/commit/8a8ab9d69ce7fedb4f0659b13058577198cc8abb))
- **effect-xml-codec:** resolve names without an Effect per call ([2024d30](https://github.com/Endevops/effect/commit/2024d303805db7a4de072e46f66f3cba7cabb10e))
- **effect-xml-codec:** walk render/parse synchronously under the Effect API ([eaac770](https://github.com/Endevops/effect/commit/eaac770d63e8e7b1f2d09957ef5a18da5bd948a7))
- escape in one pass and cut the per-element work in half ([be3631d](https://github.com/Endevops/effect/commit/be3631d3f6a949b6117c2e003ce7727e3d440a61))
- measure the npm builder alongside the fork in the comparison ([f90ae49](https://github.com/Endevops/effect/commit/f90ae49c9ed3d846862ae399adb862bde6f81da3))
- **parser:** cut per-construct and per-name work in the parse walk ([cdc0332](https://github.com/Endevops/effect/commit/cdc0332e7eaeab667f7d8610bb599e41c3efeba9))

### Code Refactoring

- merge common-xml into effect-xml-codec ([a2f7790](https://github.com/Endevops/effect/commit/a2f77903070adab18b7220994b28d170573191eb))

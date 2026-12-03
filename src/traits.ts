/**
 * @description Flowin SDK trait surface -- hand-written.
 *
 * Re-exports the generic protocol traits from core so the generated service module imports everything from one place. Flowin's wire needs nothing
 * bespoke: bearer auth, JSON:API documents and raw XML payloads, so the generic REST vocabulary covers the whole surface.
 */
export {
  Body,
  Header,
  Query,
  Label,
  Http,
  ResponseCode,
  HttpBody,
  FormDataFile,
  StringEncoded,
  KeyDictionary,
  UnionCases,
  applyErrorMatchers,
  getErrorMatchers,
  type HttpTrait,
  type ErrorMatcher,
  bodySymbol,
  headerSymbol,
  querySymbol,
  labelSymbol,
  httpSymbol,
  responseCodeSymbol,
  httpBodySymbol,
  formDataFileSymbol,
  stringEncodedSymbol,
  keyDictionarySymbol,
  unionCasesSymbol,
  errorMatchersSymbol,
} from '@distilled.cloud/core/trait';

export {
  SensitiveValue,
  RawResponse,
  RawResponseRoot,
  sensitiveValueSymbol,
  rawResponseSymbol,
  rawResponseRootSymbol,
} from '@distilled.cloud/core/protocol-rest';

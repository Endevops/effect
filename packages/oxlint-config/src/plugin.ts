import { definePlugin } from '@oxlint/plugins';

import effectNamespaceImport from './rules/effect-namespace-import.ts';
import moduleDocComment from './rules/module-doc-comment.ts';
import noEmDashCopy from './rules/no-em-dash-copy.ts';
import noInlineSchemaCompile from './rules/no-inline-schema-compile.ts';
import noPiiInEffectAnnotations from './rules/no-pii-in-effect-annotations.ts';
import noPiiInEffectLog from './rules/no-pii-in-effect-log.ts';
import noRealTimeWaitInTests from './rules/no-real-time-wait-in-tests.ts';
import noReexportImported from './rules/no-reexport-imported.ts';
import noTacitEffectCombinator from './rules/no-tacit-effect-combinator.ts';
import noTagAssertion from './rules/no-tag-assertion.ts';
import noTestInLoop from './rules/no-test-in-loop.ts';
import noTestTimeoutOrUnreasonedSkip from './rules/no-test-timeout-or-unreasoned-skip.ts';
import noUnnecessaryHelper from './rules/no-unnecessary-helper.ts';
import preferEffectPipe from './rules/prefer-effect-pipe.ts';
import preferOption from './rules/prefer-option.ts';
import preferPredicateIsTagged from './rules/prefer-predicate-is-tagged.ts';
import requireSuppressionReason from './rules/require-suppression-reason.ts';

/**
 * @description The Endevops rule set, loaded into Oxlint as the `endevops/*` namespace.
 *
 * Only the rules that apply to an Effect library live here. Invoicify's React, Paraglide and analytics rules stay in that project.
 */
export default /*@__PURE__*/ definePlugin({
  meta: { name: 'endevops' },
  rules: {
    'effect-namespace-import': effectNamespaceImport,
    'module-doc-comment': moduleDocComment,
    'no-em-dash-copy': noEmDashCopy,
    'no-inline-schema-compile': noInlineSchemaCompile,
    'no-pii-in-effect-annotations': noPiiInEffectAnnotations,
    'no-pii-in-effect-log': noPiiInEffectLog,
    'no-real-time-wait-in-tests': noRealTimeWaitInTests,
    'no-reexport-imported': noReexportImported,
    'no-tacit-effect-combinator': noTacitEffectCombinator,
    'no-tag-assertion': noTagAssertion,
    'no-test-in-loop': noTestInLoop,
    'no-test-timeout-or-unreasoned-skip': noTestTimeoutOrUnreasonedSkip,
    'no-unnecessary-helper': noUnnecessaryHelper,
    'prefer-effect-pipe': preferEffectPipe,
    'prefer-option': preferOption,
    'prefer-predicate-is-tagged': preferPredicateIsTagged,
    'require-suppression-reason': requireSuppressionReason,
  },
});

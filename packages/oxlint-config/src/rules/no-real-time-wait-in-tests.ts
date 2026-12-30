import type { ESTree } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

import { getPropertyName, isIdentifier, unwrapExpression } from './utils.ts';

const TEST_FILE_PATTERN = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;
const TEST_CLOCK_DRIVERS = /*@__PURE__*/ new Set(['adjust', 'setTime']);
const TIMER_PROMISES_MODULES = /*@__PURE__*/ new Set(['node:timers/promises', 'timers/promises']);
const TIMER_FUNCTIONS = /*@__PURE__*/ new Set(['setTimeout', 'setInterval', 'setImmediate']);
const SCHEDULE_WAITS = /*@__PURE__*/ new Set(['spaced', 'fixed', 'exponential']);
const TESTER_ROOTS = /*@__PURE__*/ new Set(['it', 'test']);
const FUNCTIONS = /*@__PURE__*/ new Set(['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration']);

const REAL_CLOCK_MESSAGE =
  'Real-clock wait in a test. Await the `Deferred`/`Queue`/event that marks the milestone, or run under `it.effect` and `TestClock.adjust`. `it.live` is for subprocess/network fixtures, not for sleeping.';
const UNDRIVEN_TEST_CLOCK_MESSAGE = 'Sleeps on the TestClock never fire without `TestClock.adjust`; this test can only time out.';
const MIXED_CLOCK_MESSAGE = '`setTimeout` is wall-clock while `Effect.sleep` here is TestClock; they never meet.';

type Tester = 'effect' | 'live' | 'plain';

interface CalleeChain {
  readonly root: string;
  readonly members: ReadonlyArray<string>;
  readonly calls: ReadonlyArray<ESTree.CallExpression>;
}

// Flattens `it.live.skipIf(cond)` or `it.layer(L, opts)` into the root name, the member
// names, and the curried calls whose arguments carry options like `excludeTestServices`.
const calleeChain = (callee: unknown): CalleeChain | undefined => {
  const members: Array<string> = [];
  const calls: Array<ESTree.CallExpression> = [];
  let current = unwrapExpression(callee);
  while (current !== undefined) {
    const node = current;
    if (node.type === 'Identifier') {
      return { root: node.name, members: members.toReversed(), calls };
    }
    if (node.type === 'CallExpression') {
      calls.push(node);
      current = unwrapExpression(node.callee);
      continue;
    }
    if (node.type === 'MemberExpression') {
      const name = getPropertyName(node.property);
      if (name === undefined) return undefined;
      members.push(name);
      current = unwrapExpression(node.object);
      continue;
    }
    return undefined;
  }
  return undefined;
};

const isLayerBlock = (chain: CalleeChain) => chain.root === 'layer' || (TESTER_ROOTS.has(chain.root) && chain.members.includes('layer'));

const testerKind = (chain: CalleeChain): Tester | undefined => {
  if (!TESTER_ROOTS.has(chain.root) || chain.members.includes('layer')) return undefined;
  if (chain.members.includes('live') || chain.members.includes('scopedLive')) {
    return 'live';
  }
  if (chain.members.includes('effect') || chain.members.includes('scoped')) {
    return 'effect';
  }
  return 'plain';
};

const excludesTestServices = (chain: CalleeChain) =>
  chain.calls.some(call =>
    call.arguments.some(argument => {
      const expression = unwrapExpression(argument);
      if (expression === undefined || expression.type !== 'ObjectExpression') return false;
      return expression.properties.some(property => {
        if (property.type !== 'Property') return false;
        const key = getPropertyName(property.key);
        const value = unwrapExpression(property.value);
        return key === 'excludeTestServices' && value?.type === 'Literal' && value.value === true;
      });
    })
  );

// The clock a call runs on: the nearest enclosing test call decides, and an enclosing
// `it.layer(_, { excludeTestServices: true })` block strips the TestClock from `it.effect`.
const enclosingTester = (node: ESTree.Node): Tester | undefined => {
  let child: ESTree.Node = node;
  let current = node.parent;
  let tester: Tester | undefined;
  while (current) {
    if (current.type === 'CallExpression' && current.arguments.some(argument => argument === child)) {
      const chain = calleeChain(current.callee);
      if (chain !== undefined) {
        if (tester === undefined) {
          tester = testerKind(chain);
          if (tester !== undefined && tester !== 'effect') return tester;
        } else if (isLayerBlock(chain) && excludesTestServices(chain)) {
          return 'live';
        }
      }
    }
    child = current;
    current = current.parent;
  }
  return tester;
};

const memberCallName = (callee: unknown): readonly [string, string] | undefined => {
  const expression = unwrapExpression(callee);
  if (expression === undefined || expression.type !== 'MemberExpression') return undefined;
  const object = unwrapExpression(expression.object);
  const property = getPropertyName(expression.property);
  if (property === undefined || object === undefined || object.type !== 'Identifier') return undefined;
  return [object.name, property] as const;
};

const LOOPS = /*@__PURE__*/ new Set(['DoWhileStatement', 'ForInStatement', 'ForOfStatement', 'ForStatement', 'WhileStatement']);

// `while (...) { yield* Effect.sleep(...) }`: a statement of the loop body itself, not a
// conditional delay inside it.
const isPollingLoopStep = (node: ESTree.Node): boolean => {
  let statement: ESTree.Node | null = node.parent;
  while (statement && statement.type !== 'ExpressionStatement') {
    if (FUNCTIONS.has(statement.type)) return false;
    statement = statement.parent;
  }
  const block = statement?.parent;
  if (!block) return false;
  if (LOOPS.has(block.type)) return true;
  return block.type === 'BlockStatement' && block.parent !== null && LOOPS.has(block.parent.type);
};

const isPromiseExecutor = (fn: ESTree.Node) => {
  const parent = fn.parent;
  return parent?.type === 'NewExpression' && parent.arguments[0] === fn && isIdentifier(unwrapExpression(parent.callee), 'Promise');
};

const isInsidePromiseExecutor = (node: ESTree.Node): boolean => {
  let current = node.parent;
  while (current) {
    if (FUNCTIONS.has(current.type)) return isPromiseExecutor(current);
    current = current.parent;
  }
  return false;
};

export default /*@__PURE__*/ defineRule({
  meta: { type: 'problem', docs: { description: 'Disallow real-clock waits in tests; await the milestone or drive the TestClock instead.' } },
  create(context) {
    if (!TEST_FILE_PATTERN.test(context.filename)) return {};
    let drivesTestClock = false;
    // Whether the file drives the TestClock is only known after the whole file is walked.
    const untilDrivenReports: Array<{ message: string; node: ESTree.Node }> = [];
    const timerPromiseLocals = new Set<string>();
    const timerPromiseNamespaces = new Set<string>();

    const isTimerPromiseCall = (callee: unknown) => {
      const expression = unwrapExpression(callee);
      if (expression === undefined) return false;
      if (expression.type === 'Identifier') {
        return timerPromiseLocals.has(expression.name);
      }
      const name = memberCallName(callee);
      if (name === undefined) return false;
      const [object, property] = name;
      return timerPromiseNamespaces.has(object) && TIMER_FUNCTIONS.has(property);
    };

    const isCallbackTimer = (callee: unknown) => {
      const expression = unwrapExpression(callee);
      return (
        expression !== undefined &&
        expression.type === 'Identifier' &&
        TIMER_FUNCTIONS.has(expression.name) &&
        !timerPromiseLocals.has(expression.name)
      );
    };

    return {
      ImportDeclaration(node) {
        if (!TIMER_PROMISES_MODULES.has(node.source.value)) return;
        for (const specifier of node.specifiers) {
          if (specifier.type === 'ImportNamespaceSpecifier') {
            timerPromiseNamespaces.add(specifier.local.name);
          } else if (specifier.type === 'ImportSpecifier') {
            const imported = getPropertyName(specifier.imported);
            if (imported !== undefined && TIMER_FUNCTIONS.has(imported)) {
              timerPromiseLocals.add(specifier.local.name);
            }
          }
        }
      },
      CallExpression(node) {
        const reportFor = (message: string) => context.report({ node: node.callee, message });

        if (isTimerPromiseCall(node.callee) || (isCallbackTimer(node.callee) && isInsidePromiseExecutor(node))) {
          const tester = enclosingTester(node);
          reportFor(tester === 'effect' ? `${REAL_CLOCK_MESSAGE} ${MIXED_CLOCK_MESSAGE}` : REAL_CLOCK_MESSAGE);
          return;
        }

        const name = memberCallName(node.callee);
        if (name === undefined) return;
        const [object, property] = name;
        if (object === 'TestClock' && TEST_CLOCK_DRIVERS.has(property)) {
          drivesTestClock = true;
          return;
        }
        const isSleep = object === 'Effect' && property === 'sleep';
        const isWait = isSleep || (object === 'Effect' && property === 'delay') || (object === 'Schedule' && SCHEDULE_WAITS.has(property));
        if (!isWait) return;

        const tester = enclosingTester(node);
        if (tester === undefined) {
          // A shared helper can serve TestClock tests, so only report it when nothing in
          // the file drives the TestClock or it polls in a loop, which only a real clock ends.
          if (isPollingLoopStep(node)) {
            reportFor(REAL_CLOCK_MESSAGE);
          } else {
            untilDrivenReports.push({ message: REAL_CLOCK_MESSAGE, node: node.callee });
          }
          return;
        }
        if (tester !== 'effect') {
          reportFor(REAL_CLOCK_MESSAGE);
        } else if (isSleep) {
          untilDrivenReports.push({ message: UNDRIVEN_TEST_CLOCK_MESSAGE, node: node.callee });
        }
      },
      'Program:exit'() {
        if (drivesTestClock) return;
        for (const report of untilDrivenReports) context.report(report);
      },
    };
  },
});

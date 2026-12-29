const assert = require('assert');
const RuleEngine = require('./rule-engine.js');
(async () => {
    const context = { currentTime: { hour: 8, minute: 30, day: 1 }, eta: { next: 4, second: 9 } };
    const rule = { enabled: true, type: 'conditional', mode: 'visual', conditions: { operator: 'AND', rules: [{ field: 'eta', target: 'next_bus', operator: '<=', value: 5 }] } };
    assert.strictEqual(RuleEngine.evaluateVisualConditions(rule, context), true);
    assert.strictEqual(RuleEngine.evaluateVisualConditions(rule, { ...context, eta: null }), false);
    assert.strictEqual(RuleEngine.evaluateVisualConditions({ ...rule, conditions: { operator: 'AND', rules: [] } }, context), false);
    assert.strictEqual(await RuleEngine.evaluate({ ...rule, enabled: false }, context), false);
    assert.strictEqual(await RuleEngine.evaluate({ ...rule, name: 'Test' }, context), true);
    assert.strictEqual(await RuleEngine.evaluate({ ...rule, mode: 'script', script: 'return true' }, context), false);
    assert.strictEqual(RuleEngine.validateRule({ ...rule, name: 'Test' }).valid, true);

    // Normal daytime schedule
    const dayRule = { ...rule, name: 'Day', schedule: { days: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '09:00' } };
    assert.strictEqual(RuleEngine.isWithinSchedule(dayRule, { hour: 8, minute: 30, day: 1 }), true);
    assert.strictEqual(RuleEngine.isWithinSchedule(dayRule, { hour: 10, minute: 0, day: 1 }), false);
    assert.strictEqual(RuleEngine.isWithinSchedule(dayRule, { hour: 8, minute: 30, day: 0 }), false);
    assert.strictEqual(await RuleEngine.evaluate(dayRule, context), true);
    assert.strictEqual(await RuleEngine.evaluate(dayRule, { ...context, currentTime: { hour: 10, minute: 0, day: 1 } }), false);

    // Overnight schedule (22:00 - 05:00)
    const nightRule = { ...rule, name: 'Night', schedule: { days: [1, 2, 3, 4, 5], startTime: '22:00', endTime: '05:00' } };
    assert.strictEqual(RuleEngine.isWithinSchedule(nightRule, { hour: 23, minute: 15, day: 1 }), true);
    assert.strictEqual(RuleEngine.isWithinSchedule(nightRule, { hour: 3, minute: 30, day: 2 }), true);
    assert.strictEqual(RuleEngine.isWithinSchedule(nightRule, { hour: 12, minute: 0, day: 2 }), false);

    console.log('rule-engine.selftest: all checks passed');
})().catch(err => { console.error(err); process.exit(1); });

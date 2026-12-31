import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import {
  interpolateTemplate,
  safeStringify,
  executeWorkflows,
} from '../src/lib/workflows/workflowEngine';
import { sandboxDb, resetSandboxDb } from '../src/lib/sandboxDb';

describe('Workflow Engine', () => {
  beforeEach(() => {
    resetSandboxDb();
  });

  describe('interpolateTemplate', () => {
    it('should interpolate flat variables', () => {
      const template = 'Welcome, {{name}}! Your role is {{role}}.';
      const result = interpolateTemplate(template, { name: 'Alice', role: 'Engineer' });
      assert.strictEqual(result, 'Welcome, Alice! Your role is Engineer.');
    });

    it('should interpolate nested dotted variables', () => {
      const template = 'User {{user.profile.name}} enrolled in {{course.title}} (ID: {{course.id}})';
      const data = {
        user: { profile: { name: 'Bob' } },
        course: { title: 'Advanced TypeScript', id: 101 },
      };
      const result = interpolateTemplate(template, data);
      assert.strictEqual(result, 'User Bob enrolled in Advanced TypeScript (ID: 101)');
    });

    it('should preserve unmatched template placeholders', () => {
      const template = 'Hello {{name}}, your balance is {{missing}}';
      const result = interpolateTemplate(template, { name: 'Charlie' });
      assert.strictEqual(result, 'Hello Charlie, your balance is {{missing}}');
    });

    it('should handle empty or non-string templates safely', () => {
      assert.strictEqual(interpolateTemplate('', { name: 'Test' }), '');
      assert.strictEqual(interpolateTemplate(null as unknown as string, { name: 'Test' }), '');
    });
  });

  describe('safeStringify', () => {
    it('should stringify standard objects', () => {
      const obj = { id: 1, name: 'Test' };
      assert.strictEqual(safeStringify(obj), '{"id":1,"name":"Test"}');
    });

    it('should handle circular references without throwing', () => {
      const circularObj: any = { name: 'Root' };
      circularObj.self = circularObj;

      const result = safeStringify(circularObj);
      assert.strictEqual(result.includes('[Circular Reference]'), true);
    });
  });

  describe('executeWorkflows', () => {
    it('should trigger and log notification and log actions for student config in sandbox', async () => {
      const initialLogsCount = sandboxDb.workflowLogs.length;

      await executeWorkflows('preset-student-id', 'form_submit', {
        studentName: 'David Miller',
        email: 'david@talentos.dev',
        status: 'Active',
      });

      // preset-student-id has 2 workflows: notification and log
      assert.strictEqual(sandboxDb.workflowLogs.length, initialLogsCount + 2);

      const notificationLog = sandboxDb.workflowLogs.find(
        (l) => l.action === 'notification' && l.payload?.studentName === 'David Miller'
      );
      assert.notStrictEqual(notificationLog, undefined);
      assert.strictEqual(notificationLog?.status, 'SUCCESS');
      assert.strictEqual(
        notificationLog?.message?.includes('Alert: Student David Miller successfully added to sandbox!'),
        true
      );

      const transactionLog = sandboxDb.workflowLogs.find(
        (l) => l.action === 'log' && l.payload?.studentName === 'David Miller'
      );
      assert.notStrictEqual(transactionLog, undefined);
      assert.strictEqual(transactionLog?.status, 'SUCCESS');
    });

    it('should record FAILED status for unknown automation actions', async () => {
      // Temporarily inject a custom workflow with an unknown action
      const testConfigId = 'test-unknown-action-config';
      sandboxDb.configs.push({
        id: testConfigId,
        name: 'Test Unknown Action App',
        slug: 'test-app',
        userId: 'sandbox-user-id',
        config: {},
        workflows: [
          {
            id: 'wf-unknown',
            trigger: 'form_submit',
            action: 'unknown_custom_action',
            config: {},
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      await executeWorkflows(testConfigId, 'form_submit', { key: 'val' });

      const failedLog = sandboxDb.workflowLogs.find((l) => l.workflowId === 'wf-unknown');
      assert.notStrictEqual(failedLog, undefined);
      assert.strictEqual(failedLog?.status, 'FAILED');
      assert.strictEqual(failedLog?.message?.includes('Unknown automation action type requested'), true);
    });

    it('should gracefully skip when app config does not exist', async () => {
      const initialLogsCount = sandboxDb.workflowLogs.length;
      await executeWorkflows('non-existent-config-id', 'form_submit', { test: true });
      assert.strictEqual(sandboxDb.workflowLogs.length, initialLogsCount);
    });
  });
});

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { sandboxDb, resetSandboxDb } from '../src/lib/sandboxDb';

describe('Sandbox Memory Database', () => {
  beforeEach(() => {
    resetSandboxDb();
  });

  it('should initialize with preset configs for students, employees, and projects', () => {
    assert.strictEqual(sandboxDb.configs.length >= 3, true);

    const studentApp = sandboxDb.configs.find((c) => c.slug === 'students');
    assert.notStrictEqual(studentApp, undefined);
    assert.strictEqual(studentApp?.name, 'Student Hub Manager');
    assert.strictEqual(Array.isArray(studentApp?.config?.layout?.children), true);
    assert.strictEqual(Array.isArray(studentApp?.workflows), true);

    const employeeApp = sandboxDb.configs.find((c) => c.slug === 'employees');
    assert.notStrictEqual(employeeApp, undefined);
    assert.strictEqual(employeeApp?.name, 'HR Employee Hub');

    const projectApp = sandboxDb.configs.find((c) => c.slug === 'projects');
    assert.notStrictEqual(projectApp, undefined);
    assert.strictEqual(projectApp?.name, 'Dynamic Task Planner');
  });

  it('should hold pre-seeded records for default collections', () => {
    assert.strictEqual(Array.isArray(sandboxDb.records.students), true);
    assert.strictEqual(sandboxDb.records.students.length >= 2, true);

    const alice = sandboxDb.records.students.find((s) => s.studentName === 'Alice Vance');
    assert.notStrictEqual(alice, undefined);
    assert.strictEqual(alice?.email, 'alice@talentos.dev');
  });

  it('should allow modifying records and restoring pristine state with resetSandboxDb', () => {
    // Add mock record
    sandboxDb.records.students.push({
      id: 'rec-test-temp',
      studentName: 'Temporary Test Student',
      email: 'temp@test.com',
    });
    assert.strictEqual(sandboxDb.records.students.some((s) => s.id === 'rec-test-temp'), true);

    // Reset database
    resetSandboxDb();

    // Verify pristine state
    assert.strictEqual(sandboxDb.records.students.some((s) => s.id === 'rec-test-temp'), false);
    assert.strictEqual(sandboxDb.records.students.length, 2);
  });
});

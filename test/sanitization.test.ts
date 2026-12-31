import { describe, it } from 'node:test';
import assert from 'node:assert';

// Verification helper matching the route sanitizer logic
function isValidCollection(collection: string): boolean {
  return typeof collection === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(collection);
}

function isValidRecordId(id: string): boolean {
  return typeof id === 'string' && id.trim().length > 0 && id.length <= 128;
}

describe('API Input Sanitization & Safety Guards', () => {
  describe('Collection Slug Sanitizer', () => {
    it('should accept valid collection names', () => {
      assert.strictEqual(isValidCollection('students'), true);
      assert.strictEqual(isValidCollection('employees_2026'), true);
      assert.strictEqual(isValidCollection('project-tasks-v2'), true);
      assert.strictEqual(isValidCollection('HR_Team_1'), true);
    });

    it('should reject path traversal attempts', () => {
      assert.strictEqual(isValidCollection('../etc/passwd'), false);
      assert.strictEqual(isValidCollection('..'), false);
      assert.strictEqual(isValidCollection('students/grades'), false);
      assert.strictEqual(isValidCollection('.\\students'), false);
    });

    it('should reject invalid characters and injection vectors', () => {
      assert.strictEqual(isValidCollection("students'; DROP TABLE users;--"), false);
      assert.strictEqual(isValidCollection('students <script>'), false);
      assert.strictEqual(isValidCollection('students and 1=1'), false);
      assert.strictEqual(isValidCollection('students!@#'), false);
      assert.strictEqual(isValidCollection('has space'), false);
      assert.strictEqual(isValidCollection(''), false);
    });

    it('should reject overlong collection slugs (>64 characters)', () => {
      const overlong = 'a'.repeat(65);
      assert.strictEqual(isValidCollection(overlong), false);
      const maxLength = 'a'.repeat(64);
      assert.strictEqual(isValidCollection(maxLength), true);
    });
  });

  describe('Record ID Validator', () => {
    it('should accept valid record IDs', () => {
      assert.strictEqual(isValidRecordId('rec-stu-1'), true);
      assert.strictEqual(isValidRecordId('cm4abcdef000008l0gq6k9xyz'), true);
      assert.strictEqual(isValidRecordId('12345'), true);
    });

    it('should reject empty or whitespace-only record IDs', () => {
      assert.strictEqual(isValidRecordId(''), false);
      assert.strictEqual(isValidRecordId('   '), false);
    });

    it('should reject overlong record IDs (>128 characters)', () => {
      assert.strictEqual(isValidRecordId('x'.repeat(129)), false);
      assert.strictEqual(isValidRecordId('x'.repeat(128)), true);
    });
  });
});

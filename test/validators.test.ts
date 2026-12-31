import { describe, it } from 'node:test';
import assert from 'node:assert';
import { generateZodSchema, FieldConfig } from '../src/lib/validators/schemaGenerator';

describe('Dynamic Zod Schema Generator', () => {
  it('should generate a permissive object schema when empty or invalid fields are passed', () => {
    const emptySchema = generateZodSchema([]);
    assert.deepStrictEqual(emptySchema.safeParse({ anything: 123 }).data, { anything: 123 });

    const nullSchema = generateZodSchema(null as unknown as FieldConfig[]);
    assert.deepStrictEqual(nullSchema.safeParse({ any: 'value' }).data, { any: 'value' });
  });

  describe('Text fields', () => {
    it('should validate required text with length constraints', () => {
      const schema = generateZodSchema([
        { name: 'username', type: 'text', required: true, minLength: 3, maxLength: 10 },
      ]);

      const valid = schema.safeParse({ username: 'alice' });
      assert.strictEqual(valid.success, true);
      if (valid.success) {
        assert.strictEqual(valid.data.username, 'alice');
      }

      const tooShort = schema.safeParse({ username: 'al' });
      assert.strictEqual(tooShort.success, false);

      const tooLong = schema.safeParse({ username: 'supercalifragilistic' });
      assert.strictEqual(tooLong.success, false);

      const empty = schema.safeParse({ username: '' });
      assert.strictEqual(empty.success, false);
    });

    it('should handle optional text fields and empty strings', () => {
      const schema = generateZodSchema([
        { name: 'bio', type: 'text', required: false, maxLength: 100 },
      ]);

      assert.strictEqual(schema.safeParse({ bio: '' }).success, true);
      assert.strictEqual(schema.safeParse({ bio: null }).success, true);
      assert.strictEqual(schema.safeParse({}).success, true);
      assert.strictEqual(schema.safeParse({ bio: 'Valid bio' }).success, true);
    });
  });

  describe('Number fields', () => {
    it('should validate numbers with min and max bounds', () => {
      const schema = generateZodSchema([
        { name: 'age', type: 'number', required: true, min: 18, max: 65 },
      ]);

      const valid = schema.safeParse({ age: 25 });
      assert.strictEqual(valid.success, true);
      if (valid.success) {
        assert.strictEqual(valid.data.age, 25);
      }

      // String coerced to number
      const coerced = schema.safeParse({ age: '30' });
      assert.strictEqual(coerced.success, true);
      if (coerced.success) {
        assert.strictEqual(coerced.data.age, 30);
      }

      // Below min
      const belowMin = schema.safeParse({ age: 17 });
      assert.strictEqual(belowMin.success, false);

      // Above max
      const aboveMax = schema.safeParse({ age: 66 });
      assert.strictEqual(aboveMax.success, false);

      // Invalid non-number string should fail
      const nonNumber = schema.safeParse({ age: 'invalid' });
      assert.strictEqual(nonNumber.success, false);

      // NaN should fail
      const nanVal = schema.safeParse({ age: NaN });
      assert.strictEqual(nanVal.success, false);
    });
  });

  describe('Email fields', () => {
    it('should validate email format and reject invalid emails', () => {
      const schema = generateZodSchema([
        { name: 'email', type: 'email', required: true },
      ]);

      assert.strictEqual(schema.safeParse({ email: 'developer@talentos.dev' }).success, true);
      assert.strictEqual(schema.safeParse({ email: 'not-an-email' }).success, false);
      assert.strictEqual(schema.safeParse({ email: '' }).success, false);
    });
  });

  describe('Select dropdown fields', () => {
    it('should restrict values to configured options and reject unlisted values', () => {
      const schema = generateZodSchema([
        {
          name: 'role',
          type: 'select',
          required: true,
          options: ['Admin', 'Manager', 'Viewer', 'Viewer'], // contains duplicate to test deduplication
        },
      ]);

      assert.strictEqual(schema.safeParse({ role: 'Admin' }).success, true);
      assert.strictEqual(schema.safeParse({ role: 'Manager' }).success, true);
      assert.strictEqual(schema.safeParse({ role: 'Viewer' }).success, true);
      assert.strictEqual(schema.safeParse({ role: 'Superuser' }).success, false);
    });
  });

  describe('Boolean & Checkbox fields', () => {
    it('should validate boolean values', () => {
      const schema = generateZodSchema([
        { name: 'active', type: 'boolean', required: true },
        { name: 'agreed', type: 'checkbox', required: true },
      ]);

      const valid = schema.safeParse({ active: true, agreed: false });
      assert.strictEqual(valid.success, true);

      const invalid = schema.safeParse({ active: 'yes', agreed: 1 });
      assert.strictEqual(invalid.success, false);
    });
  });

  describe('URL & Date fields', () => {
    it('should validate URLs and dates', () => {
      const schema = generateZodSchema([
        { name: 'website', type: 'url', required: true },
        { name: 'birthDate', type: 'date', required: true },
      ]);

      assert.strictEqual(
        schema.safeParse({ website: 'https://talentos.dev', birthDate: '2026-05-15' }).success,
        true
      );
      assert.strictEqual(
        schema.safeParse({ website: 'not-a-url', birthDate: '2026-05-15' }).success,
        false
      );
      assert.strictEqual(
        schema.safeParse({ website: 'https://talentos.dev', birthDate: 'invalid-date' }).success,
        false
      );
    });
  });

  describe('Default values', () => {
    it('should apply default values when omitted', () => {
      const schema = generateZodSchema([
        { name: 'status', type: 'text', required: false, default: 'Pending' },
      ]);

      const result = schema.safeParse({});
      assert.strictEqual(result.success, true);
      if (result.success) {
        assert.strictEqual(result.data.status, 'Pending');
      }
    });
  });
});

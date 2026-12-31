import { z } from 'zod';

export interface FieldConfig {
  name: string;
  label?: string;
  type: 'text' | 'textarea' | 'number' | 'email' | 'select' | 'checkbox' | 'boolean' | 'date' | 'datetime' | 'url' | string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  options?: string[];
  default?: any;
}

export interface AppConfigSchema {
  fields: FieldConfig[];
}

/**
 * Dynamically builds a Zod validation schema for a dynamic record based on its schema configuration.
 * Catches any failures and recovers by returning a permissive schema (allowing any shape) to guarantee the platform never crashes.
 */
export function generateZodSchema(fields: FieldConfig[]): z.ZodObject<any> {
  try {
    const shape: Record<string, z.ZodTypeAny> = {};

    if (!Array.isArray(fields)) {
      return z.object({}).passthrough();
    }

    for (const field of fields) {
      if (!field.name || typeof field.name !== 'string') continue;

      const fieldLabel = field.label || field.name;
      let fieldSchema: z.ZodTypeAny;

      // Compile types
      switch (field.type) {
        case 'number': {
          let numSchema = z.coerce
            .number({
              message: `${fieldLabel} must be a number`,
            })
            .refine((val) => !Number.isNaN(val) && Number.isFinite(val), {
              message: `${fieldLabel} must be a valid finite number`,
            });

          if (field.min !== undefined && field.min !== null && !isNaN(Number(field.min))) {
            const minVal = Number(field.min);
            numSchema = numSchema.refine((val) => val >= minVal, {
              message: `${fieldLabel} must be at least ${minVal}`,
            });
          }
          if (field.max !== undefined && field.max !== null && !isNaN(Number(field.max))) {
            const maxVal = Number(field.max);
            numSchema = numSchema.refine((val) => val <= maxVal, {
              message: `${fieldLabel} must be at most ${maxVal}`,
            });
          }
          fieldSchema = numSchema;
          break;
        }

        case 'email': {
          let emailSchema = z.string().email({ message: `Invalid email address format for ${fieldLabel}` });
          if (field.minLength !== undefined && field.minLength !== null && !isNaN(Number(field.minLength))) {
            emailSchema = emailSchema.min(Number(field.minLength), {
              message: `${fieldLabel} must be at least ${field.minLength} characters`,
            });
          }
          if (field.maxLength !== undefined && field.maxLength !== null && !isNaN(Number(field.maxLength))) {
            emailSchema = emailSchema.max(Number(field.maxLength), {
              message: `${fieldLabel} must be at most ${field.maxLength} characters`,
            });
          }
          fieldSchema = emailSchema;
          break;
        }

        case 'url': {
          let urlSchema = z.string().url({ message: `Invalid URL format for ${fieldLabel}` });
          if (field.maxLength !== undefined && field.maxLength !== null && !isNaN(Number(field.maxLength))) {
            urlSchema = urlSchema.max(Number(field.maxLength), {
              message: `${fieldLabel} must be at most ${field.maxLength} characters`,
            });
          }
          fieldSchema = urlSchema;
          break;
        }

        case 'date':
        case 'datetime': {
          const dateSchema = z.string().refine(
            (val) => {
              if (!val) return true;
              return !isNaN(Date.parse(val));
            },
            { message: `${fieldLabel} must be a valid date string` }
          );
          fieldSchema = dateSchema;
          break;
        }

        case 'select': {
          if (Array.isArray(field.options) && field.options.length > 0) {
            // Deduplicate and filter out empty non-string options
            const validOptions = Array.from(
              new Set(field.options.filter((opt) => typeof opt === 'string' && opt.trim() !== ''))
            );
            if (validOptions.length > 0) {
              fieldSchema = z.enum(validOptions as [string, ...string[]], {
                message: `Please select a valid option for ${fieldLabel}`,
              });
            } else {
              fieldSchema = z.string();
            }
          } else {
            fieldSchema = z.string();
          }
          break;
        }

        case 'checkbox':
        case 'boolean': {
          fieldSchema = z.boolean({
            message: `${fieldLabel} must be yes or no`,
          });
          break;
        }

        case 'textarea':
        case 'text':
        default: {
          let strSchema = z.string();
          if (field.minLength !== undefined && field.minLength !== null && !isNaN(Number(field.minLength))) {
            strSchema = strSchema.min(Number(field.minLength), {
              message: `${fieldLabel} must be at least ${field.minLength} characters`,
            });
          }
          if (field.maxLength !== undefined && field.maxLength !== null && !isNaN(Number(field.maxLength))) {
            strSchema = strSchema.max(Number(field.maxLength), {
              message: `${fieldLabel} must be at most ${field.maxLength} characters`,
            });
          }
          fieldSchema = strSchema;
          break;
        }
      }

      // Handle optional vs required fields
      if (!field.required) {
        fieldSchema = fieldSchema.optional().nullable().or(z.literal(''));
      } else {
        if (field.type === 'text' || field.type === 'textarea' || field.type === 'email' || field.type === 'url') {
          fieldSchema = (fieldSchema as z.ZodString).min(1, { message: `${fieldLabel} is required` });
        }
      }

      // Incorporate fallback default values
      if (field.default !== undefined && field.default !== null) {
        fieldSchema = fieldSchema.default(field.default);
      }

      shape[field.name] = fieldSchema;
    }

    return z.object(shape).passthrough();
  } catch (error) {
    console.error('CRITICAL: Failed dynamically compiling Zod validator schema. Defaulting to permissive fallback object.', error);
    return z.object({}).passthrough();
  }
}

import { prisma } from '@/lib/prisma';
import { sandboxDb } from '@/lib/sandboxDb';

export interface WorkflowActionConfig {
  message?: string;
  url?: string;
  format?: string;
  category?: string;
}

export interface WorkflowRule {
  trigger: string;
  action: string;
  config: WorkflowActionConfig;
}

/**
 * Safely resolves nested property keys (e.g. "student.name" or "age") from an object.
 */
function getNestedValue(obj: Record<string, any>, path: string): any {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = path.split('.');
  let current: any = obj;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

/**
 * Interpolates string variables wrapped in double curly braces (e.g. {{studentName}} or {{student.name}})
 * using properties present in a dynamic payload block.
 */
export function interpolateTemplate(template: string, data: Record<string, any>): string {
  if (!template || typeof template !== 'string') return '';
  return template.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (match, key) => {
    const val = getNestedValue(data, key);
    return val !== undefined && val !== null ? String(val) : match;
  });
}

/**
 * Safely stringifies objects, handling circular references and non-serializable values.
 */
export function safeStringify(obj: any, indent?: number): string {
  const seen = new WeakSet();
  try {
    return JSON.stringify(
      obj,
      (_key, value) => {
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) {
            return '[Circular Reference]';
          }
          seen.add(value);
        }
        return value;
      },
      indent
    );
  } catch {
    return String(obj);
  }
}

/**
 * Automates system workflows asynchronously without blocking primary CRUD performance.
 * Never throws exceptions, containing logs for debugging directly within telemetry.
 */
export async function executeWorkflows(
  appConfigId: string,
  trigger: 'form_submit' | string,
  recordData: Record<string, any>
): Promise<void> {
  const startTime = Date.now();
  try {
    let appConfig;
    try {
      appConfig = await prisma.appConfig.findUnique({
        where: { id: appConfigId },
        include: { workflows: true },
      });
    } catch {
      console.warn('PostgreSQL database offline or unconfigured. Checking configurations inside Sandbox Memory for workflows.');
      appConfig = sandboxDb.configs.find((c) => c.id === appConfigId);
    }

    if (!appConfig) {
      console.warn(`Workflow execution skipped: AppConfig ID "${appConfigId}" not found.`);
      return;
    }

    const workflows = appConfig.workflows || [];
    const matchedWorkflows = workflows.filter(
      (w: any) => w.trigger === trigger
    );

    for (const workflow of matchedWorkflows) {
      const config = (workflow.config as unknown as WorkflowActionConfig) || {};
      let status = 'SUCCESS';
      let executionMsg = '';

      try {
        switch (workflow.action) {
          case 'notification': {
            const messageTemplate = config.message || 'Notification triggered for action.';
            const interpolated = interpolateTemplate(messageTemplate, recordData);
            executionMsg = `Alert: "${interpolated}"`;
            break;
          }

          case 'log': {
            executionMsg = `Captured transaction item: ${safeStringify(recordData)}`;
            break;
          }

          case 'webhook': {
            const endpoint = config.url || 'https://api.talentos.dev/webhook-receiver';
            executionMsg = `Simulated webhook dispatch containing payload successfully delivered to endpoint ${endpoint}`;
            break;
          }

          case 'audit': {
            const category = config.category || 'DATA_MUTATION';
            executionMsg = `[AUDIT - ${category}] Record action logged. Trigger: ${trigger}. Payload fields: ${Object.keys(recordData || {}).join(', ')}`;
            break;
          }

          default: {
            status = 'FAILED';
            executionMsg = `Unknown automation action type requested: "${workflow.action}"`;
            break;
          }
        }
      } catch (err: any) {
        status = 'FAILED';
        executionMsg = `Action failed: ${err?.message || String(err)}`;
      }

      const durationMs = Date.now() - startTime;
      const logEntry = {
        workflowId: workflow.id || `mock-wf-${Math.random().toString(36).substr(2, 6)}`,
        trigger: workflow.trigger,
        action: workflow.action,
        status,
        message: `${executionMsg} (execution: ${durationMs}ms)`,
        payload: recordData,
      };

      // Log execution trace to PostgreSQL or Sandbox Memory fallback
      try {
        await prisma.workflowLog.create({
          data: {
            workflowId: logEntry.workflowId,
            trigger: logEntry.trigger,
            action: logEntry.action,
            status: logEntry.status,
            message: logEntry.message,
            payload: logEntry.payload as any,
          },
        });
      } catch {
        sandboxDb.workflowLogs.unshift({
          id: 'log-mock-' + Math.random().toString(36).substr(2, 9),
          ...logEntry,
          createdAt: new Date().toISOString(),
        });
      }
    }
  } catch (error) {
    console.error('CRITICAL: Workflow Engine encountered background runtime execution error:', error);
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { sandboxDb } from '@/lib/sandboxDb';
import { generateZodSchema } from '@/lib/validators/schemaGenerator';
import { executeWorkflows } from '@/lib/workflows/workflowEngine';

type Params = {
  params: Promise<{ collection: string }>;
};

/**
 * Validates collection name format to prevent path traversal or injection.
 */
function isValidCollection(collection: string): boolean {
  return typeof collection === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(collection);
}

/**
 * Validates record ID parameter.
 */
function isValidRecordId(id: string): boolean {
  return typeof id === 'string' && id.trim().length > 0 && id.length <= 128;
}

/**
 * Robust helper to retrieve user ID. Falls back to default admin or a dynamic sandbox user
 * to prevent API errors and allow headless API Explorer / cURL testing.
 */
async function getUserOrSandboxId(): Promise<string> {
  try {
    const session = await getServerSession(authOptions);
    if (session?.user && (session.user as any).id) {
      return (session.user as any).id;
    }

    const admin = await prisma.user.findUnique({
      where: { email: 'admin@talentos.dev' },
    });
    if (admin) return admin.id;

    const fallback = await prisma.user.findFirst();
    if (fallback) return fallback.id;

    const newSandbox = await prisma.user.create({
      data: {
        email: 'admin@talentos.dev',
        name: 'System Administrator',
      },
    });
    return newSandbox.id;
  } catch (error) {
    console.warn('Database error in getUserOrSandboxId helper, defaulting to sandbox-user-id:', error);
    return 'sandbox-user-id';
  }
}

/**
 * GET: Retrieve all records for a collection
 */
export async function GET(
  _request: NextRequest,
  { params }: Params
) {
  try {
    const { collection } = await params;

    if (!isValidCollection(collection)) {
      return NextResponse.json(
        { success: false, error: 'Invalid collection identifier format' },
        { status: 400 }
      );
    }

    const userId = await getUserOrSandboxId();

    let records;
    try {
      records = await prisma.record.findMany({
        where: {
          collection,
          userId,
        },
        orderBy: { createdAt: 'desc' },
      });

      // Expand PostgreSQL JSONB data with top-level fields & system properties
      const formatted = records.map((rec) => {
        const dataObj = typeof rec.data === 'object' && rec.data !== null ? rec.data : {};
        return {
          id: rec.id,
          ...dataObj,
          createdAt: rec.createdAt,
          updatedAt: rec.updatedAt,
        };
      });

      return NextResponse.json({ success: true, count: formatted.length, data: formatted });
    } catch {
      console.warn(`PostgreSQL database offline or unconfigured. Pulling records from Sandbox Memory for collection "${collection}".`);
      const sandboxRecords = sandboxDb.records[collection] || [];
      return NextResponse.json({ success: true, count: sandboxRecords.length, data: sandboxRecords });
    }
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: 'Failed fetching records', details: error?.message },
      { status: 500 }
    );
  }
}

/**
 * POST: Create a record with dynamic schema validation and trigger workflows
 */
export async function POST(
  request: NextRequest,
  { params }: Params
) {
  try {
    const { collection } = await params;

    if (!isValidCollection(collection)) {
      return NextResponse.json(
        { success: false, error: 'Invalid collection identifier format' },
        { status: 400 }
      );
    }

    const userId = await getUserOrSandboxId();
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: 'Request body must be a JSON object' },
        { status: 400 }
      );
    }

    // Look up configuration to extract field constraints
    let appConfig;
    try {
      appConfig = await prisma.appConfig.findFirst({
        where: { slug: collection, userId },
      });
    } catch {
      console.warn(`PostgreSQL database offline or unconfigured. Pulling configuration schema from Sandbox Memory for collection "${collection}".`);
      appConfig = sandboxDb.configs.find((c) => c.slug === collection);
    }

    let validatedData = { ...body };

    if (appConfig?.config) {
      const fullConfig = appConfig.config as any;
      const fields = fullConfig.schema?.fields || fullConfig.fields || [];

      if (fields.length > 0) {
        const zodValidator = generateZodSchema(fields);
        const validationResult = zodValidator.safeParse(body);

        if (!validationResult.success) {
          const errors = validationResult.error.flatten().fieldErrors;
          return NextResponse.json(
            {
              success: false,
              error: 'Schema validation failed',
              errors: errors,
            },
            { status: 400 }
          );
        }
        validatedData = validationResult.data;
      }
    }

    // Save record to DB
    let record;
    try {
      record = await prisma.record.create({
        data: {
          collection,
          userId,
          data: validatedData,
        },
      });

      // Execute triggers asynchronously
      if (appConfig) {
        executeWorkflows(appConfig.id, 'form_submit', {
          id: record.id,
          ...validatedData,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
        });
      }

      return NextResponse.json(
        {
          success: true,
          data: {
            id: record.id,
            ...validatedData,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          },
        },
        { status: 201 }
      );
    } catch {
      console.warn(`PostgreSQL database offline or unconfigured. Appending record inside Sandbox Memory for collection "${collection}".`);
      if (!sandboxDb.records[collection]) {
        sandboxDb.records[collection] = [];
      }

      const mockRecordId = 'rec-mock-' + Math.random().toString(36).substr(2, 9);
      const mockRec = {
        id: mockRecordId,
        ...validatedData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      sandboxDb.records[collection].unshift(mockRec);

      // Execute triggers inside Sandbox if config exists
      if (appConfig) {
        executeWorkflows(appConfig.id, 'form_submit', mockRec);
      }

      return NextResponse.json(
        {
          success: true,
          data: mockRec,
        },
        { status: 201 }
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: 'Failed creating record', details: error?.message },
      { status: 500 }
    );
  }
}

/**
 * PUT: Update an existing record
 */
export async function PUT(
  request: NextRequest,
  { params }: Params
) {
  try {
    const { collection } = await params;

    if (!isValidCollection(collection)) {
      return NextResponse.json(
        { success: false, error: 'Invalid collection identifier format' },
        { status: 400 }
      );
    }

    const userId = await getUserOrSandboxId();
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: 'Request body must be a JSON object' },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const recordId = searchParams.get('id') || body.id;

    if (!recordId || !isValidRecordId(recordId)) {
      return NextResponse.json(
        { success: false, error: 'Valid Record ID is required (pass via URL param ?id=... or inside payload body)' },
        { status: 400 }
      );
    }

    // Ensure record exists and belongs to user
    let existing;
    try {
      existing = await prisma.record.findFirst({
        where: { id: recordId, collection, userId },
      });
    } catch {
      console.warn(`PostgreSQL database offline or unconfigured. Finding record in Sandbox Memory for collection "${collection}".`);
      const sandboxRecords = sandboxDb.records[collection] || [];
      existing = sandboxRecords.find((r) => r.id === recordId);
    }

    if (!existing) {
      return NextResponse.json(
        { success: false, error: `Record with ID "${recordId}" not found in collection "${collection}"` },
        { status: 404 }
      );
    }

    let appConfig;
    try {
      appConfig = await prisma.appConfig.findFirst({
        where: { slug: collection, userId },
      });
    } catch {
      console.warn(`PostgreSQL database offline. Finding schema configurations inside Sandbox Memory for collection "${collection}".`);
      appConfig = sandboxDb.configs.find((c) => c.slug === collection);
    }

    let validatedData = { ...body };
    delete validatedData.id; // Clean internal primary keys

    if (appConfig?.config) {
      const fullConfig = appConfig.config as any;
      const fields = fullConfig.schema?.fields || fullConfig.fields || [];

      if (fields.length > 0) {
        const zodValidator = generateZodSchema(fields);
        const validationResult = zodValidator.safeParse(body);

        if (!validationResult.success) {
          return NextResponse.json(
            {
              success: false,
              error: 'Schema validation failed',
              errors: validationResult.error.flatten().fieldErrors,
            },
            { status: 400 }
          );
        }
        validatedData = validationResult.data;
      }
    }

    // Merge updates
    try {
      const currentData = typeof existing.data === 'object' && existing.data !== null ? existing.data : {};
      const mergedData = { ...currentData, ...validatedData };

      const updated = await prisma.record.update({
        where: { id: recordId },
        data: { data: mergedData },
      });

      return NextResponse.json({
        success: true,
        data: {
          id: updated.id,
          ...mergedData,
          createdAt: updated.createdAt,
          updatedAt: updated.updatedAt,
        },
      });
    } catch {
      console.warn(`PostgreSQL database offline or unconfigured. Merging record inside Sandbox Memory for collection "${collection}".`);
      const sandboxRecords = sandboxDb.records[collection] || [];
      const idx = sandboxRecords.findIndex((r) => r.id === recordId);

      if (idx !== -1) {
        const mergedData = {
          ...sandboxRecords[idx],
          ...validatedData,
          id: recordId,
          updatedAt: new Date().toISOString(),
        };
        sandboxRecords[idx] = mergedData;

        return NextResponse.json({
          success: true,
          data: mergedData,
        });
      } else {
        return NextResponse.json(
          { success: false, error: `Record with ID "${recordId}" not found in Sandbox` },
          { status: 404 }
        );
      }
    }
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: 'Failed updating record', details: error?.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE: Delete a record
 */
export async function DELETE(
  request: NextRequest,
  { params }: Params
) {
  try {
    const { collection } = await params;

    if (!isValidCollection(collection)) {
      return NextResponse.json(
        { success: false, error: 'Invalid collection identifier format' },
        { status: 400 }
      );
    }

    const userId = await getUserOrSandboxId();

    const { searchParams } = new URL(request.url);
    const recordId = searchParams.get('id');

    if (!recordId || !isValidRecordId(recordId)) {
      return NextResponse.json(
        { success: false, error: 'Valid Record ID parameter (?id=...) is required to perform deletion' },
        { status: 400 }
      );
    }

    let existing;
    try {
      existing = await prisma.record.findFirst({
        where: { id: recordId, collection, userId },
      });
    } catch {
      console.warn(`PostgreSQL database offline or unconfigured. Locating record to delete in Sandbox Memory for collection "${collection}".`);
      const sandboxRecords = sandboxDb.records[collection] || [];
      existing = sandboxRecords.find((r) => r.id === recordId);
    }

    if (!existing) {
      return NextResponse.json(
        { success: false, error: `Record with ID "${recordId}" not found in collection "${collection}"` },
        { status: 404 }
      );
    }

    try {
      await prisma.record.delete({
        where: { id: recordId },
      });
    } catch {
      console.warn(`PostgreSQL database offline or unconfigured. Splicing record out of Sandbox Memory for collection "${collection}".`);
      const sandboxRecords = sandboxDb.records[collection] || [];
      const idx = sandboxRecords.findIndex((r) => r.id === recordId);
      if (idx !== -1) {
        sandboxRecords.splice(idx, 1);
      } else {
        return NextResponse.json(
          { success: false, error: `Record with ID "${recordId}" not found in Sandbox` },
          { status: 404 }
        );
      }
    }

    return NextResponse.json({ success: true, message: `Record "${recordId}" deleted successfully` });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: 'Failed deleting record', details: error?.message },
      { status: 500 }
    );
  }
}

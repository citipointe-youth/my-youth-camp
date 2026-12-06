export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}

export class BadRequestError extends AppError {
  constructor(m = 'Bad request') {
    super(400, 'BAD_REQUEST', m);
  }
}

export class UnauthorizedError extends AppError {
  constructor(m = 'Unauthorized') {
    super(401, 'UNAUTHORIZED', m);
  }
}

export class ForbiddenError extends AppError {
  constructor(m = 'Forbidden') {
    super(403, 'FORBIDDEN', m);
  }
}

export class NotFoundError extends AppError {
  constructor(m = 'Not found') {
    super(404, 'NOT_FOUND', m);
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(m = 'Unprocessable entity', d?: unknown) {
    super(422, 'VALIDATION_ERROR', m, d);
  }
}

export class WipeGuardError extends AppError {
  constructor(m = 'No audit export since the last wipe. Download the audit workbook export first (Records & Export), then retry.') {
    super(409, 'WIPE_GUARD', m);
  }
}

/** DR-?1: a Form commit that would delete many people needs `confirmDeletes` equal to the count. */
export class ImportDeleteConfirmError extends AppError {
  constructor(deleted: number, limit: number, campTotal: number) {
    super(
      409,
      'import-delete-confirm-required',
      `This import would delete ${deleted} of ${campTotal} people. Nothing was imported. Check the list in the app, then confirm the delete.`,
      { deleted, limit, campTotal },
    );
  }
}

export class MustChangePasswordError extends AppError {
  constructor(m = 'Password must be changed before continuing') {
    super(403, 'MUST_CHANGE_PASSWORD', m);
  }
}

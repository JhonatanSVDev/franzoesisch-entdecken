export function createJsonResponse(responseBody: unknown, httpStatus = 200): Response {
  return new Response(JSON.stringify(responseBody), {
    status: httpStatus,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export function createErrorResponse(httpStatus: number, errorCode: string, errorDetails?: string): Response {
  return createJsonResponse({ errorCode, errorDetails: errorDetails ?? null }, httpStatus);
}

/** Thrown for problems with the incoming request; turned into a 4xx response. */
export class ClientRequestError extends Error {
  constructor(
    readonly httpStatus: number,
    readonly errorCode: string,
    errorDetails: string,
  ) {
    super(errorDetails);
  }
}

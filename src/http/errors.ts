import type { ErrorRequestHandler, RequestHandler } from 'express';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Not found' });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  // Body-parser errors (e.g. invalid JSON) carry a 4xx status.
  if (typeof error?.status === 'number' && error.status >= 400 && error.status < 500) {
    res.status(400).json({ error: 'Malformed request body' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Internal server error' });
};

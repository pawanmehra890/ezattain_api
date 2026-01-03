import {
    ExceptionFilter,
    Catch,
    ArgumentsHost,
    HttpException,
    HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
    catch(exception: unknown, host: ArgumentsHost) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse<Response>();
        const request = ctx.getRequest<Request>();

        const status =
            exception instanceof HttpException
                ? exception.getStatus()
                : HttpStatus.INTERNAL_SERVER_ERROR;

        const message =
            exception instanceof HttpException
                ? exception.getResponse()
                : 'Internal server error';

        // Extract message and error details
        let errorMessage = typeof message === 'string' ? message : (message as any).message || message;
        let errorDetails = typeof message === 'object' && (message as any).error ? (message as any).error : undefined;

        const errorResponse: any = {
            statusCode: status,
            timestamp: new Date().toISOString(),
            path: request.url,
            method: request.method,
            message: errorMessage,
        };

        // Only include error details if it's not the default "Bad Request" or "Not Found" etc.
        // This prevents showing generic error messages when we have a custom message
        if (errorDetails && errorDetails !== 'Bad Request' && errorDetails !== 'Not Found' && errorDetails !== 'Internal Server Error') {
            errorResponse.error = errorDetails;
        }

        // Include full error object if it's an object
        if (typeof message === 'object' && !Array.isArray(message)) {
            Object.keys(message).forEach(key => {
                if (key !== 'message' && key !== 'error') {
                    errorResponse[key] = (message as any)[key];
                }
            });
        }

        console.error('Error:', errorResponse);

        response.status(status).json(errorResponse);
    }
}


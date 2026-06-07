import {
    ExceptionFilter,
    Catch,
    ArgumentsHost,
    HttpException,
    HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { sanitizeApiResponseMessages } from '../utils/message.utils';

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

        const sanitizedResponse = sanitizeApiResponseMessages(errorResponse);

        // Log full error details for debugging
        console.error('═══════════════════════════════════════════════════════');
        console.error('❌ ERROR CAUGHT BY EXCEPTION FILTER');
        console.error('═══════════════════════════════════════════════════════');
        console.error('Path:', request.url);
        console.error('Method:', request.method);
        console.error('Status:', status);
        console.error('Error Response:', JSON.stringify(sanitizedResponse, null, 2));
        
        // Log the actual exception details
        if (exception instanceof Error) {
            console.error('Error Name:', exception.name);
            console.error('Error Message:', exception.message);
            console.error('Error Stack:', exception.stack);
        } else {
            console.error('Exception Type:', typeof exception);
            console.error('Exception:', exception);
        }
        
        // Log request body if available
        if (request.body) {
            console.error('Request Body:', JSON.stringify(request.body, null, 2));
        }
        console.error('═══════════════════════════════════════════════════════');

        response.status(status).json(sanitizedResponse);
    }
}


import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import * as express from 'express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  process.exit(1);
});

async function bootstrap() {
  try {
    console.log('🚀 Starting NestJS application...');
    const app = await NestFactory.create(AppModule, {
      bodyParser: false, // Disable default body parser to configure our own
      rawBody: false,
    });

    // Configure body parser with 10MB limit (for logo uploads up to 5MB)
    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.use(express.json({ limit: '10mb' }));
    expressApp.use(express.urlencoded({ limit: '10mb', extended: true }));

    console.log('✅ App module created successfully');

    // Set global API prefix
    app.setGlobalPrefix('api');

    // Enable CORS for all routes and origins
    app.enableCors({
      origin: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    });

    // Global validation pipe
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    // Global exception filter
    app.useGlobalFilters(new HttpExceptionFilter());

    // Global response interceptor
    app.useGlobalInterceptors(new TransformInterceptor());

    // Check MongoDB connection
    try {
      const connection = app.get<Connection>(getConnectionToken());

      // Set up connection event listeners
      connection.on('connected', () => {
        console.log('✅ MongoDB connected successfully!');
        console.log(`📊 Database: FacilityApp`);
        console.log(`🔗 Connection state: connected`);
        console.log(`🌐 Host: ${connection.host}`);
        console.log(`📦 Database name: ${connection.name}`);
      });

      connection.on('error', (err) => {
        console.error('❌ MongoDB connection error:', err.message);
      });

      connection.on('disconnected', () => {
        console.log('⚠️  MongoDB disconnected');
      });

      // Check initial connection state
      setTimeout(() => {
        const state = connection.readyState;
        const states = {
          0: 'disconnected',
          1: 'connected',
          2: 'connecting',
          3: 'disconnecting',
        };

        if (state === 1) {
          console.log('✅ MongoDB connected successfully!');
          console.log(`📊 Database: FacilityApp`);
          console.log(`🔗 Connection state: ${states[state]}`);
          console.log(`🌐 Host: ${connection.host}`);
          console.log(`📦 Database name: ${connection.name}`);
        } else {
          console.log(`⏳ MongoDB connection state: ${states[state] || 'unknown'}`);
        }
      }, 2000);
    } catch (error) {
      console.error('❌ Error checking MongoDB connection:', error);
    }

    const config = new DocumentBuilder()
      .setTitle('Facilityly API')
      .setDescription('Facilityly Backend API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);

    const port = process.env.PORT || 3003;
    console.log(`🌐 Starting server on port ${port}...`);
    await app.listen(port);
    console.log(`🚀 Backend server running on http://localhost:${port}`);
    console.log(`📡 API Base URL: http://localhost:${port}/api`);
    console.log(`🔐 Login endpoint: http://localhost:${port}/api/auth/login`);
  } catch (error) {
    console.error('❌ Fatal error during bootstrap:', error);
    console.error('Error stack:', error.stack);
    process.exit(1);
  }
}

bootstrap().catch((error) => {
  console.error('❌ Unhandled error in bootstrap:', error);
  process.exit(1);
});

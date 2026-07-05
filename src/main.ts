import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";
import { TransformInterceptor } from "./common/interceptors/transform.interceptor";
import { AuditLogInterceptor } from "./common/interceptors/audit-log.interceptor";
import { AuditLogsService } from "./modules/audit-logs/audit-logs.service";
import { DataSource } from "typeorm";
import { Reflector } from "@nestjs/core";
import * as express from "express";
import * as path from "path";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

// Handle unhandled promise rejections
process.on("unhandledRejection", (reason, promise) => {
  console.error("❌ Unhandled Rejection at:", promise, "reason:", reason);
  process.exit(1);
});

// Handle uncaught exceptions
process.on("uncaughtException", (error) => {
  console.error("❌ Uncaught Exception:", error);
  process.exit(1);
});

async function bootstrap() {
  try {
    console.log("🚀 Starting NestJS application...");
    const app = await NestFactory.create(AppModule, {
      bodyParser: false,
      rawBody: false,
    });

    // Configure body parser with 10MB limit (for logo uploads up to 5MB)
    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.use(express.json({ limit: "10mb" }));
    expressApp.use(express.urlencoded({ limit: "10mb", extended: true }));

    // Serve local uploads as static files at /uploads/*
    // TODO: Remove when switching back to Cloudinary
    expressApp.use(
      "/uploads",
      express.static(path.join(process.cwd(), "public", "uploads")),
    );

    console.log("✅ App module created successfully");

    // Set global API prefix
    app.setGlobalPrefix("api");

    // Enable CORS
    app.enableCors({
      origin: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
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

    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new TransformInterceptor());

    // Register AuditLogInterceptor globally
    const auditLogsService = app.get(AuditLogsService);
    const reflector = app.get(Reflector);
    const dataSource = app.get(DataSource);
    app.useGlobalInterceptors(new AuditLogInterceptor(auditLogsService, reflector, dataSource));

    // Check PostgreSQL connection
    try {
      const dataSource = app.get(DataSource);
      if (dataSource.isInitialized) {
        console.log("✅ PostgreSQL connected successfully!");
        console.log(`📦 Database: ${dataSource.options.database}`);
      }
    } catch (error) {
      console.error("❌ Error checking PostgreSQL connection:", error);
    }

    const config = new DocumentBuilder()
      .setTitle("EZAttain API")
      .setDescription("EZAttain Backend API")
      .setVersion("1.0")
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("docs", app, document);

    const port = process.env.PORT || 3003;
    console.log(`🌐 Starting server on port ${port}...`);
    await app.listen(port);
    console.log(`🚀 Backend server running on http://localhost:${port}`);
    console.log(`📡 API Base URL: http://localhost:${port}/api`);
    console.log(`🔐 Login endpoint: http://localhost:${port}/api/auth/login`);
  } catch (error) {
    console.error("❌ Fatal error during bootstrap:", error);
    console.error("Error stack:", error.stack);
    process.exit(1);
  }
}

bootstrap().catch((error) => {
  console.error("❌ Unhandled error in bootstrap:", error);
  process.exit(1);
});

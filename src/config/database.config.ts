import { MongooseModuleOptions } from '@nestjs/mongoose';

export const getDatabaseConfig = (): MongooseModuleOptions => {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
        throw new Error('MONGODB_URI is not defined in environment variables');
    }

    // Database name
    const dbName = 'FacilityApp';

    // Parse the URI and add database name
    // Format: mongodb+srv://username:password@host/database?options
    let finalUri: string;

    // Extract the base URI (before query params) and add database name
    const match = uri.match(/^(mongodb\+srv:\/\/[^/]+)(\/[^?]*)?(\?.*)?$/);
    if (match) {
        finalUri = `${match[1]}/${dbName}${match[3] || ''}`;
    } else {
        finalUri = uri;
    }

    console.log('🔌 Connecting to MongoDB...');
    console.log(`📦 Database: ${dbName}`);

    // Extract hostname for display (without password)
    const hostMatch = finalUri.match(/@([^/]+)/);
    if (hostMatch) {
        console.log(`🌐 Cluster: ${hostMatch[1]}`);
    }

    return {
        uri: finalUri,
        retryWrites: true,
        w: 'majority',
    };
};

/**
 * MongoDB Index Fix Script for Rooms Collection
 * 
 * This script fixes the duplicate key error by:
 * 1. Dropping the old index on roomNumber only (if it exists)
 * 2. Ensuring the compound index (roomNumber + facilityId) exists
 * 
 * Run this script using: node fix-rooms-index.js
 * Or connect to MongoDB and run the commands manually
 */

const { MongoClient } = require('mongodb');

// MongoDB connection string - update this with your connection details
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/FacilityApp';
const DB_NAME = 'FacilityApp';
const COLLECTION_NAME = 'rooms';

async function fixIndexes() {
    const client = new MongoClient(MONGODB_URI);

    try {
        await client.connect();
        console.log('✅ Connected to MongoDB');

        const db = client.db(DB_NAME);
        const collection = db.collection(COLLECTION_NAME);

        // Get all existing indexes
        const indexes = await collection.indexes();
        console.log('\n📋 Current indexes:');
        indexes.forEach(index => {
            console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
        });

        // Check if old index on roomNumber only exists
        const oldIndex = indexes.find(
            idx => idx.name === 'roomNumber_1' && Object.keys(idx.key).length === 1
        );

        if (oldIndex) {
            console.log('\n⚠️  Found old index on roomNumber only. Dropping it...');
            await collection.dropIndex('roomNumber_1');
            console.log('✅ Dropped old index: roomNumber_1');
        } else {
            console.log('\n✅ No old index found on roomNumber only');
        }

        // Check if compound index exists
        const compoundIndex = indexes.find(
            idx => idx.name === 'roomNumber_1_facilityId_1' ||
                (idx.key.roomNumber === 1 && idx.key.facilityId === 1)
        );

        if (!compoundIndex) {
            console.log('\n📝 Creating compound index (roomNumber + facilityId)...');
            await collection.createIndex(
                { roomNumber: 1, facilityId: 1 },
                { unique: true, name: 'roomNumber_1_facilityId_1' }
            );
            console.log('✅ Created compound index: roomNumber_1_facilityId_1');
        } else {
            console.log('\n✅ Compound index already exists');
        }

        // Show final indexes
        const finalIndexes = await collection.indexes();
        console.log('\n📋 Final indexes:');
        finalIndexes.forEach(index => {
            console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
        });

        console.log('\n✅ Index fix completed successfully!');
        console.log('\n💡 Now different facilitys can have the same room number.');
        console.log('   Within the same facility, room numbers must be unique.');

    } catch (error) {
        console.error('❌ Error fixing indexes:', error);
        throw error;
    } finally {
        await client.close();
        console.log('\n🔌 Disconnected from MongoDB');
    }
}

// Run the script
fixIndexes()
    .then(() => {
        console.log('\n✨ Script completed successfully!');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n❌ Script failed:', error);
        process.exit(1);
    });

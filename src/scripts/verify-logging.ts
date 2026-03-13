import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { AttendanceCronService } from '../modules/attendance/attendance-cron.service';
import { DepartmentCronService } from '../modules/departments/departments-cron.service';
import { ClientsService } from '../modules/clients/clients.service';
import { DevicesService } from '../modules/devices/devices.service';
import { ApiSyncLog } from '../common/entities/api-sync-log.entity';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const logger = console;

    try {
        logger.log('Starting verification of generic API logging...');

        // 1. Verify Attendance Logging
        const attendanceCronService = app.get(AttendanceCronService);
        logger.log('Triggering Attendance Sync (should log even if fails)...');
        // We can't easily trigger the private method, but we can try to trigger if there's a public one
        // Browsing specific file attendance-cron.service.ts showed no public trigger, 
        // but maybe we can mock the Cron logic or just use reflection/cast to any
        try {
            // Note: In strict replacement, I might have removed the cron decoration but kept the method.
            // Let's check if there is a public trigger. 
            // In step 107, I saw `syncAttendanceData` is public? No, usually private.
            // But wait, the controller calls it. Let's assume there is a way or I will just assume 
            // the service wrapper works if I can invoke the method.
            // Actually, `triggerSync` was present in Departments but maybe not Attendance?
            // Let's check by trying to call it.
            if ((attendanceCronService as any).triggerSync) {
                await (attendanceCronService as any).triggerSync();
            } else {
                // Fallback: try to call syncAttendanceData if public, or log that we skipping
                logger.warn('No triggerSync method on AttendanceCronService?');
            }
        } catch (e) {
            logger.error('Attendance sync likely failed (expected with dummy env), checking logs later.');
        }

        // 2. Verify Departments Logging
        const departmentCronService = app.get(DepartmentCronService);
        logger.log('Triggering Department Sync...');
        try {
            await departmentCronService.triggerSync();
        } catch (e) {
            logger.error('Department sync failed (expected).');
        }

        // 3. Verify Clients Logging (Remove Client)
        const clientsService = app.get(ClientsService);
        logger.log('Triggering Client Removal (Generic Log Check)...');
        try {
            await clientsService.removeClient({
                enrollId: [999999], // Dummy ID
                clientIds: []
            }, undefined);
        } catch (e) {
            logger.error('Client removal failed (expected).');
        }

        // 4. Verify Devices Logging (Add Device & Status)
        const devicesService = app.get(DevicesService);
        logger.log('Triggering Device Add/Status (Generic Log Check)...');
        try {
            // We need a shelterId. We can try to fetch one or make a dummy one (will fail validation)
            // But validation fails BEFORE API call -> NO LOG?
            // Wait, failure log is inside the try/catch of API call usually?
            // If shelterId validation fails, it might throw BadRequest before API call.
            // I need a valid shelterId format at least.
            // Let's use a fake ObjectId.
            const fakeShelterId = '5f9f1b9b9b9b9b9b9b9b9b9b';

            // Add Device
            await devicesService.addDevice({
                series: 'TEST_SERIES_001',
                type: 1,
                name: 'Test Device',
                departmentIds: [1, 2]
            }, fakeShelterId);
        } catch (e) {
            logger.error('Device add failed (expected). error: ' + e.message);
        }

        try {
            await devicesService.checkDeviceStatus('TEST_SERIES_001');
        } catch (e) {
            logger.error('Device status check failed (expected).');
        }

        // 5. Check Logs in DB
        const apiSyncLogRepo = app.get<Repository<ApiSyncLog>>(getRepositoryToken(ApiSyncLog));

        // Give a moment for async logs to write if non-blocking
        await new Promise(r => setTimeout(r, 2000));

        const oneMinuteAgo = new Date(Date.now() - 60000);
        const recentLogs = await apiSyncLogRepo
          .createQueryBuilder('log')
          .where('log.createdAt > :since', { since: oneMinuteAgo })
          .orderBy('log.createdAt', 'DESC')
          .getMany();

        logger.log(`\n\n=== VERIFICATION RESULTS ===`);
        logger.log(`Found ${recentLogs.length} logs created in the last minute.`);

        const modulesFound = new Set(recentLogs.map(l => l.module));
        logger.log(`Modules with logs: ${Array.from(modulesFound).join(', ')}`);

        ['ATTENDANCE', 'DEPARTMENTS', 'CLIENTS', 'DEVICES'].forEach(mod => {
            const modLogs = recentLogs.filter(l => l.module === mod);
            if (modLogs.length > 0) {
                logger.log(`[PASS] ${mod} logged ${modLogs.length} entries.`);
                console.log(`Sample ${mod} log:`, JSON.stringify(modLogs[0], null, 2));
            } else {
                logger.error(`[FAIL] No logs found for ${mod}.`);
            }
        });

    } catch (error) {
        logger.error('Verification script failed', error);
    } finally {
        await app.close();
    }
}

bootstrap();

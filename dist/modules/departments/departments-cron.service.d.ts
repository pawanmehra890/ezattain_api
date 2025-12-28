import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { DepartmentsService } from './departments.service';
export declare class DepartmentCronService {
    private readonly httpService;
    private readonly configService;
    private readonly departmentsService;
    private readonly logger;
    constructor(httpService: HttpService, configService: ConfigService, departmentsService: DepartmentsService);
    handleCron(): Promise<void>;
    syncDepartmentData(): Promise<void>;
    triggerSync(): Promise<void>;
}

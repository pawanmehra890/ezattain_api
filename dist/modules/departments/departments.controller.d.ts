import { DepartmentsService } from './departments.service';
import { DepartmentCronService } from './departments-cron.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';
export declare class DepartmentsController {
    private readonly departmentsService;
    private readonly departmentCronService;
    constructor(departmentsService: DepartmentsService, departmentCronService: DepartmentCronService);
    create(createDepartmentDto: CreateDepartmentDto): Promise<import("./entities/department.entity").Department>;
    bulkCreate(bulkCreateDto: BulkCreateDepartmentDto): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    }>;
    findAll(): Promise<(import("mongoose").Document<unknown, {}, import("./entities/department.entity").DepartmentDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/department.entity").Department & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findById(id: string): Promise<(import("mongoose").Document<unknown, {}, import("./entities/department.entity").DepartmentDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/department.entity").Department & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    findByCustomerId(customerId: string): Promise<(import("mongoose").Document<unknown, {}, import("./entities/department.entity").DepartmentDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/department.entity").Department & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    syncNow(): Promise<{
        message: string;
    }>;
}

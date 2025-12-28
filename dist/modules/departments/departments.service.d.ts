import { Model } from 'mongoose';
import { Department, DepartmentDocument } from './entities/department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';
export declare class DepartmentsService {
    private departmentModel;
    constructor(departmentModel: Model<DepartmentDocument>);
    create(createDepartmentDto: CreateDepartmentDto): Promise<Department>;
    bulkCreate(bulkCreateDto: BulkCreateDepartmentDto): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    }>;
    findAll(): Promise<(import("mongoose").Document<unknown, {}, DepartmentDocument, {}, import("mongoose").DefaultSchemaOptions> & Department & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findById(id: number): Promise<(import("mongoose").Document<unknown, {}, DepartmentDocument, {}, import("mongoose").DefaultSchemaOptions> & Department & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    findByCustomerId(customerId: number): Promise<(import("mongoose").Document<unknown, {}, DepartmentDocument, {}, import("mongoose").DefaultSchemaOptions> & Department & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
}

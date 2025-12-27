import { Model } from 'mongoose';
import { Client, ClientDocument } from './entities/client.entity';
import { CreateClientDto } from './dto/create-client.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
export declare class ClientsService {
    private clientModel;
    constructor(clientModel: Model<ClientDocument>);
    uploadExcel(uploadExcelDto: UploadExcelDto): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    }>;
    private getFieldValue;
    findAll(): Promise<(import("mongoose").Document<unknown, {}, ClientDocument, {}, import("mongoose").DefaultSchemaOptions> & Client & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByPhone(phone: string): Promise<(import("mongoose").Document<unknown, {}, ClientDocument, {}, import("mongoose").DefaultSchemaOptions> & Client & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    create(createClientDto: CreateClientDto): Promise<(import("mongoose").Document<unknown, {}, ClientDocument, {}, import("mongoose").DefaultSchemaOptions> & Client & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    update(id: string, updateData: Partial<CreateClientDto>): Promise<(import("mongoose").Document<unknown, {}, ClientDocument, {}, import("mongoose").DefaultSchemaOptions> & Client & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    remove(id: string): Promise<{
        status: string;
        message: string;
    }>;
}

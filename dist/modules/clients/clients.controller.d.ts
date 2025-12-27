import { ClientsService } from './clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
export declare class ClientsController {
    private readonly clientsService;
    constructor(clientsService: ClientsService);
    uploadExcel(uploadExcelDto: UploadExcelDto): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    }>;
    create(createClientDto: CreateClientDto): Promise<(import("mongoose").Document<unknown, {}, import("./entities/client.entity").ClientDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/client.entity").Client & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    findAll(): Promise<(import("mongoose").Document<unknown, {}, import("./entities/client.entity").ClientDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/client.entity").Client & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByPhone(phone: string): Promise<(import("mongoose").Document<unknown, {}, import("./entities/client.entity").ClientDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/client.entity").Client & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    update(id: string, updateData: Partial<CreateClientDto>): Promise<(import("mongoose").Document<unknown, {}, import("./entities/client.entity").ClientDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/client.entity").Client & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    remove(id: string): Promise<{
        status: string;
        message: string;
    }>;
}

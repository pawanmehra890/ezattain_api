import { Model } from 'mongoose';
import { Room, RoomDocument } from './entities/room.entity';
import { CreateRoomDto } from './dto/create-room.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
export declare class RoomsService {
    private roomModel;
    constructor(roomModel: Model<RoomDocument>);
    uploadExcel(uploadExcelDto: UploadExcelDto): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    }>;
    private getFieldValue;
    findAll(): Promise<(import("mongoose").Document<unknown, {}, RoomDocument, {}, import("mongoose").DefaultSchemaOptions> & Room & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByRoomNumber(roomNumber: string): Promise<(import("mongoose").Document<unknown, {}, RoomDocument, {}, import("mongoose").DefaultSchemaOptions> & Room & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    create(createRoomDto: CreateRoomDto): Promise<(import("mongoose").Document<unknown, {}, RoomDocument, {}, import("mongoose").DefaultSchemaOptions> & Room & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    update(id: string, updateData: Partial<CreateRoomDto>): Promise<import("mongoose").Document<unknown, {}, RoomDocument, {}, import("mongoose").DefaultSchemaOptions> & Room & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }>;
    remove(id: string): Promise<{
        status: string;
        message: string;
    }>;
}

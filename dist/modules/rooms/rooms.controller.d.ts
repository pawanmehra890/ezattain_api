import { RoomsService } from './rooms.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
export declare class RoomsController {
    private readonly roomsService;
    constructor(roomsService: RoomsService);
    uploadExcel(uploadExcelDto: UploadExcelDto): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    }>;
    create(createRoomDto: CreateRoomDto): Promise<(import("mongoose").Document<unknown, {}, import("./entities/room.entity").RoomDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/room.entity").Room & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    findAll(): Promise<(import("mongoose").Document<unknown, {}, import("./entities/room.entity").RoomDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/room.entity").Room & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByRoomNumber(roomNumber: string): Promise<(import("mongoose").Document<unknown, {}, import("./entities/room.entity").RoomDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/room.entity").Room & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }) | null>;
    update(id: string, updateData: Partial<CreateRoomDto>): Promise<import("mongoose").Document<unknown, {}, import("./entities/room.entity").RoomDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/room.entity").Room & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    }>;
    remove(id: string): Promise<{
        status: string;
        message: string;
    }>;
}

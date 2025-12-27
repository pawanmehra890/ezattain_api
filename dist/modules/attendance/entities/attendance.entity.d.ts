import { Document } from 'mongoose';
export type AttendanceDocument = Attendance & Document;
export declare class Attendance {
    id: number;
    staffId: number;
    staffNumber: string;
    enrollId: number;
    staffName: string;
    type: number;
    supplementId?: string;
    arriveTime?: string;
    arriveTimeStr?: string;
    series?: string;
    mode: number;
    inout: number;
    event: number;
    checkpointId?: string;
    longitude?: string;
    latitude?: string;
    address?: string;
    remark?: string;
    customerId?: number;
    logimage?: string;
    temperature: number;
    temperatureFah?: string;
    deptId?: number;
    deptName?: string;
}
export declare const AttendanceSchema: import("mongoose").Schema<Attendance, import("mongoose").Model<Attendance, any, any, any, Document<unknown, any, Attendance, any, import("mongoose").DefaultSchemaOptions> & Attendance & {
    _id: import("mongoose").Types.ObjectId;
} & {
    __v: number;
}, any, Attendance>, {}, {}, {}, {}, import("mongoose").DefaultSchemaOptions, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
    _id: import("mongoose").Types.ObjectId;
} & {
    __v: number;
}, {
    id?: import("mongoose").SchemaDefinitionProperty<number, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffId?: import("mongoose").SchemaDefinitionProperty<number, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffNumber?: import("mongoose").SchemaDefinitionProperty<string, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    enrollId?: import("mongoose").SchemaDefinitionProperty<number, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffName?: import("mongoose").SchemaDefinitionProperty<string, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    type?: import("mongoose").SchemaDefinitionProperty<number, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    supplementId?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    arriveTime?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    arriveTimeStr?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    series?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    mode?: import("mongoose").SchemaDefinitionProperty<number, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    inout?: import("mongoose").SchemaDefinitionProperty<number, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    event?: import("mongoose").SchemaDefinitionProperty<number, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    checkpointId?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    longitude?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    latitude?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    address?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    remark?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    customerId?: import("mongoose").SchemaDefinitionProperty<number | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    logimage?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    temperature?: import("mongoose").SchemaDefinitionProperty<number, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    temperatureFah?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    deptId?: import("mongoose").SchemaDefinitionProperty<number | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    deptName?: import("mongoose").SchemaDefinitionProperty<string | undefined, Attendance, Document<unknown, {}, Attendance, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & Attendance & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
}, Attendance>;

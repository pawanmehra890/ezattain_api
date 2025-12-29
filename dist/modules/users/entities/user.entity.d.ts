import { Document } from 'mongoose';
export type StaffUserDocument = StaffUser & Document;
export declare class StaffUser {
    id: number;
    enrollId?: string;
    staffNumber?: string;
    name: string;
    idNumber?: string;
    icCard?: string;
    mobile?: string;
    punchPwd?: string;
    departmentId?: number;
    staffTypeId?: string;
    staffType?: string;
    staffDate?: string;
    staffDateStr?: string;
    staffStatus?: number;
    sex?: string;
    stationId?: string;
    station?: string;
    address?: string;
    degreeId?: string;
    degree?: string;
    email?: string;
    phone?: string;
    appLogin?: boolean;
    punch?: boolean;
    senior?: boolean;
    admin?: boolean;
    superAdmin?: boolean;
    adminRemark?: string;
    leave?: boolean;
    leaveType?: string;
    leaveDate?: string;
    leaveDateStr?: string;
    leaveReason?: string;
    photo?: string;
    customerId?: number;
    remark?: string;
}
export declare const StaffUserSchema: import("mongoose").Schema<StaffUser, import("mongoose").Model<StaffUser, any, any, any, Document<unknown, any, StaffUser, any, import("mongoose").DefaultSchemaOptions> & StaffUser & {
    _id: import("mongoose").Types.ObjectId;
} & {
    __v: number;
}, any, StaffUser>, {}, {}, {}, {}, import("mongoose").DefaultSchemaOptions, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
    _id: import("mongoose").Types.ObjectId;
} & {
    __v: number;
}, {
    id?: import("mongoose").SchemaDefinitionProperty<number, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    enrollId?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffNumber?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    name?: import("mongoose").SchemaDefinitionProperty<string, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    idNumber?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    icCard?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    mobile?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    punchPwd?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    departmentId?: import("mongoose").SchemaDefinitionProperty<number | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffTypeId?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffType?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffDate?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffDateStr?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    staffStatus?: import("mongoose").SchemaDefinitionProperty<number | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    sex?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    stationId?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    station?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    address?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    degreeId?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    degree?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    email?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    phone?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    appLogin?: import("mongoose").SchemaDefinitionProperty<boolean | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    punch?: import("mongoose").SchemaDefinitionProperty<boolean | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    senior?: import("mongoose").SchemaDefinitionProperty<boolean | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    admin?: import("mongoose").SchemaDefinitionProperty<boolean | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    superAdmin?: import("mongoose").SchemaDefinitionProperty<boolean | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    adminRemark?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    leave?: import("mongoose").SchemaDefinitionProperty<boolean | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    leaveType?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    leaveDate?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    leaveDateStr?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    leaveReason?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    photo?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    customerId?: import("mongoose").SchemaDefinitionProperty<number | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
    remark?: import("mongoose").SchemaDefinitionProperty<string | undefined, StaffUser, Document<unknown, {}, StaffUser, {}, import("mongoose").ResolveSchemaOptions<import("mongoose").DefaultSchemaOptions>> & StaffUser & {
        _id: import("mongoose").Types.ObjectId;
    } & {
        __v: number;
    }> | undefined;
}, StaffUser>;

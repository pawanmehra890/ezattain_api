export declare class CreateAttendanceDto {
    id: number;
    staffId: number;
    staffNumber: string;
    enrollId: number;
    staffName: string;
    type?: number;
    supplementId?: string;
    arriveTime?: string;
    arriveTimeStr?: string;
    series?: string;
    mode?: number;
    inout?: number;
    event?: number;
    checkpointId?: string;
    longitude?: string;
    latitude?: string;
    address?: string;
    remark?: string;
    customerId?: number;
    logimage?: string;
    temperature?: number;
    temperatureFah?: string;
    deptId?: number;
    deptName?: string;
}

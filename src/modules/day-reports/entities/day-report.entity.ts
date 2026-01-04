import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type DayReportDocument = DayReport & Document;

@Schema({ timestamps: true, collection: 'day_reports' })
export class DayReport {
    @Prop({ required: true })
    id: number;

    @Prop()
    staffId?: number;

    @Prop()
    staffName?: string;

    @Prop()
    staffNumber?: string;

    @Prop({ type: Number, required: false })
    departmentId?: number;

    @Prop()
    departmentName?: string;

    @Prop()
    date?: string;

    @Prop()
    dateStr?: string;

    @Prop({ type: Number, required: false })
    totalShould?: number;

    @Prop({ type: Number, required: false })
    totalOnTime?: number;

    @Prop({ type: Number, required: false })
    totalLeave?: number;

    @Prop({ type: Number, required: false })
    totalLeaveHour?: number;

    @Prop({ type: Number, required: false })
    totalHoliday?: number;

    @Prop({ type: Number, required: false })
    totalHolidayHour?: number;

    @Prop({ type: Number, required: false })
    totalVacation?: number;

    @Prop({ type: Number, required: false })
    totalVacationHour?: number;

    @Prop({ type: Number, required: false })
    totalAbsent?: number;

    @Prop({ type: Number, required: false })
    totalLate?: number;

    @Prop({ type: Number, required: false })
    totalLateMinute?: number;

    @Prop({ type: Number, required: false })
    totalLv?: number;

    @Prop({ type: Number, required: false })
    totalLvMinute?: number;

    @Prop({ type: Number, required: false })
    totalNormalOvertimeHour?: number;

    @Prop({ type: Number, required: false })
    totalWeekendOvertimeHour?: number;

    @Prop({ type: Number, required: false })
    totalHolidayOvertimeHour?: number;

    @Prop({ type: Number, required: false })
    totalTrip?: number;

    @Prop({ type: Number, required: false })
    totalTripHour?: number;

    @Prop({ type: Number, required: false })
    totalAbsentHour?: number;

    @Prop({ type: Number, required: false })
    totalWorkHour?: number;

    @Prop({ type: Number, required: false })
    totalOvertimeHour?: number;

    @Prop({ type: Number, required: false })
    customerId?: number;

    @Prop()
    remark?: string;

    // Multi-tenant: Connect day report to shelter via staffId -> user -> shelterId
    @Prop({ type: Types.ObjectId, ref: 'Shelter', required: false })
    shelterId?: Types.ObjectId;
}

export const DayReportSchema = SchemaFactory.createForClass(DayReport);


import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type MonthReportDocument = MonthReport & Document;

@Schema({ timestamps: true, collection: 'month_reports' })
export class MonthReport {
  @Prop({ required: true })
  id: number;

  @Prop()
  staffId?: number;

  @Prop()
  staffName?: string;

  @Prop()
  staffNumber?: string;

  @Prop()
  departmentName?: string;

  @Prop()
  month?: string;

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
}

export const MonthReportSchema = SchemaFactory.createForClass(MonthReport);


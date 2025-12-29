import { IsNumber, IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class CreateDayReportDto {
    @IsNumber()
    @IsNotEmpty()
    id: number;

    @IsNumber()
    @IsOptional()
    staffId?: number;

    @IsString()
    @IsOptional()
    staffName?: string;

    @IsString()
    @IsOptional()
    staffNumber?: string;

    @IsNumber()
    @IsOptional()
    departmentId?: number;

    @IsString()
    @IsOptional()
    departmentName?: string;

    @IsString()
    @IsOptional()
    date?: string;

    @IsString()
    @IsOptional()
    dateStr?: string;

    @IsNumber()
    @IsOptional()
    totalShould?: number;

    @IsNumber()
    @IsOptional()
    totalOnTime?: number;

    @IsNumber()
    @IsOptional()
    totalLeave?: number;

    @IsNumber()
    @IsOptional()
    totalLeaveHour?: number;

    @IsNumber()
    @IsOptional()
    totalHoliday?: number;

    @IsNumber()
    @IsOptional()
    totalHolidayHour?: number;

    @IsNumber()
    @IsOptional()
    totalVacation?: number;

    @IsNumber()
    @IsOptional()
    totalVacationHour?: number;

    @IsNumber()
    @IsOptional()
    totalAbsent?: number;

    @IsNumber()
    @IsOptional()
    totalLate?: number;

    @IsNumber()
    @IsOptional()
    totalLateMinute?: number;

    @IsNumber()
    @IsOptional()
    totalLv?: number;

    @IsNumber()
    @IsOptional()
    totalLvMinute?: number;

    @IsNumber()
    @IsOptional()
    totalNormalOvertimeHour?: number;

    @IsNumber()
    @IsOptional()
    totalWeekendOvertimeHour?: number;

    @IsNumber()
    @IsOptional()
    totalHolidayOvertimeHour?: number;

    @IsNumber()
    @IsOptional()
    totalTrip?: number;

    @IsNumber()
    @IsOptional()
    totalTripHour?: number;

    @IsNumber()
    @IsOptional()
    totalAbsentHour?: number;

    @IsNumber()
    @IsOptional()
    totalWorkHour?: number;

    @IsNumber()
    @IsOptional()
    totalOvertimeHour?: number;

    @IsNumber()
    @IsOptional()
    customerId?: number;

    @IsString()
    @IsOptional()
    remark?: string;
}

